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
| Comments Moderation & Contact Messages Inbox | **Implemented and tested locally** | Approve/Spam/Reply persistence; inbound validation |
| Newsletter (Subscribers, Unsubscribe `/newsletter/unsubscribe`, Campaigns CRUD) | **Implemented and tested locally** | Verified end-to-end in `tests/verify-app.mjs` |
| Announcements (Active toggle + `startsAt`/`endsAt` schedule) & Navigation Dropdowns & Footer Links | **Implemented and tested locally** | `PublicShell.tsx` honors schedules, dropdown children, and custom footer columns |
| Statistics & Analytics + Earnings & Ads (Custom / AdSense / Expiry / Schedule) | **Implemented and tested locally** | Uses real `analytics_events` & `ad_events` tables (`tests/unit/d1AndWorker.test.ts`) |
| Maintenance Mode (Immediate / Scheduled Asia/Kathmandu / Extend / Auto-Restore / Open-Tab Switching / HTTP `503` + `Retry-After`) | **Implemented and tested locally** | Tested in `maintenance.test.ts`, `d1AndWorker.test.ts`, and `verify-app.mjs` |
| Users & Granular RBAC Permissions + Redirects Manager + Backup & Restore (SHA-256 + Dry Run + Pre-Restore Snapshot) | **Implemented and tested locally** | Tested in `security.test.ts` and `verify-app.mjs` |

## 4. Cloudflare Infrastructure (Awaiting Live Environment)

| Integration | Status | Notes |
| --- | --- | --- |
| Cloudflare Workers (`salikram-timalsina-web`) + D1 (`salikram-cms-db`) + R2 (`salikram-cms-media`) | **Implemented but awaiting live verification** | `workerApp.ts` + `d1Adapter.ts` tested locally via `node:sqlite` D1/R2 wrapper |
| Cloudflare Access Zero Trust (`iamsalikram.cloudflareaccess.com`) | **Implemented but awaiting live verification** | RS256 JWKS verification tested locally with synthetic RSA keys (`security.test.ts`) |
| Cloudflare Turnstile Bot Protection | **Implemented but awaiting live verification** | Server check + client widget implemented; disabled by default until `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` are set |
| Cloudflare Email Routing / Outbound Provider (`info@` / `website@`) | **Not configured** | Inbound stored in D1/SQLite `messages`; live outbound sending requires `EMAIL_PROVIDER_API_KEY` or Email Workers binding |
