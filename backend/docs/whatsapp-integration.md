# WhatsApp Cloud API Integration

Last updated: November 2026

This document describes the WhatsApp integration in `functions/whatsapp/`. The integration is
safe-by-default: mock mode is ON unless `settings/whatsapp.mockMode` is explicitly `false`.

## Architecture

| Area | Entry point | Notes |
| --- | --- | --- |
| Manual send | `sendWhatsAppMessage` | Admin callable. Sends text or an approved template. |
| Webhook | `whatsappWebhook` | Meta POST/GET webhook in `asia-south1`. HMAC verified. |
| Invoice reminders | `sendInvoiceReminders` | Daily 09:00 IST pub/sub. |
| Birthday greetings | `sendBirthdayGreetings` | Daily 08:00 IST pub/sub. |
| Festival greetings | `sendFestivalGreetings` | Daily 08:00 IST pub/sub. |
| Campaigns | `createWACampaign`, `executeCampaign`, `listWACampaigns` | Admin callables. |
| Templates | `createWATemplate`, `updateWATemplate`, `listWATemplates`, `archiveWATemplate`, `syncWATemplateStatus` | Admin callables. |
| Consent | `updateWAConsent`, `getConsentedCustomers` | Admin callables. |
| Status / logs | `getWhatsAppStatus`, `setWhatsAppMockMode`, `getWhatsAppLogs` | Admin callables. |
| Embedded Signup | `exchangeWhatsAppEmbeddedSignup` | Coexistence onboarding. |

Shared helpers live in `functions/whatsapp/waShared.js`:

- phone normalization and variants;
- Graph API URL building (default `v25.0`, override with `WHATSAPP_GRAPH_API_VERSION`);
- template name/language/parameter validation and payload building;
- consent evaluation and audit helpers;
- idempotency claims and masked send logging;
- IST calendar math.

## Consent model

The only authoritative consent source is the user document:

```text
users/{uid}.whatsapp_consent === true
users/{uid}.whatsapp_opted_out !== true
```

Rules enforced by the backend:

- A recipient with no consent gets `permission-denied`.
- A recipient who opted out gets `permission-denied`.
- If a phone number matches zero customer records, the send fails with `failed-precondition`.
- If a phone number matches more than one customer record, the send is refused instead of guessing.
- Frontend consent values are never trusted; every automatic send re-checks the current user document.
- Campaign execution re-checks consent for each recipient at execution time, not only at creation.

Consent changes are recorded in `whatsapp_consent_events` with actor, source, keyword, and masked
phone. This collection is append-only.

### Inbound opt-out and opt-in

The webhook handles text keywords before any AI reply:

- Opt-out: `STOP`, `UNSUBSCRIBE`, `CANCEL`, `END`, `QUIT` (case-insensitive, punctuation tolerated).
- Opt-in request: `START`, `SUBSCRIBE`, `OPT IN`, `OPTIN`, `UNSTOP`.
- Opt-in confirmation: `YES`, `CONFIRM`.

Opt-out is immediate and sets:

```text
whatsapp_consent = false
whatsapp_opted_out = true
whatsapp_opt_out_at = <timestamp>
whatsapp_opt_out_source = "inbound_webhook"
```

Re-subscription is two-step: the user must first send an opt-in request keyword and then reply
`YES` within 24 hours. A bare `YES` without a pending request does not change consent. No inbound
message can silently override an opt-out. If the phone is unknown or ambiguous, no preference is
changed and the user is told to contact support.

Every inbound webhook message is de-duplicated by Meta message ID in `whatsapp_webhook_events`.
Duplicate deliveries are acknowledged with HTTP 200 and ignored.

### 24-hour service window

`whatsapp_conversations/{normalizedPhone}` stores `lastInboundAt` for each customer. Free-form text
is allowed in live mode only when the last inbound message was less than 24 hours ago. Outside the
window, business-initiated messages must use an approved template.

## Templates

Local templates live in `wa_templates`:

```text
name, body, category, language, metaName, variables,
metaStatus: draft | pending | approved | rejected,
metaTemplateId, metaSyncedAt, archived, createdAt, updatedAt, createdBy
```

- `metaName` is the name submitted to Meta. It defaults to a slug of the local name and must match
  `^[a-z0-9_]{1,512}$`.
- `language` defaults to `en` and may be a code such as `en_US`.
- Body variables are `{{word}}` tokens. Live template sends require every variable to be provided.
- Live sends require `metaStatus === 'approved'`. Mock sends can use drafts.
- Admins cannot manually mark a template as approved. `updateWATemplate` rejects a client-supplied
  `metaStatus`.
- `syncWATemplateStatus` calls `GET /{wabaId}/message_templates` and copies the real status,
  Meta template ID, and category onto local documents. It requires `WHATSAPP_WABA_ID` (or
  `settings/whatsapp.wabaId`) and `WHATSAPP_API_TOKEN`.
- Editing a template body resets `metaStatus` to `draft` and clears `metaTemplateId`.

## Send pipeline

`sendWhatsAppMessage` accepts:

```json
{
  "phone": "9876543210",
  "messageType": "text",
  "message": "Hello",
  "idempotencyKey": "optional-key"
}
```

or

```json
{
  "phone": "9876543210",
  "messageType": "template",
  "templateId": "template-doc-id",
  "templateParams": { "name": "Ravi", "amount": "5000" },
  "idempotencyKey": "optional-key"
}
```

The pipeline:

1. Requires an admin user via `assertAdminRole`.
2. Normalizes the phone and resolves an authoritative consent record.
3. In live mode, checks the 24-hour window for free-form text.
4. Claims the idempotency key atomically. Fresh completed keys return the cached result; concurrent
   claims return `already-exists`; failed records can be retried.
5. In mock mode, writes a mocked send log and returns without calling Meta.
6. In live mode, requires `WHATSAPP_API_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, sends via Graph API,
   and records the message ID.
7. Writes a masked send log to `whatsapp_send_log` (last four digits only).

## Scheduled automation

All scheduled functions run in `Asia/Kolkata`.

- Invoice reminders run at 09:00 daily. Only pending invoices at 3, 6, or 9 calendar days overdue
  are considered. Each invoice/milestone/date combination is idempotent. Live mode requires
  `settings/whatsapp.invoiceReminderTemplateId` to point to an approved template.
- Birthday greetings run at 08:00 daily. The target date respects `settings/wa_birthday.daysBefore`.
  Live mode requires an approved template.
- Festival greetings run at 08:00 daily for non-archived `wa_festival_events` whose date is today.
  Live mode requires an approved template per event.

Automatic handlers re-fetch each user document immediately before sending and skip deleted,
unconsented, opted-out, non-client, or phone-less records. Per-recipient failures do not abort the
whole run. Counts are logged and returned.

## Campaigns

`createWACampaign` resolves recipients server-side, stores a template snapshot (including
`metaName`, `language`, and `metaStatus`), and creates one `wa_campaign_recipients` document per
user. `executeCampaign`:

- only runs draft campaigns;
- requires an approved template in live mode;
- re-checks consent and opt-out from the current user document;
- skips ineligible recipients and records the reason;
- records `sentCount`, `failedCount`, and `skippedCount`.

## Embedded Signup (Coexistence)

`exchangeWhatsAppEmbeddedSignup` links an existing WhatsApp Business number. It expects:

```json
{
  "code": "<Meta authorization code>",
  "sessionInfo": {
    "wabaId": "<waba_id>",
    "phoneNumberId": "<phone_number_id>",
    "businessId": "<business_id>"
  }
}
```

Backend behavior:

1. Requires an admin user.
2. Exchanges the code at `oauth/access_token` using `WHATSAPP_APP_ID` and `WHATSAPP_APP_SECRET`.
3. Subscribes the app to the WABA with `POST /{wabaId}/subscribed_apps`.
4. Discovers the phone number with `GET /{wabaId}/phone_numbers`.
5. Stores non-secret identifiers in `settings/whatsapp`:
   `wabaId`, `phoneNumberId`, `phoneDisplayNumber`, `businessId`, `coexistence: true`.
6. Never stores the exchanged token. A permanent system-user token must be stored as the
   `WHATSAPP_API_TOKEN` secret.

The frontend page is `frontend/src/pages/admin/whatsapp/WAEmbeddedSignup.jsx`, route
`/admin/whatsapp/embedded-signup`. It loads the Facebook JS SDK and opens Embedded Signup with
`featureType: 'whatsapp_business_app_onboarding'`. Required Vite variables:

```text
VITE_WHATSAPP_APP_ID
VITE_WHATSAPP_CONFIG_ID
VITE_WHATSAPP_GRAPH_VERSION (optional, default v25.0)
```

Do not treat the account as operational until a real send has been tested after the permanent
token secret is configured. Coexistence onboarding must be verified in the Meta dashboard.

## Firebase secrets

Configure with the Firebase CLI; never commit values:

```text
WHATSAPP_API_TOKEN
WHATSAPP_PHONE_NUMBER_ID
WHATSAPP_APP_SECRET
WHATSAPP_VERIFY_TOKEN
WHATSAPP_APP_ID
WHATSAPP_WABA_ID
GEMINI_API_KEY
```

Optional: `WHATSAPP_GRAPH_API_VERSION`.

## Firestore collections

| Collection | Purpose | Client access |
| --- | --- | --- |
| `whatsapp_send_log` | Masked send audit | Admin read only |
| `whatsapp_idempotency` | Atomic send/dedupe keys | No client access |
| `whatsapp_conversations` | Inbound window timestamps | Admin read only |
| `whatsapp_webhook_events` | Inbound dedupe | Admin read only |
| `whatsapp_consent_events` | Consent audit | Admin read only |
| `wa_templates` | Templates and Meta status | Admin read only |
| `wa_campaigns` | Campaigns and recipients | Admin read only |
| `wa_festival_events` | Festival schedule | Admin read only |

## Safety notes

- Mock mode is the default. Never enable live mode without a deliberate admin action.
- Never log or return WhatsApp tokens, app secrets, or verify tokens.
- Never trust phone numbers, consent flags, roles, or mock-mode flags supplied by the frontend.
- Keep the webhook HMAC signature verification enabled.
- A failed automatic send is at-most-once for birthday/festival idempotency claims. Re-run after
  investigating rather than deleting audit records.
- Do not disconnect or re-register the existing WhatsApp Business number during Coexistence setup.

## Tests

Run from `backend/functions/`:

```powershell
npm test
```

The test suite uses Node's built-in test runner and offline Firebase Admin initialisation.
