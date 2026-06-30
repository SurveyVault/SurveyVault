import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

export async function bulkCreateSubAdminsViaExcel(subAdmins) {
  try {
    const bulkCreate = httpsCallable(functions, 'bulkCreateSubAdmins');
    const result = await bulkCreate({ subAdmins });
    return result.data;
  } catch (error) {
    console.error('Error in bulkCreateSubAdminsViaExcel:', error);
    throw error;
  }
}
