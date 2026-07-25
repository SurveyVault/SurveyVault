const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

/**
 * updateUserIdentifiers
 * Updates a user's phone number and/or email in Firestore and Firebase Auth.
 * 
 * Required inputs:
 * - newPhone (string, optional)
 * - newEmail (string, optional)
 */
exports.updateUserIdentifiers = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'User must be logged in to update profile.');
  }

  const { newPhone, newEmail } = request.data;
  if (!newPhone && !newEmail) {
    throw new HttpsError('invalid-argument', 'Must provide newPhone or newEmail.');
  }

  const db = admin.firestore();
  const auth = admin.auth();

  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();

  if (!userSnap.exists) {
    throw new HttpsError('not-found', 'User profile not found.');
  }

  const userData = userSnap.data();
  const currentPhone = userData.phone;

  // Track updates to be applied atomically if possible, though Auth updates are separate
  const batch = db.batch();

  try {
    if (newPhone && newPhone !== currentPhone) {
      // 1. Check if new phone is already registered in auth_users
      const newAuthUserRef = db.collection('auth_users').doc(newPhone);
      const newAuthUserSnap = await newAuthUserRef.get();
      
      if (newAuthUserSnap.exists && newAuthUserSnap.data().uid !== uid) {
        throw new HttpsError('already-exists', 'Phone number is already registered to another account.');
      }

      // 2. Update Firebase Auth synthetic email if it's a PIN user
      // The synthetic email format: 91XXXXXXXXXX@bls.surveyvault.app
      try {
        const userRecord = await auth.getUser(uid);
        if (userRecord.email && userRecord.email.includes('@bls.surveyvault.app')) {
          const digits = String(newPhone).replace(/\D/g, '');
          const local = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
          const newSyntheticEmail = `91${local}@bls.surveyvault.app`;
          
          await auth.updateUser(uid, {
            email: newSyntheticEmail
          });
        }
      } catch (authErr) {
        console.error('Failed to update Firebase Auth synthetic email:', authErr);
        throw new HttpsError('internal', 'Failed to update authentication credentials.');
      }

      // 3. Move auth_users document
      if (currentPhone) {
        const oldAuthUserRef = db.collection('auth_users').doc(currentPhone);
        const oldAuthUserSnap = await oldAuthUserRef.get();
        
        if (oldAuthUserSnap.exists) {
          const authData = oldAuthUserSnap.data();
          // Create new doc with updated phone reference
          batch.set(newAuthUserRef, {
            ...authData,
            email: newEmail || authData.email // update email if provided
          });
          // Delete old doc
          batch.delete(oldAuthUserRef);
        } else {
          // Fallback if old doc is missing
          batch.set(newAuthUserRef, {
            uid,
            role: userData.role || 'client',
            email: newEmail || userData.email || null,
            status: userData.status || 'active',
            pin_hash: userData.pin_hash || null
          });
        }
      } else {
        // No current phone
        batch.set(newAuthUserRef, {
          uid,
          role: userData.role || 'client',
          email: newEmail || userData.email || null,
          status: userData.status || 'active',
          pin_hash: userData.pin_hash || null
        });
      }

      batch.update(userRef, { phone: newPhone });
    }

    if (newEmail && newEmail !== userData.email) {
      batch.update(userRef, { email: newEmail });
      
      // Also update auth_users doc if it wasn't already updated in the phone block
      if (!newPhone || newPhone === currentPhone) {
        const phoneToUpdate = currentPhone;
        if (phoneToUpdate) {
          const authUserRef = db.collection('auth_users').doc(phoneToUpdate);
          batch.update(authUserRef, { email: newEmail });
        }
      }
    }

    await batch.commit();

    return { success: true };
  } catch (error) {
    console.error('Error updating identifiers:', error);
    if (error instanceof HttpsError) {
      throw error;
    }
    throw new HttpsError('internal', error.message || 'Failed to update identifiers.');
  }
});
