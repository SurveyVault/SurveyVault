const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');

const db = admin.firestore();

exports.onUserCreate = functions.firestore
  .document('users/{userId}')
  .onCreate(async (snap, context) => {
    const userData = snap.data();
    
    if (userData.email) {
      const token = functions.config().sender?.api_key || process.env.VITE_SENDER_API_KEY || process.env.SENDER_API_KEY;
      if (!token) {
        console.error('Missing SENDER_API_KEY');
        return;
      }

      try {
        await axios.post(
          'https://api.sender.net/v2/message/aK6M6R/send',
          { 
            recipient_email: userData.email,
            recipient_name: userData.name || '',
            variables: {
              name: userData.name || ''
            }
          },
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          }
        );
        console.log(`Welcome email triggered via Sender template for ${userData.email}`);
      } catch (err) {
        console.error('Error sending welcome template:', err.response?.data || err.message);
      }
    }
  });
