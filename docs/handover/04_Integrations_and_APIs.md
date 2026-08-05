# Integrations & APIs

SurveyVault utilizes several external services to provide its core functionalities.

## 1. Cashfree Payment Gateway
Used for processing secure payments directly from clients.

- **Implementation Details:**
  - **Order Creation:** Handled securely via Firebase Cloud Functions to prevent tampering with order amounts.
  - **Checkout UI:** Triggered on the frontend using Cashfree's JS SDK.
  - **Webhook Verification:** Cashfree sends webhooks to our Firebase Function (`webhook.js`). The signature is verified securely on the backend before updating the database to ensure the payment was legitimately successful.
- **Environment Context:** Configurable for Sandbox (testing) and Production modes.

## 2. Sender / Zoho Email APIs
Used for sending transactional emails (e.g., Invoice generation, Welcome emails, Password resets).

- **Implementation Details:**
  - Handled via Firebase Cloud Functions to protect API keys.
  - Depending on the configuration, it either uses Zoho's SMTP/API or the Sender platform to dispatch HTML-formatted emails to clients.

## 3. Firebase Services
- **Firebase Authentication:** Manages user identities. Integrated directly into the React App.
- **Firebase Storage API:** Used for direct-to-cloud uploads. The client uses the Firebase SDK to upload files, minimizing server bandwidth.

## 4. Hostinger / Domain Management
The primary domain (e.g., `surveyvault.com`) is managed via Hostinger.
- DNS records (A Records, CNAME) are configured in Hostinger to point to Vercel / Firebase Hosting.
- TXT records are configured for Email Deliverability (SPF, DKIM, DMARC) for Zoho/Sender APIs to prevent emails from going to spam.

> [!WARNING]
> Do not modify DNS settings in Hostinger or Vercel without understanding the impact, as it may result in application downtime or email delivery failure.
> All the API keys and login credentials were handed over to client and login credentails of respective platforms were also shared to client please contact.