const functions = require('firebase-functions');
const admin = require('firebase-admin');

const db = admin.firestore();

exports.onFileCreate = functions.firestore
  .document('files/{fileId}')
  .onCreate(async (snap, context) => {
    const fileData = snap.data();
    
    // Only send email if admin uploaded it (so we don't email clients when they upload their own files)
    if (fileData.uploaded_by !== 'admin' && fileData.uploadedBy !== 'admin') {
      return null;
    }

    try {
      const userDoc = await db.collection('users').doc(fileData.client_id).get();
      if (!userDoc.exists) return null;
      
      const userData = userDoc.data();
      if (!userData.email) return null;

      const { sendEmail } = require('../email/sendEmail');
      const { filesAddedTemplate } = require('../email/templates');

      await sendEmail(
        userData.email,
        `New Document Available - SurveyVault`,
        filesAddedTemplate(fileData.request_number || 'General', 1),
        'files_added'
      );
      
      return null;
    } catch (error) {
      console.error('Error sending file added email:', error);
      return null;
    }
  });
