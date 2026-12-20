'use strict';

const crypto = require('node:crypto');
const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { SEQUENTIAL_ID_KINDS, buildSequentialId } = require('../invoices/invoiceNumber');

if (!admin.apps.length) {
  admin.initializeApp();
}

const DEFAULT_RESERVATION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 10;

function deny(code, message) {
  throw new functions.https.HttpsError(code, message);
}

function hash(value) {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 64);
}

function reservationHash(uid, kind, key) {
  return `r1_${hash(`sv1:reservation:${uid}:${kind}:${key}`)}`;
}

function rateHash(uid, kind, windowStart) {
  return `l1_${hash(`sv1:allocation:${uid}:${kind}:${windowStart}`)}`;
}

function reservationRoot(db) {
  return db.collection('settings').doc('idReservations');
}

function safePayloadKey(value, fieldName) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 200 || /[\u0000-\u001f\u007f]/.test(value)) {
    deny('invalid-argument', `Invalid ${fieldName}.`);
  }
  return value;
}

function resolveExpiration(payloadExpiration, now) {
  if (typeof payloadExpiration === 'number' && Number.isFinite(payloadExpiration)) {
    return new Date(now.getTime() + payloadExpiration).toISOString();
  }
  if (payloadExpiration !== undefined && payloadExpiration !== null) {
    const parsed = new Date(payloadExpiration);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return new Date(now.getTime() + DEFAULT_RESERVATION_TTL_MS).toISOString();
}

function isActiveReservation(data, now) {
  if (!data) return false;
  const expiresAt = data.expiresAt || data.expiration;
  const expiresAtMs = new Date(expiresAt).getTime();
  return Number.isFinite(expiresAtMs) && expiresAtMs > now.getTime();
}

async function authorize(kind, uid, db) {
  if (!uid) {
    deny('unauthenticated', 'Authentication is required.');
  }
  if (!Object.prototype.hasOwnProperty.call(SEQUENTIAL_ID_KINDS, kind)) {
    deny('invalid-argument', 'Unsupported id kind.');
  }

  const snap = await db.collection('users').doc(uid).get();
  const data = snap.exists ? snap.data() : {};
  const role = data.role || '';

  if (kind === 'client') {
    if (role === 'admin' || role === 'master_admin' || role === 'subadmin') return;
    if (snap.exists && data.client_id) {
      deny('permission-denied', 'Client id already exists.');
    }
    return;
  }

  if (kind === 'request') {
    if (!snap.exists || data.status === 'blocked') {
      deny('permission-denied', 'A complete user profile is required.');
    }
    return;
  }

  if (kind === 'invoice') {
    if (role !== 'admin' && role !== 'subadmin') {
      deny('permission-denied', 'Staff access is required.');
    }
    return;
  }

  if (role !== 'admin') {
    deny('permission-denied', 'Admin access is required.');
  }
}

async function _handler(data, context, deps = {}) {
  const payload = data || {};
  const kind = payload.kind;
  const uid = context && context.auth ? context.auth.uid : null;
  const db = deps.db || admin.firestore();
  const now = deps.now || new Date();

  await authorize(kind, uid, db);

  const idempotencyKey = safePayloadKey(payload.idempotencyKey, 'idempotencyKey');
  const resourceId = safePayloadKey(payload.resourceId, 'resourceId');
  const reservationKey = idempotencyKey || (resourceId ? `resource:${resourceId}` : null);
  const expiration = resolveExpiration(payload.expiration, now);
  const root = reservationRoot(db);
  const reservationRef = reservationKey
    ? root.collection('reservations').doc(reservationHash(uid, kind, reservationKey))
    : null;
  const windowStart = Math.floor(now.getTime() / RATE_LIMIT_WINDOW_MS) * RATE_LIMIT_WINDOW_MS;
  const rateRef = root.collection('rateLimits').doc(rateHash(uid, kind, windowStart));
  const counterRef = db.collection('settings').doc('counters');

  return db.runTransaction(async (transaction) => {
    if (reservationRef) {
      const reservationSnap = await transaction.get(reservationRef);
      if (reservationSnap && reservationSnap.exists && isActiveReservation(reservationSnap.data(), now)) {
        const existing = reservationSnap.data();
        return {
          id: existing.id,
          count: existing.count,
          counterKey: existing.counterKey,
          reserved: true,
          reused: true,
          expiration: existing.expiration || existing.expiresAt,
        };
      }
    }

    const rateSnap = await transaction.get(rateRef);
    const rateData = rateSnap && rateSnap.exists ? rateSnap.data() : {};
    const used = rateData.windowStart === windowStart ? Number(rateData.count || 0) : 0;
    if (used >= RATE_LIMIT_MAX) {
      deny('resource-exhausted', 'Too many id allocations. Please try again later.');
    }

    const counterSnap = await transaction.get(counterRef);
    const result = buildSequentialId(kind, counterSnap, now);
    transaction.set(counterRef, { [result.counterKey]: result.count }, { merge: true });
    transaction.set(rateRef, {
      uid,
      kind,
      windowStart,
      count: used + 1,
      updatedAt: now.toISOString(),
    });
    if (reservationRef) {
      transaction.set(reservationRef, {
        uid,
        kind,
        idempotencyKey: idempotencyKey || null,
        resourceId: resourceId || null,
        id: result.id,
        count: result.count,
        counterKey: result.counterKey,
        createdAt: now.toISOString(),
        expiresAt: expiration,
        expiration,
      });
    }

    return {
      id: result.id,
      count: result.count,
      counterKey: result.counterKey,
      reserved: Boolean(reservationRef),
      reused: false,
      expiration,
    };
  });
}

exports.allocateSequentialId = functions
  .region('asia-south1')
  .https.onCall(_handler);

exports._handler = _handler;
exports.reservationHash = reservationHash;
exports.rateHash = rateHash;
