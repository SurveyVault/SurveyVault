const admin = require('firebase-admin');
const functions = require('firebase-functions');
const { PAYMENT_SECRETS } = require('./secrets');

// Initialize Admin SDK once
if (!admin.apps.length) {
  admin.initializeApp();
}

// ── Payment Functions ─────────────────────────────────────────────────────────
const { createOrder }          = require('./payments/createOrder');
const { verifyPayment }        = require('./payments/verifyPayment');
const { verifyVaultPayment }   = require('./payments/verifyVaultPayment');
const { payInvoiceViaWallet }  = require('./payments/payInvoiceViaWallet');
const { updateInvoiceStatus }  = require('./payments/updateStatus');
const { cashfreeWebhook }      = require('./payments/webhook');

// ── Cleanup Functions ─────────────────────────────────────────────────────────
const { deleteBlockedUsers }   = require('./cleanup/deleteBlockedUsers');

// ── Request Trigger Functions ─────────────────────────────────────────────────
const { onCreateRequest }      = require('./requests/onCreateRequest');
const { onRequestStatusChange } = require('./requests/onRequestStatusChange');

// ── User Trigger Functions ────────────────────────────────────────────────────
const { onUserWrite }          = require('./users/onUserWrite');
const { onUserStatusChange }   = require('./users/onUserStatusChange');
const { bulkCreateSubAdmins }  = require('./users/bulkCreateSubAdmins');
const { deleteUserData }       = require('./users/deleteUserData');
const { updateUserIdentifiers } = require('./users/updateUserIdentifiers');
const { issueIdentifierChangeProof } = require('./users/issueIdentifierChangeProof');

// ── Invoice Trigger Functions ─────────────────────────────────────────────────
const { onInvoiceCreate }      = require('./invoices/onInvoiceCreate');
const { onInvoiceUpdate }      = require('./invoices/onInvoiceUpdate');
const { createTokenInvoice }   = require('./invoices/createTokenInvoice');
const { createSubscriptionInvoice } = require('./invoices/createSubscriptionInvoice');
const { allocateSequentialId } = require('./system/allocateSequentialId');

// ── WhatsApp Bot Functions ────────────────────────────────────────────────────
const { whatsappWebhook }                       = require('./whatsapp/webhook');
const { sendInvoiceReminders }                  = require('./whatsapp/reminders');
const { sendWhatsAppMessage }                   = require('./whatsapp/sendWhatsAppMessage');
const { getWhatsAppStatus, setWhatsAppMockMode } = require('./whatsapp/whatsappStatus');
const { getWhatsAppLogs }                       = require('./whatsapp/whatsappLogs');
const { cleanupWhatsappIdempotency }            = require('./whatsapp/cleanupIdempotency');
const { updateWAConsent, getConsentedCustomers } = require('./whatsapp/waConsent');
const {
  createWATemplate, updateWATemplate,
  listWATemplates, archiveWATemplate, syncWATemplateStatus,
} = require('./whatsapp/waTemplates');
const { exchangeWhatsAppEmbeddedSignup } = require('./whatsapp/waEmbeddedSignup');
const {
  createWACampaign, executeCampaign, listWACampaigns,
} = require('./whatsapp/waCampaigns');
const { getBirthdaySettings, setBirthdaySettings } = require('./whatsapp/waBirthdaySettings');
const { sendBirthdayGreetings }                    = require('./whatsapp/sendBirthdayGreetings');
const {
  createFestivalEvent, updateFestivalEvent,
  archiveFestivalEvent, listFestivalEvents,
} = require('./whatsapp/waFestivalEvents');
const { sendFestivalGreetings }                    = require('./whatsapp/sendFestivalGreetings');

// ── Export HTTPS Callables ────────────────────────────────────────────────────
exports.createOrder = functions.runWith({ secrets: PAYMENT_SECRETS }).region('asia-south1').https.onCall(createOrder);
exports.verifyPayment = functions.runWith({ secrets: PAYMENT_SECRETS }).region('asia-south1').https.onCall(verifyPayment);
exports.verifyVaultPayment = functions.runWith({ secrets: PAYMENT_SECRETS }).region('asia-south1').https.onCall(verifyVaultPayment);
exports.payInvoiceViaWallet = functions.region('asia-south1').https.onCall(payInvoiceViaWallet);
exports.updateInvoiceStatus  = functions.region('asia-south1').https.onCall(updateInvoiceStatus);
exports.createTokenInvoice   = functions.region('asia-south1').https.onCall(createTokenInvoice);
exports.createSubscriptionInvoice = functions.region('asia-south1').https.onCall(createSubscriptionInvoice);
exports.sendWhatsAppMessage  = sendWhatsAppMessage;
exports.bulkCreateSubAdmins  = bulkCreateSubAdmins;
exports.deleteUserData       = functions.region('asia-south1').https.onCall(deleteUserData);
exports.updateUserIdentifiers = updateUserIdentifiers;
exports.issueIdentifierChangeProof = issueIdentifierChangeProof;
exports.allocateSequentialId = allocateSequentialId;

// ── Export Firestore Triggers ─────────────────────────────────────────────────
exports.onCreateRequest = onCreateRequest;
exports.onRequestStatusChange = onRequestStatusChange;
exports.onUserWrite = onUserWrite;
exports.onUserStatusChange = onUserStatusChange;
exports.onInvoiceCreate = onInvoiceCreate;
exports.onInvoiceUpdate = onInvoiceUpdate;

// ── File Trigger Functions ───────────────────────────────────────────────────
const { onFileCreate }         = require('./files/onFileCreate');
const { onFileStatusChange }   = require('./files/onFileStatusChange');
exports.onFileCreate = onFileCreate;
exports.onFileStatusChange = onFileStatusChange;

// ── Notification Trigger Functions (FCM Push) ────────────────────────────────
const { onNotificationCreate } = require('./notifications/onNotificationCreate');
const { createNotification } = require('./notifications/createNotification');
const { onSubscriptionCreate } = require('./notifications/onSubscriptionCreate');
const { onNotificationOutboxCreate } = require('./utils/notificationOutbox');
exports.onNotificationOutboxCreate = onNotificationOutboxCreate;
exports.onNotificationCreate = onNotificationCreate;
exports.createNotification = createNotification;
exports.onSubscriptionCreate = onSubscriptionCreate;

// ── Export Scheduled Functions ────────────────────────────────────────────────
exports.deleteBlockedUsers = deleteBlockedUsers;
exports.sendInvoiceReminders = sendInvoiceReminders;

const { processSubscriptions } = require('./payments/processSubscriptions');
exports.processSubscriptions = processSubscriptions;

const { scheduleReminders } = require('./notifications/scheduleReminders');
exports.scheduleReminders = scheduleReminders;

exports.whatsappWebhook        = whatsappWebhook;
exports.cashfreeWebhook        = cashfreeWebhook;
exports.getWhatsAppStatus      = getWhatsAppStatus;
exports.setWhatsAppMockMode    = setWhatsAppMockMode;
exports.getWhatsAppLogs        = getWhatsAppLogs;
exports.cleanupWhatsappIdempotency = cleanupWhatsappIdempotency;
exports.updateWAConsent        = updateWAConsent;
exports.getConsentedCustomers  = getConsentedCustomers;
exports.createWATemplate       = createWATemplate;
exports.updateWATemplate       = updateWATemplate;
exports.listWATemplates        = listWATemplates;
exports.archiveWATemplate      = archiveWATemplate;
exports.syncWATemplateStatus   = syncWATemplateStatus;
exports.exchangeWhatsAppEmbeddedSignup = exchangeWhatsAppEmbeddedSignup;
exports.createWACampaign       = createWACampaign;
exports.executeCampaign        = executeCampaign;
exports.listWACampaigns        = listWACampaigns;
exports.getBirthdaySettings    = getBirthdaySettings;
exports.setBirthdaySettings    = setBirthdaySettings;
exports.sendBirthdayGreetings  = sendBirthdayGreetings;
exports.createFestivalEvent    = createFestivalEvent;
exports.updateFestivalEvent    = updateFestivalEvent;
exports.archiveFestivalEvent   = archiveFestivalEvent;
exports.listFestivalEvents     = listFestivalEvents;
exports.sendFestivalGreetings  = sendFestivalGreetings;

// -- Auth Functions --
const { requestEmailOTP, verifyEmailOTP } = require('./auth/emailOtp');
const { resetUserPIN } = require('./auth/resetPin');
exports.requestEmailOTP = requestEmailOTP;
exports.verifyEmailOTP = verifyEmailOTP;
exports.resetUserPIN = resetUserPIN;

// ── Email Trigger Functions ───────────────────────────────────────────────────
const { onMailCreate } = require('./email/onMailCreate');
exports.onMailCreate = onMailCreate;

// ── AI Functions ─────────────────────────────────────────────────────────────
const {
  extractDocumentDetails,
  extractTextDetails,
} = require('./ai/documentExtraction');
exports.extractDocumentDetails = extractDocumentDetails;
exports.extractTextDetails = extractTextDetails;

// ── Referral Functions ───────────────────────────────────────────────────────
const { redeemPoints } = require('./referrals/redeemPoints');
const { expirePoints } = require('./referrals/expirePoints');
exports.redeemPoints = redeemPoints;
exports.expirePoints = expirePoints;