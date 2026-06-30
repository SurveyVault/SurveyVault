const functions = require('firebase-functions');
const admin = require('firebase-admin');

const db = admin.firestore();

exports.onInvoiceUpdate = functions.firestore
  .document('invoices/{invoiceId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();

    // If advance_paid or paid_amount increased, we can consider it a payment success
    const beforePaid = beforeData.advance_paid || beforeData.paid_amount || 0;
    const afterPaid = afterData.advance_paid || afterData.paid_amount || 0;

    if (afterPaid > beforePaid) {
      try {
        const userDoc = await db.collection('users').doc(afterData.client_id).get();
        if (!userDoc.exists) return null;
        
        const userData = userDoc.data();
        if (!userData.email) return null;

        const { sendEmail } = require('../email/sendEmail');
        const { paymentSuccessTemplate } = require('../email/templates');

        const requestNumber = afterData.request_number || 'Unknown';
        const amountPaid = afterPaid - beforePaid;

        await sendEmail(
          userData.email,
          `Payment Successful - ${requestNumber}`,
          paymentSuccessTemplate(amountPaid, requestNumber),
          'payment_success'
        );
        
        return null;
      } catch (error) {
        console.error('Error sending payment success email:', error);
        return null;
      }
    }
    
    return null;
  });
