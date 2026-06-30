import { GoogleGenerativeAI } from '@google/generative-ai';

// Initialize the Gemini API client
const genAI = new GoogleGenerativeAI(import.meta.env.VITE_GEMINI_API_KEY || '');

export async function extractDocumentDetails(base64Image, mimeType) {
  if (!import.meta.env.VITE_GEMINI_API_KEY) {
    throw new Error('Gemini API key is missing. Please add VITE_GEMINI_API_KEY to your .env.local file.');
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-flash-latest' });

  const prompt = `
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

  const imageParts = [
    {
      inlineData: {
        data: base64Image.split(',')[1], // Remove the "data:image/jpeg;base64," prefix
        mimeType
      }
    }
  ];

  try {
    const result = await model.generateContent([prompt, ...imageParts]);
    const response = await result.response;
    const text = response.text();
    
    // Clean up potential markdown formatting (e.g. ```json ... ```)
    const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error('Error in AI extraction:', error);
    const msg = error?.message || 'Unknown error occurred.';
    throw new Error(`AI Error: ${msg}`);
  }
}

export async function extractTextDetails(spokenText) {
  if (!import.meta.env.VITE_GEMINI_API_KEY) {
    throw new Error('Gemini API key is missing. Please add VITE_GEMINI_API_KEY to your .env.local file.');
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-flash-latest' });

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
    const response = await result.response;
    const text = response.text();
    
    const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error('Error in AI text extraction:', error);
    const msg = error?.message || 'Unknown error occurred.';
    throw new Error(`AI Error: ${msg}`);
  }
}
