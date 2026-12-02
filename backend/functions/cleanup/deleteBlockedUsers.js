const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { EMAIL_SECRETS } = require('../secrets');
const { sendEmail } = require('../email/sendEmail');
const { accountBlockedTemplate } = require('../email/templates');

const storage = admin.storage();
const auth    = admin.auth();

/**
 * deleteBlockedUsers – Scheduled Cloud Function (runs every 24 hours)
 *
 * Processes blocked users based on days since they were blocked:
 * - Day 3: Reminder Notification/Email (4 days left)
 * - Day 6: Final Warning Notification/Email (1 day left)
 * - Day 7: Complete User Wipe
 */
exports.deleteBlockedUsers = functions
  .runWith({ secrets: EMAIL_SECRETS })
  .pubsub
  .schedule('every 24 hours')
  .onRun(async (_context) => {
    const usersRef = admin.firestore().collection('users');
    const snapshot = await usersRef.where('status', '==', 'blocked').get();

    if (snapshot.empty) {
      console.log('No blocked users found. Skip cleanup.');
      return null;
    }

    const now = new Date();
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    let deletedCount = 0;
    let warnedCount = 0;

    for (const userDoc of snapshot.docs) {
      const userData = userDoc.data();
      const uid = userDoc.id;

      if (!userData.blocked_at) continue;

      const blockedDate = new Date(userData.blocked_at);
      const daysBlocked = Math.floor((now - blockedDate) / MS_PER_DAY);

      // Helper function to send notification & email
      const sendWarning = async (daysLeft) => {
        const messageText = `⚠️ *Final Warning*\n\nYour data from Bharat Land Surveyors is going to be deleted in ${daysLeft} day(s). Please back up your data immediately.`;
        
        try {
          await admin.firestore().collection('notifications').add({
            userId: uid,
            title: 'Action Required: Data Deletion Pending',
            message: messageText,
            type: 'account_blocked_warning',
            read: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          });

          if (userData.email) {
            await sendEmail(
              userData.email,
              'Urgent: Account Deletion Pending - SurveyVault',
              accountBlockedTemplate(`Your data from Bharat Land Surveyors is going to be deleted in ${daysLeft} day(s). Please back up your data immediately.`),
              'account_blocked_warning'
            );
          }
          console.log(`[${uid}] Sent ${daysLeft}-day warning.`);
        } catch (e) {
          console.error(`[${uid}] Failed to send warning:`, e);
        }
      };

      if (daysBlocked === 3 && !userData.day_3_warning_sent) {
        await sendWarning(4);
        await userDoc.ref.update({ day_3_warning_sent: true });
        warnedCount++;
      } else if (daysBlocked === 6 && !userData.day_6_warning_sent) {
        await sendWarning(1);
        await userDoc.ref.update({ day_6_warning_sent: true });
        warnedCount++;
      } else if (daysBlocked >= 7) {
        console.log(`Initiating full wipe for blocked user: ${uid}`);

        try {
          const deleteQuery = async (q) => {
            const snap = await q.get();
            if (snap.empty) return;
            const batch = admin.firestore().batch();
            snap.docs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
          };

          // 1. Delete Firebase Auth account
          try {
            await auth.deleteUser(uid);
            console.log(`[${uid}] Auth account deleted.`);
          } catch (e) {
            console.warn(`[${uid}] Auth delete warning:`, e.message);
          }

          // 2-6. Delete Firestore sub-documents
          await deleteQuery(admin.firestore().collection('files').where('client_id', '==', uid));
          await deleteQuery(admin.firestore().collection('invoices').where('client_id', '==', uid));
          await deleteQuery(admin.firestore().collection('notifications').where('userId', '==', uid));
          await deleteQuery(admin.firestore().collection('service_requests').where('client_id', '==', uid));
          await deleteQuery(admin.firestore().collection('activity_logs').where('user_id', '==', uid));

          // 7. Delete the user document itself
          await userDoc.ref.delete();
          console.log(`[${uid}] User Firestore document deleted.`);

          // 8. Delete all Storage files
          const bucket = storage.bucket();
          await bucket.deleteFiles({ prefix: `clients/${uid}/` });
          console.log(`[${uid}] Storage files deleted.`);

          deletedCount++;
          console.log(`✅ Successfully wiped blocked user: ${uid}`);
        } catch (error) {
          console.error(`❌ Failed to fully delete user ${uid}:`, error);
        }
      }
    }

    console.log(`Cleanup run complete. Warned ${warnedCount} users. Deleted ${deletedCount} users.`);
    return null;
  });