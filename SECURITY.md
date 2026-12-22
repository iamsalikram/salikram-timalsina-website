# Security Architecture & Hardening Guide

---

## 1. Private Single-Owner Authentication & Fail-Closed Access

- **Single-Owner Identity Lock (`src/server/adminAuthHandlers.ts`, `src/server/db/adminAuthRepo.ts`)**:
  - Locked strictly to `ADMIN_OWNER_EMAIL` (`iamsalikram2057@gmail.com`) matching the sole active `owner` record in D1 `users`. If zero active owners, multiple active owners, or an email mismatch exists, authentication fails closed.
  - Public registration, invite flows, and creating/deleting/mutating additional admin users are permanently blocked (`403` / `404`).
- **Authentication Modes (`ADMIN_AUTH_MODE`)**:
  - `native` (active production configuration in `wrangler.toml`): Rejects Cloudflare Access headers alone; requires an HttpOnly, Secure, `SameSite=Lax` `__Host-st_admin_session` token stored SHA-256 hashed in D1 `admin_sessions`.
  - `transition`: Accepts Cloudflare Access or verified native owner password session + supports non-destructive `?authTest=native` verification.
  - `access` (rollback mode / fallback if unset): Verifies `CF-Access-Jwt-Assertion` RS256 signatures via WebCrypto against Cloudflare Access JWKS (`CF_ACCESS_AUDIENCE`).
  - Any unrecognized mode fails closed with HTTP `503`.
- **Credential & MFA Hardening (`src/shared/adminAuth.ts`)**:
  - Passwords require a minimum of 15 characters and are hashed with WebCrypto PBKDF2-SHA-256 (`100_000` iterations, 16-byte random salt) combined with a server-side HMAC-SHA-256 `AUTH_PASSWORD_PEPPER`.
  - Authenticator app MFA (RFC 6238 TOTP) encrypts seeds using AES-256-GCM (`AUTH_ENCRYPTION_KEY`), prevents TOTP time-step replay, and issues 8 single-use hashed recovery codes.
  - Password reset tokens are valid for 15 minutes, stored SHA-256 hashed, invalidated when reissued, never consumed on `GET`, atomically consumed on `POST`, revoke all active sessions on reset while preserving MFA, and never auto-sign-in.
- **Rate Limiting & Fail-Closed Authorization**:
  - Progressive temporary cooldowns (10s -> 1m -> 5m -> capped at 15m; never permanently locks out the sole owner) + Cloudflare Turnstile on login and forgot-password requests.
  - Unauthenticated requests to `/api/admin/*` return HTTP `401`; cross-origin mutations without matching `Origin`/`Referer` are rejected (`403`).
  - Temporary `/__preview/admin` routes and `x-preview-demo: 1` header bypasses are strictly rejected in `NODE_ENV=production` and inside Cloudflare Workers.

---

## 2. Content Sanitization & XSS Defense

- **`sanitizeHtml` (`src/shared/securityHelpers.ts`)**:
  - Strips `<script>`, `<iframe>`, `<object>`, `<embed>`, `<svg>`, `<form>`, `<style>`, `on*=` event handlers, and `javascript:`/`vbscript:`/`data:text/html` URIs before persisting article HTML, page bodies, or newsletter campaign HTML.
- **`sanitizeUrl`**:
  - Allows only safe relative paths (`/articles/...`), `mailto:`, `http://`, and `https://` URLs. Rejects dangerous schemes and strips traversal segments.
- **XML Escaping (`escapeXml`)**:
  - Used across `/sitemap.xml` and `/rss.xml` to prevent XML injection.

---

## 3. Media Storage & Path Confinement

- **Local Express**: Upload filenames are sanitized (`[^a-zA-Z0-9._-]`) and path-confined (`confinePath`) within `public/uploads/` and `public/files/`. Upload size is capped at `4.5 MB` with strict MIME allowlist checks (`png`, `jpeg`, `webp`, `gif`, `pdf`, `docx`, `pptx`).
- **Cloudflare R2**: Public delivery routes (`/media/*` and `media.salikramtimalsina.com.np/*`) call `isSafePublicMediaKey(key)` to reject path traversal (`..`, `\`, control chars) and block private prefixes (`backups/`, `private/`, `.db`, `.sqlite`, `.sql`) with HTTP `403`.

---

## 4. Bot Protection & HTTP Security Headers

- **Turnstile Verification (`verifyTurnstileToken`)**:
  - Validates public submissions (`/api/public/contact`, `/api/public/comments`, `/api/public/newsletter`) via `https://challenges.cloudflare.com/turnstile/v0/siteverify` whenever `TURNSTILE_SECRET_KEY` is configured.
- **Security Response Headers**:
  - All HTML/API responses include `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  - Admin JSON responses include `Cache-Control: no-store`.
  - Maintenance Mode public responses emit HTTP `503` with `Retry-After` and `Cache-Control: no-store, no-cache, must-revalidate`.
