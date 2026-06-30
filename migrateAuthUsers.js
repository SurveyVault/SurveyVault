import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';

// NOTE: You must provide a serviceAccountKey.json from Firebase Console -> Project Settings -> Service Accounts -> Generate New Private Key
const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';

async function migrate() {
  if (!fs.existsSync(serviceAccountPath)) {
    console.error('Error: Please place your serviceAccountKey.json in the same directory as this script.');
    return;
  }

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

  initializeApp({
    credential: cert(serviceAccount)
  });

  const db = getFirestore();
  const usersRef = db.collection('users');
  const authUsersRef = db.collection('auth_users');

  console.log('Fetching users...');
  const snapshot = await usersRef.get();

  if (snapshot.empty) {
    console.log('No users found.');
    return;
  }

  let count = 0;
  for (const doc of snapshot.docs) {
    const data = doc.data();
    if (data.phone) {
      await authUsersRef.doc(data.phone).set({
        phone: data.phone,
        uid: data.uid || doc.id,
        pin_hash: data.pin_hash || null,
        role: data.role || 'client',
        status: data.status || 'new'
      }, { merge: true });
      console.log(`Migrated auth_users for phone: ${data.phone}`);
      count++;
    }
  }

  console.log(`Migration complete! Populated ${count} auth_users records.`);
}

migrate().catch(console.error);
