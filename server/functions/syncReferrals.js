const admin = require('firebase-admin');
const path = require('path');

// Initialize Firebase Admin (assuming a service account key is present or using application default)
// The user project probably has a serviceAccountKey.json or similar, or we can use the emulator/ADC.
// Actually, since I'm running this on the user's machine where `firebase deploy` works,
// they might have GOOGLE_APPLICATION_CREDENTIALS set. Let's try.
const serviceAccount = require('./serviceAccountKey.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


async function syncReferrals() {
  console.log('Starting sync...');
  const usersSnap = await admin.firestore().collection('users').get();
  let added = 0;

  for (const doc of usersSnap.docs) {
    const data = doc.data();
    if (data.referredBy) {
      // Check if a referral already exists
      const refSnap = await admin.firestore().collection('referrals')
        .where('refereeId', '==', doc.id)
        .get();

      if (refSnap.empty) {
        // Find referrer
        const referrers = await admin.firestore().collection('users')
          .where('referralCode', '==', data.referredBy)
          .limit(1)
          .get();

        if (!referrers.empty) {
          const referrerDoc = referrers.docs[0];
          await admin.firestore().collection('referrals').add({
            referrerId: referrerDoc.id,
            refereeId: doc.id,
            refereeName: data.name || 'Unknown',
            status: 'pending',
            pointsGranted: 0,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          });
          added++;
          console.log(`Synced missing referral: ${data.name} -> Referrer: ${referrerDoc.data().name}`);
        }
      }
    }
  }
  
  console.log(`Sync complete. Added ${added} missing referral records.`);
}

syncReferrals().catch(console.error);
