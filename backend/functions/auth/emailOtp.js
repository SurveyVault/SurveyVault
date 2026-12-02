'use strict';

const crypto = require('node:crypto');
const admin = require('firebase-admin');
const functions = require('firebase-functions');
const { EMAIL_SECRETS } = require('../secrets');
const { sendEmail } = require('../email/sendEmail');
const { otpTemplate } = require('../email/templates');
const {
  PROOF_OPERATION,
  normalizeEmail,
  createIdentifierProof,
} = require('../users/identifierProof');
const { rateLimitKey, consumeRequestRateLimit } = require('./requestRateLimit');

const OTP_TTL_MS = 10 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_COOLDOWN_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const MAX_ATTEMPTS = 5;
const PROOF_PURPOSE = 'identifier_proof';
const SIGNIN_PURPOSE = 'signin';

function generateOtp() {
  return crypto.randomInt(0, 1000000).toString().padStart(6, '0');
}

function toMillis(value) {
  if (!value) return NaN;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Date.parse(value);
}

function rateKey(destination) {
  return rateLimitKey('email_otp', [destination]);
}

function maskEmail(email) {
  const [localPart, domain] = String(email).split('@');
  const maskedLocal = localPart.length > 2 ? localPart.slice(0, 2) + '*'.repeat(localPart.length - 2) : localPart;
  return `${maskedLocal}@${domain}`;
}

function resolveProofMode(payload) {
  const identifierType = payload?.identifierType;
  if (identifierType !== undefined && identifierType !== null && identifierType !== 'login' && identifierType !== 'email') {
    throw new functions.https.HttpsError('invalid-argument', 'Unsupported identifier type.');
  }
  const proofMode = payload?.issueIdentifierProof === true;
  if (proofMode && identifierType !== 'email') {
    throw new functions.https.HttpsError('invalid-argument', 'Identifier proof requests must specify email.');
  }
  return proofMode;
}

async function assertRateAllowed(db, destination, now) {
  const error = await consumeRequestRateLimit({
    db,
    key: rateKey(destination),
    now,
    windowMs: RATE_WINDOW_MS,
    cooldownMs: RATE_COOLDOWN_MS,
    maxRequests: RATE_MAX_REQUESTS,
  });
  if (error) {
    throw new functions.https.HttpsError(error.code, error.message);
  }
}

async function _requestHandler(data, context, deps = {}) {
  const payload = data || {};
  const db = deps.db || admin.firestore();
  const now = deps.now || new Date();
  const sendMail = deps.sendEmail || sendEmail;
  const uid = context?.auth?.uid || null;
  const proofMode = resolveProofMode(payload);
  const destination = String(payload.identifier || '').trim().toLowerCase();

  if (!destination) {
    throw new functions.https.HttpsError('invalid-argument', 'Email or Phone is required');
  }

  let email = destination;
  if (!proofMode && (/^\d{10}$/.test(destination) || /^\+91\d{10}$/.test(destination))) {
    const phone = destination.replace('+91', '');
    const authUserDoc = await db.collection('auth_users').doc(phone).get();
    if (!authUserDoc?.exists) {
      if (!payload.isSignup) {
        throw new functions.https.HttpsError('not-found', 'No account found with this phone number.');
      }
      throw new functions.https.HttpsError('failed-precondition', 'Cannot resolve email for this phone number.');
    }
    const authData = typeof authUserDoc.data === 'function' ? authUserDoc.data() : authUserDoc.data;
    email = authData?.email;
    if (!email) {
      throw new functions.https.HttpsError('failed-precondition', 'No email address registered with this account.');
    }
  }

  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    throw new functions.https.HttpsError('invalid-argument', 'Valid email address is required.');
  }
  if (proofMode && !uid) {
    throw new functions.https.HttpsError('unauthenticated', 'You must be signed in to verify an identifier change.');
  }
  if (proofMode && normalizeEmail(payload.identifier) !== normalizedEmail) {
    throw new functions.https.HttpsError('invalid-argument', 'Valid email address is required.');
  }

  await assertRateAllowed(db, normalizedEmail, now);

  const code = generateOtp();
  const otpData = {
    code,
    expiresAt: admin.firestore.Timestamp.fromMillis(now.getTime() + OTP_TTL_MS),
    attempts: 0,
    purpose: proofMode ? PROOF_PURPOSE : SIGNIN_PURPOSE,
  };
  if (proofMode) {
    otpData.proofUid = uid;
    otpData.proofIdentifier = normalizedEmail;
    otpData.proofIdentifierType = 'email';
    otpData.proofOperation = PROOF_OPERATION;
  }

  await db.collection('email_otps').doc(normalizedEmail).set(otpData);
  const success = await sendMail(normalizedEmail, 'Your SurveyVault Verification Code', otpTemplate(code), 'otp');
  if (!success) {
    throw new functions.https.HttpsError('internal', 'Failed to send OTP email.');
  }

  return { success: true, email: normalizedEmail, maskedEmail: maskEmail(normalizedEmail) };
}

function storedPurpose(otpData) {
  if (otpData.purpose === PROOF_PURPOSE || otpData.purpose === SIGNIN_PURPOSE) {
    return otpData.purpose;
  }
  if (
    otpData.proofIdentifierType === 'email' &&
    otpData.proofOperation === PROOF_OPERATION &&
    otpData.proofUid &&
    otpData.proofIdentifier
  ) {
    return PROOF_PURPOSE;
  }
  return SIGNIN_PURPOSE;
}

function proofBindingValid(otpData, uid, normalizedEmail) {
  return Boolean(
    uid &&
    otpData.proofUid === uid &&
    otpData.proofIdentifier === normalizedEmail &&
    otpData.proofIdentifierType === 'email' &&
    otpData.proofOperation === PROOF_OPERATION
  );
}

async function _verifyHandler(data, context, deps = {}) {
  const payload = data || {};
  const db = deps.db || admin.firestore();
  const now = deps.now || new Date();
  const uid = context?.auth?.uid || null;
  if (!payload.email || !payload.code) {
    throw new functions.https.HttpsError('invalid-argument', 'Email and code are required');
  }

  const normalizedEmail = normalizeEmail(payload.email);
  if (!normalizedEmail) {
    throw new functions.https.HttpsError('invalid-argument', 'Valid email address is required');
  }

  const proofMode = resolveProofMode(payload);
  const expectedPurpose = proofMode ? PROOF_PURPOSE : SIGNIN_PURPOSE;
  const docRef = db.collection('email_otps').doc(normalizedEmail);

  const outcome = await db.runTransaction(async (transaction) => {
    const docSnap = await transaction.get(docRef);
    if (!docSnap?.exists) {
      return { error: { code: 'not-found', message: 'OTP expired or not found. Please request a new one.' } };
    }

    const otpData = typeof docSnap.data === 'function' ? docSnap.data() : docSnap.data;
    const expiresAt = toMillis(otpData.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt < now.getTime()) {
      transaction.delete(docRef);
      return { error: { code: 'failed-precondition', message: 'OTP has expired. Please request a new one.' } };
    }

    const attempts = Number(otpData.attempts || 0);
    if (attempts >= MAX_ATTEMPTS) {
      transaction.delete(docRef);
      return { error: { code: 'resource-exhausted', message: 'Too many failed attempts. Please request a new OTP.' } };
    }

    if (String(otpData.code) !== String(payload.code)) {
      transaction.update(docRef, { attempts: attempts + 1 });
      return { error: { code: 'invalid-argument', message: 'Incorrect OTP. Please try again.' } };
    }

    if (storedPurpose(otpData) !== expectedPurpose) {
      transaction.update(docRef, { attempts: attempts + 1 });
      return {
        error: {
          code: proofMode ? 'permission-denied' : 'failed-precondition',
          message: 'Verification code is not valid for this request.',
        },
      };
    }

    if (proofMode && !proofBindingValid(otpData, uid, normalizedEmail)) {
      transaction.update(docRef, { attempts: attempts + 1 });
      return { error: { code: 'permission-denied', message: 'Verification proof is not valid for this request.' } };
    }

    transaction.delete(docRef);
    return { ok: true };
  });

  if (outcome.error) {
    throw new functions.https.HttpsError(outcome.error.code, outcome.error.message);
  }

  if (proofMode) {
    const proof = await createIdentifierProof(db, {
      uid,
      identifierType: 'email',
      identifier: normalizedEmail,
      operation: PROOF_OPERATION,
      now,
      source: 'email_otp',
    });
    if (!proof) {
      throw new functions.https.HttpsError('failed-precondition', 'Verification proof could not be created.');
    }
    return { success: true, identifierProof: proof.nonce, identifier: normalizedEmail };
  }

  const authUsersQuery = await db.collection('auth_users').where('email', '==', normalizedEmail).get();
  if (!authUsersQuery?.empty) {
    const match = authUsersQuery.docs.find((doc) => {
      const value = typeof doc.data === 'function' ? doc.data() : doc.data;
      return value?.uid;
    });
    if (match) {
      const value = typeof match.data === 'function' ? match.data() : match.data;
      try {
        const customToken = await admin.auth().createCustomToken(value.uid);
        return { success: true, token: customToken };
      } catch (err) {
        console.error('Failed to create custom token (Check IAM roles):', err.message);
        throw new functions.https.HttpsError(
          'internal',
          'Internal configuration error: Missing Service Account Token Creator role.'
        );
      }
    }
  }

  return { success: true };
}

exports.requestEmailOTP = functions
  .runWith({ secrets: EMAIL_SECRETS })
  .region('asia-south1')
  .https.onCall((data, context) => _requestHandler(data, context, {}));

exports.verifyEmailOTP = functions.region('asia-south1').https.onCall(
  (data, context) => _verifyHandler(data, context, {}),
);

exports._requestHandler = _requestHandler;
exports._verifyHandler = _verifyHandler;
exports._generateOtp = generateOtp;
exports._rateKey = rateKey;
exports._constants = { OTP_TTL_MS, RATE_WINDOW_MS, RATE_COOLDOWN_MS, RATE_MAX_REQUESTS, MAX_ATTEMPTS };
