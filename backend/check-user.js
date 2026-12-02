const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}
const db = admin.firestore();

async function check() {
    const snap = await db.collection('users').where('phone', '==', '8522927443').get();
    if (snap.empty) {
        console.log('No user found');
        return;
    }
    snap.forEach(doc => {
        console.log(JSON.stringify(doc.data(), null, 2));
    });
    process.exit(0);
}
check();
