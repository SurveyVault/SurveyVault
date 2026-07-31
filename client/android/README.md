# SurveyVault: Secure Land Document Management System

## Project Overview
SurveyVault is a cutting-edge mobile solution designed to empower land owners and farmers with secure, AI-driven document management. The platform simplifies the extraction, verification, and storage of complex land records, providing a "digital vault" for critical assets.

### Key Value Propositions
*   **AI-Powered Extraction:** Automated processing of land documents using Google Gemini AI.
*   **Bank-Grade Security:** Biometric and encrypted PIN-based authentication.
*   **Cross-Platform Performance:** Built with React and Capacitor for a seamless Android experience.
*   **Offline Capability:** Designed to work in remote areas with intermittent connectivity.

---

## Document Index
For detailed stakeholder information, please refer to the following documents in the `/docs` directory:

1.  **[Business Requirements](./docs/BUSINESS_REQUIREMENTS.md)**: Goals, features, and target demographics.
2.  **[Technical Architecture](./docs/TECHNICAL_ARCHITECTURE.md)**: System design, tech stack, and data flow.
3.  **[Security Protocol](./docs/SECURITY_PROTOCOL.md)**: Encryption standards, privacy compliance, and secret management.
4.  **[User Handbook](./docs/USER_HANDBOOK.md)**: Comprehensive guide for end-users and administrators.
5.  **[Implementation Roadmap](./docs/ROADMAP.md)**: Current status and future development phases.

---

## Technical Stack
*   **Frontend:** React.js
*   **Mobile Bridge:** Capacitor 6.0
*   **Backend:** Firebase (Authentication, Firestore, Cloud Functions)
*   **AI Engine:** Google Gemini Pro
*   **Payments:** Cashfree SDK
*   **Security:** SHA-256 Hashing, Biometric API

---

## Quick Start for Developers
1.  **Prerequisites:** Node.js (v18+), Android Studio, Gradle.
2.  **Install Dependencies:** `npm install` (in the client root).
3.  **Build Web:** `npm run build`.
4.  **Sync Android:** `npx cap sync android`.
5.  **Run:** Open the `android` project in Android Studio and click 'Run'.

---
© 2024 SurveyVault Inc. All Rights Reserved.
