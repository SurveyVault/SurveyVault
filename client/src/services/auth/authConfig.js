/**
 * authConfig.js
 *
 * Single source of truth for auth environment settings.
 * Controlled entirely by build-time env variables — no runtime guessing.
 *
 * Dev mode is ONLY active when VITE_AUTH_DEV_MODE=true in .env.local
 * Production builds NEVER set this flag.
 */

const IS_DEV = import.meta.env.VITE_AUTH_DEV_MODE === 'true';
const IS_LOCALHOST =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

export const AUTH_CONFIG = {
  /**
   * When true: enables appVerificationDisabledForTesting on the auth instance.
   * Only works for phone numbers registered in Firebase Console → Auth → Test numbers.
   * NEVER true in production — controlled by VITE_AUTH_DEV_MODE env var.
   */
  devMode: false, // Disabled so real phone numbers can be tested on localhost


  /**
   * reCAPTCHA container ID — must match the static div in App.jsx.
   * Do NOT change this without updating App.jsx.
   */
  recaptchaContainerId: 'sv-recaptcha-root',

  /**
   * Max consecutive hard-reset attempts before giving up with a user-facing error.
   */
  maxVerifierResets: 2,

  /**
   * OTP resend cooldown in seconds.
   */
  resendCooldownSeconds: 30,
};

/**
 * Conditional logger — logs only in dev mode to keep production console clean.
 */
export function authLog(...args) {
  if (IS_DEV || IS_LOCALHOST) {
    console.log('[Auth]', ...args);
  }
}

export function authWarn(...args) {
  if (IS_DEV || IS_LOCALHOST) {
    console.warn('[Auth]', ...args);
  }
}

export function authError(...args) {
  // Errors always log regardless of env (for crash reporting)
  console.error('[Auth]', ...args);
}
