# Version 2.0 — Implementation Progress Tracker

**Project**: Salikram Timalsina — Official Personal Website & Administration Console  
**Edition**: Version 2.0 — *The Himalayan Editorial Experience*  
**Status**: Complete & Verified (Non-Destructive Parallel Edition alongside V1.0)

> **Non-Destructive Guarantee**: Version 1.0 (Classic Website) remains active publicly by default in production (`GET /` serves V1 when `activeVersion === 'v1'`). Version 2.0 starts as `draft` and is only promoted publicly when explicitly activated by the owner via the **Website Version Manager**.

## Checklist

- [x] **01. Codebase Inspection & V1 Baseline Verification**
  - Existing migrations `0001`–`0007` left strictly untouched.
  - All 24 V1 admin modules, D1/R2 bindings, Cloudflare Access JWT auth, and Resend email identities (`info@salikramtimalsina.com.np`, `website@salikramtimalsina.com.np`) preserved.
- [x] **02. V2 Editorial Visual Assets**
  - High-resolution Himalayan/editorial imagery stored under `/public/assets/v2/`: `himalayan_sunset.jpg`, `mustang_banner.jpg`, `boudhanath_sunset.jpg`, `literature_watercolor.jpg`, `study_desk.jpg`.
  - Original author portrait retained (`/assets/extracted/about_portrait.png`) instead of substituting a synthetic face; high-resolution replacements documented in `V2_ASSET_REQUIREMENTS.md`.
- [x] **03. Additive Database Migration (`0008_v2_himalayan_editorial.sql`) & Repository Layer**
  - Added tables: `website_versions`, `website_version_revisions`, `literature_works`, `travel_destinations`, `social_posts`, `guestbook_entries`, `life_lately_items`, `i18n_translations`.
  - Seeded `v1` active / `v2` draft via `INSERT OR IGNORE`.
  - Implemented `src/server/db/v2Repo.ts` and `src/server/v2Handlers.ts` wired into both Express (`server.ts`) and Cloudflare Worker (`src/server/workerApp.ts`).
- [x] **04. Core V2 Shared Systems**
  - Bikram Sambat calendar converter (`src/shared/bikramSambat.ts`) with Nepali Devanagari numerals and monthly grid builder.
  - Universal device-local visitor clock hook (`src/client/hooks/useDeviceClock.ts`) with optional fixed-timezone override and honest weather lookup/fallback.
  - Bilingual English / नेपाली provider (`src/client/i18n/v2I18n.tsx`) with `V2_BASE_DICT`, `localStorage` persistence, `<html lang>`, and CMS-editable overrides.
  - Devanagari-safe typography (`Lora`, `Plus Jakarta Sans`, `Noto Serif Devanagari`, `Noto Sans Devanagari`) with `letter-spacing: 0` reset for `[lang="ne"]`.
- [x] **05. Version Management & V2 API Routes (Express + Worker Parity)**
  - Public routes registered for HTTP `200` on direct load in both `server.ts` and `src/server/workerApp.ts`: `/welcome`, `/literature`, `/literature/:slug`, `/travel`, `/photos`, `/resources`, `/downloads`, `/social`, `/guestbook`, `/life-lately`. Unknown routes continue returning HTTP `404`.
  - Public APIs: `/api/public/version`, `/api/public/v2/bundle`, `/api/public/weather`, `/api/public/literature`, `/api/public/travel`, `/api/public/social-wall`, `/api/public/life-lately`, `/api/public/guestbook` (POST with Turnstile).
  - Admin APIs under `/api/admin/versions/*`, `/api/admin/literature`, `/api/admin/travel`, `/api/admin/social-posts`, `/api/admin/guestbook`, `/api/admin/life-lately`, `/api/admin/translations`.
- [x] **06. V2 Shared Shell & Brand Components**
  - `V2BrandMark.tsx`, `V2EditorialUI.tsx`, `V2Shell.tsx` (top clock bar, sticky header, `More ▾` dropdown, search modal, mobile drawer, compact `#081B32` footer with `info@salikramtimalsina.com.np`).
- [x] **07. All 14 V2 Public Pages & Responsive Mobile Views**
  - `V2WelcomePage`, `V2HomePage`, `V2AboutPage`, `V2ArticlesPage`, `V2ArticleReaderPage`, `V2LiteraturePage`, `V2TravelPage`, `V2PhotographyPage`, `V2VideosPage`, `V2LearningResourcesPage`, `V2DownloadsPage`, `V2SocialWallPage`, `V2ContactGuestbookPage`, `V2LifeLatelyPage`, and `V2PublicApp`.
  - Dev-only instant switcher bar for V2.0 / V1.0 / Admin Console (excluded from production builds).
- [x] **08. Admin Console Redesign (`15-Admin-Dashboard`) & 8 New V2 Modules**
  - Deep navy `#081B32` sidebar with bottom Himalayan sunset accent, solid `#FF7000` active pill, orange-outlined `View Site` button, and `Editorial & V2` nav group expanded by default.
  - All 24 V1 modules preserved + 8 new modules: `version-manager`, `v2-welcome`, `literature`, `travel`, `social-wall`, `guestbook`, `life-lately`, `languages`.
- [x] **09. Verification, Browser Audit & Documentation**
  - TypeScript lint (`tsc --noEmit`), Vite build (`compile_applet`), unit tests (84/84), integration verifier (`node tests/verify-app.mjs`), and `npx wrangler deploy --dry-run` all passing.
  - Playwright Chromium audit verified desktop (`1440×900`) and mobile (`390×844`, `390 / 390` zero horizontal overflow) with 0 console errors after fixing direct V2 route 404s, Devanagari tracking/spelling, Welcome footer contrast, Downloads date slicing, and Admin KPI truncation.
  - All 8 required V2 documentation files written.
