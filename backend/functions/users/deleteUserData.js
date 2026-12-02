const functions = require('firebase-functions');
const admin = require('firebase-admin');

/**
 * deleteUserData (Callable Function)
 * 
 * Securely deletes a user's associated data.
 * If deleteProfile is true, it also deletes their Firestore user document and Firebase Auth record.
 * 
 * Payload: { uid: string, deleteProfile: boolean }
 */
exports.deleteUserData = async (data, context) => {
  // 1. Verify caller is authenticated
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be logged in to perform this action.');
  }

  const callerUid = context.auth.uid;
  
  // 2. Verify caller is an admin
  const callerDoc = await admin.firestore().collection('users').doc(callerUid).get();
  if (!callerDoc.exists || callerDoc.data().role !== 'admin') {
    throw new functions.https.HttpsError('permission-denied', 'Only admins can perform this action.');
  }

  const { uid, deleteProfile } = data;
  
  if (!uid) {
    throw new functions.https.HttpsError('invalid-argument', 'Missing user ID.');
  }
  
  // Prevent admin from deleting themselves
  if (uid === callerUid) {
    throw new functions.https.HttpsError('permission-denied', 'You cannot delete your own account via this method.');
  }

  const db = admin.firestore();
  
  try {
    // 3. Helper to delete documents in a collection based on a query
    const deleteByQuery = async (collectionName, field, value) => {
      const snapshot = await db.collection(collectionName).where(field, '==', value).get();
      const batch = db.batch();
      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref);
      });
      if (snapshot.size > 0) {
        await batch.commit();
      }
    };

    // 4. Delete associated data comprehensively
    await deleteByQuery('service_requests', 'client_id', uid);
    await deleteByQuery('invoices', 'client_id', uid);
    await deleteByQuery('files', 'client_id', uid);
    
    // Financial and Points History
    await deleteByQuery('wallet_transactions', 'user_id', uid);
    await deleteByQuery('point_transactions', 'userId', uid);
    
    // Referrals (Both as referrer and referee)
    await deleteByQuery('referrals', 'referrerId', uid);
    await deleteByQuery('referrals', 'refereeId', uid);
    
    // Notifications and Logs
    await deleteByQuery('notifications', 'userId', uid);
    await deleteByQuery('download_logs', 'user_id', uid);
    await deleteByQuery('download_logs', 'client_id', uid);

    // 4.5. Delete all user files from Firebase Storage
    try {
      const bucket = admin.storage().bucket();
      await bucket.deleteFiles({ prefix: `clients/${uid}/` });
      await bucket.deleteFiles({ prefix: `service_requests/${uid}/` });
      console.log(`Successfully deleted storage files for ${uid}`);
    } catch (storageErr) {
      console.error('Error deleting files from Storage:', storageErr);
    }

    if (deleteProfile) {
      // 4.5. Cleanup auth_users entries
      const userDoc = await db.collection('users').doc(uid).get();
      if (userDoc.exists) {
        const userData = userDoc.data();
        if (userData.phone) {
          const phoneNum = userData.phone.replace(/\D/g, '').slice(-10);
          await db.collection('auth_users').doc(phoneNum).delete().catch(() => {});
          await db.collection('auth_users').doc(`+91${phoneNum}`).delete().catch(() => {});
          await db.collection('auth_users').doc(userData.phone).delete().catch(() => {});
        }
        if (userData.email) {
          await db.collection('auth_users').doc(userData.email).delete().catch(() => {});
        }
      }

      // 5. Delete Firestore user document and alternate phone docs
      // Remove the owner-only credential subcollection first (subcollections are
      // not deleted automatically when the parent document is removed).
      try {
        const credRef = db.collection('users').doc(uid).collection('private').doc('credentials');
        await credRef.delete();
      } catch (credErr) {
        console.warn('Failed to delete credential doc (non-fatal):', credErr.message);
      }
      await db.collection('users').doc(uid).delete();
      if (userDoc.exists && userDoc.data().phone) {
        const phoneNum = userDoc.data().phone.replace(/\D/g, '').slice(-10);
        await db.collection('users').doc(phoneNum).delete().catch(() => {});
        await db.collection('users').doc(`+91${phoneNum}`).delete().catch(() => {});
        await db.collection('users').doc(`phone_${phoneNum}`).delete().catch(() => {});
        await db.collection('users').doc(`phone_+91${phoneNum}`).delete().catch(() => {});
      }
      
      // 6. Delete Firebase Auth user
      try {
        await admin.auth().deleteUser(uid);
      } catch (authErr) {
        console.error('Error deleting user from Auth:', authErr);
        // Don't throw here, in case the auth user is already deleted or missing
      }

      // 7. Delete the synthetic PIN account (if the phone number is known)
      if (userDoc.exists && userDoc.data().phone) {
        try {
          const phoneNum = userDoc.data().phone.replace(/\D/g, '').slice(-10);
          const syntheticEmail = `91${phoneNum}@bls.surveyvault.app`;
          const emailUser = await admin.auth().getUserByEmail(syntheticEmail);
          await admin.auth().deleteUser(emailUser.uid);
          console.log(`Successfully deleted synthetic email account for ${syntheticEmail}`);
        } catch (e) {
          // Ignore auth/user-not-found errors silently
        }
      }
    } else {
      // Just wipe data, but keep the profile
      // Reset financial state
      await db.collection('users').doc(uid).update({
        vault_balance: 0,
        total_wallet_savings: 0,
        updated_at: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    return { success: true, message: deleteProfile ? 'Profile and data deleted completely.' : 'User data wiped successfully.' };
    
  } catch (error) {
    console.error('Error in deleteUserData:', error);
    throw new functions.https.HttpsError('internal', 'An error occurred while deleting user data.');
  }
};
