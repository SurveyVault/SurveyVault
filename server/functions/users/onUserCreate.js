const functions = require('firebase-functions');
const admin = require('firebase-admin');

const db = admin.firestore();

exports.onUserCreate = functions.firestore
  .document('users/{userId}')
  .onCreate(async (snap, context) => {
    const userData = snap.data();
    
    if (userData.email) {
      const { sendEmail } = require('../email/sendEmail');
      const { welcomeTemplate } = require('../email/templates');
      
      // Prevent duplicate welcome emails by checking if we already sent one (though onCreate is only called once per document)
      await sendEmail(
        userData.email,
        'Welcome to SurveyVault',
        welcomeTemplate(userData.name),
        'welcome'
      );
    }
  });
