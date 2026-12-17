# Project Progress & Architecture Status

## Completed & Runnable in This Workspace (Draft 2)
- **Public Website (All 16 Templates + Custom CMS Pages + Real HTTP 404)**:
  - Homepage (`/`) rendered via `HomePageRenderer` (`1380px` proportional container scale matching reference board), crisp unwashed Hero portrait (`object-top` + narrow left-seam blend only), Himalayan silhouette backdrop, Latest Updates ticker, 6 categories, paired rows (`Featured Article` + `About Me`, `Latest Articles / Trending / Most Viewed` tabs + `Popular Videos`, `Gallery Highlights` + `Documents & Resources`), newsletter subscription, 4-column navy footer, and a clearly labeled temporary dev-only **Admin Console (Draft Preview)** link (`/__preview/admin`) directly below the footer copyright.
  - Complete secondary pages: `/about`, `/articles`, `/articles/[slug]` (with auto Table of Contents + tags + share actions + moderated comments), `/videos`, `/videos/[slug]`, `/gallery`, `/gallery/[slug]` (with keyboard lightbox), `/documents`, `/documents/[slug]` (with real binary file downloads), `/contact` (with CMS-managed FAQs), `/search?q=`, `/privacy-policy`, `/terms-of-service`, `/sitemap`, `/sitemap.xml`, `/robots.txt`, custom CMS pages, and real HTTP `404` status for unknown URLs.
  - CMS-controlled dynamic page sidebars (`sidebarConfig`) across Articles, Article Detail, Videos, Video Detail, and Documents pages (automatically collapsing to full width when 0 widgets are enabled).
  - Genuine responsive mobile drawer (`#003975`), persistent Light & Dark themes (`site-default`, `system`, `light`, `dark`), and Nepali Devanagari (`Noto Sans Devanagari`) support.
- **Administration Console & Complete Home Manager**:
  - Isolated Dev Preview (`/__preview/admin`, `/__preview/admin/home-manager`, `/__preview/admin/<module>`) strictly disabled in production (`NODE_ENV=production` returns `404` and blocks preview headers with `401`).
  - Authenticated Live Console (`/admin`, `/home-manager`) supporting Cloudflare Access JWT (`CF-Access-Jwt-Assertion`), `ADMIN_PASSCODE`, or dev-only first-run owner password claim (`/api/auth/bootstrap` disabled in production -> `/api/auth/login`) with `scrypt` password hashing and Bearer session tokens.
  - Enhanced Admin Shell: collapsible desktop sidebar rail (with persisted state), mobile slide drawer, debounced global CMS search across modules and live database records (`/api/admin/search`), dynamic notification badge/popover, and explicit `"Demo Data"` indicator when previewing demo metrics.
  - Complete 8-tab Visual Home Manager (`Visual Editor`, `Section Manager`, `Content Settings`, `Design & Styling`, `Responsive Settings`, `Homepage SEO`, `Revision History`, `Page Settings`) with drag-and-drop & duplicate actions, non-clipping Desktop/Tablet/Mobile previews, full block Style tokens (light & dark), undo/redo, draft isolation, scheduled publish, rollback, JSON export, and Reset Default Layout.
  - Enhanced CMS Modules: multi-select article bulk actions & pagination, inline delete confirmations across modules, full 7-slot ad configuration editor, inner page Sidebar Widget Manager, Contact FAQ Manager, Newsletter CSV export + campaign preview, and JSON Backup Export & Restore (`/api/admin/backup/restore`).
  - Isolated SQLite databases: `data/salikram-dev-preview.db` in development preview and `data/salikram-prod.db` in production, with zero third-party AI/API key dependencies.
- **Cloudflare Workers / D1 / R2 Production Scaffolding**:
  - `/wrangler.toml`, `/migrations/0001_initial.sql`, `/src/server/db/d1Adapter.ts`, and `/src/workers/index.ts`.

## Production Deployment Follow-up (External Credentials / Cloud Environment)
1. Provision Cloudflare D1 database (`salikram-cms-db`) and R2 bucket (`salikram-cms-media`) and populate IDs in `wrangler.toml`.
2. Configure optional production secrets (`ADMIN_PASSCODE`, `ADMIN_SESSION_SECRET`, `CF_ACCESS_AUDIENCE`, optional `TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY`, optional `EMAIL_PROVIDER_API_KEY`; see `DEPLOYMENT.md`).
3. Replace extracted reference crops listed in `ASSETS.md` with original high-resolution photographs via **Admin -> Media Library** as desired.

