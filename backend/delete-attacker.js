const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

// Initialize if not already initialized
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function deleteAttacker() {
  const targetUid = 'gIh2XB8TyGUCsZpQ5k6hvmGEgOH3';

  try {
    console.log(`Deleting attacker account: ${targetUid}`);

    // 1. Delete from Firebase Auth
    try {
      await admin.auth().deleteUser(targetUid);
      console.log(`Deleted user ${targetUid} from Firebase Auth`);
    } catch (e) {
      if (e.code === 'auth/user-not-found') {
        console.log(`User ${targetUid} not found in Firebase Auth`);
      } else {
        console.error('Error deleting from Firebase Auth:', e);
      }
    }

    // 2. Delete from Firestore users collection
    await db.collection('users').doc(targetUid).delete();
    console.log(`Deleted user ${targetUid} from Firestore users collection`);

    console.log('Attacker account successfully wiped!');
  } catch (error) {
    console.error('Error deleting attacker account:', error);
  } finally {
    process.exit(0);
  }
}

deleteAttacker();
