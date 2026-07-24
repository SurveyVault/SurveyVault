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
    const adminPhone = '9494466849';
    const adminUid = `phone_${adminPhone}`;
    const adminEmail = 'gademahendrababu@gmail.com';
    const userName = userData.name || 'Unknown User';
    const userPhone = userData.phone || 'Unknown Phone';

    // 1. Send In-App / Push Notification to Admin
    try {
      await db.collection('notifications').add({
        userId: adminUid,
        title: 'New Registration Alert',
        message: `${userName} (${userPhone}) has registered and is pending approval.`,
        type: 'new_registration',
        read: false,
        is_read: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        created_at: admin.firestore.FieldValue.serverTimestamp(),
        link: '/admin/clients'
      });
      console.log('Admin push notification queued.');
    } catch (err) {
      console.error('Error creating admin notification:', err);
    }

    // 2. Send Email Notification to Admin via 'mail' collection
    try {
      const emailHtml = `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2>New Registration Pending Approval</h2>
          <p>A new user has registered on SurveyVault and is waiting for approval.</p>
          <ul>
            <li><strong>Name:</strong> ${userName}</li>
            <li><strong>Phone:</strong> ${userPhone}</li>
            <li><strong>Email:</strong> ${userData.email || 'N/A'}</li>
          </ul>
          <p>Please log in to the admin dashboard to review and approve the user.</p>
        </div>
      `;
      
      await db.collection('mail').add({
        to: adminEmail,
        message: {
          subject: 'New Registration Pending Approval - SurveyVault',
          html: emailHtml
        },
        status: 'pending',
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log('Admin email notification queued.');
    } catch (err) {
      console.error('Error creating admin email:', err);
    }
  });
