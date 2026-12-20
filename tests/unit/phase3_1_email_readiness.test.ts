import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import {
  DEFAULT_COMMUNICATION_SETTINGS,
  DEFAULT_EMAIL_TEMPLATES,
  mergeCommunicationSettings,
  serializePublicSiteSettings,
} from '../../src/shared/communication';
import { DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults';
import {
  CloudflareEmailProvider,
  getAdminNotificationDestination,
  getEmailProviderStatus,
  resolveEffectiveSendingMode,
  resolveSendingModeDetailed,
  type EmailProvider,
} from '../../src/server/emailProviders';
import {
  CommunicationRepository,
  createSqliteSqlDb,
  ensurePhase3SqliteSchema,
} from '../../src/server/db/communicationRepo';
import {
  NEWSLETTER_DELIVERY_DISABLED_MESSAGE,
  handlePublicNewsletterSubscription,
  sendNewsletterConfirmationEmail,
  sendOrDraftManualEmail,
} from '../../src/server/communicationService';
import { handlePhase3AdminRoute } from '../../src/server/phase3AdminHandlers';
import type { CmsRepository } from '../../src/server/db/repository';
import type { SiteSettings } from '../../src/shared/types';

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

function createFakeRepo(initial: SiteSettings): CmsRepository {
  let settings = structuredClone(initial);
  return {
    getSiteSettings: async () => structuredClone(settings),
    updateSiteSettings: async (next: SiteSettings) => {
      settings = structuredClone(next);
      return structuredClone(settings);
    },
    appendAuditLog: async () => {},
  } as unknown as CmsRepository;
}

describe('Phase 3.1 — Strict Email Mode, Provider, Newsletter Confirmation & Public Allowlist', () => {
  it('1. Explicit EMAIL_SENDING_MODE=disabled overrides CMS sendingMode', () => {
    const comm = mergeCommunicationSettings({ sendingMode: 'transactional_enabled' });
    const res = resolveSendingModeDetailed(
      { isProduction: true, EMAIL_PROVIDER: 'cloudflare_email', EMAIL_SENDING_MODE: 'disabled' },
      comm
    );
    assert.equal(res.mode, 'disabled');
    assert.equal(res.controlledBy, 'environment');
  });

  it('2. Explicit EMAIL_PROVIDER=disabled overrides CMS sendingMode', () => {
    const comm = mergeCommunicationSettings({ sendingMode: 'external_provider_enabled' });
    const res = resolveSendingModeDetailed(
      { isProduction: true, EMAIL_PROVIDER: 'disabled', EMAIL_SENDING_MODE: 'external_provider_enabled' },
      comm
    );
    assert.equal(res.mode, 'disabled');
    assert.equal(res.controlledBy, 'environment');
  });

  it('3. Invalid or contradictory EMAIL_PROVIDER / EMAIL_SENDING_MODE fails safely to disabled', () => {
    const comm = DEFAULT_COMMUNICATION_SETTINGS;
    const badProvider = resolveSendingModeDetailed(
      { isProduction: true, EMAIL_PROVIDER: 'smtp_magic', EMAIL_SENDING_MODE: 'transactional_enabled' },
      comm
    );
    assert.equal(badProvider.mode, 'disabled');
    assert.equal(badProvider.controlledBy, 'contradictory_config');
    assert.ok(badProvider.configError);

    const conflict = resolveSendingModeDetailed(
      { isProduction: true, EMAIL_PROVIDER: 'cloudflare_email', EMAIL_SENDING_MODE: 'external_provider_enabled' },
      comm
    );
    assert.equal(conflict.mode, 'disabled');
    assert.equal(conflict.controlledBy, 'contradictory_config');
    assert.ok(conflict.configError);
  });

  it('4. Production strictly rejects development_preview from both env and CMS', () => {
    const fromEnv = resolveSendingModeDetailed(
      { isProduction: true, EMAIL_PROVIDER: 'development_preview', EMAIL_SENDING_MODE: 'development_preview' },
      DEFAULT_COMMUNICATION_SETTINGS
    );
    assert.equal(fromEnv.mode, 'disabled');
    assert.equal(fromEnv.controlledBy, 'production_guard');

    const fromCms = resolveSendingModeDetailed(
      { isProduction: true, EMAIL_PROVIDER: 'cloudflare_email', EMAIL_SENDING_MODE: 'verified_admin_only' },
      mergeCommunicationSettings({ sendingMode: 'development_preview' })
    );
    assert.equal(fromCms.mode, 'disabled');
    assert.equal(fromCms.controlledBy, 'production_guard');
  });

  it('5. CMS can restrict capability downward but never expand beyond environment ceiling', () => {
    const envVerifiedOnly = {
      isProduction: true,
      EMAIL_PROVIDER: 'cloudflare_email',
      EMAIL_SENDING_MODE: 'verified_admin_only',
    };
    assert.equal(
      resolveEffectiveSendingMode(envVerifiedOnly, mergeCommunicationSettings({ sendingMode: 'transactional_enabled' })),
      'verified_admin_only'
    );
    assert.equal(
      resolveEffectiveSendingMode(envVerifiedOnly, mergeCommunicationSettings({ sendingMode: 'external_provider_enabled' })),
      'verified_admin_only'
    );
    assert.equal(
      resolveEffectiveSendingMode(envVerifiedOnly, mergeCommunicationSettings({ sendingMode: 'disabled' })),
      'disabled'
    );

    const envTrans = {
      isProduction: true,
      EMAIL_PROVIDER: 'cloudflare_email',
      EMAIL_SENDING_MODE: 'transactional_enabled',
    };
    const downgraded = resolveSendingModeDetailed(
      envTrans,
      mergeCommunicationSettings({ sendingMode: 'verified_admin_only' })
    );
    assert.equal(downgraded.mode, 'verified_admin_only');
    assert.equal(downgraded.controlledBy, 'cms_restriction');
  });

  it('6. verified_admin_only blocks empty destination list and unverified recipients without retrying', async () => {
    const emptyDestProvider = new CloudflareEmailProvider({
      binding: { send: async () => ({ messageId: 'should-not-send' }) },
      supportsArbitraryRecipients: false,
      allowedDestinations: [],
      messageFactory: (from, to, raw) => ({ from, to, raw }),
    });
    const rEmpty = await emptyDestProvider.send({
      id: 'em-1',
      fromEmail: 'website@salikramtimalsina.com.np',
      fromName: 'Salikram Website',
      toEmail: 'anyone@example.com',
      subject: 'Test',
      htmlBody: '<p>Test</p>',
      textBody: 'Test',
    });
    assert.equal(rEmpty.ok, false);
    assert.equal(rEmpty.status, 'blocked_by_config');
    assert.equal(rEmpty.retryEligible, false);
    assert.equal(rEmpty.failureCode, 'ADMIN_DESTINATION_MISSING');

    const destProvider = new CloudflareEmailProvider({
      binding: { send: async () => ({ messageId: 'ok-1' }) },
      supportsArbitraryRecipients: false,
      allowedDestinations: ['verified-admin@example.com'],
      messageFactory: (from, to, raw) => ({ from, to, raw }),
    });
    const rBlocked = await destProvider.send({
      id: 'em-2',
      fromEmail: 'website@salikramtimalsina.com.np',
      fromName: 'Salikram Website',
      toEmail: 'visitor@example.com',
      subject: 'Auto Reply',
      htmlBody: '<p>Hi</p>',
      textBody: 'Hi',
    });
    assert.equal(rBlocked.ok, false);
    assert.equal(rBlocked.status, 'blocked_by_config');
    assert.equal(rBlocked.failureCode, 'RECIPIENT_NOT_VERIFIED');
    assert.equal(rBlocked.retryEligible, false);

    // No blind fallback to info@ in verified_admin_only mode
    assert.equal(
      getAdminNotificationDestination(
        { isProduction: true, EMAIL_PROVIDER: 'cloudflare_email', EMAIL_SENDING_MODE: 'verified_admin_only' },
        mergeCommunicationSettings({ verifiedAdminOnlyDestinations: [] })
      ),
      null
    );
  });

  it('7. CloudflareEmailProvider refuses plain object fallback when cloudflare:email is unavailable and works with messageFactory + Nepali UTF-8', async () => {
    const nativeMissing = new CloudflareEmailProvider({
      binding: { send: async () => ({ messageId: 'never' }) },
      supportsArbitraryRecipients: false,
      allowedDestinations: ['admin@example.com'],
    });
    const failRes = await nativeMissing.send({
      id: 'em-native-1',
      fromEmail: 'website@salikramtimalsina.com.np',
      fromName: 'Salikram Timalsina Website',
      toEmail: 'admin@example.com',
      subject: 'नमस्ते परीक्षण',
      htmlBody: '<p>नेपाली सामग्री</p>',
      textBody: 'नेपाली सामग्री',
    });
    assert.equal(failRes.ok, false);
    assert.equal(failRes.status, 'blocked_by_config');
    assert.equal(failRes.failureCode, 'NATIVE_EMAIL_MODULE_UNAVAILABLE');
    assert.equal(failRes.retryEligible, false);

    let capturedRaw = '';
    const withFactory = new CloudflareEmailProvider({
      binding: { send: async () => ({ messageId: 'cf-123' }) },
      supportsArbitraryRecipients: false,
      allowedDestinations: ['admin@example.com'],
      messageFactory: (from, to, raw) => {
        capturedRaw = raw;
        return { from, to, raw };
      },
    });
    const okRes = await withFactory.send({
      id: 'em-native-2',
      fromEmail: 'website@salikramtimalsina.com.np',
      fromName: 'Salikram Timalsina Website',
      toEmail: 'admin@example.com',
      subject: 'नमस्ते परीक्षण',
      htmlBody: '<p>नेपाली सामग्री</p>',
      textBody: 'नेपाली सामग्री',
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.status, 'accepted');
    assert.match(capturedRaw, /Content-Transfer-Encoding: base64/);
  });

  it('8. serializePublicSiteSettings strictly excludes private settings in normal and maintenance modes', () => {
    const settings: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      communication: mergeCommunicationSettings({
        verifiedAdminOnlyDestinations: ['secret-admin@example.com'],
      }),
      integrations: [
        {
          id: 'email',
          name: 'Email',
          provider: 'test',
          status: 'unconfigured',
          maskedId: 'secret-masked-id',
          description: 'secret-note',
        },
      ],
      templateDraft: { secret: true } as unknown as SiteSettings['templateDraft'],
      templateHistory: [{ id: 'hist-1' } as unknown as NonNullable<SiteSettings['templateHistory']>[number]],
      articleDefaults: { defaultAuthor: 'Secret' } as unknown as SiteSettings['articleDefaults'],
    };

    const pubNormal = serializePublicSiteSettings(settings);
    const rawNormal = JSON.stringify(pubNormal);
    assert.equal('communication' in pubNormal, false);
    assert.equal('integrations' in pubNormal, false);
    assert.equal('templateDraft' in pubNormal, false);
    assert.equal('templateHistory' in pubNormal, false);
    assert.equal('articleDefaults' in pubNormal, false);
    assert.equal(rawNormal.includes('secret-admin@example.com'), false);
    assert.equal(rawNormal.includes('secret-masked-id'), false);

    const pubMaint = serializePublicSiteSettings(settings, { maintenanceMinimal: true });
    assert.equal('communication' in pubMaint, false);
    assert.equal('integrations' in pubMaint, false);
    assert.equal(pubMaint.siteName, settings.siteName);
  });

  it('9. Newsletter confirmation uses exact Phase 3.1 template, blocks auto-verify when disabled, and respects rate limits', async () => {
    const { commRepo } = createTestEnvDb();
    const tpl = DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === 'newsletter_confirmation')!;
    assert.equal(tpl.subject, 'Confirm Your Newsletter Subscription');
    assert.match(tpl.htmlBody, /Confirm My Subscription/);
    assert.match(tpl.htmlBody, /Warm regards,/);

    const repo = createFakeRepo({
      ...DEFAULT_SITE_SETTINGS,
      communication: mergeCommunicationSettings({ newsletterDoubleOptIn: true, newsletterConfirmationExpiryHours: 24 }),
    });

    const disabledEnv = {
      isProduction: true,
      EMAIL_PROVIDER: 'disabled',
      EMAIL_SENDING_MODE: 'disabled',
    };
    const subRes = await handlePublicNewsletterSubscription({
      commRepo,
      repo,
      env: disabledEnv,
      body: { email: 'reader@example.com', name: 'Asha' },
    });
    assert.equal(subRes.status, 201);
    assert.equal(subRes.body.subscriptionStatus, 'pending');
    assert.equal(subRes.body.confirmationSent, false);

    const subs = await commRepo.listSubscribersExtended();
    assert.equal(subs.length, 1);
    assert.equal(subs[0].status, 'pending');
    assert.ok(subs[0].confirmationToken);

    // Admin resend while disabled returns exact required message and never fakes sent
    const resend1 = await handlePhase3AdminRoute({
      pathname: `/api/admin/newsletter/subscribers/${encodeURIComponent(subs[0].id)}/resend-confirm`,
      method: 'POST',
      searchParams: new URLSearchParams(),
      repo,
      commRepo,
      env: disabledEnv,
      user: { email: 'admin@example.com', name: 'Admin', role: 'owner', permissions: ['all'] },
      readJson: async <T>() => ({}) as T,
    });
    assert.equal(resend1?.status, 200);
    assert.equal((resend1?.body as Record<string, unknown>).ok, false);
    assert.equal((resend1?.body as Record<string, unknown>).note, NEWSLETTER_DELIVERY_DISABLED_MESSAGE);

    // Immediate second resend is rate limited (429)
    const resend2 = await handlePhase3AdminRoute({
      pathname: `/api/admin/newsletter/subscribers/${encodeURIComponent(subs[0].id)}/resend-confirm`,
      method: 'POST',
      searchParams: new URLSearchParams(),
      repo,
      commRepo,
      env: disabledEnv,
      user: { email: 'admin@example.com', name: 'Admin', role: 'owner', permissions: ['all'] },
      readJson: async <T>() => ({}) as T,
    });
    assert.equal(resend2?.status, 429);
  });

  it('10. Confirmation tokens expire gracefully and are strictly single-use once verified', async () => {
    const { commRepo } = createTestEnvDb();
    const expiredIso = new Date(Date.now() - 3_600_000).toISOString();
    await commRepo.subscribeDoubleOptIn({
      email: 'expired@example.com',
      requireDoubleOptIn: true,
      confirmationToken: 'expired-token-1234567890',
      unsubscribeToken: 'unsub-expired-1234567890',
      confirmationExpiresAt: expiredIso,
    });
    const expRes = await commRepo.confirmSubscriberByTokenDetailed('expired-token-1234567890');
    assert.equal(expRes.ok, false);
    assert.equal(expRes.reason, 'expired');

    const futureIso = new Date(Date.now() + 86_400_000).toISOString();
    const fresh = await commRepo.subscribeDoubleOptIn({
      email: 'valid@example.com',
      requireDoubleOptIn: true,
      confirmationToken: 'valid-token-1234567890',
      unsubscribeToken: 'unsub-valid-1234567890',
      confirmationExpiresAt: futureIso,
    });
    assert.equal(fresh.subscriber.status, 'pending');

    const firstConfirm = await commRepo.confirmSubscriberByTokenDetailed('valid-token-1234567890');
    assert.equal(firstConfirm.ok, true);
    assert.equal(firstConfirm.subscriber?.status, 'verified');
    assert.equal(firstConfirm.subscriber?.confirmationToken, null);

    // Reusing the same token must fail as invalid (single-use)
    const secondConfirm = await commRepo.confirmSubscriberByTokenDetailed('valid-token-1234567890');
    assert.equal(secondConfirm.ok, false);
    assert.equal(secondConfirm.reason, 'invalid');
  });

  it('11. Real custom provider dispatches confirmation email with From/Reply-To/CTA and handles provider errors honestly', async () => {
    const { commRepo } = createTestEnvDb();
    const repo = createFakeRepo({
      ...DEFAULT_SITE_SETTINGS,
      communication: mergeCommunicationSettings({
        sendingMode: 'external_provider_enabled',
        newsletterDoubleOptIn: true,
      }),
    });
    const envExt = {
      isProduction: true,
      EMAIL_PROVIDER: 'external_transactional',
      EMAIL_SENDING_MODE: 'external_provider_enabled',
      EXTERNAL_EMAIL_API_KEY: 'test-key-not-real',
      EXTERNAL_EMAIL_ENDPOINT: 'https://example.invalid/send',
    };
    let captured: { fromEmail?: string; replyTo?: string; subject?: string; htmlBody?: string } = {};
    const okProvider: EmailProvider = {
      name: 'external_transactional',
      supportsArbitraryRecipients: true,
      send: async (msg) => {
        captured = msg;
        return {
          ok: true,
          status: 'accepted',
          providerName: 'external_transactional',
          providerMessageId: 'ext-msg-1',
          retryEligible: false,
          isPreview: false,
          acceptedAt: new Date().toISOString(),
        };
      },
    };
    const created = await handlePublicNewsletterSubscription({
      commRepo,
      repo,
      env: envExt,
      body: { email: 'live-sim@example.com', name: 'Sita' },
      customProvider: okProvider,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.confirmationSent, true);
    assert.equal(captured.fromEmail, 'website@salikramtimalsina.com.np');
    assert.equal(captured.replyTo, 'info@salikramtimalsina.com.np');
    assert.equal(captured.subject, 'Confirm Your Newsletter Subscription');
    assert.match(captured.htmlBody || '', /Confirm My Subscription/);
    assert.match(captured.htmlBody || '', /\/newsletter\/confirm\?token=/);

    // Provider error keeps subscriber pending and reports honest failure
    const failingProvider: EmailProvider = {
      name: 'external_transactional',
      supportsArbitraryRecipients: true,
      send: async () => ({
        ok: false,
        status: 'failed',
        providerName: 'external_transactional',
        failureCode: 'PROVIDER_500',
        errorMessage: 'Upstream provider rejected request.',
        retryEligible: false,
        isPreview: false,
      }),
    };
    const [pendingSub] = await commRepo.listSubscribersExtended();
    const failDispatch = await sendNewsletterConfirmationEmail({
      commRepo,
      env: envExt,
      settings: await repo.getSiteSettings(),
      subscriber: pendingSub,
      customProvider: failingProvider,
    });
    assert.equal(failDispatch.delivered, false);
    assert.equal(failDispatch.emailStatus, 'failed');
  });

  it('12. Manual send to unverified external recipient is blocked in verified_admin_only mode and admin status exposes controlledBy', async () => {
    const { commRepo } = createTestEnvDb();
    const settings: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      communication: mergeCommunicationSettings({
        sendingMode: 'verified_admin_only',
        verifiedAdminOnlyDestinations: [],
      }),
    };
    const env = {
      isProduction: true,
      EMAIL_PROVIDER: 'cloudflare_email',
      EMAIL_SENDING_MODE: 'verified_admin_only',
      ADMIN_NOTIFICATION_EMAIL: 'admin-secret@example.com',
      EMAIL: { send: async () => ({ messageId: 'm-1' }) },
    };

    const status = getEmailProviderStatus(env, mergeCommunicationSettings(settings.communication));
    assert.equal(status.sendingMode, 'verified_admin_only');
    assert.equal(status.controlledBy, 'environment');
    assert.equal(status.statusLabel, 'Administrator Only');

    const blocked = await sendOrDraftManualEmail({
      commRepo,
      env,
      settings,
      actorEmail: 'admin@example.com',
      action: 'send',
      toEmail: 'external-visitor@example.com',
      subject: 'Manual Reply',
      htmlBody: '<p>Hello</p>',
    });
    assert.equal(blocked.outbox?.status, 'blocked_by_config');
    assert.equal(blocked.outbox?.failureCode, 'RECIPIENT_NOT_VERIFIED');
    assert.equal(blocked.outbox?.retryEligible, false);
  });
});
