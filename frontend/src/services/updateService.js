import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';

const SETTINGS_COLLECTION = 'settings';
const GLOBAL_UPDATES_DOC = 'globalUpdates';

export const getGlobalUpdates = async () => {
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, GLOBAL_UPDATES_DOC);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data().text;
    }
    return '';
  } catch (error) {
    console.error("Error getting global updates:", error);
    return '';
  }
};

export const setGlobalUpdates = async (text) => {
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, GLOBAL_UPDATES_DOC);
    await setDoc(docRef, { text, updatedAt: new Date().toISOString() });
    return true;
  } catch (error) {
    console.error("Error setting global updates:", error);
    throw error;
  }
};

export const subscribeToGlobalUpdates = (callback) => {
  const docRef = doc(db, SETTINGS_COLLECTION, GLOBAL_UPDATES_DOC);
  return onSnapshot(docRef, (docSnap) => {
    if (docSnap.exists()) {
      callback(docSnap.data().text);
    } else {
      callback('');
    }
  }, (error) => {
    console.error("Error subscribing to global updates:", error);
  });
};
