const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify, notifyAdmins } = require('../utils/notify');

// Run every day at 8:00 AM IST
exports.scheduleReminders = functions.region('asia-south1').pubsub
  .schedule('0 8 * * *')
  .timeZone('Asia/Kolkata')
  .onRun(async (context) => {
    const db = admin.firestore();
    
    const today = new Date();
    const tYear = today.getFullYear();
    const tMonth = String(today.getMonth() + 1).padStart(2, '0');
    const tDay = String(today.getDate()).padStart(2, '0');
    const todayString = `${tYear}-${tMonth}-${tDay}`;

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const year = tomorrow.getFullYear();
    const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const day = String(tomorrow.getDate()).padStart(2, '0');
    const tomorrowString = `${year}-${month}-${day}`;

    const processDate = async (dateStr, isToday) => {
      const startStr = `${dateStr}T00:00`;
      const endStr = `${dateStr}T23:59`;
      
      try {
        const requestsSnap = await db.collection('service_requests')
          .where('expected_completion_date', '>=', startStr)
          .where('expected_completion_date', '<=', endStr)
          .get();

        if (requestsSnap.empty) {
          console.log(`No service request schedules for ${dateStr}.`);
          return 0;
        }

        let count = 0;
        for (const docSnap of requestsSnap.docs) {
          const req = docSnap.data();
          const scheduledTimeStr = req.expected_completion_date;
          // Parse time out of YYYY-MM-DDTHH:mm
          let displayTime = '';
          if (scheduledTimeStr && scheduledTimeStr.includes('T')) {
            const timePart = scheduledTimeStr.split('T')[1];
            // Format HH:mm to 12-hour format
            if (timePart) {
              const [h, m] = timePart.split(':');
              const hNum = parseInt(h, 10);
              const ampm = hNum >= 12 ? 'PM' : 'AM';
              const h12 = hNum % 12 || 12;
              displayTime = ` at ${h12}:${m} ${ampm}`;
            }
          }
          
          const clientId = req.client_id || req.userId || req.user_id;
          const dayText = isToday ? 'TODAY' : 'tomorrow';
          
          // Client Notification
          if (clientId) {
            await notify(db, {
              userIds: clientId,
              title: isToday ? 'Service Scheduled For Today' : 'Upcoming Service Reminder',
              message: `Your service request is scheduled for ${dayText}${displayTime}.`,
              type: 'schedule_reminder',
              link: '/client/dashboard', // or requests
              sendEmail: true
            });
          }

          // Admin Notification
          const adminParams = {
            title: isToday ? 'Service Scheduled For Today' : 'Upcoming Schedule Reminder',
            message: `Service request for ${req.clientName || req.client_name || 'Client'} is scheduled for ${dayText}${displayTime}.`,
            type: 'schedule_reminder',
            link: '/admin/requests',
            sendEmail: true
          };
          
          if (req.assigned_subadmin_id) {
            await notify(db, {
              ...adminParams,
              userIds: req.assigned_subadmin_id
            });
          } else {
            await notifyAdmins(db, adminParams);
          }
          count++;
        }
        return count;
      } catch (err) {
        console.error(`Error processing ${dateStr}:`, err);
        return 0;
      }
    };

    let totalCount = 0;
    totalCount += await processDate(tomorrowString, false);
    totalCount += await processDate(todayString, true);

    // Check personal events in admin_schedule
    try {
      const adminScheduleDoc = await db.collection('settings').doc('admin_schedule').get();
      if (adminScheduleDoc.exists) {
        const scheduleData = adminScheduleDoc.data();
        const personalEvents = scheduleData.personal_events || [];
        
        const tomorrowsEvents = personalEvents.filter(ev => ev.date === tomorrowString);
        for (const ev of tomorrowsEvents) {
          await notifyAdmins(db, {
            title: 'Upcoming Personal Event',
            message: `You have a personal event scheduled for tomorrow: ${ev.title}${ev.description ? ` - ${ev.description}` : ''}.`,
            type: 'schedule_reminder',
            link: '/admin/schedule',
            sendEmail: true
          });
          totalCount++;
        }

        const todaysEvents = personalEvents.filter(ev => ev.date === todayString);
        for (const ev of todaysEvents) {
          await notifyAdmins(db, {
            title: 'Personal Event Today',
            message: `You have a personal event scheduled for TODAY: ${ev.title}${ev.description ? ` - ${ev.description}` : ''}.`,
            type: 'schedule_reminder',
            link: '/admin/schedule',
            sendEmail: true
          });
          totalCount++;
        }
      }
    } catch (err) {
      console.error('Error processing admin_schedule:', err);
    }

    console.log(`Created ${totalCount} schedule reminders.`);
    return null;
  });
