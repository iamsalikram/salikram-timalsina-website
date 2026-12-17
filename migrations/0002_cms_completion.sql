-- Migration 0002: Analytics events, ad telemetry, newsletter campaigns, backups, and announcement scheduling

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL DEFAULT 'pageview',
  path TEXT NOT NULL,
  entity_type TEXT,
  entity_slug TEXT,
  visitor_hash TEXT NOT NULL,
  referrer_source TEXT NOT NULL DEFAULT 'Direct',
  device_type TEXT NOT NULL DEFAULT 'Desktop',
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analytics_created ON analytics_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_path ON analytics_events(path);

CREATE TABLE IF NOT EXISTS ad_events (
  id TEXT PRIMARY KEY,
  slot_key TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('impression', 'click')),
  path TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'Desktop',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ad_events_slot ON ad_events(slot_key, created_at DESC);

CREATE TABLE IF NOT EXISTS newsletter_campaigns (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'All Subscribers',
  body_html TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent')),
  recipient_count INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS backups (
  id TEXT PRIMARY KEY,
  backup_type TEXT NOT NULL DEFAULT 'database',
  scope TEXT NOT NULL DEFAULT 'database',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  created_by TEXT NOT NULL,
  note TEXT,
  snapshot_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

ALTER TABLE announcements ADD COLUMN starts_at TEXT;
ALTER TABLE announcements ADD COLUMN ends_at TEXT;
