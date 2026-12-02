'use strict';

const ROUTE_PATTERNS = [
  /^\/$/,
  /^\/client\/(?:dashboard|services(?:\/[^/]+)?|files|invoice|profile|versions|requests|vault|referrals|subscriptions|govt-links|calculator|call-experts)$/,
  /^\/admin\/(?:dashboard|clients|client\/[^/]+|payments|offers|requests|services|subscriptions|form-settings|gift-requests|govt-links|call-experts|team|contacts|calculator|schedule|backup|profile|referrals|whatsapp\/[a-z-]+)$/,
  /^\/subadmin\/(?:dashboard|client\/[^/]+|referrals|requests)$/,
  /^\/(?:signup|login|forgot-password|recover-account|verify-email-link|verify-otp|invoice\/[^/]+|payment-status|pay\/[^/]+|contact-us|delete-account|privacy-policy|refund-policy|terms)$/,
];

function isAllowedNotificationLink(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) {
    return false;
  }
  if (value.length > 300 || /[\\\u0000-\u001f\u007f]/.test(value) || value.includes('://') || value.includes('@')) {
    return false;
  }

  const pathname = value.split(/[?#]/, 1)[0];
  return ROUTE_PATTERNS.some((pattern) => pattern.test(pathname));
}

module.exports = { isAllowedNotificationLink };
