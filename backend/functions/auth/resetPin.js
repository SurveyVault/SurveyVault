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

async function _handler(data, context, deps = {}) {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'You must be signed in via OTP to reset your PIN.');
    }

    const { phone, newPinHash } = data || {};
    if (!phone || !newPinHash) {
        throw new functions.https.HttpsError('invalid-argument', 'Missing phone or newPinHash');
    }

    const db = deps.db || admin.firestore();
    const auth = deps.auth || admin.auth();
    const authUserDoc = await db.collection('auth_users').doc(phone).get();

    let emailAuthUid = null;
    let authUserEmail = null;

    if (authUserDoc.exists) {
        emailAuthUid = authUserDoc.data().uid;
        authUserEmail = authUserDoc.data().email;
    } else {
        try {
            const syntheticEmail = phoneToEmail(phone);
            const userRecord = await auth.getUserByEmail(syntheticEmail);
            emailAuthUid = userRecord.uid;
            authUserEmail = syntheticEmail;
        } catch (err) {
            if (err.code === 'auth/user-not-found') {
                throw new functions.https.HttpsError('not-found', 'No account found for this phone number.');
            }
            throw err;
        }
    }

    const callerPhone = context.auth.token.phone_number;
    const normalize = (p) => {
        const digits = String(p || '').replace(/\D/g, '');
        return digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
    };
    let isAuthorized = false;

    if (callerPhone && normalize(callerPhone) === normalize(phone)) {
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
        const syntheticEmail = phoneToEmail(phone);

        try {
            await auth.updateUser(emailAuthUid, {
                email: syntheticEmail,
                password: newPinHash
            });
        } catch (authErr) {
            if (authErr.code === 'auth/user-not-found') {
                await auth.createUser({
                    uid: emailAuthUid,
                    email: syntheticEmail,
                    password: newPinHash
                });
            } else if (authErr.code === 'auth/email-already-exists') {
                throw new functions.https.HttpsError(
                    'failed-precondition',
                    'A different account already uses this sign-in identifier. Contact support.'
                );
            } else {
                throw authErr;
            }
        }

        await db.collection('auth_users').doc(phone).update({ has_pin: true });
        await db.collection('users').doc(emailAuthUid).collection('private').doc('credentials').set({
            pin_hash: newPinHash,
            updated_at: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        try {
            await db.collection('users').doc(emailAuthUid).update({
                pin_hash: admin.firestore.FieldValue.delete()
            });
        } catch (cleanupErr) {
            console.warn('Legacy pin_hash cleanup failed (non-fatal):', cleanupErr.message);
        }

        console.log(`Successfully reset PIN for phone ${phone}, firestoreUid: ${emailAuthUid}`);
        return { success: true };
    } catch (err) {
        if (err instanceof functions.https.HttpsError) {
            throw err;
        }
        console.error('Failed to reset PIN:', err);
        throw new functions.https.HttpsError('internal', 'Failed to update PIN: ' + err.message);
    }
}

exports.resetUserPIN = functions.region('asia-south1').https.onCall((data, context) => _handler(data, context, {}));
exports._handler = _handler;
exports._phoneToEmail = phoneToEmail;
