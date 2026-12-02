'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const {
  roundMoney,
  amountsEqual,
  normalizeCurrency,
  expectedInvoicePayable,
  invoiceSnapshot,
  assertInvoicePayable,
  assertInvoiceSnapshot,
  assertPaymentOrder,
  assertPaymentOrderOwnership,
  assertOrderProcessable,
  assertCashfreeOrderVerified,
  calculateWalletCashback,
  isTrustedExpertInvoice,
  isVerifiedSettlement,
  assertReferralEligible,
  referralRewardDocId,
} = require('../paymentValidation');

function expectHttpsCode(fn, code) {
  assert.throws(fn, (error) => error && error.code === code);
}

function invoice(overrides = {}) {
  return {
    client_id: 'client_1',
    total_amount: 1000,
    advance_paid: 0,
    balance_due: 1000,
    status: 'pending_payment',
    ...overrides,
  };
}

function order(overrides = {}) {
  return {
    order_id: 'order_1',
    amount: 1000,
    currency: 'INR',
    purpose: 'invoice',
    customer_uid: 'client_1',
    payer_uid: 'client_1',
    allow_public: false,
    status: 'pending',
    ...overrides,
  };
}

describe('money helpers', () => {
  test('rounds to paise', () => {
    assert.equal(roundMoney('10.005'), 10.01);
    assert.equal(roundMoney(99.994), 99.99);
  });

  test('compares amounts within one paisa tolerance', () => {
    assert.equal(amountsEqual(100, 100.01), true);
    assert.equal(amountsEqual(100, 100.02), false);
    assert.equal(amountsEqual('abc', 100), false);
  });

  test('normalizes currency codes', () => {
    assert.equal(normalizeCurrency(' inr '), 'INR');
    assert.equal(normalizeCurrency(undefined), 'INR');
  });
});

describe('invoice payable derivation', () => {
  test('uses balance due for a normal invoice', () => {
    assert.equal(expectedInvoicePayable(invoice()), 1000);
  });

  test('caps a token payment at the token amount', () => {
    assert.equal(
      expectedInvoicePayable(invoice({
        invoice_type: 'advance',
        payment_stage: 'token',
        token_amount: 250,
        total_amount: 1000,
        balance_due: 1000,
      })),
      250,
    );
  });

  test('uses the full balance once a token payment was already made', () => {
    assert.equal(
      expectedInvoicePayable(invoice({
        invoice_type: 'advance',
        payment_stage: 'token',
        token_amount: 250,
        advance_paid: 250,
        balance_due: 750,
      })),
      750,
    );
  });

  test('rejects an invalid balance', () => {
    assert.equal(Number.isNaN(expectedInvoicePayable(invoice({ balance_due: -1 }))), true);
  });

  test('snapshots only server-owned invoice amounts', () => {
    assert.deepEqual(invoiceSnapshot(invoice({ total_amount: 1000.004 })), {
      client_id: 'client_1',
      total_amount: 1000,
      advance_paid: 0,
      balance_due: 1000,
      status: 'pending_payment',
    });
  });
});

describe('invoice payable guards', () => {
  test('returns the payable amount for a valid invoice', () => {
    assert.equal(assertInvoicePayable(invoice()), 1000);
  });

  test('rejects an already paid invoice', () => {
    expectHttpsCode(() => assertInvoicePayable(invoice({ status: 'paid', balance_due: 0 })), 'already-exists');
  });

  test('rejects an invoice whose balance does not match its total', () => {
    expectHttpsCode(
      () => assertInvoicePayable(invoice({ total_amount: 1000, balance_due: 500 })),
      'failed-precondition',
    );
  });

  test('rejects an invoice with no payable amount', () => {
    expectHttpsCode(
      () => assertInvoicePayable(invoice({ balance_due: 0 })),
      'already-exists',
    );
  });
});

describe('invoice snapshot guards', () => {
  test('accepts an unchanged invoice snapshot', () => {
    assert.doesNotThrow(() => assertInvoiceSnapshot(invoice(), invoiceSnapshot(invoice())));
  });

  test('rejects an invoice transferred to another client', () => {
    const snapshot = invoiceSnapshot(invoice());
    expectHttpsCode(
      () => assertInvoiceSnapshot(invoice({ client_id: 'client_2' }), snapshot),
      'failed-precondition',
    );
  });

  test('rejects changed amounts after order creation', () => {
    const snapshot = invoiceSnapshot(invoice());
    expectHttpsCode(
      () => assertInvoiceSnapshot(invoice({ balance_due: 900 }), snapshot),
      'failed-precondition',
    );
  });
});

describe('payment order guards', () => {
  test('requires a complete positive-amount order', () => {
    assert.doesNotThrow(() => assertPaymentOrder(order()));
    expectHttpsCode(() => assertPaymentOrder(order({ amount: 0 })), 'failed-precondition');
    expectHttpsCode(() => assertPaymentOrder(order({ purpose: '' })), 'failed-precondition');
  });

  test('allows the owning payer to verify a private order', () => {
    assert.doesNotThrow(() => assertPaymentOrderOwnership(order(), { payerUid: 'client_1' }));
  });

  test('rejects a different payer for a private order', () => {
    expectHttpsCode(
      () => assertPaymentOrderOwnership(order(), { payerUid: 'attacker' }),
      'permission-denied',
    );
  });

  test('rejects a different customer when a customer UID is supplied', () => {
    expectHttpsCode(
      () => assertPaymentOrderOwnership(order(), { customerUid: 'attacker' }),
      'permission-denied',
    );
  });

  test('allows a guest to verify a public order without a payer', () => {
    assert.doesNotThrow(() =>
      assertPaymentOrderOwnership(
        order({ customer_uid: 'public', payer_uid: '', allow_public: true }),
        {},
      ),
    );
  });

  test('rejects an unauthenticated verification of a private order', () => {
    expectHttpsCode(() => assertPaymentOrderOwnership(order(), {}), 'unauthenticated');
  });

  test('treats processed orders as idempotent and rejects failed orders', () => {
    assert.deepEqual(assertOrderProcessable(order({ status: 'processed' })), {
      alreadyProcessed: true,
      amount: 1000,
    });
    expectHttpsCode(
      () => assertOrderProcessable(order({ status: 'failed' })),
      'failed-precondition',
    );
  });
});

describe('Cashfree order verification', () => {
  test('accepts a PAID order with the expected amount and currency', () => {
    assert.equal(
      assertCashfreeOrderVerified(order(), {
        order_id: 'order_1',
        order_status: 'PAID',
        order_amount: 1000,
        order_currency: 'INR',
      }),
      1000,
    );
  });

  test('rejects a non-PAID order', () => {
    expectHttpsCode(
      () => assertCashfreeOrderVerified(order(), { order_status: 'ACTIVE', order_amount: 1000 }),
      'failed-precondition',
    );
  });

  test('rejects a mismatched amount', () => {
    expectHttpsCode(
      () => assertCashfreeOrderVerified(order(), {
        order_status: 'PAID',
        order_amount: 1,
        order_currency: 'INR',
      }),
      'failed-precondition',
    );
  });

  test('rejects a mismatched currency', () => {
    expectHttpsCode(
      () => assertCashfreeOrderVerified(order(), {
        order_status: 'PAID',
        order_amount: 1000,
        order_currency: 'USD',
      }),
      'failed-precondition',
    );
  });
});

describe('wallet cashback', () => {
  test('calculates cashback from the server-derived payable amount', () => {
    assert.deepEqual(
      calculateWalletCashback({ payable: 1000, percent: 10 }),
      { percent: 10, amount: 100 },
    );
  });

  test('does not grant cashback for token or expert payments', () => {
    assert.deepEqual(
      calculateWalletCashback({ payable: 1000, percent: 10, isTokenPayment: true }),
      { percent: 0, amount: 0 },
    );
    assert.deepEqual(
      calculateWalletCashback({ payable: 1000, percent: 10, isCallExperts: true }),
      { percent: 0, amount: 0 },
    );
  });

  test('does not grant cashback twice', () => {
    assert.deepEqual(
      calculateWalletCashback({ payable: 1000, percent: 10, alreadyGranted: true }),
      { percent: 0, amount: 0 },
    );
  });

  test('defaults to zero when no percentage is configured', () => {
    assert.deepEqual(
      calculateWalletCashback({ payable: 1000, percent: undefined }),
      { percent: 0, amount: 0 },
    );
  });

  test('never exceeds the amount paid', () => {
    assert.deepEqual(
      calculateWalletCashback({ payable: 100, percent: 1000 }),
      { percent: 100, amount: 100 },
    );
  });
});

describe('expert access and settlements', () => {
  test('only trusts backend-created expert invoices', () => {
    assert.equal(
      isTrustedExpertInvoice({
        source: 'service_request',
        service_type: 'call_experts',
        expert_access_authorized: true,
      }),
      true,
    );
    assert.equal(
      isTrustedExpertInvoice({
        source: 'client',
        service_type: 'call_experts',
        expert_access_authorized: true,
      }),
      false,
    );
    assert.equal(
      isTrustedExpertInvoice({
        source: 'service_request',
        service_type: 'call_experts',
        expert_access_authorized: false,
      }),
      false,
    );
  });

  test('requires a paid, verified settlement with a positive paid amount', () => {
    assert.equal(isVerifiedSettlement({
      status: 'paid',
      settlement_verified: true,
      paid_amount: 500,
    }), true);
    assert.equal(isVerifiedSettlement({
      status: 'paid',
      settlement_verified: false,
      paid_amount: 500,
    }), false);
    assert.equal(isVerifiedSettlement({
      status: 'partial',
      settlement_verified: true,
      paid_amount: 500,
    }), false);
    assert.equal(isVerifiedSettlement({
      status: 'paid',
      settlement_verified: true,
      paid_amount: 0,
    }), false);
  });
});

describe('referral eligibility', () => {
  const settled = invoice({
    status: 'paid',
    settlement_verified: true,
    paid_amount: 500,
    balance_due: 0,
  });

  test('accepts a settled invoice for a different referrer', () => {
    assert.equal(
      assertReferralEligible({ invoice: settled, refereeId: 'client_1', referrerId: 'client_2' }),
      true,
    );
  });

  test('rejects an unverified settlement', () => {
    expectHttpsCode(
      () => assertReferralEligible({
        invoice: { ...settled, settlement_verified: false },
        refereeId: 'client_1',
        referrerId: 'client_2',
      }),
      'failed-precondition',
    );
  });

  test('rejects self-referrals', () => {
    expectHttpsCode(
      () => assertReferralEligible({ invoice: settled, refereeId: 'client_1', referrerId: 'client_1' }),
      'failed-precondition',
    );
  });

  test('rejects an invoice belonging to another customer', () => {
    expectHttpsCode(
      () => assertReferralEligible({ invoice: settled, refereeId: 'client_2', referrerId: 'client_3' }),
      'failed-precondition',
    );
  });

  test('builds a deterministic reward document id', () => {
    assert.equal(referralRewardDocId('client_1'), 'reward_client_1');
    expectHttpsCode(() => referralRewardDocId('bad/id'), 'invalid-argument');
  });
});
