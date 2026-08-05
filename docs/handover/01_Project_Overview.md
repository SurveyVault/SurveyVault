# Project Overview

## Introduction
**SurveyVault** is a comprehensive platform designed for survey management, form data collection, and processing. It was designed, architected, and fully developed by **VIR Technologies**. This document serves as the high-level executive summary and technical introduction to the project.

## Development Team
- **Agency:** VIR Technologies
- **Role:** Complete End-to-End Design and Development (UI/UX, Frontend, Backend, Deployment)
- **Status:** Final Deliverable / Handover

## Technology Stack

The project utilizes a modern web and mobile stack to ensure scalability, performance, and a rich user experience:

### Frontend (Client Application)
- **Core Framework:** React 18 with Vite
- **Styling:** Tailwind CSS (for rapid, responsive, and modern UI)
- **Mobile Cross-Platform:** Capacitor (for wrapping the web app into native Android applications)
- **Routing:** React Router DOM
- **Key Libraries:** 
  - `framer-motion` (Animations)
  - `react-leaflet` & `leaflet` (Mapping capabilities)
  - `html2pdf.js` & `jspdf` (PDF generation for invoices and reports)
  - `xlsx` (Excel data import/export)
  - `@google/generative-ai` (AI Integrations)
  
### Backend & Infrastructure
- **Serverless Backend:** Firebase Cloud Functions (Node.js 18 environment)
- **Database:** Firebase Firestore (NoSQL Document Database)
- **Storage:** Firebase Cloud Storage (for images, documents, and media)
- **Authentication:** Firebase Authentication (handling different user roles seamlessly)
- **Web Hosting:** Vercel

## Key Features
- **Dynamic Survey Management:** Admins can manage survey forms, and clients can view/submit responses.
- **Role-Based Access Control:** Distinct experiences and interfaces for Master Administrators, Subadmins (staff/team members with limited privileges), and Clients.
- **Invoicing & Payments:** Integrated with Cashfree Payment Gateway to handle transactions securely.
- **File Management:** Robust file storage with visibility toggles (Client vs. Internal).
- **Responsive Design:** Optimized for Desktop, Tablet, and Mobile devices (via Capacitor).

> [!NOTE]
> This documentation suite aims to empower the client's IT and management team to take full ownership of the SurveyVault platform.
