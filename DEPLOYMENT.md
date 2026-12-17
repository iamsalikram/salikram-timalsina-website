# Production Deployment & Environment Configuration

Local development runs with zero required secrets (`src/server/config.ts`). Production deployments run on **Cloudflare Workers** (`salikram-timalsina-web`) using Workers Static Assets, D1 (`salikram-cms-db`), R2 (`salikram-cms-media`), Cloudflare Access, Turnstile, and Cron Triggers (`*/5 * * * *`), or optionally on Node.js (`npm run start`) with `NODE_ENV=production`.

> **Current Phase Note**: No live Cloudflare resources, custom domains, or DNS records have been provisioned or deployed during this development phase. Production Worker behavior is implemented and locally tested against SQLite-backed D1/R2 mocks (`tests/unit/d1AndWorker.test.ts`), and awaits live verification once deployed with Cloudflare bindings.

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
5. Apply D1 SQL migrations (`0001_initial.sql`, `0002_cms_completion.sql`) before first traffic.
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
| `AUTOMATED_EMAIL_FROM` | `wrangler.toml` `[vars]` | Outbound website sender (`website@salikramtimalsina.com.np`) |
| `EMAIL_PROVIDER_API_KEY` | Worker / Node secret | Optional outbound transactional/newsletter email provider API key |
| `ENABLE_PREVIEW_ADMIN` | `wrangler.toml` `[vars]` | Always `"false"` in production |

---

## Deploying to Cloudflare Workers

Once Cloudflare bindings & Access are configured (`CLOUDFLARE_SETUP.md`):

```bash
# 1. Build frontend & verify asset exclusion
npm run build

# 2. Apply remote D1 migrations
npx wrangler d1 migrations apply salikram-cms-db --remote

# 3. Deploy Worker + Static Assets
npx wrangler deploy
```

## Production Security Behavior

- `/__preview/admin` and `x-preview-demo` are compiled out of production client builds (`import.meta.env.DEV`) and rejected (`404` / `401`) on both Cloudflare Workers and `NODE_ENV=production` Express servers.
- First-run `/api/auth/bootstrap` is disabled (`403`) in production.
- Maintenance Mode serves HTTP `503 Service Unavailable`, `Retry-After`, and `Cache-Control: no-store, no-cache, must-revalidate` on public HTML and `/api/public/*` while leaving `/admin`, `/api/admin/*`, and `/api/public/maintenance-status` accessible.
