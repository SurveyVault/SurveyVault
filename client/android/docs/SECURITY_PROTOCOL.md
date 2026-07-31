# Security Protocol & Compliance

## 1. Introduction
SurveyVault handles sensitive personal and property information. Security is our highest priority. This document outlines the protocols implemented to protect user data.

## 2. Authentication & Authorization
*   **Dual-Factor Authentication:** Access requires a 4-to-6 digit encrypted PIN plus Biometric verification (Fingerprint/Face ID).
*   **Token Management:** JWT-based session management via Firebase Auth.
*   **Rate Limiting:** Backend-enforced limits on authentication attempts to prevent brute-force attacks.

## 3. Data Encryption
*   **At Rest:** All data in Cloud Firestore and images in Firebase Storage are encrypted using AES-256.
*   **In Transit:** All communication between the mobile app and servers is conducted over TLS 1.3 (HTTPS).
*   **Sensitive Fields:** Passwords/PINs are hashed using SHA-256 with a unique salt per user before transit.

## 4. Secret Management
*   **API Keys:** Sensitive keys (Gemini, Cashfree) are never stored in the client-side code. They are managed in the Google Cloud Secret Manager and accessed only by server-side Cloud Functions.
*   **Environment Variables:** Strictly controlled via `.env` files which are excluded from version control.

## 5. Privacy Compliance
*   **Data Minimization:** We only collect data necessary for land record identification.
*   **User Rights:** Users can request full deletion of their documents and account data at any time.

---
*Security Officer: Senior Auditor Agent*
