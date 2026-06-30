const functions = require('firebase-functions');
const axios = require('axios');
const admin = require('firebase-admin');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || 'MISSING_KEY');

// Verify Token for Meta Webhook Registration
const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'BVS_SURVEY_123';

exports.whatsappWebhook = functions.https.onRequest(async (req, res) => {
  // 1. Meta Webhook Verification (GET Request)
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('WEBHOOK_VERIFIED');
      return res.status(200).send(challenge);
    } else {
      return res.sendStatus(403);
    }
  }

  // 2. Incoming WhatsApp Message (POST Request)
  if (req.method === 'POST') {
    try {
      const body = req.body;
      
      // Validate structure
      if (body.object !== 'whatsapp_business_account') {
        return res.sendStatus(404);
      }

      const entry = body.entry?.[0];
      const changes = entry?.changes?.[0];
      const value = changes?.value;
      const message = value?.messages?.[0];

      if (!message || message.type !== 'text') {
        // Not a text message, ignore
        return res.sendStatus(200);
      }

      const phone = message.from; // Sender's phone number
      const incomingText = message.text.body;

      console.log(`Received message from ${phone}: ${incomingText}`);

      // 3. Process with Gemini AI
      const model = genAI.getGenerativeModel({ model: 'gemini-flash-latest' });
      const prompt = `
        You are a customer support bot for 'Bharat Land Surveyours'.
        A user has sent this message on WhatsApp: "${incomingText}"
        Reply politely in English or Telugu (match their language). 
        Help them understand land survey services. If they want to book, tell them they can easily book through our web dashboard or you can collect their details (Name, Village, District) right here.
        Keep your response short and conversational (WhatsApp style).
      `;

      const result = await model.generateContent(prompt);
      const aiResponse = await result.response.text();

      // 4. Send Reply via WhatsApp API
      const WHATSAPP_API_TOKEN = process.env.WHATSAPP_API_TOKEN;
      const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

      if (WHATSAPP_API_TOKEN && PHONE_NUMBER_ID) {
        await axios.post(
          `https://graph.facebook.com/v17.0/${PHONE_NUMBER_ID}/messages`,
          {
            messaging_product: 'whatsapp',
            to: phone,
            type: 'text',
            text: { body: aiResponse }
          },
          {
            headers: {
              'Authorization': `Bearer ${WHATSAPP_API_TOKEN}`,
              'Content-Type': 'application/json'
            }
          }
        );
      } else {
        console.warn('WhatsApp API credentials missing. AI generated response but cannot send: ', aiResponse);
      }

      return res.sendStatus(200);

    } catch (error) {
      console.error('Webhook Error:', error);
      return res.sendStatus(500);
    }
  }
});
