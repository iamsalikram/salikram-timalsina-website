# Version 2.0 — Additive Database Migration Guide

Version 2.0 adds a single additive SQL migration file:

- **File**: `migrations/0008_v2_himalayan_editorial.sql`
- **Previous migrations (`0001`–`0007`)**: Strictly untouched.
- **Safety**: Uses `CREATE TABLE IF NOT EXISTS` and `INSERT OR IGNORE`. Zero `DROP`, `TRUNCATE`, or destructive `ALTER` statements on existing production tables.

## Tables Added in Migration `0008`
1. `website_versions` — tracks `v1` (seeded `is_active = 1, status = 'active'`) and `v2` (seeded `is_active = 0, status = 'draft'`), draft/published JSON configs, and optional `scheduled_at`.
2. `website_version_revisions` — append-only audit log of draft saves, pre-switch backups, publishes, schedules, cancellations, and rollbacks.
3. `literature_works` — poems, ghazals, muktaks, essays, stories, quote highlights, likes, and status.
4. `travel_destinations` — Nepal map pins, coordinates, altitude, itinerary JSON, budget JSON, media, and status.
5. `social_posts` — curated social channel entries.
6. `guestbook_entries` — moderated visitor guestbook notes (`pending` / `approved` / `hidden`).
7. `life_lately_items` — quotes, current reading, listening, memories, and favourite places.
8. `i18n_translations` — CMS overrides for `en` and `ne` interface strings.

## Applying Manually to Production D1
Wait until you have backed up D1 and are ready to deploy V2 code:

```bash
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

> **Note**: Neither command was executed automatically from this environment. Your live database remains untouched until you run them manually.
