'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

const { PROOF_OPERATION, createIdentifierProof, normalizePhone } = require('./identifierProof');
const { rateLimitKey, consumeRequestRateLimit } = require('../auth/requestRateLimit');

const PROOF_RATE_WINDOW_MS = 10 * 60 * 1000;
const PROOF_RATE_COOLDOWN_MS = 60 * 1000;
const PROOF_RATE_MAX_REQUESTS = 5;

async function _handler(request, deps = {}) {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'You must be signed in to verify a phone number.');
  }

  const identifierType = request.data?.identifierType;
  if (identifierType !== 'phone') {
    throw new HttpsError('invalid-argument', 'Only phone verification is supported by this callable.');
  }

  const normalized = normalizePhone(request.data?.identifier);
  if (!normalized) {
    throw new HttpsError('invalid-argument', 'Enter a valid phone number.');
  }

  const identities = request.auth?.token?.firebase?.identities?.phone;
  const linkedPhones = Array.isArray(identities) ? identities.map(normalizePhone).filter(Boolean) : [];
  const tokenPhone = request.auth?.token?.phone_number ? normalizePhone(request.auth.token.phone_number) : null;
  if (!linkedPhones.includes(normalized) && tokenPhone !== normalized) {
    throw new HttpsError('permission-denied', 'That phone number has not been verified for this account.');
  }

  const db = deps.db || admin.firestore();
  const now = deps.now || new Date();
  const limitError = await consumeRequestRateLimit({
    db,
    key: rateLimitKey('phone_identifier_proof', [uid, normalized]),
    now,
    windowMs: PROOF_RATE_WINDOW_MS,
    cooldownMs: PROOF_RATE_COOLDOWN_MS,
    maxRequests: PROOF_RATE_MAX_REQUESTS,
  });
  if (limitError) {
    throw new HttpsError(limitError.code, limitError.message);
  }

  const proof = await createIdentifierProof(db, {
    uid,
    identifierType,
    identifier: normalized,
    operation: PROOF_OPERATION,
    now,
    source: 'firebase_phone_auth',
  });
  if (!proof) {
    throw new HttpsError('invalid-argument', 'Enter a valid phone number.');
  }

  return { success: true, identifierType, identifier: normalized, proof: proof.nonce };
}

exports.issueIdentifierChangeProof = onCall({ region: 'asia-south1' }, _handler);
exports._handler = _handler;
