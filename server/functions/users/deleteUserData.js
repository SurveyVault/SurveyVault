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

    // 4. Delete associated data
    await deleteByQuery('service_requests', 'client_id', uid);
    await deleteByQuery('invoices', 'client_id', uid);
    await deleteByQuery('files', 'client_id', uid);
    await deleteByQuery('vault_transactions', 'client_id', uid);
    
    // Also delete any notifications directed to this user
    await deleteByQuery('notifications', 'userId', uid);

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
          await db.collection('auth_users').doc(userData.phone).delete().catch(() => {});
        }
        if (userData.email) {
          await db.collection('auth_users').doc(userData.email).delete().catch(() => {});
        }
      }

      // 5. Delete Firestore user document
      await db.collection('users').doc(uid).delete();
      
      // 6. Delete Firebase Auth user
      try {
        await admin.auth().deleteUser(uid);
      } catch (authErr) {
        console.error('Error deleting user from Auth:', authErr);
        // Don't throw here, in case the auth user is already deleted or missing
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
