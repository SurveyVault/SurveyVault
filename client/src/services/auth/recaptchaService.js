/**
 * recaptchaService.js
 *
 * Manages the Firebase RecaptchaVerifier lifecycle as a strict singleton.
 *
 * Rules:
 * - ONE verifier instance exists for the entire app lifetime
 * - Uses a STATIC container div placed in App.jsx (never appended to body)
 * - Uses grecaptcha.reset() for soft retries in production only
 * - Hard-reset only on confirmed captcha errors, limited by maxVerifierResets
 * - No recursive calls — retry counter prevents infinite loops
 * - In dev mode (appVerificationDisabledForTesting), skip grecaptcha.reset()
 *   because Firebase returns a mock widgetId (1000000000000) with no real widget
 */

import { RecaptchaVerifier } from 'firebase/auth';
import { auth } from '../firebase';
import { AUTH_CONFIG, authLog, authWarn, authError } from './authConfig';

// ── Module-level singleton state (Attached to window for Vite HMR survival) ──
let _verifier   = window.__sv_verifier || null;
let _widgetId   = window.__sv_widgetId || null;
let _isRendered = window.__sv_isRendered || false;
let _resetCount = window.__sv_resetCount || 0;
let _activeContainerId = window.__sv_activeContainerId || null;

function updateState(v, w, r, c, containerId = _activeContainerId) {
  _verifier = window.__sv_verifier = v;
  _widgetId = window.__sv_widgetId = w;
  _isRendered = window.__sv_isRendered = r;
  _resetCount = window.__sv_resetCount = c;
  _activeContainerId = window.__sv_activeContainerId = containerId;
}

// Firebase returns this sentinel widgetId when appVerificationDisabledForTesting = true
const MOCK_WIDGET_ID = 1000000000000;

/**
 * Apply dev mode test flag ONCE — before any verifier is created.
 * Only activates when AUTH_CONFIG.devMode is true (localhost + VITE_AUTH_DEV_MODE=true).
 */
function applyDevModeIfNeeded() {
  if (AUTH_CONFIG.devMode && !auth.settings.appVerificationDisabledForTesting) {
    auth.settings.appVerificationDisabledForTesting = true;
    authLog('Dev mode active — appVerificationDisabledForTesting = true');
    authLog('Register test numbers in Firebase Console → Auth → Phone → Test phone numbers');
    authLog('Note: grecaptcha.reset() is skipped in dev mode (mock widget ID in use)');
  }
}

/** True if running in Firebase test mode (mock reCAPTCHA, no real widget) */
function isDevTestMode() {
  return !!auth.settings?.appVerificationDisabledForTesting;
}

/**
 * Get the reCAPTCHA container element.
 * The container is now rendered per-page (Signup, ForgotPassword) rather than globally.
 * Returns null if not found — callers must handle absence gracefully.
 */
function getContainer() {
  // First try the page-local container (Signup, ForgotPassword)
  const pageLocal = document.getElementById('recaptcha-container');
  if (pageLocal) return pageLocal;

  // Fallback: try the global App container if it exists
  const global = document.getElementById(AUTH_CONFIG.recaptchaContainerId);
  if (global) return global;

  authWarn(
    'reCAPTCHA container not found in DOM. OTP is only available on Signup and ForgotPassword pages. ' +
    'Normal login (Phone + PIN) does not require reCAPTCHA.'
  );
  return null;
}

/**
 * Hard reset — only call after a confirmed captcha error.
 * Calls verifier.clear() only — no DOM innerHTML manipulation.
 */
export function hardReset() {
  authWarn(`Hard-resetting RecaptchaVerifier (attempt #${_resetCount + 1} of ${AUTH_CONFIG.maxVerifierResets})`);
  if (_verifier) {
    try { _verifier.clear(); } catch (_) { /* already cleared or not renderable */ }
  }
  
  // Also clean up any lingering grecaptcha badges from the body just in case
  document.querySelectorAll('.grecaptcha-badge').forEach(el => el.remove());
  
  updateState(null, null, false, _resetCount + 1, null);
}

/**
 * Soft reset — get a fresh reCAPTCHA token without recreating the verifier.
 *
 * Skipped in dev/test mode because:
 * - Firebase returns widgetId = 1000000000000 (mock sentinel)
 * - No real grecaptcha widget exists for that ID
 * - grecaptcha.reset(1000000000000) throws or silently fails
 *
 * @returns {boolean} true if soft reset succeeded, false if hard reset needed
 */
async function softReset() {
  if (!_isRendered || _widgetId === null) {
    authWarn('softReset: skipped — verifier not rendered yet');
    return false;
  }

  // Skip in dev test mode — no real grecaptcha widget exists
  if (isDevTestMode()) {
    authLog('softReset: skipped in dev mode (mock widgetId:', _widgetId, ')');
    return true; // Treat as success — Firebase doesn't need a real token in test mode
  }

  // Safety check — don't call reset on the mock sentinel ID
  if (_widgetId === MOCK_WIDGET_ID) {
    authLog('softReset: skipped — detected mock widgetId sentinel');
    return true;
  }

  try {
    if (typeof window.grecaptcha !== 'undefined' && typeof window.grecaptcha.reset === 'function') {
      window.grecaptcha.reset(_widgetId);
      authLog('softReset: grecaptcha.reset() called on widgetId:', _widgetId);
      return true;
    }
    authWarn('softReset: window.grecaptcha not available yet');
    return false;
  } catch (e) {
    authWarn('softReset: grecaptcha.reset() threw:', e.message);
    return false;
  }
}

/**
 * Initialize and render the singleton verifier.
 * Called only when _verifier is null (first call or after hardReset).
 */
async function initVerifier() {
  applyDevModeIfNeeded();

  const container = getContainer();
  if (!container) {
    throw new Error(
      'OTP verification is only available on the Sign Up and Forgot PIN pages. ' +
      'Normal login uses Phone + PIN only — no OTP needed.'
    );
  }

  const containerId = container.id || AUTH_CONFIG.recaptchaContainerId;
  
  // Crucial fix for "reCAPTCHA has already been rendered in this element"
  // Clear any old iframe injected by a previous render or HMR
  container.innerHTML = '';
  
  authLog('Initializing new RecaptchaVerifier on container:', containerId);

  const newVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'normal',
    callback: () => {
      authLog('reCAPTCHA token resolved successfully');
    },
    'expired-callback': () => {
      authWarn('reCAPTCHA token expired — will refresh on next OTP send');
      updateState(_verifier, null, false, _resetCount, containerId);
    },
    'error-callback': (err) => {
      authError('reCAPTCHA error callback fired:', err);
      if (!isDevTestMode()) {
        hardReset();
      }
    },
  });

  try {
    const newWidgetId = await newVerifier.render();
    updateState(newVerifier, newWidgetId, true, 0, containerId);

    if (newWidgetId === MOCK_WIDGET_ID) {
      authLog('RecaptchaVerifier rendered (DEV MODE — mock widgetId:', newWidgetId, ')');
    } else {
      authLog('RecaptchaVerifier rendered (widgetId:', newWidgetId, ')');
    }
  } catch (err) {
    authError('RecaptchaVerifier.render() failed:', err);
    try { newVerifier.clear(); } catch (_) { /* ignore */ }
    updateState(null, null, false, _resetCount, null);
    throw new Error(
      'Failed to initialize the security check. Please refresh the page and try again.'
    );
  }
}

/**
 * Public API — returns a ready-to-use RecaptchaVerifier.
 *
 * Flow:
 * 1. Guard: too many hard resets → throw user-facing error
 * 2. If already rendered → soft-reset token → return existing verifier
 * 3. If soft-reset fails → hard-reset → init fresh verifier → return
 * 4. If not rendered → init fresh verifier → return
 */
export async function getVerifier() {
  // Guard: prevent runaway hard-reset loops
  if (_resetCount >= AUTH_CONFIG.maxVerifierResets) {
    throw new Error(
      'Unable to initialize the security check after multiple attempts. ' +
      'Please refresh the page or try a different browser.\n' +
      'If the issue persists, check Firebase Console → Auth → Authorized Domains.'
    );
  }

  if (_verifier && _isRendered) {
    const currentContainer = getContainer();
    const isSameContainer = currentContainer && currentContainer.id === _activeContainerId && document.body.contains(currentContainer);

    if (isSameContainer) {
      authLog('getVerifier: reusing existing verifier');
      const softOk = await softReset();
      if (softOk) return _verifier;
      authWarn('getVerifier: soft reset failed, performing hard reset');
    } else {
      authLog('getVerifier: container changed or detached, performing hard reset');
    }
    
    hardReset();
  }

  await initVerifier();
  return _verifier;
}
