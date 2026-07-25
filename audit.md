# Site Audit Report
**Date:** 2026-06-30
**Project:** SurveyVault / Bharat Land Surveyors
**Detected stack:** React 18, Vite 4, TailwindCSS 3, Firebase 10, Capacitor 5
**Detected audience/goal:** Service request portal/dashboard for land surveying clients in India (bilingual English/Telugu).
**Design system maturity:** Partially tokenized — `tailwind.config.js` defines semantic tokens (`primary`, `surface`, `muted`), but components heavily leak raw Tailwind colors (e.g., `bg-amber-400`, `text-slate-500`).

---

## Anti-Pattern Verdict
Does this look AI-generated? **Yes, heavily.**
Specific tells:
- **"Premium" comment artifacts:** `index.css` is littered with comments like `/* Premium Outfit-style utility classes */` and `/* Custom Scrollbar - Subdued for premium feel */`, which is a classic LLM signature.
- **Glassmorphism as decoration:** Arbitrary use of `glass-panel` (`bg-white/80 backdrop-blur-md`) without functional purpose.
- **Generic semantic naming clash:** The config tries to emulate `shadcn/ui` variable names (`background`, `foreground`, `muted`), but the components ignore them and use raw Tailwind colors (`emerald-50`, `amber-400`, `slate-900`) anyway (e.g., throughout `Requests.jsx` and `ServiceRequestModal.jsx`).
- **Overuse of card layouts:** Every distinct piece of data is wrapped in a rounded, bordered, shadowed container rather than using whitespace and dividers structurally.

---

## Audit Health Score

| # | Dimension | Score | Key finding |
|---|-----------|-------|-------------|
| 1 | Accessibility | 1/4 | Modals lack ARIA roles/focus-traps; form inputs lack explicit `<label htmlFor>` pairing. |
| 2 | Performance | 2/4 | Giant monolithic components (`ServiceRequestModal`) trigger massive re-renders on every keystroke. |
| 3 | Security | 3/4 | No glaring XSS/injection vulnerabilities found in client code; relies safely on Firebase SDK. |
| 4 | Theming & design system | 2/4 | Semantic tokens exist but are routinely bypassed for hardcoded Tailwind palette colors. |
| 5 | Responsive design | 3/4 | Mostly fluid, but touch targets on mobile (like modal close buttons) are too small (32x32px). |
| 6 | Anti-patterns | 1/4 | Heavy reliance on AI-generated UI boilerplate over intentional, custom design systems. |
| | **Total** | **12/24** | **Acceptable** |

**Legal & compliance flags:** Privacy Policy **missing** · Terms **missing** · Cookie consent **missing** · GDPR signals **n/a (India market)** · COPPA **n/a**

---

## Executive Summary
SurveyVault is a functional, hybrid web/mobile portal built on a modern stack (React/Vite/Capacitor/Firebase). While it operates smoothly for happy-path user flows and correctly handles complex states (like multi-step forms and file uploads), it suffers from deep accessibility gaps and architectural tech debt common to AI-generated codebases. The UI relies too heavily on raw Tailwind classes rather than the defined design tokens, making future theming impossible. Critical legal safeguards (Privacy Policy, Terms of Service) are missing, exposing the business to liability when handling sensitive user location and personal data.

Total findings by severity: P0 **1** · P1 **3** · P2 **4** · P3 **2**

---

## Quick Wins
The highest-impact issues that are also straightforward to fix:
1. **Fix touch target sizes** (P2) — Change modal close buttons from `w-8 h-8` to `w-11 h-11` for mobile usability.
2. **Add ARIA roles to modal** (P1) — Add `role="dialog"` and `aria-modal="true"` to `ServiceRequestModal` container.
3. **Prevent accidental modal closure** (P1) — Remove `onClick={onClose}` from the modal backdrop to prevent data loss.

---

## Findings

### P0 — Blocking

#### Missing Legal & Privacy Framework
- **Category:** Legal & compliance
- **Location:** Global
- **Issue:** No Privacy Policy or Terms of Service links are provided anywhere in the authentication flow or dashboard footer.
- **User impact:** Users have no legal assurance of how their sensitive land, location, and payment data is handled.
- **Fix:** Draft and publish a Privacy Policy and Terms of Service. Link them prominently in the footer and require agreement during sign-up/onboarding.

### P1 — Major

#### Missing Focus Trap & ARIA properties in Modals
- **Category:** Accessibility
- **Location:** `ServiceRequestModal.jsx:355`
- **Issue:** The modal backdrop and container lack `role="dialog"`, `aria-modal="true"`, and a focus trap. 
- **User impact:** Screen reader users will not be informed they are in a modal and can accidentally navigate to the obscured background content, causing severe confusion.
- **Fix:** Use a dedicated library like `@radix-ui/react-dialog` or implement a custom focus trap, and add appropriate ARIA attributes.

#### Accidental Data Loss on Modal Backdrop Click
- **Category:** User control and freedom
- **Location:** `ServiceRequestModal.jsx:355`
- **Issue:** The `ServiceRequestModal` binds `onClick={onClose}` to the dark backdrop.
- **User impact:** If a user accidentally taps outside the modal after spending 5 minutes filling out a 5-step form and uploading files, the modal closes silently and all progress is lost.
- **Fix:** Remove the backdrop click handler, or add a `window.confirm` "Are you sure you want to discard your changes?" if the form is dirty.

#### Unlinked Form Labels
- **Category:** Accessibility
- **Location:** `ServiceRequestModal.jsx:73` (Field component)
- **Issue:** The `<label>` element does not use the `htmlFor` attribute to link to its corresponding `<input id="...">`. 
- **User impact:** Clicking the label does not focus the input. Screen readers do not reliably announce the label when the input receives focus.
- **Fix:** Pass a unique `id` to the `Field` component, apply it to the `htmlFor` on the label, and pass the same `id` down to the input.

### P2 — Minor

#### Massive Re-renders in Multi-step Forms
- **Category:** Performance
- **Location:** `ServiceRequestModal.jsx`
- **Issue:** The modal holds all form state (`app`, `loc`, `message`, `categoryFiles`) at the top level of a giant 700+ line component.
- **User impact:** Typing a single character in the "Applicant Name" field triggers a full re-render of the entire modal, including the Map component and file lists, which can cause input lag on low-end Android devices.
- **Fix:** Split the form steps into separate child components and use React Hook Form to manage state without triggering top-level re-renders on every keystroke.

#### Touch Targets Too Small
- **Category:** Responsive design
- **Location:** `ServiceRequestModal.jsx:364`
- **Issue:** The modal close button is sized at `w-8 h-8` (32x32px).
- **User impact:** Mobile users, especially those with limited dexterity, will struggle to tap the close button without hitting nearby elements.
- **Fix:** Increase the size to at least 44x44px (e.g., `w-11 h-11` or add padding).

#### Hardcoded Tailwind Colors Defeat Theming
- **Category:** Theming & design system
- **Location:** Global (e.g., `Requests.jsx`, `ServiceRequestModal.jsx`)
- **Issue:** Despite defining semantic tokens in `tailwind.config.js` (`primary`, `surface`, `muted`), components extensively hardcode colors like `amber-400`, `emerald-500`, and `slate-50`.
- **User impact:** None currently, but if the business rebrands or introduces a dark mode, the UI will break completely and require hundreds of manual find-and-replaces.
- **Fix:** Map `amber-400` to a semantic token (e.g., `warning` or `brand`) in the config and use that token exclusively.

#### Error Recovery Focus Missing
- **Category:** Error recovery
- **Location:** `ServiceRequestModal.jsx:174` (`handleNext`)
- **Issue:** When validation fails, an error message is set in state, but focus remains wherever it was.
- **User impact:** Keyboard and screen reader users won't know which specific field caused the error without manually searching the form.
- **Fix:** Use a ref to focus the first invalid input when validation fails.

### P3 — Polish

#### Expand/Collapse Chevron Lacks ARIA
- **Category:** Accessibility
- **Location:** `Requests.jsx:234`
- **Issue:** The accordion toggle for request details does not use `aria-expanded={isExpanded}`.
- **User impact:** Screen reader users don't know if activating the control will open or close content.
- **Fix:** Add `aria-expanded={isExpanded}` and `aria-controls="content-id"`.

#### Missing Icon `aria-hidden`
- **Category:** Accessibility
- **Location:** Global
- **Issue:** Lucide icons are used decoratively but lack `aria-hidden="true"`.
- **User impact:** Some screen readers may announce unnecessary or confusing structural elements.
- **Fix:** Add `aria-hidden="true"` to all decorative `<svg>` and `Lucide` icon instances.

---

## Systemic Patterns
- **Monolithic Component Architecture:** Complex features like `ServiceRequestModal` are built as massive, single-file monoliths (700+ lines). This pattern guarantees performance bottlenecks (prop drilling, unnecessary re-renders) and makes testing impossible.
- **Token Bypass:** The design system is defined in `tailwind.config.js` but completely ignored in practice. Developers are using raw Tailwind colors, indicating a lack of enforcement (e.g., via ESLint plugins like `eslint-plugin-tailwindcss` with custom rules).
- **A11y Afterthought:** Across the board, ARIA attributes, semantic HTML pairings (labels to inputs), and keyboard focus management are missing. The app is built visually first, with accessibility completely ignored.

---

## Strengths
1. **Bilingual Support (Localization):** The UI intelligently surfaces both English and Telugu labels directly (e.g., "Service Type / సేవ రకం"), which perfectly targets the local user base without requiring complex i18n toggling.
2. **Framer Motion Integration:** The use of `<AnimatePresence>` and `layout` props in `Requests.jsx` provides a very smooth, premium feel when filtering lists and expanding accordions, without feeling overly heavy.
3. **Safe Storage Handling:** Image compression is implemented via `browser-image-compression` *before* uploading to Firebase Storage, which saves user bandwidth and cuts cloud costs effectively.

---

## Recommended Priority Order
1. **Add Privacy Policy and Terms of Service (P0)** — Protects the business from immediate legal liability.
2. **Remove Modal Backdrop onClick Closure (P1)** — Prevents frustrating user data loss during the critical conversion funnel.
3. **Implement Basic ARIA on Modals and Forms (P1)** — Unblocks screen reader users from using the core service.
4. **Fix Mobile Touch Targets (P2)** — Quick win that significantly improves the mobile app experience.
5. **Refactor ServiceRequestModal to use React Hook Form (P2)** — Eliminates performance lag on low-end devices and makes the codebase maintainable.
