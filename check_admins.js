import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';

const serviceAccountPath = './vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json';
const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function checkAdmins() {
  const usersRef = db.collection('users');
  const snap = await usersRef.where('role', 'in', ['admin', 'subadmin', 'master_admin']).get();
  snap.docs.forEach(doc => {
    const data = doc.data();
    console.log(`Doc ID: ${doc.id}`);
    console.log(data);
  });
}

checkAdmins().catch(console.error);
