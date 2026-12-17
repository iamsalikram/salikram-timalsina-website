# Visual Assets Inventory & Replacement Guide

This file documents all images and media assets extracted from the reference design boards, any missing high-resolution or text-free originals, target dimensions, and how to replace them in the Administration Console without modifying code.

## 1. Clean Extracted Assets (Active in Preview)

| Asset Path | Pixel Size | Source Board | Usage | Notes / Replacement Target |
| --- | --- | --- | --- | --- |
| `/assets/extracted/hero_right_scene.png` | `190×171` | `sample_pages_dashboard.png` | Homepage hero portrait + Himalayan peaks | Cropped clean of overlaid typography; replace with transparent PNG of Salikram Timalsina (`≥ 1000×900`) over standalone Himalayan skyline (`≥ 1600×720`). |
| `/assets/extracted/about_portrait.png` | `54×58` | `sample_pages_dashboard.png` | Homepage "About Me" card & `/about` profile | Clean headshot crop; replace with high-resolution portrait (`≥ 800×800`, WebP/PNG). |
| `/assets/extracted/admin_avatar.png` | `32×32` | `sample_admin_dashboard.png` | Admin top bar avatar | Clean circular headshot; replace via Admin profile / Media Library (`≥ 256×256`). |
| `/assets/extracted/featured_article.png` | `107×55` | `sample_pages_dashboard.png` | Homepage Featured Article & Articles page lead | Himalayan sunrise peaks; replace with `1200×630` cover photo via Admin -> Articles. |
| `/assets/extracted/article_thumb_1.png` | `52×25` | `sample_pages_dashboard.png` | Article card: "Finding Balance in a Busy Life" | Landscape desk photo; replace with `1200×675` photo via Admin -> Articles. |
| `/assets/extracted/article_thumb_2.png` | `52×25` | `sample_pages_dashboard.png` | Article card: "Effective Time Management Tips" | Desk & planner photo; replace with `1200×675` photo via Admin -> Articles. |
| `/assets/extracted/article_thumb_3.png` | `52×24` | `sample_pages_dashboard.png` | Article card: "The Beauty of Travel and Exploration" | Mountain lake photo; replace with `1200×675` photo via Admin -> Articles. |
| `/assets/extracted/gallery_1.png` | `49×38` | `sample_pages_dashboard.png` | Gallery photo 1 + Video thumbnail 1 | Mountain reflection photo; replace with `1600×1200` RAW export via Admin -> Gallery. |
| `/assets/extracted/gallery_2.png` | `52×38` | `sample_pages_dashboard.png` | Gallery photo 2 + Video thumbnail 2 | Alpine meadow photo; replace with `1600×1200` export via Admin -> Gallery. |
| `/assets/extracted/gallery_3.png` | `52×38` | `sample_pages_dashboard.png` | Gallery photo 3 | Rhododendron mountain trail; replace with `1600×1200` export via Admin -> Gallery. |
| `/assets/extracted/gallery_4.png` | `50×38` | `sample_pages_dashboard.png` | Gallery photo 4 | Snow valley peaks; replace with `1600×1200` export via Admin -> Gallery. |
| `/assets/extracted/404_illustration.png` | `104×59` | `sample_pages_dashboard.png` | HTTP `404` page scenic "404" wooden signpost | Clean crop matching blue mountain backdrop; optional SVG/PNG upscale (`≥ 800×460`). |
| `/assets/extracted/st_badge_navy.png` | `51×49` | `sample_pages_dashboard.png` | Reference brand badge | Primary ST monogram renders as crisp scalable vector (`src/client/components/BrandMark.tsx`). |

## 2. Omitted Overlaid Board Crops (Intentionally Not Extracted)

The following thumbnails on `sample_pages_dashboard.png` had baked-in white text, play buttons, or view-count badges in the composite board:
- Hero left fade background (`Salikram Timalsina` headline over clouds)
- Video thumbnails (`A Short Travel Vlog`, `Nature in 4K`) with overlaid circular play badges
- Articles hero banner and Gallery hero banner with centered overlaid titles

Instead of flattening UI text into raster images, the application renders real semantic HTML overlays, duration badges, and interactive play buttons over clean landscape photos (`gallery_1.png`, `gallery_2.png`, `featured_article.png`).

## 3. Downloadable Document Assets (`public/files/`)

- `/files/Life-Productivity-Guide.pdf` (`PDF`, interactive viewer + downloadable)
- `/files/Study-Planning-Template.docx` (`DOCX`, valid OOXML package)
- `/files/Presentation-Template.pptx` (`PPTX`, valid OOXML package)

## 4. CMS Replacement Workflow

1. Open `/__preview/admin` (dev) or `/admin` -> **Media Library** and upload higher-resolution WebP/PNG/JPG photos or PDF/DOCX/PPTX documents (persisted to `/uploads/...` or Cloudflare R2 in production).
2. Assign the uploaded image URL in **Home Manager** (Hero Block / About Block), **Articles**, **Videos**, **Gallery**, or **Documents**.
3. Never commit unverified stock photos or another person's likeness for Salikram Timalsina.
