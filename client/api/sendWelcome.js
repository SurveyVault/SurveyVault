import axios from 'axios';

export default async function handler(req, res) {
  // CORS setup
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { email, name } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  // Use the API key from environment variables
  // Vercel handles server-side env vars securely
  const token = process.env.VITE_SENDER_API_KEY || process.env.SENDER_API_KEY;

  if (!token) {
    console.error('[API] Missing Sender.net API Key');
    return res.status(500).json({ error: 'Server misconfiguration: Missing API Key' });
  }

  try {
    const response = await axios.post(
      'https://api.sender.net/v2/message/aK6M6R/send',
      { recipient_email: email },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      }
    );

    return res.status(200).json({ success: true, data: response.data });
  } catch (error) {
    console.error('[API] Sender.net error:', error.response?.data || error.message);
    return res.status(error.response?.status || 500).json({
      error: 'Failed to send email via Sender.net',
      details: error.response?.data || error.message
    });
  }
}
