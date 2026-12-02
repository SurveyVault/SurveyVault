# System Architecture

## Overview
The SurveyVault platform follows a robust serverless architecture powered primarily by Firebase and standard modern web technologies. This architecture ensures high availability, auto-scaling, and secure data flow between the clients (Web/Mobile) and the cloud.

## High-Level Architecture Diagram
*(Conceptual)*
```mermaid
graph TD
    Client_Web[Web App - React/Vite] -->|HTTPS| Firebase_Auth(Firebase Auth)
    Client_Mobile[Mobile App - Capacitor] -->|HTTPS| Firebase_Auth
    
    Client_Web -->|Read/Write| Firestore(Firestore Database)
    Client_Mobile -->|Read/Write| Firestore
    
    Client_Web -->|Upload/Download| Cloud_Storage(Firebase Storage)
    Client_Mobile -->|Upload/Download| Cloud_Storage
    
    Firestore -->|Trigger| Cloud_Functions(Firebase Functions)
    Cloud_Functions -->|HTTPS/API| External_Services(Cashfree, Sender APIs, AI)
```

## 1. Client Applications (Frontend)
The frontend is built as a Single Page Application (SPA) using React. 
- **Web App:** Hosted and served to users via modern browsers.
- **Mobile App:** The identical React codebase is wrapped using Capacitor (`@capacitor/core`, `@capacitor/android`) to generate native Android applications, giving access to native device features (Camera, Geolocation, File System).

## 2. Serverless Backend (Firebase Cloud Functions)
Located in `backend/functions`, the backend consists of isolated Node.js serverless functions.
- **Role:** Handles sensitive operations that cannot be trusted to the client (e.g., Payment verification, sending emails via Sender APIs, admin-level data migrations).
- **Triggers:** Functions are triggered via HTTP requests (callable functions or webhooks from Cashfree).

## 3. Database Layer (Firestore)
Firestore acts as the primary data store. It uses a NoSQL document-model.
- **Collections:** The database is segmented into collections such as `users`, `forms`, `requests`, `invoices`, etc.
- **Security:** Access to these collections is strictly governed by `firestore.rules`, ensuring clients only see their own data while admins have global access.

## 4. File Storage (Firebase Storage)
Handles binary data (images, PDFs, survey attachments).
- **Structure:** Files are organized into folders often corresponding to request IDs or user IDs.
- **Security:** Governed by `storage.rules`, ensuring only authorized users can download or upload specific files.

## 5. Third-Party Integrations Layer
The backend communicates securely with:
- **Cashfree:** For processing secure payments.
- **Sender / Zoho:** For transactional emails.
- **Google Generative AI:** For automated insights and processing.
