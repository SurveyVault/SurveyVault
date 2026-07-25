const functions = require('firebase-functions');
const admin = require('firebase-admin');

const db = admin.firestore();

exports.onInvoiceUpdate = functions.firestore
  .document('invoices/{invoiceId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();

    // We skip sending payment success notifications here to avoid duplicates.
    // Notifications are handled centrally in verifyPayment, payInvoiceViaWallet, and updateStatus.
    
    return null;
  });
