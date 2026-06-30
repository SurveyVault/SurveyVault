const functions = require('firebase-functions');
const admin = require('firebase-admin');

// Ensure admin is initialized only if it hasn't been already
if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

exports.onCreateRequest = functions.firestore
  .document('service_requests/{requestId}')
  .onCreate(async (snap, context) => {
    const requestData = snap.data();
    const requestId = context.params.requestId;

    console.log(`New service request created: ${requestId}`, requestData);

    try {
      // Create a notification for admins
      const notificationsRef = db.collection('notifications');
      
      // Get all admin users
      const usersRef = db.collection('users');
      const adminSnapshot = await usersRef.where('role', '==', 'admin').get();

      if (adminSnapshot.empty) {
        console.log('No admins found to notify.');
        return null;
      }

      const batch = db.batch();

      adminSnapshot.forEach((adminDoc) => {
        const notifRef = notificationsRef.doc();
        batch.set(notifRef, {
          userId: adminDoc.id,
          title: 'New Service Request',
          message: `Client ${requestData.client_name} requested: ${requestData.service_type}`,
          type: 'service_request',
          read: false,
          link: '/admin/requests',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      });

      await batch.commit();
      console.log('Admin notifications created successfully.');
      return null;
    } catch (error) {
      console.error('Error creating notification on new service request:', error);
      return null;
    }
  });
