const TRUSTED_META_ORIGINS = new Set([
  'https://www.facebook.com',
  'https://web.facebook.com',
  'https://m.facebook.com',
  'https://facebook.com',
]);

export function isAllowedFacebookOrigin(origin) {
  return TRUSTED_META_ORIGINS.has(origin);
}
