const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function checkDb() {
  const email = 'geethalakshmi8522@gmail.com';
  console.log(`Checking auth_users for email: ${email}`);
  
  const authUsersSnap = await db.collection('auth_users').where('email', '==', email).get();
  console.log(`Found ${authUsersSnap.size} auth_users documents.`);
  authUsersSnap.forEach(doc => {
    console.log(`Doc ID: ${doc.id}`);
    console.log(doc.data());
  });

  console.log('---');
  console.log(`Checking users for email: ${email}`);
  const usersSnap = await db.collection('users').where('email', '==', email).get();
  console.log(`Found ${usersSnap.size} users documents.`);
  usersSnap.forEach(doc => {
    console.log(`Doc ID: ${doc.id}`);
    console.log(doc.data());
  });
}

checkDb().then(() => process.exit(0)).catch(console.error);
