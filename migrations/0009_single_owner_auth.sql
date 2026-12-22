-- Migration 0009: Private Single-Owner Authentication, MFA, Sessions, Password Recovery & Login Appearance
-- Strictly additive and backwards-compatible with existing Cloudflare D1 tables and records.
-- Does NOT drop, truncate, alter destructively, or reseed any existing table.
-- Reuses existing owner record in `users` associated with ADMIN_OWNER_EMAIL (iamsalikram2057@gmail.com).

CREATE TABLE IF NOT EXISTS owner_auth_credentials (
  user_id TEXT PRIMARY KEY,
  password_hash TEXT,
  password_version TEXT NOT NULL DEFAULT 'pbkdf2_sha256_v1',
  password_set_at TEXT,
  password_changed_at TEXT,
  initial_setup_completed INTEGER NOT NULL DEFAULT 0,
  initial_setup_at TEXT,
  initial_setup_ip_hash TEXT,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  mfa_secret_encrypted TEXT,
  mfa_pending_secret_encrypted TEXT,
  mfa_enrolled_at TEXT,
  mfa_last_totp_step INTEGER,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS owner_mfa_recovery_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  code_digest TEXT UNIQUE NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_mfa_recovery_user ON owner_mfa_recovery_codes(user_id, used_at);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_digest TEXT UNIQUE NOT NULL,
  remember_me INTEGER NOT NULL DEFAULT 0,
  device_label TEXT NOT NULL DEFAULT 'Unknown device',
  browser_label TEXT NOT NULL DEFAULT 'Unknown browser',
  os_label TEXT NOT NULL DEFAULT 'Unknown OS',
  ip_hash TEXT NOT NULL DEFAULT '',
  auth_method TEXT NOT NULL DEFAULT 'native_password',
  mfa_verified_at TEXT,
  last_reauth_at TEXT,
  last_active_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  revoked_reason TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user ON admin_sessions(user_id, revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS admin_mfa_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_digest TEXT UNIQUE NOT NULL,
  remember_me INTEGER NOT NULL DEFAULT 0,
  device_label TEXT NOT NULL DEFAULT 'Unknown device',
  browser_label TEXT NOT NULL DEFAULT 'Unknown browser',
  os_label TEXT NOT NULL DEFAULT 'Unknown OS',
  ip_hash TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_admin_mfa_challenges_exp ON admin_mfa_challenges(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_digest TEXT UNIQUE NOT NULL,
  requested_ip_hash TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  used_at TEXT,
  invalidated_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS auth_security_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  event_type TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'blocked', 'info')),
  actor_email TEXT NOT NULL DEFAULT '',
  device_label TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_security_events_created ON auth_security_events(created_at DESC);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  rate_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  blocked_until TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_login_appearance (
  id TEXT PRIMARY KEY,
  config_json TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TEXT NOT NULL
);

-- Seed only appearance defaults if missing (never touches users, passwords, sessions, or content)
INSERT OR IGNORE INTO admin_login_appearance (id, config_json, updated_by, updated_at)
VALUES (
  'default',
  '{"logoUrl":"/assets/extracted/st_badge_navy.png","desktopBackgroundUrl":"/assets/v2/himalayan_sunset.jpg","mobileBackgroundUrl":"/assets/v2/himalayan_sunset.jpg","backgroundFocalPoint":"50% 42%","overlayOpacity":0.58,"displayName":"Salikram Timalsina","displayNameNe":"सालिकराम तिमल्सिना","welcomeHeading":"Welcome back, Salikram","welcomeHeadingNe":"पुनः स्वागत छ, सालिकराम","subtitle":"Sign in to manage your digital space.","subtitleNe":"आफ्नो डिजिटल स्थान व्यवस्थापन गर्न साइन इन गर्नुहोस्।","quote":"Words I write. Places I explore. Moments I capture.","quoteNe":"म लेख्ने शब्दहरू। म घुम्ने ठाउँहरू। म कैद गर्ने क्षणहरू।","signatureUrl":"","accentColor":"#FF7000","showLanguageSelector":true,"showClockDate":true,"showBackground":true,"showReturnLink":true}',
  'migration-0009',
  datetime('now')
);
