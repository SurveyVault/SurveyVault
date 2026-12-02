const admin = require('firebase-admin');

const MONTHLY_QUOTA = 3000;
const WARNING_THRESHOLD = 0.8; // 80%

exports.checkAndLogQuota = async () => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    // Count emails sent this month
    const snapshot = await admin.firestore().collection('email_logs')
      .where('sent_at', '>=', admin.firestore.Timestamp.fromDate(startOfMonth))
      .count()
      .get();
      
    const count = snapshot.data().count;
    
    if (count >= MONTHLY_QUOTA * WARNING_THRESHOLD) {
      // Check if we already warned this month to prevent spam
      const warningRef = admin.firestore().collection('settings').doc('email_quota_warning');
      const warningDoc = await warningRef.get();
      
      const lastWarnedMonth = warningDoc.exists ? warningDoc.data().month : -1;
      
      if (lastWarnedMonth !== now.getMonth()) {
        // Send admin notification
        await admin.firestore().collection('notifications').add({
          title: 'Email Quota Warning',
          message: `Maileroo email usage has reached ${count} emails this month (limit: ${MONTHLY_QUOTA}). Please upgrade plan if necessary.`,
          type: 'admin_alert',
          read: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          userId: 'admin' // Or broadcast to admins
        });
        
        // Mark as warned for this month
        await warningRef.set({ month: now.getMonth(), count, warnedAt: admin.firestore.FieldValue.serverTimestamp() });
      }
    }
    
    return { count, quota: MONTHLY_QUOTA };
  } catch (err) {
    console.error('Error checking quota:', err);
    return null;
  }
};
