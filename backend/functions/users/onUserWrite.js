const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');
const { EMAIL_SECRETS, SENDER_API_KEY } = require('../secrets');

const { notifyAdmins, notify } = require('../utils/notify');


exports.onUserWrite = functions
  .runWith({ secrets: EMAIL_SECRETS })
  .firestore
  .document('users/{userId}')
  .onWrite(async (change, context) => {
    const db = admin.firestore();
    const userData = change.after.exists ? change.after.data() : null;
    const beforeData = change.before.exists ? change.before.data() : null;
    
    if (!userData) return null; // Document was deleted, do nothing

    const userName = userData.name || 'Unknown User';
    
    // --- Run creation-only triggers (Welcome Email, Admin Notification) ---
    if (!change.before.exists) {
      if (userData.email) {
        const token = SENDER_API_KEY.value();
        if (!token) {
          console.error('Missing SENDER_API_KEY');
        } else {
          try {
            await axios.post(
              'https://api.sender.net/v2/message/aK6M6R/send',
              { 
                recipient_email: userData.email,
                recipient_name: userName,
                variables: {
                  name: userName
                }
              },
              {
                headers: {
                  'Authorization': `Bearer ${token}`,
                  'Content-Type': 'application/json',
                  'Accept': 'application/json'
                }
              }
            );
            console.log(`Welcome email triggered via Sender template for ${userData.email}`);
          } catch (err) {
            console.error('Error sending welcome template:', err.response?.data || err.message);
          }
        }
      }

      // --- Admin Notifications for New Registration ---
      if (userData.created_by !== 'admin') {
        const userPhone = userData.phone || 'Unknown Phone';

        try {
          await notifyAdmins(db, {
            title: 'New Registration Alert',
            message: `${userName} (+91 ${userPhone}) has registered and is pending approval.`,
            type: 'new_registration',
            link: '/admin/clients'
          });
          console.log('Admin notifications (Push + Email) queued via notify helper.');
        } catch (err) {
          console.error('Error creating admin notification:', err);
        }
      }
    }

    // --- Create Pending Referral Record ---
    // We check if referredBy is now present, and wasn't present before
    const wasReferredBefore = beforeData && beforeData.referredBy;
    const isReferredNow = userData.referredBy;

    if (isReferredNow && !wasReferredBefore) {
      try {
        let referrersSnapshot = await admin.firestore().collection('users')
          .where('referralCode', '==', userData.referredBy)
          .limit(1)
          .get();

        if (referrersSnapshot.empty) {
          referrersSnapshot = await admin.firestore().collection('users')
            .where('phone', '==', userData.referredBy)
            .limit(1)
            .get();
        }

        if (!referrersSnapshot.empty) {
          const referrerDoc = referrersSnapshot.docs[0];

          if (referrerDoc.id === context.params.userId) {
            console.warn(`Blocked self-referral for user ${context.params.userId}`);
            return null;
          }

          const existingReferral = await admin.firestore().collection('referrals')
            .where('refereeId', '==', context.params.userId)
            .limit(1)
            .get();

          if (existingReferral.empty) {
            const referralRef = admin.firestore()
              .collection('referrals')
              .doc(`referee_${context.params.userId}`);

            await referralRef.create({
              referrerId: referrerDoc.id,
              refereeId: context.params.userId,
              refereeName: userName,
              status: 'pending',
              pointsGranted: 0,
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });
            console.log(`Created pending referral record for referrer ${referrerDoc.id}`);

            // Send notification to referrer
            await notify(db, {
              userIds: [referrerDoc.id],
              title: 'New Referral Signup',
              message: `${userName} just signed up using your link. You will earn points after their first verified payment.`,
              type: 'referral_signup',
              link: '/client/referrals'
            });
          }
        }
      } catch (err) {
        console.error('Error creating pending referral:', err);
      }
    }
  });
