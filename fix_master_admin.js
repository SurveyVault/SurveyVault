import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';

const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function fixMasterAdmin() {
  const usersRef = db.collection('users');
  
  const ghostDoc = await usersRef.doc('pmMzBsgeBrUReXc3ZClIWAEKB4f1').get();
  const realDoc = await usersRef.doc('y1d4NQ4H8jZd09K5Q4B8qrZR1ZT2').get();

  // Swap their IDs
  if (realDoc.exists && realDoc.data().client_id === 'ADM-001') {
    await realDoc.ref.update({ client_id: 'ADM-002' });
    console.log('Freed up ADM-001 from inactive original master admin doc.');
  }

  if (ghostDoc.exists) {
    await ghostDoc.ref.update({ 
      client_id: 'ADM-001',
      phone: '9494466849',  // Ensure phone is set so it doesn't cause UI issues
      name: 'Master Admin'  // Set the name as well
    });
    console.log('Successfully set active account pmMzBsgeBrUReXc3ZClIWAEKB4f1 to ADM-001, phone: 9494466849, name: Master Admin');
  }
}

fixMasterAdmin().catch(console.error);
