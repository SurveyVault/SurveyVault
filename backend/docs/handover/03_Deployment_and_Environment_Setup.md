# Deployment & Environment Setup

This document outlines how to build and deploy the SurveyVault applications (Web and Backend) and how to configure the necessary environment variables.

## Prerequisites
- Node.js (v18 or higher)
- NPM (Node Package Manager)
- Firebase CLI (`npm install -g firebase-tools`)
- Vercel CLI (optional, if hosting via Vercel)
- Android Studio (for Android builds)

## 1. Firebase Cloud Functions (Backend)
The backend logic is situated in the `backend` directory.

### Environment Configuration
Cashfree credentials are stored as Firebase Functions secrets and are bound only to the payment functions that require them. Set them with:
```bash
firebase functions:secrets:set CASHFREE_APP_ID
firebase functions:secrets:set CASHFREE_SECRET_KEY
```
The payment functions will fail safely with a configuration error if either secret is missing. Never put Cashfree credentials in frontend environment files or source control.

### Deployment
To deploy the backend functions:
```bash
cd backend
npm install
npm run deploy
# Which executes: firebase deploy --only functions
```

## 2. Web Application (Frontend)
The frontend source code is located in the `frontend` directory.

### Environment Configuration
The React application requires a `.env.local` file in the `frontend` directory to connect to Firebase and other services.

Create `frontend/.env.local` and add:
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
cd frontend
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
cd frontend
npm install
npm run build

# Sync web assets to the Android native project
npx cap sync android

# Open Android Studio to build the signed APK or AAB
npx cap open android
```
In Android Studio, use `Build -> Generate Signed Bundle / APK...` to create a production release for the Google Play Store.(To generate the .aab file we need to give the playstore release keys which were already handed over to the client if missing please ask the client for the keys)
