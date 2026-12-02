import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildAllocationPayload } from '../allocationPayload.js';

describe('sequential id allocation payload', () => {
  test('keeps existing callers payload-compatible', () => {
    assert.deepEqual(buildAllocationPayload('request'), { kind: 'request' });
  });

  test('forwards an idempotency key when supplied', () => {
    assert.deepEqual(buildAllocationPayload('invoice', 'invoice-draft-1'), {
      kind: 'invoice',
      idempotencyKey: 'invoice-draft-1',
    });
  });

  test('repeated retries produce the same payload', () => {
    const first = buildAllocationPayload('request', 'retry-key');
    const second = buildAllocationPayload('request', 'retry-key');
    assert.deepEqual(first, second);
  });
});
