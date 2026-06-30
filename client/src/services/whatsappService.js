import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

export async function sendWhatsApp(phone, message) {
  try {
    const sendMsg = httpsCallable(functions, 'sendWhatsAppMessage');
    const res = await sendMsg({ phone, message });
    return res.data;
  } catch (error) {
    console.error('Error in sendWhatsApp service:', error);
    throw error;
  }
}
