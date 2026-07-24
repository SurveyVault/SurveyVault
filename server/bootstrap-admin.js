const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function bootstrapAdmin() {
  const adminPhone = '9494466849';
  const adminEmail = 'gademahendrababu@gmail.com';
  const adminUid = `phone_${adminPhone}`;

  try {
    console.log('Bootstrapping admin account...');
    
    // 1. Create auth_users record for phone
    await db.collection('auth_users').doc(adminPhone).set({
      phone: adminPhone,
      email: adminEmail,
      role: 'admin',
      status: 'active',
      uid: adminUid,
      created_at: admin.firestore.FieldValue.serverTimestamp()
    });
    console.log(`Created auth_users/${adminPhone}`);

    // 2. Create auth_users record for email (if they try to login via email directly and it checks email)
    // Actually, validatePhoneExists checks the email field via a query, so we don't need a separate document ID for email.

    // 3. Create users record
    await db.collection('users').doc(adminUid).set({
      phone: adminPhone,
      email: adminEmail,
      name: 'Gade Mahendra Babu',
      role: 'admin',
      status: 'active',
      created_at: admin.firestore.FieldValue.serverTimestamp()
    });
    console.log(`Created users/${adminUid}`);

    console.log('Admin account successfully bootstrapped.');
  } catch (error) {
    console.error('Error bootstrapping admin:', error);
  } finally {
    process.exit(0);
  }
}

bootstrapAdmin();
