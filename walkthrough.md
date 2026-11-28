# Security Summary

Repara has been hardened end-to-end across authentication, admin access control, secrets hygiene, form anti-spam protection, query performance, and technical SEO while preserving all marketplace, messaging, business workspace, and admin workflows.

## 1. Secrets & Credential Scrubbing
- **Frontend & Configuration Hygiene**: Removed hardcoded Supabase keys, fallback admin passcodes, seeded demo phone passcodes, and inline token literals from client code (`src/services/supabase.ts`, `src/pages/AuthPage.tsx`, `src/context/AuthContext.tsx`, `.env.example`, and `firebase-applet-config.json`).
- **Server-Managed Secrets**: Admin passcodes, session signing secrets, Supabase service credentials, Gemini keys, and email/SMS provider keys live strictly on the Express backend (`server.ts`) via environment variables or `scrypt`-salted storage, with ephemeral cryptographically random runtime session keys when `SESSION_SIGNING_SECRET` is omitted.
- **HttpOnly Cookie Sessions**: Authentication tokens are stored in `HttpOnly`, `SameSite` cookies rather than `localStorage`, and client startup clears legacy token/admin keys.

## 2. Mandatory Admin Two-Factor Authentication (2FA) & Route Locking
- **Two-Stage Admin Sign-In**: All admin (`OCTOPUS INC` / `role === 'admin'`) logins require passcode verification followed by a mandatory 2FA challenge before any admin session cookie or token is issued.
- **TOTP, Backup Codes, & Email OTP**: Supports RFC 6238 6-digit Authenticator TOTP codes (`otpauth://` QR provisioning), 6 single-use `scrypt`-hashed backup recovery codes, and optional Resend email OTP delivery.
- **First-Time Initialization Flow**: If no admin passcode exists yet, `/api/auth/admin/setup` permits one-time admin initialization and immediate 2FA enrollment (`409 Conflict` once configured).
- **Server & Route Enforcement**: Every `/api/admin/*` route enforces `requireAdmin` (verifying `role === 'admin'` AND `twoFactorVerified === true`), and `/admin` and `/business-dashboard` routes are guarded on the client via `AdminGatekeeper` and `BusinessGatekeeper`.

## 3. Data Privacy, PII/KYC Projection & Account Security
- **Public Profile Projection**: `projectProfile()` filters public `/api/users`, `/api/gigs`, and `/api/reviews` responses so emails, phone numbers, KYC identity documents, selfie videos, private business registrations, and PIN hashes are only visible to the profile owner or a verified admin.
- **Masked PIN Reset**: `/api/auth/request-pin-reset` generates short-lived expiring 6-digit codes with strict attempt limits and returns only masked delivery hints (`te•••@example.cm`), never exposing raw reset codes or phone numbers in API responses.
- **Safe URL & Header Protections**: External business links enforce `https?://` validation (`safeWebsiteHref`), Express applies security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and frame-ancestors CSP), and file uploads enforce MIME type, extension, and size validation (`5 MB` images / `25 MB` video).

## 4. Universal Anti-Spam Protection Across Every Form
- **Client & Server Defense-in-Depth**: Built `useSpamGuard` + `<HoneypotField />` (`src/utils/spamProtection.tsx`) and paired them with Express `verifyAntiSpam()` and tiered rate limiters across every interactive form:
  - Sign-in, Sign-up, Admin Setup, 2FA Verification, and PIN Reset (`src/pages/AuthPage.tsx`)
  - Gig creation/editing (`src/components/CreateGigModal.tsx`)
  - Direct Hire modal (`src/pages/BuyerHome.tsx`)
  - Profile settings & KYC verification (`src/components/ProfileModal.tsx`, `src/components/VerificationModal.tsx`)
  - Business workspace Invite, Create Folder, and Request Quote modals (`src/pages/BusinessDashboard.tsx`)
  - Reviews & ratings (`src/components/ServiceReviewModal.tsx`, `src/components/RatingModal.tsx`)
  - Direct messages, AI repair chat, and smart diagnostic search (`src/components/MessagesModal.tsx`, `src/components/AiChat.tsx`, `src/components/SmartDiagnoseSearch.tsx`)

## 5. SEO Metadata & Structured Data
- **Complete Page & Social Metadata**: Configured localized `<title>` (30–60 characters), `<meta name="description">`, canonical URLs, `noindex` flags on private dashboards, OpenGraph tags, Twitter Cards, and Schema.org JSON-LD in `index.html` and dynamically per route/tab via `usePageSeo` (`src/utils/seo.ts`).

## 6. N+1 Query & UI Lookup Elimination
- **Relational Server Joins**: Updated `/api/gigs`, `/api/orders/user/:userId`, `/api/reviews/:providerId`, and `/api/messages/:userId` in `server.ts` to batch/join related seller, buyer, and gig metadata in a single server pass with `O(1)` lookup maps instead of sequential per-row queries.
- **Zero Full-Table Scans in Modals & Lists**: Eliminated the `backend.getUsers()` scan in `src/components/MessagesModal.tsx` (consuming server-joined participant names/avatars directly) and replaced `users.find()` / `gigs.find()` loops in `src/pages/BuyerHome.tsx`, `src/pages/SellerDashboard.tsx`, and `src/pages/AdminDashboard.tsx` with memoized `Map` indexes and server-joined fields. Polling intervals were also reduced from 2.5s to 20s while preserving event-driven updates.

---

## PoC Verification

All static audits, compilation checks, and live HTTP tests were executed against the running Express + Vite server on `http://localhost:3000`:

1. **Build & TypeScript Verification**
   - `npm run build` (`vite build` + `esbuild server.ts`): **Passed** (clean production bundle).
   - `npx tsc --noEmit` (`lint_applet`): **Passed** with `0` errors.

2. **Codebase Secret & Anti-Spam Coverage Audits**
   - Scanned `src/`, `server.ts`, `index.html`, `.env.example`, and `firebase-applet-config.json` for legacy hardcoded admin passcodes, JWT literals, API keys, and preview tokens: **0 leaked secrets** found (only defensive `localStorage.removeItem(...)` cleanup calls remain in `AuthContext.tsx`).
   - Verified every `<form>` across `src/` mounts `<HoneypotField />` and routes submissions through `useSpamGuard` + server `verifyAntiSpam`.
   - Verified `0` remaining `users.find()` or `gigs.find()` loops across `src/`.

3. **Live HTTP Verification (`http://localhost:3000`)**
   - **HTML SEO & Security Headers**: `GET /` returned `200`, confirming `<title>`, `<meta name="description">`, `og:title`, Schema.org JSON-LD, and `X-Content-Type-Options: nosniff`.
   - **Unauthenticated & Pre-2FA Admin Rejection**: `GET /api/admin/all-gigs`, `POST /api/admin/verify-user`, and `GET /api/admin/2fa-status` returned `403` when unauthenticated or prior to completing 2FA.
   - **Admin Setup & Mandatory 2FA Flow**:
     - `POST /api/auth/admin/setup` returned `200` with `requiresTwoFactor: true` and issued `0` session cookies prior to 2FA verification.
     - `POST /api/auth/admin/verify-2fa` with a computed RFC 6238 TOTP code returned `200`, issued `6` backup recovery codes, and set an `HttpOnly` `repara_admin_session` cookie.
     - Subsequent `GET /api/admin/2fa-status` and `GET /api/admin/security-status` with that cookie returned `200` (`enrolled: true`).
     - Second admin `POST /api/auth/login` returned `200` with `requiresTwoFactor: true` and withheld `manualSecret`; verifying with a single-use backup code succeeded (`200`) and decremented `remainingBackupCodes` from `6` to `5`.
   - **PII Projection & Relational Joins**:
     - `GET /api/users` returned public profiles with `leakedPII: false` (no emails, phones, KYC media, or PIN hashes).
     - `GET /api/gigs` returned joined safe seller objects (`allJoinedSafe: true`) with zero seller email or phone exposure.
     - `POST /api/auth/request-pin-reset` returned `200` with only a masked contact hint (`te•••@example.cm`) and no reset code or raw phone number.
   - **Anti-Spam Enforcement**:
     - `POST /api/auth/register` with a populated `_hp` honeypot returned `400 Automated submission rejected.`
     - `POST /api/auth/register` with `_elapsed: 40` ms returned `400 Form submitted too quickly. Please try again.`
