import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import * as fs from 'fs';

const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

initializeApp({ credential: cert(serviceAccount) });
const auth = getAuth();

async function checkAuthUsers() {
  const uids = [
    'pmMzBsgeBrUReXc3ZClIWAEKB4f1', 
    'y1d4NQ4H8jZd09K5Q4B8qrZR1ZT2',
    'phone_9494466849'
  ];

  for (const uid of uids) {
    try {
      const user = await auth.getUser(uid);
      console.log(`Auth record for ${uid}:`);
      console.log(`  Phone: ${user.phoneNumber}`);
      console.log(`  Email: ${user.email}`);
      console.log(`  Name: ${user.displayName}`);
    } catch (err) {
      console.log(`No Auth record for ${uid} (${err.code})`);
    }
  }
}

checkAuthUsers().catch(console.error);
