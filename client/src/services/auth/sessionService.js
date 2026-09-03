/**
 * sessionService.js
 *
 * Handles all Firestore user profile operations:
 * - Create user on signup (after OTP verification)
 * - Validate PIN login credentials
 * - Fetch user data by UID or phone
 * - Migrate documents from temp phone_ UIDs to real auth UIDs
 * - Admin-created client profiles (Firestore-only, no fake email auth)
 *
 * PIN Security:
 *   - pin_hash (SHA-256) stored in Firestore — never plain text
 *   - Firebase Auth email/password account is the real auth gate
 *   - Firestore stores pin_hash only for display/admin reference
 */

import {
  doc, getDoc, setDoc, deleteDoc, updateDoc,
  collection, query, where, getDocs, serverTimestamp, runTransaction, writeBatch
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebase';
import { authLog, authError } from './authConfig';
import { Capacitor } from '@capacitor/core';

const ADMIN_PHONE = import.meta.env.VITE_ADMIN_PHONE || '9494466849';

// ── ID Generators ────────────────────────────────────────────────────────────
export async function generateClientId() {
  const counterRef = doc(db, 'settings', 'counters');

  try {
    const newId = await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);
      let currentSeq = 0; // Start at 0 so next is 1

      if (counterDoc.exists() && counterDoc.data().client_seq_new !== undefined) {
        currentSeq = counterDoc.data().client_seq_new;
      }

      const nextSeq = currentSeq + 1;
      transaction.set(counterRef, { client_seq_new: nextSeq }, { merge: true });

      return `BLS-${String(nextSeq).padStart(4, '0')}`;
    });
    return newId;
  } catch (error) {
    authError('Failed to generate client ID:', error);
    return `BLS-${String(Math.floor(1 + Math.random() * 9999)).padStart(4, '0')}`;
  }
}

export async function generateAdminId() {
  const counterRef = doc(db, 'settings', 'counters');

  try {
    const newId = await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);
      let currentSeq = 0;

      if (counterDoc.exists() && counterDoc.data().admin_seq !== undefined) {
        currentSeq = counterDoc.data().admin_seq;
      }

      const nextSeq = currentSeq + 1;
      transaction.set(counterRef, { admin_seq: nextSeq }, { merge: true });

      return `ADM-${String(nextSeq).padStart(3, '0')}`;
    });
    return newId;
  } catch (error) {
    authError('Failed to generate admin ID:', error);
    return `ADM-${String(Math.floor(1 + Math.random() * 999)).padStart(3, '0')}`;
  }
}

export async function generateSubAdminId() {
  const counterRef = doc(db, 'settings', 'counters');

  try {
    const newId = await runTransaction(db, async (transaction) => {
      const counterDoc = await transaction.get(counterRef);
      let currentSeq = 0;

      if (counterDoc.exists() && counterDoc.data().subadmin_seq !== undefined) {
        currentSeq = counterDoc.data().subadmin_seq;
      }

      const nextSeq = currentSeq + 1;
      transaction.set(counterRef, { subadmin_seq: nextSeq }, { merge: true });

      return `SUB-${String(nextSeq).padStart(3, '0')}`;
    });
    return newId;
  } catch (error) {
    authError('Failed to generate sub-admin ID:', error);
    return `SUB-${String(Math.floor(1 + Math.random() * 999)).padStart(3, '0')}`;
  }
}

// ── User profile schema factory ────────────────────────────────────────────
function buildUserProfile({ uid, name, phone, email, clientId, pinHash = null, overrides = {} }) {
  const isAdmin = phone === ADMIN_PHONE;
  return {
    uid,
    client_id: clientId || '', // e.g. BLS-1001
    name: name.trim(),
    name_telugu: '',
    phone,
    email: email ? email.toLowerCase().trim() : '',
    pin_hash: pinHash,            // SHA-256(phone:pin:salt) — never plain text
    role: isAdmin ? 'admin' : 'client',
    status: isAdmin ? 'active' : 'pending',
    vault_balance: 0,
    land_details: {},
    profile_completed: isAdmin,
    blocked_at: null,
    created_at: serverTimestamp(),
    ...overrides,
  };
}

// ── Referral Code Generator ────────────────────────────────────────────────
export async function generateUniqueReferralCode(name) {
  const base = name ? name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, '') : 'USR';
  const prefix = base.padEnd(3, 'S');
  
  const { query, collection, where, getDocs } = await import('firebase/firestore');
  const usersRef = collection(db, 'users');
  
  let isUnique = false;
  let code = '';
  
  while (!isUnique) {
    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    code = `${prefix}${randomSuffix}`;
    try {
      const q = query(usersRef, where('referralCode', '==', code));
      const snapshot = await getDocs(q);
      if (snapshot.empty) {
        isUnique = true;
      }
    } catch (error) {
      // Fallback: If client doesn't have permission to query 'users' collection (e.g. during signup),
      // we assume the code is unique to prevent blocking the signup flow.
      // Collision probability is ~1 in 1.6M per prefix.
      console.warn("[Auth] Could not verify referral code uniqueness, assuming unique.", error.code);
      isUnique = true;
    }
  }
  return code;
}

// ── Create user on Signup ──────────────────────────────────────────────────
/**
 * Creates a Firestore user document after OTP verification + PIN setup.
 * Safe to call multiple times — idempotent.
 *
 * @param {string} uid     - Firebase Auth UID (from PIN account creation)
 * @param {string} name    - User's full name
 * @param {string} phone   - 10-digit phone number
 * @param {string} pinHash - SHA-256 hash of the PIN
 * @returns {Object} Firestore user data
 */
export async function createUserInFirestore(uid, { 
  name, 
  phone, 
  email, 
  pinHash = null, 
  applicationDetails = {},
  referredBy = null,
  referralCode = null,
  hasTriggeredReferralReward = false,
  totalPointsBalance = 0
}) {
  const userRef = doc(db, 'users', uid);
  const existing = await getDoc(userRef);

  let profileData;

  if (!existing.exists()) {
    authLog('Creating new Firestore user profile, uid:', uid);
    const clientId = await generateClientId();
    
    // Ignore any passed-in referralCode (which might be the phone number) and generate a new unique one
    const newReferralCode = await generateUniqueReferralCode(name);
    
    profileData = buildUserProfile({ 
      uid, 
      name, 
      phone, 
      email, 
      clientId, 
      pinHash, 
      overrides: { 
        applicationDetails,
        referredBy,
        referralCode: newReferralCode,
        hasTriggeredReferralReward,
        totalPointsBalance
      } 
    });
    await setDoc(userRef, profileData);
  } else {
    authLog('User already exists in Firestore, skipping create');
    profileData = existing.data();
    // Generate clientId if missing for existing users
    if (!profileData.client_id) {
      const clientId = await generateClientId();
      await updateDoc(userRef, { client_id: clientId });
      profileData.client_id = clientId;
    }
    // Update pin_hash if it wasn't set during original creation
    if (pinHash && !profileData.pin_hash) {
      await updateDoc(userRef, { pin_hash: pinHash });
      profileData.pin_hash = pinHash;
    }
    // Update referredBy if user claimed an admin-created account using a referral link
    if (referredBy && !profileData.referredBy) {
      await updateDoc(userRef, { 
        referredBy,
        hasTriggeredReferralReward: false
      });
      profileData.referredBy = referredBy;
    }
  }

  // Always upsert auth_users for consistency
  await setDoc(doc(db, 'auth_users', phone), {
    phone,
    email: profileData.email,
    uid,
    pin_hash: pinHash || profileData.pin_hash,
    role: profileData.role,
    status: profileData.status
  }, { merge: true });

  return profileData;
}

// ── Fetch user by UID ──────────────────────────────────────────────────────
export async function getUserData(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

// ── Fetch user after Firebase Auth sign-in ─────────────────────────────────
/**
 * Resolves the Firestore user profile after Firebase Auth authenticates.
 * Handles UID migration: if the Firestore doc was created with a different UID
 * (e.g. from old phone-auth or admin-created temp UID), migrates to new UID.
 *
 * @param {import('firebase/auth').User} firebaseUser
 * @returns {Object|null} Firestore user data or null
 */
export async function getUserDataByAuthUser(firebaseUser) {
  console.log(`[TRACE] getUserDataByAuthUser: uid=${firebaseUser?.uid || 'null'}`);
  if (!firebaseUser) return null;

  // 1. Primary lookup by UID (fast path — covers 99% of cases)
  const docRef = doc(db, 'users', firebaseUser.uid);
  let docSnap = null;
  try {
    docSnap = await getDoc(docRef);
  } catch (err) {
    if (err.code === 'permission-denied') {
      authLog('Primary lookup threw permission-denied. Possible non-existent document during migration.', err.message);
    } else {
      throw err;
    }
  }

  if (docSnap && docSnap.exists()) {
    console.log(`[TRACE] getUserDataByAuthUser: Primary lookup success for ${firebaseUser.uid}`);
    const data = docSnap.data();
    return { ...data, role: data.role || 'client', uid: firebaseUser.uid, id: firebaseUser.uid };
  }

  // 2. Fallback: look up via auth_users for UID migration
  const emailPhone = firebaseUser.email
    ? firebaseUser.email.split('@')[0].replace(/^91/, '') // strip 91 prefix
    : null;

  const rawPhone = firebaseUser.phoneNumber
    ? firebaseUser.phoneNumber.replace('+91', '')
    : emailPhone;

  if (rawPhone) {
    authLog('UID not found, searching via auth_users for phone:', rawPhone);
    const authDoc = await getDoc(doc(db, 'auth_users', rawPhone));
    let oldUid = null;

    if (authDoc.exists() && authDoc.data().uid !== firebaseUser.uid) {
      oldUid = authDoc.data().uid;
    } else {
      // 3. Bulletproof Fallback: query users collection by phone
      const q = query(collection(db, 'users'), where('phone', '==', rawPhone));
      const qs = await getDocs(q);
      if (!qs.empty) {
        oldUid = qs.docs[0].id;
      }
    }

    // 4. Always check for orphaned requests/invoices on the temp phone UID
    // This catches users whose profile migrated, but whose requests were created later by an admin using the old ID.
    try {
      const orphanUid = `phone_${rawPhone}`;
      const batch = writeBatch(db);
      let hasOrphans = false;

      const reqQuery = query(collection(db, 'service_requests'), where('client_id', '==', orphanUid));
      const reqSnap = await getDocs(reqQuery);
      reqSnap.forEach((d) => {
        batch.update(doc(db, 'service_requests', d.id), {
          client_id: firebaseUser.uid,
          clientId: firebaseUser.uid
        });
        hasOrphans = true;
      });

      const invQuery = query(collection(db, 'invoices'), where('client_id', '==', orphanUid));
      const invSnap = await getDocs(invQuery);
      invSnap.forEach((d) => {
        batch.update(doc(db, 'invoices', d.id), {
          client_id: firebaseUser.uid
        });
        hasOrphans = true;
      });

      if (hasOrphans) {
        await batch.commit();
        authLog(`Recovered orphaned requests/invoices from ${orphanUid} to ${firebaseUser.uid}`);
      }
    } catch(e) {
      console.warn('Failed to migrate orphaned docs', e);
    }

    if (oldUid && oldUid !== firebaseUser.uid) {
      const oldDocRef = doc(db, 'users', oldUid);
      let oldDocSnap = null;
      try {
        oldDocSnap = await getDoc(oldDocRef);
      } catch (err) {
        if (err.code === 'permission-denied') {
          authLog('Migration getDoc threw permission-denied. Document likely does not exist.');
        } else {
          authError('Migration getDoc failed:', err.message);
        }
      }

      if (oldDocSnap && oldDocSnap.exists()) {
        const userData = oldDocSnap.data();
        const migratedData = {
          ...userData,
          uid: firebaseUser.uid,
          id: firebaseUser.uid,
          pending_auth_claim: false,
        };

        try {
          authLog('Migrating Firestore doc from', oldUid, '→', firebaseUser.uid);
          await setDoc(doc(db, 'users', firebaseUser.uid), migratedData);
        } catch (err) {
          authError('Migration setDoc failed:', err.message);
          return null; // Stop migration if setDoc fails
        }

        try {
          await deleteDoc(oldDocRef);
        } catch (err) {
          authError('Migration deleteDoc failed:', err.message);
        }

        try {
          // Update auth_users with new real UID
          await setDoc(doc(db, 'auth_users', rawPhone), { uid: firebaseUser.uid }, { merge: true });
        } catch (err) {
          authError('Migration auth_users update failed:', err.message);
        }

        return migratedData;
      }
    }
  }

  authLog('No Firestore profile found for auth user:', firebaseUser.uid);
  return null;
}

// ── Validate login: check phone exists + status ───────────────────────────
/**
 * Pre-login check: confirms the phone exists in Firestore and account is not blocked.
 * Called before PIN authentication to give better error messages.
 *
 * @param {string} phone - 10-digit phone number
 * @returns {{ exists: boolean, status: string, userData: Object }}
 */
export async function validatePhoneExists(identifier) {
  let authUserDoc;
  let authData;

  if (identifier.includes('@')) {
    // Lookup by email
    const { query, collection, where, getDocs } = await import('firebase/firestore');
    const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      throw new Error('No account found with this email. Please sign up first.');
    }

    // Find a document that has a pin_hash, otherwise just use the first one
    const docWithPin = querySnapshot.docs.find(d => d.data().pin_hash);
    authData = docWithPin ? docWithPin.data() : querySnapshot.docs[0].data();
  } else {
    // Lookup by phone (document ID)
    authUserDoc = await getDoc(doc(db, 'auth_users', identifier));
    if (!authUserDoc.exists()) {
      throw new Error('No account found with this phone number. Please sign up first.');
    }
    authData = authUserDoc.data();
  }

  // Blocked accounts: prevent login
  if (authData.status === 'blocked') {
    throw new Error(
      'Your account has been blocked. Please contact Bharat Land Surveyors for assistance.'
    );
  }
  
  // Pending accounts: prevent login
  if (authData.status === 'pending') {
    throw new Error(
      'Your registration is pending approval. Our team will contact you. Please wait.\n\nమీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.'
    );
  }

  return authData;
}

// ── Update PIN hash in Firestore ────────────────────────────────────────────
/**
 * Saves the new pin_hash to the user's Firestore document.
 * Called after PIN creation (signup) or PIN reset (forgot PIN).
 *
 * @param {string} uid     - Firestore document ID (same as Firebase Auth UID)
 * @param {string} pinHash - SHA-256 hash of the new PIN
 */
export async function updatePinHashInFirestore(uid, pinHash) {
  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, { pin_hash: pinHash });

  // Try to find the phone number and email to update auth_users too
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    const data = snap.data();
    if (data.phone) {
      await updateDoc(doc(db, 'auth_users', data.phone), { pin_hash: pinHash }).catch(e => console.warn('update auth_users (phone) failed', e));
    }
    if (data.email) {
      // For users who signed up with Google, there might be a document keyed by email
      await updateDoc(doc(db, 'auth_users', data.email), { pin_hash: pinHash }).catch(e => console.warn('update auth_users (email) failed', e));
    }
  }

  authLog('pin_hash updated in Firestore for uid:', uid);
}

export async function adminCreateClient(name, phone, email = '', appDetails = {}, referralCode = '', assignedSubadmins = []) {
  const cleaned = phone.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
  }

  // Check for duplicate in auth_users
  const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
  if (authDoc.exists()) {
    throw new Error('A client with this phone number already exists.');
  }

  const tempUid = `phone_${cleaned}`;
  const clientId = await generateClientId();
  const newReferralCode = await generateUniqueReferralCode(name);
  
  const profileData = buildUserProfile({
    uid: tempUid,
    name,
    phone: cleaned,
    email: email.trim().toLowerCase(),
    clientId,
    overrides: {
      created_by: 'admin',
      pending_auth_claim: true,   // Will be cleared on first login
      status: 'new',              // Admin created, starts as new instead of active
      applicationDetails: appDetails,
      referredBy: referralCode ? referralCode.toUpperCase() : null,
      referralCode: newReferralCode,
      hasTriggeredReferralReward: false,
      totalPointsBalance: 0,
      ...(assignedSubadmins && assignedSubadmins.length > 0 && { assigned_subadmins: assignedSubadmins }),
    },
  });

  // 1. Create the main profile document
  await setDoc(doc(db, 'users', tempUid), profileData);

  // 2. Create the auth lookup document
  await setDoc(doc(db, 'auth_users', cleaned), {
    phone: cleaned,
    email: profileData.email,
    uid: tempUid,
    pin_hash: null,
    role: profileData.role,
    status: profileData.status
  });

  authLog('Admin created client profile, tempUid:', tempUid);
  return tempUid;
}

// ── Admin: Create Sub-Admin profile (Firestore-only) ──────────────────────
/**
 * Creates a sub-admin profile record in Firestore.
 * Does NOT create any Firebase Auth user — they authenticate on first login.
 * The sub-admin gets a temp doc ID of "phone_XXXXXXXXXX".
 *
 * @param {string} name  - Sub-Admin display name
 * @param {string} phone - 10-digit phone number
 * @returns {string} The temporary Firestore document ID
 */
export async function adminCreateSubAdmin(name, phone) {
  const cleaned = phone.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
  }

  // Check for duplicate in auth_users
  const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
  if (authDoc.exists()) {
    throw new Error('A user with this phone number already exists.');
  }

  const tempUid = `phone_${cleaned}`;
  // Generate a distinct ID for sub-admins, or we can just use the same logic
  const subAdminId = await generateSubAdminId();
  const newReferralCode = await generateUniqueReferralCode(name);

  const profileData = buildUserProfile({
    uid: tempUid,
    name,
    phone: cleaned,
    clientId: subAdminId,
    overrides: {
      role: 'subadmin',
      status: 'active',
      created_by: 'admin',
      pending_auth_claim: true,   // Will be cleared on first login
      referralCode: newReferralCode,
    },
  });

  // 1. Create the main profile document
  await setDoc(doc(db, 'users', tempUid), profileData);

  // 2. Create the auth lookup document
  await setDoc(doc(db, 'auth_users', cleaned), {
    phone: cleaned,
    email: profileData.email,
    uid: tempUid,
    pin_hash: null,
    role: profileData.role,
    status: profileData.status
  });

  authLog('Admin created sub-admin profile, tempUid:', tempUid);
  return tempUid;
}

// ── Sign Out ───────────────────────────────────────────────────────────────
export async function logoutUser(uid) {
  authLog('Logging out user');
  
  const targetUid = uid || auth.currentUser?.uid;
  // Clear FCM token from Firestore before signing out, to stop push notifications
  if (targetUid) {
    try {
      const PushNotificationService = (await import('../PushNotificationService')).default;
      await PushNotificationService.removeTokenFromFirestore(targetUid);
    } catch (e) {
      console.warn('Failed to remove FCM token on logout:', e);
    }
  }

  await signOut(auth);

  if (Capacitor.getPlatform() !== 'web') {
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      await FirebaseAuthentication.signOut();
      authLog('Capacitor native FirebaseAuthentication signed out.');
    } catch (e) {
      console.warn('Failed to sign out of native Firebase auth:', e);
    }
  }

  sessionStorage.removeItem('sv_user');
  localStorage.removeItem('sv_session');
}

// ── Legacy: validateLoginCredentials (kept for backward compat) ────────────
/** @deprecated Use validatePhoneExists() instead */
export async function validateLoginCredentials(phone) {
  return validatePhoneExists(phone);
}
