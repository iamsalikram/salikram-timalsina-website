# Version 2.0 — Non-Destructive Version Switching & Rollback

Version 1.0 (Classic Website) and Version 2.0 (Himalayan Editorial Edition) coexist in the same application and database so you can launch or roll back safely without losing any content.

## How Version Selection Works
- `GET /api/public/version` returns `{ activeVersion, v2Status, v2ScheduledAt }` with `Cache-Control: no-store`.
- When `activeVersion === 'v1'` (default after migration `0008`), visitors on `https://salikramtimalsina.com.np` see **Version 1.0 Classic**.
- **Version 2.0** remains in `draft` until explicitly activated via **Admin Console → Version Manager**.
- In **development mode** (`import.meta.env.DEV`), a slim `DEV PREVIEW` bar lets you toggle instantly between `Preview V2.0`, `Preview V1.0`, and `Admin Console`. This bar is never compiled or shown in production.
- In **production**, `/__preview/admin` returns `404`, and authenticated admins can safely inspect `/admin/preview/v2` (`noindex, nofollow`, `Cache-Control: no-store`).

## Publishing Version 2.0 Live
1. Open **Admin Console → Version Manager** (`/version-manager`).
2. Click **Open Preview** and inspect your real CMS content across desktop and mobile.
3. Check the confirmation box (`I have previewed Version 2.0 and confirm switching the live public site...`).
4. Click **Publish V2.0 Live** — or pick an NPT date/time and click **Schedule Launch (NPT)**.
5. A backup revision of V1.0 is automatically appended to `website_version_revisions` before switching.

## Instant Rollback to Version 1.0
1. Open **Admin Console → Version Manager**.
2. Click **Roll back to V1.0 Classic**.
3. `website_versions` atomically marks `v1` active again and archives `v2` (without deleting any V2 data or config).
