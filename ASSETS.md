# Salikram Timalsina — Digital Space (v1.0.0) Assets

All permanent built-in website media assets are stored inside **`public/assets/salikram/`** (committed to Git and copied into `dist/assets/salikram/` during `npm run build`).

## Directory Structure (`public/assets/salikram/`)

- `branding/` (9 PNG files): circular portrait logo, mobile/admin/email logo variants, `favicon.png`, browser icon, Apple touch icon, app icon
- `welcome/` (3 WebP files): desktop backdrop, mobile backdrop, personal portrait
- `homepage/` (3 WebP files): hero landscape, personal portrait, newsletter banner
- `about/` (4 WebP files): main portrait, journey photo, interests photo, contact portrait
- `banners/` (11 WebP files): dedicated page header banners across all public sections
- `travel/` (5 WebP files): strictly separated Kalinchok (`kalinchok/`), Mustang (`mustang/`), and landscape (`landscapes/`) frames
- `photography/` (3 WebP files): personal and nature frames
- `admin/` (2 WebP files): desktop & mobile login backgrounds
- `footer/` (1 WebP file): footer valley strip
- `social/` (1 WebP file): OpenGraph / Twitter social sharing preview (`1200x630`)
- `videos/` (4 MP4 files): silent ambient clips loaded with `preload="none"`
- `posters/` (4 WebP files): paired video poster thumbnails
- `manifest.json`: canonical manifest metadata

Total permanent asset library: **50 unique media files + `manifest.json` = 51 files (17.18 MB / 16.38 MiB)** with zero duplicates and zero AI Studio hash filenames.

## Additional Public Static Files

- `public/files/` (3 files, 2.9 KB): downloadable educational templates (kept untouched).

## Excluded / Ignored Directories

- `public/uploads/`, `preview-uploads/`, `public/salikram/`, `data/`, `*.db*`, `.env*` remain gitignored and excluded from `dist/`.
- Legacy folders (`public/assets/aistudio/`, `public/assets/extracted/`, `public/assets/v2/`, `src/assets/images/`) have been removed from the active codebase and excluded in `vite.config.ts` `.assetsignore`.
- CMS-uploaded custom images and videos are stored in Cloudflare R2 (`MEDIA_BUCKET`) and referenced via D1 without modifying built-in files under `public/assets/salikram/`.

## 3-State CMS Asset Precedence

Every built-in template slot supports three states managed in CMS Site Identity & Website Designer:

1. **Hidden** (`imageFraming[slot].hidden === true`): hides the slot completely on the public site.
2. **Custom** (non-empty custom non-legacy URL): displays the owner's uploaded or selected R2/Media Library asset while showing a preview of the original template asset for one-click restoration.
3. **Original Template** (default): automatically serves the canonical `/assets/salikram/...` asset from `src/shared/salikramTemplateAssets.ts`.

## Notes

- No binary `.ico` file was included in the supplied media pack; `GET /favicon.ico` safely serves/redirects to `/assets/salikram/branding/favicon.png`.
- High-resolution recrop master (`portrait-source_5eaf7cd7.webp`) is excluded from production assets.
