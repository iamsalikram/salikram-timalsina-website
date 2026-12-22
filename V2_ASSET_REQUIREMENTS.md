# Version 2.0 — Asset Requirements & Replacement Guide

Version 2.0 ships with crisp, production-ready editorial landscapes in `/public/assets/v2/`, while intentionally keeping your **original real portrait** (`/assets/extracted/about_portrait.png`) instead of substituting a synthetic face.

## Included V2 Editorial Assets (`/public/assets/v2/`)
| File | Used On | Status |
|---|---|---|
| `himalayan_sunset.jpg` | Welcome screen backdrop, Homepage hero, Newsletter strip, About/Videos banners | Ready (high-res) |
| `mustang_banner.jpg` | Travel Diaries, Life Lately, Photography, Downloads banners, valley strip | Ready (high-res) |
| `boudhanath_sunset.jpg` | Contact & Guestbook banner, Social Wall banner | Ready (high-res) |
| `literature_watercolor.jpg` | Nepali Literature watercolor banner & featured card | Ready (high-res) |
| `study_desk.jpg` | Learning Resources banner | Ready (high-res) |

## Assets Recommended From You Before Activating V2 Live
Upload these via **Admin Console → Media Library** (stored in Cloudflare R2 `salikram-cms-media`) and assign them in **Welcome & Clock**, **Articles**, **Gallery**, **Videos**, **About**, and **Life Lately**:

1. **Author Portrait (Vertical 4:5, min 1200×1500px, JPG/WebP)** — replaces the low-res extracted `about_portrait.png` on Welcome, About, and Contact pages.
2. **Author Avatar (Square 1:1, min 512×512px)** — Admin Console header & author bylines.
3. **Handwritten Signature (Optional transparent PNG/SVG)** — overrides the default vector signature in `Welcome & Clock`.
4. **Original Photography Set (min 1600px wide)** — replaces the blurry V1 extracted gallery/article thumbnails visible in dev preview (`about`, `articles`, `gallery`, `travel`, `videos`).
5. **Authentic Video Thumbnails (16:9, 1280×720px)** — for YouTube / travel vlogs.
6. **Optional Textbook Cover Images (3:4, 900×1200px)** — English and Nepali editions in Learning Resources.
7. **CV / Resume PDF** — attach to the `Download CV` button on About Me.

## Asset Safety Rules
- Do **not** deploy `/public/assets/aistudio/` reference mockups — the build and `verify-app.mjs` already verify they are excluded from `dist/assets/aistudio/`.
- Prefer WebP or optimized JPEG (< 400 KB per banner) for fast Cloudflare delivery.
