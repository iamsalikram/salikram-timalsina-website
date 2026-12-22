# Version 2.0 — Visual & Browser Verification Report

Verification was executed against the running Vite/Express app (`http://localhost:3000`) using headless Chromium (`playwright-cli`) at **Desktop (`1440×900`)** and **Mobile (`390×844`)**.

## Defects Found During Browser Audit & Fixed
1. **Direct-load HTTP `404` on V2 routes** (`/welcome`, `/literature`, `/travel`, `/resources`, `/social`, `/life-lately`) — fixed by registering all V2 public routes and `/literature/:slug` in both `server.ts` and `src/server/workerApp.ts` (unknown paths still return `404`).
2. **Devanagari letter-spacing split & spelling** on Nepali Literature banner (`स लि क रा म ति म ल्सि ना`) — fixed to `सालिकराम तिमल्सिना` with `tracking-normal` and global `[lang="ne"] { letter-spacing: 0 !important; }` reset.
3. **Welcome Screen footer white background & portrait framing** — fixed by replacing `<footer>` with a transparent `[role="contentinfo"]` bar (`rgba(0, 0, 0, 0)`), framing the portrait arch cleanly (no mountain bleed across the face), and lifting it above the social links so the entire Welcome Screen fits cleanly inside `1440×900`.
4. **Downloads table date truncation** (`Dec 7, 202`) — fixed by removing `.slice(0, 10)` on already-formatted dates (`Dec 7, 2026`, `Dec 14, 2026`, `Dec 11, 2026`).
5. **Admin sidebar discoverability & KPI label truncation** — expanded `EDITORIAL & V2` by default in `getDefaultAdminUiPreferences()` and shortened `All Recorded Events (Asia/Kathmandu)` to `All events (NPT)`.

## Re-Verified Results
- **Console errors across all audited V2 routes**: `0`
- **Desktop (`1440×900`)**: Welcome, Homepage, About, Articles, Literature, Travel, Gallery, Videos, Learning Resources, Downloads, Social Wall, Contact & Guestbook, Life Lately, Admin Dashboard, and Version Manager all rendered cleanly.
- **Mobile (`390×844`) horizontal overflow check (`scrollWidth / innerWidth`)**:
  - `/` → `390 / 390` (0px overflow)
  - `/literature` → `390 / 390` (0px overflow)
  - `/contact` → `390 / 390` (0px overflow)

## Honest Visual Note
The original V1 extracted author portrait (`about_portrait.png`) and sample gallery thumbnails are low-resolution source images, so they appear soft when scaled into editorial cards. They were intentionally preserved rather than replaced with fabricated faces; replace them via Media Library before publishing V2 live (see `V2_ASSET_REQUIREMENTS.md`).
