import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE_NAME = 'The Survey Vault';
const CANONICAL_ORIGIN = 'https://www.thesurveyvault.com';
const DEFAULT_OG_IMAGE = `${CANONICAL_ORIGIN}/logo.png`;

/**
 * SEOHead — Lightweight per-page SEO metadata manager.
 *
 * Sets document title, meta description, canonical URL, robots directive,
 * Open Graph, and Twitter Card tags. Cleans up on unmount to avoid stale tags
 * when navigating between routes.
 *
 * Props:
 *  - title       (string)  Page title — will be appended with " | The Survey Vault" if not already
 *  - description (string)  Meta description
 *  - canonical   (string)  Optional override for canonical path (defaults to current pathname)
 *  - robots      (string)  Robots directive (default: "index, follow")
 *  - ogType      (string)  OG type (default: "website")
 *  - ogImage     (string)  OG image URL (default: site logo)
 *  - noindex     (bool)    Shorthand — if true, sets robots to "noindex, nofollow"
 */
export default function SEOHead({
  title,
  description,
  canonical,
  robots,
  ogType = 'website',
  ogImage,
  noindex = false,
}) {
  const location = useLocation();
  const path = canonical || location.pathname;
  const canonicalUrl = `${CANONICAL_ORIGIN}${path === '/' ? '' : path}`;
  const fullTitle = title
    ? title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`
    : SITE_NAME;
  const robotsContent = noindex ? 'noindex, nofollow' : (robots || 'index, follow');
  const ogImageUrl = ogImage || DEFAULT_OG_IMAGE;

  useEffect(() => {
    // Title
    document.title = fullTitle;

    // Helper: set or create a meta tag
    const setMeta = (attr, attrValue, content) => {
      let el = document.querySelector(`meta[${attr}="${attrValue}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
      return el;
    };

    // Helper: set or create a link tag
    const setLink = (rel, href) => {
      let el = document.querySelector(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
      return el;
    };

    // Standard meta
    const metaDesc = setMeta('name', 'description', description || '');
    const metaRobots = setMeta('name', 'robots', robotsContent);

    // Canonical
    const linkCanonical = setLink('canonical', canonicalUrl);

    // Open Graph
    const ogTitleEl = setMeta('property', 'og:title', fullTitle);
    const ogDescEl = setMeta('property', 'og:description', description || '');
    const ogUrlEl = setMeta('property', 'og:url', canonicalUrl);
    const ogTypeEl = setMeta('property', 'og:type', ogType);
    const ogImageEl = setMeta('property', 'og:image', ogImageUrl);
    const ogSiteNameEl = setMeta('property', 'og:site_name', SITE_NAME);

    // Twitter Card
    const twCardEl = setMeta('name', 'twitter:card', 'summary_large_image');
    const twTitleEl = setMeta('name', 'twitter:title', fullTitle);
    const twDescEl = setMeta('name', 'twitter:description', description || '');
    const twImageEl = setMeta('name', 'twitter:image', ogImageUrl);

    // Cleanup: reset to defaults on unmount so stale meta doesn't persist
    return () => {
      document.title = SITE_NAME;
      metaDesc.setAttribute('content', '');
      metaRobots.setAttribute('content', 'index, follow');
      linkCanonical.setAttribute('href', CANONICAL_ORIGIN);
      ogTitleEl.setAttribute('content', SITE_NAME);
      ogDescEl.setAttribute('content', '');
      ogUrlEl.setAttribute('content', CANONICAL_ORIGIN);
      ogTypeEl.setAttribute('content', 'website');
      ogImageEl.setAttribute('content', DEFAULT_OG_IMAGE);
      twTitleEl.setAttribute('content', SITE_NAME);
      twDescEl.setAttribute('content', '');
    };
  }, [fullTitle, description, canonicalUrl, robotsContent, ogType, ogImageUrl]);

  return null; // This component renders nothing — it only manages <head>
}
