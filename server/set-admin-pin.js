const admin = require('firebase-admin');
const crypto = require('crypto');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

// Initialize if not already initialized
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

function hashPIN(phone, pin) {
  const digits = String(phone).replace(/\D/g, '');
  const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  // Use the exact salt from the client's .env.local
  const salt = process.env.VITE_PIN_SALT || 'YourSuperSecretSaltString';
  const hash = crypto.createHash('sha256').update(`${local}:${pin}:${salt}`).digest('hex');
  return hash;
}

function phoneToEmail(phone) {
  const digits = String(phone).replace(/\D/g, '');
  const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return `91${local}@bls.surveyvault.app`;
}

async function setAdminPin() {
  const adminPhone = '9494466849';
  const newPin = '1234';
  
  const syntheticEmail = phoneToEmail(adminPhone);
  const pinHash = hashPIN(adminPhone, newPin);

  console.log('Admin Synthetic Email:', syntheticEmail);
  console.log('Generated PIN Hash:', pinHash);

  let targetUid = `phone_${adminPhone}`;

  try {
    // 1. Try to find the user by email to get their actual UID
    try {
      const existingUser = await admin.auth().getUserByEmail(syntheticEmail);
      console.log('Found existing user with this email, UID:', existingUser.uid);
      targetUid = existingUser.uid;
    } catch (e) {
      console.log('No user found by email, will use targetUid:', targetUid);
    }

    // 2. Create or update Firebase Auth User
    try {
      await admin.auth().updateUser(targetUid, {
        password: pinHash,
        email: syntheticEmail
      });
      console.log('Firebase Auth User updated with new PIN password.');
    } catch (authErr) {
      if (authErr.code === 'auth/user-not-found') {
        await admin.auth().createUser({
          uid: targetUid,
          email: syntheticEmail,
          password: pinHash,
          displayName: 'Admin'
        });
        console.log('Firebase Auth User created with PIN password.');
      } else {
        throw authErr;
      }
    }

    // 3. Update Firestore auth_users
    await db.collection('auth_users').doc(adminPhone).set({
      pin_hash: pinHash,
      uid: targetUid // Make sure the uid matches in auth_users
    }, { merge: true });
    console.log('auth_users updated with pin_hash.');

    // 4. Update Firestore users
    await db.collection('users').doc(targetUid).set({
      pin_hash: pinHash
    }, { merge: true });
    console.log('users updated with pin_hash.');

    // Since we originally created users/phone_9494466849, if the targetUid is different,
    // we should make sure that document also has the pin_hash just in case.
    if (targetUid !== `phone_${adminPhone}`) {
       await db.collection('users').doc(`phone_${adminPhone}`).set({
         pin_hash: pinHash
       }, { merge: true });
    }

    console.log('Successfully set admin PIN to 1234!');
  } catch (err) {
    console.error('Failed to set admin PIN:', err);
  } finally {
    process.exit(0);
  }
}

setAdminPin();
