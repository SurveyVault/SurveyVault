'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

const {
  PROOF_OPERATION,
  normalizePhone,
  normalizeEmail,
  proofRef,
  proofMatches,
} = require('./identifierProof');

function storedPhone(normalized) {
  return normalized ? normalized.replace(/^\+?91/, '') : null;
}

function syntheticEmail(normalized) {
  return `91${storedPhone(normalized)}@bls.surveyvault.app`;
}

function isSyntheticEmail(email) {
  return typeof email === 'string' && email.includes('@bls.surveyvault.app');
}

function pickAuthUserData(uid, data, userData, hasPin, nextPhone, nextEmail) {
  return {
    phone: nextPhone,
    uid,
    role: data?.role || userData?.role || 'client',
    status: data?.status || userData?.status || 'active',
    email: nextEmail || data?.email || userData?.email || null,
    has_pin: data?.has_pin ?? hasPin,
  };
}

async function readProof(db, nonce, expected, now) {
  if (typeof nonce !== 'string' || !nonce) return null;
  const snap = await proofRef(db, nonce).get();
  if (!snap?.exists || typeof snap.data !== 'function') return null;
  const proof = snap.data();
  return proofMatches(proof, { ...expected, uid: expected.uid, operation: PROOF_OPERATION, now }) ? proof : null;
}

async function _handler(request, deps = {}) {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'You must be logged in to update profile identifiers.');
  }

  const data = request.data || {};
  const db = deps.db || admin.firestore();
  const auth = deps.auth;
  const now = deps.now || new Date();
  const runTransaction = deps.runTransaction || ((fn) => db.runTransaction(fn));

  const requestedPhone = normalizePhone(data.newPhone);
  const requestedEmail = normalizeEmail(data.newEmail);
  if (data.newPhone && !requestedPhone) {
    throw new HttpsError('invalid-argument', 'Enter a valid phone number.');
  }
  if (data.newEmail && !requestedEmail) {
    throw new HttpsError('invalid-argument', 'Enter a valid email address.');
  }
  if (!requestedPhone && !requestedEmail) {
    throw new HttpsError('invalid-argument', 'Must provide newPhone or newEmail.');
  }

  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap?.exists) {
    throw new HttpsError('not-found', 'User profile not found.');
  }
  const userData = typeof userSnap.data === 'function' ? userSnap.data() : userSnap.data;
  const currentPhone = storedPhone(normalizePhone(userData.phone)) || (userData.phone ? String(userData.phone) : null);
  const currentEmail = normalizeEmail(userData.email);

  const changes = [];
  if (requestedPhone && storedPhone(requestedPhone) !== currentPhone) {
    changes.push({ identifierType: 'phone', identifier: requestedPhone });
  }
  if (requestedEmail && requestedEmail !== currentEmail) {
    changes.push({ identifierType: 'email', identifier: requestedEmail });
  }
  if (changes.length === 0) {
    return { success: true };
  }

  const proofs = data.verificationProofs || {};
  const expectedByType = {};
  for (const change of changes) {
    const nonce = proofs[change.identifierType];
    const proof = await readProof(db, nonce, { ...change, uid }, now);
    if (!proof) {
      throw new HttpsError('permission-denied', 'A valid verification proof is required for every identifier change.');
    }
    expectedByType[change.identifierType] = nonce;
  }

  for (const change of changes) {
    if (change.identifierType !== 'phone') continue;
    const nextPhone = storedPhone(change.identifier);
    const ownerSnap = await db.collection('auth_users').doc(nextPhone).get();
    if (ownerSnap?.exists) {
      const owner = typeof ownerSnap.data === 'function' ? ownerSnap.data() : ownerSnap.data;
      if (owner?.uid && owner.uid !== uid) {
        throw new HttpsError('failed-precondition', 'That identifier is not available.');
      }
    }
  }

  let hasPin = Boolean(userData.pin_hash);
  try {
    const credSnap = await db.collection('users').doc(uid).collection('private').doc('credentials').get();
    if (credSnap?.exists && typeof credSnap.data === 'function') {
      hasPin = Boolean(credSnap.data()?.pin_hash) || hasPin;
    }
  } catch (credErr) {
    console.warn('Could not read PIN credential doc:', credErr.message);
  }

  const phoneChange = changes.find((change) => change.identifierType === 'phone');
  const emailChange = changes.find((change) => change.identifierType === 'email');
  const nextPhone = phoneChange ? storedPhone(phoneChange.identifier) : currentPhone;
  const nextEmail = emailChange ? emailChange.identifier : currentEmail;
  let authEmailBefore = null;
  let authEmailAfter = null;

  const authClient = auth || (phoneChange ? admin.auth() : null);
  if (phoneChange && typeof authClient?.getUser === 'function' && typeof authClient?.updateUser === 'function') {
    const userRecord = await authClient.getUser(uid);
    authEmailBefore = userRecord?.email || null;
    if (isSyntheticEmail(authEmailBefore)) {
      authEmailAfter = syntheticEmail(phoneChange.identifier);
      if (typeof authClient.getUserByEmail === 'function') {
        try {
          const existingAuthUser = await authClient.getUserByEmail(authEmailAfter);
          if (existingAuthUser?.uid && existingAuthUser.uid !== uid) {
            throw new HttpsError('failed-precondition', 'That identifier is not available.');
          }
        } catch (error) {
          if (error instanceof HttpsError || error?.code === 'auth/user-not-found') {
            if (error instanceof HttpsError) throw error;
          } else {
            throw error;
          }
        }
      }
      await authClient.updateUser(uid, { email: authEmailAfter });
    }
  }

  try {
    await runTransaction(async (transaction) => {
      for (const change of changes) {
        const nonce = expectedByType[change.identifierType];
        const snap = await transaction.get(proofRef(db, nonce));
        if (!snap?.exists || !proofMatches(snap.data(), { ...change, uid, operation: PROOF_OPERATION, now })) {
          throw new HttpsError('permission-denied', 'A valid verification proof is required for every identifier change.');
        }
      }

      const freshUserSnap = await transaction.get(userRef);
      if (!freshUserSnap?.exists) {
        throw new HttpsError('not-found', 'User profile not found.');
      }
      const freshUser = typeof freshUserSnap.data === 'function' ? freshUserSnap.data() : freshUserSnap.data;
      const freshPhone = storedPhone(normalizePhone(freshUser.phone)) || (freshUser.phone ? String(freshUser.phone) : null);
      const freshEmail = normalizeEmail(freshUser.email);

      if (phoneChange && freshPhone !== currentPhone) {
        throw new HttpsError('failed-precondition', 'Profile identifiers changed during verification. Please retry.');
      }
      if (emailChange && freshEmail !== currentEmail) {
        throw new HttpsError('failed-precondition', 'Profile identifiers changed during verification. Please retry.');
      }

      for (const change of changes) {
        transaction.update(proofRef(db, expectedByType[change.identifierType]), {
          consumed: true,
          consumedAtMs: now.getTime(),
        });
      }

      if (phoneChange) {
        const oldAuthRef = db.collection('auth_users').doc(currentPhone);
        const nextAuthRef = db.collection('auth_users').doc(nextPhone);
        const ownerSnap = await transaction.get(nextAuthRef);
        if (ownerSnap?.exists) {
          const owner = typeof ownerSnap.data === 'function' ? ownerSnap.data() : ownerSnap.data;
          if (owner?.uid && owner.uid !== uid) {
            throw new HttpsError('failed-precondition', 'That identifier is not available.');
          }
        }
        const oldSnap = await transaction.get(oldAuthRef);
        const oldData = oldSnap?.exists && typeof oldSnap.data === 'function' ? oldSnap.data() : {};
        transaction.set(nextAuthRef, pickAuthUserData(uid, oldData, freshUser, hasPin, nextPhone, nextEmail));
        if (oldSnap?.exists && currentPhone !== nextPhone) {
          transaction.delete(oldAuthRef);
        }
      } else if (emailChange && currentPhone) {
        const authRef = db.collection('auth_users').doc(currentPhone);
        const authSnap = await transaction.get(authRef);
        const authData = authSnap?.exists && typeof authSnap.data === 'function' ? authSnap.data() : {};
        transaction.set(authRef, {
          ...pickAuthUserData(uid, authData, freshUser, hasPin, currentPhone, nextEmail),
          phone: currentPhone,
          uid: authData.uid || uid,
        }, { merge: true });
      }

      const userUpdate = {};
      if (phoneChange) userUpdate.phone = nextPhone;
      if (emailChange) userUpdate.email = nextEmail;
      userUpdate.updated_at = admin.firestore.FieldValue.serverTimestamp();
      transaction.update(userRef, userUpdate);
    });
  } catch (error) {
    if (authEmailAfter && authEmailBefore && typeof authClient?.updateUser === 'function') {
      try {
        await authClient.updateUser(uid, { email: authEmailBefore });
      } catch (rollbackError) {
        console.error('Failed to roll back synthetic email:', rollbackError.message);
      }
    }
    throw error;
  }

  return { success: true };
}

exports.updateUserIdentifiers = onCall({ region: 'asia-south1' }, _handler);
exports._handler = _handler;
exports._storedPhone = storedPhone;
exports._syntheticEmail = syntheticEmail;
