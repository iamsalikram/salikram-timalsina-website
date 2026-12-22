-- Version 2.0: The Himalayan Editorial Experience
-- Strictly additive migration. Backward-compatible with Version 1.0 Worker.
-- Default active public version remains 'v1' until explicitly published via Website Version Manager.

CREATE TABLE IF NOT EXISTS website_versions (
  id TEXT PRIMARY KEY,
  version_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  is_active INTEGER NOT NULL DEFAULT 0,
  config_json TEXT NOT NULL DEFAULT '{}',
  draft_config_json TEXT NOT NULL DEFAULT '{}',
  scheduled_at TEXT,
  published_at TEXT,
  updated_by TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS website_version_revisions (
  id TEXT PRIMARY KEY,
  version_key TEXT NOT NULL,
  revision_number INTEGER NOT NULL,
  action TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  actor_email TEXT NOT NULL DEFAULT 'system',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS literature_works (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_ne TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT 'कविता',
  language TEXT NOT NULL DEFAULT 'ne',
  excerpt TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  quote_highlight TEXT NOT NULL DEFAULT '',
  is_poetry INTEGER NOT NULL DEFAULT 1,
  cover_image TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT 'Salikram Timalsina',
  reading_time TEXT NOT NULL DEFAULT '2 min read',
  featured INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  comments_enabled INTEGER NOT NULL DEFAULT 1,
  likes_count INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS travel_destinations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_ne TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Nepal',
  latitude REAL NOT NULL DEFAULT 27.7172,
  longitude REAL NOT NULL DEFAULT 85.3240,
  cover_image TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  story_html TEXT NOT NULL DEFAULT '',
  duration TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'Moderate',
  altitude TEXT NOT NULL DEFAULT '',
  best_season TEXT NOT NULL DEFAULT '',
  estimated_budget TEXT NOT NULL DEFAULT '',
  distance TEXT NOT NULL DEFAULT '',
  itinerary_json TEXT NOT NULL DEFAULT '[]',
  budget_json TEXT NOT NULL DEFAULT '[]',
  linked_gallery_slug TEXT NOT NULL DEFAULT '',
  linked_video_slug TEXT NOT NULL DEFAULT '',
  linked_article_slug TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  sort_order INTEGER NOT NULL DEFAULT 0,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS social_posts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL DEFAULT 'instagram',
  handle TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  post_url TEXT NOT NULL DEFAULT '',
  media_url TEXT NOT NULL DEFAULT '',
  embed_html TEXT NOT NULL DEFAULT '',
  post_type TEXT NOT NULL DEFAULT 'photo',
  posted_at TEXT,
  likes_label TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guestbook_entries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  admin_reply TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS life_lately_items (
  id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL DEFAULT 'reading',
  title TEXT NOT NULL,
  title_ne TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  media_url TEXT NOT NULL DEFAULT '',
  href TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  display_date TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS i18n_translations (
  id TEXT PRIMARY KEY,
  locale TEXT NOT NULL,
  translation_key TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL,
  UNIQUE(locale, translation_key)
);

-- Indexes for common read paths
CREATE INDEX IF NOT EXISTS idx_literature_status ON literature_works(status, published_at);
CREATE INDEX IF NOT EXISTS idx_literature_genre ON literature_works(genre);
CREATE INDEX IF NOT EXISTS idx_travel_status ON travel_destinations(status, sort_order);
CREATE INDEX IF NOT EXISTS idx_social_status ON social_posts(status, platform, sort_order);
CREATE INDEX IF NOT EXISTS idx_guestbook_status ON guestbook_entries(status, created_at);
CREATE INDEX IF NOT EXISTS idx_life_lately_type ON life_lately_items(item_type, status, sort_order);
CREATE INDEX IF NOT EXISTS idx_version_revisions_key ON website_version_revisions(version_key, revision_number);

-- Non-destructive seed: Keep Version 1.0 active publicly by default, Version 2.0 as Draft.
INSERT OR IGNORE INTO website_versions (
  id, version_key, label, description, status, is_active,
  config_json, draft_config_json, scheduled_at, published_at, updated_by, created_at, updated_at
) VALUES (
  'ver-v1',
  'v1',
  'Version 1.0 — Classic Website',
  'Existing live production website design and layout.',
  'active',
  1,
  '{}',
  '{}',
  NULL,
  '2026-12-16T10:24:00+05:45',
  'system',
  '2026-12-16T10:24:00+05:45',
  '2026-12-16T10:24:00+05:45'
);

INSERT OR IGNORE INTO website_versions (
  id, version_key, label, description, status, is_active,
  config_json, draft_config_json, scheduled_at, published_at, updated_by, created_at, updated_at
) VALUES (
  'ver-v2',
  'v2',
  'Version 2.0 — The Himalayan Editorial Experience',
  'Redesigned bilingual digital magazine edition with Welcome screen, Literature, Travel Diaries, Photography mosaic, Dark Videos, Learning Resources, Download Centre, Social Wall, Guestbook, and Life Lately.',
  'draft',
  0,
  '{}',
  '{}',
  NULL,
  NULL,
  'system',
  '2026-12-21T00:00:00+05:45',
  '2026-12-21T00:00:00+05:45'
);
