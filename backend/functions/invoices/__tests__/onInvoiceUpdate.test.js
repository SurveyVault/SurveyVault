'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { _handler } = require('../onInvoiceUpdate');

function change(before, after) {
  return { before: { data: () => before }, beforeData: before, after: { data: () => after } };
}

describe('onInvoiceUpdate verified settlement behavior', () => {
  test('runs referral rewards only for verified paid invoices', async () => {
    const calls = [];
    await _handler(change(
      { status: 'partial', settlement_verified: false },
      {
        status: 'paid',
        settlement_verified: true,
        client_id: 'client1',
        request_id: 'REQ-26-001',
        invoice_id: 'inv1',
      },
    ), {}, { handleReferralReward: async (...args) => calls.push(args) });

    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'client1');
    assert.equal(calls[0][1], 'REQ-26-001');
  });

  test('ignores unverified or repeated paid transitions', async () => {
    const calls = [];
    const handleReferralReward = async (...args) => calls.push(args);
    await _handler(change(
      { status: 'partial' },
      { status: 'paid', settlement_verified: false, client_id: 'client1' },
    ), {}, { handleReferralReward });
    await _handler(change(
      { status: 'paid', settlement_verified: true },
      { status: 'paid', settlement_verified: true, client_id: 'client1' },
    ), {}, { handleReferralReward });
    assert.equal(calls.length, 0);
  });

  test('propagates referral handler failures', async () => {
    await assert.rejects(
      () => _handler(change(
        { status: 'partial' },
        { status: 'paid', settlement_verified: true, client_id: 'client1', invoice_id: 'inv1' },
      ), {}, {
        handleReferralReward: async () => { throw new Error('referral down'); },
      }),
      /referral down/,
    );
  });
});
