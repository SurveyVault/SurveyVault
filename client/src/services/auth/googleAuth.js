import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signInWithCredential } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { authLog, authError } from './authConfig';
import { generateClientId } from './sessionService';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle() {
  try {
    if (Capacitor.getPlatform() !== 'web') {
      authLog('Capacitor detected. Using native FirebaseAuthentication.');
      const nativeResult = await FirebaseAuthentication.signInWithGoogle();
      const credential = GoogleAuthProvider.credential(nativeResult.credential?.idToken, nativeResult.credential?.accessToken);
      const userCredential = await signInWithCredential(auth, credential);
      return await processGoogleUser(userCredential.user);
    }

    // Standard popup for web
    const result = await signInWithPopup(auth, googleProvider);
    return await processGoogleUser(result.user);
  } catch (error) {
    authError('Google Sign-In Error:', error.code, error.message);
    
    // If popup is blocked or fails due to mobile browser limitations, fallback to redirect
    if (Capacitor.getPlatform() === 'web' && (error.code === 'auth/popup-blocked' || error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request')) {
       authLog('Popup blocked/cancelled. Falling back to signInWithRedirect.');
       await signInWithRedirect(auth, googleProvider);
       return { success: true, redirecting: true };
    }

    throw new Error(error.message || 'Failed to sign in with Google.');
  }
}

export async function processGoogleUser(user) {
  try {
    
    // Check if user exists in Firestore
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      // Check if Admin pre-registered this email
      authLog('UID not found. Checking if Admin pre-registered email:', user.email);
      const q = query(collection(db, 'auth_users'), where('email', '==', user.email));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        // Admin pre-registered profile found!
        const authDocSnap = querySnapshot.docs[0];
        const oldUid = authDocSnap.data().uid;
        const oldDocRef = doc(db, 'users', oldUid);
        
        let userData;
        try {
          const oldDocSnap = await getDoc(oldDocRef);
          if (oldDocSnap.exists()) {
            userData = oldDocSnap.data();
          }
        } catch(e) {
          console.warn("Could not read old user doc during migration.", e);
        }

        if (userData) {
          authLog('Found pre-registered profile:', oldUid, 'Migrating to new Google UID:', user.uid);

          const migratedData = {
            ...userData,
            uid: user.uid,
            id: user.uid,
            pending_auth_claim: false,
          };

          // Create new doc with correct Google UID
          await setDoc(userRef, migratedData);

          // Update auth_users mapping
          await setDoc(doc(db, 'auth_users', user.email), {
            email: user.email,
            uid: user.uid,
            role: userData?.role || 'client',
            status: userData?.status || 'active'
          });

          // Also try to update auth_users for their phone if it exists
          if (userData?.phone) {
            try {
              await updateDoc(doc(db, 'auth_users', userData.phone), { uid: user.uid });
            } catch(e) {
              console.warn("Could not update auth_users for phone", e);
            }
          }

          return { ...migratedData, isNewUser: false };
        }
      }

      // If no pre-registered email found, create completely new profile
      authLog('No pre-registered profile found. Creating new user from Google Sign-In:', user.email);
      
      const clientId = await generateClientId();
      
      const profileData = {
        uid: user.uid,
        client_id: clientId,
        name: user.displayName || 'Google User',
        name_telugu: '',
        email: user.email,
        phone: '',
        pin_hash: null,
        role: 'client',
        status: 'new',
        vault_balance: 0,
        land_details: {},
        profile_completed: false,
        blocked_at: null,
        created_at: serverTimestamp(),
      };
      
      await setDoc(userRef, profileData);
      
      await setDoc(doc(db, 'auth_users', user.email), {
        email: user.email,
        uid: user.uid,
        role: 'client',
        status: 'new'
      });

      return { ...profileData, isNewUser: true };
    } else {
      authLog('Existing user signed in with Google:', user.email);
      const data = userSnap.data() || {};
      await setDoc(doc(db, 'auth_users', user.email), {
        email: user.email,
        uid: user.uid,
        role: data.role || 'client',
        status: data.status || 'active'
      }, { merge: true });

      return { 
        ...data, 
        uid: user.uid,
        id: user.uid, 
        role: data.role || 'client',
        isNewUser: false 
      };
    }
  } catch (error) {
    authError('Process Google User Error:', error.message);
    throw error;
  }
}

export async function linkGoogleAccount() {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('No authenticated user found.');

    const { linkWithPopup } = await import('firebase/auth');
    const result = await linkWithPopup(user, googleProvider);
    const linkedUser = result.user;

    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, { email: linkedUser.email });

    await setDoc(doc(db, 'auth_users', linkedUser.email), {
      email: linkedUser.email,
      uid: user.uid,
      role: 'client',
      status: 'active'
    }, { merge: true });

    authLog('Successfully linked Google account:', linkedUser.email);
    return { success: true, email: linkedUser.email };
  } catch (error) {
    authError('Google Link Error:', error.code, error.message);
    if (error.code === 'auth/credential-already-in-use') {
      throw new Error('This Google account is already linked to another user.');
    }
    throw new Error(error.message || 'Failed to link Google account.');
  }
}
