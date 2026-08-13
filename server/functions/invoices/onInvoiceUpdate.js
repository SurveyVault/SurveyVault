const functions = require('firebase-functions');
const admin = require('firebase-admin');


exports.onInvoiceUpdate = functions.firestore
  .document('invoices/{invoiceId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();

    // Check if invoice became fully paid
    if (beforeData.status !== 'paid' && afterData.status === 'paid') {
      const isFinal = afterData.invoice_type === 'final' || afterData.payment_stage === 'full' || afterData.payment_stage === 'remaining';
      if (isFinal && afterData.client_id) {
         try {
            const { handleReferralReward } = require('../utils/referrals');
            await handleReferralReward(afterData.client_id, afterData.request_id || afterData.request_ids?.[0] || afterData.invoice_id);
         } catch (e) {
            console.error('Referral reward error on invoice paid:', e);
         }
      }
    }

    // We skip sending payment success notifications here to avoid duplicates.
    // Notifications are handled centrally in verifyPayment, payInvoiceViaWallet, and updateStatus.
    
    return null;
  });
