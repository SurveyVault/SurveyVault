const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');
const { USER_STATUS_SECRETS, FAST2SMS_API_KEY } = require('../secrets');
const { maskPhone } = require('../whatsapp/waShared');
const { sendAccountBlockedWhatsApp } = require('../whatsapp/systemNotifications');


exports.onUserStatusChange = functions
  .runWith({ secrets: USER_STATUS_SECRETS })
  .region('asia-south1')
  .firestore
  .document('users/{userId}')
  .onUpdate(async (change, context) => {
    const beforeData = change.before.data();
    const afterData = change.after.data();
    const userId = context.params.userId;

    // Sync status to auth_users collection
    if (beforeData.status !== afterData.status && afterData.phone) {
      try {
        const cleanedPhone = String(afterData.phone).replace(/\D/g, '').slice(-10);
        await admin.firestore().collection('auth_users').doc(cleanedPhone).set({ status: afterData.status }, { merge: true });
        console.log(`Synced status ${afterData.status} to auth_users for phone ${maskPhone(cleanedPhone)}`);
      } catch (err) {
        console.error(`Failed to sync status for phone ${maskPhone(afterData.phone)}:`, err);
      }
    }

    // Check if the status changed from something else TO "blocked"
    if (beforeData.status !== 'blocked' && afterData.status === 'blocked') {
      const phone = afterData.phone;
      const messageText = `⚠️ *Account Blocked Notice*\n\nYour data from Bharat Land Surveyors is going to be deleted in the next 7 days. Please back up your data for your future reference.\n\nభారత్ ల్యాండ్ సర్వేయర్స్ నుండి మీ డేటా రాబోయే 7 రోజుల్లో తొలగించబడుతుంది, కాబట్టి భవిష్యత్తు కోసం దయచేసి మీ డేటాను బ్యాకప్ చేసుకోండి.`;

      const promises = [];

      // 1. Create In-App Notification
      const notificationPromise = admin.firestore().collection('notifications').add({
        userId: userId,
        title: 'Account Blocked Notice / ఖాతా నిరోధించబడింది',
        message: messageText,
        type: 'account_blocked',
        read: false,
        is_read: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        created_at: admin.firestore.FieldValue.serverTimestamp(),
      });
      promises.push(notificationPromise);

      // 2. Send WhatsApp Message through the consent/template/idempotency service.
      // If no approved template is configured, the service safely skips WhatsApp.
      if (phone) {
        const whatsappPromise = sendAccountBlockedWhatsApp({
          db: admin.firestore(),
          userId,
          phone,
          eventId: context.eventId,
          userName: afterData.name,
        }).catch((err) => {
          console.error('[WA] Failed to send blocked notice:', err.message);
        });
        promises.push(whatsappPromise);

        // 3. Send Traditional SMS (Fast2SMS)
        const fast2smsApiKey = FAST2SMS_API_KEY.value();
        if (fast2smsApiKey) {
          const smsPromise = axios.post(
            'https://www.fast2sms.com/dev/bulkV2',
            {
              route: 'v3',
              sender_id: 'TXTIND',
              message: messageText,
              language: 'unicode',
              flash: 0,
              numbers: String(phone).replace(/\D/g, '').slice(-10)
            },
            {
              headers: {
                'authorization': fast2smsApiKey,
                'Content-Type': 'application/json'
              }
            }
          ).then(() => {
            console.log(`Blocked notice SMS sent to ${maskPhone(phone)}`);
          }).catch(err => {
            console.error('[SMS] Failed to send blocked notice:', err.response?.data || err.message);
          });
          
          promises.push(smsPromise);
        } else {
          console.error('Missing Fast2SMS API key for Blocked notice.');
        }
      }

      if (afterData.email) {
        const { sendEmail } = require('../email/sendEmail');
        const { accountBlockedTemplate } = require('../email/templates');
        const emailPromise = sendEmail(
          afterData.email,
          'Account Suspended - SurveyVault',
          accountBlockedTemplate('Your data from Bharat Land Surveyors is going to be deleted in the next 7 days.'),
          'account_blocked'
        );
        promises.push(emailPromise);
      }

      await Promise.all(promises);
    } 
    // Check if status changed from blocked/pending/new TO active or new (Activated/Approved)
    else if ((beforeData.status === 'blocked' || beforeData.status === 'pending') && (afterData.status === 'active' || afterData.status === 'new')) {
      const promises = [];
      
      // Send Account Activated / Approved email
      if (afterData.email) {
        const { sendEmail } = require('../email/sendEmail');
        
        // If it was blocked before, it's a reactivation
        if (beforeData.status === 'blocked') {
          const { accountActivatedTemplate } = require('../email/templates');
          const emailPromise = sendEmail(
            afterData.email,
            'Account Activated - SurveyVault',
            accountActivatedTemplate(),
            'account_activated'
          );
          promises.push(emailPromise);
        } else {
          // If it was pending/new, it's a registration approval
          const emailHtml = `
            <div style="font-family: Arial, sans-serif; padding: 20px;">
              <h2>Registration Approved!</h2>
              <p>Hello ${afterData.name || 'User'},</p>
              <p>Your registration for SurveyVault has been <strong>approved</strong> by our team.</p>
              <p>You can now log in to the application and access your dashboard.</p>
              <br/>
              <p>Thank you,<br/>Bharat Land Surveyors</p>
            </div>
          `;
          const emailPromise = admin.firestore().collection('mail').add({
            to: afterData.email,
            message: {
              subject: 'Registration Approved - SurveyVault',
              html: emailHtml
            },
            status: 'pending',
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          });
          promises.push(emailPromise);
        }
      }
      
      await Promise.all(promises);
    }

    // Check for "deleted" (Soft Delete)
    if (beforeData.status !== 'deleted' && afterData.status === 'deleted') {
      try {
        await admin.auth().updateUser(userId, { disabled: true });
        console.log(`Successfully disabled auth for deleted user: ${userId}`);
      } catch (err) {
        console.error(`Failed to disable auth for user ${userId}:`, err);
      }
    } else if (beforeData.status === 'deleted' && afterData.status !== 'deleted') {
      try {
        await admin.auth().updateUser(userId, { disabled: false });
        console.log(`Successfully re-enabled auth for restored user: ${userId}`);
      } catch (err) {
        console.error(`Failed to enable auth for user ${userId}:`, err);
      }
    }
  });
