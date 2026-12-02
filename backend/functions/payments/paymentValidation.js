'use strict';

const functions = require('firebase-functions');
const { HttpsError } = functions.https;

const CURRENCY = 'INR';
const AMOUNT_TOLERANCE = 0.01;

function toFiniteNumber(value) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function roundMoney(value) {
  const parsed = toFiniteNumber(value);
  if (!Number.isFinite(parsed)) return NaN;
  return Math.round((parsed + Number.EPSILON) * 100) / 100;
}

function amountsEqual(left, right) {
  const a = toFiniteNumber(left);
  const b = toFiniteNumber(right);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const differenceInPaise = Math.round(Math.abs(a - b) * 100);
  const toleranceInPaise = Math.round(AMOUNT_TOLERANCE * 100);
  return differenceInPaise <= toleranceInPaise;
}

function normalizeCurrency(value) {
  return String(value || CURRENCY).trim().toUpperCase();
}

function expectedInvoicePayable(invoice) {
  if (!invoice) return NaN;
  const balanceDue = roundMoney(invoice.balance_due);
  const advancePaid = roundMoney(invoice.advance_paid || 0);
  const tokenAmount = roundMoney(invoice.token_amount || 0);
  const isAdvance = invoice.invoice_type === 'advance' || invoice.payment_stage === 'token';
  const isTokenPayment = isAdvance && advancePaid === 0 && tokenAmount > 0;

  if (!Number.isFinite(balanceDue) || balanceDue < 0) return NaN;
  if (!isTokenPayment) return balanceDue;
  return roundMoney(Math.min(tokenAmount, balanceDue));
}

function invoiceSnapshot(invoice) {
  return {
    client_id: invoice.client_id || '',
    total_amount: roundMoney(invoice.total_amount),
    advance_paid: roundMoney(invoice.advance_paid || 0),
    balance_due: roundMoney(invoice.balance_due || 0),
    status: invoice.status || '',
  };
}

function assertInvoicePayable(invoice) {
  if (!invoice) {
    throw new HttpsError('not-found', 'Invoice not found.');
  }
  if (invoice.status === 'paid' || roundMoney(invoice.balance_due) <= 0) {
    throw new HttpsError('already-exists', 'This invoice has already been paid.');
  }
  const total = roundMoney(invoice.total_amount);
  const advancePaid = roundMoney(invoice.advance_paid || 0);
  const balanceDue = roundMoney(invoice.balance_due || 0);
  if (!Number.isFinite(total) || total < 0 || !Number.isFinite(balanceDue) || balanceDue < 0) {
    throw new HttpsError('failed-precondition', 'Invoice amounts are invalid.');
  }
  const expectedBalance = roundMoney(Math.max(0, total - advancePaid));
  if (!amountsEqual(balanceDue, expectedBalance)) {
    throw new HttpsError('failed-precondition', 'Invoice balance is inconsistent with its total and paid amount.');
  }
  const payable = expectedInvoicePayable(invoice);
  if (!Number.isFinite(payable) || payable <= 0) {
    throw new HttpsError('failed-precondition', 'Invoice has no payable amount.');
  }
  return payable;
}

function assertInvoiceSnapshot(invoice, snapshot) {
  if (!snapshot) {
    throw new HttpsError('failed-precondition', 'Payment order is missing its invoice snapshot.');
  }
  if ((invoice.client_id || '') !== (snapshot.client_id || '')) {
    throw new HttpsError('failed-precondition', 'Invoice ownership changed after the payment order was created.');
  }
  if (!amountsEqual(invoice.total_amount, snapshot.total_amount) ||
      !amountsEqual(invoice.advance_paid || 0, snapshot.advance_paid || 0) ||
      !amountsEqual(invoice.balance_due || 0, snapshot.balance_due || 0)) {
    throw new HttpsError('failed-precondition', 'Invoice amounts changed after the payment order was created.');
  }
  if ((invoice.status || '') === 'paid' || roundMoney(invoice.balance_due) <= 0) {
    throw new HttpsError('failed-precondition', 'Invoice is no longer payable.');
  }
}

function assertPaymentOrder(order) {
  if (!order) {
    throw new HttpsError('not-found', 'Payment order not found.');
  }
  if (!order.order_id || !order.purpose || !order.customer_uid) {
    throw new HttpsError('failed-precondition', 'Payment order record is incomplete.');
  }
  if (!Number.isFinite(toFiniteNumber(order.amount)) || toFiniteNumber(order.amount) <= 0) {
    throw new HttpsError('failed-precondition', 'Payment order amount is invalid.');
  }
  return order;
}

function assertPaymentOrderOwnership(order, { customerUid = null, payerUid = null, allowPublic = false } = {}) {
  assertPaymentOrder(order);
  if (customerUid && order.customer_uid !== customerUid) {
    throw new HttpsError('permission-denied', 'This payment order belongs to another customer.');
  }
  if (payerUid) {
    if (order.payer_uid && order.payer_uid !== payerUid) {
      throw new HttpsError('permission-denied', 'This payment order belongs to another payer.');
    }
    if (!order.payer_uid && order.allow_public !== true) {
      throw new HttpsError('permission-denied', 'This payment order cannot be verified by this account.');
    }
  } else if (order.allow_public !== true) {
    throw new HttpsError('unauthenticated', 'User must be logged in.');
  }
  return order;
}

function assertOrderProcessable(order) {
  assertPaymentOrder(order);
  if (order.status === 'processed') {
    return { alreadyProcessed: true, amount: roundMoney(order.amount) };
  }
  if (order.status !== 'pending') {
    throw new HttpsError('failed-precondition', 'Payment order is not awaiting verification.');
  }
  return { alreadyProcessed: false, amount: roundMoney(order.amount) };
}

function assertCashfreeOrderVerified(order, cashfreeOrder) {
  assertPaymentOrder(order);
  if (!cashfreeOrder || cashfreeOrder.order_status !== 'PAID') {
    throw new HttpsError('failed-precondition', 'Payment is not marked as PAID in Cashfree.');
  }
  if (cashfreeOrder.order_id && cashfreeOrder.order_id !== order.order_id) {
    throw new HttpsError('failed-precondition', 'Cashfree order ID does not match the payment order.');
  }
  const paidAmount = roundMoney(cashfreeOrder.order_amount);
  const expectedAmount = roundMoney(order.amount);
  if (!amountsEqual(paidAmount, expectedAmount)) {
    throw new HttpsError('failed-precondition', 'Cashfree order amount does not match the expected amount.');
  }
  const currency = normalizeCurrency(cashfreeOrder.order_currency || CURRENCY);
  const expectedCurrency = normalizeCurrency(order.currency || CURRENCY);
  if (currency !== expectedCurrency) {
    throw new HttpsError('failed-precondition', 'Cashfree order currency does not match the expected currency.');
  }
  return paidAmount;
}

function calculateWalletCashback({
  payable,
  percent,
  alreadyGranted = false,
  isTokenPayment = false,
  isCallExperts = false,
}) {
  const paidAmount = roundMoney(payable);
  if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { percent: 0, amount: 0 };
  }
  if (alreadyGranted || isTokenPayment || isCallExperts) {
    return { percent: 0, amount: 0 };
  }
  const safePercent = Math.max(0, Math.min(100, toFiniteNumber(percent) || 0));
  if (safePercent === 0) {
    return { percent: 0, amount: 0 };
  }
  // Cashback is based on the amount actually paid (server-derived), never on a
  // client-supplied invoice total, and is capped so it can never exceed payment.
  const amount = Math.min(paidAmount, roundMoney(paidAmount * (safePercent / 100)));
  return { percent: safePercent, amount: Math.max(0, amount) };
}

function isTrustedExpertInvoice(invoice) {
  if (!invoice) return false;
  const trustedSource = invoice.source === 'service_request' ||
    invoice.created_by === 'backend' ||
    invoice.expert_access_authorized === true && invoice.source === 'service_request';
  const expertService = invoice.service_type === 'call_experts' || invoice.service_id === 'call_experts';
  return Boolean(trustedSource && expertService && invoice.expert_access_authorized === true);
}

function isVerifiedSettlement(invoice) {
  if (!invoice) return false;
  if (invoice.status !== 'paid') return false;
  if (invoice.settlement_verified !== true) return false;
  return roundMoney(invoice.paid_amount || 0) > 0;
}

function assertReferralEligible({ invoice, refereeId, referrerId }) {
  if (!isVerifiedSettlement(invoice)) {
    throw new HttpsError('failed-precondition', 'Referral rewards require a verified, settled payment.');
  }
  if (!refereeId || !referrerId) {
    throw new HttpsError('failed-precondition', 'Referral parties are missing.');
  }
  if (refereeId === referrerId) {
    throw new HttpsError('failed-precondition', 'Self-referrals cannot earn rewards.');
  }
  if ((invoice.client_id || '') !== refereeId) {
    throw new HttpsError('failed-precondition', 'Invoice does not belong to the referred customer.');
  }
  return true;
}

function referralRewardDocId(refereeId) {
  if (!refereeId || typeof refereeId !== 'string' || refereeId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Invalid referee identifier.');
  }
  return `reward_${refereeId}`;
}

module.exports = {
  CURRENCY,
  AMOUNT_TOLERANCE,
  toFiniteNumber,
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
};
