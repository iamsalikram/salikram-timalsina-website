// Phase 3 Communication Service — Contact Workflow, Auto-Replies, Outbox Queue,
// Manual Correspondence, Inbound Email Worker Handler & Automation Execution.

import {
  AUTOMATED_EMAIL_IDENTITY,
  DEFAULT_EMAIL_TEMPLATES,
  OFFICIAL_EMAIL_IDENTITY,
  canRetryEmailStatus,
  computeBackoffIso,
  formatKathmanduTimestamp,
  generateContactReferenceNumber,
  mergeCommunicationSettings,
  mergeTickerSettings,
  renderEmailTemplate,
  safeHtmlToPlainText,
  sanitizeHeaderValue,
  validateEmailAddress,
  validateSenderIdentity,
  type EmailOutboxRecord,
} from '../shared/communication';
import { sanitizeRichArticleHtml } from '../shared/htmlSanitizer';
import type { MessageRecord, SiteSettings, SubscriberRecord } from '../shared/types';
import type { CommunicationRepository } from './db/communicationRepo';
import type { CmsRepository } from './db/repository';
import {
  getAdminNotificationDestination,
  getEmailProviderStatus,
  resolveEmailProvider,
  type EmailProvider,
  type EmailRuntimeEnv,
} from './emailProviders';

export function generateSecureToken(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function processEmailOutboxQueue(params: {
  commRepo: CommunicationRepository;
  env: EmailRuntimeEnv;
  settings: SiteSettings;
  limit?: number;
  nowIso?: string;
  customProvider?: EmailProvider;
}): Promise<{ processed: number; accepted: number; failed: number; blocked: number }> {
  const { commRepo, env, settings, customProvider } = params;
  const nowIso = params.nowIso || new Date().toISOString();
  const limit = Math.min(10, Math.max(1, params.limit || 5));
  const comm = mergeCommunicationSettings(settings.communication);
  const provider = resolveEmailProvider(env, comm, customProvider);

  const claimed = await commRepo.claimDueOutboxItems(nowIso, limit);
  let accepted = 0;
  let failed = 0;
  let blocked = 0;

  for (const item of claimed) {
    const attemptNumber = (item.attemptCount || 0) + 1;
    const result = await provider.send({
      id: item.id,
      fromEmail: item.senderEmail,
      fromName: item.senderName,
      toEmail: item.toEmail,
      ccEmails: item.ccEmails ? item.ccEmails.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      bccEmails: item.bccEmails ? item.bccEmails.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
      replyTo: item.replyTo || comm.defaultReplyTo || OFFICIAL_EMAIL_IDENTITY.email,
      subject: item.subject,
      htmlBody: item.htmlBody,
      textBody: item.textBody,
      headers: item.headers,
      isBulkNewsletter: item.relatedEntityType === 'newsletter_campaign',
    });

    await commRepo.appendEmailDeliveryAttempt({
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      outboxId: item.id,
      attemptNumber,
      providerName: result.providerName,
      status: result.status,
      providerMessageId: result.providerMessageId,
      failureCode: result.failureCode,
      errorMessage: result.errorMessage,
      attemptedAt: new Date().toISOString(),
    });

    let nextStatus = result.status;
    let nextAttemptAt: string | null = null;
    if (result.ok) {
      accepted++;
    } else if (result.status === 'blocked_by_config') {
      blocked++;
    } else {
      failed++;
      if (result.retryEligible && attemptNumber < (item.maxAttempts || 3)) {
        nextStatus = 'retry_scheduled';
        nextAttemptAt = computeBackoffIso(attemptNumber);
      } else {
        nextStatus = 'failed';
        await commRepo.createAdminNotification({
          category: 'email_delivery_failed',
          severity: 'error',
          title: `Email delivery failed: ${item.subject.slice(0, 60)}`,
          message: result.errorMessage || 'Outbound email failed after exhausting retry attempts.',
          entityType: 'email_outbox',
          entityId: item.id,
          targetModule: 'messages',
          targetTab: 'logs',
          dedupeKey: `email-fail-${item.id}-${attemptNumber}`,
        });
      }
    }

    await commRepo.updateEmailOutbox(item.id, {
      providerName: result.providerName,
      providerMessageId: result.providerMessageId || item.providerMessageId,
      status: nextStatus,
      failureCode: result.failureCode || null,
      errorMessage: result.errorMessage || null,
      retryEligible: canRetryEmailStatus(nextStatus, attemptNumber, item.maxAttempts || 3),
      attemptCount: attemptNumber,
      nextAttemptAt,
      acceptedAt: result.acceptedAt || item.acceptedAt,
      isPreview: result.isPreview,
    });

    if (item.messageId) {
      if (item.triggerEvent === 'contact_admin_alert') {
        await commRepo.updateMessageExtended(item.messageId, {
          adminEmailStatus: result.isPreview ? 'preview_only' : nextStatus,
        });
      } else if (item.triggerEvent === 'contact_auto_reply') {
        await commRepo.updateMessageExtended(item.messageId, {
          autoReplyStatus: result.isPreview ? 'preview_only' : nextStatus,
        });
      } else if (item.triggerEvent === 'manual_reply' && result.ok) {
        await commRepo.updateMessageExtended(item.messageId, {
          status: 'replied',
          folder: 'replied',
          repliedAt: new Date().toISOString(),
          deliveryStatus: result.isPreview ? 'preview_sent' : 'reply_accepted',
        });
      }
    }
  }

  return { processed: claimed.length, accepted, failed, blocked };
}

export async function handlePublicContactSubmission(params: {
  commRepo: CommunicationRepository;
  repo: CmsRepository;
  env: EmailRuntimeEnv;
  clientIpKey: string;
  body: Record<string, unknown>;
  customProvider?: EmailProvider;
}): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const { commRepo, repo, env, body, customProvider } = params;
  const settings = await repo.getSiteSettings();
  const comm = mergeCommunicationSettings(settings.communication);

  // Persistent rate limit per IP hash/key
  const rl = await commRepo.checkAndIncrementRateLimit(
    `contact:${params.clientIpKey}`,
    comm.rateLimitMaxPerWindow || 5,
    comm.rateLimitWindowMinutes || 15
  );
  if (!rl.allowed) {
    return {
      status: 429,
      body: {
        error: 'Too many messages sent recently. Please wait a few minutes before submitting again.',
        retryAfterAt: rl.resetAt,
      },
    };
  }

  const name = sanitizeHeaderValue(String(body.name || ''), 100);
  const rawEmail = String(body.email || '').trim();
  const validEmail = validateEmailAddress(rawEmail);
  const subject = sanitizeHeaderValue(String(body.subject || ''), 180);
  const category = sanitizeHeaderValue(String(body.category || 'General Inquiry'), 60) || 'General Inquiry';
  const message = String(body.message || '').trim().slice(0, 4000);
  const idempotencyKey = body.idempotencyKey ? sanitizeHeaderValue(String(body.idempotencyKey), 100) : '';

  if (!name || !validEmail || !subject || !message) {
    return {
      status: 400,
      body: { error: 'Please complete all required fields with a valid email address.' },
    };
  }

  // Idempotency check prevents duplicates from double-clicks or network retries
  if (idempotencyKey) {
    const existing = await commRepo.getMessageByIdempotencyKey(idempotencyKey);
    if (existing) {
      return {
        status: 200,
        body: {
          id: existing.id,
          referenceNumber: existing.referenceNumber,
          duplicatePrevented: true,
          deliveryStatus: existing.deliveryStatus,
          adminEmailStatus: existing.adminEmailStatus || 'queued',
          autoReplyStatus: existing.autoReplyStatus || 'disabled',
          message: `Your message (${existing.referenceNumber || existing.id}) has already been received.`,
        },
      };
    }
  }

  const nowIso = new Date().toISOString();
  const dayCount = (await commRepo.countMessagesToday()) + 1;
  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const referenceNumber = generateContactReferenceNumber(nowIso, `${String(dayCount).padStart(3, '0')}${Math.random().toString(36).slice(2, 4).toUpperCase()}`);

  const record: MessageRecord = await commRepo.createMessageExtended({
    id: msgId,
    senderName: name,
    senderEmail: validEmail,
    subject,
    category,
    body: message,
    status: 'unread',
    deliveryStatus: 'stored',
    referenceNumber,
    folder: 'inbox',
    starred: false,
    adminEmailStatus: 'pending',
    autoReplyStatus: 'disabled',
    idempotencyKey: idempotencyKey || null,
    conversationId: msgId,
    source: 'contact_form',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  // Step 4: Always create persistent unread administrator notification
  await commRepo.createAdminNotification({
    category: 'contact_message',
    severity: 'info',
    title: `New message from ${name}`,
    message: `${subject} (${referenceNumber})`,
    entityType: 'message',
    entityId: record.id,
    targetModule: 'messages',
    targetTab: 'inbox',
    dedupeKey: `contact-msg-${record.id}`,
    metadata: { referenceNumber, category, senderEmail: validEmail },
  });

  const providerStatus = getEmailProviderStatus(env, comm);
  const rules = await commRepo.listAutomationRules();
  const adminEmailRule = rules.find((r) => r.id === 'rule-contact-admin-email');
  const autoReplyRule = rules.find((r) => r.id === 'rule-contact-auto-reply');

  const websiteUrl = `https://${settings.domain || 'salikramtimalsina.com.np'}`;
  const adminMessageUrl = `https://admin.${settings.domain || 'salikramtimalsina.com.np'}/messages?tab=inbox&id=${encodeURIComponent(record.id)}`;
  const formattedDate = formatKathmanduTimestamp(nowIso);
  let adminEmailStatus = 'disabled';
  let autoReplyStatus = 'disabled';

  const shouldAttemptQueue = providerStatus.sendingMode !== 'disabled';

  // Step 5: Queue Administrator notification email
  const adminDest = getAdminNotificationDestination(env, comm);
  if (comm.autoReply.adminNotificationsEnabled && (adminEmailRule?.enabled ?? true) && adminDest) {
    const adminTpl =
      (await commRepo.getEmailTemplate('admin_contact_notification')) ||
      DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === 'admin_contact_notification')!;
    const rendered = renderEmailTemplate(
      adminTpl,
      {
        visitor_name: name,
        visitor_email: validEmail,
        subject,
        category,
        reference_number: referenceNumber,
        submission_date: formattedDate,
        website_name: settings.siteName || 'Salikram Timalsina',
        website_url: websiteUrl,
        official_email: OFFICIAL_EMAIL_IDENTITY.email,
        message,
        admin_message_url: adminMessageUrl,
      },
      { allowMessageVariable: true, footerText: comm.autoReply.footerText, showHeader: comm.autoReply.brandHeaderEnabled }
    );

    const outStatus = shouldAttemptQueue ? 'queued' : 'blocked_by_config';
    adminEmailStatus = outStatus;
    await commRepo.enqueueEmailOutbox({
      id: `em-adm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey: `contact-admin:${record.id}`,
      messageId: record.id,
      conversationId: record.id,
      relatedEntityType: 'message',
      relatedEntityId: record.id,
      direction: 'outbound',
      folder: 'sent',
      senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
      senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
      toEmail: adminDest,
      replyTo: validEmail,
      subject: rendered.subject,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      templateKey: 'admin_contact_notification',
      triggerEvent: 'contact_admin_alert',
      providerName: providerStatus.provider,
      status: outStatus,
      failureCode: shouldAttemptQueue ? null : 'EMAIL_SENDING_DISABLED',
      errorMessage: shouldAttemptQueue ? null : 'Email sending is disabled; stored in CMS only.',
      retryEligible: false,
      attemptCount: 0,
      maxAttempts: 3,
      queuedAt: nowIso,
      isPreview: providerStatus.isDevelopmentPreview,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  // Step 6: Queue Visitor auto-acknowledgment ONLY when enabled AND supported
  const autoReplyEnabled = Boolean(comm.autoReply.contactAcknowledgmentEnabled && (autoReplyRule ? autoReplyRule.enabled : true));
  if (!autoReplyEnabled) {
    autoReplyStatus = 'disabled';
  } else if (!providerStatus.supportsArbitraryRecipients) {
    autoReplyStatus = 'unavailable_provider_restricted';
  } else {
    const baseTpl =
      (await commRepo.getEmailTemplate('contact_acknowledgment')) ||
      DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === 'contact_acknowledgment')!;
    const catOverride = comm.autoReply.categorySpecificEnabled ? comm.autoReply.categoryReplies?.[category] : undefined;
    const effectiveTpl = catOverride
      ? {
          ...baseTpl,
          subject: catOverride.subject || baseTpl.subject,
          htmlBody: catOverride.body ? `<p>${catOverride.body.replace(/\n/g, '<br/>')}</p>` : baseTpl.htmlBody,
          textBody: catOverride.body || baseTpl.textBody,
        }
      : baseTpl;

    const renderedAck = renderEmailTemplate(
      effectiveTpl,
      {
        visitor_name: name,
        visitor_email: validEmail,
        subject,
        category,
        reference_number: referenceNumber,
        submission_date: formattedDate,
        website_name: settings.siteName || 'Salikram Timalsina',
        website_url: websiteUrl,
        official_email: OFFICIAL_EMAIL_IDENTITY.email,
        // Never pass unrestricted visitor message into acknowledgment
      },
      { allowMessageVariable: false, footerText: comm.autoReply.footerText, showHeader: comm.autoReply.brandHeaderEnabled }
    );

    const outStatus = shouldAttemptQueue ? 'queued' : 'blocked_by_config';
    autoReplyStatus = outStatus;
    await commRepo.enqueueEmailOutbox({
      id: `em-ack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      idempotencyKey: `contact-ack:${record.id}`,
      messageId: record.id,
      conversationId: record.id,
      relatedEntityType: 'message',
      relatedEntityId: record.id,
      direction: 'outbound',
      folder: 'sent',
      senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
      senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
      toEmail: validEmail,
      replyTo: OFFICIAL_EMAIL_IDENTITY.email,
      subject: renderedAck.subject,
      htmlBody: renderedAck.htmlBody,
      textBody: renderedAck.textBody,
      templateKey: 'contact_acknowledgment',
      triggerEvent: 'contact_auto_reply',
      providerName: providerStatus.provider,
      status: outStatus,
      retryEligible: false,
      attemptCount: 0,
      maxAttempts: 3,
      queuedAt: nowIso,
      isPreview: providerStatus.isDevelopmentPreview,
      createdAt: nowIso,
      updatedAt: nowIso,
      headers: {
        'Auto-Submitted': 'auto-replied',
        Precedence: 'bulk',
      },
    });
  }

  // Attempt bounded immediate dispatch for just-queued items (<= 2)
  if (shouldAttemptQueue) {
    await processEmailOutboxQueue({ commRepo, env, settings, limit: 2, nowIso, customProvider });
    const refreshed = await commRepo.getMessageById(record.id);
    if (refreshed) {
      adminEmailStatus = refreshed.adminEmailStatus || adminEmailStatus;
      autoReplyStatus = refreshed.autoReplyStatus || autoReplyStatus;
    }
  } else {
    await commRepo.updateMessageExtended(record.id, {
      adminEmailStatus,
      autoReplyStatus,
      deliveryStatus: 'stored_pending_email_routing',
    });
  }

  // Step 7: Honest public response — NEVER expose private admin email or internal errors
  return {
    status: 201,
    body: {
      id: record.id,
      referenceNumber,
      deliveryStatus: shouldAttemptQueue ? 'stored_and_processed' : 'stored_pending_email_routing',
      storageStatus: 'saved',
      adminNotificationStatus: adminEmailStatus === 'preview_only' ? 'preview_only' : adminEmailStatus,
      autoReplyStatus: autoReplyStatus === 'preview_only' ? 'preview_only' : autoReplyStatus,
      message: `Thank you! Your message has been received and saved under reference ${referenceNumber}.`,
    },
  };
}

export async function sendOrDraftManualEmail(params: {
  commRepo: CommunicationRepository;
  env: EmailRuntimeEnv;
  settings: SiteSettings;
  actorEmail: string;
  action: 'draft' | 'schedule' | 'send';
  draftId?: string;
  messageId?: string;
  conversationId?: string;
  fromEmail?: string;
  toEmail: string;
  ccEmails?: string;
  bccEmails?: string;
  subject: string;
  htmlBody: string;
  textBody?: string;
  scheduledAt?: string | null;
  triggerEvent?: string;
  customProvider?: EmailProvider;
}): Promise<{ ok: boolean; error?: string; outbox?: EmailOutboxRecord; isPreview?: boolean; statusLabel?: string }> {
  const comm = mergeCommunicationSettings(params.settings.communication);
  const toValid = validateEmailAddress(params.toEmail);
  if (!toValid) return { ok: false, error: 'Please provide a valid recipient email address.' };

  const chosenFrom = params.fromEmail || comm.officialFromEmail || OFFICIAL_EMAIL_IDENTITY.email;
  const fromValid = validateSenderIdentity(chosenFrom, [
    OFFICIAL_EMAIL_IDENTITY.email,
    AUTOMATED_EMAIL_IDENTITY.email,
    comm.officialFromEmail,
    comm.automatedFromEmail,
  ]);
  if (!fromValid) {
    return { ok: false, error: 'Sender address must be an authorised domain email identity.' };
  }

  const fromName =
    fromValid === AUTOMATED_EMAIL_IDENTITY.email
      ? comm.automatedFromName || AUTOMATED_EMAIL_IDENTITY.displayName
      : comm.officialFromName || OFFICIAL_EMAIL_IDENTITY.displayName;
  const subject = sanitizeHeaderValue(params.subject, 180);
  if (!subject) return { ok: false, error: 'Please enter a subject line.' };

  const safeHtml = sanitizeRichArticleHtml(params.htmlBody || '');
  const plainText = (params.textBody && params.textBody.trim()) || safeHtmlToPlainText(safeHtml);
  const nowIso = new Date().toISOString();
  const id = params.draftId || `em-man-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const providerStatus = getEmailProviderStatus(params.env, comm);

  const isScheduled = params.action === 'schedule' && Boolean(params.scheduledAt);
  const verifiedAllowlist = new Set<string>();
  for (const d of comm.verifiedAdminOnlyDestinations || []) {
    const valid = validateEmailAddress(d);
    if (valid) verifiedAllowlist.add(valid);
  }
  const envAdmin = validateEmailAddress(params.env.ADMIN_NOTIFICATION_EMAIL);
  if (envAdmin) verifiedAllowlist.add(envAdmin);

  const restrictedToVerifiedOnly =
    providerStatus.sendingMode === 'verified_admin_only' &&
    !providerStatus.isDevelopmentPreview &&
    !verifiedAllowlist.has(toValid);

  const blockedReason =
    providerStatus.sendingMode === 'disabled'
      ? {
          code: 'EMAIL_SENDING_DISABLED',
          message: 'Outbound sending is disabled. Saved as draft fallback — use Copy Reply or Open Email App.',
        }
      : restrictedToVerifiedOnly
        ? {
            code: 'RECIPIENT_NOT_VERIFIED',
            message:
              'Email sending is restricted to verified administrator destinations only. Visitor replies require an external transactional email provider or upgraded Cloudflare Email Sending.',
          }
        : null;

  const status =
    params.action === 'draft'
      ? 'draft'
      : isScheduled
        ? 'queued'
        : blockedReason
          ? 'blocked_by_config'
          : 'queued';

  const folder = params.action === 'draft' ? 'drafts' : isScheduled ? 'scheduled' : 'sent';

  const existing = params.draftId ? await params.commRepo.getEmailOutboxById(params.draftId) : null;
  let record: EmailOutboxRecord;
  if (existing) {
    record = (await params.commRepo.updateEmailOutbox(existing.id, {
      folder,
      toEmail: toValid,
      subject,
      htmlBody: safeHtml,
      textBody: plainText,
      status,
      failureCode: status === 'blocked_by_config' ? blockedReason?.code || null : null,
      errorMessage: status === 'blocked_by_config' ? blockedReason?.message || null : null,
      retryEligible: false,
      scheduledAt: isScheduled ? params.scheduledAt || null : null,
      queuedAt: status === 'queued' ? nowIso : null,
      isPreview: providerStatus.isDevelopmentPreview,
    }))!;
  } else {
    const enq = await params.commRepo.enqueueEmailOutbox({
      id,
      messageId: params.messageId || null,
      conversationId: params.conversationId || params.messageId || id,
      relatedEntityType: params.messageId ? 'message' : 'manual_email',
      relatedEntityId: params.messageId || id,
      direction: 'outbound',
      folder,
      senderEmail: fromValid,
      senderName: fromName,
      toEmail: toValid,
      ccEmails: params.ccEmails ? params.ccEmails.split(',').map((s) => validateEmailAddress(s)).filter(Boolean).join(', ') : null,
      bccEmails: params.bccEmails ? params.bccEmails.split(',').map((s) => validateEmailAddress(s)).filter(Boolean).join(', ') : null,
      replyTo: OFFICIAL_EMAIL_IDENTITY.email,
      subject,
      htmlBody: safeHtml,
      textBody: plainText,
      templateKey: params.messageId ? 'official_manual_reply' : null,
      triggerEvent: params.triggerEvent || (params.messageId ? 'manual_reply' : 'manual_compose'),
      providerName: providerStatus.provider,
      status,
      failureCode: status === 'blocked_by_config' ? blockedReason?.code || 'EMAIL_SENDING_DISABLED' : null,
      errorMessage: status === 'blocked_by_config' ? blockedReason?.message || null : null,
      retryEligible: false,
      attemptCount: 0,
      maxAttempts: 3,
      scheduledAt: isScheduled ? params.scheduledAt || null : null,
      queuedAt: status === 'queued' ? nowIso : null,
      sentBy: params.actorEmail,
      isPreview: providerStatus.isDevelopmentPreview,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    record = enq.record;
  }

  if (params.action === 'send' && status === 'queued') {
    await processEmailOutboxQueue({
      commRepo: params.commRepo,
      env: params.env,
      settings: params.settings,
      limit: 2,
      nowIso,
      customProvider: params.customProvider,
    });
    const refreshed = await params.commRepo.getEmailOutboxById(record.id);
    if (refreshed) record = refreshed;
  }

  return {
    ok: true,
    outbox: record,
    isPreview: providerStatus.isDevelopmentPreview,
    statusLabel: providerStatus.statusLabel,
  };
}

export async function runContentPublishedAutomation(params: {
  commRepo: CommunicationRepository;
  settings: SiteSettings;
  entityType: 'article' | 'video' | 'gallery' | 'document';
  entityId: string;
  title: string;
  slug: string;
  category?: string;
  status: string;
}): Promise<{ tickerUpdated: boolean; notificationCreated: boolean; draftCreated: boolean }> {
  const { commRepo, settings, entityType, entityId, title, slug, category, status } = params;
  const ticker = mergeTickerSettings(settings.tickerConfig, settings.tickerSpeedSeconds);

  // Never announce drafts/unpublished records — hide existing auto-generated announcements instead!
  if (status !== 'published') {
    await commRepo.setAutoAnnouncementsActiveForEntity(entityType, entityId, false);
    return { tickerUpdated: false, notificationCreated: false, draftCreated: false };
  }

  if (category && ticker.excludedCategories.some((c) => c.toLowerCase() === category.toLowerCase())) {
    return { tickerUpdated: false, notificationCreated: false, draftCreated: false };
  }

  const rules = await commRepo.listAutomationRules();
  const trigger = `${entityType}_published`;
  const nowIso = new Date().toISOString();
  let tickerUpdated = false;
  let notificationCreated = false;
  let draftCreated = false;

  const pathPrefix =
    entityType === 'article' ? '/articles/' : entityType === 'video' ? '/videos/' : entityType === 'gallery' ? '/gallery/' : '/documents/';
  const labelMap = {
    article: 'New Article',
    video: 'New Video',
    gallery: 'New Gallery',
    document: 'New Document',
  };

  // Check ticker rule or tickerConfig autoInclude toggle
  const tickerRule = rules.find((r) => r.triggerEvent === trigger && r.actionType === 'create_ticker_update');
  const autoTickerEnabled =
    Boolean(tickerRule?.enabled) ||
    (entityType === 'article' && ticker.autoIncludeArticles) ||
    (entityType === 'video' && ticker.autoIncludeVideos) ||
    (entityType === 'gallery' && ticker.autoIncludeGallery) ||
    (entityType === 'document' && ticker.autoIncludeDocuments);

  if (autoTickerEnabled) {
    const existing = await commRepo.findAutoAnnouncementForEntity(entityType, entityId);
    const endsAt =
      ticker.autoExpiryDays > 0
        ? new Date(Date.now() + ticker.autoExpiryDays * 86_400_000).toISOString()
        : null;
    await commRepo.upsertAnnouncementExtended({
      id: existing?.id || `ann-auto-${entityType}-${entityId}`,
      label: labelMap[entityType],
      text: title.slice(0, 140),
      href: `${pathPrefix}${slug}`,
      pinned: existing?.pinned ?? false,
      priority: existing?.priority ?? 20,
      active: true,
      startsAt: existing?.startsAt || nowIso,
      endsAt: existing?.endsAt || endsAt,
      kind: entityType,
      placement: 'ticker',
      sourceEntityType: entityType,
      sourceEntityId: entityId,
      autoGenerated: true,
      createdAt: existing?.createdAt || nowIso,
    });
    tickerUpdated = true;
    if (tickerRule) {
      await commRepo.recordAutomationExecution({
        id: `aex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ruleId: tickerRule.id,
        triggerEvent: trigger,
        entityKey: `${entityType}:${entityId}`,
        idempotencyKey: `ticker:${entityType}:${entityId}`,
        status: 'ok',
        detail: `Synced latest update for "${title}"`,
        executedAt: nowIso,
      });
    }
  }

  // Notification rule
  const notifRule = rules.find((r) => r.triggerEvent === trigger && r.actionType === 'create_notification');
  if (notifRule?.enabled && entityType === 'article') {
    await commRepo.createAdminNotification({
      category: 'article_published',
      severity: 'success',
      title: `Article published: ${title}`,
      message: `Live at /articles/${slug}`,
      entityType: 'article',
      entityId,
      targetModule: 'articles',
      targetTab: 'published',
      dedupeKey: `art-pub-${entityId}`,
    });
    notificationCreated = true;
  }

  // Newsletter draft rule (idempotent — never sends automatically!)
  const nlRule = rules.find((r) => r.triggerEvent === trigger && r.actionType === 'create_newsletter_draft');
  if (nlRule?.enabled && entityType === 'article') {
    const inserted = await commRepo.recordAutomationExecution({
      id: `aex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ruleId: nlRule.id,
      triggerEvent: trigger,
      entityKey: `${entityType}:${entityId}`,
      idempotencyKey: `nl-draft:${entityType}:${entityId}`,
      status: 'ok',
      detail: `Created newsletter draft for "${title}"`,
      executedAt: nowIso,
    });
    if (inserted) {
      await commRepo.upsertNewsletterCampaignExtended({
        id: `camp-auto-${entityId}`,
        campaignName: `New Article: ${title}`,
        subject: `New Article: ${title}`,
        groupName: 'General',
        bodyHtml: `<p>A new article has just been published:</p><h2>${title.replace(/[<>&]/g, '')}</h2><p><a href="https://${settings.domain || 'salikramtimalsina.com.np'}/articles/${slug}">Read the full article →</a></p>`,
        status: 'draft',
        recipientCount: 0,
        sentAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      draftCreated = true;
    }
  }

  return { tickerUpdated, notificationCreated, draftCreated };
}

export async function handleInboundEmailWorker(params: {
  commRepo: CommunicationRepository;
  message: {
    from: string;
    to: string;
    headers?: { get(name: string): string | null };
    rawSize?: number;
    raw?: ReadableStream<Uint8Array>;
    forward?: (rcptTo: string) => Promise<void>;
    setReject?: (reason: string) => void;
  };
  forwardDestination?: string;
}): Promise<{ stored: boolean; forwarded: boolean; skippedLoop: boolean }> {
  const { commRepo, message, forwardDestination } = params;
  const fromEmail = validateEmailAddress(message.from);
  const toEmail = validateEmailAddress(message.to);
  if (!fromEmail || !toEmail) {
    return { stored: false, forwarded: false, skippedLoop: false };
  }

  // Prevent automatic reply loops
  const autoSubmitted = message.headers?.get('Auto-Submitted') || '';
  const precedence = message.headers?.get('Precedence') || '';
  const xLoop = message.headers?.get('X-Loop') || '';
  const skippedLoop =
    (autoSubmitted && autoSubmitted !== 'no') || /bulk|junk|list/i.test(precedence) || Boolean(xLoop);

  const subject = sanitizeHeaderValue(message.headers?.get('Subject') || '(No subject)', 180);
  const msgIdHeader = sanitizeHeaderValue(message.headers?.get('Message-ID') || '', 160);
  const idempotencyKey = msgIdHeader ? `inbound:${msgIdHeader}` : '';

  if (idempotencyKey) {
    const existing = await commRepo.getMessageByIdempotencyKey(idempotencyKey);
    if (existing) {
      return { stored: false, forwarded: false, skippedLoop };
    }
  }

  // Bounded safe read (max 100KB raw text preview; never executes HTML/scripts)
  let rawPreview = '';
  if (message.raw && typeof message.raw.getReader === 'function') {
    const reader = message.raw.getReader();
    const decoder = new TextDecoder();
    let total = 0;
    while (total < 100_000) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      rawPreview += decoder.decode(value, { stream: true });
      total += value.byteLength;
    }
    reader.releaseLock();
  }
  const safeBody = safeHtmlToPlainText(rawPreview).slice(0, 4000) || '(Inbound domain email — open forwarded inbox for full attachments.)';
  const nowIso = new Date().toISOString();
  const id = `inb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const ref = generateContactReferenceNumber(nowIso, id.slice(-4).toUpperCase());

  await commRepo.createMessageExtended({
    id,
    senderName: fromEmail.split('@')[0],
    senderEmail: fromEmail,
    subject,
    category: 'Inbound Domain Email',
    body: safeBody,
    status: 'unread',
    deliveryStatus: 'received_inbound',
    referenceNumber: ref,
    folder: 'inbox',
    starred: false,
    idempotencyKey: idempotencyKey || null,
    conversationId: id,
    source: 'inbound_email',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await commRepo.createAdminNotification({
    category: 'contact_message',
    severity: 'info',
    title: `Inbound email to ${toEmail}`,
    message: `${fromEmail}: ${subject}`,
    entityType: 'message',
    entityId: id,
    targetModule: 'messages',
    targetTab: 'inbox',
    dedupeKey: `inbound-notif-${id}`,
  });

  let forwarded = false;
  if (forwardDestination && validateEmailAddress(forwardDestination) && typeof message.forward === 'function') {
    try {
      await message.forward(forwardDestination);
      forwarded = true;
    } catch {
      forwarded = false;
    }
  }
  return { stored: true, forwarded, skippedLoop };
}

export const NEWSLETTER_DELIVERY_DISABLED_MESSAGE =
  'Email delivery is not configured. Confirmation has not been sent.';

export async function sendNewsletterConfirmationEmail(params: {
  commRepo: CommunicationRepository;
  env: EmailRuntimeEnv;
  settings: SiteSettings;
  subscriber: SubscriberRecord;
  actorEmail?: string;
  triggerEvent?: string;
  customProvider?: EmailProvider;
}): Promise<{
  queued: boolean;
  delivered: boolean;
  isPreview: boolean;
  emailStatus: string;
  message: string;
  outbox?: EmailOutboxRecord;
}> {
  const { commRepo, env, settings, subscriber, customProvider } = params;
  if (subscriber.status !== 'pending') {
    return {
      queued: false,
      delivered: false,
      isPreview: false,
      emailStatus: 'skipped_not_pending',
      message: `Subscriber status is "${subscriber.status}". Confirmation emails are only sent for pending subscriptions.`,
    };
  }
  const toEmail = validateEmailAddress(subscriber.email);
  if (!toEmail || !subscriber.confirmationToken) {
    return {
      queued: false,
      delivered: false,
      isPreview: false,
      emailStatus: 'invalid_subscriber',
      message: 'Subscriber email or confirmation token is missing.',
    };
  }

  const comm = mergeCommunicationSettings(settings.communication);
  const providerStatus = getEmailProviderStatus(env, comm);
  const domain = settings.domain || 'salikramtimalsina.com.np';
  const websiteUrl = `https://${domain}`;
  const confirmationUrl = `${websiteUrl}/newsletter/confirm?token=${encodeURIComponent(subscriber.confirmationToken)}`;
  const unsubscribeUrl = subscriber.unsubscribeToken
    ? `${websiteUrl}/newsletter/unsubscribe?token=${encodeURIComponent(subscriber.unsubscribeToken)}`
    : `${websiteUrl}/newsletter/unsubscribe`;
  const expiryHours = comm.newsletterConfirmationExpiryHours || 48;

  const tpl =
    (await commRepo.getEmailTemplate('newsletter_confirmation')) ||
    DEFAULT_EMAIL_TEMPLATES.find((t) => t.key === 'newsletter_confirmation')!;
  const rendered = renderEmailTemplate(
    tpl,
    {
      subscriber_name: subscriber.name || 'Reader',
      visitor_name: subscriber.name || 'Reader',
      subscriber_email: toEmail,
      confirmation_url: confirmationUrl,
      confirm_url: confirmationUrl,
      unsubscribe_url: unsubscribeUrl,
      expiry_hours: String(expiryHours),
      website_name: settings.siteName || 'Salikram Timalsina',
      website_url: websiteUrl,
      official_email: OFFICIAL_EMAIL_IDENTITY.email,
    },
    { allowMessageVariable: false, footerText: comm.autoReply.footerText, showHeader: comm.autoReply.brandHeaderEnabled }
  );

  const nowIso = new Date().toISOString();
  const outboxId = `em-nlc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const disabledOrUnconfigured =
    providerStatus.sendingMode === 'disabled' ||
    (!providerStatus.isDevelopmentPreview && providerStatus.statusLabel === 'Not Configured');
  const restrictedMode =
    !disabledOrUnconfigured &&
    !providerStatus.isDevelopmentPreview &&
    !providerStatus.supportsArbitraryRecipients;

  if (disabledOrUnconfigured || restrictedMode) {
    const failureCode = disabledOrUnconfigured ? 'EMAIL_SENDING_DISABLED' : 'RECIPIENT_NOT_VERIFIED';
    const message = disabledOrUnconfigured
      ? NEWSLETTER_DELIVERY_DISABLED_MESSAGE
      : 'Email delivery is restricted to verified administrator destinations only. Confirmation has not been sent.';
    const enq = await commRepo.enqueueEmailOutbox({
      id: outboxId,
      relatedEntityType: 'newsletter_subscriber',
      relatedEntityId: subscriber.id,
      direction: 'outbound',
      folder: 'sent',
      senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
      senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
      toEmail,
      replyTo: OFFICIAL_EMAIL_IDENTITY.email,
      subject: rendered.subject,
      htmlBody: rendered.htmlBody,
      textBody: rendered.textBody,
      templateKey: 'newsletter_confirmation',
      triggerEvent: params.triggerEvent || 'newsletter_confirmation',
      providerName: providerStatus.provider,
      status: 'blocked_by_config',
      failureCode,
      errorMessage: message,
      retryEligible: false,
      attemptCount: 0,
      maxAttempts: 3,
      queuedAt: nowIso,
      sentBy: params.actorEmail || 'system',
      isPreview: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return {
      queued: false,
      delivered: false,
      isPreview: false,
      emailStatus: 'blocked_by_config',
      message,
      outbox: enq.record,
    };
  }

  const enq = await commRepo.enqueueEmailOutbox({
    id: outboxId,
    relatedEntityType: 'newsletter_subscriber',
    relatedEntityId: subscriber.id,
    direction: 'outbound',
    folder: 'sent',
    senderEmail: AUTOMATED_EMAIL_IDENTITY.email,
    senderName: AUTOMATED_EMAIL_IDENTITY.displayName,
    toEmail,
    replyTo: OFFICIAL_EMAIL_IDENTITY.email,
    subject: rendered.subject,
    htmlBody: rendered.htmlBody,
    textBody: rendered.textBody,
    templateKey: 'newsletter_confirmation',
    triggerEvent: params.triggerEvent || 'newsletter_confirmation',
    providerName: providerStatus.provider,
    status: 'queued',
    retryEligible: false,
    attemptCount: 0,
    maxAttempts: 3,
    queuedAt: nowIso,
    sentBy: params.actorEmail || 'system',
    isPreview: providerStatus.isDevelopmentPreview,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await processEmailOutboxQueue({
    commRepo,
    env,
    settings,
    limit: 2,
    nowIso,
    customProvider,
  });
  const refreshed = (await commRepo.getEmailOutboxById(enq.record.id)) || enq.record;
  const delivered = refreshed.status === 'accepted' || refreshed.status === 'delivered';
  const isPreview = Boolean(refreshed.isPreview);

  return {
    queued: true,
    delivered,
    isPreview,
    emailStatus: isPreview && delivered ? 'preview_only' : refreshed.status,
    message: isPreview
      ? 'Confirmation email captured in Development Preview (no real email sent).'
      : delivered
        ? 'Confirmation email has been sent. Please check your inbox to verify your subscription.'
        : refreshed.errorMessage || NEWSLETTER_DELIVERY_DISABLED_MESSAGE,
    outbox: refreshed,
  };
}

export async function handlePublicNewsletterSubscription(params: {
  commRepo: CommunicationRepository;
  repo: CmsRepository;
  env: EmailRuntimeEnv;
  body: Record<string, unknown>;
  customProvider?: EmailProvider;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { commRepo, repo, env, body, customProvider } = params;
  const email = validateEmailAddress(String(body.email || ''));
  if (!email) {
    return { status: 400, body: { error: 'Please enter a valid email address.' } };
  }
  const name = sanitizeHeaderValue(String(body.name || ''), 100) || undefined;
  const groupName = sanitizeHeaderValue(String(body.groupName || 'General'), 60) || 'General';

  const settings = await repo.getSiteSettings();
  const comm = mergeCommunicationSettings(settings.communication);
  const expiryHours = comm.newsletterConfirmationExpiryHours || 48;
  const expiresAtIso = new Date(Date.now() + expiryHours * 3_600_000).toISOString();

  const result = await commRepo.subscribeDoubleOptIn({
    email,
    name,
    groupName,
    source: 'website_form',
    requireDoubleOptIn: comm.newsletterDoubleOptIn,
    confirmationToken: generateSecureToken(24),
    unsubscribeToken: generateSecureToken(24),
    confirmationExpiresAt: expiresAtIso,
  });

  if (result.status === 'duplicate') {
    if (result.subscriber.status === 'pending' && comm.newsletterDoubleOptIn) {
      // Allow rate-limited replacement confirmation email (max 1 per 5 minutes)
      const rl = await commRepo.checkAndIncrementRateLimit(`nl_resend:${email}`, 1, 5);
      if (!rl.allowed) {
        return {
          status: 200,
          body: {
            status: 'duplicate',
            subscriptionStatus: 'pending',
            message: 'A confirmation link was already requested recently. Please check your inbox or try again in a few minutes.',
          },
        };
      }
      const renewed = await commRepo.issueNewConfirmationToken(
        result.subscriber.id,
        generateSecureToken(24),
        expiresAtIso,
        generateSecureToken(24),
        'replacement_request'
      );
      if (renewed) {
        const dispatch = await sendNewsletterConfirmationEmail({
          commRepo,
          env,
          settings,
          subscriber: renewed,
          triggerEvent: 'newsletter_confirmation_resend',
          customProvider,
        });
        return {
          status: 200,
          body: {
            status: 'pending_confirmation',
            subscriptionStatus: 'pending',
            emailStatus: dispatch.emailStatus,
            confirmationSent: dispatch.delivered && !dispatch.isPreview,
            message: dispatch.delivered
              ? dispatch.isPreview
                ? 'Your subscription is still pending confirmation (confirmation email captured in preview).'
                : 'A fresh confirmation email has been sent. Please check your inbox.'
              : 'Your subscription is saved as pending confirmation. Email delivery is currently unavailable, so a confirmation email could not be sent yet.',
          },
        };
      }
    }
    return {
      status: 200,
      body: { status: 'duplicate', subscriptionStatus: result.subscriber.status, message: 'You are already subscribed to updates.' },
    };
  }

  await commRepo.createAdminNotification({
    category: 'newsletter_subscriber',
    severity: 'info',
    title: 'New newsletter subscriber',
    message: `${result.subscriber.email} (${result.subscriber.status})`,
    entityType: 'subscriber',
    entityId: result.subscriber.id,
    targetModule: 'newsletter',
    targetTab: result.subscriber.status === 'pending' ? 'pending' : 'active',
    dedupeKey: `nl-sub-${result.subscriber.id}-${result.status}`,
  });

  if (result.subscriber.status === 'pending' && comm.newsletterDoubleOptIn) {
    const dispatch = await sendNewsletterConfirmationEmail({
      commRepo,
      env,
      settings,
      subscriber: result.subscriber,
      triggerEvent: 'newsletter_confirmation',
      customProvider,
    });
    return {
      status: 201,
      body: {
        status: 'created',
        subscriptionStatus: 'pending',
        emailStatus: dispatch.emailStatus,
        confirmationSent: dispatch.delivered && !dispatch.isPreview,
        message: dispatch.delivered
          ? dispatch.isPreview
            ? 'Thank you! Your subscription is pending confirmation (confirmation email captured in preview).'
            : 'Thank you! Please check your email and click the confirmation button to verify your subscription.'
          : 'Thank you! Your subscription request has been saved as pending confirmation. Automated email delivery is not currently configured, so confirmation has not been sent yet.',
      },
    };
  }

  return {
    status: 201,
    body: {
      status: 'created',
      subscriptionStatus: result.subscriber.status,
      message: 'Thank you for subscribing! Your consent has been recorded.',
    },
  };
}

