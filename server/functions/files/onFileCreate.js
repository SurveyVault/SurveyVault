const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { notify } = require('../utils/notify');
const { filesAddedTemplate } = require('../email/templates');


exports.onFileCreate = functions.firestore
  .document('files/{fileId}')
  .onCreate(async (snap, context) => {
    const fileData = snap.data();
    
    // Only send email if admin/subadmin uploaded it
    if (fileData.uploaded_by !== 'admin' && fileData.uploadedBy !== 'admin' && 
        fileData.uploaded_by !== 'subadmin' && fileData.uploadedBy !== 'subadmin') {
      return null;
    }

    try {
      const userDoc = await admin.firestore().collection('users').doc(fileData.client_id).get();
      if (!userDoc.exists) return null;
      
      const requestNumber = fileData.request_number || 'General';

      const db = admin.firestore();
      await notify(db, {
        userIds: [fileData.client_id],
        title: `New Document Available`,
        message: `A new document has been uploaded to your vault.`,
        type: 'files_added',
        link: '/vault',
        sendEmail: true,
        htmlContent: filesAddedTemplate(requestNumber, 1)
      });
      
      return null;
    } catch (error) {
      console.error('Error sending file added notification:', error);
      return null;
    }
  });
