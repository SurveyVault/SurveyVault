'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { FieldValue } = require('firebase-admin/firestore');
const { enqueuePaymentNotifications } = require('./paymentProcessors');
const {
  assertInvoicePayable,
  calculateWalletCashback,
  isTrustedExpertInvoice,
  roundMoney,
} = require('./paymentValidation');
const { updateServiceRequests, activateSubscription } = require('./paymentProcessors');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

async function _handler(data, context, deps = {}) {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'User must be logged in.');
  }

  const invoiceId = data && data.invoice_id;
  const clientId = context.auth.uid;

  if (!invoiceId) {
    throw new HttpsError('invalid-argument', 'Invoice ID is required.');
  }

  const db = deps.db || admin.firestore();

  try {
    const result = await db.runTransaction(async (transaction) => {
      const userRef = db.collection('users').doc(clientId);
      const userDoc = await transaction.get(userRef);
      if (!userDoc.exists) {
        throw new HttpsError('not-found', 'User not found.');
      }
      const userData = userDoc.data();

      const settingsRef = db.collection('settings').doc('wallet');
      const settingsDoc = await transaction.get(settingsRef);
      let globalDiscountPercent = 0;
      if (settingsDoc.exists && settingsDoc.data().discount_percentage !== undefined) {
        globalDiscountPercent = Number(settingsDoc.data().discount_percentage) || 0;
      }

      const invoiceRef = db.collection('invoices').doc(invoiceId);
      const invoiceDoc = await transaction.get(invoiceRef);
      if (!invoiceDoc.exists) {
        throw new HttpsError('not-found', 'Invoice not found.');
      }
      const inv = invoiceDoc.data();

      if (inv.client_id !== clientId) {
        throw new HttpsError('permission-denied', 'You do not have permission to pay this invoice.');
      }

      const payable = assertInvoicePayable(inv);

      const paymentLedgerRef = db.collection('wallet_transactions').doc(`wallet_payment_${invoiceId}`);
      const cashbackLedgerRef = db.collection('wallet_transactions').doc(`wallet_cashback_${invoiceId}`);
      const paymentLedgerSnap = await transaction.get(paymentLedgerRef);
      if (paymentLedgerSnap.exists) {
        throw new HttpsError('already-exists', 'This invoice has already been paid from the wallet.');
      }

      const isTokenPayment = (inv.invoice_type === 'advance' || inv.payment_stage === 'token') &&
        (inv.advance_paid || 0) === 0;
      const isCallExperts = inv.service_id === 'call_experts' || inv.service_type === 'call_experts';
      const alreadyGranted = (inv.wallet_cashback || 0) > 0;

      const cashback = calculateWalletCashback({
        payable,
        percent: globalDiscountPercent,
        alreadyGranted,
        isTokenPayment,
        isCallExperts,
      });

      const currentBalance = roundMoney(userData.vault_balance || 0);
      if (currentBalance < payable) {
        throw new HttpsError(
          'failed-precondition',
          `Insufficient wallet balance. You need Rs.${payable} to pay this invoice.`
        );
      }

      const newBalance = roundMoney(currentBalance - payable + cashback.amount);
      const updatedAdvancePaid = roundMoney((inv.advance_paid || 0) + payable);
      const updatedWalletCashback = roundMoney((inv.wallet_cashback || 0) + cashback.amount);
      const newBalanceDue = roundMoney(Math.max(0, roundMoney(inv.total_amount) - updatedAdvancePaid));
      const invoiceFullyPaid = newBalanceDue <= 0;
      const newInvoiceStatus = invoiceFullyPaid ? 'paid' : 'partial';
      const isTokenInvoice = inv.payment_stage === 'token' || inv.invoice_type === 'advance';
      const newClientStatus = (invoiceFullyPaid && !isTokenInvoice) ? 'active' : 'in-progress';
      const requestedPaymentType = data && data.payment_type;
      const actualPaymentType = requestedPaymentType || (invoiceFullyPaid ? 'full' : 'advance');
      const trustedExpertInvoice = isTrustedExpertInvoice(inv);

      const userUpdate = {
        vault_balance: newBalance,
        total_wallet_savings: roundMoney((userData.total_wallet_savings || 0) + cashback.amount),
        status: newClientStatus,
        updated_at: FieldValue.serverTimestamp(),
      };
      if (invoiceFullyPaid && trustedExpertInvoice) {
        userUpdate.expert_access_granted = true;
      }
      transaction.update(userRef, userUpdate);

      const invoiceUpdate = {
        advance_paid: updatedAdvancePaid,
        balance_due: newBalanceDue,
        status: newInvoiceStatus,
        payment_mode: 'wallet',
        payment_type: actualPaymentType,
        wallet_cashback: updatedWalletCashback,
        paid_amount: updatedAdvancePaid,
        paid_at: FieldValue.serverTimestamp(),
        settlement_verified: true,
        settlement_source: 'wallet',
        settlement_verified_at: FieldValue.serverTimestamp(),
        settlement_verified_by: clientId,
        updated_at: FieldValue.serverTimestamp(),
      };
      if (invoiceFullyPaid) {
        invoiceUpdate.invoice_type = 'final';
        invoiceUpdate.payment_stage = 'final';
      }
      transaction.update(invoiceRef, invoiceUpdate);

      transaction.set(paymentLedgerRef, {
        transaction_id: paymentLedgerRef.id,
        user_id: clientId,
        invoice_id: invoiceId,
        transaction_type: inv.subscription_id
          ? 'Subscription Payment'
          : (isCallExperts ? 'Paid for Call Experts' : 'Wallet Payment'),
        original_amount: payable,
        discount_percentage_used: cashback.percent,
        discount_amount: cashback.amount,
        final_amount: payable,
        balance_before: currentBalance,
        balance_after: roundMoney(currentBalance - payable),
        status: 'completed',
        created_at: FieldValue.serverTimestamp(),
      });

      if (cashback.amount > 0) {
        transaction.set(cashbackLedgerRef, {
          transaction_id: cashbackLedgerRef.id,
          user_id: clientId,
          invoice_id: invoiceId,
          transaction_type: 'Wallet Cashback',
          original_amount: cashback.amount,
          discount_percentage_used: cashback.percent,
          discount_amount: 0,
          final_amount: cashback.amount,
          balance_before: roundMoney(currentBalance - payable),
          balance_after: newBalance,
          status: 'completed',
          created_at: FieldValue.serverTimestamp(),
        });
      }

      return {
        invoice: inv,
        invoiceFullyPaid,
        isTokenInvoice,
        trustedExpertInvoice,
        cashbackAmount: cashback.amount,
        payable,
        originalAmountToPay: payable,
        newClientStatus,
        newInvoiceStatus,
      };
    });

    if (result.invoiceFullyPaid) {
      if (result.isTokenInvoice) {
        await updateServiceRequests(db, result.invoice, { tokenPaid: true });
      } else {
        await updateServiceRequests(db, result.invoice, { fileAccess: true, complete: true });
        await activateSubscription(db, result.invoice);
      }
    } else {
      await updateServiceRequests(db, result.invoice, {});
    }

    const cashbackText = result.cashbackAmount > 0
      ? ` Cashback of Rs.${result.cashbackAmount} added to your wallet.`
      : '';
    const notifMsg = result.invoiceFullyPaid
      ? `Full payment of Rs.${result.payable} received via Wallet.${cashbackText} Your account is now active.`
      : `Payment of Rs.${result.payable} received via Wallet.${cashbackText} Your request is in progress.`;

    await enqueuePaymentNotifications(db, {
      idempotencyBase: `wallet-payment:${invoiceId}`,
      clientId,
      clientTitle: result.invoiceFullyPaid ? 'Wallet Payment Received' : 'Token Paid via Wallet',
      clientMessage: notifMsg,
      type: 'wallet_payment',
      link: '/client/invoice',
      adminTitle: 'Wallet Payment Received',
      adminMessage: `Client paid Rs.${result.payable} via Wallet for Invoice ${result.invoice.invoice_id || invoiceId}.`,
    }, deps);

    return {
      success: true,
      newStatus: result.newClientStatus,
      newInvoiceStatus: result.newInvoiceStatus,
      discount_applied: result.cashbackAmount > 0,
      cashback_amount: result.cashbackAmount,
    };
  } catch (error) {
    console.error('payInvoiceViaWallet error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', `Backend error: ${error.message || error}`);
  }
}

exports.payInvoiceViaWallet = (data, context) => _handler(data, context);
exports._handler = _handler;
