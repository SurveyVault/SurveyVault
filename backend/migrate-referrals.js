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

  console.log('Fetching users...');
  const snapshot = await usersRef.get();

  if (snapshot.empty) {
    console.log('No users found.');
    return;
  }

  let count = 0;
  
  // Set to keep track of newly generated codes to avoid duplicates in the same batch
  const generatedCodes = new Set();
  
  for (const doc of snapshot.docs) {
    const data = doc.data();
    
    // Check if referralCode is exactly the phone number or is missing
    if (!data.referralCode || data.referralCode === data.phone) {
      let isUnique = false;
      let newCode = '';
      
      const base = data.name ? data.name.substring(0, 3).toUpperCase().replace(/[^A-Z]/g, '') : 'USR';
      const prefix = base.padEnd(3, 'S');

      while (!isUnique) {
        const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
        newCode = `${prefix}${randomSuffix}`;
        
        if (generatedCodes.has(newCode)) continue;
        
        const q = await usersRef.where('referralCode', '==', newCode).get();
        if (q.empty) {
          isUnique = true;
          generatedCodes.add(newCode);
        }
      }
      
      await doc.ref.update({ referralCode: newCode });
      console.log(`Updated user ${data.uid || doc.id}: ${data.referralCode || 'none'} -> ${newCode}`);
      count++;
    }
  }

  console.log(`Migration complete! Updated ${count} users with new referral codes.`);
}

migrate().catch(console.error);
