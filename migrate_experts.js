const admin = require('firebase-admin');
const serviceAccount = require('./server/serviceAccountKey.json'); // assuming this exists based on typical structure

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function migrateContacts() {
  console.log("Starting migration of contacts to call_experts...");
  const contactsRef = db.collection('contacts');
  const expertsRef = db.collection('call_experts');
  
  try {
    const snapshot = await contactsRef.get();
    if (snapshot.empty) {
      console.log("No contacts found to migrate.");
      return;
    }

    const batch = db.batch();
    let count = 0;
    
    snapshot.forEach(doc => {
      // Create new doc in call_experts
      const newDocRef = expertsRef.doc(doc.id);
      batch.set(newDocRef, doc.data());
      
      // Delete old doc from contacts
      batch.delete(doc.ref);
      count++;
    });

    await batch.commit();
    console.log(`Successfully migrated and deleted ${count} contacts.`);
  } catch (err) {
    console.error("Migration failed:", err);
  }
}

migrateContacts().then(() => process.exit(0));
