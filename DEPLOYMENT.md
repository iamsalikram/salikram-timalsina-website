# Production Deployment & Environment Configuration

Local development runs with zero required secrets (`src/server/config.ts`). Production deployments run on **Cloudflare Workers** (`salikram-timalsina-web`) using Workers Static Assets, D1 (`salikram-cms-db`), R2 (`salikram-cms-media`), Cloudflare Access, Turnstile, and Cron Triggers (`*/5 * * * *`), or optionally on Node.js (`npm run start`) with `NODE_ENV=production`.

> **Current Phase Note**: Resend transactional email (`external_transactional` / `external_provider_enabled`) is activated in `wrangler.toml` (using Worker secrets `EXTERNAL_EMAIL_API_KEY` and `EXTERNAL_EMAIL_ENDPOINT`) while keeping CMS `sendingMode`, visitor auto-replies, and local preview sending safely isolated. Live outbound Resend delivery, Cloudflare Access JWKS validation, and Turnstile verification require live Cloudflare Workers traffic after deployment.

---

## Pre-Deployment Checklist

1. Build & validate locally:
   ```bash
   npm run lint
   npm run build
   npx --yes tsx --test tests/unit/*.test.ts
   ```
2. Verify `dist/.assetsignore` is present and `dist/assets/aistudio/` does **not** exist in the built bundle.
3. Ensure `wrangler.toml` contains the real D1 `database_id` for `salikram-cms-db`.
4. Provision secrets in Cloudflare Workers (`wrangler secret put <NAME>`), never in Git.
5. Apply D1 SQL migrations (`0001_initial.sql` through `0006_phase3_communication.sql`) before first traffic.
6. Confirm `/__preview/admin` returns HTTP `404` and unauthenticated `/api/admin/*` returns HTTP `401`.

---

## Environment Variables & Worker Secrets

| Variable / Secret | Where Set | Purpose |
| --- | --- | --- |
| `SITE_DOMAIN` | `wrangler.toml` `[vars]` | Public website domain (`salikramtimalsina.com.np`; redirects `www.` 301 to apex) |
| `ADMIN_DOMAIN` | `wrangler.toml` `[vars]` | Admin console hostname (`admin.salikramtimalsina.com.np`) |
| `MEDIA_DOMAIN` | `wrangler.toml` `[vars]` | Public R2 media delivery hostname (`media.salikramtimalsina.com.np`) |
| `CF_ACCESS_TEAM_DOMAIN` | `wrangler.toml` `[vars]` | Cloudflare Access team domain (`iamsalikram.cloudflareaccess.com`) |
| `CF_ACCESS_AUDIENCE` | Worker secret / var | Application AUD tag from `Salikram Administration Console` for RS256 JWT validation |
| `TURNSTILE_SITE_KEY` | Worker var | Public Turnstile site key for Contact, Comments, and Newsletter forms |
| `TURNSTILE_SECRET_KEY` | Worker secret | Private Turnstile verification secret checked via `siteverify` |
| `ADMIN_SESSION_SECRET` | Worker / Node secret | HMAC secret (`>= 16` chars) if local password fallback is enabled in Node mode |
| `ADMIN_PASSCODE` | Worker / Node secret | Optional passcode override when not using Cloudflare Access SSO |
| `CONTACT_RECIPIENT_EMAIL` | `wrangler.toml` `[vars]` | Public inquiry inbox (`info@salikramtimalsina.com.np`) |
| `OFFICIAL_EMAIL_FROM` | `wrangler.toml` `[vars]` | Official correspondence sender (`info@salikramtimalsina.com.np`) |
| `AUTOMATED_EMAIL_FROM` | `wrangler.toml` `[vars]` | Outbound automated website sender (`website@salikramtimalsina.com.np`) |
| `EMAIL_REPLY_TO` | `wrangler.toml` `[vars]` | Default Reply-To header (`info@salikramtimalsina.com.np`) |
| `EMAIL_PROVIDER` | `wrangler.toml` `[vars]` | `"external_transactional"` (currently active in `wrangler.toml`), `"disabled"`, `"development_preview"` (local dev only), or `"cloudflare_email"` |
| `EMAIL_SENDING_MODE` | `wrangler.toml` `[vars]` | `"external_provider_enabled"` (currently active in `wrangler.toml`), `"disabled"`, `"development_preview"` (local dev only), `"verified_admin_only"`, or `"transactional_enabled"` |
| `ADMIN_NOTIFICATION_EMAIL` | **Worker secret** (`wrangler secret put`) | Verified admin notification destination for alerts & `Test Administrator Email` (never exposed publicly) |
| `EXTERNAL_EMAIL_API_KEY` | **Worker secret** (`wrangler secret put`) | Optional external transactional email provider API key (alias `EMAIL_PROVIDER_API_KEY` also accepted) |
| `EXTERNAL_EMAIL_ENDPOINT` | **Worker secret** or `[vars]` | Optional HTTPS endpoint for external transactional email provider |
| `EMAIL_PROVIDER_API_KEY` | **Worker secret** (alias) | Legacy alias accepted identically to `EXTERNAL_EMAIL_API_KEY` |
| `NEWSLETTER_PROVIDER_API_KEY` | **Worker secret** (`wrangler secret put`) | Optional approved bulk newsletter provider API key |
| `ENABLE_PREVIEW_ADMIN` | `wrangler.toml` `[vars]` | Always `"false"` in production |

---

## Deploying to Cloudflare Workers

Once Cloudflare bindings & Access are configured (`CLOUDFLARE_SETUP.md`, `EMAIL_SETUP.md`, `NOTIFICATIONS_SETUP.md`):

```bash
# 1. Build frontend & verify asset exclusion
npm run build

# 2. Apply remote D1 migrations (includes 0006_phase3_communication.sql)
npx wrangler d1 migrations apply salikram-cms-db --remote

# 3. Deploy Worker + Static Assets
npx wrangler deploy
```

## Phase 3.1 Email & Communication Bindings

- `wrangler.toml` includes `[[send_email]] name = "EMAIL"`. Existing D1 (`DB`), R2 (`MEDIA_BUCKET`), static assets (`ASSETS`), custom domains, and Cron Triggers (`*/5 * * * *`) are preserved unchanged.
- Explicit `EMAIL_PROVIDER = "disabled"` or `EMAIL_SENDING_MODE = "disabled"` strictly disables delivery regardless of CMS settings. Invalid or contradictory combinations fail safely to `disabled`.
- The scheduled Cron Trigger runs a bounded email outbox processor (max 5 due messages per invocation) wrapped in a safe `try/catch` so existing scheduled publishing is unaffected.
- See **`EMAIL_SETUP.md`** for all 7 email operating scenarios, exact accepted values, Cloudflare Email Routing preservation, `send_email` Free Plan limits, external transactional/bulk providers, and manual inbound Email Worker setup.
- See **`NOTIFICATIONS_SETUP.md`** for persistent admin notifications, moving ticker configuration, banners, popup announcements, and automation rules.

## Production Security Behavior

- `/__preview/admin` and `x-preview-demo` are compiled out of production client builds (`import.meta.env.DEV`) and rejected (`404` / `401`) on both Cloudflare Workers and `NODE_ENV=production` Express servers.
- First-run `/api/auth/bootstrap` is disabled (`403`) in production.
- `development_preview` email mode is strictly blocked in production from both env and CMS settings.
- Public bootstrap endpoints (`/api/public/bootstrap` normal & maintenance, `/api/admin/public-preview`) serialize only an explicit public settings allowlist (`serializePublicSiteSettings`), excluding private communication settings, admin destinations, credentials, and tokens.
- Newsletter confirmation links expire (default 48h, configurable 1–168h) and are single-use (`confirmation_token` cleared upon verification).
- Newsletter unsubscribing strictly requires a valid per-subscriber token (`400` for email-only, `404` for invalid token).
- Maintenance Mode serves HTTP `503 Service Unavailable`, `Retry-After`, and `Cache-Control: no-store, no-cache, must-revalidate` on public HTML and `/api/public/*` while leaving `/admin`, `/api/admin/*`, and `/api/public/maintenance-status` accessible.
