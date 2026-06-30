const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');

exports.sendInvoiceReminders = functions.pubsub
  .schedule('0 9 * * *') // Run every day at 9:00 AM
  .timeZone('Asia/Kolkata')
  .onRun(async (context) => {
    console.log('Starting automated invoice reminders check...');
    
    const db = admin.firestore();
    const invoicesRef = db.collection('invoices');
    
    const now = new Date();
    
    try {
      // Query all pending invoices
      const snapshot = await invoicesRef.where('status', '==', 'pending').get();
      
      if (snapshot.empty) {
        console.log('No pending invoices found.');
        return null;
      }

      const WHATSAPP_API_TOKEN = process.env.WHATSAPP_API_TOKEN;
      const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
      
      if (!WHATSAPP_API_TOKEN || !PHONE_NUMBER_ID) {
        console.log('WhatsApp API credentials missing. Skipping reminders.');
        return null;
      }

      let count = 0;

      for (const doc of snapshot.docs) {
        const invoice = doc.data();
        if (!invoice.due_date || !invoice.client_phone) continue;

        const dueDate = invoice.due_date.toDate ? invoice.due_date.toDate() : new Date(invoice.due_date);
        
        // Calculate days overdue
        const diffTime = Math.abs(now - dueDate);
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        
        // Send reminders if overdue by exactly 3, 6, or 9 days
        if (now > dueDate && (diffDays === 3 || diffDays === 6 || diffDays === 9)) {
          const clientPhone = invoice.client_phone;
          // Note: In a real scenario, format phone number to include country code (e.g. 91)
          const phoneFormatted = clientPhone.startsWith('91') ? clientPhone : `91${clientPhone}`;
          
          const messageText = `Hello ${invoice.client_name || 'Client'}, this is a gentle reminder from Bharat Land Surveyours that your invoice for ₹${invoice.amount} is overdue by ${diffDays} days. Please clear the payment at your earliest convenience to avoid any delays in receiving your final documents.`;

          await axios.post(
            `https://graph.facebook.com/v17.0/${PHONE_NUMBER_ID}/messages`,
            {
              messaging_product: 'whatsapp',
              to: phoneFormatted,
              type: 'text',
              text: { body: messageText }
            },
            {
              headers: {
                'Authorization': `Bearer ${WHATSAPP_API_TOKEN}`,
                'Content-Type': 'application/json'
              }
            }
          );
          count++;
          console.log(`Sent reminder for invoice ${doc.id} to ${phoneFormatted}`);
        }
      }

      console.log(`Finished sending ${count} reminders.`);
      return null;
    } catch (error) {
      console.error('Error sending invoice reminders:', error);
      return null;
    }
  });
