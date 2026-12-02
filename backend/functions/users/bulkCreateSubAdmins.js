const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const crypto = require('crypto');

// Helpers matching client-side logic
function phoneToEmail(phone) {
  const digits = String(phone).replace(/\D/g, '');
  const local = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return `91${local}@bls.surveyvault.app`;
}

function hashPIN(phone, pin) {
  const digits = String(phone).replace(/\D/g, '');
  const local = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return crypto.createHash('sha256').update(`${local}:${pin}:sv2024`).digest('hex');
}

exports.bulkCreateSubAdmins = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;

  if (!auth) {
    throw new HttpsError('unauthenticated', 'Must be logged in.');
  }

  const db = admin.firestore();

  // Ensure caller is admin
  const callerDoc = await db.collection('users').doc(auth.uid).get();
  if (!callerDoc.exists || callerDoc.data().role !== 'admin') {
    throw new HttpsError('permission-denied', 'Only admins can perform this action.');
  }

  const { subAdmins } = data;
  if (!Array.isArray(subAdmins)) {
    throw new HttpsError('invalid-argument', 'Expected an array of subAdmins.');
  }

  const results = {
    success: 0,
    errors: [],
  };

  for (let i = 0; i < subAdmins.length; i++) {
    const sa = subAdmins[i];
    const { name, phone, pin } = sa;

    if (!name || !phone || !pin) {
      results.errors.push(`Row ${i + 1}: Missing name, phone, or pin.`);
      continue;
    }

    const cleaned = String(phone).replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      results.errors.push(`Row ${i + 1} (${name}): Invalid phone number (must be 10 digits starting with 6-9).`);
      continue;
    }

    if (String(pin).length !== 4) {
      results.errors.push(`Row ${i + 1} (${name}): PIN must be 4 digits.`);
      continue;
    }

    try {
      // 1. Create Firebase Auth User
      const email = phoneToEmail(cleaned);
      const hashedPin = hashPIN(cleaned, pin);
      
      let userRecord;
      try {
        userRecord = await admin.auth().createUser({
          email: email,
          password: hashedPin,
          displayName: name,
        });
      } catch (err) {
        if (err.code === 'auth/email-already-exists') {
           userRecord = await admin.auth().getUserByEmail(email);
           // Update password just in case they are resetting via Excel
           await admin.auth().updateUser(userRecord.uid, { password: hashedPin });
        } else {
           throw err;
        }
      }

      const uid = userRecord.uid;
      const subAdminId = `SA-${Math.floor(1000 + Math.random() * 9000)}`;

      const profileData = {
        uid: uid,
        client_id: subAdminId,
        name: name,
        name_telugu: '',
        phone: cleaned,
        email: '',
        role: 'subadmin',
        status: 'active',
        vault_balance: 0,
        land_details: {},
        profile_completed: true,
        blocked_at: null,
        created_at: admin.firestore.FieldValue.serverTimestamp(),
        created_by: 'admin',
      };

      // 2. Create/Update Firestore Profile
      await db.collection('users').doc(uid).set(profileData, { merge: true });

      // 2b. Store the PIN credential in the owner-only subcollection (never on
      // the broadly readable parent document).
      await db.collection('users').doc(uid).collection('private').doc('credentials').set({
        pin_hash: hashedPin,
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });

      // 3. Create Auth Lookup Document (no credential material — public read)
      await db.collection('auth_users').doc(cleaned).set({
        phone: cleaned,
        uid: uid,
        has_pin: true,
        role: 'subadmin',
        status: 'active'
      }, { merge: true });

      // Clean up any temporary phone_ UID docs
      const oldRef = db.collection('users').doc(`phone_${cleaned}`);
      const oldSnap = await oldRef.get();
      if (oldSnap.exists) {
        await oldRef.delete();
      }

      results.success++;

    } catch (err) {
      console.error('Error creating subadmin', sa, err);
      results.errors.push(`Row ${i + 1} (${name}): ${err.message}`);
    }
  }

  return results;
});
