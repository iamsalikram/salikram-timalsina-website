# Salikram Timalsina — Digital Space (Version 1.0.0)

- **Official Website Name**: Salikram Timalsina — Digital Space
- **Internal Project Name**: `IAMSALIKRAM`
- **Software Version**: `1.0.0`
- **Public Correspondence**: `info@salikramtimalsina.com.np`
- **Automated Sender**: `website@salikramtimalsina.com.np`
- **Administration Timezone**: `Asia/Kathmandu`
- **Public Visitor Clock**: Device-local timezone by default (optional fixed override in Admin → Welcome Page)

## Architecture Summary
The legacy frontend, unused stylesheets, and edition-switching system have been permanently removed. The mountain-inspired bilingual website (`English | नेपाली`) is now the sole official website served at `https://salikramtimalsina.com.np`, managed exclusively via the private Administration Console at `https://admin.salikramtimalsina.com.np`.

## Preserved Production Infrastructure
- Cloudflare Worker: `salikram-timalsina-web`
- Cloudflare D1: `salikram-cms-db` (binding: `DB`)
- Cloudflare R2: `salikram-cms-media` (binding: `MEDIA_BUCKET`)
- Cloudflare Access: `iamsalikram.cloudflareaccess.com`
- Resend Transactional Email & Turnstile anti-spam verification
- All applied database migrations (`0001` through `0008`) remain intact with zero destructive changes.

## Dedicated CMS Workflow
Configuration edits in **Welcome Page**, **Site Identity**, and **About Me** use direct **Save Draft**, **Preview**, and **Publish Live** actions backed by `/api/admin/site/config`, `/api/admin/site/draft`, and `/api/admin/site/publish`. Every change is recorded in the configuration revision history.

### Personal Media Assets Still Awaiting High-Resolution Upload
The following placeholder assets can be replaced directly inside the Admin Console using the built-in **Upload** buttons (which store assets in R2 via `/api/admin/upload`):
1. High-resolution personal portrait (Welcome Page & About Me)
2. Brand logo & signature SVG/PNG (Site Identity & Welcome Page)
3. Secondary About Me photos & CV PDF (About Me)
4. Custom section banner photography (Site Identity)
