# Version 2.0 — Production Readiness Summary

## Verified Automated Checks
- **TypeScript (`npm run lint` / `tsc --noEmit`)**: Passing (0 errors)
- **Production Build (`compile_applet` / Vite build)**: Passing
- **Unit Test Suite (`npx --yes tsx --test tests/unit/*.test.ts`)**: 84/84 passing (10 suites, 0 failed)
- **Integration Verification (`node tests/verify-app.mjs`)**: Passing (public routes, 404 hygiene, 401 admin auth guard, contact/newsletter/article/media/maintenance/backup flows, isolated prod preview guard, and `dist/assets/aistudio` exclusion)
- **Cloudflare Worker Bundle (`npx wrangler deploy --dry-run`)**: Passing (706.31 KiB / 144.76 KiB gzip; bindings `DB`, `MEDIA_BUCKET`, `ASSETS`, `EMAIL`, and Resend env vars intact)
- **Browser Audit (`playwright-cli` Chromium)**: 0 console errors across all V2 routes; `390 / 390` zero horizontal overflow on mobile.

## Pre-Launch Checklist Before Switching V2.0 Live
1. **Back up production D1** (`salikram-cms-db`) and note the current backup snapshot.
2. **Apply additive migration & deploy Worker** manually:
   ```bash
   npx wrangler d1 migrations apply DB --remote
   npx wrangler deploy
   ```
3. **Verify V1.0 Classic remains live** at `https://salikramtimalsina.com.np` immediately after deploy.
4. **Upload high-resolution personal media** (author portrait, avatar, gallery photos, video thumbnails, CV PDF) via **Media Library**.
5. **Populate real V2 content** in **Literature**, **Travel Diaries**, **Social Wall**, **Life Lately**, and **Welcome & Clock**.
6. **Review Version 2.0 in authenticated preview** (`/admin/preview/v2`), verify emails still point to `info@salikramtimalsina.com.np` / `website@salikramtimalsina.com.np`, and confirm Turnstile + Resend work on `/contact`.
7. **Publish V2.0 Live** from **Admin Console → Version Manager** (instant one-click rollback to V1.0 remains available at any time).
