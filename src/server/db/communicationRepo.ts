// Phase 3 Unified Communication, Outbox, Templates, Notifications, Automation & RateLimit Repository.
// Runs identically on Cloudflare D1 (production) and node:sqlite DatabaseSync (local dev & unit tests).

import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_AUTOMATION_RULES,
  DEFAULT_EMAIL_TEMPLATES,
  type AdminNotificationRecord,
  type AutomationExecutionRecord,
  type AutomationRuleRecord,
  type EmailDeliveryAttempt,
  type EmailDeliveryStatus,
  type EmailOutboxRecord,
  type EmailTemplateRecord,
  type NotificationCategory,
} from '../../shared/communication';
import type { AnnouncementRecord, MessageRecord, NewsletterCampaignRecord, SubscriberRecord } from '../../shared/types';
import type { D1DatabaseLike } from './d1Adapter';

export interface UnifiedSqlDb {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  first<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<{ changes?: number }>;
  exec?(sql: string): Promise<void>;
}

export function createD1SqlDb(d1: D1DatabaseLike): UnifiedSqlDb {
  return {
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = d1.prepare(sql);
      const res = await (params.length ? stmt.bind(...params) : stmt).all<T>();
      return (res.results || []) as T[];
    },
    async first<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const stmt = d1.prepare(sql);
      const res = await (params.length ? stmt.bind(...params) : stmt).first<T>();
      return (res as T) ?? null;
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes?: number }> {
      const stmt = d1.prepare(sql);
      const res = await (params.length ? stmt.bind(...params) : stmt).run();
      return { changes: (res as { meta?: { changes?: number } }).meta?.changes };
    },
  };
}

export function createSqliteSqlDb(sqlite: DatabaseSync): UnifiedSqlDb {
  return {
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return sqlite.prepare(sql).all(...(params as never[])) as T[];
    },
    async first<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const row = sqlite.prepare(sql).get(...(params as never[])) as T | undefined;
      return row ?? null;
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes?: number }> {
      const res = sqlite.prepare(sql).run(...(params as never[]));
      return { changes: Number(res.changes || 0) };
    },
    async exec(sql: string): Promise<void> {
      sqlite.exec(sql);
    },
  };
}

export function ensurePhase3SqliteSchema(sqlite: DatabaseSync): void {
  const hasCol = (table: string, col: string): boolean => {
    const rows = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    return rows.some((r) => r.name === col);
  };
  const addCol = (table: string, col: string, ddl: string) => {
    try {
      if (!hasCol(table, col)) {
        sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
      }
    } catch {
      // ignore if table does not exist yet in partial test DB
    }
  };

  addCol('messages', 'reference_number', 'reference_number TEXT');
  addCol('messages', 'folder', "folder TEXT NOT NULL DEFAULT 'inbox'");
  addCol('messages', 'starred', 'starred INTEGER NOT NULL DEFAULT 0');
  addCol('messages', 'read_at', 'read_at TEXT');
  addCol('messages', 'replied_at', 'replied_at TEXT');
  addCol('messages', 'internal_notes', 'internal_notes TEXT');
  addCol('messages', 'admin_email_status', 'admin_email_status TEXT');
  addCol('messages', 'auto_reply_status', 'auto_reply_status TEXT');
  addCol('messages', 'idempotency_key', 'idempotency_key TEXT');
  addCol('messages', 'conversation_id', 'conversation_id TEXT');
  addCol('messages', 'source', "source TEXT NOT NULL DEFAULT 'contact_form'");
  addCol('messages', 'updated_at', 'updated_at TEXT');

  addCol('newsletter_subscribers', 'source', "source TEXT NOT NULL DEFAULT 'website_form'");
  addCol('newsletter_subscribers', 'confirmation_token', 'confirmation_token TEXT');
  addCol('newsletter_subscribers', 'unsubscribe_token', 'unsubscribe_token TEXT');
  addCol('newsletter_subscribers', 'confirmed_at', 'confirmed_at TEXT');
  addCol('newsletter_subscribers', 'unsubscribed_at', 'unsubscribed_at TEXT');
  addCol('newsletter_subscribers', 'consent_history_json', 'consent_history_json TEXT');

  addCol('newsletter_campaigns', 'campaign_name', 'campaign_name TEXT');
  addCol('newsletter_campaigns', 'preview_text', 'preview_text TEXT');
  addCol('newsletter_campaigns', 'header_image', 'header_image TEXT');
  addCol('newsletter_campaigns', 'scheduled_at', 'scheduled_at TEXT');
  addCol('newsletter_campaigns', 'provider_name', 'provider_name TEXT');
  addCol('newsletter_campaigns', 'plain_text', 'plain_text TEXT');
  addCol('newsletter_campaigns', 'featured_content_json', 'featured_content_json TEXT');

  addCol('announcements', 'kind', "kind TEXT NOT NULL DEFAULT 'manual'");
  addCol('announcements', 'description', 'description TEXT');
  addCol('announcements', 'icon', 'icon TEXT');
  addCol('announcements', 'text_color', 'text_color TEXT');
  addCol('announcements', 'bg_color', 'bg_color TEXT');
  addCol('announcements', 'open_new_tab', 'open_new_tab INTEGER NOT NULL DEFAULT 0');
  addCol('announcements', 'placement', "placement TEXT NOT NULL DEFAULT 'ticker'");
  addCol('announcements', 'device_targets_json', 'device_targets_json TEXT');
  addCol('announcements', 'page_targets_json', 'page_targets_json TEXT');
  addCol('announcements', 'source_entity_type', 'source_entity_type TEXT');
  addCol('announcements', 'source_entity_id', 'source_entity_id TEXT');
  addCol('announcements', 'auto_generated', 'auto_generated INTEGER NOT NULL DEFAULT 0');

  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_messages_folder_created ON messages(folder, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_messages_ref ON messages(reference_number);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_idempotency ON messages(idempotency_key) WHERE idempotency_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_newsletter_conf_token ON newsletter_subscribers(confirmation_token) WHERE confirmation_token IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_newsletter_unsub_token ON newsletter_subscribers(unsubscribe_token) WHERE unsubscribe_token IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_announcements_placement ON announcements(placement, active, priority DESC);
    CREATE INDEX IF NOT EXISTS idx_announcements_source ON announcements(source_entity_type, source_entity_id) WHERE source_entity_id IS NOT NULL;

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

    CREATE TABLE IF NOT EXISTS notification_reads (
      notification_id TEXT NOT NULL,
      user_email TEXT NOT NULL,
      read_at TEXT,
      archived INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (notification_id, user_email)
    );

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

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_start TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapMessageRow(r: Record<string, unknown>): MessageRecord {
  const status = String(r.status || 'unread') as MessageRecord['status'];
  const rawFolder = r.folder ? String(r.folder) : '';
  const folder = (rawFolder || (status === 'archived' ? 'archived' : status === 'spam' ? 'spam' : 'inbox')) as MessageRecord['folder'];
  return {
    id: String(r.id),
    senderName: String(r.sender_name || ''),
    senderEmail: String(r.sender_email || ''),
    subject: String(r.subject || ''),
    category: String(r.category || 'General Inquiry'),
    body: String(r.body || ''),
    status,
    deliveryStatus: String(r.delivery_status || 'stored_pending_email_routing'),
    replyBody: r.reply_body ? String(r.reply_body) : undefined,
    referenceNumber: r.reference_number ? String(r.reference_number) : null,
    folder,
    starred: Boolean(Number(r.starred || 0)),
    readAt: r.read_at ? String(r.read_at) : null,
    repliedAt: r.replied_at ? String(r.replied_at) : null,
    internalNotes: r.internal_notes ? String(r.internal_notes) : null,
    adminEmailStatus: r.admin_email_status ? String(r.admin_email_status) : null,
    autoReplyStatus: r.auto_reply_status ? String(r.auto_reply_status) : null,
    idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
    conversationId: r.conversation_id ? String(r.conversation_id) : String(r.id),
    source: (r.source ? String(r.source) : 'contact_form') as MessageRecord['source'],
    updatedAt: r.updated_at ? String(r.updated_at) : null,
    createdAt: String(r.created_at || ''),
  };
}

function mapOutboxRow(r: Record<string, unknown>): EmailOutboxRecord {
  return {
    id: String(r.id),
    idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
    messageId: r.message_id ? String(r.message_id) : null,
    conversationId: r.conversation_id ? String(r.conversation_id) : null,
    relatedEntityType: r.related_entity_type ? String(r.related_entity_type) : null,
    relatedEntityId: r.related_entity_id ? String(r.related_entity_id) : null,
    direction: (String(r.direction || 'outbound') === 'inbound' ? 'inbound' : 'outbound'),
    folder: String(r.folder || 'sent'),
    senderEmail: String(r.sender_email || ''),
    senderName: String(r.sender_name || ''),
    toEmail: String(r.to_email || ''),
    ccEmails: r.cc_emails ? String(r.cc_emails) : null,
    bccEmails: r.bcc_emails ? String(r.bcc_emails) : null,
    replyTo: r.reply_to ? String(r.reply_to) : null,
    subject: String(r.subject || ''),
    htmlBody: String(r.html_body || ''),
    textBody: String(r.text_body || ''),
    templateKey: r.template_key ? String(r.template_key) : null,
    triggerEvent: r.trigger_event ? String(r.trigger_event) : null,
    providerName: String(r.provider_name || 'disabled'),
    providerMessageId: r.provider_message_id ? String(r.provider_message_id) : null,
    status: String(r.status || 'draft') as EmailDeliveryStatus,
    failureCode: r.failure_code ? String(r.failure_code) : null,
    errorMessage: r.error_message ? String(r.error_message) : null,
    retryEligible: Boolean(Number(r.retry_eligible || 0)),
    attemptCount: Number(r.attempt_count || 0),
    maxAttempts: Number(r.max_attempts || 3),
    nextAttemptAt: r.next_attempt_at ? String(r.next_attempt_at) : null,
    scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
    queuedAt: r.queued_at ? String(r.queued_at) : null,
    acceptedAt: r.accepted_at ? String(r.accepted_at) : null,
    deliveredAt: r.delivered_at ? String(r.delivered_at) : null,
    sentBy: r.sent_by ? String(r.sent_by) : null,
    isPreview: Boolean(Number(r.is_preview || 0)),
    headers: parseJsonSafe<Record<string, string>>(r.headers_json, {}),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

function mapSubscriberRow(r: Record<string, unknown>): SubscriberRecord {
  return {
    id: String(r.id),
    email: String(r.email),
    name: r.name ? String(r.name) : undefined,
    groupName: String(r.group_name || 'General'),
    status: String(r.status || 'pending') as SubscriberRecord['status'],
    consentAt: String(r.consent_at || ''),
    source: r.source ? String(r.source) : 'website_form',
    confirmationToken: r.confirmation_token ? String(r.confirmation_token) : null,
    unsubscribeToken: r.unsubscribe_token ? String(r.unsubscribe_token) : null,
    confirmedAt: r.confirmed_at ? String(r.confirmed_at) : null,
    unsubscribedAt: r.unsubscribed_at ? String(r.unsubscribed_at) : null,
    consentHistory: parseJsonSafe<Array<{ event: string; at: string; source?: string; expiresAt?: string }>>(r.consent_history_json, []),
    createdAt: String(r.created_at || ''),
  };
}

export class CommunicationRepository {
  constructor(private db: UnifiedSqlDb) {}

  // --- Rate Limits (persistent across Worker isolates) ---
  async checkAndIncrementRateLimit(key: string, maxRequests: number, windowMinutes: number): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
    const now = Date.now();
    const windowMs = Math.max(1, windowMinutes) * 60_000;
    const nowIso = new Date(now).toISOString();
    try {
      const existing = await this.db.first<{ count: number; window_start: string }>(
        'SELECT count, window_start FROM rate_limits WHERE key = ?',
        [key]
      );
      if (!existing || !Number.isFinite(Date.parse(existing.window_start)) || now - Date.parse(existing.window_start) >= windowMs) {
        await this.db.run(
          `INSERT INTO rate_limits (key, count, window_start, updated_at) VALUES (?, 1, ?, ?)
           ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start, updated_at = excluded.updated_at`,
          [key, nowIso, nowIso]
        );
        return { allowed: true, remaining: Math.max(0, maxRequests - 1), resetAt: new Date(now + windowMs).toISOString() };
      }
      const nextCount = Number(existing.count || 0) + 1;
      await this.db.run(
        'UPDATE rate_limits SET count = ?, updated_at = ? WHERE key = ?',
        [nextCount, nowIso, key]
      );
      const resetAt = new Date(Date.parse(existing.window_start) + windowMs).toISOString();
      return {
        allowed: nextCount <= maxRequests,
        remaining: Math.max(0, maxRequests - nextCount),
        resetAt,
      };
    } catch {
      // Never lock out visitors if optional rate_limits migration hasn't applied yet
      return { allowed: true, remaining: maxRequests, resetAt: new Date(now + windowMs).toISOString() };
    }
  }

  // --- Extended Messages ---
  async listMessagesExtended(opts?: { folder?: string; search?: string; limit?: number }): Promise<MessageRecord[]> {
    const limit = Math.min(200, Math.max(1, opts?.limit || 150));
    const rows = await this.db.all<Record<string, unknown>>(
      'SELECT * FROM messages ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
    let items = rows.map(mapMessageRow);
    if (opts?.folder && opts.folder !== 'all') {
      const f = opts.folder;
      items = items.filter((m) => {
        if (f === 'unread') return m.status === 'unread' && m.folder !== 'trash' && m.folder !== 'spam';
        if (f === 'starred') return Boolean(m.starred) && m.folder !== 'trash';
        if (f === 'replied') return m.status === 'replied' && m.folder !== 'trash';
        if (f === 'inbox') return (m.folder === 'inbox' || !m.folder) && m.status !== 'archived' && m.status !== 'spam';
        return m.folder === f || m.status === f;
      });
    }
    if (opts?.search?.trim()) {
      const q = opts.search.trim().toLowerCase();
      items = items.filter((m) =>
        `${m.senderName} ${m.senderEmail} ${m.subject} ${m.body} ${m.referenceNumber || ''} ${m.category}`
          .toLowerCase()
          .includes(q)
      );
    }
    return items;
  }

  async getMessageById(id: string): Promise<MessageRecord | null> {
    const row = await this.db.first<Record<string, unknown>>('SELECT * FROM messages WHERE id = ?', [id]);
    return row ? mapMessageRow(row) : null;
  }

  async getMessageByIdempotencyKey(key: string): Promise<MessageRecord | null> {
    try {
      const row = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM messages WHERE idempotency_key = ?',
        [key]
      );
      return row ? mapMessageRow(row) : null;
    } catch {
      return null;
    }
  }

  async createMessageExtended(msg: MessageRecord): Promise<MessageRecord> {
    const now = new Date().toISOString();
    const createdAt = msg.createdAt && msg.createdAt !== 'Just now' ? msg.createdAt : now;
    try {
      await this.db.run(
        `INSERT INTO messages (
          id, sender_name, sender_email, subject, category, body, status, delivery_status, reply_body,
          reference_number, folder, starred, read_at, replied_at, internal_notes,
          admin_email_status, auto_reply_status, idempotency_key, conversation_id, source, updated_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          msg.id,
          msg.senderName,
          msg.senderEmail,
          msg.subject,
          msg.category,
          msg.body,
          msg.status || 'unread',
          msg.deliveryStatus || 'stored',
          msg.replyBody || null,
          msg.referenceNumber || null,
          msg.folder || 'inbox',
          msg.starred ? 1 : 0,
          msg.readAt || null,
          msg.repliedAt || null,
          msg.internalNotes || null,
          msg.adminEmailStatus || null,
          msg.autoReplyStatus || null,
          msg.idempotencyKey || null,
          msg.conversationId || msg.id,
          msg.source || 'contact_form',
          now,
          createdAt,
        ]
      );
    } catch {
      // Fallback if migration 0006 columns are not yet applied in an un-migrated environment
      await this.db.run(
        `INSERT INTO messages (id, sender_name, sender_email, subject, category, body, status, delivery_status, reply_body, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          msg.id,
          msg.senderName,
          msg.senderEmail,
          msg.subject,
          msg.category,
          msg.body,
          msg.status || 'unread',
          msg.deliveryStatus || 'stored',
          msg.replyBody || null,
          createdAt,
        ]
      );
    }
    return { ...msg, createdAt, updatedAt: now };
  }

  async updateMessageExtended(id: string, patch: Partial<MessageRecord>): Promise<MessageRecord | null> {
    const existing = await this.getMessageById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const next: MessageRecord = { ...existing, ...patch, updatedAt: now };
    if (patch.status === 'read' && !existing.readAt) next.readAt = now;
    if (patch.status === 'unread') next.readAt = null;
    if (patch.status === 'archived') next.folder = 'archived';
    if (patch.status === 'spam') next.folder = 'spam';
    if (patch.folder === 'inbox' && (existing.status === 'archived' || existing.status === 'spam')) {
      next.status = patch.status || 'read';
    }
    try {
      await this.db.run(
        `UPDATE messages SET
          status = ?, delivery_status = ?, reply_body = ?, folder = ?, starred = ?,
          read_at = ?, replied_at = ?, internal_notes = ?, admin_email_status = ?, auto_reply_status = ?, updated_at = ?
         WHERE id = ?`,
        [
          next.status,
          next.deliveryStatus,
          next.replyBody || null,
          next.folder || 'inbox',
          next.starred ? 1 : 0,
          next.readAt || null,
          next.repliedAt || null,
          next.internalNotes || null,
          next.adminEmailStatus || null,
          next.autoReplyStatus || null,
          now,
          id,
        ]
      );
    } catch {
      await this.db.run(
        'UPDATE messages SET status = ?, delivery_status = ?, reply_body = ? WHERE id = ?',
        [next.status, next.deliveryStatus, next.replyBody || null, id]
      );
    }
    return next;
  }

  async deleteMessage(id: string): Promise<void> {
    await this.db.run('DELETE FROM messages WHERE id = ?', [id]);
  }

  async countMessagesToday(): Promise<number> {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const row = await this.db.first<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM messages WHERE created_at LIKE ?',
      [`${todayPrefix}%`]
    );
    return Number(row?.cnt || 0);
  }

  // --- Email Outbox & Delivery Attempts ---
  async enqueueEmailOutbox(entry: EmailOutboxRecord): Promise<{ created: boolean; record: EmailOutboxRecord }> {
    if (entry.idempotencyKey) {
      const existing = await this.getEmailOutboxByIdempotencyKey(entry.idempotencyKey);
      if (existing) return { created: false, record: existing };
    }
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO email_outbox (
        id, idempotency_key, message_id, conversation_id, related_entity_type, related_entity_id,
        direction, folder, sender_email, sender_name, to_email, cc_emails, bcc_emails, reply_to,
        subject, html_body, text_body, template_key, trigger_event,
        provider_name, provider_message_id, status, failure_code, error_message,
        retry_eligible, attempt_count, max_attempts, next_attempt_at, scheduled_at,
        queued_at, accepted_at, delivered_at, sent_by, is_preview, headers_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.idempotencyKey || null,
        entry.messageId || null,
        entry.conversationId || null,
        entry.relatedEntityType || null,
        entry.relatedEntityId || null,
        entry.direction || 'outbound',
        entry.folder || 'sent',
        entry.senderEmail,
        entry.senderName,
        entry.toEmail,
        entry.ccEmails || null,
        entry.bccEmails || null,
        entry.replyTo || null,
        entry.subject,
        entry.htmlBody,
        entry.textBody,
        entry.templateKey || null,
        entry.triggerEvent || null,
        entry.providerName || 'disabled',
        entry.providerMessageId || null,
        entry.status,
        entry.failureCode || null,
        entry.errorMessage || null,
        entry.retryEligible ? 1 : 0,
        entry.attemptCount || 0,
        entry.maxAttempts || 3,
        entry.nextAttemptAt || null,
        entry.scheduledAt || null,
        entry.queuedAt || null,
        entry.acceptedAt || null,
        entry.deliveredAt || null,
        entry.sentBy || null,
        entry.isPreview ? 1 : 0,
        JSON.stringify(entry.headers || {}),
        entry.createdAt || now,
        now,
      ]
    );
    return { created: true, record: { ...entry, createdAt: entry.createdAt || now, updatedAt: now } };
  }

  async getEmailOutboxById(id: string): Promise<EmailOutboxRecord | null> {
    try {
      const row = await this.db.first<Record<string, unknown>>('SELECT * FROM email_outbox WHERE id = ?', [id]);
      return row ? mapOutboxRow(row) : null;
    } catch {
      return null;
    }
  }

  async getEmailOutboxByIdempotencyKey(key: string): Promise<EmailOutboxRecord | null> {
    try {
      const row = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM email_outbox WHERE idempotency_key = ?',
        [key]
      );
      return row ? mapOutboxRow(row) : null;
    } catch {
      return null;
    }
  }

  async listEmailOutbox(opts?: {
    folder?: string;
    status?: string;
    conversationId?: string;
    messageId?: string;
    limit?: number;
  }): Promise<EmailOutboxRecord[]> {
    try {
      const where: string[] = [];
      const params: unknown[] = [];
      if (opts?.folder) {
        where.push('folder = ?');
        params.push(opts.folder);
      }
      if (opts?.status) {
        where.push('status = ?');
        params.push(opts.status);
      }
      if (opts?.conversationId) {
        where.push('conversation_id = ?');
        params.push(opts.conversationId);
      }
      if (opts?.messageId) {
        where.push('message_id = ?');
        params.push(opts.messageId);
      }
      const limit = Math.min(200, Math.max(1, opts?.limit || 100));
      params.push(limit);
      const sql = `SELECT * FROM email_outbox ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT ?`;
      const rows = await this.db.all<Record<string, unknown>>(sql, params);
      return rows.map(mapOutboxRow);
    } catch {
      return [];
    }
  }

  async updateEmailOutbox(id: string, patch: Partial<EmailOutboxRecord>): Promise<EmailOutboxRecord | null> {
    const existing = await this.getEmailOutboxById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const next = { ...existing, ...patch, updatedAt: now };
    await this.db.run(
      `UPDATE email_outbox SET
        folder = ?, subject = ?, html_body = ?, text_body = ?, to_email = ?,
        provider_name = ?, provider_message_id = ?, status = ?, failure_code = ?, error_message = ?,
        retry_eligible = ?, attempt_count = ?, next_attempt_at = ?, scheduled_at = ?,
        queued_at = ?, accepted_at = ?, delivered_at = ?, is_preview = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.folder,
        next.subject,
        next.htmlBody,
        next.textBody,
        next.toEmail,
        next.providerName,
        next.providerMessageId || null,
        next.status,
        next.failureCode || null,
        next.errorMessage || null,
        next.retryEligible ? 1 : 0,
        next.attemptCount,
        next.nextAttemptAt || null,
        next.scheduledAt || null,
        next.queuedAt || null,
        next.acceptedAt || null,
        next.deliveredAt || null,
        next.isPreview ? 1 : 0,
        now,
        id,
      ]
    );
    return next;
  }

  async claimDueOutboxItems(nowIso: string, limit = 5): Promise<EmailOutboxRecord[]> {
    try {
      const rows = await this.db.all<Record<string, unknown>>(
        `SELECT * FROM email_outbox
         WHERE (
           (status = 'queued' AND (scheduled_at IS NULL OR scheduled_at <= ?))
           OR (status = 'retry_scheduled' AND (next_attempt_at IS NULL OR next_attempt_at <= ?))
         )
         ORDER BY created_at ASC LIMIT ?`,
        [nowIso, nowIso, Math.min(10, Math.max(1, limit))]
      );
      const claimed: EmailOutboxRecord[] = [];
      for (const r of rows) {
        const id = String(r.id);
        const upd = await this.db.run(
          `UPDATE email_outbox SET status = 'processing', updated_at = ?
           WHERE id = ? AND status IN ('queued', 'retry_scheduled')`,
          [nowIso, id]
        );
        if ((upd.changes ?? 1) > 0) {
          claimed.push({ ...mapOutboxRow(r), status: 'processing' });
        }
      }
      return claimed;
    } catch {
      return [];
    }
  }

  async appendEmailDeliveryAttempt(attempt: EmailDeliveryAttempt): Promise<void> {
    try {
      await this.db.run(
        `INSERT INTO email_delivery_attempts (id, outbox_id, attempt_number, provider_name, status, provider_message_id, failure_code, error_message, attempted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          attempt.id,
          attempt.outboxId,
          attempt.attemptNumber,
          attempt.providerName,
          attempt.status,
          attempt.providerMessageId || null,
          attempt.failureCode || null,
          attempt.errorMessage || null,
          attempt.attemptedAt,
        ]
      );
    } catch {
      // safe no-op if table not migrated yet
    }
  }

  async listEmailDeliveryAttempts(outboxId: string): Promise<EmailDeliveryAttempt[]> {
    try {
      const rows = await this.db.all<Record<string, unknown>>(
        'SELECT * FROM email_delivery_attempts WHERE outbox_id = ? ORDER BY attempt_number DESC',
        [outboxId]
      );
      return rows.map((r) => ({
        id: String(r.id),
        outboxId: String(r.outbox_id),
        attemptNumber: Number(r.attempt_number || 1),
        providerName: String(r.provider_name || ''),
        status: String(r.status || ''),
        providerMessageId: r.provider_message_id ? String(r.provider_message_id) : null,
        failureCode: r.failure_code ? String(r.failure_code) : null,
        errorMessage: r.error_message ? String(r.error_message) : null,
        attemptedAt: String(r.attempted_at || ''),
      }));
    } catch {
      return [];
    }
  }

  // --- Email Templates ---
  async listEmailTemplates(): Promise<EmailTemplateRecord[]> {
    const byKey = new Map<string, EmailTemplateRecord>();
    for (const def of DEFAULT_EMAIL_TEMPLATES) {
      byKey.set(def.key, { ...def });
    }
    try {
      const rows = await this.db.all<Record<string, unknown>>('SELECT * FROM email_templates');
      for (const r of rows) {
        const key = String(r.key);
        byKey.set(key, {
          key,
          name: String(r.name || key),
          category: String(r.category || 'transactional') as EmailTemplateRecord['category'],
          subject: String(r.subject || ''),
          htmlBody: String(r.html_body || ''),
          textBody: String(r.text_body || ''),
          enabled: Boolean(Number(r.enabled ?? 1)),
          updatedBy: r.updated_by ? String(r.updated_by) : null,
          updatedAt: String(r.updated_at || ''),
        });
      }
    } catch {
      // return defaults if table not migrated yet
    }
    return Array.from(byKey.values());
  }

  async getEmailTemplate(key: string): Promise<EmailTemplateRecord | null> {
    const list = await this.listEmailTemplates();
    return list.find((t) => t.key === key) || null;
  }

  async upsertEmailTemplate(tpl: EmailTemplateRecord): Promise<EmailTemplateRecord> {
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO email_templates (key, name, category, subject, html_body, text_body, enabled, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         name=excluded.name, category=excluded.category, subject=excluded.subject,
         html_body=excluded.html_body, text_body=excluded.text_body, enabled=excluded.enabled,
         updated_by=excluded.updated_by, updated_at=excluded.updated_at`,
      [tpl.key, tpl.name, tpl.category, tpl.subject, tpl.htmlBody, tpl.textBody, tpl.enabled ? 1 : 0, tpl.updatedBy || null, now]
    );
    return { ...tpl, updatedAt: now };
  }

  async resetEmailTemplate(key: string): Promise<EmailTemplateRecord | null> {
    const def = DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === key);
    if (!def) return null;
    try {
      await this.db.run('DELETE FROM email_templates WHERE key = ?', [key]);
    } catch {
      // ignore
    }
    return { ...def };
  }

  // --- Persistent Administrator Notifications ---
  async createAdminNotification(input: {
    id?: string;
    category: NotificationCategory;
    severity?: 'info' | 'success' | 'warning' | 'error';
    title: string;
    message: string;
    entityType?: string | null;
    entityId?: string | null;
    targetModule?: string | null;
    targetTab?: string | null;
    dedupeKey?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<AdminNotificationRecord | null> {
    const now = new Date().toISOString();
    const id = input.id || `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      const res = await this.db.run(
        `INSERT OR IGNORE INTO admin_notifications (
          id, category, severity, title, message, entity_type, entity_id,
          target_module, target_tab, dedupe_key, archived, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          input.category,
          input.severity || 'info',
          input.title.slice(0, 180),
          input.message.slice(0, 600),
          input.entityType || null,
          input.entityId || null,
          input.targetModule || null,
          input.targetTab || null,
          input.dedupeKey || null,
          JSON.stringify(input.metadata || {}),
          now,
        ]
      );
      if (input.dedupeKey && res.changes === 0) {
        const existing = await this.db.first<Record<string, unknown>>(
          `SELECT * FROM admin_notifications WHERE dedupe_key = ? LIMIT 1`,
          [input.dedupeKey]
        );
        if (existing) {
          let metadata: Record<string, unknown> = {};
          try {
            metadata = JSON.parse(String(existing.metadata_json || '{}')) as Record<string, unknown>;
          } catch {
            metadata = {};
          }
          return {
            id: String(existing.id),
            category: String(existing.category) as NotificationCategory,
            severity: (String(existing.severity || 'info') as 'info' | 'success' | 'warning' | 'error'),
            title: String(existing.title || ''),
            message: String(existing.message || ''),
            entityType: (existing.entity_type as string | null) || null,
            entityId: (existing.entity_id as string | null) || null,
            targetModule: (existing.target_module as string | null) || null,
            targetTab: (existing.target_tab as string | null) || null,
            dedupeKey: (existing.dedupe_key as string | null) || null,
            archived: Boolean(existing.archived),
            readAt: null,
            metadata,
            createdAt: String(existing.created_at || now),
          };
        }
      }
      return {
        id,
        category: input.category,
        severity: input.severity || 'info',
        title: input.title,
        message: input.message,
        entityType: input.entityType || null,
        entityId: input.entityId || null,
        targetModule: input.targetModule || null,
        targetTab: input.targetTab || null,
        dedupeKey: input.dedupeKey || null,
        archived: false,
        readAt: null,
        metadata: input.metadata || {},
        createdAt: now,
      };
    } catch {
      return null;
    }
  }

  async listAdminNotifications(opts: {
    userEmail: string;
    category?: string;
    onlyUnread?: boolean;
    includeArchived?: boolean;
    search?: string;
    limit?: number;
  }): Promise<{ items: AdminNotificationRecord[]; unreadCount: number }> {
    const limit = Math.min(200, Math.max(1, opts.limit || 80));
    try {
      const rows = await this.db.all<Record<string, unknown>>(
        `SELECT n.*, r.read_at AS user_read_at, r.archived AS user_archived
         FROM admin_notifications n
         LEFT JOIN notification_reads r
           ON r.notification_id = n.id AND LOWER(r.user_email) = LOWER(?)
         ORDER BY n.created_at DESC LIMIT ?`,
        [opts.userEmail, limit]
      );
      const mapped: AdminNotificationRecord[] = rows.map((r) => ({
        id: String(r.id),
        category: String(r.category) as NotificationCategory,
        severity: String(r.severity || 'info') as AdminNotificationRecord['severity'],
        title: String(r.title || ''),
        message: String(r.message || ''),
        entityType: r.entity_type ? String(r.entity_type) : null,
        entityId: r.entity_id ? String(r.entity_id) : null,
        targetModule: r.target_module ? String(r.target_module) : null,
        targetTab: r.target_tab ? String(r.target_tab) : null,
        dedupeKey: r.dedupe_key ? String(r.dedupe_key) : null,
        archived: Boolean(Number(r.archived || 0)) || Boolean(Number(r.user_archived || 0)),
        readAt: r.user_read_at ? String(r.user_read_at) : null,
        metadata: parseJsonSafe<Record<string, unknown>>(r.metadata_json, {}),
        createdAt: String(r.created_at || ''),
      }));

      const unreadCount = mapped.filter((n) => !n.archived && !n.readAt).length;
      let items = mapped.filter((n) => (opts.includeArchived ? true : !n.archived));
      if (opts.category === 'archived') {
        items = mapped.filter((n) => n.archived);
      } else if (opts.category && opts.category !== 'all' && opts.category !== 'unread') {
        items = items.filter((n) => {
          if (opts.category === 'content') return ['article_review', 'article_published', 'article_publish_failed'].includes(n.category);
          if (opts.category === 'messages') return ['contact_message', 'email_delivery_failed'].includes(n.category);
          if (opts.category === 'comments') return ['comment', 'comment_moderation'].includes(n.category);
          if (opts.category === 'newsletter') return n.category === 'newsletter_subscriber';
          if (opts.category === 'ads') return ['ad_campaign_started', 'ad_campaign_expired'].includes(n.category);
          if (opts.category === 'maintenance') return ['maintenance_scheduled', 'maintenance_started', 'maintenance_completed'].includes(n.category);
          if (opts.category === 'system') return ['admin_activity', 'backup_completed', 'backup_failed', 'integration_error', 'storage_warning', 'email_delivery_failed'].includes(n.category);
          return n.category === opts.category;
        });
      }
      if (opts.onlyUnread || opts.category === 'unread') {
        items = items.filter((n) => !n.readAt && !n.archived);
      }
      if (opts.search?.trim()) {
        const q = opts.search.trim().toLowerCase();
        items = items.filter((n) => `${n.title} ${n.message} ${n.category}`.toLowerCase().includes(q));
      }
      return { items, unreadCount };
    } catch {
      return { items: [], unreadCount: 0 };
    }
  }

  async markNotificationRead(notificationId: string, userEmail: string, read = true): Promise<void> {
    const readAt = read ? new Date().toISOString() : null;
    await this.db.run(
      `INSERT INTO notification_reads (notification_id, user_email, read_at, archived)
       VALUES (?, ?, ?, 0)
       ON CONFLICT(notification_id, user_email) DO UPDATE SET read_at = excluded.read_at`,
      [notificationId, userEmail.toLowerCase(), readAt]
    );
  }

  async markAllNotificationsRead(userEmail: string): Promise<number> {
    const now = new Date().toISOString();
    const { items } = await this.listAdminNotifications({ userEmail, onlyUnread: true, limit: 200 });
    for (const n of items) {
      await this.db.run(
        `INSERT INTO notification_reads (notification_id, user_email, read_at, archived)
         VALUES (?, ?, ?, 0)
         ON CONFLICT(notification_id, user_email) DO UPDATE SET read_at = excluded.read_at`,
        [n.id, userEmail.toLowerCase(), now]
      );
    }
    return items.length;
  }

  async archiveNotificationForUser(notificationId: string, userEmail: string, archived = true): Promise<void> {
    await this.db.run(
      `INSERT INTO notification_reads (notification_id, user_email, read_at, archived)
       VALUES (?, ?, NULL, ?)
       ON CONFLICT(notification_id, user_email) DO UPDATE SET archived = excluded.archived`,
      [notificationId, userEmail.toLowerCase(), archived ? 1 : 0]
    );
  }

  async deleteAdminNotification(notificationId: string): Promise<void> {
    await this.db.run('DELETE FROM notification_reads WHERE notification_id = ?', [notificationId]);
    await this.db.run('DELETE FROM admin_notifications WHERE id = ?', [notificationId]);
  }

  // --- Automation Rules & Execution History ---
  async listAutomationRules(): Promise<AutomationRuleRecord[]> {
    const byId = new Map<string, AutomationRuleRecord>();
    for (const def of DEFAULT_AUTOMATION_RULES) {
      byId.set(def.id, { ...def });
    }
    try {
      const rows = await this.db.all<Record<string, unknown>>('SELECT * FROM automation_rules');
      for (const r of rows) {
        const id = String(r.id);
        byId.set(id, {
          id,
          triggerEvent: String(r.trigger_event || ''),
          name: String(r.name || ''),
          description: String(r.description || ''),
          actionType: String(r.action_type || ''),
          conditions: parseJsonSafe<Record<string, unknown>>(r.conditions_json, {}),
          delayMinutes: Number(r.delay_minutes || 0),
          enabled: Boolean(Number(r.enabled || 0)),
          lastRunAt: r.last_run_at ? String(r.last_run_at) : null,
          lastResult: r.last_result ? String(r.last_result) : null,
          lastError: r.last_error ? String(r.last_error) : null,
          updatedAt: String(r.updated_at || ''),
        });
      }
    } catch {
      // return defaults if table not migrated yet
    }
    return Array.from(byId.values());
  }

  async upsertAutomationRule(rule: AutomationRuleRecord): Promise<AutomationRuleRecord> {
    const now = new Date().toISOString();
    await this.db.run(
      `INSERT INTO automation_rules (id, trigger_event, name, description, action_type, conditions_json, delay_minutes, enabled, last_run_at, last_result, last_error, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         enabled=excluded.enabled, conditions_json=excluded.conditions_json, delay_minutes=excluded.delay_minutes,
         last_run_at=excluded.last_run_at, last_result=excluded.last_result, last_error=excluded.last_error, updated_at=excluded.updated_at`,
      [
        rule.id,
        rule.triggerEvent,
        rule.name,
        rule.description,
        rule.actionType,
        JSON.stringify(rule.conditions || {}),
        rule.delayMinutes || 0,
        rule.enabled ? 1 : 0,
        rule.lastRunAt || null,
        rule.lastResult || null,
        rule.lastError || null,
        now,
      ]
    );
    return { ...rule, updatedAt: now };
  }

  async recordAutomationExecution(exec: AutomationExecutionRecord): Promise<boolean> {
    try {
      const res = await this.db.run(
        `INSERT OR IGNORE INTO automation_executions (id, rule_id, trigger_event, entity_key, idempotency_key, status, detail, executed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [exec.id, exec.ruleId, exec.triggerEvent, exec.entityKey, exec.idempotencyKey || null, exec.status, exec.detail || null, exec.executedAt]
      );
      return (res.changes ?? 1) > 0;
    } catch {
      return false;
    }
  }

  async listAutomationExecutions(limit = 50): Promise<AutomationExecutionRecord[]> {
    try {
      const rows = await this.db.all<Record<string, unknown>>(
        'SELECT * FROM automation_executions ORDER BY executed_at DESC LIMIT ?',
        [Math.min(100, Math.max(1, limit))]
      );
      return rows.map((r) => ({
        id: String(r.id),
        ruleId: String(r.rule_id),
        triggerEvent: String(r.trigger_event),
        entityKey: String(r.entity_key),
        idempotencyKey: r.idempotency_key ? String(r.idempotency_key) : null,
        status: String(r.status),
        detail: r.detail ? String(r.detail) : null,
        executedAt: String(r.executed_at),
      }));
    } catch {
      return [];
    }
  }

  // --- Newsletter Double Opt-In & Secure Token Unsubscribe ---
  async subscribeDoubleOptIn(input: {
    email: string;
    name?: string;
    groupName?: string;
    source?: string;
    requireDoubleOptIn: boolean;
    confirmationToken: string;
    unsubscribeToken: string;
    confirmationExpiresAt?: string;
  }): Promise<{ status: 'created' | 'duplicate' | 'resubscribed'; subscriber: SubscriberRecord }> {
    const email = input.email.trim().toLowerCase();
    const now = new Date().toISOString();
    const tokenIssuedEvent = input.requireDoubleOptIn
      ? {
          event: 'confirmation_token_issued',
          at: now,
          source: input.source || 'website_form',
          ...(input.confirmationExpiresAt ? { expiresAt: input.confirmationExpiresAt } : {}),
        }
      : null;

    const existingRow = await this.db.first<Record<string, unknown>>(
      'SELECT * FROM newsletter_subscribers WHERE LOWER(email) = LOWER(?)',
      [email]
    );
    if (existingRow) {
      const existing = mapSubscriberRow(existingRow);
      if (existing.status === 'verified' || existing.status === 'pending') {
        return { status: 'duplicate', subscriber: existing };
      }
      // Fresh consent resubscription for unsubscribed user
      const history: Array<{ event: string; at: string; source?: string; expiresAt?: string }> = [
        ...(existing.consentHistory || []),
        { event: 'resubscribed', at: now, source: input.source || 'website_form' },
        ...(tokenIssuedEvent ? [tokenIssuedEvent] : []),
      ];
      const nextStatus = input.requireDoubleOptIn ? 'pending' : 'verified';
      const nextUnsub = existing.unsubscribeToken || input.unsubscribeToken;
      try {
        await this.db.run(
          `UPDATE newsletter_subscribers SET name = COALESCE(?, name), group_name = ?, status = ?, consent_at = ?, source = ?,
           confirmation_token = ?, unsubscribe_token = COALESCE(unsubscribe_token, ?), unsubscribed_at = NULL, consent_history_json = ?
           WHERE id = ?`,
          [input.name || null, input.groupName || existing.groupName, nextStatus, now, input.source || 'website_form', input.requireDoubleOptIn ? input.confirmationToken : null, input.unsubscribeToken, JSON.stringify(history), existing.id]
        );
      } catch {
        await this.db.run('UPDATE newsletter_subscribers SET status = ?, consent_at = ? WHERE id = ?', [nextStatus, now, existing.id]);
      }
      return {
        status: 'resubscribed',
        subscriber: {
          ...existing,
          name: input.name || existing.name,
          groupName: input.groupName || existing.groupName,
          status: nextStatus,
          consentAt: now,
          confirmationToken: input.requireDoubleOptIn ? input.confirmationToken : null,
          unsubscribeToken: nextUnsub,
          unsubscribedAt: null,
          consentHistory: history,
        },
      };
    }

    const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const status = input.requireDoubleOptIn ? 'pending' : 'verified';
    const history: Array<{ event: string; at: string; source?: string; expiresAt?: string }> = [
      { event: input.requireDoubleOptIn ? 'requested_opt_in' : 'subscribed', at: now, source: input.source || 'website_form' },
      ...(tokenIssuedEvent ? [tokenIssuedEvent] : []),
    ];
    try {
      await this.db.run(
        `INSERT INTO newsletter_subscribers (id, email, name, group_name, status, consent_at, source, confirmation_token, unsubscribe_token, confirmed_at, consent_history_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, email, input.name || null, input.groupName || 'General', status, now, input.source || 'website_form', input.requireDoubleOptIn ? input.confirmationToken : null, input.unsubscribeToken, input.requireDoubleOptIn ? null : now, JSON.stringify(history), now]
      );
    } catch {
      await this.db.run(
        'INSERT INTO newsletter_subscribers (id, email, name, group_name, status, consent_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, email, input.name || null, input.groupName || 'General', status, now, now]
      );
    }
    return {
      status: 'created',
      subscriber: {
        id,
        email,
        name: input.name,
        groupName: input.groupName || 'General',
        status,
        consentAt: now,
        source: input.source || 'website_form',
        confirmationToken: input.requireDoubleOptIn ? input.confirmationToken : null,
        unsubscribeToken: input.unsubscribeToken,
        confirmedAt: input.requireDoubleOptIn ? null : now,
        consentHistory: history,
        createdAt: now,
      },
    };
  }

  async getSubscriberById(id: string): Promise<SubscriberRecord | null> {
    try {
      const row = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM newsletter_subscribers WHERE id = ?',
        [id]
      );
      return row ? mapSubscriberRow(row) : null;
    } catch {
      return null;
    }
  }

  async issueNewConfirmationToken(
    id: string,
    confirmationToken: string,
    expiresAtIso: string,
    unsubscribeTokenFallback?: string,
    source = 'resend_request'
  ): Promise<SubscriberRecord | null> {
    try {
      const row = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM newsletter_subscribers WHERE id = ?',
        [id]
      );
      if (!row) return null;
      const sub = mapSubscriberRow(row);
      const now = new Date().toISOString();
      const nextUnsub = sub.unsubscribeToken || unsubscribeTokenFallback || null;
      const history: Array<{ event: string; at: string; source?: string; expiresAt?: string }> = [
        ...(sub.consentHistory || []),
        { event: 'confirmation_token_issued', at: now, source, expiresAt: expiresAtIso },
      ];
      await this.db.run(
        `UPDATE newsletter_subscribers SET confirmation_token = ?, unsubscribe_token = COALESCE(unsubscribe_token, ?), consent_history_json = ? WHERE id = ?`,
        [confirmationToken, nextUnsub, JSON.stringify(history), id]
      );
      return {
        ...sub,
        confirmationToken,
        unsubscribeToken: nextUnsub,
        consentHistory: history,
      };
    } catch {
      return null;
    }
  }

  async confirmSubscriberByTokenDetailed(
    token: string,
    nowIso?: string,
    defaultExpiryHours = 48
  ): Promise<{ ok: boolean; reason?: 'invalid' | 'expired'; subscriber?: SubscriberRecord }> {
    if (!token || token.length < 12) return { ok: false, reason: 'invalid' };
    try {
      const row = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM newsletter_subscribers WHERE confirmation_token = ?',
        [token]
      );
      if (!row) return { ok: false, reason: 'invalid' };
      const sub = mapSubscriberRow(row);
      const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
      const now = Number.isFinite(nowMs) ? new Date(nowMs).toISOString() : new Date().toISOString();

      // Determine expiry from latest confirmation_token_issued event, or fallback to consentAt + defaultExpiryHours
      const history = sub.consentHistory || [];
      const latestIssued = [...history].reverse().find((h) => h.event === 'confirmation_token_issued' && h.expiresAt);
      const expiryMs = latestIssued?.expiresAt
        ? Date.parse(latestIssued.expiresAt)
        : Number.isFinite(Date.parse(sub.consentAt))
          ? Date.parse(sub.consentAt) + Math.max(1, defaultExpiryHours) * 3_600_000
          : NaN;

      if (Number.isFinite(expiryMs) && Number.isFinite(nowMs) && nowMs > expiryMs) {
        return { ok: false, reason: 'expired', subscriber: sub };
      }

      // Single-use confirmation: clear token and mark verified only once
      const nextHistory: Array<{ event: string; at: string; source?: string; expiresAt?: string }> = [
        ...history,
        { event: 'double_opt_in_confirmed', at: now },
      ];
      const upd = await this.db.run(
        `UPDATE newsletter_subscribers SET status = 'verified', confirmed_at = ?, confirmation_token = NULL, consent_history_json = ?
         WHERE id = ? AND confirmation_token = ?`,
        [now, JSON.stringify(nextHistory), sub.id, token]
      );
      if (upd.changes !== undefined && upd.changes === 0) {
        return { ok: false, reason: 'invalid' };
      }
      return {
        ok: true,
        subscriber: { ...sub, status: 'verified', confirmedAt: now, confirmationToken: null, consentHistory: nextHistory },
      };
    } catch {
      return { ok: false, reason: 'invalid' };
    }
  }

  async confirmSubscriberByToken(token: string): Promise<SubscriberRecord | null> {
    const res = await this.confirmSubscriberByTokenDetailed(token);
    return res.ok ? res.subscriber || null : null;
  }

  async unsubscribeByToken(token: string): Promise<SubscriberRecord | null> {
    if (!token || token.length < 12) return null;
    try {
      const row = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM newsletter_subscribers WHERE unsubscribe_token = ?',
        [token]
      );
      if (!row) return null;
      const sub = mapSubscriberRow(row);
      const now = new Date().toISOString();
      const history = [...(sub.consentHistory || []), { event: 'unsubscribed_via_token', at: now }];
      await this.db.run(
        `UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = ?, consent_history_json = ? WHERE id = ?`,
        [now, JSON.stringify(history), sub.id]
      );
      return { ...sub, status: 'unsubscribed', unsubscribedAt: now, consentHistory: history };
    } catch {
      return null;
    }
  }

  async listSubscribersExtended(): Promise<SubscriberRecord[]> {
    const rows = await this.db.all<Record<string, unknown>>(
      'SELECT * FROM newsletter_subscribers ORDER BY created_at DESC'
    );
    return rows.map(mapSubscriberRow);
  }

  async ensureSubscriberTokens(id: string, confirmationToken: string, unsubscribeToken: string): Promise<SubscriberRecord | null> {
    try {
      const row = await this.db.first<Record<string, unknown>>('SELECT * FROM newsletter_subscribers WHERE id = ?', [id]);
      if (!row) return null;
      const sub = mapSubscriberRow(row);
      const nextConf = sub.confirmationToken || confirmationToken;
      const nextUnsub = sub.unsubscribeToken || unsubscribeToken;
      await this.db.run(
        'UPDATE newsletter_subscribers SET confirmation_token = ?, unsubscribe_token = ? WHERE id = ?',
        [nextConf, nextUnsub, id]
      );
      return { ...sub, confirmationToken: nextConf, unsubscribeToken: nextUnsub };
    } catch {
      return null;
    }
  }

  // --- Announcements Extended ---
  async upsertAnnouncementExtended(ann: AnnouncementRecord): Promise<AnnouncementRecord> {
    const now = new Date().toISOString();
    const id = ann.id || `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await this.db.run(
        `INSERT INTO announcements (
          id, text, label, href, pinned, priority, active, starts_at, ends_at,
          kind, description, icon, text_color, bg_color, open_new_tab, placement,
          device_targets_json, page_targets_json, source_entity_type, source_entity_id, auto_generated, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          text=excluded.text, label=excluded.label, href=excluded.href, pinned=excluded.pinned,
          priority=excluded.priority, active=excluded.active, starts_at=excluded.starts_at, ends_at=excluded.ends_at,
          kind=excluded.kind, description=excluded.description, icon=excluded.icon, text_color=excluded.text_color,
          bg_color=excluded.bg_color, open_new_tab=excluded.open_new_tab, placement=excluded.placement,
          device_targets_json=excluded.device_targets_json, page_targets_json=excluded.page_targets_json,
          source_entity_type=excluded.source_entity_type, source_entity_id=excluded.source_entity_id,
          auto_generated=excluded.auto_generated`,
        [
          id,
          ann.text,
          ann.label,
          ann.href,
          ann.pinned ? 1 : 0,
          ann.priority ?? 10,
          ann.active ? 1 : 0,
          ann.startsAt || null,
          ann.endsAt || null,
          ann.kind || 'manual',
          ann.description || null,
          ann.icon || null,
          ann.textColor || null,
          ann.bgColor || null,
          ann.openNewTab ? 1 : 0,
          ann.placement || 'ticker',
          JSON.stringify(ann.deviceTargets || ['desktop', 'tablet', 'mobile']),
          JSON.stringify(ann.pageTargets || ['all']),
          ann.sourceEntityType || null,
          ann.sourceEntityId || null,
          ann.autoGenerated ? 1 : 0,
          ann.createdAt || now,
        ]
      );
    } catch {
      await this.db.run(
        `INSERT INTO announcements (id, text, label, href, pinned, priority, active, starts_at, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET text=excluded.text, label=excluded.label, href=excluded.href, pinned=excluded.pinned,
           priority=excluded.priority, active=excluded.active, starts_at=excluded.starts_at, ends_at=excluded.ends_at`,
        [id, ann.text, ann.label, ann.href, ann.pinned ? 1 : 0, ann.priority ?? 10, ann.active ? 1 : 0, ann.startsAt || null, ann.endsAt || null, ann.createdAt || now]
      );
    }
    return { ...ann, id, createdAt: ann.createdAt || now };
  }

  async findAutoAnnouncementForEntity(entityType: string, entityId: string): Promise<AnnouncementRecord | null> {
    try {
      const r = await this.db.first<Record<string, unknown>>(
        'SELECT * FROM announcements WHERE source_entity_type = ? AND source_entity_id = ? LIMIT 1',
        [entityType, entityId]
      );
      if (!r) return null;
      return mapAnnouncementRowExtended(r);
    } catch {
      return null;
    }
  }

  async setAutoAnnouncementsActiveForEntity(entityType: string, entityId: string, active: boolean): Promise<void> {
    try {
      await this.db.run(
        'UPDATE announcements SET active = ? WHERE source_entity_type = ? AND source_entity_id = ? AND auto_generated = 1',
        [active ? 1 : 0, entityType, entityId]
      );
    } catch {
      // safe no-op if columns missing
    }
  }

  async listAnnouncementsExtended(): Promise<AnnouncementRecord[]> {
    const rows = await this.db.all<Record<string, unknown>>(
      'SELECT * FROM announcements ORDER BY pinned DESC, priority DESC, created_at DESC'
    );
    return rows.map(mapAnnouncementRowExtended);
  }

  async reorderAnnouncements(orderedIds: string[]): Promise<void> {
    const base = orderedIds.length * 10;
    for (let i = 0; i < orderedIds.length; i++) {
      await this.db.run('UPDATE announcements SET priority = ? WHERE id = ?', [base - i * 10, orderedIds[i]]);
    }
  }

  async upsertNewsletterCampaignExtended(c: NewsletterCampaignRecord): Promise<NewsletterCampaignRecord> {
    const now = new Date().toISOString();
    const id = c.id || `camp-${Date.now()}`;
    try {
      await this.db.run(
        `INSERT INTO newsletter_campaigns (id, campaign_name, subject, preview_text, header_image, group_name, body_html, plain_text, featured_content_json, status, scheduled_at, provider_name, recipient_count, sent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           campaign_name=excluded.campaign_name, subject=excluded.subject, preview_text=excluded.preview_text,
           header_image=excluded.header_image, group_name=excluded.group_name, body_html=excluded.body_html,
           plain_text=excluded.plain_text, featured_content_json=excluded.featured_content_json,
           status=excluded.status, scheduled_at=excluded.scheduled_at, provider_name=excluded.provider_name,
           recipient_count=excluded.recipient_count, sent_at=excluded.sent_at, updated_at=excluded.updated_at`,
        [
          id,
          c.campaignName || c.subject,
          c.subject,
          c.previewText || null,
          c.headerImage || null,
          c.groupName || 'All',
          c.bodyHtml || '',
          c.plainText || null,
          JSON.stringify(c.featuredContent || []),
          c.status || 'draft',
          c.scheduledAt || null,
          c.providerName || null,
          c.recipientCount || 0,
          c.sentAt || null,
          c.createdAt || now,
          now,
        ]
      );
    } catch {
      await this.db.run(
        `INSERT INTO newsletter_campaigns (id, subject, group_name, body_html, status, recipient_count, sent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET subject=excluded.subject, group_name=excluded.group_name, body_html=excluded.body_html,
           status=excluded.status, recipient_count=excluded.recipient_count, sent_at=excluded.sent_at, updated_at=excluded.updated_at`,
        [id, c.subject, c.groupName || 'All', c.bodyHtml || '', c.status === 'scheduled' ? 'draft' : c.status || 'draft', c.recipientCount || 0, c.sentAt || null, c.createdAt || now, now]
      );
    }
    return { ...c, id, createdAt: c.createdAt || now, updatedAt: now };
  }
}

export function mapAnnouncementRowExtended(r: Record<string, unknown>): AnnouncementRecord {
  return {
    id: String(r.id),
    text: String(r.text || ''),
    label: String(r.label || 'Update'),
    href: String(r.href || '/'),
    pinned: Boolean(Number(r.pinned || 0)),
    priority: Number(r.priority ?? 1),
    active: Boolean(Number(r.active ?? 1)),
    startsAt: r.starts_at ? String(r.starts_at) : null,
    endsAt: r.ends_at ? String(r.ends_at) : null,
    kind: (r.kind ? String(r.kind) : 'manual') as AnnouncementRecord['kind'],
    description: r.description ? String(r.description) : null,
    icon: r.icon ? String(r.icon) : null,
    textColor: r.text_color ? String(r.text_color) : null,
    bgColor: r.bg_color ? String(r.bg_color) : null,
    openNewTab: Boolean(Number(r.open_new_tab || 0)),
    placement: (r.placement ? String(r.placement) : 'ticker') as AnnouncementRecord['placement'],
    deviceTargets: parseJsonSafe<string[]>(r.device_targets_json, ['desktop', 'tablet', 'mobile']),
    pageTargets: parseJsonSafe<string[]>(r.page_targets_json, ['all']),
    sourceEntityType: r.source_entity_type ? String(r.source_entity_type) : null,
    sourceEntityId: r.source_entity_id ? String(r.source_entity_id) : null,
    autoGenerated: Boolean(Number(r.auto_generated || 0)),
    createdAt: String(r.created_at || ''),
  };
}
