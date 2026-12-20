# CMS Functionality & Implementation Verification Checklist

Every item below reflects verified implementation status at completion of the Final Development Phase.

## 1. Public Website & Design Preservation

| Feature | Status | Notes / Evidence |
| --- | --- | --- |
| Original visual design fidelity (`sample_pages_dashboard`, ST logo, portrait, Himalayan scene) | **Implemented and tested locally** | Verified via Playwright desktop (`1440x900`), dark mode, & responsive viewports (`320px`–`1920px`) |
| Dynamic Homepage rendered strictly from `home_layouts` JSON | **Implemented and tested locally** | `buildOrderedHomeRows` orders top-level rows, paired rows, custom sections, spacers, and per-device visibility |
| All 16+ public routes & real HTTP `404` for unknown routes | **Implemented and tested locally** | Tested `/`, `/about`, `/articles`, `/articles/:slug`, `/videos`, `/videos/:slug`, `/gallery`, `/gallery/:slug`, `/documents`, `/documents/:slug`, `/contact`, `/search`, `/privacy-policy`, `/terms-of-service`, `/sitemap`, `/newsletter/unsubscribe`, `/rss.xml`, `/sitemap.xml`, `/robots.txt` |
| Nepalese Unicode (Devanagari) typography & `Asia/Kathmandu` formatting | **Implemented and tested locally** | Unicode-safe DB columns, UTF-8 responses, and Kathmandu `+05:45` schedule engine |

## 2. Home Manager & Layout Customizer

| Feature | Status | Notes / Evidence |
| --- | --- | --- |
| Full section reorder, visibility (Desktop/Tablet/Mobile), add, duplicate, delete | **Implemented and tested locally** | Native blocks & paired rows preserve native types (`tests/unit/homeLayout.test.ts`) |
| Live iframe responsive preview (`Desktop` / `Tablet` / `Mobile` + Zoom + Theme toggle) | **Implemented and tested locally** | `postMessage` sync between `HomeManagerPage.tsx` and `/home?iframePreview=1` |
| Draft isolation, Publish, Schedule, Rollback revisions, Reset to Default | **Implemented and tested locally** | Verified in `tests/verify-app.mjs` |
| Layout Manager across all 15 public page templates | **Implemented and tested locally** | `SIDEBAR_TEMPLATE_LABELS` (15 templates × 20 widgets, placement, sticky, mobile behavior) |

## 3. All Administration Console Modules

| Module | Status | Notes |
| --- | --- | --- |
| Dashboard Overview & Quick Actions | **Implemented and tested locally** | Live DB stats/analytics in prod & live mode; clearly badged sample data only on isolated dev demo |
| Articles / Pages / Videos / Gallery / Documents CRUD + Search + Bulk Actions | **Implemented and tested locally** | Server sanitization, real downloads (`Content-Disposition` / download count) |
| Media Library (Upload, Usage Check warning, Non-breaking Replace, Delete) | **Implemented and tested locally** | Preserves URL & overwrites target file/key on Replace (`server.ts` & `workerApp.ts`) |
| Messages & Email Centre, Outbox, Templates, Notifications & Automations | **Implemented and tested locally** | Contact `ST-YYYYMMDD-NNNN` inbox, outbox + retry queue, Tiptap email templates, per-admin notification centre, automation rules, strict precedence & public allowlist (`phase3_communication.test.ts`, `phase3_1_email_readiness.test.ts`) |
| Newsletter (Subscribers, Expiring Double Opt-In `/newsletter/confirm`, Token-Only `/newsletter/unsubscribe`, Campaigns CRUD) | **Implemented and tested locally** | Verified end-to-end in `tests/verify-app.mjs` & `phase3_1_email_readiness.test.ts` (configurable 1–168h token expiry, single-use clear, HTTP 410/404) |
| Announcements (Ticker, Banners, Optional Popup) & Navigation Dropdowns & Footer Links | **Implemented and tested locally** | `PublicShell.tsx` honors schedules, pause/reduced-motion marquee, banners, disabled-by-default popup, dropdown children, and custom footer columns |
| Statistics & Analytics + Earnings & Ads (Custom / AdSense / Expiry / Schedule) | **Implemented and tested locally** | Uses real `analytics_events` & `ad_events` tables (`tests/unit/d1AndWorker.test.ts`) |
| Maintenance Mode (Immediate / Scheduled Asia/Kathmandu / Extend / Auto-Restore / Open-Tab Switching / HTTP `503` + `Retry-After`) | **Implemented and tested locally** | Tested in `maintenance.test.ts`, `d1AndWorker.test.ts`, and `verify-app.mjs` |
| Users & Granular RBAC Permissions + Redirects Manager + Backup & Restore (SHA-256 + Dry Run + Pre-Restore Snapshot) | **Implemented and tested locally** | Tested in `security.test.ts` and `verify-app.mjs` |

## 4. Cloudflare & External Infrastructure (Awaiting Live Environment Verification)

| Integration | Status | Notes |
| --- | --- | --- |
| Cloudflare Workers (`salikram-timalsina-web`) + D1 (`salikram-cms-db`) + R2 (`salikram-cms-media`) | **Implemented locally; live deployment verified externally** | `workerApp.ts` + `d1Adapter.ts` tested locally via `node:sqlite` D1/R2 wrapper; `wrangler deploy --dry-run` clean |
| Cloudflare Access Zero Trust (`iamsalikram.cloudflareaccess.com`) | **Implemented; awaiting live verification with `CF_ACCESS_AUDIENCE`** | RS256 JWKS verification tested locally with synthetic RSA keys (`security.test.ts`) |
| Cloudflare Turnstile Bot Protection | **Implemented; awaiting live keys (`TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`)** | Server check + client widget implemented; disabled by default until Turnstile keys are set |
| Resend Transactional Email (`external_transactional` / `external_provider_enabled`) | **Configured in `wrangler.toml` & mocked-fetch tested; awaiting live send test after deploy** | Uses Worker secrets `EXTERNAL_EMAIL_API_KEY` and `EXTERNAL_EMAIL_ENDPOINT` (`https://api.resend.com/emails`) plus `ADMIN_NOTIFICATION_EMAIL`; CMS `sendingMode` and visitor auto-replies remain safely disabled until toggled by admin (`phase3_2_resend_activation.test.ts`) |
| Bulk Newsletter Provider (`NEWSLETTER_PROVIDER_API_KEY`) | **Not configured (safely blocked)** | Bulk campaign dispatch stays blocked until a dedicated bulk provider secret is configured |
