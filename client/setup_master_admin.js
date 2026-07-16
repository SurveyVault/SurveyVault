import fs from 'fs';
import crypto from 'crypto';
import { initializeApp } from "firebase/app";
import { getFirestore, doc, setDoc } from "firebase/firestore";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";

const env = fs.readFileSync('.env.local', 'utf-8').split('\n').reduce((acc, line) => {
  const [key, ...value] = line.split('=');
  if (key && value.length > 0) acc[key.trim()] = value.join('=').trim().replace(/['"]/g, '');
  return acc;
}, {});

const firebaseConfig = {
  apiKey: "AIzaSyCDD4yEg8iSx1UTRT0jOx-nwdYCdRiU_OI",
  authDomain: "vault-f3d47.firebaseapp.com",
  projectId: "vault-f3d47",
  storageBucket: "vault-f3d47.firebasestorage.app",
  messagingSenderId: "121419487220",
  appId: "1:121419487220:android:d5f8d1f7176016632acba1"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

const PHONE = '9494466849';
const EMAIL = 'gademahendrababu@gmail.com';
const PIN = '1234';

function hashPINNode(phone, pin) {
  const salt = env.VITE_PIN_SALT || 'sv2024';
  return crypto.createHash('sha256').update(`${phone}:${pin}:${salt}`).digest('hex');
}

async function setupAdmin() {
  try {
    const pinHash = hashPINNode(PHONE, PIN);
    const syntheticEmail = `91${PHONE}@bls.surveyvault.app`;
    
    console.log(`Creating Firebase Auth user: ${syntheticEmail}`);
    let uid;
    try {
      const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, pinHash);
      uid = cred.user.uid;
      console.log(`User created with UID: ${uid}`);
    } catch (err) {
      if (err.code === 'auth/email-already-in-use') {
         console.log('Auth user already exists. We need the UID. Attempting login...');
         try {
           const cred = await signInWithEmailAndPassword(auth, syntheticEmail, pinHash);
           uid = cred.user.uid;
           console.log(`Logged in existing user UID: ${uid}`);
         } catch (loginErr) {
           console.error('Could not log in to existing account. Password might be different.');
           throw loginErr;
         }
      } else {
         throw err;
      }
    }

    const userData = {
      uid: uid,
      client_id: 'MASTER-ADMIN',
      name: 'Master Admin',
      name_telugu: '',
      phone: PHONE,
      email: EMAIL,
      pin_hash: pinHash,
      role: 'admin',
      status: 'active',
      vault_balance: 0,
      land_details: {},
      profile_completed: true,
      blocked_at: null,
      created_at: new Date()
    };

    console.log('Writing users document...');
    await setDoc(doc(db, 'users', uid), userData, { merge: true });

    console.log('Writing auth_users document...');
    await setDoc(doc(db, 'auth_users', PHONE), {
      phone: PHONE,
      email: EMAIL,
      uid: uid,
      pin_hash: pinHash,
      role: 'admin',
      status: 'active'
    }, { merge: true });
    
    await setDoc(doc(db, 'auth_users', EMAIL), {
      phone: PHONE,
      email: EMAIL,
      uid: uid,
      pin_hash: pinHash,
      role: 'admin',
      status: 'active'
    }, { merge: true });

    console.log(`Success! Admin ${PHONE} / ${EMAIL} setup complete with PIN ${PIN}`);
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

setupAdmin();
