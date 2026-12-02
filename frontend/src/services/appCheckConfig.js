export function shouldInitializeWebAppCheck({ isNativePlatform, siteKey, isBrowser }) {
  return Boolean(!isNativePlatform && siteKey && isBrowser);
}
