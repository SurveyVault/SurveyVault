// // /**
// //  * sessionService.js
// //  *
// //  * Handles all Firestore user profile operations:
// //  * - Create user on signup (after OTP verification)
// //  * - Validate PIN login credentials
// //  * - Fetch user data by UID or phone
// //  * - Migrate documents from temp phone_ UIDs to real auth UIDs
// //  * - Admin-created client profiles (Firestore-only, no fake email auth)
// //  *
// //  * PIN Security:
// //  *   - pin_hash (SHA-256) is stored in the owner-only
// //  *     /users/{uid}/private/credentials document — never in a broadly readable doc
// //  *   - Firebase Auth email/password account is the real auth gate
// //  *   - Only a boolean `has_pin` flag is kept in the public auth_users lookup table
// //  */

// // import {
// //   doc, getDoc, setDoc, deleteDoc, updateDoc, deleteField,
// //   collection, query, where, getDocs, serverTimestamp, writeBatch
// // } from 'firebase/firestore';
// // import { httpsCallable } from 'firebase/functions';
// // import { signOut } from 'firebase/auth';
// // import { auth, db, functions } from '../firebase';
// // import { authLog, authError } from './authConfig';
// // import { Capacitor } from '@capacitor/core';
// // import { buildAllocationPayload } from '../allocationPayload';

// // const ADMIN_PHONE = import.meta.env.VITE_ADMIN_PHONE || '9494466849';

// // // ── ID Generators ────────────────────────────────────────────────────────────
// // async function allocateSequentialId(kind, label, idempotencyKey) {
// //   try {
// //     const callable = httpsCallable(functions, 'allocateSequentialId');
// //     const { data } = await callable(buildAllocationPayload(kind, idempotencyKey));
// //     return data.id;
// //   } catch (error) {
// //     authError(`Failed to generate ${label}:`, error);
// //     throw error;
// //   }
// // }

// // export async function generateClientId() {
// //   return allocateSequentialId('client', 'client ID');
// // }

// // export async function generateAdminId() {
// //   return allocateSequentialId('admin', 'admin ID');
// // }

// // export async function generateSubAdminId() {
// //   return allocateSequentialId('subadmin', 'sub-admin ID');
// // }

// // // ── User profile schema factory ────────────────────────────────────────────
// // function buildUserProfile({ uid, name, phone, email, clientId, overrides = {} }) {
// //   const isAdmin = phone === ADMIN_PHONE;
// //   return {
// //     uid,
// //     client_id: clientId || '', // e.g. BLS-1001
// //     name: name.trim(),
// //     name_telugu: '',
// //     phone,
// //     email: email ? email.toLowerCase().trim() : '',
// //     role: isAdmin ? 'admin' : 'client',
// //     status: isAdmin ? 'active' : 'pending',
// //     vault_balance: 0,
// //     land_details: {},
// //     profile_completed: isAdmin,
// //     blocked_at: null,
// //     created_at: serverTimestamp(),
// //     ...overrides,
// //   };
// // }

// // // ── PIN credential storage (owner-only subcollection) ──────────────────────
// // // The legacy pin_hash previously lived on the /users document, which was
// // // readable by admins, subadmins and (for admin accounts) any authenticated
// // // user — enough to brute-force a 4-digit PIN offline. Credentials now live in
// // // /users/{uid}/private/credentials, readable only by the owner (trusted Cloud
// // // Functions use the Admin SDK and bypass rules).
// // function credentialsRef(uid) {
// //   return doc(db, 'users', uid, 'private', 'credentials');
// // }

// // export async function getPinHash(uid) {
// //   if (!uid) return null;
// //   try {
// //     const snap = await getDoc(credentialsRef(uid));
// //     if (snap.exists() && snap.data().pin_hash) return snap.data().pin_hash;
// //   } catch (err) {
// //     authLog('getPinHash subcollection read failed:', err?.code || err?.message);
// //   }
// //   // Fallback to the legacy location for accounts that predate the migration.
// //   try {
// //     const snap = await getDoc(doc(db, 'users', uid));
// //     return snap.exists() ? (snap.data().pin_hash || null) : null;
// //   } catch (err) {
// //     return null;
// //   }
// // }

// // async function persistPinHash(uid, pinHash) {
// //   await setDoc(credentialsRef(uid), {
// //     pin_hash: pinHash,
// //     updated_at: serverTimestamp(),
// //   }, { merge: true });
// // }

// // /**
// //  * Moves a legacy pin_hash from the broadly readable /users document into the
// //  * owner-only subcollection and removes it from the parent document. Best-effort:
// //  * if the cleanup write fails the PIN still works via the fallback read.
// //  */
// // export async function migrateLegacyPinHash(uid, legacyHash) {
// //   if (!uid || !legacyHash) return;
// //   await persistPinHash(uid, legacyHash);
// //   try {
// //     await updateDoc(doc(db, 'users', uid), { pin_hash: deleteField() });
// //   } catch (err) {
// //     authLog('Legacy pin_hash cleanup failed (will retry on next login):', err?.code || err?.message);
// //   }
// // }

// // // ── Referral Code Generator ────────────────────────────────────────────────
// // export async function generateUniqueReferralCode(name) {
// //   const base = name ? name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, '') : 'USR';
// //   const prefix = base.padEnd(3, 'S');
  
// //   const { query, collection, where, getDocs } = await import('firebase/firestore');
// //   const usersRef = collection(db, 'users');
  
// //   let isUnique = false;
// //   let code = '';
  
// //   while (!isUnique) {
// //     const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
// //     code = `${prefix}${randomSuffix}`;
// //     try {
// //       const q = query(usersRef, where('referralCode', '==', code));
// //       const snapshot = await getDocs(q);
// //       if (snapshot.empty) {
// //         isUnique = true;
// //       }
// //     } catch (error) {
// //       // Fallback: If client doesn't have permission to query 'users' collection (e.g. during signup),
// //       // we assume the code is unique to prevent blocking the signup flow.
// //       // Collision probability is ~1 in 1.6M per prefix.
// //       console.warn("[Auth] Could not verify referral code uniqueness, assuming unique.", error.code);
// //       isUnique = true;
// //     }
// //   }
// //   return code;
// // }

// // // ── Create user on Signup ──────────────────────────────────────────────────
// // /**
// //  * Creates a Firestore user document after OTP verification + PIN setup.
// //  * Safe to call multiple times — idempotent.
// //  *
// //  * @param {string} uid     - Firebase Auth UID (from PIN account creation)
// //  * @param {string} name    - User's full name
// //  * @param {string} phone   - 10-digit phone number
// //  * @param {string} pinHash - SHA-256 hash of the PIN
// //  * @returns {Object} Firestore user data
// //  */
// // export async function createUserInFirestore(uid, { 
// //   name, 
// //   phone, 
// //   email, 
// //   pinHash = null, 
// //   applicationDetails = {},
// //   referredBy = null,
// //   referralCode = null,
// //   hasTriggeredReferralReward = false,
// //   totalPointsBalance = 0
// // }) {
// //   const userRef = doc(db, 'users', uid);
// //   const existing = await getDoc(userRef);

// //   let profileData;

// //   if (!existing.exists()) {
// //     authLog('Creating new Firestore user profile, uid:', uid);
// //     const clientId = await generateClientId();
    
// //     // Ignore any passed-in referralCode (which might be the phone number) and generate a new unique one
// //     const newReferralCode = await generateUniqueReferralCode(name);
    
// //     profileData = buildUserProfile({ 
// //       uid, 
// //       name, 
// //       phone, 
// //       email, 
// //       clientId, 
// //       overrides: { 
// //         applicationDetails,
// //         referredBy,
// //         referralCode: newReferralCode,
// //         hasTriggeredReferralReward,
// //         totalPointsBalance
// //       } 
// //     });
// //     await setDoc(userRef, profileData);
// //   } else {
// //     authLog('User already exists in Firestore, skipping create');
// //     profileData = existing.data();
// //     // Generate clientId if missing for existing users
// //     if (!profileData.client_id) {
// //       const clientId = await generateClientId();
// //       await updateDoc(userRef, { client_id: clientId });
// //       profileData.client_id = clientId;
// //     }
// //     // Update referredBy if user claimed an admin-created account using a referral link
// //     if (referredBy && !profileData.referredBy) {
// //       await updateDoc(userRef, { 
// //         referredBy,
// //         hasTriggeredReferralReward: false
// //       });
// //       profileData.referredBy = referredBy;
// //     }
// //   }

// //   // Store the PIN hash in the owner-only credentials document.
// //   if (pinHash) {
// //     await persistPinHash(uid, pinHash);
// //   }

// //   // Always upsert auth_users for consistency.
// //   // NOTE: auth_users is publicly readable (pre-login lookup), so it must never
// //   // contain credential material. We store only a boolean `has_pin` flag; the
// //   // actual pin_hash lives in the owner-only /users/{uid}/private subcollection.
// //   // role/status are written only on first create and must match the authoritative
// //   // /users profile (clients may never change authorization fields afterwards).
// //   const authRef = doc(db, 'auth_users', phone);
// //   const authSnap = await getDoc(authRef);
// //   const hasPin = !!(pinHash || profileData.pin_hash || (await getPinHash(uid)));
// //   if (!authSnap.exists()) {
// //     await setDoc(authRef, {
// //       phone,
// //       email: profileData.email,
// //       uid,
// //       has_pin: hasPin,
// //       role: profileData.role,
// //       status: profileData.status,
// //     });
// //   } else {
// //     await updateDoc(authRef, { has_pin: hasPin });
// //   }

// //   return profileData;
// // }

// // // ── Fetch user by UID ──────────────────────────────────────────────────────
// // export async function getUserData(uid) {
// //   const snap = await getDoc(doc(db, 'users', uid));
// //   return snap.exists() ? snap.data() : null;
// // }

// // // ── Fetch user after Firebase Auth sign-in ─────────────────────────────────
// // /**
// //  * Resolves the Firestore user profile after Firebase Auth authenticates.
// //  * Handles UID migration: if the Firestore doc was created with a different UID
// //  * (e.g. from old phone-auth or admin-created temp UID), migrates to new UID.
// //  *
// //  * @param {import('firebase/auth').User} firebaseUser
// //  * @returns {Object|null} Firestore user data or null
// //  */
// // export async function getUserDataByAuthUser(firebaseUser) {
// //   console.log(`[TRACE] getUserDataByAuthUser: uid=${firebaseUser?.uid || 'null'}`);
// //   if (!firebaseUser) return null;

// //   // 1. Primary lookup by UID (fast path — covers 99% of cases)
// //   const docRef = doc(db, 'users', firebaseUser.uid);
// //   let docSnap = null;
// //   try {
// //     docSnap = await getDoc(docRef);
// //   } catch (err) {
// //     if (err.code === 'permission-denied') {
// //       authLog('Primary lookup threw permission-denied. Possible non-existent document during migration.', err.message);
// //     } else {
// //       throw err;
// //     }
// //   }

// //   if (docSnap && docSnap.exists()) {
// //     console.log(`[TRACE] getUserDataByAuthUser: Primary lookup success for ${firebaseUser.uid}`);
// //     const data = docSnap.data();
// //     // Pull the credential from the owner-only store, and transparently migrate
// //     // any legacy pin_hash that still lives on the broadly readable parent doc.
// //     const pinHash = await getPinHash(firebaseUser.uid);
// //     if (data.pin_hash) {
// //       delete data.pin_hash;
// //       migrateLegacyPinHash(firebaseUser.uid, pinHash).catch(() => {});
// //     }
// //     return {
// //       ...data,
// //       ...(pinHash ? { pinHash } : {}),
// //       role: data.role || 'client',
// //       uid: firebaseUser.uid,
// //       id: firebaseUser.uid,
// //     };
// //   }

// //   // 2. Fallback: look up via auth_users for UID migration
// //   const emailPhone = firebaseUser.email
// //     ? firebaseUser.email.split('@')[0].replace(/^91/, '') // strip 91 prefix
// //     : null;

// //   const rawPhone = firebaseUser.phoneNumber
// //     ? firebaseUser.phoneNumber.replace('+91', '')
// //     : emailPhone;

// //   if (rawPhone) {
// //     authLog('UID not found, searching via auth_users for phone:', rawPhone);
// //     const authDoc = await getDoc(doc(db, 'auth_users', rawPhone));
// //     let oldUid = null;

// //     if (authDoc.exists() && authDoc.data().uid !== firebaseUser.uid) {
// //       oldUid = authDoc.data().uid;
// //     } else {
// //       // 3. Bulletproof Fallback: query users collection by phone
// //       const q = query(collection(db, 'users'), where('phone', '==', rawPhone));
// //       const qs = await getDocs(q);
// //       if (!qs.empty) {
// //         oldUid = qs.docs[0].id;
// //       }
// //     }

// //     // 4. Always check for orphaned requests/invoices on the temp phone UID
// //     // This catches users whose profile migrated, but whose requests were created later by an admin using the old ID.
// //     try {
// //       const orphanUid = `phone_${rawPhone}`;
// //       const batch = writeBatch(db);
// //       let hasOrphans = false;

// //       const reqQuery = query(collection(db, 'service_requests'), where('client_id', '==', orphanUid));
// //       const reqSnap = await getDocs(reqQuery);
// //       reqSnap.forEach((d) => {
// //         batch.update(doc(db, 'service_requests', d.id), {
// //           client_id: firebaseUser.uid,
// //           clientId: firebaseUser.uid
// //         });
// //         hasOrphans = true;
// //       });

// //       const invQuery = query(collection(db, 'invoices'), where('client_id', '==', orphanUid));
// //       const invSnap = await getDocs(invQuery);
// //       invSnap.forEach((d) => {
// //         batch.update(doc(db, 'invoices', d.id), {
// //           client_id: firebaseUser.uid
// //         });
// //         hasOrphans = true;
// //       });

// //       if (hasOrphans) {
// //         await batch.commit();
// //         authLog(`Recovered orphaned requests/invoices from ${orphanUid} to ${firebaseUser.uid}`);
// //       }
// //     } catch(e) {
// //       console.warn('Failed to migrate orphaned docs', e);
// //     }

// //     if (oldUid && oldUid !== firebaseUser.uid) {
// //       const oldDocRef = doc(db, 'users', oldUid);
// //       let oldDocSnap = null;
// //       try {
// //         oldDocSnap = await getDoc(oldDocRef);
// //       } catch (err) {
// //         if (err.code === 'permission-denied') {
// //           authLog('Migration getDoc threw permission-denied. Document likely does not exist.');
// //         } else {
// //           authError('Migration getDoc failed:', err.message);
// //         }
// //       }

// //       if (oldDocSnap && oldDocSnap.exists()) {
// //         const userData = oldDocSnap.data();
// //         const legacyPinHash = userData.pin_hash || null;
// //         const migratedData = {
// //           ...userData,
// //           uid: firebaseUser.uid,
// //           id: firebaseUser.uid,
// //           pending_auth_claim: false,
// //         };
// //         // Never carry the credential onto the broadly readable parent document.
// //         delete migratedData.pin_hash;

// //         try {
// //           authLog('Migrating Firestore doc from', oldUid, '→', firebaseUser.uid);
// //           await setDoc(doc(db, 'users', firebaseUser.uid), migratedData);
// //         } catch (err) {
// //           authError('Migration setDoc failed:', err.message);
// //           return null; // Stop migration if setDoc fails
// //         }

// //         if (legacyPinHash) {
// //           try {
// //             await persistPinHash(firebaseUser.uid, legacyPinHash);
// //           } catch (err) {
// //             authError('Migration pin_hash move failed:', err.message);
// //           }
// //         }

// //         try {
// //           await deleteDoc(oldDocRef);
// //         } catch (err) {
// //           authError('Migration deleteDoc failed:', err.message);
// //         }

// //         try {
// //           // Update auth_users with new real UID
// //           await setDoc(doc(db, 'auth_users', rawPhone), { uid: firebaseUser.uid }, { merge: true });
// //         } catch (err) {
// //           authError('Migration auth_users update failed:', err.message);
// //         }

// //         return legacyPinHash ? { ...migratedData, pinHash: legacyPinHash } : migratedData;
// //       }
// //     }
// //   }

// //   authLog('No Firestore profile found for auth user:', firebaseUser.uid);
// //   return null;
// // }

// // // ── Validate login: check phone exists + status ───────────────────────────
// // /**
// //  * Pre-login check: confirms the phone exists in Firestore and account is not blocked.
// //  * Called before PIN authentication to give better error messages.
// //  *
// //  * @param {string} phone - 10-digit phone number
// //  * @returns {{ exists: boolean, status: string, userData: Object }}
// //  */
// // export async function validatePhoneExists(identifier) {
// //   let authUserDoc;
// //   let authData;

// //   if (identifier.includes('@')) {
// //     // Lookup by email
// //     const { query, collection, where, getDocs } = await import('firebase/firestore');
// //     const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
// //     const querySnapshot = await getDocs(q);

// //     if (querySnapshot.empty) {
// //       throw new Error('No account found with this email. Please sign up first.');
// //     }

// //     // Find a document that has a PIN set, otherwise just use the first one
// //     const docWithPin = querySnapshot.docs.find(d => d.data().has_pin || d.data().pin_hash);
// //     authData = docWithPin ? docWithPin.data() : querySnapshot.docs[0].data();
// //   } else {
// //     // Lookup by phone (document ID)
// //     authUserDoc = await getDoc(doc(db, 'auth_users', identifier));
// //     if (!authUserDoc.exists()) {
// //       throw new Error('No account found with this phone number. Please sign up first.');
// //     }
// //     authData = authUserDoc.data();
// //   }

// //   // Blocked accounts: prevent login
// //   if (authData.status === 'blocked') {
// //     throw new Error(
// //       'Your account has been blocked. Please contact Bharat Land Surveyors for assistance.'
// //     );
// //   }
  
// //   // Pending accounts: prevent login
// //   if (authData.status === 'pending') {
// //     throw new Error(
// //       'Your registration is pending approval. Our team will contact you. Please wait.\n\nమీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.'
// //     );
// //   }

// //   return authData;
// // }

// // // ── Update PIN hash in Firestore ────────────────────────────────────────────
// // /**
// //  * Saves the new pin_hash to the user's Firestore document.
// //  * Called after PIN creation (signup) or PIN reset (forgot PIN).
// //  *
// //  * @param {string} uid     - Firestore document ID (same as Firebase Auth UID)
// //  * @param {string} pinHash - SHA-256 hash of the new PIN
// //  */
// // export async function updatePinHashInFirestore(uid, pinHash) {
// //   const userRef = doc(db, 'users', uid);

// //   // Write the credential to the owner-only subcollection.
// //   await persistPinHash(uid, pinHash);
// //   // Remove any legacy copy from the broadly readable parent document.
// //   await updateDoc(userRef, { pin_hash: deleteField() }).catch(e => {
// //     authLog('Legacy pin_hash removal failed:', e?.code || e?.message);
// //   });

// //   // Try to find the phone number and email to update auth_users too
// //   const snap = await getDoc(userRef);
// //   if (snap.exists()) {
// //     const data = snap.data();
// //     if (data.phone) {
// //       await updateDoc(doc(db, 'auth_users', data.phone), { has_pin: true }).catch(e => console.warn('update auth_users (phone) failed', e));
// //     }
// //     if (data.email) {
// //       // For users who signed up with Google, there might be a document keyed by email
// //       await updateDoc(doc(db, 'auth_users', data.email), { has_pin: true }).catch(e => console.warn('update auth_users (email) failed', e));
// //     }
// //   }

// //   authLog('pin_hash updated in Firestore for uid:', uid);
// // }

// // export async function adminCreateClient(name, phone, email = '', appDetails = {}, referralCode = '', assignedSubadmins = []) {
// //   const cleaned = phone.replace(/\D/g, '');
// //   if (!/^[6-9]\d{9}$/.test(cleaned)) {
// //     throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
// //   }

// //   // Check for duplicate in auth_users
// //   const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
// //   if (authDoc.exists()) {
// //     throw new Error('A client with this phone number already exists.');
// //   }

// //   const tempUid = `phone_${cleaned}`;
// //   const clientId = await generateClientId();
// //   const newReferralCode = await generateUniqueReferralCode(name);
  
// //   const profileData = buildUserProfile({
// //     uid: tempUid,
// //     name,
// //     phone: cleaned,
// //     email: email.trim().toLowerCase(),
// //     clientId,
// //     overrides: {
// //       created_by: assignedSubadmins && assignedSubadmins.length > 0 ? 'subadmin' : 'admin',
// //       pending_auth_claim: true,   // Will be cleared on first login
// //       status: 'new',              // Admin created, starts as new instead of active
// //       applicationDetails: appDetails,
// //       referredBy: referralCode ? referralCode.toUpperCase() : null,
// //       referralCode: newReferralCode,
// //       hasTriggeredReferralReward: false,
// //       totalPointsBalance: 0,
// //       ...(assignedSubadmins && assignedSubadmins.length > 0 && { assigned_subadmins: assignedSubadmins }),
// //     },
// //   });

// //   // 1. Create the main profile document
// //   await setDoc(doc(db, 'users', tempUid), profileData);

// //   // 2. Create the auth lookup document
// //   await setDoc(doc(db, 'auth_users', cleaned), {
// //     phone: cleaned,
// //     email: profileData.email,
// //     uid: tempUid,
// //     has_pin: false,
// //     role: profileData.role,
// //     status: profileData.status
// //   });

// //   authLog('Admin created client profile, tempUid:', tempUid);
// //   return tempUid;
// // }

// // // ── Admin: Create Sub-Admin profile (Firestore-only) ──────────────────────
// // /**
// //  * Creates a sub-admin profile record in Firestore.
// //  * Does NOT create any Firebase Auth user — they authenticate on first login.
// //  * The sub-admin gets a temp doc ID of "phone_XXXXXXXXXX".
// //  *
// //  * @param {string} name  - Sub-Admin display name
// //  * @param {string} phone - 10-digit phone number
// //  * @returns {string} The temporary Firestore document ID
// //  */
// // export async function adminCreateSubAdmin(name, phone) {
// //   const cleaned = phone.replace(/\D/g, '');
// //   if (!/^[6-9]\d{9}$/.test(cleaned)) {
// //     throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
// //   }

// //   // Check for duplicate in auth_users
// //   const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
// //   if (authDoc.exists()) {
// //     throw new Error('A user with this phone number already exists.');
// //   }

// //   const tempUid = `phone_${cleaned}`;
// //   // Generate a distinct ID for sub-admins, or we can just use the same logic
// //   const subAdminId = await generateSubAdminId();
// //   const newReferralCode = await generateUniqueReferralCode(name);

// //   const profileData = buildUserProfile({
// //     uid: tempUid,
// //     name,
// //     phone: cleaned,
// //     clientId: subAdminId,
// //     overrides: {
// //       role: 'subadmin',
// //       status: 'active',
// //       created_by: 'admin',
// //       pending_auth_claim: true,   // Will be cleared on first login
// //       referralCode: newReferralCode,
// //     },
// //   });

// //   // 1. Create the main profile document
// //   await setDoc(doc(db, 'users', tempUid), profileData);

// //   // 2. Create the auth lookup document
// //   await setDoc(doc(db, 'auth_users', cleaned), {
// //     phone: cleaned,
// //     email: profileData.email,
// //     uid: tempUid,
// //     has_pin: false,
// //     role: profileData.role,
// //     status: profileData.status
// //   });

// //   authLog('Admin created sub-admin profile, tempUid:', tempUid);
// //   return tempUid;
// // }

// // // ── Sign Out ───────────────────────────────────────────────────────────────
// // export async function logoutUser(uid) {
// //   authLog('Logging out user');
  
// //   const targetUid = uid || auth.currentUser?.uid;
// //   // Clear FCM token from Firestore before signing out, to stop push notifications
// //   if (targetUid) {
// //     try {
// //       const PushNotificationService = (await import('../PushNotificationService')).default;
// //       await PushNotificationService.removeTokenFromFirestore(targetUid);
// //     } catch (e) {
// //       console.warn('Failed to remove FCM token on logout:', e);
// //     }
// //   }

// //   await signOut(auth);

// //   if (Capacitor.getPlatform() !== 'web') {
// //     try {
// //       const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
// //       await FirebaseAuthentication.signOut();
// //       authLog('Capacitor native FirebaseAuthentication signed out.');
// //     } catch (e) {
// //       console.warn('Failed to sign out of native Firebase auth:', e);
// //     }
// //   }

// //   sessionStorage.removeItem('sv_user');
// //   localStorage.removeItem('sv_session');
// // }

// // // ── Legacy: validateLoginCredentials (kept for backward compat) ────────────
// // /** @deprecated Use validatePhoneExists() instead */
// // export async function validateLoginCredentials(phone) {
// //   return validatePhoneExists(phone);
// // }













// /**
//  * sessionService.js
//  *
//  * Handles all Firestore user profile operations:
//  * - Create user on signup (after OTP verification)
//  * - Validate PIN login credentials
//  * - Fetch user data by UID or phone
//  * - Migrate documents from temp phone_ UIDs to real auth UIDs
//  * - Admin-created client profiles (Firestore-only, no fake email auth)
//  *
//  * PIN Security:
//  *   - pin_hash (SHA-256) is stored in the owner-only
//  *     /users/{uid}/private/credentials document — never in a broadly readable doc
//  *   - Firebase Auth email/password account is the real auth gate
//  *   - Only a boolean `has_pin` flag is kept in the public auth_users lookup table
//  */

// import {
//   doc, getDoc, setDoc, deleteDoc, updateDoc, deleteField,
//   collection, query, where, getDocs, serverTimestamp, writeBatch
// } from 'firebase/firestore';
// import { httpsCallable } from 'firebase/functions';
// import { signOut } from 'firebase/auth';
// import { auth, db, functions } from '../firebase';
// import { authLog, authError } from './authConfig';
// import { Capacitor } from '@capacitor/core';
// import { buildAllocationPayload } from '../allocationPayload';

// const ADMIN_PHONE = import.meta.env.VITE_ADMIN_PHONE || '9494466849';

// // ── ID Generators ────────────────────────────────────────────────────────────
// async function allocateSequentialId(kind, label, idempotencyKey) {
//   try {
//     const callable = httpsCallable(functions, 'allocateSequentialId');
//     const { data } = await callable(buildAllocationPayload(kind, idempotencyKey));
//     return data.id;
//   } catch (error) {
//     authError(`Failed to generate ${label}:`, error);
//     throw error;
//   }
// }

// export async function generateClientId() {
//   return allocateSequentialId('client', 'client ID');
// }

// export async function generateAdminId() {
//   return allocateSequentialId('admin', 'admin ID');
// }

// export async function generateSubAdminId() {
//   return allocateSequentialId('subadmin', 'sub-admin ID');
// }

// // ── User profile schema factory ────────────────────────────────────────────
// function buildUserProfile({ uid, name, phone, email, clientId, overrides = {} }) {
//   const isAdmin = phone === ADMIN_PHONE;
//   return {
//     uid,
//     client_id: clientId || '', // e.g. BLS-1001
//     name: name.trim(),
//     name_telugu: '',
//     phone,
//     email: email ? email.toLowerCase().trim() : '',
//     role: isAdmin ? 'admin' : 'client',
//     status: isAdmin ? 'active' : 'pending',
//     vault_balance: 0,
//     land_details: {},
//     profile_completed: isAdmin,
//     blocked_at: null,
//     created_at: serverTimestamp(),
//     ...overrides,
//   };
// }

// // ── PIN credential storage (owner-only subcollection) ──────────────────────
// // The legacy pin_hash previously lived on the /users document, which was
// // readable by admins, subadmins and (for admin accounts) any authenticated
// // user — enough to brute-force a 4-digit PIN offline. Credentials now live in
// // /users/{uid}/private/credentials, readable only by the owner (trusted Cloud
// // Functions use the Admin SDK and bypass rules).
// function credentialsRef(uid) {
//   return doc(db, 'users', uid, 'private', 'credentials');
// }

// export async function getPinHash(uid) {
//   if (!uid) return null;
//   try {
//     const snap = await getDoc(credentialsRef(uid));
//     if (snap.exists() && snap.data().pin_hash) return snap.data().pin_hash;
//   } catch (err) {
//     authLog('getPinHash subcollection read failed:', err?.code || err?.message);
//   }
//   // Fallback to the legacy location for accounts that predate the migration.
//   try {
//     const snap = await getDoc(doc(db, 'users', uid));
//     return snap.exists() ? (snap.data().pin_hash || null) : null;
//   } catch (err) {
//     return null;
//   }
// }

// async function persistPinHash(uid, pinHash) {
//   await setDoc(credentialsRef(uid), {
//     pin_hash: pinHash,
//     updated_at: serverTimestamp(),
//   }, { merge: true });
// }

// /**
//  * Moves a legacy pin_hash from the broadly readable /users document into the
//  * owner-only subcollection and removes it from the parent document. Best-effort:
//  * if the cleanup write fails the PIN still works via the fallback read.
//  */
// export async function migrateLegacyPinHash(uid, legacyHash) {
//   if (!uid || !legacyHash) return;
//   await persistPinHash(uid, legacyHash);
//   try {
//     await updateDoc(doc(db, 'users', uid), { pin_hash: deleteField() });
//   } catch (err) {
//     authLog('Legacy pin_hash cleanup failed (will retry on next login):', err?.code || err?.message);
//   }
// }

// // ── Referral Code Generator ────────────────────────────────────────────────
// export async function generateUniqueReferralCode(name) {
//   const base = name ? name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, '') : 'USR';
//   const prefix = base.padEnd(3, 'S');
  
//   const { query, collection, where, getDocs } = await import('firebase/firestore');
//   const usersRef = collection(db, 'users');
  
//   let isUnique = false;
//   let code = '';
  
//   while (!isUnique) {
//     const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
//     code = `${prefix}${randomSuffix}`;
//     try {
//       const q = query(usersRef, where('referralCode', '==', code));
//       const snapshot = await getDocs(q);
//       if (snapshot.empty) {
//         isUnique = true;
//       }
//     } catch (error) {
//       // Fallback: If client doesn't have permission to query 'users' collection (e.g. during signup),
//       // we assume the code is unique to prevent blocking the signup flow.
//       // Collision probability is ~1 in 1.6M per prefix.
//       console.warn("[Auth] Could not verify referral code uniqueness, assuming unique.", error.code);
//       isUnique = true;
//     }
//   }
//   return code;
// }

// // ── Create user on Signup ──────────────────────────────────────────────────
// /**
//  * Creates a Firestore user document after OTP verification + PIN setup.
//  * Safe to call multiple times — idempotent.
//  *
//  * @param {string} uid     - Firebase Auth UID (from PIN account creation)
//  * @param {string} name    - User's full name
//  * @param {string} phone   - 10-digit phone number
//  * @param {string} pinHash - SHA-256 hash of the PIN
//  * @returns {Object} Firestore user data
//  */
// export async function createUserInFirestore(uid, { 
//   name, 
//   phone, 
//   email, 
//   pinHash = null, 
//   applicationDetails = {},
//   referredBy = null,
//   referralCode = null,
//   hasTriggeredReferralReward = false,
//   totalPointsBalance = 0
// }) {
//   const userRef = doc(db, 'users', uid);
//   const existing = await getDoc(userRef);

//   let profileData;

//   if (!existing.exists()) {
//     authLog('Creating new Firestore user profile, uid:', uid);
//     const clientId = await generateClientId();
    
//     // Ignore any passed-in referralCode (which might be the phone number) and generate a new unique one
//     const newReferralCode = await generateUniqueReferralCode(name);
    
//     profileData = buildUserProfile({ 
//       uid, 
//       name, 
//       phone, 
//       email, 
//       clientId, 
//       overrides: { 
//         applicationDetails,
//         referredBy,
//         referralCode: newReferralCode,
//         hasTriggeredReferralReward,
//         totalPointsBalance
//       } 
//     });
//     await setDoc(userRef, profileData);
//   } else {
//     authLog('User already exists in Firestore, skipping create');
//     profileData = existing.data();
//     // Generate clientId if missing for existing users
//     if (!profileData.client_id) {
//       const clientId = await generateClientId();
//       await updateDoc(userRef, { client_id: clientId });
//       profileData.client_id = clientId;
//     }
//     // Update referredBy if user claimed an admin-created account using a referral link
//     if (referredBy && !profileData.referredBy) {
//       await updateDoc(userRef, { 
//         referredBy,
//         hasTriggeredReferralReward: false
//       });
//       profileData.referredBy = referredBy;
//     }
//   }

//   // Store the PIN hash in the owner-only credentials document.
//   if (pinHash) {
//     await persistPinHash(uid, pinHash);
//   }

//   // Always upsert auth_users for consistency.
//   // NOTE: auth_users is publicly readable (pre-login lookup), so it must never
//   // contain credential material. We store only a boolean `has_pin` flag; the
//   // actual pin_hash lives in the owner-only /users/{uid}/private subcollection.
//   // role/status are written only on first create and must match the authoritative
//   // /users profile (clients may never change authorization fields afterwards).
//   const authRef = doc(db, 'auth_users', phone);
//   const authSnap = await getDoc(authRef);
//   const hasPin = !!(pinHash || profileData.pin_hash || (await getPinHash(uid)));
//   if (!authSnap.exists()) {
//     await setDoc(authRef, {
//       phone,
//       email: profileData.email,
//       uid,
//       has_pin: hasPin,
//       role: profileData.role,
//       status: profileData.status,
//     });
//   } else {
//     await updateDoc(authRef, { has_pin: hasPin });
//   }

//   return profileData;
// }

// // ── Fetch user by UID ──────────────────────────────────────────────────────
// export async function getUserData(uid) {
//   const snap = await getDoc(doc(db, 'users', uid));
//   return snap.exists() ? snap.data() : null;
// }

// // ── Fetch user after Firebase Auth sign-in ─────────────────────────────────
// export async function getUserDataByAuthUser(firebaseUser) {
//   console.log(`[TRACE] getUserDataByAuthUser: uid=${firebaseUser?.uid || 'null'}`);
//   if (!firebaseUser) return null;

//   const docRef = doc(db, 'users', firebaseUser.uid);
//   let docSnap = null;
//   try {
//     docSnap = await getDoc(docRef);
//   } catch (err) {
//     if (err.code !== 'permission-denied') throw err;
//     authLog('Primary lookup threw permission-denied.', err.message);
//   }

//   if (docSnap && docSnap.exists()) {
//     const data = docSnap.data();
//     const pinHash = await getPinHash(firebaseUser.uid);
//     if (data.pin_hash) {
//       delete data.pin_hash;
//       migrateLegacyPinHash(firebaseUser.uid, pinHash).catch(() => {});
//     }
//     return {
//       ...data,
//       ...(pinHash ? { pinHash } : {}),
//       role: data.role || 'client',
//       uid: firebaseUser.uid,
//       id: firebaseUser.uid,
//     };
//   }

//   const emailPhone = firebaseUser.email
//     ? firebaseUser.email.split('@')[0].replace(/^91/, '')
//     : null;
//   const rawPhone = firebaseUser.phoneNumber
//     ? firebaseUser.phoneNumber.replace('+91', '')
//     : emailPhone;

//   if (rawPhone) {
//     try {
//       const authDoc = await getDoc(doc(db, 'auth_users', rawPhone));
//       const listedUid = authDoc.exists() ? authDoc.data().uid : '';
//       if (listedUid && listedUid !== firebaseUser.uid) {
//         authLog('auth_users points at a different id:', listedUid);
//       }
//     } catch (err) {
//       authLog('auth_users lookup failed:', err?.code || err?.message);
//     }
//   }

//   authLog('No Firestore profile found for auth user:', firebaseUser.uid);
//   try {
//     await signOut(auth);
//   } catch (err) {
//     authLog('Sign out after missing profile failed:', err?.message);
//   }
//   throw new Error('No account found. Please create an account.');
// }

// // ── Validate login: check phone exists + status ───────────────────────────
// /**
//  * Pre-login check: confirms the phone exists in Firestore and account is not blocked.
//  * Called before PIN authentication to give better error messages.
//  *
//  * @param {string} phone - 10-digit phone number
//  * @returns {{ exists: boolean, status: string, userData: Object }}
//  */
// export async function validatePhoneExists(identifier) {
//   let authUserDoc;
//   let authData;

//   if (identifier.includes('@')) {
//     // Lookup by email
//     const { query, collection, where, getDocs } = await import('firebase/firestore');
//     const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
//     const querySnapshot = await getDocs(q);

//     if (querySnapshot.empty) {
//       throw new Error('No account found with this email. Please sign up first.');
//     }

//     // Find a document that has a PIN set, otherwise just use the first one
//     const docWithPin = querySnapshot.docs.find(d => d.data().has_pin || d.data().pin_hash);
//     authData = docWithPin ? docWithPin.data() : querySnapshot.docs[0].data();
//   } else {
//     // Lookup by phone (document ID)
//     authUserDoc = await getDoc(doc(db, 'auth_users', identifier));
//     if (!authUserDoc.exists()) {
//       throw new Error('No account found with this phone number. Please sign up first.');
//     }
//     authData = authUserDoc.data();
//   }

//   // Blocked accounts: prevent login
//   if (authData.status === 'blocked') {
//     throw new Error(
//       'Your account has been blocked. Please contact Bharat Land Surveyors for assistance.'
//     );
//   }
  
//   // Pending accounts: prevent login
//   if (authData.status === 'pending') {
//     throw new Error(
//       'Your registration is pending approval. Our team will contact you. Please wait.\n\nమీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.'
//     );
//   }

//   return authData;
// }

// // ── Update PIN hash in Firestore ────────────────────────────────────────────
// /**
//  * Saves the new pin_hash to the user's Firestore document.
//  * Called after PIN creation (signup) or PIN reset (forgot PIN).
//  *
//  * @param {string} uid     - Firestore document ID (same as Firebase Auth UID)
//  * @param {string} pinHash - SHA-256 hash of the new PIN
//  */
// export async function updatePinHashInFirestore(uid, pinHash) {
//   const userRef = doc(db, 'users', uid);

//   // Write the credential to the owner-only subcollection.
//   await persistPinHash(uid, pinHash);
//   // Remove any legacy copy from the broadly readable parent document.
//   await updateDoc(userRef, { pin_hash: deleteField() }).catch(e => {
//     authLog('Legacy pin_hash removal failed:', e?.code || e?.message);
//   });

//   // Try to find the phone number and email to update auth_users too
//   const snap = await getDoc(userRef);
//   if (snap.exists()) {
//     const data = snap.data();
//     if (data.phone) {
//       await updateDoc(doc(db, 'auth_users', data.phone), { has_pin: true }).catch(e => console.warn('update auth_users (phone) failed', e));
//     }
//     if (data.email) {
//       // For users who signed up with Google, there might be a document keyed by email
//       await updateDoc(doc(db, 'auth_users', data.email), { has_pin: true }).catch(e => console.warn('update auth_users (email) failed', e));
//     }
//   }

//   authLog('pin_hash updated in Firestore for uid:', uid);
// }

// export async function adminCreateClient(name, phone, email = '', appDetails = {}, referralCode = '', assignedSubadmins = []) {
//   const cleaned = phone.replace(/\D/g, '');
//   if (!/^[6-9]\d{9}$/.test(cleaned)) {
//     throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
//   }

//   // Check for duplicate in auth_users
//   const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
//   if (authDoc.exists()) {
//     throw new Error('A client with this phone number already exists.');
//   }

//   const tempUid = `phone_${cleaned}`;
//   const clientId = await generateClientId();
//   const newReferralCode = await generateUniqueReferralCode(name);
  
//   const profileData = buildUserProfile({
//     uid: tempUid,
//     name,
//     phone: cleaned,
//     email: email.trim().toLowerCase(),
//     clientId,
//     overrides: {
//       created_by: assignedSubadmins && assignedSubadmins.length > 0 ? 'subadmin' : 'admin',
//       pending_auth_claim: true,   // Will be cleared on first login
//       status: 'new',              // Admin created, starts as new instead of active
//       applicationDetails: appDetails,
//       referredBy: referralCode ? referralCode.toUpperCase() : null,
//       referralCode: newReferralCode,
//       hasTriggeredReferralReward: false,
//       totalPointsBalance: 0,
//       ...(assignedSubadmins && assignedSubadmins.length > 0 && { assigned_subadmins: assignedSubadmins }),
//     },
//   });

//   // 1. Create the main profile document
//   await setDoc(doc(db, 'users', tempUid), profileData);

//   // 2. Create the auth lookup document
//   await setDoc(doc(db, 'auth_users', cleaned), {
//     phone: cleaned,
//     email: profileData.email,
//     uid: tempUid,
//     has_pin: false,
//     role: profileData.role,
//     status: profileData.status
//   });

//   authLog('Admin created client profile, tempUid:', tempUid);
//   return tempUid;
// }

// // ── Admin: Create Sub-Admin profile (Firestore-only) ──────────────────────
// /**
//  * Creates a sub-admin profile record in Firestore.
//  * Does NOT create any Firebase Auth user — they authenticate on first login.
//  * The sub-admin gets a temp doc ID of "phone_XXXXXXXXXX".
//  *
//  * @param {string} name  - Sub-Admin display name
//  * @param {string} phone - 10-digit phone number
//  * @returns {string} The temporary Firestore document ID
//  */
// export async function adminCreateSubAdmin(name, phone) {
//   const cleaned = phone.replace(/\D/g, '');
//   if (!/^[6-9]\d{9}$/.test(cleaned)) {
//     throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
//   }

//   // Check for duplicate in auth_users
//   const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
//   if (authDoc.exists()) {
//     throw new Error('A user with this phone number already exists.');
//   }

//   const tempUid = `phone_${cleaned}`;
//   // Generate a distinct ID for sub-admins, or we can just use the same logic
//   const subAdminId = await generateSubAdminId();
//   const newReferralCode = await generateUniqueReferralCode(name);

//   const profileData = buildUserProfile({
//     uid: tempUid,
//     name,
//     phone: cleaned,
//     clientId: subAdminId,
//     overrides: {
//       role: 'subadmin',
//       status: 'active',
//       created_by: 'admin',
//       pending_auth_claim: true,   // Will be cleared on first login
//       referralCode: newReferralCode,
//     },
//   });

//   // 1. Create the main profile document
//   await setDoc(doc(db, 'users', tempUid), profileData);

//   // 2. Create the auth lookup document
//   await setDoc(doc(db, 'auth_users', cleaned), {
//     phone: cleaned,
//     email: profileData.email,
//     uid: tempUid,
//     has_pin: false,
//     role: profileData.role,
//     status: profileData.status
//   });

//   authLog('Admin created sub-admin profile, tempUid:', tempUid);
//   return tempUid;
// }

// // ── Sign Out ───────────────────────────────────────────────────────────────
// export async function logoutUser(uid) {
//   authLog('Logging out user');
  
//   const targetUid = uid || auth.currentUser?.uid;
//   // Clear FCM token from Firestore before signing out, to stop push notifications
//   if (targetUid) {
//     try {
//       const PushNotificationService = (await import('../PushNotificationService')).default;
//       await PushNotificationService.removeTokenFromFirestore(targetUid);
//     } catch (e) {
//       console.warn('Failed to remove FCM token on logout:', e);
//     }
//   }

//   await signOut(auth);

//   if (Capacitor.getPlatform() !== 'web') {
//     try {
//       const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
//       await FirebaseAuthentication.signOut();
//       authLog('Capacitor native FirebaseAuthentication signed out.');
//     } catch (e) {
//       console.warn('Failed to sign out of native Firebase auth:', e);
//     }
//   }

//   sessionStorage.removeItem('sv_user');
//   localStorage.removeItem('sv_session');
// }

// // ── Legacy: validateLoginCredentials (kept for backward compat) ────────────
// /** @deprecated Use validatePhoneExists() instead */
// export async function validateLoginCredentials(phone) {
//   return validatePhoneExists(phone);
// }















// /**
//  * sessionService.js
//  *
//  * Handles all Firestore user profile operations:
//  * - Create user on signup (after OTP verification)
//  * - Validate PIN login credentials
//  * - Fetch user data by UID or phone
//  * - Admin-created client profiles (Firestore-only, no fake email auth)
//  *
//  * PIN Security:
//  *   - pin_hash (SHA-256) is stored in the owner-only
//  *     /users/{uid}/private/credentials document — never in a broadly readable doc
//  *   - Firebase Auth email/password account is the real auth gate
//  *   - Only a boolean `has_pin` flag is kept in the public auth_users lookup table
//  */

// import {
//   doc, getDoc, setDoc, deleteDoc, updateDoc, deleteField,
//   collection, query, where, getDocs, serverTimestamp, writeBatch
// } from 'firebase/firestore';
// import { httpsCallable } from 'firebase/functions';
// import { signOut } from 'firebase/auth';
// import { auth, db, functions } from '../firebase';
// import { authLog, authError } from './authConfig';
// import { Capacitor } from '@capacitor/core';
// import { buildAllocationPayload } from '../allocationPayload';

// const ADMIN_PHONE = import.meta.env.VITE_ADMIN_PHONE || '9494466849';

// async function allocateSequentialId(kind, label, idempotencyKey) {
//   try {
//     const callable = httpsCallable(functions, 'allocateSequentialId');
//     const { data } = await callable(buildAllocationPayload(kind, idempotencyKey));
//     if (data && data.id) return data.id;
//   } catch (error) {
//     authError('Failed to generate ' + label + ':', error);
//   }
//   if (kind === 'client') {
//     return 'BLS-' + Date.now().toString().slice(-8);
//   }
//   throw new Error('Could not generate ' + label + '. Please try again.');
// }

// export async function generateClientId() {
//   return allocateSequentialId('client', 'client ID');
// }

// export async function generateAdminId() {
//   return allocateSequentialId('admin', 'admin ID');
// }

// export async function generateSubAdminId() {
//   return allocateSequentialId('subadmin', 'sub-admin ID');
// }

// function buildUserProfile({ uid, name, phone, email, clientId, overrides = {} }) {
//   const isAdmin = phone === ADMIN_PHONE;
//   return {
//     uid,
//     client_id: clientId || '',
//     name: name.trim(),
//     name_telugu: '',
//     phone,
//     email: email ? email.toLowerCase().trim() : '',
//     role: isAdmin ? 'admin' : 'client',
//     status: isAdmin ? 'active' : 'pending',
//     vault_balance: 0,
//     land_details: {},
//     profile_completed: isAdmin,
//     blocked_at: null,
//     created_at: serverTimestamp(),
//     ...overrides,
//   };
// }

// function credentialsRef(uid) {
//   return doc(db, 'users', uid, 'private', 'credentials');
// }

// export async function getPinHash(uid) {
//   if (!uid) return null;
//   try {
//     const snap = await getDoc(credentialsRef(uid));
//     if (snap.exists() && snap.data().pin_hash) return snap.data().pin_hash;
//   } catch (err) {
//     authLog('getPinHash subcollection read failed:', err?.code || err?.message);
//   }
//   try {
//     const snap = await getDoc(doc(db, 'users', uid));
//     return snap.exists() ? (snap.data().pin_hash || null) : null;
//   } catch (err) {
//     return null;
//   }
// }

// async function persistPinHash(uid, pinHash) {
//   await setDoc(credentialsRef(uid), {
//     pin_hash: pinHash,
//     updated_at: serverTimestamp(),
//   }, { merge: true });
// }

// export async function migrateLegacyPinHash(uid, legacyHash) {
//   if (!uid || !legacyHash) return;
//   await persistPinHash(uid, legacyHash);
//   try {
//     await updateDoc(doc(db, 'users', uid), { pin_hash: deleteField() });
//   } catch (err) {
//     authLog('Legacy pin_hash cleanup failed (will retry on next login):', err?.code || err?.message);
//   }
// }

// export async function generateUniqueReferralCode(name) {
//   const base = name ? name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, '') : 'USR';
//   const prefix = base.padEnd(3, 'S');
//   const usersRef = collection(db, 'users');

//   let isUnique = false;
//   let code = '';

//   while (!isUnique) {
//     const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
//     code = `${prefix}${randomSuffix}`;
//     try {
//       const q = query(usersRef, where('referralCode', '==', code));
//       const snapshot = await getDocs(q);
//       if (snapshot.empty) {
//         isUnique = true;
//       }
//     } catch (error) {
//       console.warn('[Auth] Could not verify referral code uniqueness, assuming unique.', error.code);
//       isUnique = true;
//     }
//   }
//   return code;
// }

// export async function createUserInFirestore(uid, {
//   name,
//   phone,
//   email,
//   pinHash = null,
//   applicationDetails = {},
//   referredBy = null,
//   referralCode = null,
//   hasTriggeredReferralReward = false,
//   totalPointsBalance = 0
// }) {
//   const userRef = doc(db, 'users', uid);
//   const existing = await getDoc(userRef);

//   let profileData;

//   if (!existing.exists()) {
//     authLog('Creating new Firestore user profile, uid:', uid);
//     const clientId = await generateClientId();
//     const newReferralCode = await generateUniqueReferralCode(name);

//     profileData = buildUserProfile({
//       uid,
//       name,
//       phone,
//       email,
//       clientId,
//       overrides: {
//         applicationDetails,
//         referredBy,
//         referralCode: newReferralCode,
//         hasTriggeredReferralReward,
//         totalPointsBalance
//       }
//     });
//     await setDoc(userRef, profileData);
//   } else {
//     authLog('User already exists in Firestore, skipping create');
//     profileData = existing.data();
//     if (!profileData.client_id) {
//       const clientId = await generateClientId();
//       await updateDoc(userRef, { client_id: clientId });
//       profileData.client_id = clientId;
//     }
//     if (referredBy && !profileData.referredBy) {
//       await updateDoc(userRef, {
//         referredBy,
//         hasTriggeredReferralReward: false
//       });
//       profileData.referredBy = referredBy;
//     }
//   }

//   if (pinHash) {
//     await persistPinHash(uid, pinHash);
//   }

//   const authRef = doc(db, 'auth_users', phone);
//   const authSnap = await getDoc(authRef);
//   const hasPin = !!(pinHash || profileData.pin_hash || (await getPinHash(uid)));
//   if (!authSnap.exists()) {
//     await setDoc(authRef, {
//       phone,
//       email: profileData.email,
//       uid,
//       has_pin: hasPin,
//       role: profileData.role,
//       status: profileData.status,
//     });
//   } else {
//     await updateDoc(authRef, { has_pin: hasPin });
//   }

//   return profileData;
// }

// export async function getUserData(uid) {
//   const snap = await getDoc(doc(db, 'users', uid));
//   return snap.exists() ? snap.data() : null;
// }

// export async function getUserDataByAuthUser(firebaseUser) {
//   console.log(`[TRACE] getUserDataByAuthUser: uid=${firebaseUser?.uid || 'null'}`);
//   if (!firebaseUser) return null;

//   const docRef = doc(db, 'users', firebaseUser.uid);
//   let docSnap = null;
//   try {
//     docSnap = await getDoc(docRef);
//   } catch (err) {
//     if (err.code !== 'permission-denied') throw err;
//     authLog('Primary lookup threw permission-denied.', err.message);
//   }

//   if (docSnap && docSnap.exists()) {
//     const data = docSnap.data();
//     const pinHash = await getPinHash(firebaseUser.uid);
//     if (data.pin_hash) {
//       delete data.pin_hash;
//       migrateLegacyPinHash(firebaseUser.uid, pinHash).catch(() => {});
//     }
//     return {
//       ...data,
//       ...(pinHash ? { pinHash } : {}),
//       role: data.role || 'client',
//       uid: firebaseUser.uid,
//       id: firebaseUser.uid,
//     };
//   }

//   const emailPhone = firebaseUser.email
//     ? firebaseUser.email.split('@')[0].replace(/^91/, '')
//     : null;
//   const rawPhone = firebaseUser.phoneNumber
//     ? firebaseUser.phoneNumber.replace('+91', '')
//     : emailPhone;

//   if (rawPhone) {
//     try {
//       const authDoc = await getDoc(doc(db, 'auth_users', rawPhone));
//       const listedUid = authDoc.exists() ? authDoc.data().uid : '';
//       if (listedUid && listedUid !== firebaseUser.uid) {
//         authLog('auth_users points at a different id:', listedUid);
//       }
//     } catch (err) {
//       authLog('auth_users lookup failed:', err?.code || err?.message);
//     }
//   }

//   authLog('No Firestore profile found for auth user:', firebaseUser.uid);
//   return null;
// }

// export async function validatePhoneExists(identifier) {
//   let authUserDoc;
//   let authData;

//   if (identifier.includes('@')) {
//     const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
//     const querySnapshot = await getDocs(q);

//     if (querySnapshot.empty) {
//       throw new Error('No account found with this email. Please sign up first.');
//     }

//     const docWithPin = querySnapshot.docs.find(d => d.data().has_pin || d.data().pin_hash);
//     authData = docWithPin ? docWithPin.data() : querySnapshot.docs[0].data();
//   } else {
//     authUserDoc = await getDoc(doc(db, 'auth_users', identifier));
//     if (!authUserDoc.exists()) {
//       throw new Error('No account found with this phone number. Please sign up first.');
//     }
//     authData = authUserDoc.data();
//   }

//   if (authData.status === 'blocked') {
//     throw new Error(
//       'Your account has been blocked. Please contact Bharat Land Surveyors for assistance.'
//     );
//   }

//   if (authData.status === 'pending') {
//     throw new Error(
//       'Your registration is pending approval. Our team will contact you. Please wait.\n\nమీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.'
//     );
//   }

//   return authData;
// }

// export async function updatePinHashInFirestore(uid, pinHash) {
//   const userRef = doc(db, 'users', uid);

//   await persistPinHash(uid, pinHash);
//   await updateDoc(userRef, { pin_hash: deleteField() }).catch(e => {
//     authLog('Legacy pin_hash removal failed:', e?.code || e?.message);
//   });

//   const snap = await getDoc(userRef);
//   if (snap.exists()) {
//     const data = snap.data();
//     if (data.phone) {
//       await updateDoc(doc(db, 'auth_users', data.phone), { has_pin: true }).catch(e => console.warn('update auth_users (phone) failed', e));
//     }
//     if (data.email) {
//       await updateDoc(doc(db, 'auth_users', data.email), { has_pin: true }).catch(e => console.warn('update auth_users (email) failed', e));
//     }
//   }

//   authLog('pin_hash updated in Firestore for uid:', uid);
// }

// export async function adminCreateClient(name, phone, email = '', appDetails = {}, referralCode = '', assignedSubadmins = []) {
//   const cleaned = phone.replace(/\D/g, '');
//   if (!/^[6-9]\d{9}$/.test(cleaned)) {
//     throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
//   }

//   const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
//   if (authDoc.exists()) {
//     throw new Error('A client with this phone number already exists.');
//   }

//   const tempUid = `phone_${cleaned}`;
//   const clientId = await generateClientId();
//   const newReferralCode = await generateUniqueReferralCode(name);

//   const profileData = buildUserProfile({
//     uid: tempUid,
//     name,
//     phone: cleaned,
//     email: email.trim().toLowerCase(),
//     clientId,
//     overrides: {
//       created_by: assignedSubadmins && assignedSubadmins.length > 0 ? 'subadmin' : 'admin',
//       pending_auth_claim: true,
//       status: 'new',
//       applicationDetails: appDetails,
//       referredBy: referralCode ? referralCode.toUpperCase() : null,
//       referralCode: newReferralCode,
//       hasTriggeredReferralReward: false,
//       totalPointsBalance: 0,
//       ...(assignedSubadmins && assignedSubadmins.length > 0 && { assigned_subadmins: assignedSubadmins }),
//     },
//   });

//   await setDoc(doc(db, 'users', tempUid), profileData);

//   await setDoc(doc(db, 'auth_users', cleaned), {
//     phone: cleaned,
//     email: profileData.email,
//     uid: tempUid,
//     has_pin: false,
//     role: profileData.role,
//     status: profileData.status
//   });

//   authLog('Admin created client profile, tempUid:', tempUid);
//   return tempUid;
// }

// export async function adminCreateSubAdmin(name, phone) {
//   const cleaned = phone.replace(/\D/g, '');
//   if (!/^[6-9]\d{9}$/.test(cleaned)) {
//     throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
//   }

//   const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
//   if (authDoc.exists()) {
//     throw new Error('A user with this phone number already exists.');
//   }

//   const tempUid = `phone_${cleaned}`;
//   const subAdminId = await generateSubAdminId();
//   const newReferralCode = await generateUniqueReferralCode(name);

//   const profileData = buildUserProfile({
//     uid: tempUid,
//     name,
//     phone: cleaned,
//     clientId: subAdminId,
//     overrides: {
//       role: 'subadmin',
//       status: 'active',
//       created_by: 'admin',
//       pending_auth_claim: true,
//       referralCode: newReferralCode,
//     },
//   });

//   await setDoc(doc(db, 'users', tempUid), profileData);

//   await setDoc(doc(db, 'auth_users', cleaned), {
//     phone: cleaned,
//     email: profileData.email,
//     uid: tempUid,
//     has_pin: false,
//     role: profileData.role,
//     status: profileData.status
//   });

//   authLog('Admin created sub-admin profile, tempUid:', tempUid);
//   return tempUid;
// }

// export async function logoutUser(uid) {
//   authLog('Logging out user');

//   const targetUid = uid || auth.currentUser?.uid;
//   if (targetUid) {
//     try {
//       const PushNotificationService = (await import('../PushNotificationService')).default;
//       await PushNotificationService.removeTokenFromFirestore(targetUid);
//     } catch (e) {
//       console.warn('Failed to remove FCM token on logout:', e);
//     }
//   }

//   await signOut(auth);

//   if (Capacitor.getPlatform() !== 'web') {
//     try {
//       const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
//       await FirebaseAuthentication.signOut();
//       authLog('Capacitor native FirebaseAuthentication signed out.');
//     } catch (e) {
//       console.warn('Failed to sign out of native Firebase auth:', e);
//     }
//   }

//   sessionStorage.removeItem('sv_user');
//   localStorage.removeItem('sv_session');
// }

// export async function validateLoginCredentials(phone) {
//   return validatePhoneExists(phone);
// }



















import {
  doc, getDoc, setDoc, deleteDoc, updateDoc, deleteField,
  collection, query, where, getDocs, serverTimestamp, writeBatch
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { signOut } from 'firebase/auth';
import { auth, db, functions } from '../firebase';
import { authLog, authError } from './authConfig';
import { Capacitor } from '@capacitor/core';
import { buildAllocationPayload } from '../allocationPayload';

const ADMIN_PHONE = import.meta.env.VITE_ADMIN_PHONE || '9494466849';

async function allocateSequentialId(kind, label, idempotencyKey) {
  try {
    const callable = httpsCallable(functions, 'allocateSequentialId');
    const { data } = await callable(buildAllocationPayload(kind, idempotencyKey));
    if (data && data.id) return data.id;
  } catch (error) {
    authError('Failed to generate ' + label + ':', error);
  }
  if (kind === 'client') {
    return 'BLS-' + Date.now().toString().slice(-6);
  }
  throw new Error('Could not generate ' + label + '. Please try again.');
}

export async function generateClientId() {
  return allocateSequentialId('client', 'client ID');
}

export async function generateAdminId() {
  return allocateSequentialId('admin', 'admin ID');
}

export async function generateSubAdminId() {
  return allocateSequentialId('subadmin', 'sub-admin ID');
}

function buildUserProfile({ uid, name, phone, email, clientId, overrides = {} }) {
  const isAdmin = phone === ADMIN_PHONE;
  return {
    uid,
    client_id: clientId || '',
    name: name.trim(),
    name_telugu: '',
    phone,
    email: email ? email.toLowerCase().trim() : '',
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

function credentialsRef(uid) {
  return doc(db, 'users', uid, 'private', 'credentials');
}

export async function getPinHash(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(credentialsRef(uid));
    if (snap.exists() && snap.data().pin_hash) return snap.data().pin_hash;
  } catch (err) {
    authLog('getPinHash subcollection read failed:', err?.code || err?.message);
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data().pin_hash || null) : null;
  } catch (err) {
    return null;
  }
}

async function persistPinHash(uid, pinHash) {
  await setDoc(credentialsRef(uid), {
    pin_hash: pinHash,
    updated_at: serverTimestamp(),
  }, { merge: true });
}

export async function migrateLegacyPinHash(uid, legacyHash) {
  if (!uid || !legacyHash) return;
  await persistPinHash(uid, legacyHash);
  try {
    await updateDoc(doc(db, 'users', uid), { pin_hash: deleteField() });
  } catch (err) {
    authLog('Legacy pin_hash cleanup failed (will retry on next login):', err?.code || err?.message);
  }
}

export async function generateUniqueReferralCode(name) {
  const base = name ? name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, '') : 'USR';
  const prefix = base.padEnd(3, 'S');
  const usersRef = collection(db, 'users');
  let isUnique = false;
  let code = '';
  while (!isUnique) {
    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    code = prefix + randomSuffix;
    try {
      const q = query(usersRef, where('referralCode', '==', code));
      const snapshot = await getDocs(q);
      if (snapshot.empty) isUnique = true;
    } catch (error) {
      console.warn('[Auth] Could not verify referral code uniqueness, assuming unique.', error.code);
      isUnique = true;
    }
  }
  return code;
}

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
    const newReferralCode = await generateUniqueReferralCode(name);
    profileData = buildUserProfile({
      uid,
      name,
      phone,
      email,
      clientId,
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
    if (!profileData.client_id) {
      const clientId = await generateClientId();
      await updateDoc(userRef, { client_id: clientId });
      profileData.client_id = clientId;
    }
    if (referredBy && !profileData.referredBy) {
      await updateDoc(userRef, {
        referredBy,
        hasTriggeredReferralReward: false
      });
      profileData.referredBy = referredBy;
    }
  }

  if (pinHash) {
    await persistPinHash(uid, pinHash);
  }

  const authRef = doc(db, 'auth_users', phone);
  const authSnap = await getDoc(authRef);
  const hasPin = !!(pinHash || profileData.pin_hash || (await getPinHash(uid)));
  if (!authSnap.exists()) {
    await setDoc(authRef, {
      phone,
      email: profileData.email,
      uid,
      has_pin: hasPin,
      role: profileData.role,
      status: profileData.status,
    });
  } else {
    await updateDoc(authRef, { has_pin: hasPin });
  }

  return profileData;
}

export async function getUserData(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

export async function getUserDataByAuthUser(firebaseUser) {
  if (!firebaseUser?.uid) return null;
  const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    ...data,
    role: data.role || 'client',
    uid: firebaseUser.uid,
    id: firebaseUser.uid,
  };
}

export async function validatePhoneExists(identifier) {
  let authUserDoc;
  let authData;

  if (identifier.includes('@')) {
    const q = query(collection(db, 'auth_users'), where('email', '==', identifier));
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
      throw new Error('No account found with this email. Please sign up first.');
    }
    const docWithPin = querySnapshot.docs.find(d => d.data().has_pin || d.data().pin_hash);
    authData = docWithPin ? docWithPin.data() : querySnapshot.docs[0].data();
  } else {
    authUserDoc = await getDoc(doc(db, 'auth_users', identifier));
    if (!authUserDoc.exists()) {
      throw new Error('No account found with this phone number. Please sign up first.');
    }
    authData = authUserDoc.data();
  }

  if (authData.status === 'blocked') {
    throw new Error('Your account has been blocked. Please contact Bharat Land Surveyors for assistance.');
  }
  if (authData.status === 'pending') {
    throw new Error('Your registration is pending approval. Our team will contact you. Please wait.\n\nమీ రిజిస్ట్రేషన్ ఆమోదం కోసం వేచి ఉంది. మా బృందం మిమ్మల్ని సంప్రదిస్తుంది. దయచేసి వేచి ఉండండి.');
  }
  return authData;
}

export async function updatePinHashInFirestore(uid, pinHash) {
  const userRef = doc(db, 'users', uid);
  await persistPinHash(uid, pinHash);
  await updateDoc(userRef, { pin_hash: deleteField() }).catch(e => {
    authLog('Legacy pin_hash removal failed:', e?.code || e?.message);
  });
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    const data = snap.data();
    if (data.phone) {
      await updateDoc(doc(db, 'auth_users', data.phone), { has_pin: true }).catch(e => console.warn('update auth_users (phone) failed', e));
    }
    if (data.email) {
      await updateDoc(doc(db, 'auth_users', data.email), { has_pin: true }).catch(e => console.warn('update auth_users (email) failed', e));
    }
  }
  authLog('pin_hash updated in Firestore for uid:', uid);
}

export async function adminCreateClient(name, phone, email = '', appDetails = {}, referralCode = '', assignedSubadmins = []) {
  const cleaned = phone.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
  }
  const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
  if (authDoc.exists()) {
    throw new Error('A client with this phone number already exists.');
  }
  const tempUid = 'phone_' + cleaned;
  const clientId = await generateClientId();
  const newReferralCode = await generateUniqueReferralCode(name);
  const profileData = buildUserProfile({
    uid: tempUid,
    name,
    phone: cleaned,
    email: email.trim().toLowerCase(),
    clientId,
    overrides: {
      created_by: assignedSubadmins && assignedSubadmins.length > 0 ? 'subadmin' : 'admin',
      pending_auth_claim: true,
      status: 'new',
      applicationDetails: appDetails,
      referredBy: referralCode ? referralCode.toUpperCase() : null,
      referralCode: newReferralCode,
      hasTriggeredReferralReward: false,
      totalPointsBalance: 0,
      ...(assignedSubadmins && assignedSubadmins.length > 0 && { assigned_subadmins: assignedSubadmins }),
    },
  });
  await setDoc(doc(db, 'users', tempUid), profileData);
  await setDoc(doc(db, 'auth_users', cleaned), {
    phone: cleaned,
    email: profileData.email,
    uid: tempUid,
    has_pin: false,
    role: profileData.role,
    status: profileData.status
  });
  authLog('Admin created client profile, tempUid:', tempUid);
  return tempUid;
}

export async function adminCreateSubAdmin(name, phone) {
  const cleaned = phone.replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    throw new Error('Invalid phone number. Must be a valid 10-digit Indian mobile number.');
  }
  const authDoc = await getDoc(doc(db, 'auth_users', cleaned));
  if (authDoc.exists()) {
    throw new Error('A user with this phone number already exists.');
  }
  const tempUid = 'phone_' + cleaned;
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
      pending_auth_claim: true,
      referralCode: newReferralCode,
    },
  });
  await setDoc(doc(db, 'users', tempUid), profileData);
  await setDoc(doc(db, 'auth_users', cleaned), {
    phone: cleaned,
    email: profileData.email,
    uid: tempUid,
    has_pin: false,
    role: profileData.role,
    status: profileData.status
  });
  authLog('Admin created sub-admin profile, tempUid:', tempUid);
  return tempUid;
}

export async function logoutUser(uid) {
  authLog('Logging out user');
  const targetUid = uid || auth.currentUser?.uid;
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

export async function validateLoginCredentials(phone) {
  return validatePhoneExists(phone);
}
