const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { notify } = require('../utils/notify');


exports.verifyVaultPayment = async (data, context) => {
  const db = admin.firestore();
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
  }

  const {
    order_id,
    amount_paid,
  } = data;

  const appId = process.env.CASHFREE_APP_ID || "12930774796114f6be179a4a3a17703921";
  const secretKey = process.env.CASHFREE_SECRET_KEY || "cfsk_ma_prod_4068e1f2bfde3ecc5face1daed767856_d3a3532b";
  
  const isProd = appId && !appId.startsWith("TEST");
  const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

  try {
    // 1. Fetch order from Cashfree API to verify status
    const response = await fetch(`${baseUrl}/orders/${order_id}`, {
      method: 'GET',
      headers: {
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
        'Accept': 'application/json'
      }
    });

    const orderData = await response.json();

    if (!response.ok || orderData.order_status !== 'PAID') {
      console.error('Cashfree Verification Failed. Status:', orderData.order_status);
      throw new functions.https.HttpsError('invalid-argument', 'Payment is not marked as PAID in Cashfree.');
    }

    const paidAmount = Number(amount_paid) || 0;
    if (paidAmount <= 0) {
      throw new functions.https.HttpsError('invalid-argument', 'Invalid payment amount.');
    }

    const userId = context.auth.uid;
    const userRef = admin.firestore().collection('users').doc(userId);
    
    // Run in a transaction to ensure atomic updates to the vault balance and ledger
    await admin.firestore().runTransaction(async (transaction) => {
      const userDoc = await transaction.get(userRef);
      if (!userDoc.exists) {
        throw new Error('User not found');
      }

      const userData = userDoc.data();
      const currentBalance = userData.vault_balance || 0;
      const newBalance = currentBalance + paidAmount;

      // Update user's vault balance
      transaction.update(userRef, { vault_balance: newBalance });

      // Create a ledger entry
      const ledgerRef = admin.firestore().collection('wallet_transactions').doc();
      transaction.set(ledgerRef, {
        transaction_id: ledgerRef.id,
        user_id: userId,
        invoice_id: null,
        transaction_type: 'Wallet Topup',
        original_amount: paidAmount,
        discount_percentage_used: 0,
        discount_amount: 0,
        final_amount: paidAmount,
        balance_before: currentBalance,
        balance_after: newBalance,
        status: 'completed',
        created_at: FieldValue.serverTimestamp()
      });
    });

    await notify(db, {
      userIds: [userId],
      title: 'Wallet Top-up Successful',
      message: `Your wallet has been topped up with ₹${paidAmount}.`,
      type: 'wallet_topup',
      link: '/wallet',
      sendEmail: true
    });

    return { success: true };
  } catch (error) {
    console.error('Vault Payment verification error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', `Backend error: ${error.message || error}`);
  }
};
