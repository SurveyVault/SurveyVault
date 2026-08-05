# Handover Checklist

This document provides a comprehensive checklist of all accounts, credentials, and assets that must be transferred to the client upon project completion by VIR Technologies.

## 1. Hosting & Domain Infrastructure
- [ ] **Hostinger Account:** Transfer ownership or provide Admin credentials. This manages the primary domain (DNS records) and potentially business email hosting.
- [ ] **Vercel Account:** Transfer ownership of the Vercel project (if frontend is hosted here) to the client's Vercel team/account.
- [ ] **Domain Name:** Ensure the domain registrar account is transferred to the client's details.

## 2. Source Code & Repositories
- [ ] **GitHub Repository:** Transfer repository ownership to the client's GitHub Organization or Account.
- [ ] **Environment Files:** Securely hand over all `.env` files (for both `client` and `server` environments) through a secure channel (e.g., password manager or secure vault). Do NOT commit these to GitHub.

## 3. Database & Backend Services
- [ ] **Firebase / Google Cloud Console:** Add the client's Google Account as an `Owner` in the Firebase Project settings. Once they have accepted, the VIR Technologies team can be downgraded to `Editor` or removed.
- [ ] **Firebase Admin SDK Key:** Securely hand over the `vault-f3d47-firebase-adminsdk-fbsvc-*.json` file if it is used for local scripts/migrations.

## 4. Payment Gateway
- [ ] **Cashfree Account:** Hand over the Master Account credentials.
- [ ] **API Keys:** Provide the Production App ID and Secret Keys. Instruct the client on how to rotate these keys if necessary.

## 5. Email & Communication APIs
- [ ] **Zoho Mail:** Hand over the Admin console credentials for managing `@surveyvault.com` email addresses.
- [ ] **Sender API:** Transfer ownership of the account used for automated marketing/transactional emails.
- [ ] **SMTP Credentials:** Provide the SMTP passwords used in the backend for automated sending.

## 6. Mobile Application Distribution
- [ ] **Google Play Console:** Transfer the Android app to the client's Google Play Developer account, or hand over the credentials to the dedicated developer account.
- [ ] **Keystore / Signing Keys:** Securely hand over the `.jks` or `.keystore` file used to sign the Android release build, along with its passwords. **Losing this key means the app cannot be updated in the future.**
- [ ] **Apple Developer Account (if applicable):** Hand over access to App Store Connect.

## 7. Application Access
- [ ] **Super Admin Account (AKA Master Admin):** Provide the primary login credentials for the SurveyVault platform with `admin` role privileges.
- [ ] **Subadmin Account (Optional/Test):** Provide credentials for at least one `subadmin` account so the client can verify staff dashboard functionality.

> [!CAUTION]
> Ensure all passwords and API keys are transmitted via a secure, encrypted channel (like 1Password, Bitwarden, or a secure note). Never send sensitive credentials via plain text email or Slack.
