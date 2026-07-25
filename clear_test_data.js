const admin = require('firebase-admin');
const serviceAccount = require('./vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

async function clearData() {
  try {
    const db = admin.firestore();
    
    // Clear Users
    console.log('Clearing Firestore users...');
    const usersSnapshot = await db.collection('users').get();
    for (const doc of usersSnapshot.docs) {
      await doc.ref.delete();
    }

    // Clear Auth Users mapping
    console.log('Clearing auth_users...');
    const authUsersSnapshot = await db.collection('auth_users').get();
    for (const doc of authUsersSnapshot.docs) {
      await doc.ref.delete();
    }

    // Clear Firebase Auth Accounts
    console.log('Clearing Firebase Auth accounts...');
    let nextPageToken;
    do {
      const listUsersResult = await admin.auth().listUsers(1000, nextPageToken);
      for (const userRecord of listUsersResult.users) {
        await admin.auth().deleteUser(userRecord.uid);
      }
      nextPageToken = listUsersResult.pageToken;
    } while (nextPageToken);

    console.log('All test users deleted successfully.');
  } catch (err) {
    console.error('Error clearing data:', err);
  }
}

clearData();
