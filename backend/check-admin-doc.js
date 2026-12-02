const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function checkAdmin() {
  try {
    const q = await db.collection('users').where('role', '==', 'admin').get();
    if (q.empty) {
      console.log('No admin found in users collection.');
    } else {
      q.forEach(doc => {
        console.log(`Admin Doc ID: ${doc.id}`);
        console.log(`Data:`, doc.data());
      });
    }
  } catch (error) {
    console.error('Error:', error);
  } finally {
    process.exit(0);
  }
}

checkAdmin();
