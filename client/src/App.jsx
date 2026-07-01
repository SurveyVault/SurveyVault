import { AuthProvider } from './hooks/useAuth';
import AppRoutes from './routes/AppRoutes';
import UpdateBanner from './components/layout/UpdateBanner';
import { SidebarProvider } from './contexts/SidebarContext';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, getRedirectResult } from 'firebase/auth';
import { auth } from './services/firebase';
import PushNotificationService from './services/PushNotificationService';
import { App as CapacitorApp } from '@capacitor/app';
import BiometricService from './services/BiometricService';
import { AppLock } from './pages/auth/Login';
import { processGoogleUser } from './services/authService';

function App() {
  const [isLocked, setIsLocked] = useState(() => {
    const svUser = localStorage.getItem('sv_user');
    if (!svUser) return false;
    
    // Check if unlocked recently (30 min grace period on web reloads)
    const lastUnlocked = sessionStorage.getItem('sv_last_unlocked');
    if (lastUnlocked && (Date.now() - parseInt(lastUnlocked, 10) < 30 * 60 * 1000)) {
      return false;
    }
    return true;
  });
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    // 1. Handle Push Notifications
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        PushNotificationService.init(user.uid);
      } else {
        PushNotificationService.removeListeners();
      }
    });

    // 2. Handle Google Redirect Result (Critical for Capacitor)
    getRedirectResult(auth).then(async (result) => {
      if (result && result.user) {
        try {
          const userData = await processGoogleUser(result.user);
          localStorage.setItem('sv_user', JSON.stringify({ uid: userData.uid, role: userData.role }));
          // Reload page to let onAuthStateChanged pick it up smoothly
          window.location.reload();
        } catch (e) {
          console.error("Failed to process google redirect user:", e);
        }
      }
    }).catch((err) => {
      console.error("Redirect Error:", err);
    });

    // 3. Handle App Lock on Resume with Grace Period
    let backgroundTime = 0;
    const LOCK_THRESHOLD_MS = 30000; // 30 seconds grace period

    const handleAppStateChange = async ({ isActive }) => {
      if (!isActive) {
        backgroundTime = Date.now();
      } else {
        // App returned to foreground
        const svUser = localStorage.getItem('sv_user');
        if (svUser) {
          if (backgroundTime !== 0 && (Date.now() - backgroundTime > LOCK_THRESHOLD_MS)) {
            setIsLocked(true);
          }
        }
        backgroundTime = 0;
      }
    };

    const stateListener = CapacitorApp.addListener('appStateChange', handleAppStateChange);

    setIsInitialized(true);

    return () => {
      unsub();
      stateListener.then(l => l.remove());
    };
  }, []);

  if (!isInitialized) return null;

  return (
    <>
      <AuthProvider>
        <SidebarProvider>
          <AppRoutes />
        </SidebarProvider>
      </AuthProvider>

      {isLocked && (
        <AppLock onUnlock={() => setIsLocked(false)} />
      )}

      {/* Global reCAPTCHA Container - High Priority Fix */}
      <div id="recaptcha-container" className="fixed bottom-0 right-0 z-[9999]" />
    </>
  );
}

export default App;
