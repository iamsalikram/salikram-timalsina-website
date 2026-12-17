# Security Architecture & Hardening Guide

---

## 1. Admin Authentication & Zero Trust

- **Cloudflare Access Verification (`src/shared/securityHelpers.ts`)**:
  - Reads `CF-Access-Jwt-Assertion` header from incoming admin/API requests.
  - Fetches public JWKS certificates from `https://${CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs` and verifies RS256 signature via WebCrypto (`crypto.subtle.verify`), rejecting forged, expired, or wrong-audience tokens (`CF_ACCESS_AUDIENCE`).
  - Matches JWT `email` against `users` table; revoked accounts (`status = 'revoked'`) are denied HTTP `403`.
- **Fail-Closed Authorization**:
  - Unauthenticated requests to `/api/admin/*` return HTTP `401`.
  - Temporary `/__preview/admin` routes and `x-preview-demo: 1` header bypasses are **strictly rejected** (`404` / `401`) in `NODE_ENV=production` and inside Cloudflare Workers (`src/server/workerApp.ts`).
- **Role-Based Access Control (RBAC)**:
  - `hasPermission(user, perm)` enforces granular module permissions (`articles`, `pages`, `videos`, `gallery`, `documents`, `media`, `comments`, `messages`, `newsletter`, `announcements`, `ads`, `analytics`, `settings`, `home`, `users`, `backups`, `redirects`, `maintenance`) on every admin endpoint.
  - Password hashes (`password_hash`) are never serialized to clients (`stripSecretsFromUsers`).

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
