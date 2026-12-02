'use strict';

const crypto = require('node:crypto');
const admin = require('firebase-admin');
const functions = require('firebase-functions');
const { notify, notifyAdmins } = require('./notify');

const COLLECTION = 'notification_outbox';
const PARAM_KEYS = [
  'userIds',
  'title',
  'message',
  'type',
  'link',
  'sendEmail',
  'isAdmin',
  'htmlContent',
  'idempotencyKey',
];

function outboxId(idempotencyKey) {
  const hash = crypto.createHash('sha256')
    .update(`sv1:outbox:${String(idempotencyKey)}`)
    .digest('hex')
    .slice(0, 64);
  return `o1_${hash}`;
}

function normalizeParams(params = {}) {
  const normalized = { createdBy: 'system' };
  for (const key of PARAM_KEYS) {
    if (params[key] !== undefined) normalized[key] = params[key];
  }
  if (params.admin === true) normalized.admin = true;
  return normalized;
}

async function enqueueDelivery(db, params = {}, deps = {}) {
  const idempotencyKey = params.idempotencyKey;
  if (!idempotencyKey) {
    throw new Error('Outbox deliveries require an idempotencyKey.');
  }
  const id = deps.docId ? deps.docId(idempotencyKey) : outboxId(idempotencyKey);
  const ref = db.collection(COLLECTION).doc(id);
  const timestamp = deps.timestamp || (() => admin.firestore.FieldValue.serverTimestamp());
  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    if (snap && snap.exists) {
      return { queued: false, id };
    }
    const now = timestamp();
    transaction.set(ref, {
      ...normalizeParams(params),
      status: 'pending',
      attempts: 0,
      createdAt: now,
      created_at: now,
    });
    return { queued: true, id };
  });
}

async function safeEnqueueDelivery(db, params, deps = {}) {
  try {
    return await enqueueDelivery(db, params, deps);
  } catch (error) {
    console.error('[notificationOutbox] enqueue failed:', error.message);
    return { queued: false, id: null, error };
  }
}

async function _handler(snap, context, deps = {}) {
  const data = snap.data() || {};
  const db = deps.db || admin.firestore();
  const notifyFn = deps.notify || notify;
  const notifyAdminsFn = deps.notifyAdmins || notifyAdmins;
  const deliveryId = context && context.params ? context.params.deliveryId : snap.id;
  const ref = db.collection(COLLECTION).doc(deliveryId);
  const timestamp = deps.timestamp || (() => admin.firestore.FieldValue.serverTimestamp());

  if (data.status === 'delivered') {
    return { delivered: false, skipped: true };
  }

  try {
    const params = { ...normalizeParams(data), idempotencyKey: data.idempotencyKey || deliveryId };
    if (data.admin === true) {
      await notifyAdminsFn(db, params, deps);
    } else {
      await notifyFn(db, params);
    }
    const now = timestamp();
    await ref.update({
      status: 'delivered',
      deliveredAt: now,
      updated_at: now,
      lastError: null,
    });
    return { delivered: true, skipped: false };
  } catch (error) {
    const now = timestamp();
    try {
      await ref.update({
        status: 'failed',
        failedAt: now,
        updated_at: now,
        attempts: Number(data.attempts || 0) + 1,
        lastError: String(error && error.message ? error.message : error),
      });
    } catch (markError) {
      console.error('[notificationOutbox] failed to mark delivery as failed:', markError.message);
    }
    throw error;
  }
}

exports.COLLECTION = COLLECTION;
exports.outboxId = outboxId;
exports.enqueueDelivery = enqueueDelivery;
exports.safeEnqueueDelivery = safeEnqueueDelivery;
exports._handler = _handler;
exports.onNotificationOutboxCreate = functions.firestore
  .document(`${COLLECTION}/{deliveryId}`)
  .onCreate((snap, context) => _handler(snap, context));
