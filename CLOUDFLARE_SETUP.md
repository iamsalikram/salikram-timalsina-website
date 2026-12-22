# Cloudflare Infrastructure Setup Guide

Target architecture for operating `salikramtimalsina.com.np` completely on Cloudflare infrastructure (`wrangler.toml`).

> **Note**: Do not run resource creation until ready to go live. Commands below document exact resource names and bindings expected by `src/workers/index.ts`, `src/server/workerApp.ts`, and `wrangler.toml`.

---

## 1. Workers & Static Assets

- **Worker name**: `salikram-timalsina-web`
- **Entrypoint**: `src/workers/index.ts`
- **Assets binding**: `ASSETS` pointing to `./dist` (`run_worker_first = true`, `not_found_handling = "none"` so HTTP `404` and HTTP `503` status codes are authoritative).
- **Bundle Exclusion**: `public/.assetsignore` / `dist/.assetsignore` excludes `assets/aistudio` design-board reference images.

---

## 2. Cloudflare D1 (`salikram-cms-db`)

1. Create the D1 database:
   ```bash
   npx wrangler d1 create salikram-cms-db
   ```
2. Copy the returned `database_id` into `wrangler.toml` under `[[d1_databases]]` (`binding = "DB"`).
3. Apply SQL migrations cleanly (`DATABASE_MIGRATION.md`):
   ```bash
   npx wrangler d1 migrations apply salikram-cms-db --remote
   ```

---

## 3. Cloudflare R2 (`salikram-cms-media`)

1. Create the media bucket:
   ```bash
   npx wrangler r2 bucket create salikram-cms-media
   ```
2. Confirm `wrangler.toml` has `binding = "MEDIA_BUCKET"` and `bucket_name = "salikram-cms-media"`.
3. Attach custom domain `media.salikramtimalsina.com.np` (or route through `salikram-timalsina-web` which serves public keys from `MEDIA_BUCKET` while blocking private `backups/` / `.db` keys with HTTP `403`).

---

## 4. Custom Domains & Routing

Configure Worker Routes / Custom Domains in Cloudflare Dashboard:
1. `salikramtimalsina.com.np/*` → `salikram-timalsina-web` (Apex public website)
2. `www.salikramtimalsina.com.np/*` → `salikram-timalsina-web` (Worker automatically returns HTTP `301` redirect to `https://salikramtimalsina.com.np`)
3. `admin.salikramtimalsina.com.np/*` → `salikram-timalsina-web` (Protected by Cloudflare Access)
4. `media.salikramtimalsina.com.np/*` → `salikram-timalsina-web` or R2 public bucket domain

---

## 5. Private Single-Owner Authentication & Rollout Stages (`ADMIN_AUTH_MODE`)

The Administration Console (`admin.salikramtimalsina.com.np`) enforces a strict **single-owner** identity model locked to `ADMIN_OWNER_EMAIL = "iamsalikram2057@gmail.com"` matching the sole active `owner` row in D1 `users`.

### Required Secrets (Cloudflare Workers)
Set cryptographic secrets before switching away from `access` mode:
```bash
openssl rand -base64 32 | npx wrangler secret put AUTH_ENCRYPTION_KEY
openssl rand -base64 32 | npx wrangler secret put AUTH_PASSWORD_PEPPER
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put EXTERNAL_EMAIL_API_KEY
npx wrangler secret put CF_ACCESS_AUDIENCE
```
Also set `TURNSTILE_SITE_KEY` in `wrangler.toml` under `[vars]`.

### Safe 3-Phase Transition Plan
1. **Stage 1 (`ADMIN_AUTH_MODE = "access"`, current live default)**:
   - Cloudflare Zero Trust protects `admin.salikramtimalsina.com.np`.
   - Apply D1 migration `migrations/0009_single_owner_auth.sql`:
     ```bash
     npx wrangler d1 migrations apply salikram-cms-db --remote
     ```
   - Deploy Worker & static assets. Verify console loads normally via Cloudflare Access.
2. **Stage 2 (`ADMIN_AUTH_MODE = "transition"`)**:
   - Update `ADMIN_AUTH_MODE = "transition"` in `wrangler.toml` and deploy.
   - Open `https://admin.salikramtimalsina.com.np` (signed in via Cloudflare Access), navigate to **My Account → Security**, complete one-time **Initial Password Setup** (15+ characters), enroll authenticator MFA + save 8 recovery codes.
   - Test native login directly via `https://admin.salikramtimalsina.com.np?authTest=native` (password + MFA + password reset email via `website@salikramtimalsina.com.np`).
3. **Stage 3 (`ADMIN_AUTH_MODE = "native"`)**:
   - Confirm native password login and MFA both succeed cleanly.
   - Update `ADMIN_AUTH_MODE = "native"` in `wrangler.toml`, deploy Worker, and remove the Cloudflare Access policy covering `admin.salikramtimalsina.com.np` in Zero Trust Dashboard.
- **Instant Rollback**: Re-enable the Cloudflare Access policy and redeploy with `ADMIN_AUTH_MODE = "access"`.

---

## 6. Cloudflare Turnstile

1. Create a Turnstile widget for `salikramtimalsina.com.np` and `admin.salikramtimalsina.com.np`.
2. Set `TURNSTILE_SITE_KEY` in `wrangler.toml` (`[vars]`) and private secret via:
   ```bash
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```
3. Forms on `/contact`, Article comments, Newsletter, Admin Login, and Forgot Password automatically mount `TurnstileWidget` when `TURNSTILE_SITE_KEY` is configured.

---

## 7. Cloudflare Email Routing & Outbound Mail

- Route incoming mail for `info@salikramtimalsina.com.np` via Cloudflare Email Routing to your owner mailbox.
- Outbound transactional security alerts (password reset links, password change alerts, MFA change alerts) and inquiry/newsletter emails send from `website@salikramtimalsina.com.np` via Resend (`EXTERNAL_EMAIL_API_KEY`).

---

## 8. Scheduled Cron Trigger

`wrangler.toml` defines `[triggers] crons = ["*/5 * * * *"]`. Every 5 minutes `src/workers/index.ts` executes `scheduled()` to:
- Publish scheduled articles whose `scheduledAt <= now`
- Publish scheduled Home Manager revisions whose `scheduledAt <= now`
- Evaluate scheduled/auto-restore Maintenance Mode windows (`Asia/Kathmandu` `+05:45`)
- Process bounded queued outbound emails (`<= 5` per run)
- Prune expired/revoked `admin_sessions`, `admin_mfa_challenges`, and `password_reset_tokens` past the 7-day audit retention window

