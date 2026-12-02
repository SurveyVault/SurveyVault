# 🗺️ SurveyVault

SurveyVault is a comprehensive SaaS platform designed to streamline and manage land surveying requests. It provides a seamless interface for clients to book services, upload documents, and track application statuses, while offering robust management tools for administrators and sub-admins.

## 🚀 Key Features

* **Multi-Role Architecture:** Dedicated, secure dashboards for **Clients**, **Sub-Admins**, and **Super Admins**.
* **Modern Service Booking:** A premium, multi-step wizard for clients to request land surveys seamlessly.
* **AI-Powered Data Extraction:** Automatically extract applicant and property details via Voice (Speech-to-Text) and Document Scanning (OCR).
* **Geolocation & Mapping:** Built-in OpenStreetMap (Leaflet) and GPS integration for pinpointing land parcels accurately.
* **Secure Document Vault:** Firebase Storage integrated vault for clients to securely manage their sensitive property documents.
* **Payment Integration:** Secure token advance and comprehensive invoice payments.
* **WhatsApp Automation:** Automated webhook integrations for real-time status updates, reminders, birthday greetings, and festival messages via WhatsApp.

## 🛠️ Technology Stack

* **Frontend:** React 18, Vite 4, Tailwind CSS 3, Capacitor (Android)
* **Routing:** React Router v6
* **Backend as a Service:** Firebase (Firestore, Authentication, Storage)
* **Cloud Functions:** Node.js 20, Firebase Functions v1/v2
* **Maps & Geo:** Leaflet, React-Leaflet, OpenStreetMap Nominatim
* **WhatsApp:** Meta WhatsApp Cloud API v17.0 (mock-mode by default, no live sends until credentials are configured)

## 📂 Project Structure

```text
SurveyVault/
├── frontend/               # React + Vite + Capacitor frontend application
│   ├── src/
│   │   ├── components/     # Reusable UI components (Admin, Client, Shared)
│   │   ├── contexts/       # React Context providers
│   │   ├── hooks/          # Custom React hooks
│   │   ├── pages/          # Route-level components
│   │   ├── services/       # Firebase, AI, Payment, WhatsApp API clients
│   │   └── utils/          # Helper functions and constants
│   ├── android/            # Capacitor Android project
│   ├── public/             # Static assets
│   ├── vite.config.js      # Vite configuration
│   ├── tailwind.config.js  # Tailwind CSS configuration
│   └── package.json        # Frontend dependencies (node_modules stays here)
├── backend/                # Firebase Cloud Functions
│   └── functions/          # Functions source (entry point: index.js)
│       ├── whatsapp/       # WhatsApp integration (send, webhook, templates, campaigns, automation)
│       ├── payments/       # Cashfree payment functions
│       ├── auth/           # Email OTP and PIN reset
│       ├── users/          # User management triggers
│       └── package.json    # Backend dependencies (node_modules stays here)
├── firestore.rules         # Firestore security rules
├── firestore.indexes.json  # Firestore composite indexes
├── storage.rules           # Firebase Storage security rules
├── firebase.json           # Firebase CLI configuration (authoritative)
├── .firebaserc             # Firebase project binding (project: vault-f3d47)
├── .gitignore              # Repository-wide ignore rules
├── package.json            # Root orchestrator scripts
└── README.md               # This file
```

> **Important:** `firebase` CLI commands (deploy, emulate, use) must be run from the **repository root**, not from inside `frontend/` or `backend/`. The root `firebase.json` is the single authoritative configuration.

## ⚙️ Prerequisites

* [Node.js](https://nodejs.org/) v20 or higher
* [Firebase CLI](https://firebase.google.com/docs/cli) — `npm install -g firebase-tools`
* Firebase project access for `vault-f3d47`

## 💻 Local Development Setup

**1. Install dependencies**

```bash
# Frontend
cd frontend
npm install

# Backend (Cloud Functions)
cd ../backend/functions
npm install
```

**2. Configure environment variables**

Create `frontend/.env.local` (never commit this file):

```env
# Firebase client configuration
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=vault-f3d47.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=vault-f3d47
VITE_FIREBASE_STORAGE_BUCKET=vault-f3d47.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id

# Feature flags
VITE_USE_EMULATORS=true
```

> WhatsApp API credentials (`WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`,
> `WHATSAPP_VERIFY_TOKEN`) are stored as **Firebase Functions secrets** (server-side only) and must
> never appear in `frontend/.env.local` or any `VITE_` variable.

**3. Run the frontend dev server**

```bash
cd frontend
npm run dev
# App available at http://localhost:3000
```

**4. Run backend tests**

```bash
cd backend/functions
npm test
```

## 🧪 Testing

```bash
# All 98 backend unit tests
cd backend/functions
npm test

# Frontend lint
cd frontend
npm run lint

# Frontend production build
cd frontend
npm run build
```

## 🔥 Firebase Emulator

From the **repository root**:

```bash
firebase emulators:start
```

This starts Functions (port 5001) and the Emulator UI. The frontend connects to the emulator when `VITE_USE_EMULATORS=true` and the emulator connection is uncommented in `frontend/src/services/firebase.js`.

## 🚀 Deployment

**When ready to deploy** (do not deploy until WhatsApp live credentials are configured and verified):

```bash
# Frontend build + Firebase Hosting deploy
cd frontend && npm run build && cd ..
firebase deploy --only hosting

# Cloud Functions deploy (from repository root)
firebase deploy --only functions

# Firestore rules deploy
firebase deploy --only firestore:rules

# Deploy everything
firebase deploy
```

## 📱 Capacitor (Android)

Capacitor commands must be run from within `frontend/`:

```bash
cd frontend
npx cap sync android          # Sync web build to Android project
npx cap open android          # Open Android Studio
npx cap run android           # Build and run on device/emulator
```

## 🔒 Security

* All privileged Cloud Function operations verify the caller's admin role against Firestore server-side — never trust the frontend role claim.
* WhatsApp API credentials are stored as Firebase Functions secrets and are never exposed to the frontend.
* WhatsApp integration defaults to **mock mode** — no real messages are sent until `settings/whatsapp.mockMode` is explicitly set to `false` via the WA Settings admin page.
* Firestore rules (`firestore.rules`) restrict all WhatsApp collections to admin reads and server-side-only writes.
* Do not commit `frontend/.env.local`, `*-firebase-adminsdk-*.json`, or any file containing real API keys.
