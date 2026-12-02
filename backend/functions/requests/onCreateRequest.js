const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notifyAdmins } = require('../utils/notify');

// Ensure admin is initialized only if it hasn't been already
if (!admin.apps.length) {
  admin.initializeApp();
}


exports.onCreateRequest = functions.firestore
  .document('service_requests/{requestId}')
  .onCreate(async (snap, context) => {
    const requestData = snap.data();
    const requestId = context.params.requestId;

    console.log(`New service request created: ${requestId}`, requestData);

    try {
      const db = admin.firestore();
      await notifyAdmins(db, {
        title: 'New Service Request',
        message: `Client ${requestData.client_name} requested: ${requestData.service_type}`,
        type: 'service_request',
        link: '/admin/requests'
      });
      console.log('Admin notifications created successfully.');
      return null;
    } catch (error) {
      console.error('Error creating notification on new service request:', error);
      return null;
    }
  });
