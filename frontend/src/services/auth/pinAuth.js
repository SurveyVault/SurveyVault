// /**
//  * pinAuth.js — PIN-based Firebase Authentication
//  *
//  * NORMAL LOGIN  → signInWithPIN(phone, pin)         — no OTP, no reCAPTCHA
//  * SIGNUP        → createPINAccount(phone, pin)       — after OTP verification
//  * FORGOT PIN    → resetPINAfterOTP(phone, newPin, oldPinHash)  — after OTP
//  * CHANGE PIN    → updatePIN(phone, oldPin, newPin)   — from Profile page
//  *
//  * Each user gets a synthetic Firebase Auth email account:
//  *   email    = 91XXXXXXXXXX@bls.surveyvault.app
//  *   password = SHA-256(phone + ":" + pin + ":" + PIN_HASH_DOMAIN)
//  */

// import {
//   createUserWithEmailAndPassword,
//   signInWithEmailAndPassword,
//   updatePassword,
//   fetchSignInMethodsForEmail,
// } from 'firebase/auth';
// import { doc, getDoc, query, collection, where, getDocs } from 'firebase/firestore';
// import { getFunctions, httpsCallable } from 'firebase/functions';
// import { auth, db } from '../firebase';
// import { authLog, authError } from './authConfig';
// import { PIN_HASH_DOMAIN } from './pinConstants';

// const EMAIL_DOMAIN = 'bls.surveyvault.app';

// // ── Helpers ──────────────────────────────────────────────────────────────────

// /** 8888888888 → "918888888888@bls.surveyvault.app" */
// export function phoneToEmail(phone) {
//   const digits = String(phone).replace(/\D/g, '');
//   const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
//   return `91${local}@${EMAIL_DOMAIN}`;
// }

// /** SHA-256( phone:pin:PIN_HASH_DOMAIN ) as hex string */
// export async function hashPIN(phone, pin) {
//   const digits = String(phone).replace(/\D/g, '');
//   const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
//   const buf = await crypto.subtle.digest(
//     'SHA-256',
//     new TextEncoder().encode(`${local}:${pin}:${PIN_HASH_DOMAIN}`),
//   );
//   return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
// }

// /**
//  * Returns true if a PIN account already exists for this phone number.
//  * Used to detect existing/old users who need one-time PIN setup.
//  */
// export async function pinAccountExists(phone) {
//   try {
//     const methods = await fetchSignInMethodsForEmail(auth, phoneToEmail(phone));
//     return methods.includes('password');
//   } catch {
//     return false;
//   }
// }

// // ── Core Auth Functions ───────────────────────────────────────────────────────

// /**
//  * Normal login — Email/Phone + PIN, NO OTP, NO reCAPTCHA.
//  *
//  * Throws `auth/needs-pin-setup` if no PIN account exists yet.
//  */
// export async function signInWithPIN(identifier, pin) {
//   let phone = null;
  
//   if (/^[6-9]\d{9}$/.test(identifier)) {
//     phone = identifier;
//   }

//   // If identifier is an email, we need to look up their phone to hash the PIN and get the synthetic email!
//   if (!phone && identifier.includes('@')) {
//     try {
//       const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
//       const querySnapshot = await getDocs(q);
//       if (!querySnapshot.empty) {
//         // Use the document that has a PIN set if there are multiple, to match validatePhoneExists logic
//         const docWithPin = querySnapshot.docs.find(d => d.data().has_pin || d.data().pin_hash);
//         const bestDoc = docWithPin || querySnapshot.docs[0];
//         const authData = bestDoc.data();
        
//         // We cannot read the users collection before login due to Firestore security rules.
//         // Instead, extract the phone from the auth_users document data or its ID.
//         phone = authData.phone || bestDoc.id;
        
//         if (!phone || phone.includes('@')) {
//           throw new Error('Account setup incomplete. No phone number attached to this email.');
//         }
//       } else {
//         throw new Error('No account found with this email.');
//       }
//     } catch (e) {
//       // Re-throw specific errors instead of masking them
//       if (e.message.includes('Account setup incomplete') || e.message.includes('No account found')) {
//         throw e;
//       }
//       authError('signInWithPIN email lookup error:', e);
//       throw new Error('Failed to find account by email. Try logging in with your phone number.');
//     }
//   }

//   // Always use the synthetic email for Firebase Auth!
//   const syntheticEmail = phoneToEmail(phone);
//   const pinHash = await hashPIN(phone, pin);
//   authLog('signInWithPIN →', syntheticEmail);

//   try {
//     const cred = await signInWithEmailAndPassword(auth, syntheticEmail, pinHash);
//     authLog('PIN sign-in ok, uid:', cred.user.uid);
//     return cred.user;
//   } catch (err) {
//     if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
//       const exists = await pinAccountExists(phone);
//       if (!exists) {
//         authLog('No PIN account found — user needs one-time OTP setup');
//         const e = new Error('NEEDS_PIN_SETUP');
//         e.code  = 'auth/needs-pin-setup';
//         throw e;
//       }
//     }
//     authError('signInWithPIN error:', err.code);
//     throw translatePINError(err);
//   }
// }

// export async function createPINAccount(phone, pin, realEmail = null) {
//   const email   = realEmail || phoneToEmail(phone);
//   const pinHash = await hashPIN(phone, pin);
//   authLog('createPINAccount →', email);

//   try {
//     const cred = await createUserWithEmailAndPassword(auth, email, pinHash);
//     authLog('PIN account created, uid:', cred.user.uid);
//     return { uid: cred.user.uid, pinHash };
//   } catch (err) {
//     if (err.code === 'auth/email-already-in-use') {
//       authLog('PIN account exists, signing in with provided PIN');
//       try {
//         const cred = await signInWithEmailAndPassword(auth, email, pinHash);
//         return { uid: cred.user.uid, pinHash };
//       } catch (signInErr) {
//         authError('createPINAccount: existing account sign-in failed:', signInErr.code);
        
//         if ((signInErr.code === 'auth/wrong-password' || signInErr.code === 'auth/invalid-credential') && auth.currentUser) {
//           authLog('User is authenticated via OTP, attempting to recover existing account PIN');
//           try {
//             const { getFunctions, httpsCallable } = await import('firebase/functions');
//             const functions = getFunctions(auth.app, 'asia-south1');
//             const resetUserPIN = httpsCallable(functions, 'resetUserPIN');
//             await resetUserPIN({ phone, newPinHash: pinHash });
            
//             const cred = await signInWithEmailAndPassword(auth, email, pinHash);
//             authLog('Successfully recovered existing account and signed in');
//             return { uid: cred.user.uid, pinHash };
//           } catch (recoverErr) {
//             authError('Failed to recover existing account:', recoverErr.message);
//           }
//         }
        
//         throw translatePINError(signInErr);
//       }
//     }
//     authError('createPINAccount error:', err.code);
//     throw translatePINError(err);
//   }
// }

// /**
//  * Resets PIN after OTP verification (Forgot PIN flow).
//  *
//  * Strategy:
//  *   1. Use the stored `oldPinHash` from Firestore to sign into the email account.
//  *   2. Update its password to `newPinHash`.
//  *   3. If oldPinHash is null or wrong → fall back to updating the current
//  *      OTP-auth user's password (adds email/password to the phone-auth user).
//  *
//  * @param {string} phone       - 10-digit phone
//  * @param {string} newPin      - New 4-digit PIN
//  * @param {string} oldPinHash  - Previous pin_hash from Firestore (can be null)
//  * @returns {Promise<string>}  New pin_hash
//  */
// export async function resetPINAfterOTP(phone, newPin, oldPinHash = null) {
//   const email      = phoneToEmail(phone);
//   const newPinHash = await hashPIN(phone, newPin);
//   authLog('resetPINAfterOTP for phone:', phone);

//   try {
//     const functions = getFunctions(auth.app, 'asia-south1');
//     const resetUserPIN = httpsCallable(functions, 'resetUserPIN');
    
//     await resetUserPIN({ phone, newPinHash });
    
//     authLog('PIN reset via Cloud Function — success');

//     // Verify email-account sign-in works after reset
//     try {
//       await signInWithEmailAndPassword(auth, email, newPinHash);
//       authLog('Email account sign-in verified after reset');
//     } catch {
//       authLog('Note: Could not immediately sign in with new PIN');
//     }
    
//     return newPinHash;
//   } catch (err) {
//     authError('PIN reset Cloud Function failed:', err.code, err.message);
//     if (err.message?.includes('unauthenticated')) {
//       throw new Error('Session expired. Please restart the PIN reset process.');
//     }
//     throw new Error(err.message || 'Unable to reset PIN automatically. Please try again.');
//   }
// }

// /**
//  * Changes PIN from within the app (Profile page).
//  * Re-authenticates via the email account using the old PIN.
//  *
//  * @param {string} phone  - 10-digit phone
//  * @param {string} oldPin - Current 4-digit PIN
//  * @param {string} newPin - New 4-digit PIN
//  * @returns {Promise<string>} new pin_hash
//  */
// export async function updatePIN(phone, oldPin, newPin) {
//   const email      = phoneToEmail(phone);
//   const oldPinHash = await hashPIN(phone, oldPin);
//   const newPinHash = await hashPIN(phone, newPin);
//   authLog('updatePIN for phone:', phone);

//   try {
//     // Sign into the email/password account with the old PIN
//     const cred = await signInWithEmailAndPassword(auth, email, oldPinHash);
//     await updatePassword(cred.user, newPinHash);
//     authLog('PIN changed successfully');
//     return newPinHash;
//   } catch (err) {
//     if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
//       throw new Error('Current PIN is incorrect. Please try again.');
//     }
//     if (err.code === 'auth/user-not-found') {
//       throw new Error('PIN account not found. Please use "Forgot PIN" to set a new one.');
//     }
//     authError('updatePIN error:', err.code);
//     throw translatePINError(err);
//   }
// }

// // ── Error translator ─────────────────────────────────────────────────────────
// function translatePINError(err) {
//   const map = {
//     'auth/wrong-password':         'Incorrect PIN. Please try again.',
//     'auth/invalid-credential':     'Incorrect PIN. Please try again.',
//     'auth/user-not-found':         'No account found. Please sign up first.',
//     'auth/too-many-requests':      'Too many failed attempts. Please wait a few minutes.',
//     'auth/user-disabled':          'Your account has been disabled. Contact Bharat Land Surveyors.',
//     'auth/network-request-failed': 'Network error. Please check your connection.',
//     'auth/invalid-email':          'Invalid account configuration. Please contact support.',
//     'auth/weak-password':          'PIN too simple. Please choose a different PIN.',
//   };
//   return new Error(map[err.code] || err.message || 'Authentication failed. Please try again.');
// }













/**
 * pinAuth.js — PIN-based Firebase Authentication
 *
 * NORMAL LOGIN  → signInWithPIN(phone, pin)         — no OTP, no reCAPTCHA
 * SIGNUP        → createPINAccount(phone, pin)       — after OTP verification
 * FORGOT PIN    → resetPINAfterOTP(phone, newPin, oldPinHash)  — after OTP
 * CHANGE PIN    → updatePIN(phone, oldPin, newPin)   — from Profile page
 *
 * Each user gets a synthetic Firebase Auth email account:
 *   email    = 91XXXXXXXXXX@bls.surveyvault.app
 *   password = SHA-256(phone + ":" + pin + ":" + PIN_HASH_DOMAIN)
 */

import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  linkWithCredential,
  updatePassword,
  fetchSignInMethodsForEmail,
} from 'firebase/auth';
import { doc, getDoc, query, collection, where, getDocs } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { auth, db } from '../firebase';
import { authLog, authError } from './authConfig';
import { PIN_HASH_DOMAIN } from './pinConstants';

const EMAIL_DOMAIN = 'bls.surveyvault.app';

// ── Helpers ──────────────────────────────────────────────────────────────────

/** 8888888888 → "918888888888@bls.surveyvault.app" */
export function phoneToEmail(phone) {
  const digits = String(phone).replace(/\D/g, '');
  const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return `91${local}@${EMAIL_DOMAIN}`;
}

/** SHA-256( phone:pin:PIN_HASH_DOMAIN ) as hex string */
export async function hashPIN(phone, pin) {
  const digits = String(phone).replace(/\D/g, '');
  const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${local}:${pin}:${PIN_HASH_DOMAIN}`),
  );
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Returns true if a PIN account already exists for this phone number.
 * Used to detect existing/old users who need one-time PIN setup.
 */
export async function pinAccountExists(phone) {
  try {
    const methods = await fetchSignInMethodsForEmail(auth, phoneToEmail(phone));
    return methods.includes('password');
  } catch {
    return false;
  }
}

// ── Core Auth Functions ───────────────────────────────────────────────────────

/**
 * Normal login — Email/Phone + PIN, NO OTP, NO reCAPTCHA.
 *
 * Throws `auth/needs-pin-setup` if no PIN account exists yet.
 */
export async function signInWithPIN(identifier, pin) {
  let phone = null;
  
  if (/^[6-9]\d{9}$/.test(identifier)) {
    phone = identifier;
  }

  // If identifier is an email, we need to look up their phone to hash the PIN and get the synthetic email!
  if (!phone && identifier.includes('@')) {
    try {
      const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        // Use the document that has a PIN set if there are multiple, to match validatePhoneExists logic
        const docWithPin = querySnapshot.docs.find(d => d.data().has_pin || d.data().pin_hash);
        const bestDoc = docWithPin || querySnapshot.docs[0];
        const authData = bestDoc.data();
        
        // We cannot read the users collection before login due to Firestore security rules.
        // Instead, extract the phone from the auth_users document data or its ID.
        phone = authData.phone || bestDoc.id;
        
        if (!phone || phone.includes('@')) {
          throw new Error('Account setup incomplete. No phone number attached to this email.');
        }
      } else {
        throw new Error('No account found with this email.');
      }
    } catch (e) {
      // Re-throw specific errors instead of masking them
      if (e.message.includes('Account setup incomplete') || e.message.includes('No account found')) {
        throw e;
      }
      authError('signInWithPIN email lookup error:', e);
      throw new Error('Failed to find account by email. Try logging in with your phone number.');
    }
  }

  // Always use the synthetic email for Firebase Auth!
  const syntheticEmail = phoneToEmail(phone);
  const pinHash = await hashPIN(phone, pin);
  authLog('signInWithPIN →', syntheticEmail);

  try {
    const cred = await signInWithEmailAndPassword(auth, syntheticEmail, pinHash);
    authLog('PIN sign-in ok, uid:', cred.user.uid);
    return cred.user;
  } catch (err) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
      const exists = await pinAccountExists(phone);
      if (!exists) {
        authLog('No PIN account found — user needs one-time OTP setup');
        const e = new Error('NEEDS_PIN_SETUP');
        e.code  = 'auth/needs-pin-setup';
        throw e;
      }
    }
    authError('signInWithPIN error:', err.code);
    throw translatePINError(err);
  }
}

export async function createPINAccount(phone, pin, realEmail = null) {
  const email = phoneToEmail(phone);
  const pinHash = await hashPIN(phone, pin);
  authLog('createPINAccount →', email);
  const current = auth.currentUser;
  if (current?.phoneNumber) {
    try {
      const linked = await linkWithCredential(current, EmailAuthProvider.credential(email, pinHash));
      authLog('PIN linked to the OTP account, uid:', linked.user.uid);
      return { uid: linked.user.uid, pinHash };
    } catch (err) {
      if (err.code !== 'auth/email-already-in-use' && err.code !== 'auth/provider-already-linked') {
        authError('createPINAccount link error:', err.code);
        throw translatePINError(err);
      }
    }
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pinHash);
    authLog('PIN account created, uid:', cred.user.uid);
    return { uid: cred.user.uid, pinHash };
  } catch (err) {
    if (err.code === 'auth/email-already-in-use') {
      const cred = await signInWithEmailAndPassword(auth, email, pinHash);
      return { uid: cred.user.uid, pinHash };
    }
    authError('createPINAccount error:', err.code);
    throw translatePINError(err);
  }
}

/**
 * Resets PIN after OTP verification (Forgot PIN flow).
 *
 * Strategy:
 *   1. Use the stored `oldPinHash` from Firestore to sign into the email account.
 *   2. Update its password to `newPinHash`.
 *   3. If oldPinHash is null or wrong → fall back to updating the current
 *      OTP-auth user's password (adds email/password to the phone-auth user).
 *
 * @param {string} phone       - 10-digit phone
 * @param {string} newPin      - New 4-digit PIN
 * @param {string} oldPinHash  - Previous pin_hash from Firestore (can be null)
 * @returns {Promise<string>}  New pin_hash
 */
export async function resetPINAfterOTP(phone, newPin, oldPinHash = null) {
  const email      = phoneToEmail(phone);
  const newPinHash = await hashPIN(phone, newPin);
  authLog('resetPINAfterOTP for phone:', phone);

  try {
    const functions = getFunctions(auth.app, 'asia-south1');
    const resetUserPIN = httpsCallable(functions, 'resetUserPIN');
    
    await resetUserPIN({ phone, newPinHash });
    
    authLog('PIN reset via Cloud Function — success');

    // Verify email-account sign-in works after reset
    try {
      await signInWithEmailAndPassword(auth, email, newPinHash);
      authLog('Email account sign-in verified after reset');
    } catch {
      authLog('Note: Could not immediately sign in with new PIN');
    }
    
    return newPinHash;
  } catch (err) {
    authError('PIN reset Cloud Function failed:', err.code, err.message);
    if (err.message?.includes('unauthenticated')) {
      throw new Error('Session expired. Please restart the PIN reset process.');
    }
    throw new Error(err.message || 'Unable to reset PIN automatically. Please try again.');
  }
}

/**
 * Changes PIN from within the app (Profile page).
 * Re-authenticates via the email account using the old PIN.
 *
 * @param {string} phone  - 10-digit phone
 * @param {string} oldPin - Current 4-digit PIN
 * @param {string} newPin - New 4-digit PIN
 * @returns {Promise<string>} new pin_hash
 */
export async function updatePIN(phone, oldPin, newPin) {
  const email      = phoneToEmail(phone);
  const oldPinHash = await hashPIN(phone, oldPin);
  const newPinHash = await hashPIN(phone, newPin);
  authLog('updatePIN for phone:', phone);

  try {
    // Sign into the email/password account with the old PIN
    const cred = await signInWithEmailAndPassword(auth, email, oldPinHash);
    await updatePassword(cred.user, newPinHash);
    authLog('PIN changed successfully');
    return newPinHash;
  } catch (err) {
    if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
      throw new Error('Current PIN is incorrect. Please try again.');
    }
    if (err.code === 'auth/user-not-found') {
      throw new Error('PIN account not found. Please use "Forgot PIN" to set a new one.');
    }
    authError('updatePIN error:', err.code);
    throw translatePINError(err);
  }
}

// ── Error translator ─────────────────────────────────────────────────────────
function translatePINError(err) {
  const map = {
    'auth/wrong-password':         'Incorrect PIN. Please try again.',
    'auth/invalid-credential':     'Incorrect PIN. Please try again.',
    'auth/user-not-found':         'No account found. Please sign up first.',
    'auth/too-many-requests':      'Too many failed attempts. Please wait a few minutes.',
    'auth/user-disabled':          'Your account has been disabled. Contact Bharat Land Surveyors.',
    'auth/network-request-failed': 'Network error. Please check your connection.',
    'auth/invalid-email':          'Invalid account configuration. Please contact support.',
    'auth/weak-password':          'PIN too simple. Please choose a different PIN.',
  };
  return new Error(map[err.code] || err.message || 'Authentication failed. Please try again.');
}

