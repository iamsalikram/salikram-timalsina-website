# Version 2.0 — Visual Reference Audit (All 16 Reference Files)

This audit honestly records implementation and browser-verification alignment against all 16 user-supplied reference PNGs in `/public/assets/aistudio/`. **No full reference screenshot is used as a page background or flattened UI**; all interfaces are built with semantic, responsive React/TypeScript/Tailwind components.

| # | Reference Filename | Page / Scope | Target Route | Status | Verified Implementation & Honest Notes |
|---|---|---|---|---|---|
| 01 | `01-Welcome_245ca659.png` | Welcome Screen | `/welcome` | Verified | Full-bleed Himalayan sunset backdrop, ST logo, language/theme toggles, signature SVG, orange `Enter Website →`, framed right portrait arch (no mountain bleed across face), transparent bottom live device-local clock + Gregorian + BS date + social links fitting cleanly inside `1440×900`. Author portrait awaits high-res upload. |
| 02 | `02-Homepage_fe56c551.png` | Homepage | `/` | Verified | Sunrise Himalayan hero, `— Latest publications` 3-col cards, Literature / About Me row, Travel Diaries banner, photography strip, Learning Resources / Newsletter strip. Old extracted V1 article thumbnails appear soft and await high-res originals. |
| 03 | `03-About_6a492d94.png` | About Me | `/about` | Verified | Panoramic banner, 2-col profile with portrait + signature + CTA, vertical orange `My Journey` timeline, Skills & Passions, `Let's Connect` card, valley strip. Portrait/gallery thumbnails await high-res originals. |
| 04 | `04-Articles_649b49c6.png` | Articles Listing | `/articles` | Verified | Featured Article hero, category filter pills, horizontal article cards + pagination, sidebar search / Popular reads / Topics / Newsletter. |
| 05 | `05-Article-Reader_541dbb86.png` | Article Reader | `/articles/:slug` | Implemented | Editorial reader with breadcrumb, toolbar (`Listen`, `A-/A+`, `Save`, `Print`, `Share`), drop cap, comments, TOC/related sidebar. |
| 06 | `06-Nepali-Literature_72ee7177.png` | Nepali Literature | `/literature` | Verified | Watercolor mountain/book/tea banner, fixed Devanagari eyebrow (`सालिकराम तिमल्सिना`, `letter-spacing: 0`), Featured Work card, genre filter pills, Literature Index, Featured Poem Quote card with downloadable quote image. |
| 07 | `07-Travel_6ac9a9bf.png` | Travel Diaries | `/travel` | Verified | Mustang banner, interactive SVG Nepal map with clickable pins + destination list cards, Featured Journeys 3-col, Sample Route tabbed itinerary timeline + stats. |
| 08 | `08-Photography_e63d0eba.png` | Photography | `/gallery`, `/photos` | Verified | Panoramic banner, centered filter pills, asymmetric editorial mosaic, Photo Albums row, lightbox viewer. Sample extracted V1 thumbnails are low-res and await real high-res photography. |
| 09 | `09-Videos_a5196b89.png` | Video Gallery | `/videos` | Verified | Deep navy `#081B32` dark editorial layout, platform filter pills, featured 16:9 player + dark playlist panel, Landscape Videos grid. |
| 10 | `10-Learning-Resources_85d5a03e.png` | Learning Resources | `/resources` | Verified | Study desk banner, Grade XI / XII tabs, 4 cascading filters, dual English/Nepali edition cover cards, 5 quick-link cards, All units + Recent uploads columns. |
| 11 | `11-Downloads_a2907ba6.png` | Download Centre | `/documents`, `/downloads` | Verified | Mountain banner, searchable/filterable File Library table (fixed full date display `Dec 7, 2026`), live Document Preview panel with download button, Popular Downloads row. |
| 12 | `12-Social-Wall_36ab8223.png` | Social Wall | `/social` | Verified | Boudhanath sunset banner, platform filter pills (`All`, `Instagram`, `YouTube`, `TikTok`, `X`, `Facebook`, `LinkedIn`), 3-col curated masonry feed labeled as preview samples in dev mode. |
| 13 | `13-Contact-Guestbook_09b56def.png` | Contact & Guestbook | `/contact` | Verified | Boudhanath banner, real email `info@salikramtimalsina.com.np`, contact form, Guestbook section with `Leave a note →`, full-width mountain Newsletter bar. |
| 14 | `14-Life-Lately_de34387a.png` | Life Lately | `/life-lately` | Verified | Hero banner, Picture Quote of the Day, Currently reading & Listening lately, On this day, Favourite places, interactive Bikram Sambat calendar (`पुस २०८३`), live World Clocks (Kathmandu/London/New York), Surprise me, Saved reading list. |
| 15 | `15-Admin-Dashboard_0bb9fda2.png` | Admin Dashboard | `/admin`, `/__preview/admin` | Verified | Deep navy sidebar with bottom mountain artwork, `EDITORIAL & V2` expanded by default, orange active pill, white top bar with `View Site`, 4 pastel KPI sparkline cards (real DB counts, `All events (NPT)`), orange Traffic Overview chart, right-hand Home Manager toggle panel, Launch Readiness checklist, and Version Manager. |
| 16 | `16-Mobile-Views_81f5f5ed.png` | Mobile Responsive | `<768px` (`390×844`) | Verified | Responsive layouts verified at `390 / 390` (`scrollWidth / innerWidth`) with zero horizontal overflow on `/`, `/literature`, and `/contact`. |

## Mandatory Email & Data Overrides
- Public contact email: **`info@salikramtimalsina.com.np`** (never mockup `contact@`).
- Automated outbound sender: **`website@salikramtimalsina.com.np`**.
- Public visitor clock: **Device local timezone** by default (optional fixed-timezone override in CMS).
- Admin KPIs: **Real database counts only** (no hardcoded mockup figures).
