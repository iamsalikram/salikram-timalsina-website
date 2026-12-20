import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import {
  AUTOMATED_EMAIL_IDENTITY,
  DEFAULT_AUTOMATION_RULES,
  DEFAULT_COMMUNICATION_SETTINGS,
  OFFICIAL_EMAIL_IDENTITY,
  mergeCommunicationSettings,
} from '../../src/shared/communication';
import { DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults';
import {
  ExternalTransactionalProvider,
  resolveEmailProvider,
  resolveSendingModeDetailed,
} from '../../src/server/emailProviders';
import {
  CommunicationRepository,
  createSqliteSqlDb,
  ensurePhase3SqliteSchema,
} from '../../src/server/db/communicationRepo';
import {
  handlePublicContactSubmission,
  processEmailOutboxQueue,
} from '../../src/server/communicationService';
import type { CmsRepository } from '../../src/server/db/repository';

function createTestEnvDb() {
  const sqlite = new DatabaseSync(':memory:');
  const migDir = path.resolve(process.cwd(), 'migrations');
  for (const file of fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(fs.readFileSync(path.join(migDir, file), 'utf8'));
  }
  ensurePhase3SqliteSchema(sqlite);
  const commRepo = new CommunicationRepository(createSqliteSqlDb(sqlite));
  return { sqlite, commRepo };
}

describe('Phase 3.2 — Resend Transactional Email Activation & Admin Control', () => {
  it('1. Formats official Resend API POST request with Bearer auth, JSON, Idempotency-Key, reply_to, and message ID extraction (mocked fetch)', async () => {
    const calls: Array<{ url: string; method: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      const parsedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      calls.push({
        url: String(input),
        method: String(init?.method || 'GET'),
        headers,
        body: parsedBody,
      });
      return new Response(JSON.stringify({ id: 're_mock_987654321' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const provider = new ExternalTransactionalProvider({
        apiKey: 're_test_mock_token_not_real',
        endpoint: 'https://api.resend.com/emails',
      });
      const payload = {
        id: 'em-outbox-stable-42',
        fromEmail: AUTOMATED_EMAIL_IDENTITY.email,
        fromName: AUTOMATED_EMAIL_IDENTITY.displayName,
        toEmail: 'visitor@example.com',
        replyTo: OFFICIAL_EMAIL_IDENTITY.email,
        subject: 'Thank you for reaching out',
        htmlBody: '<p>Hello from website</p>',
        textBody: 'Hello from website',
        headers: {
          'Auto-Submitted': 'auto-replied',
          Precedence: 'bulk',
          Authorization: 'should-be-stripped',
        },
      };

      const res1 = await provider.send(payload);
      const res2 = await provider.send(payload);

      assert.equal(res1.ok, true);
      assert.equal(res1.status, 'accepted');
      assert.equal(res1.providerName, 'external_transactional');
      assert.equal(res1.providerMessageId, 're_mock_987654321');

      assert.equal(calls.length, 2);
      assert.equal(calls[0].url, 'https://api.resend.com/emails');
      assert.equal(calls[0].method, 'POST');
      assert.equal(calls[0].headers['Content-Type'], 'application/json');
      assert.equal(calls[0].headers.Authorization, 'Bearer re_test_mock_token_not_real');
      assert.equal(calls[0].headers['Idempotency-Key'], 'outbox-em-outbox-stable-42');
      // Retries derive the exact same Idempotency-Key from outbox ID
      assert.equal(calls[1].headers['Idempotency-Key'], calls[0].headers['Idempotency-Key']);

      assert.equal(calls[0].body.from, 'Salikram Timalsina Website <website@salikramtimalsina.com.np>');
      assert.deepEqual(calls[0].body.to, ['visitor@example.com']);
      assert.equal(calls[0].body.reply_to, 'info@salikramtimalsina.com.np');
      assert.equal(calls[0].body.subject, 'Thank you for reaching out');
      assert.equal(calls[0].body.html, '<p>Hello from website</p>');
      assert.equal(calls[0].body.text, 'Hello from website');
      assert.deepEqual(calls[0].body.headers, {
        'Auto-Submitted': 'auto-replied',
        Precedence: 'bulk',
      });
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('2. Handles Resend 422 non-retryable validation error, 429/500 retryable errors, and blocks bulk newsletters', async () => {
    const origFetch = globalThis.fetch;
    let nextStatus = 422;
    let nextPayload: Record<string, unknown> = {
      statusCode: 422,
      name: 'validation_error',
      message: 'Domain is not verified.',
    };

    globalThis.fetch = (async () =>
      new Response(JSON.stringify(nextPayload), {
        status: nextStatus,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    try {
      const provider = new ExternalTransactionalProvider({
        apiKey: 're_test_mock_token_not_real',
        endpoint: 'https://api.resend.com/emails',
      });

      const r422 = await provider.send({
        id: 'em-err-422',
        fromEmail: OFFICIAL_EMAIL_IDENTITY.email,
        fromName: OFFICIAL_EMAIL_IDENTITY.displayName,
        toEmail: 'reader@example.com',
        subject: 'Official Reply',
        htmlBody: '<p>Hi</p>',
        textBody: 'Hi',
      });
      assert.equal(r422.ok, false);
      assert.equal(r422.status, 'failed');
      assert.equal(r422.failureCode, 'HTTP_422');
      assert.equal(r422.retryEligible, false);
      assert.match(r422.errorMessage || '', /validation_error/);
      assert.match(r422.errorMessage || '', /Domain is not verified/);
      assert.equal((r422.errorMessage || '').includes('re_test_mock_token_not_real'), false);

      nextStatus = 429;
      nextPayload = { statusCode: 429, name: 'rate_limit_exceeded', message: 'Too many requests.' };
      const r429 = await provider.send({
        id: 'em-err-429',
        fromEmail: OFFICIAL_EMAIL_IDENTITY.email,
        fromName: OFFICIAL_EMAIL_IDENTITY.displayName,
        toEmail: 'reader@example.com',
        subject: 'Official Reply',
        htmlBody: '<p>Hi</p>',
        textBody: 'Hi',
      });
      assert.equal(r429.ok, false);
      assert.equal(r429.failureCode, 'HTTP_429');
      assert.equal(r429.retryEligible, true);

      const rBulk = await provider.send({
        id: 'em-bulk-block',
        fromEmail: OFFICIAL_EMAIL_IDENTITY.email,
        fromName: OFFICIAL_EMAIL_IDENTITY.displayName,
        toEmail: 'reader@example.com',
        subject: 'Newsletter',
        htmlBody: '<p>Campaign</p>',
        textBody: 'Campaign',
        isBulkNewsletter: true,
      });
      assert.equal(rBulk.ok, false);
      assert.equal(rBulk.status, 'blocked_by_config');
      assert.equal(rBulk.failureCode, 'BULK_NOT_SUPPORTED');
      assert.equal(rBulk.retryEligible, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('3. Preserves administrator control, disables visitor auto-reply by default, and never re-sends old blocked/failed messages', async () => {
    const { commRepo } = createTestEnvDb();
    const envProd = {
      isProduction: true,
      EMAIL_PROVIDER: 'external_transactional',
      EMAIL_SENDING_MODE: 'external_provider_enabled',
      EXTERNAL_EMAIL_API_KEY: 're_test_mock_token_not_real',
      EXTERNAL_EMAIL_ENDPOINT: 'https://api.resend.com/emails',
      ADMIN_NOTIFICATION_EMAIL: 'admin@example.com',
    };

    // Default CMS settings remain disabled until administrator selects external mode
    const defaultResolved = resolveSendingModeDetailed(envProd, DEFAULT_COMMUNICATION_SETTINGS);
    assert.equal(defaultResolved.mode, 'disabled');

    // Automation rule "Queue Visitor Automatic Acknowledgment" is preserved and disabled by default
    const autoAckRule = DEFAULT_AUTOMATION_RULES.find((r) => r.id === 'rule-contact-auto-reply');
    assert.ok(autoAckRule);
    assert.equal(autoAckRule.name, 'Queue Visitor Automatic Acknowledgment');
    assert.equal(autoAckRule.enabled, false);
    assert.equal(DEFAULT_COMMUNICATION_SETTINGS.autoReply.contactAcknowledgmentEnabled, false);
    assert.equal(DEFAULT_COMMUNICATION_SETTINGS.newsletterSendingEnabled, false);

    // Seed old blocked_by_config and failed items from before Resend was activated
    const oldIso = '2026-12-01T00:00:00.000Z';
    await commRepo.enqueueEmailOutbox({
      id: 'old-blocked-1',
      direction: 'outbound',
      folder: 'sent',
      senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
      senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
      toEmail: 'old1@example.com',
      subject: 'Old Blocked',
      htmlBody: '<p>Old</p>',
      textBody: 'Old',
      providerName: 'disabled',
      status: 'blocked_by_config',
      failureCode: 'EMAIL_SENDING_DISABLED',
      retryEligible: false,
      attemptCount: 0,
      maxAttempts: 3,
      isPreview: false,
      createdAt: oldIso,
      updatedAt: oldIso,
    });
    await commRepo.enqueueEmailOutbox({
      id: 'old-failed-1',
      direction: 'outbound',
      folder: 'sent',
      senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
      senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
      toEmail: 'old2@example.com',
      subject: 'Old Failed',
      htmlBody: '<p>Old</p>',
      textBody: 'Old',
      providerName: 'disabled',
      status: 'failed',
      failureCode: 'SEND_ERROR',
      retryEligible: false,
      attemptCount: 3,
      maxAttempts: 3,
      isPreview: false,
      createdAt: oldIso,
      updatedAt: oldIso,
    });

    // Enable external_provider_enabled in CMS, keep contactAcknowledgmentEnabled=false
    const commEnabled = mergeCommunicationSettings({
      sendingMode: 'external_provider_enabled',
      autoReply: {
        ...DEFAULT_COMMUNICATION_SETTINGS.autoReply,
        adminNotificationsEnabled: true,
        contactAcknowledgmentEnabled: false,
      },
    });
    const fakeRepo = {
      getSiteSettings: async () => ({ ...DEFAULT_SITE_SETTINGS, communication: commEnabled }),
    } as unknown as CmsRepository;

    const origFetch = globalThis.fetch;
    const sentTo: string[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body || '{}')) as { to?: string[] };
      if (Array.isArray(parsed.to)) sentTo.push(...parsed.to);
      return new Response(JSON.stringify({ id: `re_mock_${sentTo.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      // Running outbox queue does NOT re-send old blocked/failed messages
      const qRes = await processEmailOutboxQueue({
        commRepo,
        env: envProd,
        settings: { ...DEFAULT_SITE_SETTINGS, communication: commEnabled },
        limit: 10,
      });
      assert.equal(qRes.processed, 0);
      assert.deepEqual(sentTo, []);

      // New contact submission queues admin notification ONLY (visitor ack remains disabled!)
      const contactRes = await handlePublicContactSubmission({
        commRepo,
        repo: fakeRepo,
        env: envProd,
        clientIpKey: '203.0.113.10',
        body: {
          name: 'Kiran',
          email: 'visitor-kiran@example.com',
          subject: 'Question',
          category: 'General Inquiry',
          message: 'Hello from Kathmandu',
        },
      });
      assert.equal(contactRes.status, 201);
      assert.equal(contactRes.body.adminNotificationStatus, 'accepted');
      assert.equal(contactRes.body.autoReplyStatus, 'disabled');
      assert.deepEqual(sentTo, ['admin@example.com']);
    } finally {
      globalThis.fetch = origFetch;
    }

    // Confirm wrangler.toml has external_transactional + external_provider_enabled configured cleanly
    const wranglerText = fs.readFileSync(path.resolve(process.cwd(), 'wrangler.toml'), 'utf8');
    assert.match(wranglerText, /EMAIL_PROVIDER\s*=\s*"external_transactional"/);
    assert.match(wranglerText, /EMAIL_SENDING_MODE\s*=\s*"external_provider_enabled"/);

    // Local preview isolation remains intact when isProduction=false and no env override is passed
    const resolvedProvider = resolveEmailProvider(
      { isProduction: false, EMAIL_PROVIDER: 'development_preview', EMAIL_SENDING_MODE: 'development_preview' },
      commEnabled
    );
    assert.equal(resolvedProvider.name, 'development_preview');
  });
});
