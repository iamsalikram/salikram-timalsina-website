-- Migration 0006: Phase 3 — Complete Email Communication, Automatic Replies,
-- Persistent Notification Centre, Moving Ticker/Announcements, Newsletter Double Opt-In,
-- and Website Automation Rules.
-- Strictly additive migration preserving all existing production tables and records.

-- 1. Extend messages table for full Communication Centre
ALTER TABLE messages ADD COLUMN reference_number TEXT;
ALTER TABLE messages ADD COLUMN folder TEXT NOT NULL DEFAULT 'inbox';
ALTER TABLE messages ADD COLUMN starred INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN read_at TEXT;
ALTER TABLE messages ADD COLUMN replied_at TEXT;
ALTER TABLE messages ADD COLUMN internal_notes TEXT;
ALTER TABLE messages ADD COLUMN admin_email_status TEXT;
ALTER TABLE messages ADD COLUMN auto_reply_status TEXT;
ALTER TABLE messages ADD COLUMN idempotency_key TEXT;
ALTER TABLE messages ADD COLUMN conversation_id TEXT;
ALTER TABLE messages ADD COLUMN source TEXT NOT NULL DEFAULT 'contact_form';
ALTER TABLE messages ADD COLUMN updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_messages_folder_created ON messages(folder, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_ref ON messages(reference_number);
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_idempotency ON messages(idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 2. Extend newsletter_subscribers for double opt-in & token-secured unsubscribe
ALTER TABLE newsletter_subscribers ADD COLUMN source TEXT NOT NULL DEFAULT 'website_form';
ALTER TABLE newsletter_subscribers ADD COLUMN confirmation_token TEXT;
ALTER TABLE newsletter_subscribers ADD COLUMN unsubscribe_token TEXT;
ALTER TABLE newsletter_subscribers ADD COLUMN confirmed_at TEXT;
ALTER TABLE newsletter_subscribers ADD COLUMN unsubscribed_at TEXT;
ALTER TABLE newsletter_subscribers ADD COLUMN consent_history_json TEXT;

CREATE INDEX IF NOT EXISTS idx_newsletter_conf_token ON newsletter_subscribers(confirmation_token) WHERE confirmation_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_newsletter_unsub_token ON newsletter_subscribers(unsubscribe_token) WHERE unsubscribe_token IS NOT NULL;

-- 3. Extend newsletter_campaigns for rich scheduling & provider tracking
ALTER TABLE newsletter_campaigns ADD COLUMN campaign_name TEXT;
ALTER TABLE newsletter_campaigns ADD COLUMN preview_text TEXT;
ALTER TABLE newsletter_campaigns ADD COLUMN header_image TEXT;
ALTER TABLE newsletter_campaigns ADD COLUMN scheduled_at TEXT;
ALTER TABLE newsletter_campaigns ADD COLUMN provider_name TEXT;
ALTER TABLE newsletter_campaigns ADD COLUMN plain_text TEXT;
ALTER TABLE newsletter_campaigns ADD COLUMN featured_content_json TEXT;

-- 4. Extend announcements for ticker, notice banners, popups & automatic content updates
ALTER TABLE announcements ADD COLUMN kind TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE announcements ADD COLUMN description TEXT;
ALTER TABLE announcements ADD COLUMN icon TEXT;
ALTER TABLE announcements ADD COLUMN text_color TEXT;
ALTER TABLE announcements ADD COLUMN bg_color TEXT;
ALTER TABLE announcements ADD COLUMN open_new_tab INTEGER NOT NULL DEFAULT 0;
ALTER TABLE announcements ADD COLUMN placement TEXT NOT NULL DEFAULT 'ticker';
ALTER TABLE announcements ADD COLUMN device_targets_json TEXT;
ALTER TABLE announcements ADD COLUMN page_targets_json TEXT;
ALTER TABLE announcements ADD COLUMN source_entity_type TEXT;
ALTER TABLE announcements ADD COLUMN source_entity_id TEXT;
ALTER TABLE announcements ADD COLUMN auto_generated INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_announcements_placement ON announcements(placement, active, priority DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_source ON announcements(source_entity_type, source_entity_id) WHERE source_entity_id IS NOT NULL;

-- 5. Email Outbox Queue (reliable delivery queue & logs)
CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE,
  message_id TEXT,
  conversation_id TEXT,
  related_entity_type TEXT,
  related_entity_id TEXT,
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  folder TEXT NOT NULL DEFAULT 'sent',
  sender_email TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  to_email TEXT NOT NULL,
  cc_emails TEXT,
  bcc_emails TEXT,
  reply_to TEXT,
  subject TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  template_key TEXT,
  trigger_event TEXT,
  provider_name TEXT NOT NULL DEFAULT 'disabled',
  provider_message_id TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'queued', 'processing', 'accepted', 'delivered',
    'failed', 'retry_scheduled', 'bounced', 'suppressed',
    'cancelled', 'blocked_by_config'
  )),
  failure_code TEXT,
  error_message TEXT,
  retry_eligible INTEGER NOT NULL DEFAULT 0,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_attempt_at TEXT,
  scheduled_at TEXT,
  queued_at TEXT,
  accepted_at TEXT,
  delivered_at TEXT,
  sent_by TEXT,
  is_preview INTEGER NOT NULL DEFAULT 0,
  headers_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_status_next ON email_outbox(status, next_attempt_at, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_email_outbox_conv ON email_outbox(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_outbox_folder ON email_outbox(folder, created_at DESC);

-- 6. Email Delivery Attempts (audit trail per attempt)
CREATE TABLE IF NOT EXISTS email_delivery_attempts (
  id TEXT PRIMARY KEY,
  outbox_id TEXT NOT NULL,
  attempt_number INTEGER NOT NULL,
  provider_name TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_message_id TEXT,
  failure_code TEXT,
  error_message TEXT,
  attempted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_attempts_outbox ON email_delivery_attempts(outbox_id, attempt_number DESC);

-- 7. Editable Branded Email Templates
CREATE TABLE IF NOT EXISTS email_templates (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'transactional',
  subject TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);

-- 8. Persistent Administrator Notifications
CREATE TABLE IF NOT EXISTS admin_notifications (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'success', 'warning', 'error')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  target_module TEXT,
  target_tab TEXT,
  dedupe_key TEXT UNIQUE,
  archived INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_notif_created ON admin_notifications(archived, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_notif_category ON admin_notifications(category, created_at DESC);

-- 9. Per-Administrator Notification Read States
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  read_at TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (notification_id, user_email)
);

-- 10. Automation Rules & Execution History
CREATE TABLE IF NOT EXISTS automation_rules (
  id TEXT PRIMARY KEY,
  trigger_event TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  action_type TEXT NOT NULL,
  conditions_json TEXT NOT NULL DEFAULT '{}',
  delay_minutes INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 0,
  last_run_at TEXT,
  last_result TEXT,
  last_error TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_executions (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL,
  trigger_event TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL,
  detail TEXT,
  executed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_exec_recent ON automation_executions(executed_at DESC);

-- 11. Persistent Rate Limits (for Contact Form & Public Endpoints)
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
