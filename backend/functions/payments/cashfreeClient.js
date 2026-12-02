'use strict';

const functions = require('firebase-functions');
const { readCashfreeConfig, cashfreeConfigurationError } = require('./cashfreeConfig');

const { HttpsError } = functions.https;

async function fetchCashfreeOrder(orderId) {
  const { appId, secretKey, configured, baseUrl } = readCashfreeConfig();
  if (!configured) {
    throw new HttpsError('failed-precondition', cashfreeConfigurationError());
  }
  if (!orderId) {
    throw new HttpsError('invalid-argument', 'Order ID is required.');
  }

  const response = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: {
      'x-client-id': appId,
      'x-client-secret': secretKey,
      'x-api-version': '2023-08-01',
      'Accept': 'application/json',
    },
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch (error) {
    throw new HttpsError('internal', `Cashfree returned an invalid response (${response.status}).`);
  }

  if (!response.ok) {
    console.error('[Cashfree] order lookup failed:', response.status, data.message || data);
    throw new HttpsError('failed-precondition', data.message || 'Unable to fetch payment order from Cashfree.');
  }

  return data;
}

module.exports = { fetchCashfreeOrder };
