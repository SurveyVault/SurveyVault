const functions = require('firebase-functions');
const admin = require('firebase-admin');
const axios = require('axios');

const { notifyAdmins } = require('../utils/notify');

const db = admin.firestore();

exports.onUserCreate = functions.firestore
  .document('users/{userId}')
  .onCreate(async (snap, context) => {
    const userData = snap.data();
    
    if (userData.email) {
      const token = functions.config().sender?.api_key || process.env.VITE_SENDER_API_KEY || process.env.SENDER_API_KEY;
      if (!token) {
        console.error('Missing SENDER_API_KEY');
      } else {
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
    }

    // --- Admin Notifications for New Registration ---
    const userName = userData.name || 'Unknown User';
    const userPhone = userData.phone || 'Unknown Phone';

    try {
      await notifyAdmins(db, {
        title: 'New Registration Alert',
        message: `${userName} (+91 ${userPhone}) has registered and is pending approval.`,
        type: 'new_registration',
        link: '/admin/clients'
      });
      console.log('Admin notifications (Push + Email) queued via notify helper.');
    } catch (err) {
      console.error('Error creating admin notification:', err);
    }
  });
