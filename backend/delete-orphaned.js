const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

// Initialize if not already initialized
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function deleteOrphaned() {
  const phone = '9505962572';
  const email = `91${phone}@bls.surveyvault.app`;

  try {
    console.log(`Checking for orphaned email account: ${email}`);

    try {
      const userRecord = await admin.auth().getUserByEmail(email);
      console.log(`Found orphaned account with UID: ${userRecord.uid}. Deleting...`);
      await admin.auth().deleteUser(userRecord.uid);
      console.log(`Deleted orphaned Auth account for ${phone}`);
    } catch (e) {
      if (e.code === 'auth/user-not-found') {
        console.log(`No orphaned Auth account found for ${email}`);
      } else {
        console.error('Error fetching/deleting by email:', e);
      }
    }

  } catch (error) {
    console.error('Unexpected error:', error);
  } finally {
    process.exit(0);
  }
}

deleteOrphaned();
