/**
 * Email Service
 * Handles transactional emails via Sender.net.
 */
import axios from 'axios';

/**
 * Send a welcome email to a new user.
 */
export const sendWelcomeEmail = async (email, name) => {
  if (!email) return;

  const token = import.meta.env.VITE_SENDER_API_KEY;
  if (!token) {
    console.error('[EmailService] Missing VITE_SENDER_API_KEY in environment.');
    return;
  }

  const url = 'https://api.sender.net/v2/message/aK6M6R/send';
  
  const data = JSON.stringify({
    recipient_email: email,
    // Add personalization if the template supports it
  });

  const config = {
    method: 'post',
    url,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    data
  };

  try {
    const response = await axios(config);
    console.log('[EmailService] Welcome email sent successfully:', response.data);
  } catch (error) {
    console.error('[EmailService] Failed to send welcome email:', error.response?.data || error.message);
  }
};
