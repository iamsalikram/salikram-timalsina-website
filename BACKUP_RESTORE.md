# Backup & Restore Operations Guide

The CMS includes persisted SHA-256 verified snapshot backups in both the Administration Console (**Backup & Restore** module) and REST API (`src/server/db/sqliteRepo.ts`, `src/server/db/d1Adapter.ts`, `src/shared/cmsLogic.ts`).

---

## Snapshot Format & Integrity

Every exported/created backup JSON includes:
- `schemaVersion`: Snapshot format identifier (`2.0`)
- `scope`: `'database'` or `'full'` (includes full `homeRevisions` and media catalog)
- `exportedAt`: UTC ISO-8601 creation timestamp
- `checksumSha256`: SHA-256 digest of the canonical payload computed via WebCrypto (`computeSha256Hex`)
- Entity collections: `settings`, `homeLayout`, `homeDraftLayout`, `homeRevisions`, `articles`, `pages`, `videos`, `galleryAlbums` (with nested `photos`), `documents`, `mediaAssets`, `announcements`, `adSlots`, `redirects`, `newsletterCampaigns`

> **Security Note**: User password hashes (`password_hash`) and environment secrets are excluded from backups.

---

## Creating & Downloading Backups

1. Navigate to **Administration Console → Backup & Restore**.
2. Choose **Database Snapshot** (`database`) or **Full Site Snapshot** (`full`) with an optional note, then click **Create Snapshot**.
   - Persists metadata (`id`, `backupType`, `scope`, `sizeBytes`, `sha256`, `createdBy`, `note`, `createdAt`) and snapshot payload in the `backups` table.
3. Click **Download** on any historical entry (or **Export Current JSON**) to save locally to disk or external storage.

---

## Dry-Run Inspection & Safe Restore

Before overwriting live records:
1. Upload a `.json` backup file in **Backup & Restore**.
2. Click **Inspect (Dry Run)** (`POST /api/admin/backup/inspect`):
   - Recomputes and verifies `checksumSha256` against the JSON payload (rejects corrupted/tampered files).
   - Counts total records, new records, and conflicting existing IDs across Articles, Pages, Videos, Albums, Documents, Announcements, and Redirects.
3. Click **Restore Backup** (`POST /api/admin/backup/restore`):
   - **Automatic Pre-Restore Safety Snapshot**: Before modifying any table, the server creates and persists a `'pre-restore'` backup (`safetyBackupId`) so you can roll back immediately if needed.
   - Restores settings, Home Manager draft layout (never silently overwrites published homepage without review unless included), content entities, ads, redirects, and campaigns.

---

## Maintenance Mode Recovery

If Maintenance Mode was left active or blocked public access unexpectedly:
- Admin routes (`/admin`, `admin.salikramtimalsina.com.np`, and dev `/__preview/admin`) **never** return HTTP `503` and remain reachable to click **End Maintenance** or **Cancel Schedule**.
- In non-production dev preview, an **Admin Recovery Panel** appears directly on the Maintenance page with **Preview Original Website**, **End Maintenance & Restore Site**, and **Open Admin Console**.
- Scheduled maintenance windows (`Asia/Kathmandu` `+05:45`) with `autoRestore: true` restore automatically when the end timestamp arrives via server evaluation and Cron Triggers.
