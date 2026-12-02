/**
 * otpService.js
 *
 * Handles OTP send and verify flow.
 *
 * - Stores confirmationResult at module level (NOT on window)
 * - Enforces resend cooldown to prevent SMS abuse
 * - Normalizes and validates Indian phone numbers
 * - Translates Firebase error codes to user-friendly messages
 */

import { signInWithPhoneNumber, PhoneAuthProvider, signInWithCredential, linkWithCredential } from 'firebase/auth';
import { auth } from '../firebase';
import { getVerifier, hardReset } from './recaptchaService';
import { AUTH_CONFIG, authLog, authError } from './authConfig';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

// ── Module-level OTP session state (replaces window.confirmationResult) ────
let _confirmationResult = null;
let _nativeVerificationId = null;
let _lastOtpSentAt      = 0;   // epoch ms — for cooldown enforcement

/**
 * Validate and normalize an Indian mobile number to E.164 format (+91XXXXXXXXXX).
 * Accepts: 10-digit number, or number with +91/91 prefix.
 * Rejects: invalid formats.
 *
 * @param {string} raw
 * @returns {string} E.164 formatted phone number
 */
export function normalizeIndianPhone(raw) {
  const digits = String(raw).replace(/\D/g, '');

  // Strip 91 country code prefix if present
  const local = digits.startsWith('91') && digits.length === 12
    ? digits.slice(2)
    : digits;

  // Validate: must be 10 digits, starting with 6-9
  if (!/^[6-9]\d{9}$/.test(local)) {
    throw new Error(
      'Invalid phone number. Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
    );
  }

  return `+91${local}`;
}

/**
 * Check if resend cooldown is active.
 * Returns seconds remaining (0 means cooldown has expired).
 */
export function getResendCooldownRemaining() {
  const elapsed = (Date.now() - _lastOtpSentAt) / 1000;
  const remaining = AUTH_CONFIG.resendCooldownSeconds - elapsed;
  return Math.max(0, Math.ceil(remaining));
}

/**
 * Send OTP to the given phone number.
 *
 * @param {string} phone - Raw phone number (10 digits or +91XXXXXXXXXX)
 * @param {boolean} ignoreCooldow - Set true for forced resend (admin use only)
 * @returns {void} — session stored internally, not returned to caller
 */
export async function sendOTP(phone, ignoreCooldown = false) {
  const formattedPhone = normalizeIndianPhone(phone);
  authLog('sendOTP →', formattedPhone);

  // Enforce resend cooldown
  if (!ignoreCooldown) {
    const remaining = getResendCooldownRemaining();
    if (remaining > 0) {
      throw new Error(`Please wait ${remaining} seconds before requesting another OTP.`);
    }
  }

  try {
    if (Capacitor.getPlatform() !== 'web') {
      authLog('Using native FirebaseAuthentication for phone auth...');
      return new Promise((resolve, reject) => {
        FirebaseAuthentication.removeAllListeners().then(() => {
          FirebaseAuthentication.addListener('phoneCodeSent', (event) => {
            _nativeVerificationId = event.verificationId;
            _lastOtpSentAt = Date.now();
            authLog('Native OTP sent successfully');
            resolve(event);
          });
          FirebaseAuthentication.addListener('phoneVerificationCompleted', (event) => {
            authLog('Native phone instantly verified!');
            resolve(event);
          });
          FirebaseAuthentication.addListener('phoneVerificationFailed', (event) => {
            reject(new Error(event.message || 'Phone verification failed'));
          });
          FirebaseAuthentication.signInWithPhoneNumber({ phoneNumber: formattedPhone, skipNativeAuth: true }).catch(reject);
        });
      });
    }

    const verifier = await getVerifier();
    authLog('Calling signInWithPhoneNumber...');

    const result = await signInWithPhoneNumber(auth, formattedPhone, verifier);

    // Store at module level — NOT on window
    _confirmationResult = result;
    _lastOtpSentAt = Date.now();

    authLog('OTP sent successfully');
    return result; // Also return for Signup.jsx inline flow
  } catch (err) {
    authError('sendOTP error:', err.code, err.message);
    _confirmationResult = null;

    if (
      err.code === 'auth/captcha-check-failed' ||
      err.code === 'auth/invalid-app-credential' ||
      err.code === 'auth/internal-error' ||
      err.message?.includes('MALFORMED') ||
      err.message?.includes('reCAPTCHA')
    ) {
      hardReset();
      throw new Error(
        'Security check (reCAPTCHA) failed to load.\n' +
        '👉 Please DISABLE YOUR AD-BLOCKER or Brave Shields and refresh the page.\n' +
        'If the problem persists, try using standard Google Chrome.'
      );
    }

    // Known Firebase error codes
    const KNOWN = {
      'auth/invalid-phone-number':    'Invalid phone number. Please enter a valid 10-digit Indian mobile number.',
      'auth/too-many-requests':       'Too many OTP requests. Please wait a few minutes and try again.',
      'auth/quota-exceeded':          'Daily SMS quota exceeded. Please try again tomorrow.',
      'auth/invalid-app-credential': 'App credential error. Please refresh and try again.',
      'auth/network-request-failed':  'Network error. Please check your connection and try again.',
      'auth/missing-phone-number':    'Phone number is required.',
    };

    const friendlyMsg = KNOWN[err.code];
    throw new Error(friendlyMsg || err.message || 'Failed to send OTP. Please try again.');
  }
}

/**
 * Verify the OTP entered by the user.
 *
 * @param {string} otp - 6-digit OTP string
 * @param {boolean} isLinking - If true, links the phone credential to the current user instead of signing in
 * @returns {import('firebase/auth').User} Firebase Auth user object
 */
export async function verifyOTP(otp, isLinking = false) {
  if (!_confirmationResult && !_nativeVerificationId) {
    throw new Error(
      'No active OTP session. Please go back and request a new OTP.'
    );
  }

  try {
    authLog(`Verifying OTP... ${isLinking ? '(Linking)' : '(Sign In)'}`);
    let userCredential;
    
    if (Capacitor.getPlatform() !== 'web' && _nativeVerificationId) {
      const credential = PhoneAuthProvider.credential(_nativeVerificationId, otp);
      if (isLinking && auth.currentUser) {
        try {
          userCredential = await linkWithCredential(auth.currentUser, credential);
        } catch (linkErr) {
          if (linkErr.code === 'auth/provider-already-linked') {
            // Phone provider already linked from a previous attempt — just sign in with the credential
            authLog('Phone already linked to this account, falling back to signInWithCredential');
            userCredential = await signInWithCredential(auth, credential);
          } else {
            throw linkErr;
          }
        }
      } else {
        userCredential = await signInWithCredential(auth, credential);
      }
      _nativeVerificationId = null;
      authLog('Native OTP verified in JS SDK, uid:', userCredential.user.uid);
      return userCredential.user;
    }

    const credential = PhoneAuthProvider.credential(_confirmationResult.verificationId, otp);
    if (isLinking && auth.currentUser) {
      try {
        userCredential = await linkWithCredential(auth.currentUser, credential);
      } catch (linkErr) {
        if (linkErr.code === 'auth/provider-already-linked' && auth.currentUser) {
          authLog('Phone already linked to the current account.');
          userCredential = { user: auth.currentUser };
        } else {
          throw linkErr;
        }
      }
    } else {
      userCredential = await signInWithCredential(auth, credential);
    }
    
    _confirmationResult = null; // Clear session on success
    authLog('OTP verified, uid:', userCredential.user.uid);
    return userCredential.user;
  } catch (err) {
    authError('verifyOTP error:', err.code, err.message);

    const KNOWN = {
      'auth/invalid-verification-code': 'Incorrect OTP. Please check and try again.',
      'auth/code-expired':              'OTP has expired. Please request a new one.',
      'auth/session-expired':           'Session expired. Please request a new OTP.',
    };

    const friendlyMsg = KNOWN[err.code];
    if (friendlyMsg) throw new Error(friendlyMsg);
    throw err;
  }
}

/**
 * Clear the current OTP session (e.g. when user navigates away).
 */
export function clearOTPSession() {
  _confirmationResult = null;
  _nativeVerificationId = null;
}

/**
 * Request an Email OTP using Cloud Functions (Sender API)
 * @param {string} identifier - Email or phone number
 * @param {boolean} isSignup - Whether this is during signup
 */
export async function sendEmailOTPApi(identifier, isSignup = false, options = {}) {
  try {
    authLog('Requesting Email OTP for:', identifier);
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const functions = getFunctions(auth.app, 'asia-south1');
    const requestEmailOTP = httpsCallable(functions, 'requestEmailOTP');
    const payload = { identifier, isSignup };
    if (options.issueIdentifierProof) {
      payload.issueIdentifierProof = true;
      payload.identifierType = 'email';
    }
    const result = await requestEmailOTP(payload);
    authLog('Email OTP requested successfully');
    return result.data;
  } catch (error) {
    authError('sendEmailOTPApi error:', error);
    throw new Error(error.message || 'Failed to send Email OTP. Please try again.');
  }
}

/**
 * Verify an Email OTP using Cloud Functions
 * @param {string} email - Email address
 * @param {string} code - 6-digit OTP
 * @param {boolean} isLinking - Not used for email OTP, just for signature compatibility
 * @returns {import('firebase/auth').User | null} Firebase Auth user if a token was returned, or null if it was just a signup verify.
 */
export async function verifyEmailOTPApi(email, code, isLinking = false, options = {}) {
  try {
    authLog('Verifying Email OTP...');
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const functions = getFunctions(auth.app, 'asia-south1');
    const verifyEmailOTP = httpsCallable(functions, 'verifyEmailOTP');
    const payload = { email, code };
    if (options.issueIdentifierProof) {
      payload.issueIdentifierProof = true;
      payload.identifierType = 'email';
    }
    const result = await verifyEmailOTP(payload);

    if (result.data.identifierProof) {
      authLog('Email OTP verified for identifier change');
      return { identifierProof: result.data.identifierProof };
    }

    if (result.data.token) {
      // Forgot PIN flow: we got a custom token for the user, let's sign them in!
      const { signInWithCustomToken } = await import('firebase/auth');
      const cred = await signInWithCustomToken(auth, result.data.token);
      authLog('Email OTP verified and custom token signed in, uid:', cred.user.uid);
      return cred.user;
    }
    
    // Signup flow: no token returned, just successful verification
    authLog('Email OTP verified successfully (Signup flow)');
    return null;
  } catch (error) {
    authError('verifyEmailOTPApi error:', error);
    throw new Error(error.message || 'Invalid OTP or verification failed.');
  }
}

