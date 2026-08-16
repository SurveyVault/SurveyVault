const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { notifyClient } = require('../utils/notify');

/**
 * Scheduled function that runs daily at 9:00 AM IST.
 * It checks the 'subscriptions' collection for active subscriptions where
 * next_billing_date <= today. It generates a new invoice for each and updates the next_billing_date.
 */
exports.processSubscriptions = onSchedule(
  {
    schedule: '0 9 * * *', // Run every day at 9 AM UTC (approx 2:30 PM IST, wait let's use 'every day 03:30' for 9 AM IST)
    timeZone: 'Asia/Kolkata', // Specify timezone
    timeoutSeconds: 300,
    memory: '256MiB'
  },
  async (event) => {
    const db = getFirestore();
    const now = new Date();
    const subscriptionsRef = db.collection('subscriptions');
    
    // Find active subscriptions where next_billing_date is today or earlier
    const snapshot = await subscriptionsRef
      .where('status', '==', 'active')
      .where('next_billing_date', '<=', now)
      .get();

    if (snapshot.empty) {
      console.log('No subscriptions due for billing today.');
      return;
    }

    console.log(`Found ${snapshot.size} subscriptions due for billing.`);

    const batch = db.batch();
    const invoicesRef = db.collection('invoices');

    let processedCount = 0;

    for (const doc of snapshot.docs) {
      const sub = doc.data();
      
      // Calculate next billing date (add 1 month)
      const nextDate = new Date(sub.next_billing_date.toDate());
      nextDate.setMonth(nextDate.getMonth() + 1);

      // Create a new invoice
      const newInvoiceRef = invoicesRef.doc();
      const invoiceData = {
        invoice_number: `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        client_id: sub.client_id,
        client_name: sub.client_name || 'Client',
        client_phone: sub.client_phone || '',
        title: `${sub.service_name} (Subscription Fee)`,
        description: `Monthly payment for ${sub.service_name}. Due Date: ${now.toLocaleDateString('en-IN')}`,
        service_id: sub.service_id || '',
        subscription_id: doc.id,
        items: [
          {
            description: `${sub.service_name} - Monthly Fee`,
            amount: sub.amount
          }
        ],
        subtotal: sub.amount,
        tax_amount: sub.tax_amount || 0,
        total_amount: sub.amount + (sub.tax_amount || 0),
        status: 'pending',
        issue_date: FieldValue.serverTimestamp(),
        due_date: FieldValue.serverTimestamp(), // could add a few days
        created_at: FieldValue.serverTimestamp(),
        is_subscription: true
      };

      batch.set(newInvoiceRef, invoiceData);

      // Update the subscription's next_billing_date and last_billed_date
      batch.update(doc.ref, {
        next_billing_date: nextDate,
        last_billed_date: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp()
      });

      // Send a notification to the client
      try {
        await notifyClient(sub.client_id, {
          title: 'Monthly Subscription Invoice Generated',
          body: `Your monthly invoice for ${sub.service_name} (₹${invoiceData.total_amount}) is ready. Please tap here to pay.`,
          path: '/client/dashboard'
        });
      } catch (err) {
        console.error(`Failed to notify client ${sub.client_id}`, err);
      }

      processedCount++;
    }

    await batch.commit();
    console.log(`Successfully processed ${processedCount} subscriptions.`);
  }
);
