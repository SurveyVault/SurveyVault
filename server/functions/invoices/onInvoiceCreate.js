const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');
const { invoiceGeneratedTemplate } = require('../email/templates');


exports.onInvoiceCreate = functions.firestore
  .document('invoices/{invoiceId}')
  .onCreate(async (snap, context) => {
    const invoiceData = snap.data();
    
    try {
      const userDoc = await admin.firestore().collection('users').doc(invoiceData.client_id).get();
      if (!userDoc.exists) return null;
      
      const userData = userDoc.data();
      const requestNumber = invoiceData.request_id || invoiceData.request_number || 'Unknown';
      const firstName = userData.name ? userData.name.split(' ')[0] : 'Client';

      const db = admin.firestore();
      await notify(db, {
        userIds: [invoiceData.client_id],
        title: `New Invoice Generated - ${requestNumber}`,
        message: `A new invoice for ₹${invoiceData.total_amount} has been generated.`,
        type: 'invoice_generated',
        link: '/payments',
        sendEmail: true,
        htmlContent: invoiceGeneratedTemplate(requestNumber, invoiceData.total_amount, firstName)
      });
      
      return null;
    } catch (error) {
      console.error('Error sending invoice generated notification:', error);
      return null;
    }
  });
