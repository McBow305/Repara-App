# Security Summary

**Reviewed Files**: 19
**Issues Resolved**: 16

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Browser Token Storage | `src/services/supabase.ts` | 12 | Supabase auth persisted sessions in browser `localStorage`, exposing tokens to same-origin scripts. | High | Fixed | Replaced `localStorage` persistence with an in-memory `Map` storage adapter (`persistSession: false`) and added startup cleanup in `src/context/AuthContext.tsx` to purge legacy token keys. |
| Plaintext Password Fallback | `server.ts` | 101 | `verifySecret()` fell back to direct string comparison whenever a stored PIN lacked a `scrypt:` prefix. | High | Fixed | Removed the plaintext comparison branch so only salted `scrypt:` hashes (`N: 16384, r: 8, p: 1`) are accepted. |
| Unsigned Opaque Sessions | `server.ts` | 619 | Session tokens were un-signed opaque strings lost across restarts without token revocation tracking. | Medium | Fixed | Switched sessions to HMAC-SHA256 compact JWTs verified with timing-safe checks and added `jti` revocation on sign-out, backed by server environment secrets with an in-memory cryptographic fallback. |
| Cookie CSRF Exposure | `server.ts` | 1575 | Cookie-authenticated `POST` requests lacked a cryptographic double-submit CSRF token check and allowed permissive header parsing. | High | Fixed | Issued signed `repara_csrf` cookies, required matching `X-CSRF-Token` headers for cookie-authenticated mutations, parsed `Origin`/`Referer` hosts strictly via `new URL()`, and required JSON/`X-Requested-With` headers on unauthenticated forms. |
| Database Filter Injection | `server.ts` | 1355 | User identifiers and `.or()` lookup strings allowed commas, wildcards, and route parameter characters into Supabase filter clauses. | High | Fixed | Validated route IDs against `isValidSafeId()` (`^[a-zA-Z0-9_-]{1,128}$`) and stripped all filter operators/wildcards in `findProfileByIdentifier()`. |
| Permissive RLS & Column Grants | `supabase_schema.sql` | 48 | Broad `SELECT` grants on `profiles` and `username_index`, plus missing `WITH CHECK` clauses on `UPDATE` policies, exposed sensitive columns to direct queries. | High | Fixed | Restricted column-level `SELECT` grants on `profiles` for `anon`/`authenticated` (excluding PII and KYC fields), revoked anonymous access on `username_index`, and added explicit `WITH CHECK` rules across table policies. |
| Object Ownership & Relay Checks | `server.ts` | 2204, 3218, 3341, 3709 | Authenticated users could mismatch `sellerId` on order creation, transition buyer/seller order states out of turn, relay emails/SMS to external addresses, or trigger notifications to unrelated users. | High | Fixed | Enforced gig-owner `sellerId` matching and self-order prevention, role-restricted order status transitions, owner-only `/api/send-email` & `/api/send-sms` targets, order-verified reviews, and active-relationship checks on notifications. |
| File Upload Content Spoofing | `server.ts` | 338 | Server and upload inputs trusted client `data:` prefixes without inspecting binary file signatures or decoded payload size. | Medium | Fixed | Added `validateBase64Upload()` magic-byte signature verification (JPEG, PNG, WebP, PDF for business documents, and WebM/MP4/MOV for verification videos), strict size caps, and matching client accept/size guards. |
| Internal Network URL Access | `server.ts` | 432 | `isSafeHttpUrl()` accepted any `http:`/`https:` URL, including loopback, link-local metadata, private LAN ranges, and numeric IP aliases. | High | Fixed | Blocked loopback, RFC1918 private networks, CGNAT, link-local metadata (`169.254.169.254`), `.local`/`.internal` hostnames, embedded credentials, and non-canonical IPs; added `assertSafeOutboundUrl()` DNS checks and client URL filtering in `src/utils/urlSafety.ts`. |
| Unverified Webhook Receiver | `server.ts` | 1445 | Incoming webhook events had no verified raw-body HMAC signature or replay-window route. | High | Fixed | Added `POST /api/webhooks/events` with raw body capture, fail-closed `WEBHOOK_SECRET` validation, `X-Webhook-Timestamp` 5-minute replay check, and timing-safe HMAC-SHA256 signature verification. |
| Formula Injection & Unsafe Links | `src/pages/AdminDashboard.tsx` | 212 | CSV user exports could execute spreadsheet formulas (`=`, `+`, `-`, `@`), and dynamic links/media needed strict URI screening. | Medium | Fixed | Escaped CSV formula prefixes with `csvSafeCell()`, filtered inspected media and external URLs via `safeMediaSrc`/`safeWebsiteHref`, added `rel="noopener noreferrer"` on external anchors, and tightened CSP with `object-src 'none'; base-uri 'self'; form-action 'self'`. |
| Login Brute-Force Protection | `server.ts` | 1653 | Auth routes had IP rate limits but lacked per-account failed login throttling. | Medium | Fixed | Added per-account + IP failure tracking locking repeated failures (5 attempts in 15 minutes) with HTTP `429`. |
| Sensitive Data in Logs | `server.ts` | 46 | Security audit logs and error catch blocks printed full user identifiers, reset queries, usernames, and raw error objects. | Medium | Fixed | Added `redactLogDetails()` to mask identifiers and redact credentials/tokens in `data_security_audit.log` and stdout, sanitized error logs to error message strings only, and removed browser console logging of review submissions. |
| Vulnerable Dependencies | `package.json` | 21, 38, 40 | Transitive dependencies `qs` (in Express 4) and `esbuild` (in `tsx`) flagged known advisory versions in lockfile audit. | Moderate | Fixed | Upgraded `express` to `5.3.0`, `@types/express` to `5.0.6`, `tsx` to `4.23.15`, and `esbuild` to `0.28.2`, updated the SPA catch-all route to Express 5 syntax (`/{*splat}`), and verified `npm audit --json` reports `0` vulnerabilities. |
| Production Source Maps & Bundle Exposure | `package.json`, `vite.config.ts`, `server.ts` | 9, 25, 3955 | Server builds emitted `dist/server.cjs.map` inside `dist/`, and static serving did not block `.map` or `.cjs` extensions in production. | High | Fixed | Removed `--sourcemap` from `package.json` build, set `sourcemap: false` in `vite.config.ts`, blocked `.map`, `.cjs`, key/keystore, and config files in `server.ts`, and configured `express.static` with `dotfiles: 'ignore'`. |
| Missing Startup Env Validation & Ignore Rules | `server.ts`, `.gitignore`, `.env.example` | 1411, 14 | Server startup did not validate required/mis-prefixed environment variables or URL formats, and `.gitignore` lacked keystore/database/credential patterns. | Medium | Fixed | Added `validateEnvironmentOnStartup()` (reporting only missing variable names or unsafe `VITE_` prefixes without logging values), added `REPARA_SERVICE_EMAIL`/`REPARA_SERVICE_PASSWORD` placeholders to `.env.example`, and expanded `.gitignore`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `.env.example`, `server.ts` | Gemini, Resend, Supabase service keys, admin passcodes, and webhook signing secrets live strictly in server environment variables (`process.env`) and never appear in client source code. |
| Authentication & Admin Access | `server.ts`, `src/pages/AuthPage.tsx` | Admin sign-in is validated server-side via username + `ADMIN_PASSCODE` or claimed `scrypt` fallback, with all `/api/admin/*` endpoints protected by `requireAdmin`. |
| Anti-Spam & Bot Defense | `src/utils/spamProtection.tsx`, `server.ts` | Every form pairs honeypot fields, minimum completion timing checks, and link-flood heuristics with tiered Express rate limiters. |
| Database Performance | `server.ts`, `src/pages/BuyerHome.tsx` | Service gigs, orders, reviews, and messages load through single-pass joins and `Map` lookups with zero N+1 query loops. |
| Public Profile Projection | `server.ts` | `projectProfile()` and `projectSellerSummary()` omit emails, phones, identity images, business registrations, and biometric scans unless requested by the owner or an authenticated admin. |

---

## PoC Verification

All static audits, compilation checks, dependency scans, and live HTTP verification requests were executed against the running application at `http://localhost:3000` (with temporary test artifacts cleaned up afterward).

### 1. Double-Submit CSRF & Origin Validation

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site Request Forgery on Cookie-Authenticated Mutations |
| Impact | High |
| Affected File | `server.ts:1575-1607` |
| Test Scenario | `POST /api/profile/update` sent with a valid `repara_session` cookie but omitting the `X-CSRF-Token` header. |

#### How It Was Fixed
Signed CSRF tokens (`repara_csrf`) are issued on `/api/auth/session`, `/api/auth/login`, `/api/auth/register`, and `/api/auth/admin/setup`. All mutating `/api/*` routes authenticated by session cookies require an identical `X-CSRF-Token` header verified with `crypto.timingSafeEqual()`, alongside strict `new URL()` host checks on `Origin`/`Referer`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/profile/update` arrives carrying `Cookie: repara_session=...` without `X-CSRF-Token` | Enters global `/api/*` CSRF guard at `server.ts:1575` |
| 2 | `hasSessionCookie` evaluates `true`; `isValidSignedCsrfToken()` and `timingSafeEqual()` detect missing/mismatched header | Logged as `CSRF_DOUBLE_SUBMIT_MISSING_OR_MISMATCH` |
| 3 | Middleware short-circuits before route execution | Returns **`403 CSRF validation failed`** |

#### Conclusion
**Fix Verified** - Cookie-authenticated mutations cannot proceed without a matching server-signed `X-CSRF-Token` header.

---

### 2. File Upload Magic-Byte Validation & Metadata URL Filtering

#### Summary
| Field | Value |
|---|---|
| Issue Type | Spoofed Upload Payload & Internal Network URL Submission |
| Impact | High |
| Affected File | `server.ts:338-489` |
| Test Scenario | `POST /api/auth/register` with `documentUrl: "data:image/png;base64,<script>alert(1)</script>"` and `websiteUrl: "http://169.254.169.254/latest/meta-data/"`. |

#### How It Was Fixed
`validateBase64Upload()` decodes uploaded base64 strings, enforces per-type byte limits, and inspects raw binary file headers (PNG, JPEG, WebP, PDF `%PDF-`, WebM, MP4/MOV) so non-matching payloads are rejected. `isSafeHttpUrl()` rejects cloud metadata IPs (`169.254.169.254`), `localhost`, loopback/private CIDRs, and numeric IP aliases.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Untrusted `websiteUrl` (`169.254.169.254`) hits `isSafeHttpUrl()` at `server.ts:1816` | IP falls in `isPrivateOrReservedIp()` link-local `169.254.0.0/16` -> returns **`400`** |
| 2 | Spoofed PNG base64 hits `validateBase64Upload()` at `server.ts:338` | `hasMagicBytes()` fails `89 50 4E 47` PNG header check -> returns **`400`** |

#### Conclusion
**Fix Verified** - Neither spoofed binary uploads nor private/metadata URLs can bypass validation on client or server.

---

### 3. Object Ownership & Role-State Authorization (Orders, Email Relay & Notifications)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Object Ownership / Role Transition Checks |
| Impact | High |
| Affected File | `server.ts:2204-2235, 3218-3355, 3709-3740` |
| Test Scenario | Buyer submits order with mismatched `sellerId`, calls `POST /api/orders/update-status` with `delivered`, tries `/api/send-email` to an external recipient, or posts a notification to an unrelated user. |

#### How It Was Fixed
Order creation binds `seller_id` to the authoritative owner of `gigId`; order status transitions restrict `ongoing`/`delivered` to the seller and `completed` to the buyer; `/api/send-email` and `/api/send-sms` restrict non-admin callers to their own verified contact info; and `/api/notifications/create` verifies an active relationship with the recipient.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Spoofed `sellerId` sent to `/api/orders/create` hits check at `server.ts:3219` | Logged as `BOLA_ORDER_SELLER_MISMATCH` -> **`403`** |
| 2 | Buyer sends `status: "delivered"` to `/api/orders/update-status` at `server.ts:3342` | Fails seller ownership check -> **`403`** |
| 3 | External recipient sent to `/api/send-email` hits `server.ts:2204`; unrelated target on `/api/notifications/create` hits `server.ts:3712` | Both rejected with **`403`** |

#### Conclusion
**Fix Verified** - Authenticated users cannot spoof counterparties, advance seller/buyer order states out of role, abuse messaging relays, or inject unrelated notifications.

---

### 4. Filter Injection Prevention, Log Redaction & Webhook HMAC Verification

#### Summary
| Field | Value |
|---|---|
| Issue Type | Filter Syntax Injection, PII Logging & Unauthenticated Webhook Execution |
| Impact | High |
| Affected File | `server.ts:46-78, 294, 1355, 1445-1495` |
| Test Scenario | Requesting `GET /api/profile/a1111111,username.eq.admin`, failing login with `"SensitivePersonName"`, and sending an unsigned `POST /api/webhooks/events`. |

#### How It Was Fixed
Route parameters enforce `isValidSafeId()` (`^[a-zA-Z0-9_-]{1,128}$`) and `findProfileByIdentifier()` strips all filter operators; `redactLogDetails()` masks login identifiers in `data_security_audit.log`; and `/api/webhooks/events` fails closed unless signed with HMAC-SHA256 over a current timestamp and raw JSON payload.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/profile/a1111111,username.eq.admin` hits `isValidSafeId()` at `server.ts:2392` | Rejected before database lookup -> **`400 Invalid user identifier`** |
| 2 | Failed login passes through `redactLogDetails()` at `server.ts:73` | Writes masked `"Se•••"` instead of raw name to `data_security_audit.log` |
| 3 | Unsigned `POST /api/webhooks/events` hits middleware at `server.ts:1445` | Fails fail-closed check -> **`503`/`401`** |
| 4 | Post-upgrade `npm audit --json` across lockfile & installed tree | **`0 vulnerabilities`** (`express@5.3.0`, `tsx@4.23.15`, `esbuild@0.28.2`) |

#### Conclusion
**Fix Verified** - Filter parameters are strictly constrained, logs redact sensitive values, webhooks fail closed without valid HMAC signatures, and all dependency advisories are resolved.
