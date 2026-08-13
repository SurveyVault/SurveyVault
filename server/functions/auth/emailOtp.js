const admin = require('firebase-admin');
const functions = require('firebase-functions');
const { sendEmail } = require('../email/sendEmail');
const { otpTemplate } = require('../email/templates');


exports.requestEmailOTP = functions.region('asia-south1').https.onCall(async (data, context) => {
  const { identifier, isSignup = false } = data; // identifier can be email or phone
  
  if (!identifier) {
    throw new functions.https.HttpsError('invalid-argument', 'Email or Phone is required');
  }

  let email = identifier;

  // If identifier looks like a phone number, look up the user's email
  if (/^\d{10}$/.test(identifier) || /^\+91\d{10}$/.test(identifier)) {
    const phone = identifier.replace('+91', '');
    const authUserDoc = await admin.firestore().collection('auth_users').doc(phone).get();
    
    if (!authUserDoc.exists) {
      if (!isSignup) {
        throw new functions.https.HttpsError('not-found', 'No account found with this phone number.');
      } else {
        throw new functions.https.HttpsError('failed-precondition', 'Cannot resolve email for this phone number.');
      }
    }
    email = authUserDoc.data().email;
    if (!email) {
      throw new functions.https.HttpsError('failed-precondition', 'No email address registered with this account.');
    }
  }

  if (!email || !email.includes('@')) {
    throw new functions.https.HttpsError('invalid-argument', 'Valid email address is required.');
  }

  // Generate 6 digit OTP
  const code = Math.floor(100000 + Math.random() * 900000).toString();

  // Save to Firestore
  await admin.firestore().collection('email_otps').doc(email.toLowerCase()).set({
    code,
    expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + 10 * 60 * 1000), // 10 mins
    attempts: 0
  });

  // Send Email
  const htmlContent = otpTemplate(code);
  const success = await sendEmail(email, 'Your SurveyVault Verification Code', htmlContent, 'otp');

  if (!success) {
    throw new functions.https.HttpsError('internal', 'Failed to send OTP email.');
  }

  // Mask email for response
  const [localPart, domain] = email.split('@');
  const maskedLocal = localPart.length > 2 ? localPart.substring(0, 2) + '*'.repeat(localPart.length - 2) : localPart;
  const maskedEmail = `${maskedLocal}@${domain}`;

  return { success: true, email: email.toLowerCase(), maskedEmail };
});

exports.verifyEmailOTP = functions.region('asia-south1').https.onCall(async (data, context) => {
  const { email, code } = data;

  if (!email || !code) {
    throw new functions.https.HttpsError('invalid-argument', 'Email and code are required');
  }

  const normalizedEmail = email.toLowerCase();
  const docRef = admin.firestore().collection('email_otps').doc(normalizedEmail);
  const docSnap = await docRef.get();

  if (!docSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'OTP expired or not found. Please request a new one.');
  }

  const otpData = docSnap.data();

  if (otpData.expiresAt.toMillis() < Date.now()) {
    await docRef.delete();
    throw new functions.https.HttpsError('failed-precondition', 'OTP has expired. Please request a new one.');
  }

  if (otpData.attempts >= 5) {
    await docRef.delete();
    throw new functions.https.HttpsError('resource-exhausted', 'Too many failed attempts. Please request a new OTP.');
  }

  if (otpData.code !== code) {
    await docRef.update({ attempts: admin.firestore.FieldValue.increment(1) });
    throw new functions.https.HttpsError('invalid-argument', 'Incorrect OTP. Please try again.');
  }

  // Valid OTP, delete it
  await docRef.delete();

  // Find if user exists to generate a custom token (for Forgot PIN flow)
  const authUsersQuery = await admin.firestore().collection('auth_users').where('email', '==', normalizedEmail).get();
  
  if (!authUsersQuery.empty) {
    const uid = authUsersQuery.docs[0].data().uid;
    if (uid) {
      try {
        const customToken = await admin.auth().createCustomToken(uid);
        return { success: true, token: customToken };
      } catch (err) {
        console.error('Failed to create custom token (Check IAM roles):', err);
        throw new functions.https.HttpsError(
          'internal',
          'Internal configuration error: Missing Service Account Token Creator role.'
        );
      }
    }
  }

  // Return success without token if user doesn't exist (Signup flow)
  return { success: true };
});
