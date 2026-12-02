const admin = require('firebase-admin');
const crypto = require('crypto');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function hashPIN(phone, pin) {
  const digits = String(phone).replace(/\D/g, '');
  const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  const salt = 'YourSuperSecretSaltString';
  const hash = crypto.createHash('sha256').update(`${local}:${pin}:${salt}`).digest('hex');
  return hash;
}

async function resetAdminPin() {
  const adminPhone = '9494466849';
  const newPin = '1234';
  const newPinHash = await hashPIN(adminPhone, newPin);
  
  const email = `91${adminPhone}@bls.surveyvault.app`;

  try {
    console.log(`Resetting PIN for ${adminPhone}...`);
    
    // Use the exact UID we found for Master Admin
    let uid = 'y1d4NQ4H8jZd09K5Q4B8qrZR1ZT2';
    try {
      // Update Auth password directly by UID
      await admin.auth().updateUser(uid, {
        password: newPinHash
      });
      console.log(`Updated Firebase Auth password for UID: ${uid}`);
    } catch (e) {
      console.log(`Failed to update Auth password for ${uid}`, e);
    }

    // 2. Update auth_users document
    const authUserRef = db.collection('auth_users').doc(adminPhone);
    await authUserRef.set({ pin_hash: newPinHash, uid: uid, role: 'admin', phone: adminPhone }, { merge: true });
    console.log(`Updated auth_users document for ${adminPhone}`);

    // 3. Update users document
    const userRef = db.collection('users').doc(uid);
    const userDoc = await userRef.get();
    if (userDoc.exists) {
      await userRef.update({ pin_hash: newPinHash, phone: adminPhone });
      console.log(`Updated users document for UID: ${uid}`);
    } else {
      console.log(`No users document found for UID: ${uid}`);
    }

    console.log(`Admin PIN successfully reset to ${newPin} (Hash: ${newPinHash})`);
  } catch (error) {
    console.error('Error resetting admin PIN:', error);
  } finally {
    process.exit(0);
  }
}

resetAdminPin();
