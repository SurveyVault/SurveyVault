const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function checkLatestUser() {
  const usersSnap = await db.collection('users').orderBy('created_at', 'desc').limit(3).get();
  console.log("Latest users:");
  usersSnap.forEach(doc => {
    const data = doc.data();
    console.log(`User ID: ${doc.id}`);
    console.log(`Name: ${data.name}`);
    console.log(`referredBy: ${data.referredBy}`);
    console.log(`referralCode: ${data.referralCode}`);
    console.log('---');
  });

  const refsSnap = await db.collection('referrals').orderBy('createdAt', 'desc').limit(3).get();
  console.log("Latest referrals:");
  refsSnap.forEach(doc => {
    const data = doc.data();
    console.log(`Referral ID: ${doc.id}`);
    console.log(`referrerId: ${data.referrerId}`);
    console.log(`refereeId: ${data.refereeId}`);
    console.log('---');
  });

  process.exit(0);
}

checkLatestUser();
