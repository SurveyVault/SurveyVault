const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { notify, notifyAdmins } = require('../utils/notify');


exports.payInvoiceViaWallet = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be logged in.');
  }

  const { invoice_id, payment_type } = data;
  const client_id = context.auth.uid;

  if (!invoice_id) {
    throw new functions.https.HttpsError('invalid-argument', 'Invoice ID is required.');
  }

  try {
    const result = await admin.firestore().runTransaction(async (transaction) => {
      // 1. Get User Data
      const userRef = admin.firestore().collection('users').doc(client_id);
      const userDoc = await transaction.get(userRef);
      if (!userDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'User not found.');
      }
      const userData = userDoc.data();

      // 1b. Get Wallet Settings dynamically
      const settingsRef = admin.firestore().collection('settings').doc('wallet');
      const settingsDoc = await transaction.get(settingsRef);
      let globalDiscountPercent = 10; // Fallback
      if (settingsDoc.exists && settingsDoc.data().discount_percentage !== undefined) {
        globalDiscountPercent = settingsDoc.data().discount_percentage;
      }

      // 2. Get Invoice Data
      const invoiceRef = admin.firestore().collection('invoices').doc(invoice_id);
      const invoiceDoc = await transaction.get(invoiceRef);
      if (!invoiceDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Invoice not found.');
      }
      const inv = invoiceDoc.data();

      // 2b. Get associated Service Request (to update file access later if fully paid)
      let serviceReqRef = null;
      if (inv.request_id) {
        const reqQuery = admin.firestore().collection('service_requests').where('request_id', '==', inv.request_id);
        const reqSnap = await transaction.get(reqQuery);
        if (!reqSnap.empty) {
          serviceReqRef = reqSnap.docs[0].ref;
        }
      }

      if (inv.client_id !== client_id) {
        throw new functions.https.HttpsError('permission-denied', 'You do not have permission to pay this invoice.');
      }

      if (inv.balance_due <= 0) {
        throw new functions.https.HttpsError('failed-precondition', 'This invoice is already fully paid.');
      }

      // 3. Determine amount to pay and discount
      const isAdvance = inv.invoice_type === 'advance' || inv.payment_stage === 'token' || inv.service_type === 'call_experts';
      const isTokenPayment = isAdvance && (inv.advance_paid || 0) === 0;
      const isCallExperts = inv.service_id === 'call_experts' || inv.service_type === 'call_experts';

      const originalAmountToPay = isTokenPayment
        ? (inv.token_amount || inv.balance_due || 0)
        : (inv.balance_due || 0);

      let discountAmount = 0;
      let finalPayable = originalAmountToPay;
      let appliedDiscountPercent = 0;

      // Cashback is applied to all payments (except call experts)
      if (!isCallExperts) {
        // Give cashback only once per invoice (if not already given)
        if (isTokenPayment || (inv.wallet_cashback || 0) > 0) {
          appliedDiscountPercent = 0;
          discountAmount = 0;
        } else {
          appliedDiscountPercent = globalDiscountPercent;
          discountAmount = Math.round((inv.total_amount || 0) * (appliedDiscountPercent / 100));
        }
        // finalPayable is the same as originalAmountToPay for deduction, cashback is added back
        finalPayable = originalAmountToPay; 
      }

      // 4. Check Wallet Balance
      const currentBalance = userData.vault_balance || 0;
      if (currentBalance < finalPayable) {
        throw new functions.https.HttpsError('failed-precondition', `Insufficient wallet balance. You need ₹${finalPayable} to pay this invoice.`);
      }

      // 5. Compute new statuses and balances
      const newBalance = currentBalance - finalPayable + discountAmount; // Full deduction + cashback
      const updatedAdvancePaid = (inv.advance_paid || 0) + finalPayable;
      const updatedWalletDiscount = (inv.wallet_discount || 0) + discountAmount; // Keep tracking for records
      const newBalanceDue = Math.max(0, inv.total_amount - updatedAdvancePaid);
      const invoiceFullyPaid = newBalanceDue <= 0;
      const newInvoiceStatus = invoiceFullyPaid ? 'paid' : 'partial';
      const newClientStatus = invoiceFullyPaid ? 'active' : 'in-progress';
      const actualPaymentType = payment_type || (invoiceFullyPaid ? 'full' : 'advance');

      // 6. Apply Updates in Transaction
      // Deduct from wallet and track savings
      const currentSavings = userData.total_wallet_savings || 0;
      const newSavings = currentSavings + discountAmount;

      transaction.update(userRef, { 
        vault_balance: newBalance,
        total_wallet_savings: newSavings,
        status: newClientStatus,
        updated_at: FieldValue.serverTimestamp()
      });

      // Update invoice
      transaction.update(invoiceRef, {
        advance_paid: updatedAdvancePaid,
        balance_due: newBalanceDue,
        status: newInvoiceStatus,
        payment_mode: 'wallet',
        payment_type: actualPaymentType,
        wallet_cashback: updatedWalletDiscount, // Explicitly renamed for clarity if needed, or keep wallet_discount
        paid_amount: updatedAdvancePaid,
        updated_at: FieldValue.serverTimestamp()
      });

      // Grant file access on the request if fully paid (but not for token payments)
      if (invoiceFullyPaid && serviceReqRef && !isAdvance) {
        transaction.update(serviceReqRef, { file_access_granted: true });
      }

      // Create Ledger Entry for Payment
      const ledgerRef = admin.firestore().collection('wallet_transactions').doc();
      transaction.set(ledgerRef, {
        transaction_id: ledgerRef.id,
        user_id: client_id,
        invoice_id: invoice_id,
        transaction_type: inv.subscription_id ? 'Subscription Payment' : (isCallExperts ? 'Paid for Call Experts' : 'Wallet Payment'),
        original_amount: finalPayable,
        discount_percentage_used: 0,
        discount_amount: 0,
        final_amount: finalPayable,
        balance_before: currentBalance,
        balance_after: currentBalance - finalPayable,
        status: 'completed',
        created_at: FieldValue.serverTimestamp()
      });

      // Create Ledger Entry for Cashback (if any)
      if (discountAmount > 0) {
        const cashbackRef = admin.firestore().collection('wallet_transactions').doc();
        transaction.set(cashbackRef, {
          transaction_id: cashbackRef.id,
          user_id: client_id,
          invoice_id: invoice_id,
          transaction_type: 'Wallet Cashback',
          original_amount: discountAmount,
          discount_percentage_used: appliedDiscountPercent,
          discount_amount: 0,
          final_amount: discountAmount,
          balance_before: currentBalance - finalPayable,
          balance_after: newBalance,
          status: 'completed',
          created_at: FieldValue.serverTimestamp()
        });
      }

      return { 
        invoiceFullyPaid, 
        cashbackAmount: discountAmount,
        discountAmount, // added for line 200
        originalAmountToPay,
        finalPayable, // added for line 191
        newClientStatus, 
        newInvoiceStatus 
      };
    });

    // 7. Notification outside of transaction (best practice)
    const notifMsg = result.invoiceFullyPaid
      ? `✅ Full payment received via Wallet (Earned ₹${result.cashbackAmount} Cashback)! Your account is now ACTIVE.`
      : `✅ Token payment of ₹${result.originalAmountToPay} received via Wallet. Your request is in-progress.`;

    const db = admin.firestore();
    await notify(db, {
      userIds: [client_id],
      title: result.invoiceFullyPaid ? 'Wallet Payment Received' : 'Token Paid via Wallet',
      message: notifMsg,
      type: 'wallet_payment',
      link: '/payments',
      sendEmail: true
    });

    await notifyAdmins(db, {
      title: 'Wallet Payment Received',
      message: `Client paid ₹${result.finalPayable} via Wallet for Invoice ${invoice_id}.`,
      type: 'wallet_payment',
      link: '/admin/payments'
    });

    return { 
      success: true, 
      newStatus: result.newClientStatus, 
      newInvoiceStatus: result.newInvoiceStatus,
      discount_applied: result.discountAmount > 0
    };

  } catch (error) {
    console.error('payInvoiceViaWallet error:', error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', `Backend error: ${error.message || error}`);
  }
};
