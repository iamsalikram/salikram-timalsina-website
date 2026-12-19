import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  AUTOMATED_EMAIL_IDENTITY,
  DEFAULT_COMMUNICATION_SETTINGS,
  DEFAULT_EMAIL_TEMPLATES,
  OFFICIAL_EMAIL_IDENTITY,
  buildBrandedEmailHtml,
  computeBackoffIso,
  escapeHtmlForEmail,
  generateContactReferenceNumber,
  mergeCommunicationSettings,
  mergePopupConfig,
  mergeTickerSettings,
  renderEmailTemplate,
  safeHtmlToPlainText,
  sanitizeHeaderValue,
  validateEmailAddress,
  validateSenderIdentity,
} from '../../src/shared/communication.ts';
import {
  CommunicationRepository,
  createSqliteSqlDb,
  ensurePhase3SqliteSchema,
} from '../../src/server/db/communicationRepo.ts';
import {
  DisabledEmailProvider,
  DevelopmentPreviewEmailProvider,
  resolveEffectiveSendingMode,
  type EmailProvider,
  type SendEmailPayload,
  type SendEmailResult,
} from '../../src/server/emailProviders.ts';
import {
  generateSecureToken,
  handleInboundEmailWorker,
  handlePublicContactSubmission,
  processEmailOutboxQueue,
  runContentPublishedAutomation,
  sendOrDraftManualEmail,
} from '../../src/server/communicationService.ts';
import { DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults.ts';
import type { CmsRepository } from '../../src/server/db/repository.ts';

function createIsolatedCommRepo() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(`
    CREATE TABLE messages (
      id TEXT PRIMARY KEY,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL,
      delivery_status TEXT NOT NULL DEFAULT 'stored_pending_email',
      reply_body TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      name TEXT,
      group_name TEXT DEFAULT 'General',
      status TEXT DEFAULT 'pending',
      consent_at TEXT,
      created_at TEXT
    );
    CREATE TABLE newsletter_campaigns (
      id TEXT PRIMARY KEY,
      subject TEXT,
      group_name TEXT DEFAULT 'General',
      body_html TEXT,
      status TEXT DEFAULT 'draft',
      recipient_count INTEGER DEFAULT 0,
      sent_at TEXT,
      created_at TEXT,
      updated_at TEXT
    );
    CREATE TABLE announcements (
      id TEXT PRIMARY KEY,
      text TEXT,
      label TEXT,
      href TEXT,
      pinned INTEGER DEFAULT 0,
      priority INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      starts_at TEXT,
      ends_at TEXT,
      created_at TEXT
    );
  `);
  ensurePhase3SqliteSchema(raw);
  const db = createSqliteSqlDb(raw);
  return { raw, db, commRepo: new CommunicationRepository(db) };
}

class MockEmailProvider implements EmailProvider {
  readonly name = 'external_transactional' as const;
  readonly supportsArbitraryRecipients = true;
  sent: SendEmailPayload[] = [];
  shouldFail = false;
  failureCode = 'SMTP_TEMP_ERROR';
  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    if (this.shouldFail) {
      return {
        ok: false,
        providerName: this.name,
        status: 'failed',
        failureCode: this.failureCode,
        errorMessage: 'Simulated transient failure',
        retryEligible: true,
        isPreview: false,
      };
    }
    this.sent.push(payload);
    return {
      ok: true,
      providerName: this.name,
      providerMessageId: `mock-${this.sent.length}`,
      status: 'accepted',
      acceptedAt: new Date().toISOString(),
      retryEligible: false,
      isPreview: false,
    };
  }
}

test('Phase 3 (1-5): Email identity validation, header sanitization & HTML escaping', () => {
  // 1. Authorized identities return normalized email
  assert.equal(validateSenderIdentity(OFFICIAL_EMAIL_IDENTITY.email), OFFICIAL_EMAIL_IDENTITY.email);
  assert.equal(validateSenderIdentity(AUTOMATED_EMAIL_IDENTITY.email), AUTOMATED_EMAIL_IDENTITY.email);
  // 2. Unauthorized sender rejected (null)
  assert.equal(validateSenderIdentity('spoofed@evil.example'), null);
  // 3. Email format validation
  assert.equal(validateEmailAddress('visitor@example.com'), 'visitor@example.com');
  assert.equal(validateEmailAddress('bad\r\nheader@example.com'), null);
  assert.equal(validateEmailAddress('not-an-email'), null);
  // 4. Header CRLF injection stripped
  assert.equal(sanitizeHeaderValue('Hello\r\nBcc: attacker@evil.com'), 'Hello Bcc: attacker@evil.com');
  // 5. HTML escaping neutralizes script tags
  assert.equal(escapeHtmlForEmail('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('Phase 3 (6-8): Templates never reflect raw visitor message in acknowledgment & branded wrapper works', () => {
  // 6. Auto-reply template does not reflect {{message}}
  const ackTpl = DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === 'contact_acknowledgment')!;
  const rendered = renderEmailTemplate(ackTpl, {
    visitor_name: '<b>Asha</b>',
    subject: 'Partnership',
    reference_number: 'ST-20261219-0001',
    message: '<script>xss()</script>SECRET_PAYLOAD',
  });
  assert.equal(rendered.htmlBody.includes('SECRET_PAYLOAD'), false);
  assert.equal(rendered.htmlBody.includes('<script>'), false);
  assert.equal(rendered.htmlBody.includes('&lt;b&gt;Asha&lt;/b&gt;'), true);

  // 7. Branded wrapper includes website header & title
  const wrapped = buildBrandedEmailHtml({
    title: 'Official Notice',
    bodyHtml: '<p>Hello Nepal</p>',
    websiteName: 'Salikram Timalsina',
    showHeader: true,
  });
  assert.equal(wrapped.includes('Official Notice'), true);
  assert.equal(wrapped.includes('Hello Nepal'), true);

  // 8. Kathmandu reference format
  const ref = generateContactReferenceNumber('2026-12-19T12:00:00Z', '0007');
  assert.match(ref, /^ST-20261219-/);
});

test('Phase 3 (9-12): Sending mode blocks development_preview in production & providers stay honest', async () => {
  // 9. Production blocks development_preview
  const prodMode = resolveEffectiveSendingMode(
    {
      EMAIL_SENDING_MODE: 'development_preview',
      EMAIL_PROVIDER: 'development_preview',
      isProduction: true,
    },
    mergeCommunicationSettings({ sendingMode: 'development_preview', provider: 'development_preview' })
  );
  assert.notEqual(prodMode, 'development_preview');
  assert.equal(prodMode, 'disabled');

  // 10. Disabled provider returns blocked_by_config, never fake accepted
  const disabled = new DisabledEmailProvider();
  const r1 = await disabled.send({
    id: 'out-1',
    fromEmail: AUTOMATED_EMAIL_IDENTITY.email,
    fromName: AUTOMATED_EMAIL_IDENTITY.displayName,
    toEmail: 'admin@example.com',
    subject: 'Hi',
    htmlBody: '<p>Hi</p>',
    textBody: 'Hi',
  });
  assert.equal(r1.ok, false);
  assert.equal(r1.status, 'blocked_by_config');

  // 11. Dev preview provider clearly tags isPreview=true
  const devPrev = new DevelopmentPreviewEmailProvider();
  const r2 = await devPrev.send({
    id: 'out-2',
    fromEmail: AUTOMATED_EMAIL_IDENTITY.email,
    fromName: AUTOMATED_EMAIL_IDENTITY.displayName,
    toEmail: 'visitor@example.com',
    subject: 'Hi',
    htmlBody: '<p>Hi</p>',
    textBody: 'Hi',
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.isPreview, true);

  // 12. Backoff computation produces future ISO date
  const baseMs = Date.parse('2026-12-19T00:00:00Z');
  const nextIso = computeBackoffIso(1, baseMs);
  assert.ok(Date.parse(nextIso) > baseMs);
});

test('Phase 3 (13-18): Contact workflow stores message, creates notification, queues auto-reply, deduplicates & rate-limits', async () => {
  const { commRepo } = createIsolatedCommRepo();
  const mockProvider = new MockEmailProvider();
  const settings = {
    ...DEFAULT_SITE_SETTINGS,
    communication: mergeCommunicationSettings({
      sendingMode: 'external_provider_enabled',
      provider: 'external_transactional',
      rateLimitMaxPerWindow: 3,
      rateLimitWindowMinutes: 10,
      autoReply: {
        ...DEFAULT_COMMUNICATION_SETTINGS.autoReply,
        contactAcknowledgmentEnabled: true,
        adminNotificationsEnabled: true,
      },
    }),
  };
  const fakeRepo = {
    getSiteSettings: async () => settings,
  } as unknown as CmsRepository;
  const env = {
    EMAIL_PROVIDER: 'development_preview',
    EMAIL_SENDING_MODE: 'development_preview',
    ADMIN_NOTIFICATION_EMAIL: 'owner@example.com',
    isProduction: false,
  };
  const rules = await commRepo.listAutomationRules();
  const ackRule = rules.find((r) => r.actionType === 'queue_visitor_ack');
  if (ackRule) {
    await commRepo.upsertAutomationRule({ ...ackRule, enabled: true });
  }

  // 13. First contact submission succeeds with referenceNumber
  const res1 = await handlePublicContactSubmission({
    commRepo,
    repo: fakeRepo,
    env,
    clientIpKey: '1.2.3.4',
    customProvider: mockProvider,
    body: {
      name: 'Bishal',
      email: 'bishal@example.com',
      subject: 'Hello Salikram',
      category: 'General Inquiry',
      message: 'Great articles on technology!',
      idempotencyKey: 'idem-001',
    },
  });
  assert.equal(res1.status, 201);
  assert.equal(res1.body.storageStatus, 'saved');
  const ref1 = String(res1.body.referenceNumber || '');
  assert.match(ref1, /^ST-\d{8}-/);

  // 14. Persistent admin notification created
  const notifs = await commRepo.listAdminNotifications({ userEmail: 'owner@example.com' });
  assert.ok(notifs.unreadCount >= 1);
  assert.equal(notifs.items[0].category, 'contact_message');

  // 15. Idempotency prevents duplicate record
  const resDup = await handlePublicContactSubmission({
    commRepo,
    repo: fakeRepo,
    env,
    clientIpKey: '1.2.3.4',
    customProvider: mockProvider,
    body: {
      name: 'Bishal',
      email: 'bishal@example.com',
      subject: 'Hello Salikram',
      category: 'General Inquiry',
      message: 'Great articles on technology!',
      idempotencyKey: 'idem-001',
    },
  });
  assert.equal(resDup.body.duplicatePrevented, true);
  assert.equal(resDup.body.referenceNumber, ref1);

  // 16. Invalid email rejected
  const resBad = await handlePublicContactSubmission({
    commRepo,
    repo: fakeRepo,
    env,
    clientIpKey: '1.2.3.4',
    customProvider: mockProvider,
    body: {
      name: 'Bad',
      email: 'invalid-email',
      subject: 'Hi',
      category: 'General',
      message: 'Test message',
    },
  });
  assert.equal(resBad.status, 400);

  // 17. Email outbox contains admin alert and visitor ack
  const outbox = await commRepo.listEmailOutbox();
  assert.ok(outbox.length >= 2);
  assert.ok(mockProvider.sent.some((m) => m.toEmail === 'owner@example.com'));
  assert.ok(mockProvider.sent.some((m) => m.toEmail === 'bishal@example.com'));

  // 18. Rate limit kicks in after maxRequests
  const rl1 = await commRepo.checkAndIncrementRateLimit('rl-test', 2, 10);
  const rl2 = await commRepo.checkAndIncrementRateLimit('rl-test', 2, 10);
  const rl3 = await commRepo.checkAndIncrementRateLimit('rl-test', 2, 10);
  assert.equal(rl1.allowed, true);
  assert.equal(rl2.allowed, true);
  assert.equal(rl3.allowed, false);
});

test('Phase 3 (19-22): Outbox retry, failure logging, draft & authorized sender enforcement', async () => {
  const { commRepo } = createIsolatedCommRepo();
  const mockProvider = new MockEmailProvider();
  mockProvider.shouldFail = true;
  const env = {
    EMAIL_PROVIDER: 'external_transactional',
    EMAIL_SENDING_MODE: 'external_provider_enabled',
    EMAIL_PROVIDER_API_KEY: 'test-key-not-real',
    isProduction: false,
  };

  // 19. Manual draft stays draft without sending
  const draft = await sendOrDraftManualEmail({
    commRepo,
    env,
    settings: DEFAULT_SITE_SETTINGS,
    actorEmail: 'owner@example.com',
    action: 'draft',
    toEmail: 'reader@example.com',
    fromEmail: OFFICIAL_EMAIL_IDENTITY.email,
    subject: 'Draft reply',
    htmlBody: '<p>Working draft</p>',
    customProvider: mockProvider,
  });
  assert.equal(draft.ok, true);
  assert.equal(draft.outbox?.status, 'draft');
  assert.equal(mockProvider.sent.length, 0);

  // 20. Unauthorized sender rejected on send
  const badSender = await sendOrDraftManualEmail({
    commRepo,
    env,
    settings: DEFAULT_SITE_SETTINGS,
    actorEmail: 'owner@example.com',
    action: 'send',
    toEmail: 'reader@example.com',
    fromEmail: 'fake@otherdomain.com',
    subject: 'Bad sender',
    htmlBody: '<p>Nope</p>',
    customProvider: mockProvider,
  });
  assert.equal(badSender.ok, false);

  // 21. Queued job retries with backoff when provider fails
  const nowIso = new Date().toISOString();
  await commRepo.enqueueEmailOutbox({
    id: 'out-fail-1',
    direction: 'outbound',
    folder: 'sent',
    senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
    senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
    toEmail: 'dest@example.com',
    subject: 'Retry test',
    htmlBody: '<p>Body</p>',
    textBody: 'Body',
    providerName: mockProvider.name,
    status: 'queued',
    retryEligible: true,
    attemptCount: 0,
    maxAttempts: 3,
    isPreview: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  const q1 = await processEmailOutboxQueue({
    commRepo,
    env,
    settings: DEFAULT_SITE_SETTINGS,
    limit: 5,
    customProvider: mockProvider,
  });
  assert.equal(q1.processed, 1);
  assert.equal(q1.failed, 1);
  const attempts = await commRepo.listEmailDeliveryAttempts('out-fail-1');
  assert.equal(attempts.length, 1);

  // 22. Failure becomes accepted when provider recovers
  mockProvider.shouldFail = false;
  await commRepo.updateEmailOutbox('out-fail-1', { status: 'queued', nextAttemptAt: null });
  const q2 = await processEmailOutboxQueue({
    commRepo,
    env,
    settings: DEFAULT_SITE_SETTINGS,
    limit: 5,
    customProvider: mockProvider,
  });
  assert.equal(q2.accepted, 1);
});

test('Phase 3 (23-26): Per-admin notification read/archive isolation & dedupe', async () => {
  const { commRepo } = createIsolatedCommRepo();
  const n1 = await commRepo.createAdminNotification({
    category: 'article_published',
    severity: 'success',
    title: 'New Article Published',
    message: 'Test article went live.',
    dedupeKey: 'art-pub-1',
  });
  // 23. Deduplication prevents duplicate notification
  const nDup = await commRepo.createAdminNotification({
    category: 'article_published',
    severity: 'success',
    title: 'New Article Published',
    message: 'Test article went live.',
    dedupeKey: 'art-pub-1',
  });
  assert.ok(n1 && nDup);
  assert.equal(n1.id, nDup.id);

  // 24. Admin A reads it; Admin B still sees unread
  await commRepo.markNotificationRead(n1.id, 'admin-A', true);
  const listA = await commRepo.listAdminNotifications({ userEmail: 'admin-A' });
  const listB = await commRepo.listAdminNotifications({ userEmail: 'admin-B' });
  assert.equal(listA.unreadCount, 0);
  assert.equal(listB.unreadCount, 1);

  // 25. Archive works per admin
  await commRepo.archiveNotificationForUser(n1.id, 'admin-A', true);
  const archA = await commRepo.listAdminNotifications({ userEmail: 'admin-A', category: 'archived' });
  assert.equal(archA.items.length, 1);

  // 26. Mark all read works for Admin B
  const marked = await commRepo.markAllNotificationsRead('admin-B');
  assert.equal(marked, 1);
  assert.equal((await commRepo.listAdminNotifications({ userEmail: 'admin-B' })).unreadCount, 0);
});

test('Phase 3 (27-29): Newsletter double opt-in & strict token-only unsubscribe', async () => {
  const { commRepo } = createIsolatedCommRepo();
  const confirmTok = generateSecureToken(16);
  const unsubTok = generateSecureToken(16);
  const sub = await commRepo.subscribeDoubleOptIn({
    email: 'reader@example.com',
    name: 'Reader',
    groupName: 'General',
    requireDoubleOptIn: true,
    confirmationToken: confirmTok,
    unsubscribeToken: unsubTok,
  });
  // 27. Starts pending when double opt-in enabled
  assert.equal(sub.subscriber.status, 'pending');

  // 28. Confirming with valid token activates subscriber
  const confirmed = await commRepo.confirmSubscriberByToken(confirmTok);
  assert.ok(confirmed);
  assert.equal(confirmed.status, 'verified');

  // 29. Unsubscribing with invalid token fails; valid token succeeds
  assert.equal(await commRepo.unsubscribeByToken('wrong-token'), null);
  const unsub = await commRepo.unsubscribeByToken(unsubTok);
  assert.ok(unsub);
  assert.equal(unsub.status, 'unsubscribed');
});

test('Phase 3 (30-32): Content published automation, ticker/popup defaults & inbound loop guard', async () => {
  const { commRepo } = createIsolatedCommRepo();

  const autoSettings = {
    ...DEFAULT_SITE_SETTINGS,
    tickerConfig: mergeTickerSettings({ autoIncludeArticles: true }),
  };

  // 30. Drafts never announced; published creates ticker item; unpublish hides it
  await runContentPublishedAutomation({
    commRepo,
    settings: autoSettings,
    entityType: 'article',
    entityId: 'art-1',
    title: 'Draft Piece',
    slug: 'draft-piece',
    status: 'draft',
  });
  assert.equal((await commRepo.listAnnouncementsExtended()).length, 0);

  await runContentPublishedAutomation({
    commRepo,
    settings: autoSettings,
    entityType: 'article',
    entityId: 'art-1',
    title: 'Published Piece',
    slug: 'published-piece',
    status: 'published',
  });
  let anns = await commRepo.listAnnouncementsExtended();
  assert.equal(anns.length, 1);
  assert.equal(anns[0].active, true);

  await runContentPublishedAutomation({
    commRepo,
    settings: autoSettings,
    entityType: 'article',
    entityId: 'art-1',
    title: 'Published Piece',
    slug: 'published-piece',
    status: 'draft',
  });
  anns = await commRepo.listAnnouncementsExtended();
  assert.equal(anns[0].active, false);

  // 31. Ticker/Popup config safe defaults (popup disabled by default!)
  const tCfg = mergeTickerSettings({ speedSeconds: 4 });
  assert.ok(tCfg.speedSeconds >= 8);
  const pCfg = mergePopupConfig(undefined);
  assert.equal(pCfg.enabled, false);

  // 32. Inbound email Worker ignores auto-submitted loop messages & strips scripts safely
  const loopRes = await handleInboundEmailWorker({
    commRepo,
    message: {
      from: 'mailer-daemon@example.com',
      to: AUTOMATED_EMAIL_IDENTITY.email,
      headers: {
        get: (name: string) =>
          name.toLowerCase() === 'auto-submitted'
            ? 'auto-replied'
            : name.toLowerCase() === 'subject'
            ? 'Delivery Status Notification'
            : null,
      },
    },
  });
  assert.equal(loopRes.skippedLoop, true);
  assert.equal(loopRes.forwarded, false);

  const safePlain = safeHtmlToPlainText('<script>bad()</script><p>Hello <b>Nepal</b></p>');
  assert.equal(safePlain.includes('bad()'), false);
  assert.equal(safePlain.includes('Hello Nepal'), true);
});
