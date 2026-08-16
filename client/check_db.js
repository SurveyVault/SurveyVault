import fs from 'fs';
import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, writeBatch, doc } from "firebase/firestore";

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

async function checkContacts() {
  console.log("Fetching contacts from Firestore...");
  const querySnapshot = await getDocs(collection(db, "contacts"));
  console.log(`Found ${querySnapshot.size} contacts in database.`);
  
  if (querySnapshot.size === 0) return;

  const batch = writeBatch(db);
  let count = 0;
  
  querySnapshot.forEach((document) => {
    // Create new doc in call_experts
    const newDocRef = doc(db, 'call_experts', document.id);
    batch.set(newDocRef, document.data());
    
    // Delete old doc from contacts
    batch.delete(document.ref);
    count++;
  });

  await batch.commit();
  console.log(`Successfully migrated and deleted ${count} contacts.`);
}

checkContacts().catch(console.error);
