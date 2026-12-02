'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { _createWebhookHandler } = require('../webhook');
const { computeWebhookSignature } = require('../verifyWebhookSignature');

const SECRET = 'webhook-test-secret';
const TIMESTAMP = '1700000000';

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
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function makeDeps(overrides = {}) {
  const calls = {
    getOrder: [],
    fetchOrder: [],
    processVaultTopUp: [],
    processInvoicePayment: [],
  };
  const deps = {
    calls,
    readCashfreeConfig: () => ({ configured: true, secretKey: SECRET }),
    getPaymentOrder: async (db, orderId) => {
      calls.getOrder.push(orderId);
      return { data: { purpose: 'vault_topup', order_id: orderId, amount: 100 } };
    },
    fetchCashfreeOrder: async (orderId) => {
      calls.fetchOrder.push(orderId);
      return { order_status: 'PAID', order_amount: 100, order_currency: 'INR' };
    },
    processVaultTopUp: async (input) => {
      calls.processVaultTopUp.push(input);
    },
    processInvoicePayment: async (input) => {
      calls.processInvoicePayment.push(input);
    },
    db: () => ({ name: 'fake-db' }),
    ...overrides,
  };
  return deps;
}

function signedRequest(body, options = {}) {
  const rawBody = options.rawBody ?? JSON.stringify(body);
  const timestamp = options.timestamp ?? TIMESTAMP;
  const signature = options.signature ?? computeWebhookSignature(timestamp, rawBody, options.secret ?? SECRET);
  const headers = {
    'x-webhook-timestamp': timestamp,
    'x-webhook-signature': signature,
    ...options.headers,
  };
  return {
    method: options.method ?? 'POST',
    rawBody: options.omitRawBody ? undefined : Buffer.from(rawBody),
    headers,
    body: body,
  };
}

describe('Cashfree webhook signature enforcement', () => {
  test('accepts a valid signature and processes a paid order once', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const body = { data: { order: { order_id: 'order-1', order_status: 'PAID' } } };

    await handler(signedRequest(body), res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { received: true });
    assert.deepEqual(deps.calls.getOrder, ['order-1']);
    assert.deepEqual(deps.calls.fetchOrder, ['order-1']);
    assert.equal(deps.calls.processVaultTopUp.length, 1);
    assert.equal(deps.calls.processInvoicePayment.length, 0);
  });

  test('rejects an invalid signature before reading or processing the order', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const body = { data: { order: { order_id: 'order-2', order_status: 'PAID' } } };
    const request = signedRequest(body, { signature: computeWebhookSignature(TIMESTAMP, JSON.stringify(body), 'wrong-secret') });

    await handler(request, res);

    assert.equal(res.statusCode, 401);
    assert.equal(res.body, 'Invalid webhook signature.');
    assert.deepEqual(deps.calls.getOrder, []);
    assert.deepEqual(deps.calls.fetchOrder, []);
    assert.equal(deps.calls.processVaultTopUp.length, 0);
  });

  test('rejects a missing signature header', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const body = { data: { order: { order_id: 'order-3', order_status: 'PAID' } } };
    const request = signedRequest(body, { headers: { 'x-webhook-signature': '' } });

    await handler(request, res);

    assert.equal(res.statusCode, 401);
    assert.deepEqual(deps.calls.getOrder, []);
    assert.deepEqual(deps.calls.fetchOrder, []);
  });

  test('rejects a missing timestamp header', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const body = { data: { order: { order_id: 'order-4', order_status: 'PAID' } } };
    const request = signedRequest(body, { headers: { 'x-webhook-timestamp': '' } });

    await handler(request, res);

    assert.equal(res.statusCode, 401);
    assert.deepEqual(deps.calls.getOrder, []);
    assert.deepEqual(deps.calls.fetchOrder, []);
  });

  test('rejects a malformed signature without throwing', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const body = { data: { order: { order_id: 'order-5', order_status: 'PAID' } } };
    const request = signedRequest(body, { signature: 'not-a-real-signature' });

    await handler(request, res);

    assert.equal(res.statusCode, 401);
    assert.deepEqual(deps.calls.getOrder, []);
    assert.deepEqual(deps.calls.fetchOrder, []);
  });

  test('rejects a request without a raw body', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const body = { data: { order: { order_id: 'order-6', order_status: 'PAID' } } };
    const request = signedRequest(body, { omitRawBody: true });

    await handler(request, res);

    assert.equal(res.statusCode, 401);
    assert.deepEqual(deps.calls.getOrder, []);
    assert.deepEqual(deps.calls.fetchOrder, []);
  });

  test('rejects malformed JSON after signature verification', async () => {
    const deps = makeDeps();
    const handler = _createWebhookHandler(deps);
    const res = fakeResponse();
    const rawBody = '{not-json';
    const request = signedRequest(null, { rawBody });

    await handler(request, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body, 'Malformed webhook body.');
    assert.deepEqual(deps.calls.getOrder, []);
    assert.deepEqual(deps.calls.fetchOrder, []);
  });
});
