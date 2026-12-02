# Batch 1.2 — Production Baseline and Compatibility Checklist

## Production baseline (inspected 2026-11-27, unauthenticated)

- URL: `https://www.thesurveyvault.com/` (authoritative deployed version).
- Verified public shell/title: "The Survey Vault | Professional Land Survey Services".
- Verified public text: professional land surveying services (topographical, boundary demarcation, building, road alignment, layout marking), "powered by Bharat Land Surveyors".
- Verified public navigation footer: `/`, `/contact-us`, `/privacy-policy`, `/terms`, `/refund-policy`.
- `/contact-us`, `/login`, `/client/files` return the same SPA shell; their rendered content depends on client-side JavaScript/auth and was **not** verified on the live site.
- Authenticated client, staff, subadmin, admin, payment, wallet, notification, and upload workflows were **not** tested on the live site (no authorized credentials). No claim is made about their live state beyond the local source.

## Local application inspected

- Frontend routes: `frontend/src/routes/AppRoutes.jsx` (public, auth, client, admin, subadmin, WhatsApp admin routes; `/client/files` renders `pages/client/Files.jsx` → `components/shared/RequestDocumentManager.jsx`).
- Firebase config: `frontend/src/services/firebase.js` uses project `vault-f3d47`, Functions region `asia-south1`; `backend/.firebaserc` uses the same project. No config/project ID changes in this batch.
- Backend: `backend/functions/index.js` and module tree (file/invoice/request/payment/subscription/notification triggers and callables).
- Rules: `backend/firestore.rules`, `backend/storage.rules`.
- Tests: `backend/functions/**/__tests__` (node:test), `backend/test/firestore.rules.test.js` (Firestore emulator), `frontend/src/services/__tests__` (node:test).

## Local vs deployed differences

- Public marketing copy/title/footer links in the local `Landing.jsx` / `Footer.jsx` match the production text inspected above.
- Local source contains substantially more authenticated routes and features than can be confirmed from the unauthenticated production shell; these are treated as production baseline features and preserved.
- No independent Batch 1 + Batch 1.1 report file is present in this workspace. The finding IDs H1–H6 and M1–M13 in the Batch 1.2 request are treated as the source of truth.

## Compatibility checklist (must remain true after changes)

- [x] No change to Firebase project ID, Functions region, Hosting config, Cashfree/WhatsApp configuration or credentials.
- [x] Existing public routes and marketing branding unchanged.
- [x] Existing client/staff/subadmin/admin routes and navigation paths unchanged (except M13 admin bell link correction to the already-existing `/admin/requests` route).
- [x] Existing Firestore collections, document IDs, field names, invoice/request numbering formats and callable names/signatures preserved; changes are additive validation or deterministic delivery only.
- [x] No production data writes, migrations, deletions, deployment, secret rotation, or live payment/WhatsApp calls.
- [x] Notifications remain readable by existing recipients; read state is never reset by retries.
- [x] Payment/invoice/wallet amounts, statuses and transaction history calculations are not modified.
- [x] Legitimate client, staff, subadmin and admin workflows remain authorized; security fixes reject only forged/unauthorized requests.
- [x] Verification is local-only: backend tests, Firestore rules emulator tests, frontend tests, lint, and production build.
