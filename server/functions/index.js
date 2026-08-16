const admin = require('firebase-admin');
const functions = require('firebase-functions');

// Initialize Admin SDK once
admin.initializeApp();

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

// ── Invoice Trigger Functions ─────────────────────────────────────────────────
const { onInvoiceCreate }      = require('./invoices/onInvoiceCreate');
const { onInvoiceUpdate }      = require('./invoices/onInvoiceUpdate');

// ── WhatsApp Bot Functions ────────────────────────────────────────────────────
const { whatsappWebhook }      = require('./whatsapp/webhook');
const { sendInvoiceReminders } = require('./whatsapp/reminders');
const { sendWhatsAppMessage }  = require('./whatsapp/sendWhatsAppMessage');

// ── Export HTTPS Callables ────────────────────────────────────────────────────
exports.createOrder = functions.region('asia-south1').https.onCall(createOrder);
exports.verifyPayment = functions.region('asia-south1').https.onCall(verifyPayment);
exports.verifyVaultPayment = functions.region('asia-south1').https.onCall(verifyVaultPayment);
exports.payInvoiceViaWallet = functions.region('asia-south1').https.onCall(payInvoiceViaWallet);
exports.updateInvoiceStatus  = functions.region('asia-south1').https.onCall(updateInvoiceStatus);
exports.sendWhatsAppMessage  = sendWhatsAppMessage;
exports.bulkCreateSubAdmins  = bulkCreateSubAdmins;
exports.deleteUserData       = functions.region('asia-south1').https.onCall(deleteUserData);
exports.updateUserIdentifiers = updateUserIdentifiers;

// ── Export Firestore Triggers ─────────────────────────────────────────────────
exports.onCreateRequest = onCreateRequest;
exports.onRequestStatusChange = onRequestStatusChange;
exports.onUserWrite = onUserWrite;
exports.onUserStatusChange = onUserStatusChange;
exports.onInvoiceCreate = onInvoiceCreate;
exports.onInvoiceUpdate = onInvoiceUpdate;

// ── File Trigger Functions ───────────────────────────────────────────────────
const { onFileCreate }         = require('./files/onFileCreate');
exports.onFileCreate = onFileCreate;

// ── Notification Trigger Functions (FCM Push) ────────────────────────────────
const { onNotificationCreate } = require('./notifications/onNotificationCreate');
exports.onNotificationCreate = onNotificationCreate;

// ── Export Scheduled Functions ────────────────────────────────────────────────
exports.deleteBlockedUsers = deleteBlockedUsers;
exports.sendInvoiceReminders = sendInvoiceReminders;

const { processSubscriptions } = require('./payments/processSubscriptions');
exports.processSubscriptions = processSubscriptions;

const { scheduleReminders } = require('./notifications/scheduleReminders');
exports.scheduleReminders = scheduleReminders;

exports.whatsappWebhook = whatsappWebhook;
exports.cashfreeWebhook = cashfreeWebhook;

// -- Auth Functions --
const { requestEmailOTP, verifyEmailOTP } = require('./auth/emailOtp');
const { resetUserPIN } = require('./auth/resetPin');
exports.requestEmailOTP = requestEmailOTP;
exports.verifyEmailOTP = verifyEmailOTP;
exports.resetUserPIN = resetUserPIN;

// ── Email Trigger Functions ───────────────────────────────────────────────────
const { onMailCreate } = require('./email/onMailCreate');
exports.onMailCreate = onMailCreate;

// ── Referral Functions ───────────────────────────────────────────────────────
const { redeemPoints } = require('./referrals/redeemPoints');
const { expirePoints } = require('./referrals/expirePoints');
exports.redeemPoints = redeemPoints;
exports.expirePoints = expirePoints;