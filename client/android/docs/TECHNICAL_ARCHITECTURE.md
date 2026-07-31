# Technical Architecture Document

## 1. System Overview
SurveyVault is built on a modern hybrid architecture, leveraging the flexibility of React with the native capabilities of Android via Capacitor.

## 2. Component Diagram
### Frontend (Client Layer)
*   **Framework:** React v18+
*   **State Management:** React Hooks & Context API
*   **UI Library:** Custom Tailwind-styled components for mobile responsiveness.
*   **Bridge:** Capacitor 6.0 (handling Biometrics, Camera, Filesystem).

### AI & Data Processing
*   **Engine:** Google Gemini 1.5 Flash/Pro.
*   **Functionality:** OCR (Optical Character Recognition) and structured data extraction from land records.
*   **Local Processing:** Basic data validation and encryption.

### Backend (Cloud Layer)
*   **Auth:** Firebase Authentication.
*   **Database:** Cloud Firestore (NoSQL) for document metadata.
*   **Storage:** Firebase Storage (encrypted buckets) for physical document images.
*   **Functions:** Node.js Cloud Functions for secure API handling and payment verification.

## 3. Data Flow
1.  **Ingestion:** User captures document image via Capacitor Camera API.
2.  **Processing:** Image is sent to Gemini AI via a secure backend proxy.
3.  **Extraction:** AI returns structured JSON containing land details.
4.  **Verification:** User reviews extracted data.
5.  **Persistence:** Verified data is stored in Firestore; original image is stored in Firebase Storage.

## 4. Scalability
The use of serverless architecture (Firebase) ensures the app can scale from 100 to 100,000+ users without manual infrastructure management.

---
*Status: Approved*
