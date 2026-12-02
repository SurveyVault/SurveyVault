'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { getPaymentOrder } = require('./paymentOrder');
const { fetchCashfreeOrder } = require('./cashfreeClient');
const { readCashfreeConfig, cashfreeConfigurationError } = require('./cashfreeConfig');
const { assertPaymentOrderOwnership } = require('./paymentValidation');
const { processInvoicePayment } = require('./paymentProcessors');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

const INVOICE_PURPOSES = new Set(['invoice', 'token_invoice', 'subscription_invoice']);

exports.verifyPayment = async (data, context) => {
  const payload = data || {};
  const orderId = payload.order_id;
  if (!orderId) {
    throw new HttpsError('invalid-argument', 'Order ID is required.');
  }

  const { configured } = readCashfreeConfig();
  if (!configured) {
    throw new HttpsError('failed-precondition', cashfreeConfigurationError());
  }

  const db = admin.firestore();
  const storedOrder = await getPaymentOrder(db, orderId);
  if (!storedOrder) {
    throw new HttpsError('not-found', 'Payment order not found.');
  }

  const order = assertPaymentOrderOwnership(storedOrder.data, {
    payerUid: context.auth ? context.auth.uid : null,
  });

  if (!INVOICE_PURPOSES.has(order.purpose)) {
    throw new HttpsError('invalid-argument', 'This order is not an invoice payment.');
  }

  if (payload.invoice_id && payload.invoice_id !== order.invoice_id) {
    throw new HttpsError('invalid-argument', 'Invoice does not match the payment order.');
  }

  if (payload.client_id && order.customer_uid && order.customer_uid !== 'public' &&
      payload.client_id !== order.customer_uid) {
    throw new HttpsError('permission-denied', 'Payment order belongs to another customer.');
  }

  const cashfreeOrder = await fetchCashfreeOrder(orderId);

  try {
    return await processInvoicePayment({
      db,
      order,
      cashfreeOrder,
      actorUid: context.auth ? context.auth.uid : 'cashfree_public',
    });
  } catch (error) {
    console.error('verifyPayment error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', `Backend error: ${error.message || error}`);
  }
};
