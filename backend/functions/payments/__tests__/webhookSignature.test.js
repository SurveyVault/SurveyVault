'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const {
  computeWebhookSignature,
  verifyWebhookSignature,
} = require('../verifyWebhookSignature');

const SECRET = 'test_secret_key';
const TIMESTAMP = '1700000000';
const BODY = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: 'o1' } } });

describe('computeWebhookSignature', () => {
  test('produces base64 HMAC-SHA256 of timestamp + body', () => {
    const expected = crypto
      .createHmac('sha256', SECRET)
      .update(TIMESTAMP + BODY)
      .digest('base64');
    assert.equal(computeWebhookSignature(TIMESTAMP, BODY, SECRET), expected);
  });
});

describe('verifyWebhookSignature', () => {
  test('accepts a valid signature', () => {
    const signature = computeWebhookSignature(TIMESTAMP, BODY, SECRET);
    assert.equal(
      verifyWebhookSignature({ timestamp: TIMESTAMP, signature, rawBody: BODY, secretKey: SECRET }),
      true,
    );
  });

  test('rejects a tampered body', () => {
    const signature = computeWebhookSignature(TIMESTAMP, BODY, SECRET);
    assert.equal(
      verifyWebhookSignature({
        timestamp: TIMESTAMP,
        signature,
        rawBody: BODY + ' ',
        secretKey: SECRET,
      }),
      false,
    );
  });

  test('rejects a wrong secret', () => {
    const signature = computeWebhookSignature(TIMESTAMP, BODY, SECRET);
    assert.equal(
      verifyWebhookSignature({
        timestamp: TIMESTAMP,
        signature,
        rawBody: BODY,
        secretKey: 'other_secret',
      }),
      false,
    );
  });

  test('rejects when signature is missing', () => {
    assert.equal(
      verifyWebhookSignature({ timestamp: TIMESTAMP, rawBody: BODY, secretKey: SECRET }),
      false,
    );
  });

  test('rejects when timestamp is missing', () => {
    const signature = computeWebhookSignature(TIMESTAMP, BODY, SECRET);
    assert.equal(
      verifyWebhookSignature({ signature, rawBody: BODY, secretKey: SECRET }),
      false,
    );
  });

  test('rejects when raw body is missing', () => {
    const signature = computeWebhookSignature(TIMESTAMP, BODY, SECRET);
    assert.equal(
      verifyWebhookSignature({ timestamp: TIMESTAMP, signature, secretKey: SECRET }),
      false,
    );
  });

  test('rejects a malformed signature without throwing', () => {
    assert.equal(
      verifyWebhookSignature({
        timestamp: TIMESTAMP,
        signature: 'not-a-real-signature',
        rawBody: BODY,
        secretKey: SECRET,
      }),
      false,
    );
  });
});
