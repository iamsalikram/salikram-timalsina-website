# Database Schema & Migration Guide (SQLite & Cloudflare D1)

The CMS uses identical SQLite-compatible DDL across both local Node development (`node:sqlite` via `src/server/db/sqliteRepo.ts`) and Cloudflare D1 production (`salikram-cms-db` via `src/server/db/d1Adapter.ts`).

---

## Schema Tables Overview

| Migration | Tables / Columns Created | Purpose |
| --- | --- | --- |
| `migrations/0001_initial.sql` | `users`, `articles`, `pages`, `videos`, `gallery_albums`, `gallery_photos`, `documents`, `media_assets`, `comments`, `messages`, `newsletter_subscribers`, `announcements`, `ad_slots`, `home_layouts`, `site_settings`, `audit_logs`, `redirects` | Core CMS entities, RBAC team accounts, Home Manager versions, Maintenance settings JSON, and redirects |
| `migrations/0002_cms_completion.sql` | `analytics_events`, `ad_events`, `newsletter_campaigns`, `backups`, `announcements.starts_at`, `announcements.ends_at` | Real visitor/ad telemetry, persisted newsletter campaigns, persisted SHA-256 backup history, scheduled announcements |

---

## Local SQLite Initialization

On startup (`server.ts`), `SqliteCmsRepository` automatically:
1. Executes `migrations/0001_initial.sql`.
2. Executes `migrations/0002_cms_completion.sql` idempotently.
3. Seeds initial sample articles, videos, gallery album/photos, documents, announcements, ad slots, pages, Home Manager blocks, and site settings **only if `site_settings` does not exist**, preserving all existing user records and content across restarts.

---

## Applying Migrations to Cloudflare D1 (`salikram-cms-db`)

Test migrations against a local Wrangler D1 instance before touching remote D1:

```bash
# Local Wrangler D1 test
npx wrangler d1 migrations apply salikram-cms-db --local

# Inspect tables locally
npx wrangler d1 execute salikram-cms-db --local --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"

# Apply remotely when ready to provision production
npx wrangler d1 migrations apply salikram-cms-db --remote
```

## Exporting Local Data to D1

To carry existing local edits/content into D1 cleanly:
1. Open **Admin Console → Backup & Restore** and download a **Full Backup JSON** snapshot (`checksumSha256` verified).
2. In your authenticated live D1-backed Admin Console, inspect the backup via **Dry-Run Inspect** and run **Restore** (or use `POST /api/admin/backup/restore`).
