import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

function normalizeError(error) {
  const msg = error?.message || 'Unknown error occurred.';
  return new Error(`AI Error: ${msg}`);
}

export async function extractDocumentDetails(base64Image, mimeType) {
  try {
    const callable = httpsCallable(functions, 'extractDocumentDetails', {
      timeout: 120000,
    });
    const result = await callable({ base64Image, mimeType });
    return result.data;
  } catch (error) {
    console.error('Error in AI extraction:', error);
    throw normalizeError(error);
  }
}

export async function extractTextDetails(spokenText) {
  try {
    const callable = httpsCallable(functions, 'extractTextDetails', {
      timeout: 60000,
    });
    const result = await callable({ spokenText });
    return result.data;
  } catch (error) {
    console.error('Error in AI text extraction:', error);
    throw normalizeError(error);
  }
}
