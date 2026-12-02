'use strict';

const functions = require('firebase-functions');

async function _handler(change, context, deps = {}) {
  const beforeData = change.before.data() || {};
  const afterData = change.after.data() || {};

  const becameVerifiedPaid =
    beforeData.status !== 'paid' &&
    afterData.status === 'paid' &&
    afterData.settlement_verified === true;

  if (!becameVerifiedPaid) return null;
  if (!afterData.client_id) return null;

  const handleReferralReward = deps.handleReferralReward ||
    require('../utils/referrals').handleReferralReward;
  await handleReferralReward(
    afterData.client_id,
    afterData.request_id || (Array.isArray(afterData.request_ids) ? afterData.request_ids[0] : null) || afterData.invoice_id,
    afterData,
  );

  return null;
}

exports.onInvoiceUpdate = functions.firestore
  .document('invoices/{invoiceId}')
  .onUpdate((change, context) => _handler(change, context));

exports._handler = _handler;
