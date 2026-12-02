'use strict';

const crypto = require('node:crypto');

const PROOF_TTL_MS = 10 * 60 * 1000;
const PROOF_OPERATION = 'updateUserIdentifiers';

function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return normalizePhone(digits.slice(1));
  if (digits.length === 12 && digits.startsWith('91')) return `+91${digits.slice(2)}`;
  if (digits.length === 13 && digits.startsWith('091')) return `+91${digits.slice(3)}`;
  return null;
}

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function normalizeIdentifier(identifierType, identifier) {
  if (identifierType === 'phone') return normalizePhone(identifier);
  if (identifierType === 'email') return normalizeEmail(identifier);
  return null;
}

function newNonce() {
  return crypto.randomBytes(32).toString('base64url');
}

function proofRef(db, nonce) {
  return db.collection('identifier_change_proofs').doc(nonce);
}

async function createIdentifierProof(db, {
  uid,
  identifierType,
  identifier,
  operation = PROOF_OPERATION,
  now = new Date(),
  ttlMs = PROOF_TTL_MS,
  source = null,
}) {
  const normalized = normalizeIdentifier(identifierType, identifier);
  if (!uid || !normalized || operation !== PROOF_OPERATION) return null;

  const nonce = newNonce();
  await proofRef(db, nonce).create({
    uid,
    identifierType,
    identifier: normalized,
    operation,
    createdAtMs: now.getTime(),
    expiresAtMs: now.getTime() + ttlMs,
    consumed: false,
    source: source || null,
  });
  return { nonce, identifier: normalized, identifierType, expiresAtMs: now.getTime() + ttlMs };
}

function proofMatches(proof, { uid, identifierType, identifier, operation = PROOF_OPERATION, now = new Date() }) {
  if (!proof || proof.consumed === true) return false;
  if (proof.uid !== uid || proof.operation !== operation || proof.identifierType !== identifierType) return false;
  if (proof.identifier !== normalizeIdentifier(identifierType, identifier)) return false;
  const expiresAt = Number(proof.expiresAtMs ?? proof.expiresAt?.toMillis?.() ?? proof.expiresAt);
  return Number.isFinite(expiresAt) && expiresAt > now.getTime();
}

module.exports = {
  PROOF_OPERATION,
  PROOF_TTL_MS,
  normalizePhone,
  normalizeEmail,
  normalizeIdentifier,
  newNonce,
  proofRef,
  createIdentifierProof,
  proofMatches,
};
