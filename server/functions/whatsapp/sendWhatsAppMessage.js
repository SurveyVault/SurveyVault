const { onCall, HttpsError } = require('firebase-functions/v2/https');
const axios = require('axios');

exports.sendWhatsAppMessage = onCall({ region: 'asia-south1' }, async (request) => {
  const { auth, data } = request;
  // Enforce authentication
  if (!auth) {
    throw new HttpsError('unauthenticated', 'User must be authenticated.');
  }

  // Only admins can trigger this (assuming role check if necessary, or context check)
  // For simplicity, we assume the frontend only shows the Kanban to valid admins.
  
  const { phone, message } = data;
  if (!phone || !message) {
    throw new HttpsError('invalid-argument', 'Phone and message are required.');
  }

  const WHATSAPP_API_TOKEN = process.env.WHATSAPP_API_TOKEN;
  const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!WHATSAPP_API_TOKEN || !PHONE_NUMBER_ID) {
    console.error('Missing WhatsApp API credentials.');
    throw new HttpsError('failed-precondition', 'WhatsApp API is not configured.');
  }

  // Ensure phone has country code (rudimentary check for India)
  const phoneFormatted = String(phone).startsWith('91') ? String(phone) : `91${phone}`;

  try {
    const response = await axios.post(
      `https://graph.facebook.com/v17.0/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to: phoneFormatted,
        type: 'text',
        text: { body: message }
      },
      {
        headers: {
          'Authorization': `Bearer ${WHATSAPP_API_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log(`WhatsApp message sent to ${phoneFormatted}`);
    return { success: true, messageId: response.data.messages?.[0]?.id };
  } catch (error) {
    console.error('Error sending WhatsApp message:', error.response?.data || error.message);
    throw new HttpsError('internal', 'Failed to send WhatsApp message.');
  }
});
