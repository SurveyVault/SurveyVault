import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';

const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';

async function updateMasterAdmin() {
  if (!fs.existsSync(serviceAccountPath)) {
    console.error('Error: Please place your serviceAccountKey.json in the same directory as this script.');
    return;
  }

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

  initializeApp({
    credential: cert(serviceAccount)
  });

  const db = getFirestore();
  const ADMIN_PHONE = '9494466849'; // Assuming this is the master admin phone

  const usersRef = db.collection('users');
  const snap = await usersRef.where('phone', '==', ADMIN_PHONE).get();
  
  if (snap.empty) {
    console.log(`Master admin with phone ${ADMIN_PHONE} not found.`);
  } else {
    for (const doc of snap.docs) {
      const currentData = doc.data();
      const oldId = currentData.client_id;
      
      // If someone else currently has ADM-001, we might want to swap or just set it
      // Let's first check if anyone else has ADM-001
      const conflictingSnap = await usersRef.where('client_id', '==', 'ADM-001').get();
      for (const conflictDoc of conflictingSnap.docs) {
        if (conflictDoc.id !== doc.id) {
          console.log(`Reassigning ADM-001 from ${conflictDoc.data().name} to free it up.`);
          await conflictDoc.ref.update({ client_id: oldId || 'ADM-999' }); // Swap their IDs
        }
      }

      await doc.ref.update({ client_id: 'ADM-001' });
      console.log(`Successfully updated master admin (${currentData.name}) ID to ADM-001.`);
    }
  }
}

updateMasterAdmin().catch(console.error);
