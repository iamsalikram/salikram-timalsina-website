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

## 5. Cloudflare Access (Zero Trust)

Protect the Administration Console:
- **Team Domain**: `iamsalikram.cloudflareaccess.com`
- **Access Application**: `Salikram Administration Console`
- **Protected Hostnames / Paths**:
  - `admin.salikramtimalsina.com.np/*`
  - `salikramtimalsina.com.np/admin*`
  - `salikramtimalsina.com.np/home-manager*`
  - `salikramtimalsina.com.np/api/admin/*`
- **Access Policy**: `Salikram Owner Access` (Allow only `iamsalikram2057@gmail.com` or active users created in CMS **Users & Permissions**).
- Copy the Application Audience (`AUD`) tag and set it in Workers:
  ```bash
  npx wrangler secret put CF_ACCESS_AUDIENCE
  ```
`src/shared/securityHelpers.ts` verifies `CF-Access-Jwt-Assertion` RS256 signatures against `https://iamsalikram.cloudflareaccess.com/cdn-cgi/access/certs`, checks `aud` & `exp`, and matches the email against active users + RBAC permissions in D1.

---

## 6. Cloudflare Turnstile

1. Create a Turnstile widget for `salikramtimalsina.com.np`.
2. Set `TURNSTILE_SITE_KEY` in `wrangler.toml` (`[vars]`) and private secret via:
   ```bash
   npx wrangler secret put TURNSTILE_SECRET_KEY
   ```
3. Forms on `/contact`, Article comments, and Newsletter automatically mount `TurnstileWidget` when `turnstileSiteKey` is returned by `/api/public/bootstrap`.

---

## 7. Cloudflare Email Routing & Outbound Mail

- Route incoming mail for `info@salikramtimalsina.com.np` via Cloudflare Email Routing to your owner mailbox.
- Outbound automated messages (inquiry notifications, newsletter campaigns) use `website@salikramtimalsina.com.np` once `EMAIL_PROVIDER_API_KEY` or Cloudflare Email Workers binding is configured.

---

## 8. Scheduled Cron Trigger

`wrangler.toml` defines `[triggers] crons = ["*/5 * * * *"]`. Every 5 minutes `src/workers/index.ts` executes `scheduled()` to:
- Publish scheduled articles whose `scheduledAt <= now`
- Publish scheduled Home Manager revisions whose `scheduledAt <= now`
- Evaluate scheduled/auto-restore Maintenance Mode windows (`Asia/Kathmandu` `+05:45`)
