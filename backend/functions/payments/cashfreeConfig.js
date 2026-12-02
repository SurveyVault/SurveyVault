'use strict';
const { CASHFREE_APP_ID, CASHFREE_SECRET_KEY } = require('../secrets');

const PRODUCTION_BASE_URL = 'https://api.cashfree.com/pg';
const SANDBOX_BASE_URL = 'https://sandbox.cashfree.com/pg';

function readCashfreeConfig() {
  const appId = String(CASHFREE_APP_ID.value() || '').trim();
  const secretKey = String(CASHFREE_SECRET_KEY.value() || '').trim();
  const isProduction = Boolean(appId && !appId.startsWith('TEST'));

  return {
    appId,
    secretKey,
    isProduction,
    configured: Boolean(appId && secretKey),
    baseUrl: isProduction ? PRODUCTION_BASE_URL : SANDBOX_BASE_URL,
  };
}

function cashfreeConfigurationError() {
  return 'Cashfree payment configuration is unavailable. Set the CASHFREE_APP_ID and CASHFREE_SECRET_KEY secrets before processing payments.';
}

module.exports = {
  readCashfreeConfig,
  cashfreeConfigurationError,
  PRODUCTION_BASE_URL,
  SANDBOX_BASE_URL,
};
