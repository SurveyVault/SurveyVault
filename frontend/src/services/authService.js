/**
 * authService.js — Public facade
 *
 * Re-exports the complete auth API from modular services.
 * All existing imports of authService.js continue to work unchanged.
 *
 * Auth Architecture (simplified):
 *   NORMAL LOGIN  → Phone + PIN  (NO OTP, NO reCAPTCHA)
 *   SIGNUP        → Phone → OTP → PIN setup
 *   FORGOT PIN    → Phone → OTP → New PIN
 *
 * Internal modules:
 *   auth/pinAuth.js        — PIN hashing, signInWithPIN, createPINAccount
 *   auth/otpService.js     — OTP send/verify (signup + forgot PIN only)
 *   auth/recaptchaService.js — reCAPTCHA singleton (OTP pages only)
 *   auth/sessionService.js — Firestore user CRUD, UID migration, logout
 *   auth/authConfig.js     — Environment config & conditional logging
 */


// ── PIN-based auth (normal login + PIN management) ─────────────────────────
export {
  signInWithPIN,
  createPINAccount,
  updatePIN,
  resetPINAfterOTP,
  hashPIN,
  phoneToEmail,
  pinAccountExists,
} from './auth/pinAuth';

// ── OTP flow (signup + forgot PIN only) ────────────────────────────────────
export {
  sendOTP,
  verifyOTP,
  clearOTPSession,
  normalizeIndianPhone,
  getResendCooldownRemaining,
  sendEmailOTPApi,
  verifyEmailOTPApi,
} from './auth/otpService';

// ── User session & profile ─────────────────────────────────────────────────
export {
  createUserInFirestore,
  validateLoginCredentials,
  validatePhoneExists,
  getUserData,
  getUserDataByAuthUser,
  getPinHash,
  migrateLegacyPinHash,
  adminCreateClient,
  adminCreateSubAdmin,
  logoutUser,
  updatePinHashInFirestore,
} from './auth/sessionService';

// ── reCAPTCHA (used only by OTP pages) ────────────────────────────────────
export { hardReset as resetRecaptcha, getVerifier } from './auth/recaptchaService';

// ── Config ─────────────────────────────────────────────────────────────────
export { AUTH_CONFIG } from './auth/authConfig';