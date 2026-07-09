# SurveyVault Application Audit Report

## 1. Executive Summary
This audit provides a comprehensive review of the SurveyVault Android application (Capacitor-based). The app demonstrates a solid foundation for a survey and land document management tool but suffers from several critical configuration issues, security risks regarding secret management, and highly unstable dependency versioning.

---

## 2. Issues Summary Table

| Issue | Category | Risk Factor | Status |
| :--- | :--- | :--- | :--- |
| **Non-existent/Preview Versioning** | Stability | **CRITICAL** | Needs Fix |
| **Hardcoded API Keys in Frontend** | Security | **HIGH** | Needs Fix |
| **Insecure Environment File Management** | Security | **HIGH** | Needs Fix |
| **Client-Side AI Processing** | Security | **HIGH** | Needs Fix |
| **PIN-based Auth Brute-force Risk** | Security | **MEDIUM** | Needs Fix |
| **Deprecated Permissions** | Best Practice | **LOW** | Needs Fix |
| **Empty .gitignore** | Maintenance | **MEDIUM** | Needs Fix |

---

## 3. Detailed Audit & Fixes

### 3.1. Versioning & Build Configuration (CRITICAL)
**Issue:** The project uses version numbers for core dependencies that do not exist or are in unstable previews.
*   `compileSdkVersion` and `targetSdkVersion` are set to `36`. Android 15 (API 35) is the current stable. API 36 is an early preview.
*   `package.json` lists `@capacitor/cli` at `^8.3.3` and `typescript` at `^6.0.3`. These versions are years ahead of current stable releases (Capacitor 6, TS 5).
*   **Risk:** Build failure on CI/CD, incompatibility with standard plugins, and extreme instability.
*   **Fix:** 
    *   In `variables.gradle`, change `compileSdkVersion` and `targetSdkVersion` to `35`.
    *   In `package.json`, downgrade `@capacitor/cli` to `^6.0.0` (or match `@capacitor/core`) and `typescript` to `^5.0.0`.

### 3.2. Secret Management & AI Keys (HIGH)
**Issue:** Sensitive API keys (Gemini, Cashfree) are stored in `.env.local` and used directly in `aiService.js`.
*   **Risk:** Since this is a Capacitor app, the JavaScript code is bundled in the APK assets. An attacker can easily extract the Gemini API key and use it, leading to financial loss or service disruption.
*   **Fix:** 
    *   **Mandatory:** Move AI extraction logic and payment verification to a secure backend (Firebase Cloud Functions or Node.js server).
    *   The frontend should call a backend endpoint which then uses the API key to talk to Google Gemini.

### 3.3. Environment File Leakage (HIGH)
**Issue:** The `.gitignore` in the `client` directory is virtually empty, missing critical entries like `.env*` and `node_modules`.
*   **Risk:** Accidentally committing `.env.local` to a repository (like GitHub) exposes all secrets, including salts and API keys, to anyone with access.
*   **Fix:** Update `client/.gitignore` to include:
    ```
    node_modules/
    dist/
    .env*
    !.env.example
    .DS_Store
    ```

### 3.4. PIN-based Authentication (MEDIUM)
**Issue:** The app uses a 4-digit PIN as the primary password. Hashing is done on the client (`SHA-256`) with a salt.
*   **Risk:** 4-digit PINs (10,000 combinations) are extremely easy to brute-force if the account email/phone is known. Relying on client-side hashing for a password that is then sent to Firebase doesn't add much security if the salt is also visible in the code.
*   **Fix:** 
    *   Implement **Rate Limiting** on the backend/Firestore to block accounts after 5 failed PIN attempts.
    *   Consider adding a second factor (biometric) which the app already has a plugin for, but ensure it's the primary way for sensitive actions.
    *   Increase PIN length to 6 digits.

### 3.5. Android Permissions (LOW)
**Issue:** `AndroidManifest.xml` includes `android.permission.USE_FINGERPRINT`.
*   **Risk:** This permission is deprecated since API 28.
*   **Fix:** Remove `USE_FINGERPRINT` and rely solely on `USE_BIOMETRIC`.

---

## 4. Production Readiness Rating

### **Rating: 3 / 10**

**Justification:**
While the app has a clear functional scope and uses modern frameworks (React + Capacitor), it is **not production-ready** for the following reasons:
1.  **Unstable Versions:** Using non-existent/preview versions of core tools is a "ticking time bomb" for build stability.
2.  **Security Vulnerability:** Exposing AI API keys in the client is a significant financial risk.
3.  **Lack of Safety Nets:** The absence of a proper `.gitignore` and secure secret management indicates a high risk of data leakage during development.
4.  **Auth Weakness:** 4-digit PIN authentication without backend-enforced rate limiting is insufficient for an app handling potentially sensitive land documents.

---

## 5. Recommended Improvements

1.  **Backend Proxy:** Set up a simple Firebase Cloud Function to handle Gemini AI requests. This secures your API key and allows you to implement server-side validation.
2.  **Standardize Tooling:** Align all versions in `package.json` and `build.gradle` to current stable releases to ensure long-term support.
3.  **Enhanced Security:**
    *   Use **Capacitor Preferences** for secure local storage instead of standard `localStorage` where possible.
    *   Implement **App Integrity/Play Integrity** checks to ensure the app hasn't been tampered with.
4.  **UI/UX for Farmers:** Since the app targets farmers (as seen in `aiService.js` prompts), ensure the Telugu translations are accurate and the UI is extremely simple with large touch targets.
5.  **Offline Support:** Land surveys often happen in areas with poor connectivity. Implement offline caching for survey data using `Capacitor Filesystem`.

---
*Audit performed by Senior Auditor Agent.*
