const admin = require('firebase-admin');

/**
 * Dispatches a notification to multiple channels (In-App, Push, Email).
 * 
 * @param {Object} db - Firestore database instance
 * @param {Object} params
 * @param {string|string[]} params.userIds - Single UID or array of UIDs to notify
 * @param {string} params.title - Notification title
 * @param {string} params.message - Notification body
 * @param {string} params.type - Category of notification (e.g., 'payment', 'system', 'request')
 * @param {string} params.link - Deep link URL for in-app click
 * @param {boolean} params.sendEmail - Whether to trigger an email as well
 * @param {boolean} params.isAdmin - If true, treats the recipients as admins (forces email delivery regardless of type)
 * @param {string} [params.htmlContent] - Optional custom HTML for the email
 */
async function notify(db, {
  userIds,
  title,
  message,
  type = 'general',
  link = '/',
  sendEmail = false,
  isAdmin = false,
  htmlContent = null
}) {
  const users = Array.isArray(userIds) ? userIds : [userIds];
  const batch = db.batch();
  const now = admin.firestore.FieldValue.serverTimestamp();
  
  for (const uid of users) {
    if (!uid) continue;

    // 1. In-App Notification (also triggers Push via onNotificationCreate)
    const notifRef = db.collection('notifications').doc();
    batch.set(notifRef, {
      userId: uid,
      title,
      message,
      type,
      link,
      read: false,
      created_at: Date.now()
    });

    // 2. Email Notification
    // Admins get everything. Clients only get major updates (determined by sendEmail flag passed by caller)
    if (isAdmin || sendEmail) {
      const userSnap = await db.collection('users').doc(uid).get();
      if (userSnap.exists) {
        const userData = userSnap.data();
        if (userData.email) {
          const mailRef = db.collection('mail').doc();
          const finalHtml = htmlContent || `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
              <h2 style="color: #f59e0b;">${title}</h2>
              <p>${message}</p>
              <a href="https://thesurveyvault.com${link}" style="display: inline-block; padding: 10px 20px; background-color: #f59e0b; color: #fff; text-decoration: none; border-radius: 5px; margin-top: 20px;">View Details</a>
            </div>
          `;
          
          batch.set(mailRef, {
            to: userData.email,
            message: {
              subject: title,
              html: finalHtml
            },
            created_at: now
          });
        }
      }
    }
  }

  await batch.commit();
}

/**
 * Helper to notify all active admins.
 */
async function notifyAdmins(db, params) {
  const adminsSnap = await db.collection('users')
    .where('role', 'in', ['admin', 'subadmin'])
    .get();
  
  const adminIds = adminsSnap.docs.map(d => d.id);
  if (adminIds.length > 0) {
    await notify(db, {
      ...params,
      userIds: adminIds,
      isAdmin: true // Ensure emails always send to admins
    });
  }
}

module.exports = {
  notify,
  notifyAdmins
};
