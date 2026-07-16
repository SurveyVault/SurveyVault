import React, { useEffect, useState } from 'react';
import { AuthProvider } from './hooks/useAuth';
import useAuth from './hooks/useAuth';
import AppRoutes from './routes/AppRoutes';
import UpdateBanner from './components/layout/UpdateBanner';
import { SidebarProvider } from './contexts/SidebarContext';
import { getRedirectResult } from 'firebase/auth';
import { auth } from './services/firebase';
import PushNotificationService from './services/PushNotificationService';
import { App as CapacitorApp } from '@capacitor/app';
import { SplashScreen as CapSplashScreen } from '@capacitor/splash-screen';
import BiometricService from './services/BiometricService';
import { AppLock } from './pages/auth/Login';
import { processGoogleUser } from './services/authService';

import SplashScreen from './components/layout/SplashScreen';
import ErrorBoundary from './components/layout/ErrorBoundary';
import OfflineBanner from './components/layout/OfflineBanner';

function AppContent() {
  const { loading, user } = useAuth();
  console.log(`[TRACE] AppContent: loading=${loading}, user=${user?.uid || 'null'}`);

  const [isLocked, setIsLocked] = useState(() => {
    const svUser = localStorage.getItem('sv_user');
    if (!svUser) {
      console.log('[TRACE] AppContent Init: No sv_user in localStorage, not locked');
      return false;
    }

    // Check if unlocked recently (30 min grace period on web reloads)
    const lastUnlocked = sessionStorage.getItem('sv_last_unlocked');
    const isGracePeriod = lastUnlocked && (Date.now() - parseInt(lastUnlocked, 10) < 30 * 60 * 1000);
    console.log(`[TRACE] AppContent Init: sv_user exists, lastUnlocked=${lastUnlocked}, isGracePeriod=${isGracePeriod}`);

    if (isGracePeriod) {
      return false;
    }
    return true;
  });

  useEffect(() => {
    console.log(`[TRACE] AppContent Effect: loading=${loading}`);
    // Hide native splash screen when React auth is resolved
    if (!loading) {
      console.log('[TRACE] AppContent: Hiding native splash screen');
      CapSplashScreen.hide().catch(() => {
        // Native splash screen plugin might not be available on web
      });
    }
  }, [loading]);

  useEffect(() => {
    // Handle Push Notifications when user is ready
    if (user?.uid) {
      console.log(`[Push] Initializing for user: ${user.uid}`);
      PushNotificationService.init(user.uid);
    }
  }, [user?.uid]);

  useEffect(() => {
    console.log(`[TRACE] AppContent MainEffect: user=${user?.uid || 'null'}`);

    // 1. Handle Google Redirect Result (Critical for Capacitor)
    getRedirectResult(auth).then(async (result) => {
      if (result && result.user) {
        try {
          const userData = await processGoogleUser(result.user);
          localStorage.setItem('sv_user', JSON.stringify({ uid: userData.uid, role: userData.role }));
          window.location.reload();
        } catch (e) {
          console.error("[App] Failed to process google redirect user:", e);
        }
      }
    }).catch((err) => {
      console.error("[App] Redirect Error:", err);
    });

    // 3. Handle App Lifecycle (Resume/Background)
    let backgroundTime = 0;
    const LOCK_THRESHOLD_MS = 300000; // 5 minutes grace period for AppLock

    const handleAppStateChange = async ({ isActive }) => {
      console.log(`[Lifecycle] AppStateChange: isActive=${isActive}`);
      if (!isActive) {
        backgroundTime = Date.now();
      } else {
        // App returned to foreground
        const svUser = localStorage.getItem('sv_user');
        console.log(`[TRACE] AppLifecycle: Resume, svUser exists=${!!svUser}`);
        if (svUser) {
          if (backgroundTime !== 0) {
            const timeInBackground = Date.now() - backgroundTime;
            console.log(`[TRACE] AppLifecycle: Resumed after ${timeInBackground}ms`);
            
            if (timeInBackground > LOCK_THRESHOLD_MS) {
              const appLockEnabled = localStorage.getItem('applock_enabled') !== 'false';
              if (appLockEnabled) {
                console.log("[TRACE] AppLifecycle: Triggering AppLock due to timeout");
                setIsLocked(true);
              } else {
                console.log("[TRACE] AppLifecycle: AppLock disabled in settings, skipping lock");
              }
            }
          }
          
          // Re-initialize push notifications on resume
          try {
            const parsed = JSON.parse(svUser);
            if (parsed?.uid) {
              PushNotificationService.init(parsed.uid);
            }
          } catch (e) { /* ignore */ }
        }
        backgroundTime = 0;
      }
    };

    const stateListener = CapacitorApp.addListener('appStateChange', handleAppStateChange);

    return () => {
      stateListener.then(l => l.remove());
    };
  }, [user?.uid]);

  if (loading) {
    console.log('[TRACE] AppContent: Rendering SplashScreen');
    return <SplashScreen />;
  }

  console.log(`[TRACE] AppContent Render: isLocked=${isLocked}, user=${!!user}`);
  const hasPin = user && (user.pinHash || user.pin_hash);
  const isProfileComplete = user && user.profile_completed !== false;
  const shouldShowLock = isLocked && user && hasPin && isProfileComplete;

  return (
    <>
      <ErrorBoundary>
        <AppRoutes />
      </ErrorBoundary>

      {shouldShowLock && (
        <AppLock onUnlock={() => {
          console.log('[TRACE] AppContent: AppLock onUnlock triggered');
          sessionStorage.setItem('sv_last_unlocked', Date.now().toString());
          setIsLocked(false);
        }} />
      )}
    </>
  );
}

function App() {
  return (
    <>
      <OfflineBanner />
      <AuthProvider>
        <SidebarProvider>
          <AppContent />
        </SidebarProvider>
      </AuthProvider>
      <div id="recaptcha-container" className="fixed bottom-0 right-0 z-[9999]" />
    </>
  );
}

export default App;
