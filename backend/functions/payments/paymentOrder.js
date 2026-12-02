'use strict';

const { FieldValue } = require('firebase-admin/firestore');
const { invoiceSnapshot, roundMoney, normalizeCurrency, CURRENCY } = require('./paymentValidation');

const PAYMENT_ORDERS = 'payment_orders';

function paymentOrderRef(db, orderId) {
  return db.collection(PAYMENT_ORDERS).doc(orderId);
}

async function getPaymentOrder(db, orderId) {
  if (!orderId) return null;
  const snap = await paymentOrderRef(db, orderId).get();
  return snap.exists ? { ref: snap.ref, data: snap.data() } : null;
}

async function recordPendingPaymentOrder(db, {
  orderId,
  amount,
  currency = CURRENCY,
  purpose,
  customerUid,
  payerUid = null,
  allowPublic = false,
  invoiceId = null,
  invoice = null,
  receipt = '',
  environment = '',
}) {
  const ref = paymentOrderRef(db, orderId);
  await ref.set({
    order_id: orderId,
    amount: roundMoney(amount),
    currency: normalizeCurrency(currency),
    purpose,
    customer_uid: customerUid || '',
    payer_uid: payerUid || null,
    allow_public: Boolean(allowPublic),
    invoice_id: invoiceId || null,
    invoice_snapshot: invoice ? invoiceSnapshot(invoice) : null,
    receipt: String(receipt || '').slice(0, 120),
    status: 'pending',
    environment: environment || '',
    cashfree_payment_session_id: '',
    created_at: FieldValue.serverTimestamp(),
  });
  return ref;
}

async function attachPaymentSession(db, orderId, { sessionId, environment }) {
  await paymentOrderRef(db, orderId).update({
    cashfree_payment_session_id: sessionId || '',
    environment: environment || '',
    updated_at: FieldValue.serverTimestamp(),
  });
}

async function markPaymentOrderFailed(db, orderId, reason = '') {
  try {
    await paymentOrderRef(db, orderId).update({
      status: 'failed',
      failure_reason: String(reason || '').slice(0, 300),
      updated_at: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error('[paymentOrder] failed to mark order failed:', orderId, error);
  }
}

module.exports = {
  PAYMENT_ORDERS,
  paymentOrderRef,
  getPaymentOrder,
  recordPendingPaymentOrder,
  attachPaymentSession,
  markPaymentOrderFailed,
};
