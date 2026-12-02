'use strict';

const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { getPaymentOrder } = require('./paymentOrder');
const { fetchCashfreeOrder } = require('./cashfreeClient');
const { readCashfreeConfig, cashfreeConfigurationError } = require('./cashfreeConfig');
const { assertPaymentOrderOwnership } = require('./paymentValidation');
const { processVaultTopUp } = require('./paymentProcessors');

const { HttpsError } = functions.https;

if (!admin.apps.length) {
  admin.initializeApp();
}

exports.verifyVaultPayment = async (data, context) => {
  if (!context.auth) {
    throw new HttpsError('unauthenticated', 'User must be logged in.');
  }

  const orderId = data && data.order_id;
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
    customerUid: context.auth.uid,
  });

  if (order.purpose !== 'vault_topup') {
    throw new HttpsError('invalid-argument', 'This order is not a wallet top-up.');
  }

  const cashfreeOrder = await fetchCashfreeOrder(orderId);

  try {
    return await processVaultTopUp({
      db,
      order,
      cashfreeOrder,
      actorUid: context.auth.uid,
    });
  } catch (error) {
    console.error('Vault Payment verification error:', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', `Backend error: ${error.message || error}`);
  }
};
