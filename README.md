# Salikram Timalsina — Official Website & Administration Console

Official personal website, CMS platform, Visual Home Manager, and Administration Console for **Salikram Timalsina** (`salikramtimalsina.com.np`, Nepal).

- **Slogan**: *"Success is a series of small wins."*
- **Public Website**: `https://salikramtimalsina.com.np`
- **Administration Console**: `https://admin.salikramtimalsina.com.np`
- **Media Delivery Domain**: `https://media.salikramtimalsina.com.np`
- **Default Timezone**: `Asia/Kathmandu` (`+05:45`)
- **Official Public Email**: `info@salikramtimalsina.com.np`
- **Automated Sender Address**: `website@salikramtimalsina.com.np`

---

## Quick Start (Local Development)

Local development runs on Express (`server.ts`) + Node built-in `node:sqlite` (`data/salikram-dev-preview.db`) with zero external credentials required:

```bash
npm install
npm run dev
```

Application routes in development:
- Public homepage: `/`
- Isolated dev-only preview admin dashboard: `/__preview/admin` (compiled out of `dist/` and rejected with HTTP `404` when `NODE_ENV=production` or on Cloudflare Workers)
- Authenticated live admin console: `/admin` (or `admin.salikramtimalsina.com.np` in production)
- Visual Home Manager: `/home-manager` or `/__preview/admin/home-manager`
- Public pages: `/about`, `/articles`, `/articles/[slug]`, `/videos`, `/videos/[slug]`, `/gallery`, `/gallery/[slug]`, `/documents`, `/documents/[slug]`, `/contact`, `/search?q=`, `/privacy-policy`, `/terms-of-service`, `/sitemap`, `/newsletter/unsubscribe`, custom CMS pages (`/[slug]`), `/rss.xml`, `/sitemap.xml`, `/robots.txt`, and unmatched URLs returning HTTP `404`.

---

## Verification & Testing

Run TypeScript typecheck, production build, unit tests, and end-to-end integration tests:

```bash
# TypeScript check & production Vite build (excludes public/assets/aistudio screenshots)
npm run lint
npm run build

# Unit tests (Maintenance engine, Home Layout block engine, Security/RBAC/JWT/Turnstile/Backup, D1 + Worker routing)
npx --yes tsx --test tests/unit/*.test.ts

# End-to-end API, maintenance HTTP 503, CRUD, backup, & production-isolation suite (requires server on port 3000)
node tests/verify-app.mjs
```

---

## Architecture Summary

| Layer | Local Development (`NODE_ENV !== production`) | Production Target (`Cloudflare Workers`) |
| --- | --- | --- |
| Entry / Router | `server.ts` (Express + Vite middlewares) | `src/workers/index.ts` → `src/server/workerApp.ts` |
| Static Assets | Vite / `dist/` (`vite.config.ts`) | Cloudflare Workers Static Assets (`ASSETS` binding, `dist/.assetsignore`) |
| Database | `node:sqlite` (`src/server/db/sqliteRepo.ts`) | Cloudflare D1 `salikram-cms-db` (`DB` binding, `src/server/db/d1Adapter.ts`) |
| Media Storage | `public/uploads/` (`/uploads/*`) | Cloudflare R2 `salikram-cms-media` (`MEDIA_BUCKET` binding) |
| Admin Auth | Local scrypt + HMAC session cookie/token or dev preview | Cloudflare Access Zero Trust (`CF-Access-Jwt-Assertion` RS256 JWKS verification) |
| Form Protection | Turnstile bypass when unset in dev preview | Cloudflare Turnstile server verification |
| Cron Scheduler | Interval timer inside `server.ts` | Cloudflare Cron Trigger (`*/5 * * * *`) in `src/workers/index.ts` |

See `CLOUDFLARE_SETUP.md`, `DEPLOYMENT.md`, `SECURITY.md`, `DATABASE_MIGRATION.md`, `BACKUP_RESTORE.md`, and `CMS_FUNCTIONALITY_CHECKLIST.md` for full operational guides.
