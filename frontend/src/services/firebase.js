import { initializeApp } from 'firebase/app';
import { initializeAuth, browserSessionPersistence, indexedDBLocalPersistence, browserPopupRedirectResolver } from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentSingleTabManager, persistentMultipleTabManager, connectFirestoreEmulator } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { getAnalytics } from 'firebase/analytics';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { Capacitor } from '@capacitor/core';
import { shouldInitializeWebAppCheck } from './appCheckConfig';

const firebaseConfig = {
  apiKey:            "AIzaSyCDD4yEg8iSx1UTRT0jOx-nwdYCdRiU_OI", // Hardcoded for Capacitor build stability
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "vault-f3d47.firebaseapp.com",
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID || "vault-f3d47",
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "vault-f3d47.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "121419487220",
  appId:             import.meta.env.VITE_FIREBASE_APP_ID || "1:121419487220:android:d5f8d1f7176016632acba1",
  measurementId:     import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);

const appCheckSiteKey = import.meta.env.VITE_APPCHECK_SITE_KEY || '';
if (!globalThis.__appCheckInitialized && shouldInitializeWebAppCheck({
  isNativePlatform: Capacitor.isNativePlatform(),
  siteKey: appCheckSiteKey,
  isBrowser: typeof window !== 'undefined',
})) {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
  globalThis.__appCheckInitialized = true;
}

// Use indexedDB to survive backgrounding on Native, but use session persistence on Web to clear on tab close
export const auth = initializeAuth(app, {
  persistence: Capacitor.isNativePlatform() ? indexedDBLocalPersistence : browserSessionPersistence,
  popupRedirectResolver: browserPopupRedirectResolver
});

// Use offline persistence for faster loads (WebSockets enabled by default)
// Capacitor handles backgrounding poorly with multiple tab managers
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ 
    tabManager: Capacitor.isNativePlatform() ? persistentSingleTabManager() : persistentMultipleTabManager() 
  })
});
export const storage = getStorage(app);

// In production and emulator, functions are deployed to 'asia-south1'
const IS_LOCAL = import.meta.env.DEV && window.location.hostname !== 'capacitor-localhost';
export const functions = getFunctions(app, 'asia-south1');

// globalThis flags survive Vite HMR module re-evaluation, preventing duplicate
// emulator connections on the same cached SDK instances.
if (IS_LOCAL) {
  const emulatorHost = window.location.hostname === '10.0.2.2' ? '10.0.2.2' : '127.0.0.1';
  if (!globalThis.__functionsEmulatorConnected) {
    console.log('[Dev] Connecting to local Firebase Functions emulator on port 5001');
    connectFunctionsEmulator(functions, emulatorHost, 5001);
    globalThis.__functionsEmulatorConnected = true;
  }
  if (!globalThis.__firestoreEmulatorConnected) {
    console.log('[Dev] Connecting to local Firestore emulator on port 8080');
    connectFirestoreEmulator(db, emulatorHost, 8080);
    globalThis.__firestoreEmulatorConnected = true;
  }
}

// Analytics — skip on localhost and Android (WebView has no gtag)
let analytics = null;
try {
  if (typeof window !== 'undefined' && window.location?.hostname !== 'localhost') {
    analytics = getAnalytics(app);
  }
} catch (e) {
  console.warn('Analytics init skipped:', e.message);
}

export { analytics };
export default app;