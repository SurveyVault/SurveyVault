'use strict';
const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const ORIGINAL_APP_ID = process.env.CASHFREE_APP_ID;
const ORIGINAL_SECRET_KEY = process.env.CASHFREE_SECRET_KEY;

process.env.CASHFREE_APP_ID = ORIGINAL_APP_ID || 'test-fixture-app-id';
process.env.CASHFREE_SECRET_KEY = ORIGINAL_SECRET_KEY || 'test-fixture-secret-key';

const {
  readCashfreeConfig,
  cashfreeConfigurationError,
  PRODUCTION_BASE_URL,
  SANDBOX_BASE_URL,
} = require('../cashfreeConfig');
const { createOrder } = require('../createOrder');
const { verifyPayment } = require('../verifyPayment');
const { verifyVaultPayment } = require('../verifyVaultPayment');
const { cashfreeWebhook } = require('../webhook');
const secrets = require('../../secrets');
const functionsIndex = require('../../index');

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

function fakeResponse() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
}

function secretKeys(fn) {
  return (fn.__endpoint?.secretEnvironmentVariables || [])
    .map((secret) => secret.key)
    .sort();
}

beforeEach(() => {
  delete process.env.CASHFREE_APP_ID;
  delete process.env.CASHFREE_SECRET_KEY;
});

afterEach(() => {
  restoreEnv('CASHFREE_APP_ID', ORIGINAL_APP_ID);
  restoreEnv('CASHFREE_SECRET_KEY', ORIGINAL_SECRET_KEY);
});

describe('Cashfree payment secret configuration', () => {
  test('payment secret group contains only Cashfree credentials', () => {
    assert.deepEqual(
      secrets.PAYMENT_SECRETS.map((secret) => secret.name).sort(),
      ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY'],
    );
  });

  test('missing credentials fail the configuration check safely', () => {
    const config = readCashfreeConfig();

    assert.equal(config.appId, '');
    assert.equal(config.secretKey, '');
    assert.equal(config.configured, false);
    assert.equal(config.baseUrl, SANDBOX_BASE_URL);
    assert.equal(cashfreeConfigurationError().includes('CASHFREE_APP_ID'), true);
    assert.equal(cashfreeConfigurationError().includes('CASHFREE_SECRET_KEY'), true);
  });

  test('partial credentials are not considered configured', () => {
    process.env.CASHFREE_APP_ID = 'fixture-app-id';

    const config = readCashfreeConfig();

    assert.equal(config.appId, 'fixture-app-id');
    assert.equal(config.secretKey, '');
    assert.equal(config.configured, false);
  });

  test('test credentials select the sandbox endpoint', () => {
    process.env.CASHFREE_APP_ID = 'TEST-fixture-app-id';
    process.env.CASHFREE_SECRET_KEY = 'fixture-secret-key';

    const config = readCashfreeConfig();

    assert.equal(config.configured, true);
    assert.equal(config.isProduction, false);
    assert.equal(config.baseUrl, SANDBOX_BASE_URL);
  });

  test('non-test credentials select the production endpoint', () => {
    process.env.CASHFREE_APP_ID = 'fixture-live-app-id';
    process.env.CASHFREE_SECRET_KEY = 'fixture-secret-key';

    const config = readCashfreeConfig();

    assert.equal(config.configured, true);
    assert.equal(config.isProduction, true);
    assert.equal(config.baseUrl, PRODUCTION_BASE_URL);
  });

  test('credentials are trimmed before use', () => {
    process.env.CASHFREE_APP_ID = '  TEST-fixture-app-id  ';
    process.env.CASHFREE_SECRET_KEY = '  fixture-secret-key  ';

    const config = readCashfreeConfig();

    assert.equal(config.appId, 'TEST-fixture-app-id');
    assert.equal(config.secretKey, 'fixture-secret-key');
  });
});

describe('Cashfree payment configuration behavior', () => {
  test('order creation rejects missing configuration before contacting Cashfree', async () => {
    await assert.rejects(
      createOrder(
        { purpose: 'vault_topup', amount: 100, phone: '9999999999' },
        { auth: { uid: 'client1' } },
      ),
      (error) => error.code === 'failed-precondition'
        && error.message.includes('CASHFREE_APP_ID'),
    );
  });

  test('invoice verification rejects missing configuration before reading orders', async () => {
    await assert.rejects(
      verifyPayment({ order_id: 'order-missing-config' }, { auth: { uid: 'client1' } }),
      (error) => error.code === 'failed-precondition'
        && error.message.includes('CASHFREE_SECRET_KEY'),
    );
  });

  test('vault verification rejects missing configuration before reading orders', async () => {
    await assert.rejects(
      verifyVaultPayment({ order_id: 'order-missing-config' }, { auth: { uid: 'client1' } }),
      (error) => error.code === 'failed-precondition'
        && error.message.includes('CASHFREE_APP_ID'),
    );
  });

  test('webhook rejects missing configuration before inspecting the payload', async () => {
    const res = fakeResponse();

    await cashfreeWebhook({ method: 'POST', body: {} }, res);

    assert.equal(res.statusCode, 503);
    assert.equal(res.body, 'Payment provider is not configured.');
  });
});

describe('Cashfree webhook deployment region', () => {
  test('cashfreeWebhook preserves the default region for the existing endpoint', () => {
    assert.deepEqual([...(cashfreeWebhook.__endpoint?.region || [])].sort(), []);
  });
});

describe('Cashfree payment function secret bindings', () => {
  test('only order creation, verification and webhook callables bind payment secrets', () => {
    assert.deepEqual(secretKeys(functionsIndex.createOrder), ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY']);
    assert.deepEqual(secretKeys(functionsIndex.verifyPayment), ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY']);
    assert.deepEqual(secretKeys(functionsIndex.verifyVaultPayment), ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY']);
    assert.deepEqual(secretKeys(cashfreeWebhook), ['CASHFREE_APP_ID', 'CASHFREE_SECRET_KEY']);
  });

  test('unrelated payment callables do not bind payment secrets', () => {
    assert.deepEqual(secretKeys(functionsIndex.payInvoiceViaWallet), []);
    assert.deepEqual(secretKeys(functionsIndex.updateInvoiceStatus), []);
  });
});
