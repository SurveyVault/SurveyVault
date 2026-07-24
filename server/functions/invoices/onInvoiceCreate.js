const functions = require('firebase-functions');
const admin = require('firebase-admin');

const db = admin.firestore();

exports.onInvoiceCreate = functions.firestore
  .document('invoices/{invoiceId}')
  .onCreate(async (snap, context) => {
    const invoiceData = snap.data();
    
    try {
      const userDoc = await db.collection('users').doc(invoiceData.client_id).get();
      if (!userDoc.exists) return null;
      
      const userData = userDoc.data();
      if (!userData.email) return null;

      const { sendEmail } = require('../email/sendEmail');
      const { invoiceGeneratedTemplate } = require('../email/templates');

      const requestNumber = invoiceData.request_id || invoiceData.request_number || 'Unknown';
      const firstName = userData.name ? userData.name.split(' ')[0] : 'Client';

      await sendEmail(
        userData.email,
        `New Invoice Generated - ${requestNumber}`,
        invoiceGeneratedTemplate(requestNumber, invoiceData.total_amount, firstName),
        'invoice_generated'
      );
      
      return null;
    } catch (error) {
      console.error('Error sending invoice generated email:', error);
      return null;
    }
  });
