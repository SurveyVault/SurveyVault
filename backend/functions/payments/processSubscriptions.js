const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify, notifyAdmins } = require('../utils/notify');

/**
 * Scheduled function that runs daily at 9:00 AM IST.
 * It iterates through active subscriptions, generating invoices idempotently for due subscriptions,
 * and sending admin reminders 1 day prior to the visit.
 */
exports.processSubscriptions = functions.pubsub
  .schedule('0 9 * * *')
  .timeZone('Asia/Kolkata')
  .onRun(async (context) => {
    const db = admin.firestore();
    const FieldValue = admin.firestore.FieldValue;
    const now = new Date();
    
    // Calculate "tomorrow" in IST for admin reminders
    const nowISTString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
    const todayIST = new Date(nowISTString);
    todayIST.setHours(0,0,0,0);
    
    const tomorrowIST = new Date(todayIST);
    tomorrowIST.setDate(tomorrowIST.getDate() + 1);

    const subscriptionsRef = db.collection('subscriptions');
    const invoicesRef = db.collection('invoices');
    
    // Get all active subscriptions
    const snapshot = await subscriptionsRef.where('status', '==', 'active').get();

    if (snapshot.empty) {
      console.log('No active subscriptions to process.');
      return;
    }

    // Fetch global subscription GST settings
    const settingsDoc = await db.collection('settings').doc('subscriptions').get();
    const globalGst = settingsDoc.exists ? (settingsDoc.data().gst_percent || 0) : 0;
    const halfGst = globalGst / 2;

    let processedBillingCount = 0;
    let processedReminderCount = 0;

    for (const doc of snapshot.docs) {
      const sub = doc.data();
      if (!sub.next_billing_date) continue;

      const nextBillingDate = sub.next_billing_date.toDate();
      
      const nextBillingDateISTString = nextBillingDate.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
      const nextBillingDateIST = new Date(nextBillingDateISTString);
      nextBillingDateIST.setHours(0,0,0,0);

      // --- Feature 1: Process Billing if Due ---
      if (nextBillingDate <= now) {
        // Construct deterministic cycle ID (e.g., sub123_2026-09-01)
        const cycleDateStr = nextBillingDateIST.getFullYear() + '-' + String(nextBillingDateIST.getMonth() + 1).padStart(2, '0') + '-' + String(nextBillingDateIST.getDate()).padStart(2, '0');
        const cycleId = `${doc.id}_${cycleDateStr}`;
        const newInvoiceRef = invoicesRef.doc(cycleId);
        
        try {
          const newlyCreatedInvoice = await db.runTransaction(async (transaction) => {
            // Check if invoice for this cycle already exists
            const invoiceDoc = await transaction.get(newInvoiceRef);
            if (invoiceDoc.exists) {
              return false; // Idempotent: already generated for this cycle
            }

            // Calculate next billing date safely (add 1 month or 1 year)
            const nextDate = new Date(nextBillingDate);
            if (sub.billing_cycle === 'yearly') {
              nextDate.setFullYear(nextDate.getFullYear() + 1);
            } else {
              const currentMonth = nextDate.getMonth();
              nextDate.setMonth(currentMonth + 1);
              if (nextDate.getMonth() !== (currentMonth + 1) % 12) {
                nextDate.setDate(0); // If day overflowed, move back to last day of intended month
              }
            }

            const cgstAmt = Math.round(sub.amount * (halfGst / 100));
            const sgstAmt = Math.round(sub.amount * (halfGst / 100));
            const totalAmt = sub.amount + cgstAmt + sgstAmt;

            // Construct authoritative invoice schema
            const invoiceData = {
              client_id: sub.client_id,
              client_name: sub.client_name || 'Client',
              client_phone: sub.client_phone || '',
              client_address: sub.land_details || '',
              subscription_id: doc.id,
              billing_cycle_id: cycleId,
              items: [
                {
                  id: Date.now(),
                  description: `Subscription Fee: ${sub.service_name} (${sub.billing_cycle === 'yearly' ? 'Yearly' : 'Monthly'})`,
                  hsn: '9983',
                  qty: 1,
                  rate: sub.amount,
                  per: sub.billing_cycle === 'yearly' ? 'Year' : 'Month'
                }
              ],
              invoice_type: 'final',
              payment_stage: 'full',
              taxable_amount: sub.amount,
              cgst_percent: halfGst,
              sgst_percent: halfGst,
              cgst_amount: cgstAmt,
              sgst_amount: sgstAmt,
              round_off: 0,
              total_amount: totalAmt,
              balance_due: totalAmt,
              advance_paid: 0,
              paid_amount: 0,
              payment_status: 'unpaid',
              status: 'pending',
              notes: `Recurring subscription payment for ${sub.service_name}. Due Date: ${now.toLocaleDateString('en-IN')}`,
              created_at: FieldValue.serverTimestamp(),
            };

            // Atomically create invoice and advance billing date
            transaction.set(newInvoiceRef, invoiceData);
            transaction.update(doc.ref, {
              next_billing_date: nextDate,
              last_billed_date: FieldValue.serverTimestamp(),
              updated_at: FieldValue.serverTimestamp()
            });
            
            processedBillingCount++;
            return true;
          });
          
          if (newlyCreatedInvoice) {
            await notify(db, {
              userIds: sub.client_id,
              title: 'Monthly Subscription Invoice Generated',
              message: `Your subscription invoice for ${sub.service_name} is ready. Please tap here to pay.`,
              link: '/client/dashboard'
            });
          }
        } catch (err) {
          console.error(`Failed to process billing for subscription ${doc.id}:`, err);
        }
      }

      // --- Feature 2: Admin Reminder (1 Day Prior) ---
      if (nextBillingDateIST.getTime() === tomorrowIST.getTime()) {
        const reminderCycleStr = tomorrowIST.getFullYear() + '-' + String(tomorrowIST.getMonth() + 1).padStart(2, '0') + '-' + String(tomorrowIST.getDate()).padStart(2, '0');
        const reminderId = `${doc.id}_${reminderCycleStr}_admin_reminder`;

        try {
          const newlySentReminder = await db.runTransaction(async (transaction) => {
            const currentSubDoc = await transaction.get(doc.ref);
            const currentSub = currentSubDoc.data();
            
            // Check if reminder for this specific cycle was already sent
            if (currentSub.last_admin_reminder_date === reminderId) {
              return false; 
            }

            transaction.update(doc.ref, {
              last_admin_reminder_date: reminderId
            });
            
            processedReminderCount++;
            return true;
          });
          
          if (newlySentReminder) {
             await notifyAdmins(db, {
               title: 'Subscription Visit Tomorrow',
               message: `Reminder: Subscription Visit tomorrow for ${sub.client_name || 'Client'}.\nService: ${sub.service_name}\nLand: ${sub.land_details || 'N/A'}.`,
               link: '/admin/subscriptions'
             });
          }
        } catch (err) {
          console.error(`Failed to process admin reminder for subscription ${doc.id}:`, err);
        }
      }
    }

    console.log(`Successfully processed ${processedBillingCount} billings and sent ${processedReminderCount} reminders.`);
    return null;
  });
