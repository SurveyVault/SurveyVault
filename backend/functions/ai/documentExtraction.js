'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { GEMINI_API_KEY } = require('../secrets');

const MODEL = 'gemini-flash-latest';
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024;
const MAX_SPOKEN_TEXT_LENGTH = 2000;

const DOCUMENT_PROMPT = `
Analyze this land document (like a passbook, aadhaar, or survey form). It may contain English and Telugu text.
Extract the following details and return ONLY a strict JSON object (no markdown, no backticks).
If a field is not found or unreadable, return an empty string for it.

Expected JSON format:
{
  "name": "Full Name",
  "father_husband_name": "Father or Husband Name",
  "district": "District Name",
  "mandal": "Mandal Name",
  "village": "Village Name",
  "passbook_katha_number": "Passbook or Katha Number",
  "lpm_number": "LPM Number or Survey Number"
}
`;

function parseJsonResponse(text) {
  const jsonStr = String(text || '').replace(/```json/g, '').replace(/```/g, '').trim();
  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('AI response was not a JSON object.');
    }
    return parsed;
  } catch {
    throw new HttpsError('internal', 'AI returned an invalid response. Please try again.');
  }
}

function assertAuthenticated(request) {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'User must be authenticated.');
  }
}

function normalizeBase64Image(base64Image) {
  if (typeof base64Image !== 'string' || !base64Image.trim()) {
    throw new HttpsError('invalid-argument', 'base64Image is required.');
  }
  if (base64Image.length > MAX_IMAGE_BASE64_LENGTH) {
    throw new HttpsError('invalid-argument', 'Image is too large.');
  }
  const data = base64Image.includes(',') ? base64Image.split(',').pop() : base64Image;
  if (!data || !/^[A-Za-z0-9+/=\s]+$/.test(data)) {
    throw new HttpsError('invalid-argument', 'base64Image is not valid base64.');
  }
  return data.replace(/\s+/g, '');
}

function getModel(apiKey) {
  if (!apiKey) {
    throw new HttpsError('failed-precondition', 'Gemini API is not configured.');
  }
  return new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: MODEL });
}

async function extractDocumentDetailsHandler(request) {
  assertAuthenticated(request);
  const { base64Image, mimeType } = request.data || {};
  if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
    throw new HttpsError('invalid-argument', 'Unsupported image type.');
  }

  const model = getModel(GEMINI_API_KEY.value());
  try {
    const result = await model.generateContent([
      DOCUMENT_PROMPT,
      {
        inlineData: {
          data: normalizeBase64Image(base64Image),
          mimeType,
        },
      },
    ]);
    return parseJsonResponse(result.response.text());
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error('[AI] Document extraction failed:', error.message);
    throw new HttpsError('internal', 'AI could not read this document. Please try a clearer image.');
  }
}

async function extractTextDetailsHandler(request) {
  assertAuthenticated(request);
  const { spokenText } = request.data || {};
  if (typeof spokenText !== 'string' || !spokenText.trim()) {
    throw new HttpsError('invalid-argument', 'spokenText is required.');
  }
  if (spokenText.length > MAX_SPOKEN_TEXT_LENGTH) {
    throw new HttpsError('invalid-argument', 'spokenText is too long.');
  }

  const model = getModel(GEMINI_API_KEY.value());
  const prompt = `
You are an AI assistant helping a farmer fill out a land survey form.
The farmer spoke the following sentence (usually in Telugu or Tanglish):
"${spokenText}"

Translate it to English and extract the following details. Return ONLY a strict JSON object.
If a field is not mentioned, return an empty string for it.

Expected JSON format:
{
  "name": "Full Name",
  "father_husband_name": "Father or Husband Name",
  "district": "District Name",
  "mandal": "Mandal Name",
  "village": "Village Name",
  "passbook_katha_number": "Passbook or Katha Number",
  "lpm_number": "LPM Number or Survey Number"
}
`;

  try {
    const result = await model.generateContent(prompt);
    return parseJsonResponse(result.response.text());
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error('[AI] Text extraction failed:', error.message);
    throw new HttpsError('internal', 'AI could not understand this text. Please try again.');
  }
}

exports.extractDocumentDetails = onCall({
  region: 'asia-south1',
  secrets: [GEMINI_API_KEY],
  timeoutSeconds: 120,
  memory: '512MiB',
}, extractDocumentDetailsHandler);

exports.extractTextDetails = onCall({
  region: 'asia-south1',
  secrets: [GEMINI_API_KEY],
  timeoutSeconds: 60,
  memory: '256MiB',
}, extractTextDetailsHandler);

exports._extractDocumentDetailsHandler = extractDocumentDetailsHandler;
exports._extractTextDetailsHandler = extractTextDetailsHandler;
exports._parseJsonResponse = parseJsonResponse;
