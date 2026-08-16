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

  try {
    // Call the Vercel serverless function instead of Sender.net directly to avoid CORS issues
    const response = await axios.post('/api/sendWelcome', {
      email,
      name
    });
    console.log('[EmailService] Welcome email sent successfully:', response.data);
  } catch (error) {
    console.error('[EmailService] Failed to send welcome email:', error.response?.data || error.message);
  }
};

/**
 * Send an email notifying the client that their service request is scheduled.
 */
export const sendScheduleEmail = async (email, name, date, serviceName) => {
  if (!email) return;

  try {
    const response = await axios.post('/api/sendSchedule', {
      email,
      name,
      date,
      serviceName
    });
    console.log('[EmailService] Schedule email sent successfully:', response.data);
  } catch (error) {
    console.error('[EmailService] Failed to send schedule email:', error.response?.data || error.message);
  }
};
