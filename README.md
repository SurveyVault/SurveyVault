# 🗺️ SurveyVault

SurveyVault is a comprehensive SaaS platform designed to streamline and manage land surveying requests. It provides a seamless interface for clients to book services, upload documents, and track application statuses, while offering robust management tools for administrators and sub-admins.

## 🚀 Key Features

* **Multi-Role Architecture:** Dedicated, secure dashboards for **Clients**, **Sub-Admins**, and **Super Admins**.
* **Modern Service Booking:** A premium, multi-step wizard for clients to request land surveys seamlessly.
* **AI-Powered Data Extraction:** Automatically extract applicant and property details via Voice (Speech-to-Text) and Document Scanning (OCR).
* **Geolocation & Mapping:** Built-in OpenStreetMap (Leaflet) and GPS integration for pinpointing land parcels accurately.
* **Secure Document Vault:** Firebase Storage integrated vault for clients to securely manage their sensitive property documents.
* **Payment Integration:** Secure token advance and comprehensive invoice payments.
* **WhatsApp Automation:** Automated webhook integrations for real-time status updates and reminders via WhatsApp.

## 🛠️ Technology Stack

* **Frontend:** React.js, Vite, Tailwind CSS
* **Routing:** React Router v6
* **Backend as a Service:** Firebase (Firestore, Authentication, Storage)
* **Cloud Functions:** Node.js, Firebase Functions
* **Maps & Geo:** Leaflet, React-Leaflet, OpenStreetMap Nominatim
* **File Processing:** Browser Image Compression

## 📂 Project Structure

```text
surveyvault/
├── client/                 # React Frontend Application
│   ├── src/
│   │   ├── components/     # Reusable UI components (Admin, Client, Shared)
│   │   ├── contexts/       # React Context providers
│   │   ├── hooks/          # Custom React hooks (useAuth, useRequests, etc.)
│   │   ├── pages/          # Route level components
│   │   ├── services/       # Firebase, AI, Payment APIs
│   │   └── utils/          # Helper functions and constants
│   ├── public/             # Static assets
│   └── tailwind.config.js  # Tailwind CSS configuration
├── server/                 # Backend Services
│   └── functions/          # Firebase Cloud Functions (Node.js)
├── firestore.rules         # Database security rules
└── storage.rules           # Storage bucket security rules
```

## ⚙️ Prerequisites

Before you begin, ensure you have the following installed:
* [Node.js](https://nodejs.org/) (v18 or higher recommended)
* [Firebase CLI](https://firebase.google.com/docs/cli) (`npm install -g firebase-tools`)
* Git

## 💻 Local Development Setup

**1. Clone the repository**
```bash
git clone https://github.com/SurveyVault/SurveyVault.git
cd SurveyVault
```

**2. Install dependencies**

For the Frontend:
```bash
cd client
npm install
```

For the Cloud Functions:
```bash
cd ../server/functions
npm install
```

**3. Environment Variables configuration**

Create a `.env.local` file in the `client/` directory based on the following template:

```env
# Firebase Configuration
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_FIREBASE_MEASUREMENT_ID=your_measurement_id

# Feature Flags & Local Dev
VITE_USE_EMULATORS=true
```
*(Note: Never commit your actual `.env.local` or Firebase Admin SDK json files to version control. They are actively protected by `.gitignore`)*

**4. Start the Application**

To run the frontend development server:
```bash
cd client
npm run dev
```
*The app will be available at `http://localhost:3000`.*

## 🔒 Security & Best Practices

* **Role-Based Access Control (RBAC):** Firestore and Storage rules are rigorously configured to ensure data is only accessible to authorized roles (Admins can read/write everything; Clients can only access their own documents).
* **Data Sanitization:** Input validation and secure typing enforced across the client and cloud functions.
* **Code Structure:** Components are highly modularized, emphasizing reusability and clean architecture.

## 🚀 Deployment

**Deploy Frontend to Firebase Hosting:**
```bash
cd client
npm run build
cd ..
firebase deploy --only hosting
```

**Deploy Cloud Functions:**
```bash
cd server/functions
firebase deploy --only functions
```
