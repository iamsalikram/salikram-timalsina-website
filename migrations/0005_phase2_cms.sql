-- Migration 0005: Phase 2 CMS Restructuring (Articles Revisions, Categories/Tags, Ads Manager, Preferences)
-- Strictly additive migration preserving all existing production tables and records.

ALTER TABLE articles ADD COLUMN subtitle TEXT;
ALTER TABLE articles ADD COLUMN workflow_state TEXT;
ALTER TABLE articles ADD COLUMN meta_json TEXT;

CREATE TABLE IF NOT EXISTS article_revisions (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL,
  revision_number INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'manual' CHECK (kind IN ('autosave', 'working_draft', 'manual', 'published', 'restore')),
  title TEXT NOT NULL,
  subtitle TEXT,
  slug TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  body_html TEXT NOT NULL,
  meta_json TEXT,
  editor_email TEXT,
  editor_name TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_article_revisions_art ON article_revisions(article_id, revision_number DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT DEFAULT 'Bookmark',
  color TEXT DEFAULT '#155EEF',
  tint TEXT DEFAULT '#EEF4FF',
  parent_id TEXT,
  thumbnail_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  show_on_homepage INTEGER NOT NULL DEFAULT 1,
  seo_title TEXT,
  seo_description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO categories (id, slug, name, description, icon, color, tint, sort_order, enabled, show_on_homepage, created_at, updated_at) VALUES
  ('cat-lifestyle', 'lifestyle', 'Lifestyle', 'Mindful routines, Himalayan journeys, and balanced living.', 'Compass', '#0284C7', '#E0F2FE', 1, 1, 1, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45'),
  ('cat-productivity', 'productivity', 'Productivity', 'Systems, calm focus, and practical weekly workflows.', 'Clock', '#155EEF', '#EEF4FF', 2, 1, 1, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45'),
  ('cat-self-development', 'self-development', 'Self-Development', 'Reflective essays on discipline, clarity, and personal growth.', 'Sparkles', '#7C3AED', '#F3E8FF', 3, 1, 1, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45'),
  ('cat-travel', 'travel', 'Travel', 'Trails, mountain valleys, and field notes across Nepal.', 'Mountain', '#0D9488', '#CCFBF1', 4, 1, 1, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45'),
  ('cat-technology', 'technology', 'Technology', 'Thoughtful tools, digital craftsmanship, and modern publishing.', 'Cpu', '#2563EB', '#DBEAFE', 5, 1, 1, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45'),
  ('cat-photography', 'photography', 'Photography', 'Visual essays, light studies, and mountain photography.', 'Camera', '#D97706', '#FEF3C7', 6, 1, 1, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45'),
  ('cat-general', 'general', 'General', 'Announcements, essays, and broader commentary.', 'FileText', '#475569', '#F1F5F9', 7, 1, 0, '2026-12-16T10:24:00+05:45', '2026-12-16T10:24:00+05:45');

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT DEFAULT '#155EEF',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  advertiser TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'scheduled', 'completed')),
  start_date TEXT,
  end_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  manual_sponsorship_amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  advertiser_name TEXT NOT NULL DEFAULT '',
  campaign_id TEXT,
  ad_type TEXT NOT NULL DEFAULT 'custom_banner' CHECK (ad_type IN ('custom_banner', 'sponsored', 'house_promo', 'adsense', 'native')),
  slot_key TEXT NOT NULL DEFAULT '',
  placements_json TEXT NOT NULL DEFAULT '[]',
  image_url TEXT DEFAULT '',
  alt_text TEXT DEFAULT '',
  title TEXT DEFAULT '',
  body_text TEXT DEFAULT '',
  cta_label TEXT DEFAULT 'Learn More',
  link_url TEXT DEFAULT '',
  open_new_tab INTEGER NOT NULL DEFAULT 1,
  sponsored_rel INTEGER NOT NULL DEFAULT 1,
  width INTEGER,
  height INTEGER,
  responsive INTEGER NOT NULL DEFAULT 1,
  alignment TEXT NOT NULL DEFAULT 'center',
  bg_color TEXT DEFAULT '',
  border_radius TEXT DEFAULT '12px',
  margin_y TEXT DEFAULT '16px',
  padding TEXT DEFAULT '12px',
  start_date TEXT,
  end_date TEXT,
  device_targets_json TEXT NOT NULL DEFAULT '["desktop","tablet","mobile"]',
  page_targets_json TEXT NOT NULL DEFAULT '["all"]',
  category_targets_json TEXT NOT NULL DEFAULT '[]',
  adsense_slot_id TEXT DEFAULT '',
  adsense_format TEXT DEFAULT 'auto',
  priority INTEGER NOT NULL DEFAULT 10,
  weight INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'paused' CHECK (status IN ('active', 'paused', 'scheduled', 'expired')),
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  manual_revenue_note TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ad_items_status ON ad_items(status, priority DESC);

CREATE TABLE IF NOT EXISTS admin_preferences (
  user_email TEXT PRIMARY KEY,
  prefs_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
