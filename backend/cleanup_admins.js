import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';

const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function cleanupDuplicateAdmins() {
  const usersRef = db.collection('users');
  
  // The inactive duplicate that used to be ADM-001 but was changed to ADM-002
  const oldDocId = 'y1d4NQ4H8jZd09K5Q4B8qrZR1ZT2';
  // Another placeholder document that has no phone number and ADM-003
  const placeholderDocId = 'phone_9494466849';
  
  const oldDoc = await usersRef.doc(oldDocId).get();
  if (oldDoc.exists) {
    await oldDoc.ref.delete();
    console.log(`Deleted duplicate admin doc: ${oldDocId}`);
  }

  const placeholderDoc = await usersRef.doc(placeholderDocId).get();
  if (placeholderDoc.exists) {
    await placeholderDoc.ref.delete();
    console.log(`Deleted placeholder admin doc: ${placeholderDocId}`);
  }
}

cleanupDuplicateAdmins().catch(console.error);
