const functions = require('firebase-functions');
const admin = require('firebase-admin');

/**
 * Callable function to reset a user's PIN (password) after OTP verification.
 * 
 * Called from the "Forgot PIN" flow. The client verifies the OTP via Firebase Phone Auth,
 * signs in as the phone auth user, and then calls this function with the new PIN hash.
 * This function updates the synthetic Email/Password account's password.
 */
function phoneToEmail(phone) {
    const digits = String(phone).replace(/\D/g, '');
    const local  = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
    return `91${local}@bls.surveyvault.app`;
}

exports.resetUserPIN = functions.region('asia-south1').https.onCall(async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'You must be signed in via OTP to reset your PIN.');
    }

    const { phone, newPinHash } = data;
    if (!phone || !newPinHash) {
        throw new functions.https.HttpsError('invalid-argument', 'Missing phone or newPinHash');
    }

    const db = admin.firestore();
    const authUserDoc = await db.collection('auth_users').doc(phone).get();
    
    let emailAuthUid = null;
    let authUserEmail = null;

    if (authUserDoc.exists) {
        emailAuthUid = authUserDoc.data().uid;
        authUserEmail = authUserDoc.data().email;
    } else {
        // If auth_users is missing but the account exists in Auth, we can try to look it up
        try {
            const syntheticEmail = phoneToEmail(phone);
            const userRecord = await admin.auth().getUserByEmail(syntheticEmail);
            emailAuthUid = userRecord.uid;
            authUserEmail = syntheticEmail;
        } catch (err) {
            if (err.code === 'auth/user-not-found') {
                throw new functions.https.HttpsError('not-found', 'No account found for this phone number.');
            }
            throw err;
        }
    }

    // Verify caller is authorized to reset this phone
    // The caller is signed in via Phone Auth, so their context.auth.token.phone_number should match
    // OR they are logging in via Email OTP where their uid matches emailAuthUid
    const callerPhone = context.auth.token.phone_number;
    let isAuthorized = false;

    if (callerPhone && callerPhone.includes(phone)) {
        isAuthorized = true;
    } else if (context.auth.uid === emailAuthUid) {
        isAuthorized = true;
    } else if (context.auth.token.email && authUserEmail && context.auth.token.email === authUserEmail) {
        isAuthorized = true;
    }

    if (!isAuthorized) {
        console.warn(`Unauthorized PIN reset attempt for phone ${phone}. Caller UID: ${context.auth.uid}, Caller Phone: ${callerPhone}`);
        throw new functions.https.HttpsError('permission-denied', 'You are not authorized to reset the PIN for this phone number.');
    }

    try {
        // Find or create the synthetic email account used for PIN login
        const syntheticEmail = phoneToEmail(phone);
        
        try {
            // Attempt to update the user account (it exists if they just logged in via custom token)
            await admin.auth().updateUser(emailAuthUid, {
                email: syntheticEmail,
                password: newPinHash
            });
        } catch (authErr) {
            if (authErr.code === 'auth/user-not-found') {
                // Create the user if they somehow don't exist yet
                await admin.auth().createUser({
                    uid: emailAuthUid,
                    email: syntheticEmail,
                    password: newPinHash
                });
            } else if (authErr.code === 'auth/email-already-exists') {
                // The email already exists under a different UID. Update that one instead.
                const existingUser = await admin.auth().getUserByEmail(syntheticEmail);
                await admin.auth().updateUser(existingUser.uid, { password: newPinHash });
            } else {
                throw authErr;
            }
        }

        // 2. Update Firestore pin_hash in both collections using the CURRENT UID
        await db.collection('auth_users').doc(phone).update({ pin_hash: newPinHash });
        await db.collection('users').doc(emailAuthUid).update({ pin_hash: newPinHash });

        console.log(`Successfully reset PIN for phone ${phone}, firestoreUid: ${emailAuthUid}`);
        return { success: true };
    } catch (err) {
        console.error('Failed to reset PIN:', err);
        throw new functions.https.HttpsError('internal', 'Failed to update PIN: ' + err.message);
    }
});
