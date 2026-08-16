const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify, notifyAdmins } = require('../utils/notify');

// Run every day at 8:00 AM IST
exports.scheduleReminders = functions.region('asia-south1').pubsub
  .schedule('0 8 * * *')
  .timeZone('Asia/Kolkata')
  .onRun(async (context) => {
    const db = admin.firestore();
    
    // Calculate tomorrow's date string in YYYY-MM-DD
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const year = tomorrow.getFullYear();
    const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const day = String(tomorrow.getDate()).padStart(2, '0');
    const tomorrowString = `${year}-${month}-${day}`;

    try {
      const requestsSnap = await db.collection('service_requests')
        .where('expected_completion_date', '==', tomorrowString)
        .get();

      if (requestsSnap.empty) {
        console.log(`No schedules for tomorrow (${tomorrowString}).`);
        return null;
      }

      let count = 0;

      for (const docSnap of requestsSnap.docs) {
        const req = docSnap.data();
        
        const notificationParams = {
          title: 'Upcoming Schedule Reminder',
          message: `Service request for ${req.clientName || req.client_name || 'Client'} is scheduled for tomorrow (${tomorrowString}).`,
          type: 'schedule_reminder',
          link: '/admin/requests',
          sendEmail: true
        };
        
        if (req.assigned_subadmin_id) {
          await notify(db, {
            ...notificationParams,
            userIds: req.assigned_subadmin_id
          });
        } else {
          await notifyAdmins(db, notificationParams);
        }
        count++;
      }

      console.log(`Created ${count} schedule reminders for ${tomorrowString}.`);
      return null;
    } catch (err) {
      console.error('Error creating schedule reminders:', err);
      return null;
    }
  });
