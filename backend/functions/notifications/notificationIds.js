'use strict';

const crypto = require('node:crypto');

const VERSION = 'sv1';
const HASH_LENGTH = 64;

function hashInput(idempotencyKey, uid) {
  return `${VERSION}:${String(idempotencyKey == null ? '' : idempotencyKey)}:${String(uid == null ? '' : uid)}`;
}

function versionedHash(idempotencyKey, uid) {
  return crypto.createHash('sha256').update(hashInput(idempotencyKey, uid)).digest('hex').slice(0, HASH_LENGTH);
}

function notificationId(idempotencyKey, uid) {
  return `n1_${versionedHash(idempotencyKey, uid)}`;
}

function mailId(idempotencyKey, uid) {
  return `m1_${versionedHash(idempotencyKey, uid)}`;
}

module.exports = {
  VERSION,
  HASH_LENGTH,
  hashInput,
  versionedHash,
  notificationId,
  mailId,
  notificationDocId: notificationId,
  mailDocId: mailId,
};
