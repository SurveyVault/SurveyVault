/**
 * useAuth.jsx
 *
 * AuthProvider + useAuth hook — single source of truth for auth state.
 *
 * Auth Flow Summary:
 *   NORMAL LOGIN  → signInWithPIN(phone, pin) — no OTP, no reCAPTCHA
 *   SIGNUP        → sendOTP → verifyOTP → createPINAccount → createUserInFirestore
 *   FORGOT PIN    → sendOTP → verifyOTP → resetPINAfterOTP → updatePinHashInFirestore
 *   SESSION RESTORE → onAuthStateChanged fires on every page load (browserLocalPersistence)
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase';
import { subscribeToUser } from '../services/userService';
import {
  signInWithPIN,
  createPINAccount,
  sendOTP,
  verifyOTP,
  createUserInFirestore,
  getUserDataByAuthUser,
  getPinHash,
  logoutUser,
  validatePhoneExists,
  updatePinHashInFirestore,
  resetPINAfterOTP,
  hashPIN,
  sendEmailOTPApi,
  verifyEmailOTPApi,
} from '../services/authService';


const SESSION_KEY = 'sv_user';
const AuthContext = createContext();

// ─────────────────────────────────────────────────────────────────────────────
// AuthProvider
// ─────────────────────────────────────────────────────────────────────────────
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      console.log(`[TRACE] useAuth Init: sessionStorage user exists=${!!stored}`);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [firebaseUser, setFirebaseUser] = useState(null);
  // Tracks whether Firebase Auth has completed its initial session check.
  // Components MUST wait for this before making Firestore calls to avoid
  // permission-denied errors from unauthenticated requests.
  const [authReady, setAuthReady] = useState(false);
  
  // Optimistic UI: If we already have a locally cached user, don't block the UI while Firebase initializes.
  const [loading, setLoading] = useState(() => {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      console.log(`[TRACE] useAuth Init: loading=${!stored}`);
      return stored ? false : true;
    } catch {
      return true;
    }
  });
  const [error, setError] = useState('');

  // ── Persist user to sessionStorage whenever it changes ─────────────────────
  // IMPORTANT: Only ADD/UPDATE — never remove from here.
  // sessionStorage is only cleared in the explicit logout() function.
  // This prevents accidental session wipes during transient state changes.
  useEffect(() => {
    if (user) {
      console.log(`[TRACE] useAuth: Persisting user to sessionStorage, role=${user.role}`);
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    }
    // Intentionally NOT removing sessionStorage when user is null.
    // The logout() function handles that explicitly.
  }, [user]);

  // ── Firebase auth state observer (session restore on page load) ───────────
  useEffect(() => {
    console.log('[TRACE] useAuth: Setting up onAuthStateChanged');
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      console.log(`[TRACE] useAuth: onAuthStateChanged fired, fbUser=${fbUser?.uid || 'null'}`);
      
      // Strict Session Enforcement removed:
      // Firebase's browserSessionPersistence natively handles tab closures.
      // This custom check was causing a race condition during OTP login where
      // onAuthStateChanged fired before sessionStorage was populated, immediately logging the user out.

      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (fbUser) {
        try {
          const data = await getUserDataByAuthUser(fbUser);
          if (data) {
            // Block pending or blocked users from maintaining a session
            if (data.status === 'pending' || data.status === 'blocked') {
              if (data.status === 'pending' && window.location.pathname === '/signup') {
                console.log(`[Auth] User status is pending, but ignoring onAuthStateChanged signout because on /signup page.`);
              } else {
                console.warn(`[Auth] User status is ${data.status}. Signing out immediately.`);
                await auth.signOut();
                setUser(null);
                sessionStorage.removeItem(SESSION_KEY);
                setLoading(false);
                return;
              }
            }

            // Enforce 24-hour session limit
            if (fbUser.metadata && fbUser.metadata.lastSignInTime) {
              const signInTime = new Date(fbUser.metadata.lastSignInTime).getTime();
              const now = Date.now();
              const ONE_HOUR = 60 * 60 * 1000;
              if (now - signInTime > ONE_HOUR) {
                console.warn('[Auth] Session expired (1h limit). Signing out.');
                await auth.signOut();
                setUser(null);
                sessionStorage.removeItem(SESSION_KEY);
                setLoading(false);
                return;
              }
            }

            console.log(`[TRACE] useAuth: Profile loaded for ${fbUser.uid}, role=${data.role}`);
            // Normalize Firestore snake_case to camelCase for AppLock compatibility
            if (data.pin_hash && !data.pinHash) {
              data.pinHash = data.pin_hash;
            }
            setUser(data);
          } else {
            console.warn('[Auth] Firestore profile returned null for authenticated user — checking for migration');
            // If profile is truly missing even after migration check, only THEN set loading false
            // to avoid ProtectedRoute seeing user but no role.
          }
        } catch (err) {
          console.error('[Auth] Failed to load user data on restore:', err);
          // If we can't load data, we might be offline or permissions failed.
          // Don't wipe 'user' yet if it exists in sessionStorage.
        }
      } else {
        console.log('[Auth] onAuthStateChanged fired with null — clearing local session');
        setUser(null);
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem('sv_last_unlocked');
      }

      setLoading(false);
    });

    return () => unsubAuth();
  }, []);

  // ── Real-time Firestore listener (live profile updates) ───────────────────
  useEffect(() => {
    if (!firebaseUser?.uid) return;

    const unsubUser = subscribeToUser(firebaseUser.uid, async (data) => {
      if (data) {
        if (data.status === 'pending' || data.status === 'blocked') {
          // If the user is on the signup page, let them finish the signup flow before signing out
          if (data.status === 'pending' && window.location.pathname === '/signup') {
            console.log(`[Auth] User status is pending, but ignoring signout because on /signup page.`);
          } else {
            console.warn(`[Auth] User status changed to ${data.status}. Signing out immediately.`);
            await auth.signOut();
            setUser(null);
            sessionStorage.removeItem(SESSION_KEY);
            if (window.location.pathname !== '/login' && window.location.pathname !== '/signup') {
              window.location.href = '/login';
            }
            return;
          }
        }

        // Normalize Firestore snake_case to camelCase for AppLock compatibility.
        // The credential lives in the owner-only private subcollection now.
        const pinHash = await getPinHash(firebaseUser.uid);
        if (pinHash) {
          data = { ...data, pinHash };
        } else if (data.pin_hash && !data.pinHash) {
          data = { ...data, pinHash: data.pin_hash };
        }
        const safeData = { ...data, role: data.role || 'client' };
        setUser(safeData);
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(safeData));
      }
    });

    return () => unsubUser();
  }, [firebaseUser?.uid]);

  // ── NORMAL LOGIN: Phone + PIN only — NO OTP, NO reCAPTCHA ────────────────
  const loginWithPIN = useCallback(async (phone, pin) => {
    setError('');
    try {
      // 1. Pre-check: phone exists & account not blocked
      await validatePhoneExists(phone);

      // 2. Sign in with Firebase Auth (email/password with hashed PIN)
      const fbUser   = await signInWithPIN(phone, pin);
      const userData = await getUserDataByAuthUser(fbUser);

      if (!userData) {
        throw new Error('Account not found. Please sign up or contact support.');
      }
      if (userData.status === 'pending') {
        await auth.signOut();
        throw new Error('Your account is pending admin approval.');
      }
      if (userData.status === 'blocked') {
        await auth.signOut();
        throw new Error('Your account is blocked.');
      }

      setUser(userData);
      sessionStorage.setItem('sv_last_unlocked', Date.now().toString());
      return { success: true, role: userData.role };
    } catch (err) {
      const msg = err.message || 'Login failed. Please try again.';
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // ── LOGIN: SMS OTP ────────────────────────────────────────────────────────
  const loginWithSMSOTP = useCallback(async (otp) => {
    setError('');
    try {
      const fbUser = await verifyOTP(otp, false);
      const userData = await getUserDataByAuthUser(fbUser);
      if (!userData) throw new Error('Account not found.');
      if (userData.status === 'pending') {
        await auth.signOut();
        throw new Error('Your account is pending admin approval.');
      }
      if (userData.status === 'blocked') {
        await auth.signOut();
        throw new Error('Your account is blocked.');
      }
      setUser(userData);
      sessionStorage.setItem('sv_last_unlocked', Date.now().toString());
      return { success: true, role: userData.role };
    } catch (err) {
      const msg = err.message || 'OTP login failed. Please try again.';
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // ── LOGIN: Email OTP ──────────────────────────────────────────────────────
  const loginWithEmailOTP = useCallback(async (email, otp) => {
    setError('');
    try {
      const fbUser = await verifyEmailOTPApi(email, otp);
      const userData = await getUserDataByAuthUser(fbUser);
      if (!userData) throw new Error('Account not found.');
      if (userData.status === 'pending') {
        await auth.signOut();
        throw new Error('Your account is pending admin approval.');
      }
      if (userData.status === 'blocked') {
        await auth.signOut();
        throw new Error('Your account is blocked.');
      }
      setUser(userData);
      sessionStorage.setItem('sv_last_unlocked', Date.now().toString());
      return { success: true, role: userData.role };
    } catch (err) {
      const msg = err.message || 'Email OTP login failed. Please try again.';
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // ── SIGNUP Step 1: Send OTP ───────────────────────────────────────────────
  const sendPhoneOTP = useCallback(async (phone) => {
    setError('');
    try {
      await sendOTP(phone);
      return true;
    } catch (err) {
      const msg = err.message || 'Failed to send OTP.';
      setError(msg);
      return false;
    }
  }, []);


  // ── SIGNUP Step 2: Verify OTP + Set PIN + Create account ─────────────────
  const verifyOTPAndCreateAccount = useCallback(async (otpCode, { phone, name, email, pin, applicationDetails = {} }) => {
    setError('');
    try {
      // 1. Verify OTP — creates Firebase phone auth session
      await verifyOTP(otpCode);

      // 2. Create PIN-based email/password account (this is what persists for login)
      const { uid, pinHash } = await createPINAccount(phone, pin);

      // 3. Create Firestore profile
      const userData = await createUserInFirestore(uid, { name, phone, email, pinHash, applicationDetails });

      if (email) {
        /* ignore */
      }

      setUser({ ...userData, uid });
      sessionStorage.setItem('sv_last_unlocked', Date.now().toString());
      return { success: true, role: userData.role };
    } catch (err) {
      const msg = err.message || 'Signup failed. Please try again.';
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // ── FORGOT PIN Step 1: Verify phone exists, then send OTP ────────────────
  const sendForgotPINOTP = useCallback(async (phone) => {
    setError('');
    try {
      await validatePhoneExists(phone); // Fails fast if no account
      await sendOTP(phone);
      return true;
    } catch (err) {
      const msg = err.message || 'Failed to send OTP.';
      setError(msg);
      return false;
    }
  }, []);

  // ── FORGOT PIN Step 2: Verify OTP ────────────────────────────────────────
  const verifyForgotPINOTP = useCallback(async (otpCode) => {
    setError('');
    try {
      const fbUser = await verifyOTP(otpCode);
      return { success: true, uid: fbUser.uid };
    } catch (err) {
      const msg = err.message || 'OTP verification failed.';
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // ── FORGOT PIN Step 3: Set new PIN ────────────────────────────────────────
  const resetPIN = useCallback(async (phone, newPin) => {
    setError('');
    try {
      // Update Firebase Auth password on the current phone-authed session
      const newPinHash = await resetPINAfterOTP(phone, newPin);

      // Persist new pin_hash to Firestore
      const fbUser = auth.currentUser;
      if (fbUser) {
        await updatePinHashInFirestore(fbUser.uid, newPinHash);
      }

      return { success: true };
    } catch (err) {
      const msg = err.message || 'Failed to reset PIN.';
      setError(msg);
      return { success: false, error: msg };
    }
  }, []);

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    console.log('[TRACE] useAuth: Logout initiated');
    try {
      // 0. Remove FCM token FIRST, while the user is still fully authenticated and state is intact
      const currentUid = user?.uid || auth.currentUser?.uid;
      if (currentUid) {
        try {
          const PushNotificationService = (await import('../services/PushNotificationService')).default;
          await PushNotificationService.removeTokenFromFirestore(currentUid);
        } catch (e) {
          console.warn('Failed to remove FCM token before logout:', e);
        }
      }

      // 1. Clear local state FIRST to trigger unmount of components with listeners
      setUser(null);
      setFirebaseUser(null);
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem('sv_last_unlocked');

      // Wait a tiny bit to allow React to process the state update
      // and unsubscribe any active Firestore listeners before we kill the auth session.
      // This prevents the "Missing or insufficient permissions" error log.
      await new Promise(resolve => setTimeout(resolve, 50));

      // 2. Perform Firebase signOut
      await logoutUser(currentUid);
      console.log('[TRACE] useAuth: Logout successful');

      // Force a full page reload to the login screen.
      // This guarantees the app clears all memory, contexts, and lingering state
      // preventing issues where the user is bounced back into the dashboard.
      window.location.href = '/login';
    } catch (err) {
      console.error('[Auth] Logout error:', err);
      // Even if signOut fails, clear local state so the user can log in fresh
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem('sv_last_unlocked');
      setUser(null);
      setFirebaseUser(null);
      window.location.href = '/login';
    }
  }, []);

  // ── Clear error ───────────────────────────────────────────────────────────
  const clearError = useCallback(() => setError(''), []);

  // ── Legacy helpers (kept for backward compatibility) ──────────────────────
  // These allow old pages that haven't been updated to still function
  const verifyAndRegister = useCallback(async (otp, { phone, name }) => {
    setError('');
    try {
      const fbUser   = await verifyOTP(otp);
      const userData = await createUserInFirestore(fbUser.uid, { name, phone });
      setUser({ ...userData, uid: fbUser.uid });
      return true;
    } catch (err) {
      setError(err.message || 'OTP verification failed.');
      return false;
    }
  }, []);

  const verifyAndLogin = useCallback(async (otp) => {
    setError('');
    try {
      const fbUser   = await verifyOTP(otp);
      const userData = await getUserDataByAuthUser(fbUser);
      if (!userData) throw new Error('Account not found. Please sign up first.');
      if (userData.status === 'blocked') throw new Error('Your account has been blocked.');
      setUser(userData);
      return true;
    } catch (err) {
      setError(err.message || 'Login failed.');
      return false;
    }
  }, []);

  const validateLogin = useCallback(async (phone) => {
    setError('');
    try {
      const userData = await validatePhoneExists(phone);
      return userData;
    } catch (err) {
      setError(err.message || 'Validation failed.');
      return null;
    }
  }, []);

  const value = {
    user,
    firebaseUser,
    loading,
    authReady,
    error,

    // Auth state
    isAdmin:         user?.role === 'admin',
    isClient:        user?.role === 'client',
    isAuthenticated: !!user,

    // Primary auth actions
    loginWithPIN,          // Normal login — NO OTP
    loginWithSMSOTP,       // SMS OTP Login
    loginWithEmailOTP,     // Email OTP Login
    sendPhoneOTP,          // Signup: send OTP
    sendEmailOTP: async (email) => {
      setError('');
      try {
        await sendEmailOTPApi(email, false);
        return true;
      } catch (err) {
        setError(err.message || 'Failed to send Email OTP.');
        return false;
      }
    },
    verifyOTPAndCreateAccount, // Signup: verify OTP + set PIN
    sendForgotPINOTP,      // Forgot PIN: send OTP
    verifyForgotPINOTP,    // Forgot PIN: verify OTP
    resetPIN,              // Forgot PIN: set new PIN

    // Session
    logout,
    clearError,

    // Legacy (backward compat)
    verifyAndRegister,
    verifyAndLogin,
    validateLogin,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// useAuth Hook
// ─────────────────────────────────────────────────────────────────────────────
const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default useAuth;
