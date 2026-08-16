const admin = require('firebase-admin');
admin.initializeApp({
  projectId: "thesurveyvault-dev" // Or whatever default is
});
const db = admin.firestore();

async function checkDb() {
  const snapshot = await db.collection('services').get();
  snapshot.forEach(doc => {
    console.log(doc.id, doc.data().subservices);
  });
}
checkDb();
