'use strict';

const { FieldValue } = require('firebase-admin/firestore');
const { safeEnqueueDelivery } = require('../utils/notificationOutbox');
const {
  amountsEqual,
  assertCashfreeOrderVerified,
  assertInvoicePayable,
  assertInvoiceSnapshot,
  assertOrderProcessable,
  isTrustedExpertInvoice,
  roundMoney,
} = require('./paymentValidation');
const { paymentOrderRef } = require('./paymentOrder');

function isRealClientId(clientId) {
  return Boolean(clientId) && !String(clientId).startsWith('CUSTOM_') && String(clientId) !== 'public';
}

async function enqueuePaymentNotifications(db, config, deps = {}) {
  const safeEnqueue = deps.safeEnqueueDelivery || safeEnqueueDelivery;
  const deliveries = [];

  if (isRealClientId(config.clientId)) {
    deliveries.push({
      userIds: [config.clientId],
      title: config.clientTitle,
      message: config.clientMessage,
      type: config.type,
      link: config.link,
      sendEmail: config.sendEmail !== false,
      createdBy: 'system',
      idempotencyKey: `${config.idempotencyBase}:client`,
    });
  }

  deliveries.push({
    admin: true,
    userIds: [],
    title: config.adminTitle,
    message: config.adminMessage,
    type: config.type,
    link: '/admin/payments',
    sendEmail: false,
    createdBy: 'system',
    idempotencyKey: `${config.idempotencyBase}:admins`,
  });

  for (const delivery of deliveries) {
    try {
      await safeEnqueue(db, delivery, deps);
    } catch (error) {
      console.error('[paymentProcessors] notification enqueue failed:', error.message);
    }
  }
}

async function updateServiceRequests(db, invoice, { fileAccess, complete, tokenPaid }) {
  const docIds = new Set(Array.isArray(invoice.request_ids) ? invoice.request_ids.filter(Boolean) : []);
  const updates = [];
  for (const docId of docIds) {
    updates.push(db.collection('service_requests').doc(docId));
  }
  if (invoice.request_id && !docIds.has(invoice.request_id) && !invoice.request_ids?.length) {
    const snap = await db.collection('service_requests')
      .where('request_id', '==', invoice.request_id)
      .limit(5)
      .get();
    snap.forEach((docSnap) => updates.push(docSnap.ref));
  }
  for (const ref of updates) {
    try {
      const snap = await ref.get();
      if (!snap.exists) continue;
      const current = snap.data() || {};
      const data = {};
      if (fileAccess) data.file_access_granted = true;
      if (complete) data.status = 'completed';
      if (tokenPaid) data.token_paid = true;
      if (tokenPaid && !complete && current.status === 'pending_payment') {
        data.status = 'pending';
      }
      const rawDate = current.expected_completion_date || invoice.expected_completion_date || '';
      const dateText = typeof rawDate === 'string' ? rawDate.trim() : '';
      if (dateText) {
        data.expected_completion_date = dateText;
        data.schedule_confirmed = true;
        data.schedule_confirmed_at = FieldValue.serverTimestamp();
      }
      if (Object.keys(data).length === 0) continue;
      await ref.update(data);
    } catch (error) {
      console.error('[paymentProcessors] service request update failed:', ref.path, error.message);
    }
  }
}

async function activateSubscription(db, invoice) {
  if (!invoice.subscription_id) return;
  try {
    await db.collection('subscriptions').doc(invoice.subscription_id).update({
      status: 'active',
      last_payment_invoice_id: invoice.invoice_id || '',
      last_paid_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error('[paymentProcessors] subscription activation failed:', invoice.subscription_id, error.message);
  }
}

async function processVaultTopUp({ db, order, cashfreeOrder, actorUid = null, deps = {} }) {
  const paidAmount = assertCashfreeOrderVerified(order, cashfreeOrder);
  const userId = order.customer_uid;

  const result = await db.runTransaction(async (transaction) => {
    const orderSnap = await transaction.get(paymentOrderRef(db, order.order_id));
    if (!orderSnap.exists) {
      throw new Error('Payment order no longer exists.');
    }
    const state = assertOrderProcessable(orderSnap.data());
    if (state.alreadyProcessed) {
      return { alreadyProcessed: true, amount: state.amount };
    }

    const userRef = db.collection('users').doc(userId);
    const userSnap = await transaction.get(userRef);
    if (!userSnap.exists) {
      throw new Error('User not found.');
    }

    const userData = userSnap.data();
    const currentBalance = roundMoney(userData.vault_balance || 0);
    const newBalance = roundMoney(currentBalance + paidAmount);
    const ledgerRef = db.collection('wallet_transactions').doc(`vault_${order.order_id}`);
    const ledgerSnap = await transaction.get(ledgerRef);

    if (!ledgerSnap.exists) {
      transaction.update(userRef, { vault_balance: newBalance, updated_at: FieldValue.serverTimestamp() });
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
        payment_order_id: order.order_id,
        created_at: FieldValue.serverTimestamp(),
      });
    }

    transaction.update(orderSnap.ref, {
      status: 'processed',
      processed_at: FieldValue.serverTimestamp(),
      processed_by: actorUid || 'cashfree_webhook',
      settlement_source: 'cashfree',
    });

    return {
      alreadyProcessed: false,
      amount: paidAmount,
      balanceBefore: currentBalance,
      balanceAfter: ledgerSnap.exists ? currentBalance : newBalance,
    };
  });

  if (!result.alreadyProcessed) {
    await enqueuePaymentNotifications(db, {
      idempotencyBase: `vault-topup:${order.order_id}`,
      clientId: userId,
      clientTitle: 'Wallet Top-up Successful',
      clientMessage: `Your wallet has been topped up with Rs.${paidAmount}.`,
      type: 'wallet_topup',
      link: '/client/vault',
      adminTitle: 'Wallet Top-up Completed',
      adminMessage: `Rs.${paidAmount} was added to the wallet of ${userId}.`,
    }, deps);
  }

  return { success: true, ...result };
}

async function processInvoicePayment({ db, order, cashfreeOrder, actorUid = null, deps = {} }) {
  const paidAmount = assertCashfreeOrderVerified(order, cashfreeOrder);
  const invoiceId = order.invoice_id;

  if (!invoiceId) {
    throw new Error('Payment order is not linked to an invoice.');
  }

  const result = await db.runTransaction(async (transaction) => {
    const orderSnap = await transaction.get(paymentOrderRef(db, order.order_id));
    if (!orderSnap.exists) {
      throw new Error('Payment order no longer exists.');
    }
    const state = assertOrderProcessable(orderSnap.data());
    if (state.alreadyProcessed) {
      return { alreadyProcessed: true };
    }

    const invoiceRef = db.collection('invoices').doc(invoiceId);
    const invoiceSnap = await transaction.get(invoiceRef);
    if (!invoiceSnap.exists) {
      throw new Error('Invoice not found.');
    }
    const invoice = invoiceSnap.data();

    assertInvoiceSnapshot(invoice, order.invoice_snapshot);
    const payable = assertInvoicePayable(invoice);
    if (!amountsEqual(payable, paidAmount)) {
      throw new Error('Payment amount does not match the invoice payable amount.');
    }

    const updatedAdvancePaid = roundMoney((invoice.advance_paid || 0) + paidAmount);
    const newBalanceDue = roundMoney(Math.max(0, (invoice.total_amount || 0) - updatedAdvancePaid));
    const invoiceFullyPaid = newBalanceDue <= 0;
    const newInvoiceStatus = invoiceFullyPaid ? 'paid' : 'partial';
    const isTokenInvoice = invoice.payment_stage === 'token' || invoice.invoice_type === 'advance';
    const newClientStatus = (invoiceFullyPaid && !isTokenInvoice) ? 'active' : 'in-progress';
    const clientId = invoice.client_id || order.customer_uid;
    const trustedExpertInvoice = isTrustedExpertInvoice(invoice);

    const invoiceUpdate = {
      advance_paid: updatedAdvancePaid,
      balance_due: newBalanceDue,
      status: newInvoiceStatus,
      payment_mode: 'cashfree',
      cashfree_order_id: order.order_id,
      payment_type: invoiceFullyPaid ? 'full' : 'advance',
      paid_amount: updatedAdvancePaid,
      last_payment_audit: {
        order_id: order.order_id,
        payment_session_id: order.cashfree_payment_session_id || 'N/A',
        transaction_id: cashfreeOrder.cf_payment_id || 'N/A',
        payment_mode: 'cashfree',
        gateway_response: cashfreeOrder.order_status,
        timestamp: FieldValue.serverTimestamp(),
      },
      paid_at: FieldValue.serverTimestamp(),
      settlement_verified: true,
      settlement_source: 'cashfree',
      settlement_verified_at: FieldValue.serverTimestamp(),
      settlement_verified_by: actorUid || 'cashfree_webhook',
      updated_at: FieldValue.serverTimestamp(),
    };

    if (invoiceFullyPaid) {
      invoiceUpdate.invoice_type = 'final';
      invoiceUpdate.payment_stage = 'final';
    }

    transaction.update(invoiceRef, invoiceUpdate);

    if (isRealClientId(clientId)) {
      const userRef = db.collection('users').doc(clientId);
      const userSnap = await transaction.get(userRef);
      if (userSnap.exists) {
        const userUpdate = {
          status: newClientStatus,
          updated_at: FieldValue.serverTimestamp(),
        };
        if (invoiceFullyPaid && trustedExpertInvoice) {
          userUpdate.expert_access_granted = true;
        }
        transaction.update(userRef, userUpdate);
      }
    }

    transaction.update(orderSnap.ref, {
      status: 'processed',
      processed_at: FieldValue.serverTimestamp(),
      processed_by: actorUid || 'cashfree_webhook',
      settlement_source: 'cashfree',
    });

    return {
      alreadyProcessed: false,
      invoiceId,
      invoice,
      clientId,
      paidAmount,
      invoiceFullyPaid,
      isTokenInvoice,
      newInvoiceStatus,
      newClientStatus,
      requestIds: Array.isArray(invoice.request_ids) ? invoice.request_ids : [],
      trustedExpertInvoice,
    };
  });

  if (!result.alreadyProcessed) {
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

    const title = result.invoiceFullyPaid
      ? 'Payment Received - Account Active'
      : 'Advance Payment Received';
    const message = result.invoiceFullyPaid
      ? 'Full payment received. Your account is now active and survey documents are accessible.'
      : `Advance payment of Rs.${result.paidAmount} received. Your request is in progress.`;

    await enqueuePaymentNotifications(db, {
      idempotencyBase: `payment:${order.order_id}:${invoiceId}`,
      clientId: result.clientId,
      clientTitle: title,
      clientMessage: message,
      type: 'payment_success',
      link: '/client/invoice',
      adminTitle: 'Payment Received',
      adminMessage: `Payment of Rs.${result.paidAmount} received for Invoice ${result.invoice.invoice_id || invoiceId}.`,
    }, deps);
  }

  return {
    success: true,
    alreadyProcessed: result.alreadyProcessed,
    newStatus: result.newClientStatus,
    newInvoiceStatus: result.newInvoiceStatus,
    message: result.alreadyProcessed ? 'Already processed' : undefined,
  };
}

module.exports = {
  processVaultTopUp,
  processInvoicePayment,
  updateServiceRequests,
  activateSubscription,
  enqueuePaymentNotifications,
};
