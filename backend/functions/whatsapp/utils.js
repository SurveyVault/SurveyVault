'use strict';
/**
 * Shared utilities for WhatsApp Cloud Functions.
 * Kept here so every WA function uses the same admin-check and mode-check logic.
 */
const { HttpsError } = require('firebase-functions/v2/https');

/**
 * Reads the caller's Firestore role and throws if it is not 'admin'.
 * This is the sole authoritative admin check — the frontend role is never trusted.
 * Mirrors the pattern used by deleteUserData.js and other privileged functions.
 *
 * @param {object|null} auth  Firebase Auth context from the callable request
 * @param {object}      db    Firestore instance (or test stub)
 */
async function assertAdminRole(auth, db) {
  if (!auth) {
    throw new HttpsError('unauthenticated', 'User must be authenticated.');
  }
  const callerDoc = await db.collection('users').doc(auth.uid).get();
  if (!callerDoc.exists || callerDoc.data()?.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Caller must have the admin role.');
  }
}

/**
 * Returns true when the WhatsApp integration is in mock (safe) mode.
 * Mock mode is stored in settings/whatsapp.mockMode.
 * The absence of the document is treated as mock=true (safe default).
 *
 * @param {object} db  Firestore instance (or test stub)
 * @returns {Promise<boolean>}
 */
async function isMockMode(db) {
  const doc = await db.collection('settings').doc('whatsapp').get();
  if (!doc.exists) return true;
  return doc.data()?.mockMode !== false;
}

module.exports = { assertAdminRole, isMockMode };
