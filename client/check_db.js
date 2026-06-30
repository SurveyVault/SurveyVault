import fs from 'fs';
import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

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
  console.log(`Found ${querySnapshot.size} contacts in database:`);
  querySnapshot.forEach((doc) => {
    console.log(`Contact: ID=${doc.id}, Name=${doc.data().name}, Phone=${doc.data().phone}, Status=${doc.data().status}`);
  });
}

checkContacts().catch(console.error);
