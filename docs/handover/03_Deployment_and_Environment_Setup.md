# Deployment & Environment Setup

This document outlines how to build and deploy the SurveyVault applications (Web and Backend) and how to configure the necessary environment variables.

## Prerequisites
- Node.js (v18 or higher)
- NPM (Node Package Manager)
- Firebase CLI (`npm install -g firebase-tools`)
- Vercel CLI (optional, if hosting via Vercel)
- Android Studio (for Android builds)

## 1. Firebase Cloud Functions (Backend)
The backend logic is situated in the `server` directory.

### Environment Configuration
Firebase Cloud Functions require environment variables for external services (like Cashfree). These are managed via Firebase environment config.

To set an environment variable:
```bash
firebase functions:config:set cashfree.app_id="YOUR_APP_ID" cashfree.secret_key="YOUR_SECRET_KEY" cashfree.env="SANDBOX_OR_PRODUCTION"
```

### Deployment
To deploy the backend functions:
```bash
cd server
npm install
npm run deploy
# Which executes: firebase deploy --only functions
```

## 2. Web Application (Frontend)
The frontend source code is located in the `client` directory.

### Environment Configuration
The React application requires a `.env` file in the `client` directory to connect to Firebase and other services.

Create `client/.env` and add:
```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_auth_domain
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_CASHFREE_APP_ID=your_cashfree_app_id
```

### Build & Deploy to Firebase Hosting (or Vercel)
**If deploying to Firebase Hosting:**
```bash
cd client
npm install
npm run build
cd ..
firebase deploy --only hosting
```

**If deploying to Vercel:**
1. Link your GitHub repository to Vercel.
2. Ensure the Framework Preset is set to **Vite**.
3. Add the environment variables in the Vercel Dashboard.
4. Vercel will auto-deploy on every push to the `main` branch.

## 3. Mobile Application (Android via Capacitor)
The mobile application uses the same web codebase wrapped by Capacitor.

### Build Android APK/AAB
```bash
cd client
npm install
npm run build

# Sync web assets to the Android native project
npx cap sync android

# Open Android Studio to build the signed APK or AAB
npx cap open android
```
In Android Studio, use `Build -> Generate Signed Bundle / APK...` to create a production release for the Google Play Store.(To generate the .aab file we need to give the playstore release keys which were already handed over to the client if missing please ask the client for the keys)
