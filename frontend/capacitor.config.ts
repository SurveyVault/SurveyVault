import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.thesurveyvault.app',
  appName: 'SurveyVault',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
    hostname: 'thesurveyvault.com',
    allowNavigation: [
      'payments.cashfree.com',
      'api.cashfree.com',
      'sandbox.cashfree.com'
    ]
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#ffffff",
      androidScaleType: "CENTER",
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    CapacitorCookies: {
      enabled: true,
    },
    CapacitorHttp: {
      enabled: false,
    },
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ["google.com", "phone"],
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
  // Ensure Android status bar matches your brand color
  android: {
    backgroundColor: "#af941eff",
    overrideUserAgent: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36"
  }
};

export default config;