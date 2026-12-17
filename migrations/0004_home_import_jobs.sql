-- Migration 0004: Persistent Home Manager import jobs, stage checkpoints, and non-destructive rollback ledger

CREATE TABLE IF NOT EXISTS home_import_jobs (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  template_name TEXT NOT NULL,
  mode TEXT NOT NULL,
  selected_keys_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'preparing',
  current_stage TEXT NOT NULL DEFAULT 'preparing',
  stages_json TEXT NOT NULL DEFAULT '[]',
  completed_stages_json TEXT NOT NULL DEFAULT '[]',
  safety_backup_id TEXT,
  draft_only INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  imported_by_email TEXT NOT NULL,
  imported_by_name TEXT NOT NULL,
  created_counts_json TEXT NOT NULL DEFAULT '{}',
  updated_counts_json TEXT NOT NULL DEFAULT '{}',
  skipped_counts_json TEXT NOT NULL DEFAULT '{}',
  created_ids_json TEXT NOT NULL DEFAULT '{}',
  warnings_json TEXT NOT NULL DEFAULT '[]',
  validation_json TEXT,
  error_message TEXT,
  published_at TEXT,
  rolled_back_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_home_import_jobs_created ON home_import_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_home_import_jobs_status ON home_import_jobs(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS home_import_items (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  intended_status TEXT,
  intended_active INTEGER,
  intended_enabled INTEGER,
  intended_scheduled_at TEXT,
  intended_published_at TEXT,
  before_json TEXT,
  after_json TEXT NOT NULL,
  before_hash TEXT,
  after_hash TEXT NOT NULL,
  rolled_back INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (job_id) REFERENCES home_import_jobs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_home_import_items_job ON home_import_items(job_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_home_import_items_entity ON home_import_items(entity_type, entity_id);
