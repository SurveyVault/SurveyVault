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
      const isSubscription = !!invoiceData.subscription_id;
      const itemName = invoiceData.items && invoiceData.items.length > 0 ? invoiceData.items[0].description : '';
      
      let serviceLabel = invoiceData.request_id || invoiceData.request_number || 'Unknown';
      if (isSubscription) {
          serviceLabel = itemName.replace('Subscription Fee: ', '') || 'Subscription Package';
      }
      
      const firstName = userData.name ? userData.name.split(' ')[0] : 'Client';

      const db = admin.firestore();
      await notify(db, {
        userIds: [invoiceData.client_id],
        title: `New Invoice Generated - ${serviceLabel}`,
        message: `A new invoice for ₹${invoiceData.total_amount} has been generated.`,
        type: 'invoice_generated',
        link: '/client/dashboard',
        sendEmail: true,
        htmlContent: invoiceGeneratedTemplate(serviceLabel, invoiceData.total_amount, firstName, isSubscription)
      });
      
      return null;
    } catch (error) {
      console.error('Error sending invoice generated notification:', error);
      return null;
    }
  });
