// Phase 3 Admin Route Handlers — Shared identically between Cloudflare Worker (workerApp.ts)
// and Express local development server (server.ts).

import {
  DEFAULT_AUTO_REPLY_SETTINGS,
  DEFAULT_EMAIL_TEMPLATES,
  OFFICIAL_EMAIL_IDENTITY,
  mergeCommunicationSettings,
  mergePopupConfig,
  mergeTickerSettings,
  renderEmailTemplate,
  sanitizeHeaderValue,
  validateEmailAddress,
  type CommunicationSettings,
  type EmailTemplateRecord,
  type PopupAnnouncementConfig,
  type TickerSettings,
} from '../shared/communication';
import { sanitizeRichArticleHtml } from '../shared/htmlSanitizer';
import type { AnnouncementRecord, MessageRecord, NewsletterCampaignRecord } from '../shared/types';
import {
  NEWSLETTER_DELIVERY_DISABLED_MESSAGE,
  generateSecureToken,
  processEmailOutboxQueue,
  sendNewsletterConfirmationEmail,
  sendOrDraftManualEmail,
} from './communicationService';
import type { CommunicationRepository } from './db/communicationRepo';
import type { CmsRepository } from './db/repository';
import { getAdminNotificationDestination, getEmailProviderStatus, type EmailRuntimeEnv } from './emailProviders';

export interface Phase3HandlerContext {
  pathname: string;
  method: string;
  searchParams: URLSearchParams;
  repo: CmsRepository;
  commRepo: CommunicationRepository;
  env: EmailRuntimeEnv;
  user: { email: string; name: string; role: string; permissions: string[] };
  readJson<T>(): Promise<T>;
}

export async function handlePhase3AdminRoute(
  ctx: Phase3HandlerContext
): Promise<{ status: number; body: unknown; headers?: Record<string, string> } | null> {
  const { pathname, method, searchParams, repo, commRepo, env, user, readJson } = ctx;

  // 1. Communication Centre Bundle
  if (pathname === '/api/admin/comm/bundle' && method === 'GET') {
    const [settings, messages, outbox, templates, rules] = await Promise.all([
      repo.getSiteSettings(),
      commRepo.listMessagesExtended({ limit: 150 }),
      commRepo.listEmailOutbox({ limit: 120 }),
      commRepo.listEmailTemplates(),
      commRepo.listAutomationRules(),
    ]);
    const comm = mergeCommunicationSettings(settings.communication);
    const providerStatus = getEmailProviderStatus(env, comm);
    return {
      status: 200,
      body: {
        settings: comm,
        providerStatus,
        messages,
        outbox,
        templates,
        rules,
        folderCounts: {
          inbox: messages.filter((m) => (m.folder === 'inbox' || !m.folder) && m.status !== 'archived' && m.status !== 'spam').length,
          unread: messages.filter((m) => m.status === 'unread' && m.folder !== 'trash' && m.folder !== 'spam').length,
          starred: messages.filter((m) => m.starred && m.folder !== 'trash').length,
          replied: messages.filter((m) => m.status === 'replied' && m.folder !== 'trash').length,
          archived: messages.filter((m) => m.status === 'archived' || m.folder === 'archived').length,
          spam: messages.filter((m) => m.status === 'spam' || m.folder === 'spam').length,
          trash: messages.filter((m) => m.folder === 'trash').length,
          sent: outbox.filter((o) => o.folder === 'sent' && o.status !== 'draft').length,
          drafts: outbox.filter((o) => o.status === 'draft').length,
          scheduled: outbox.filter((o) => o.folder === 'scheduled' && o.status === 'queued').length,
          failed: outbox.filter((o) => o.status === 'failed' || o.status === 'blocked_by_config').length,
        },
      },
    };
  }

  // 2. Extended Messages endpoints
  if (pathname === '/api/admin/messages/compose' && method === 'POST') {
    const body = await readJson<{
      action?: 'draft' | 'schedule' | 'send';
      draftId?: string;
      fromEmail?: string;
      toEmail: string;
      ccEmails?: string;
      bccEmails?: string;
      subject: string;
      htmlBody: string;
      textBody?: string;
      scheduledAt?: string | null;
      confirmSend?: boolean;
    }>();
    const action = body.action || 'draft';
    if (action === 'send' && body.confirmSend !== true) {
      return { status: 400, body: { error: 'Explicit confirmation required before sending an email.' } };
    }
    const settings = await repo.getSiteSettings();
    const res = await sendOrDraftManualEmail({
      commRepo,
      env,
      settings,
      actorEmail: user.email,
      action,
      draftId: body.draftId,
      fromEmail: body.fromEmail,
      toEmail: body.toEmail,
      ccEmails: body.ccEmails,
      bccEmails: body.bccEmails,
      subject: body.subject,
      htmlBody: body.htmlBody,
      textBody: body.textBody,
      scheduledAt: body.scheduledAt,
    });
    return { status: res.ok ? 200 : 400, body: res };
  }

  if (pathname === '/api/admin/messages/bulk' && method === 'PATCH') {
    const body = await readJson<{ ids: string[]; action: 'read' | 'unread' | 'star' | 'archive' | 'spam' | 'trash' | 'restore' | 'delete' }>();
    const ids = Array.isArray(body.ids) ? body.ids.slice(0, 50) : [];
    for (const id of ids) {
      if (body.action === 'delete') {
        await commRepo.deleteMessage(id);
      } else if (body.action === 'read') {
        await commRepo.updateMessageExtended(id, { status: 'read' });
      } else if (body.action === 'unread') {
        await commRepo.updateMessageExtended(id, { status: 'unread' });
      } else if (body.action === 'star') {
        await commRepo.updateMessageExtended(id, { starred: true });
      } else if (body.action === 'archive') {
        await commRepo.updateMessageExtended(id, { status: 'archived', folder: 'archived' });
      } else if (body.action === 'spam') {
        await commRepo.updateMessageExtended(id, { status: 'spam', folder: 'spam' });
      } else if (body.action === 'trash') {
        await commRepo.updateMessageExtended(id, { folder: 'trash' });
      } else if (body.action === 'restore') {
        await commRepo.updateMessageExtended(id, { status: 'read', folder: 'inbox' });
      }
    }
    return { status: 200, body: { ok: true, count: ids.length } };
  }

  const replyMatch = pathname.match(/^\/api\/admin\/messages\/([^/]+)\/reply$/);
  if (replyMatch && method === 'POST') {
    const id = decodeURIComponent(replyMatch[1]);
    const msg = await commRepo.getMessageById(id);
    if (!msg) return { status: 404, body: { error: 'Message not found.' } };
    const body = await readJson<{
      action?: 'draft' | 'schedule' | 'send';
      subject?: string;
      htmlBody: string;
      textBody?: string;
      fromEmail?: string;
      scheduledAt?: string | null;
      confirmSend?: boolean;
    }>();
    const action = body.action || 'draft';
    if (action === 'send' && body.confirmSend !== true) {
      return { status: 400, body: { error: 'Explicit confirmation required before sending a reply.' } };
    }
    const settings = await repo.getSiteSettings();
    const res = await sendOrDraftManualEmail({
      commRepo,
      env,
      settings,
      actorEmail: user.email,
      action,
      messageId: msg.id,
      conversationId: msg.conversationId || msg.id,
      fromEmail: body.fromEmail || OFFICIAL_EMAIL_IDENTITY.email,
      toEmail: msg.senderEmail,
      subject: body.subject || `Re: ${msg.subject}${msg.referenceNumber ? ` [${msg.referenceNumber}]` : ''}`,
      htmlBody: body.htmlBody,
      textBody: body.textBody,
      scheduledAt: body.scheduledAt,
      triggerEvent: 'manual_reply',
    });
    if (res.ok && res.outbox?.htmlBody && action === 'send') {
      await commRepo.updateMessageExtended(msg.id, { replyBody: res.outbox.textBody });
    }
    return { status: res.ok ? 200 : 400, body: res };
  }

  const noteMatch = pathname.match(/^\/api\/admin\/messages\/([^/]+)\/note$/);
  if (noteMatch && method === 'POST') {
    const id = decodeURIComponent(noteMatch[1]);
    const body = await readJson<{ note: string }>();
    const updated = await commRepo.updateMessageExtended(id, { internalNotes: String(body.note || '').slice(0, 2000) });
    return updated ? { status: 200, body: updated } : { status: 404, body: { error: 'Message not found.' } };
  }

  const msgDetailMatch = pathname.match(/^\/api\/admin\/messages\/([^/]+)$/);
  if (msgDetailMatch && method === 'GET' && msgDetailMatch[1] !== 'compose' && msgDetailMatch[1] !== 'bulk') {
    const id = decodeURIComponent(msgDetailMatch[1]);
    const msg = await commRepo.getMessageById(id);
    if (!msg) return { status: 404, body: { error: 'Message not found.' } };
    const thread = await commRepo.listEmailOutbox({ conversationId: msg.conversationId || msg.id, limit: 50 });
    return { status: 200, body: { message: msg, thread } };
  }
  if (msgDetailMatch && method === 'DELETE') {
    await commRepo.deleteMessage(decodeURIComponent(msgDetailMatch[1]));
    return { status: 200, body: { ok: true } };
  }
  if (msgDetailMatch && method === 'PATCH') {
    const id = decodeURIComponent(msgDetailMatch[1]);
    const patch = await readJson<Partial<MessageRecord>>();
    const updated = await commRepo.updateMessageExtended(id, patch);
    return updated ? { status: 200, body: updated } : { status: 404, body: { error: 'Message not found.' } };
  }

  // 3. Email Provider Status, Settings & Outbox
  if (pathname === '/api/admin/email/status' && method === 'GET') {
    const settings = await repo.getSiteSettings();
    const comm = mergeCommunicationSettings(settings.communication);
    return { status: 200, body: { status: getEmailProviderStatus(env, comm), settings: comm } };
  }

  if (pathname === '/api/admin/email/settings' && method === 'PUT') {
    const incoming = await readJson<Partial<CommunicationSettings>>();
    const current = await repo.getSiteSettings();
    const merged = mergeCommunicationSettings({ ...(current.communication || {}), ...incoming });
    // Enforce safe sender identities
    merged.officialFromEmail = OFFICIAL_EMAIL_IDENTITY.email;
    await repo.updateSiteSettings({ ...current, communication: merged });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'communication.settings_update',
      entityType: 'communication_settings',
      summary: `Updated email sending mode (${merged.sendingMode}) and auto-reply preferences.`,
      iconType: 'mail',
      createdAt: new Date().toISOString(),
    });
    return { status: 200, body: { ok: true, settings: merged, status: getEmailProviderStatus(env, merged) } };
  }

  if (pathname === '/api/admin/email/outbox' && method === 'GET') {
    const status = searchParams.get('status') || undefined;
    const folder = searchParams.get('folder') || undefined;
    const outbox = await commRepo.listEmailOutbox({ status, folder, limit: 150 });
    return { status: 200, body: outbox };
  }

  if (pathname === '/api/admin/email/outbox/process' && method === 'POST') {
    const settings = await repo.getSiteSettings();
    const result = await processEmailOutboxQueue({ commRepo, env, settings, limit: 5 });
    return { status: 200, body: result };
  }

  const outboxRetryMatch = pathname.match(/^\/api\/admin\/email\/outbox\/([^/]+)\/retry$/);
  if (outboxRetryMatch && method === 'POST') {
    const id = decodeURIComponent(outboxRetryMatch[1]);
    const item = await commRepo.getEmailOutboxById(id);
    if (!item) return { status: 404, body: { error: 'Outbox entry not found.' } };
    if (item.status === 'accepted' || item.status === 'delivered') {
      return { status: 409, body: { error: 'Already accepted email cannot be blindly retried.' } };
    }
    await commRepo.updateEmailOutbox(id, { status: 'queued', nextAttemptAt: null, errorMessage: null });
    const settings = await repo.getSiteSettings();
    await processEmailOutboxQueue({ commRepo, env, settings, limit: 2 });
    return { status: 200, body: await commRepo.getEmailOutboxById(id) };
  }

  const outboxCancelMatch = pathname.match(/^\/api\/admin\/email\/outbox\/([^/]+)\/cancel$/);
  if (outboxCancelMatch && method === 'POST') {
    const id = decodeURIComponent(outboxCancelMatch[1]);
    const updated = await commRepo.updateEmailOutbox(id, { status: 'cancelled', nextAttemptAt: null });
    return updated ? { status: 200, body: updated } : { status: 404, body: { error: 'Outbox entry not found.' } };
  }

  const outboxAttemptsMatch = pathname.match(/^\/api\/admin\/email\/outbox\/([^/]+)\/attempts$/);
  if (outboxAttemptsMatch && method === 'GET') {
    return { status: 200, body: await commRepo.listEmailDeliveryAttempts(decodeURIComponent(outboxAttemptsMatch[1])) };
  }

  // 4. Email Templates & Test Email (explicit confirmation required)
  if (pathname === '/api/admin/email/templates' && method === 'GET') {
    return { status: 200, body: await commRepo.listEmailTemplates() };
  }
  const tplMatch = pathname.match(/^\/api\/admin\/email\/templates\/([^/]+)$/);
  if (tplMatch && method === 'PUT') {
    const key = decodeURIComponent(tplMatch[1]);
    const body = await readJson<Partial<EmailTemplateRecord>>();
    const existing = (await commRepo.getEmailTemplate(key)) || DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === key);
    if (!existing) return { status: 404, body: { error: 'Unknown template key.' } };
    const saved = await commRepo.upsertEmailTemplate({
      ...existing,
      subject: sanitizeHeaderValue(body.subject ?? existing.subject, 180),
      htmlBody: sanitizeRichArticleHtml(body.htmlBody ?? existing.htmlBody),
      textBody: String(body.textBody ?? existing.textBody).slice(0, 10000),
      enabled: body.enabled ?? existing.enabled,
      updatedBy: user.email,
      updatedAt: new Date().toISOString(),
    });
    return { status: 200, body: saved };
  }
  const tplResetMatch = pathname.match(/^\/api\/admin\/email\/templates\/([^/]+)\/reset$/);
  if (tplResetMatch && method === 'POST') {
    const reset = await commRepo.resetEmailTemplate(decodeURIComponent(tplResetMatch[1]));
    return reset ? { status: 200, body: reset } : { status: 404, body: { error: 'Default template not found.' } };
  }

  if (pathname === '/api/admin/email/test' && method === 'POST') {
    const body = await readJson<{ templateKey?: string; confirm?: boolean }>();
    if (body.confirm !== true) {
      return { status: 400, body: { error: 'Explicit confirmation required before sending a test email.' } };
    }
    const settings = await repo.getSiteSettings();
    const comm = mergeCommunicationSettings(settings.communication);
    const providerStatus = getEmailProviderStatus(env, comm);
    const configuredAdminDest = getAdminNotificationDestination(env, comm);
    const dest =
      providerStatus.sendingMode === 'verified_admin_only'
        ? configuredAdminDest
        : configuredAdminDest || validateEmailAddress(user.email);
    if (!dest) {
      return {
        status: 400,
        body: {
          ok: false,
          error: 'No verified administrator destination email is configured. Add the ADMIN_NOTIFICATION_EMAIL secret in Cloudflare.',
          providerStatus,
        },
      };
    }
    const requestedKey = body.templateKey || 'admin_contact_notification';
    const tpl =
      (await commRepo.getEmailTemplate(requestedKey)) ||
      DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === 'admin_contact_notification') ||
      DEFAULT_EMAIL_TEMPLATES[0];
    const rendered = renderEmailTemplate(
      tpl,
      {
        visitor_name: 'Administrator Test',
        visitor_email: dest,
        subject: 'Administrator Email Delivery Test',
        category: 'System Test',
        reference_number: 'ST-TEST-0001',
        submission_date: new Date().toISOString(),
        website_name: settings.siteName || 'Salikram Timalsina',
        website_url: `https://${settings.domain || 'salikramtimalsina.com.np'}`,
        official_email: OFFICIAL_EMAIL_IDENTITY.email,
        message: 'This is a safe administrator test email triggered from the Administration Console.',
        admin_message_url: `https://admin.${settings.domain || 'salikramtimalsina.com.np'}/messages`,
      },
      {
        allowMessageVariable: tpl.key === 'admin_contact_notification' || tpl.key === 'system_alert',
        footerText: comm.autoReply.footerText || DEFAULT_AUTO_REPLY_SETTINGS.footerText,
      }
    );
    const res = await sendOrDraftManualEmail({
      commRepo,
      env,
      settings,
      actorEmail: user.email,
      action: 'send',
      toEmail: dest,
      subject: `[TEST] ${rendered.subject}`,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      triggerEvent: 'admin_test_email',
    });
    const outboxStatus = res.outbox?.status || 'failed';
    const delivered = outboxStatus === 'accepted' || outboxStatus === 'delivered';
    return {
      status: 200,
      body: {
        ...res,
        ok: delivered,
        emailStatus: outboxStatus,
        failureCode: res.outbox?.failureCode || null,
        error: delivered ? undefined : res.outbox?.errorMessage || res.error || 'Email provider did not accept the test email.',
        testedTemplate: tpl.key,
        providerStatus,
      },
    };
  }

  // 5. Persistent Notification Centre
  if (pathname === '/api/admin/notifications' && method === 'GET') {
    const category = searchParams.get('category') || 'all';
    const onlyUnread = searchParams.get('unread') === '1';
    const search = searchParams.get('search') || '';
    const data = await commRepo.listAdminNotifications({
      userEmail: user.email,
      category,
      onlyUnread,
      includeArchived: category === 'archived',
      search,
      limit: 100,
    });
    return { status: 200, body: data };
  }
  if (pathname === '/api/admin/notifications/read-all' && method === 'POST') {
    const count = await commRepo.markAllNotificationsRead(user.email);
    return { status: 200, body: { ok: true, markedRead: count } };
  }
  if (pathname === '/api/admin/notifications/bulk' && method === 'POST') {
    const body = await readJson<{ ids: string[]; action: 'read' | 'unread' | 'archive' | 'unarchive' | 'delete' }>();
    const ids = Array.isArray(body.ids) ? body.ids.slice(0, 100) : [];
    for (const id of ids) {
      if (body.action === 'read') await commRepo.markNotificationRead(id, user.email, true);
      else if (body.action === 'unread') await commRepo.markNotificationRead(id, user.email, false);
      else if (body.action === 'archive') await commRepo.archiveNotificationForUser(id, user.email, true);
      else if (body.action === 'unarchive') await commRepo.archiveNotificationForUser(id, user.email, false);
      else if (body.action === 'delete') await commRepo.deleteAdminNotification(id);
    }
    return { status: 200, body: { ok: true, count: ids.length } };
  }
  const notifReadMatch = pathname.match(/^\/api\/admin\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'POST') {
    const body = await readJson<{ read?: boolean }>();
    await commRepo.markNotificationRead(decodeURIComponent(notifReadMatch[1]), user.email, body.read !== false);
    return { status: 200, body: { ok: true } };
  }
  const notifDelMatch = pathname.match(/^\/api\/admin\/notifications\/([^/]+)$/);
  if (notifDelMatch && method === 'DELETE') {
    await commRepo.deleteAdminNotification(decodeURIComponent(notifDelMatch[1]));
    return { status: 200, body: { ok: true } };
  }

  // 6. Automation Rules & History
  if (pathname === '/api/admin/automations' && method === 'GET') {
    const [rules, history] = await Promise.all([
      commRepo.listAutomationRules(),
      commRepo.listAutomationExecutions(50),
    ]);
    return { status: 200, body: { rules, history } };
  }
  const autoMatch = pathname.match(/^\/api\/admin\/automations\/([^/]+)$/);
  if (autoMatch && method === 'PUT') {
    const id = decodeURIComponent(autoMatch[1]);
    const body = await readJson<{ enabled?: boolean; delayMinutes?: number; conditions?: Record<string, unknown> }>();
    const existing = (await commRepo.listAutomationRules()).find((r) => r.id === id);
    if (!existing) return { status: 404, body: { error: 'Automation rule not found.' } };
    const saved = await commRepo.upsertAutomationRule({
      ...existing,
      enabled: body.enabled ?? existing.enabled,
      delayMinutes: Math.max(0, Math.min(10080, Number(body.delayMinutes ?? existing.delayMinutes))),
      conditions: body.conditions ?? existing.conditions,
      updatedAt: new Date().toISOString(),
    });
    return { status: 200, body: saved };
  }

  // 7. Announcements reorder & shared authoritative Ticker / Popup Config
  if (pathname === '/api/admin/announcements/reorder' && method === 'POST') {
    const body = await readJson<{ orderedIds: string[] }>();
    if (Array.isArray(body.orderedIds)) {
      await commRepo.reorderAnnouncements(body.orderedIds.slice(0, 200));
    }
    return { status: 200, body: { ok: true } };
  }
  if (pathname === '/api/admin/announcements/ticker-config' && method === 'PUT') {
    const body = await readJson<{ tickerConfig?: Partial<TickerSettings>; popupConfig?: Partial<PopupAnnouncementConfig>; showTicker?: boolean }>();
    const current = await repo.getSiteSettings();
    const nextTicker = body.tickerConfig
      ? mergeTickerSettings({ ...(current.tickerConfig || {}), ...body.tickerConfig }, current.tickerSpeedSeconds)
      : mergeTickerSettings(current.tickerConfig, current.tickerSpeedSeconds);
    const nextPopup = body.popupConfig
      ? mergePopupConfig({ ...(current.popupConfig || {}), ...body.popupConfig })
      : mergePopupConfig(current.popupConfig);
    await repo.updateSiteSettings({
      ...current,
      showTicker: body.showTicker ?? nextTicker.enabled,
      tickerSpeedSeconds: nextTicker.speedSeconds,
      tickerConfig: nextTicker,
      popupConfig: nextPopup,
    });
    return { status: 200, body: { ok: true, tickerConfig: nextTicker, popupConfig: nextPopup } };
  }
  if (pathname === '/api/admin/announcements' && method === 'GET') {
    return { status: 200, body: await commRepo.listAnnouncementsExtended() };
  }
  if (pathname === '/api/admin/announcements' && method === 'POST') {
    const a = await readJson<AnnouncementRecord>();
    const saved = await commRepo.upsertAnnouncementExtended({
      ...a,
      id: a.id || `ann-${Date.now()}`,
      createdAt: a.createdAt || new Date().toISOString(),
    });
    return { status: 200, body: saved };
  }

  // 8. Newsletter extended export, campaign schedule & token helper
  if (pathname === '/api/admin/newsletter/subscribers-extended' && method === 'GET') {
    return { status: 200, body: await commRepo.listSubscribersExtended() };
  }
  if (pathname === '/api/admin/newsletter/export' && method === 'GET') {
    const subs = await commRepo.listSubscribersExtended();
    const csvCell = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = [
      ['Email', 'Name', 'Group', 'Status', 'Source', 'Consent Date', 'Confirmed Date', 'Unsubscribed Date'].join(','),
      ...subs.map((s) =>
        [
          csvCell(s.email),
          csvCell(s.name || ''),
          csvCell(s.groupName),
          csvCell(s.status),
          csvCell(s.source || 'website_form'),
          csvCell(s.consentAt),
          csvCell(s.confirmedAt || ''),
          csvCell(s.unsubscribedAt || ''),
        ].join(',')
      ),
    ];
    return {
      status: 200,
      body: rows.join('\n'),
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="salikram-subscribers-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    };
  }
  const resendConfMatch = pathname.match(/^\/api\/admin\/newsletter\/subscribers\/([^/]+)\/resend-confirm$/);
  if (resendConfMatch && method === 'POST') {
    const id = decodeURIComponent(resendConfMatch[1]);
    const existing = await commRepo.getSubscriberById(id);
    if (!existing) return { status: 404, body: { error: 'Subscriber not found.' } };
    if (existing.status !== 'pending') {
      return {
        status: 400,
        body: { error: `Confirmation emails can only be resent to pending subscribers (current status: ${existing.status}).` },
      };
    }

    // Rate-limit rapid admin resend requests (max 1 per 2 minutes per subscriber)
    const rl = await commRepo.checkAndIncrementRateLimit(`admin_resend_confirm:${id}`, 1, 2);
    if (!rl.allowed) {
      return {
        status: 429,
        body: { error: 'Please wait a couple of minutes before requesting another confirmation email for this subscriber.', retryAfterAt: rl.resetAt },
      };
    }

    const settings = await repo.getSiteSettings();
    const comm = mergeCommunicationSettings(settings.communication);
    const providerStatus = getEmailProviderStatus(env, comm);
    const expiryHours = comm.newsletterConfirmationExpiryHours || 48;
    const expiresAtIso = new Date(Date.now() + expiryHours * 3_600_000).toISOString();

    const renewed = await commRepo.issueNewConfirmationToken(
      id,
      generateSecureToken(24),
      expiresAtIso,
      generateSecureToken(24),
      'admin_resend_request'
    );
    if (!renewed) return { status: 404, body: { error: 'Subscriber not found.' } };

    // Return exact truthful message when delivery is disabled/unavailable
    if (
      providerStatus.sendingMode === 'disabled' ||
      (!providerStatus.isDevelopmentPreview && providerStatus.statusLabel === 'Not Configured')
    ) {
      const dispatch = await sendNewsletterConfirmationEmail({
        commRepo,
        env,
        settings,
        subscriber: renewed,
        actorEmail: user.email,
        triggerEvent: 'admin_newsletter_resend_confirm',
      });
      return {
        status: 200,
        body: {
          ok: false,
          delivered: false,
          isPreview: false,
          emailStatus: dispatch.emailStatus,
          subscriberId: renewed.id,
          status: renewed.status,
          expiresAt: expiresAtIso,
          note: NEWSLETTER_DELIVERY_DISABLED_MESSAGE,
        },
      };
    }

    const dispatch = await sendNewsletterConfirmationEmail({
      commRepo,
      env,
      settings,
      subscriber: renewed,
      actorEmail: user.email,
      triggerEvent: 'admin_newsletter_resend_confirm',
    });
    return {
      status: 200,
      body: {
        ok: dispatch.delivered || dispatch.isPreview,
        delivered: dispatch.delivered && !dispatch.isPreview,
        isPreview: dispatch.isPreview,
        emailStatus: dispatch.emailStatus,
        subscriberId: renewed.id,
        status: renewed.status,
        expiresAt: expiresAtIso,
        note: dispatch.message,
      },
    };
  }
  if (pathname === '/api/admin/newsletter/campaigns' && method === 'POST') {
    const c = await readJson<NewsletterCampaignRecord>();
    const saved = await commRepo.upsertNewsletterCampaignExtended({
      ...c,
      id: c.id || `camp-${Date.now()}`,
      bodyHtml: sanitizeRichArticleHtml(c.bodyHtml || ''),
      createdAt: c.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return { status: 200, body: saved };
  }

  return null;
}
