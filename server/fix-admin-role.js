const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

// Initialize if not already initialized
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function fixAdminRole() {
  const adminPhone = '9494466849';
  const targetUid = 'pmMzBsgeBrUReXc3ZClIWAEKB4f1';

  try {
    console.log('Fixing admin role across documents...');

    // Update the actual user doc based on Firebase Auth UID
    await db.collection('users').doc(targetUid).set({
      role: 'admin',
      status: 'active'
    }, { merge: true });
    console.log(`Set role: admin for users/${targetUid}`);

    // Update the original phone_ UID just in case
    await db.collection('users').doc(`phone_${adminPhone}`).set({
      role: 'admin',
      status: 'active'
    }, { merge: true });
    console.log(`Set role: admin for users/phone_${adminPhone}`);

    // Update auth_users
    await db.collection('auth_users').doc(adminPhone).set({
      role: 'admin',
      status: 'active'
    }, { merge: true });
    console.log(`Set role: admin for auth_users/${adminPhone}`);

    console.log('Admin roles fixed successfully!');
  } catch (error) {
    console.error('Error fixing admin roles:', error);
  } finally {
    process.exit(0);
  }
}

fixAdminRole();
