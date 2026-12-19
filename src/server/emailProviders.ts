import {
  AUTOMATED_EMAIL_IDENTITY,
  OFFICIAL_EMAIL_IDENTITY,
  sanitizeHeaderValue,
  validateEmailAddress,
  validateSenderIdentity,
  type CommunicationSettings,
  type EmailDeliveryStatus,
  type EmailProviderName,
  type EmailProviderStatusInfo,
  type EmailProviderStatusLabel,
  type EmailSendingMode,
} from '../shared/communication';

export interface SendEmailPayload {
  id: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  ccEmails?: string[];
  bccEmails?: string[];
  replyTo?: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  headers?: Record<string, string>;
  isBulkNewsletter?: boolean;
}

export interface SendEmailResult {
  ok: boolean;
  providerName: EmailProviderName;
  providerMessageId?: string | null;
  status: EmailDeliveryStatus;
  acceptedAt?: string | null;
  failureCode?: string | null;
  errorMessage?: string | null;
  retryEligible: boolean;
  isPreview: boolean;
}

export interface EmailProvider {
  readonly name: EmailProviderName;
  readonly supportsArbitraryRecipients: boolean;
  send(payload: SendEmailPayload): Promise<SendEmailResult>;
}

export interface CloudflareEmailBindingLike {
  send(message: unknown): Promise<unknown>;
}

export interface EmailRuntimeEnv {
  EMAIL?: CloudflareEmailBindingLike;
  EMAIL_PROVIDER?: string;
  EMAIL_SENDING_MODE?: string;
  CONTACT_RECIPIENT_EMAIL?: string;
  AUTOMATED_EMAIL_FROM?: string;
  OFFICIAL_EMAIL_FROM?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
  EMAIL_REPLY_TO?: string;
  EXTERNAL_EMAIL_API_KEY?: string;
  EXTERNAL_EMAIL_ENDPOINT?: string;
  NEWSLETTER_PROVIDER_API_KEY?: string;
  isProduction?: boolean;
}

function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  // Use btoa when available (Cloudflare Workers & modern Node 16+)
  const b64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  // Wrap at 76 chars per RFC 2045
  return b64.match(/.{1,76}/g)?.join('\r\n') || '';
}

function encodeMimeWord(text: string): string {
  const clean = sanitizeHeaderValue(text, 200);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const b64 = encodeBase64Utf8(clean).replace(/\r\n/g, '');
  return `=?UTF-8?B?${b64}?=`;
}

export function buildRawMimeMessage(payload: SendEmailPayload, messageIdHeader: string): string {
  const boundary = `=_st_${payload.id.replace(/[^a-zA-Z0-9]/g, '')}_${Date.now().toString(36)}`;
  const fromName = encodeMimeWord(payload.fromName || 'Salikram Timalsina');
  const fromEmail = sanitizeHeaderValue(payload.fromEmail, 254);
  const toEmail = sanitizeHeaderValue(payload.toEmail, 254);
  const replyTo = payload.replyTo ? sanitizeHeaderValue(payload.replyTo, 254) : '';
  const subject = encodeMimeWord(payload.subject);

  const lines: string[] = [
    `From: "${fromName.replace(/"/g, '')}" <${fromEmail}>`,
    `To: <${toEmail}>`,
  ];
  if (payload.ccEmails?.length) {
    lines.push(`Cc: ${payload.ccEmails.map((e) => `<${sanitizeHeaderValue(e, 254)}>`).join(', ')}`);
  }
  if (replyTo) {
    lines.push(`Reply-To: <${replyTo}>`);
  }
  lines.push(`Subject: ${subject}`);
  lines.push(`Date: ${new Date().toUTCString()}`);
  lines.push(`Message-ID: <${sanitizeHeaderValue(messageIdHeader, 160)}>`);
  lines.push('MIME-Version: 1.0');

  if (payload.headers) {
    for (const [k, v] of Object.entries(payload.headers)) {
      const safeKey = k.replace(/[^A-Za-z0-9-]/g, '');
      if (!safeKey || /^(from|to|cc|bcc|subject|date|message-id|mime-version|content-type)$/i.test(safeKey)) {
        continue;
      }
      lines.push(`${safeKey}: ${sanitizeHeaderValue(v, 300)}`);
    }
  }

  lines.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  lines.push('');
  lines.push(`--${boundary}`);
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: base64');
  lines.push('');
  lines.push(encodeBase64Utf8(payload.textBody || ''));
  lines.push('');
  lines.push(`--${boundary}`);
  lines.push('Content-Type: text/html; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: base64');
  lines.push('');
  lines.push(encodeBase64Utf8(payload.htmlBody || ''));
  lines.push('');
  lines.push(`--${boundary}--`);
  lines.push('');

  return lines.join('\r\n');
}

export class DisabledEmailProvider implements EmailProvider {
  readonly name: EmailProviderName = 'disabled';
  readonly supportsArbitraryRecipients = false;

  async send(_payload: SendEmailPayload): Promise<SendEmailResult> {
    return {
      ok: false,
      providerName: 'disabled',
      status: 'blocked_by_config',
      failureCode: 'EMAIL_SENDING_DISABLED',
      errorMessage: 'Outbound email sending is disabled in configuration. Message preserved in CMS.',
      retryEligible: false,
      isPreview: false,
    };
  }
}

export class DevelopmentPreviewEmailProvider implements EmailProvider {
  readonly name: EmailProviderName = 'development_preview';
  readonly supportsArbitraryRecipients = true;

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    const validTo = validateEmailAddress(payload.toEmail);
    if (!validTo) {
      return {
        ok: false,
        providerName: 'development_preview',
        status: 'failed',
        failureCode: 'INVALID_RECIPIENT',
        errorMessage: 'Invalid recipient email address.',
        retryEligible: false,
        isPreview: true,
      };
    }
    return {
      ok: true,
      providerName: 'development_preview',
      providerMessageId: `preview-${payload.id}`,
      status: 'accepted',
      acceptedAt: new Date().toISOString(),
      failureCode: null,
      errorMessage: 'PREVIEW ONLY — NO REAL EMAIL SENT',
      retryEligible: false,
      isPreview: true,
    };
  }
}

export class CloudflareEmailProvider implements EmailProvider {
  readonly name: EmailProviderName = 'cloudflare_email';
  readonly supportsArbitraryRecipients: boolean;
  private binding?: CloudflareEmailBindingLike;
  private allowedDestinations: Set<string>;
  private allowedSenders: string[];
  private messageFactory?: (from: string, to: string, raw: string) => unknown;

  constructor(opts: {
    binding?: CloudflareEmailBindingLike;
    supportsArbitraryRecipients: boolean;
    allowedDestinations?: string[];
    allowedSenders?: string[];
    messageFactory?: (from: string, to: string, raw: string) => unknown;
  }) {
    this.binding = opts.binding;
    this.supportsArbitraryRecipients = opts.supportsArbitraryRecipients;
    this.allowedDestinations = new Set((opts.allowedDestinations || []).map((e) => e.trim().toLowerCase()).filter(Boolean));
    this.allowedSenders = opts.allowedSenders || [OFFICIAL_EMAIL_IDENTITY.email, AUTOMATED_EMAIL_IDENTITY.email];
    this.messageFactory = opts.messageFactory;
  }

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    if (!this.binding || typeof this.binding.send !== 'function') {
      return {
        ok: false,
        providerName: 'cloudflare_email',
        status: 'blocked_by_config',
        failureCode: 'BINDING_MISSING',
        errorMessage: 'Cloudflare EMAIL binding is not available in this runtime.',
        retryEligible: false,
        isPreview: false,
      };
    }

    const validFrom = validateSenderIdentity(payload.fromEmail, this.allowedSenders);
    if (!validFrom) {
      return {
        ok: false,
        providerName: 'cloudflare_email',
        status: 'blocked_by_config',
        failureCode: 'UNAUTHORISED_SENDER',
        errorMessage: 'Sender identity is not an authorised domain address.',
        retryEligible: false,
        isPreview: false,
      };
    }

    const validTo = validateEmailAddress(payload.toEmail);
    if (!validTo) {
      return {
        ok: false,
        providerName: 'cloudflare_email',
        status: 'failed',
        failureCode: 'INVALID_RECIPIENT',
        errorMessage: 'Recipient email address is invalid.',
        retryEligible: false,
        isPreview: false,
      };
    }

    if (payload.isBulkNewsletter) {
      return {
        ok: false,
        providerName: 'cloudflare_email',
        status: 'blocked_by_config',
        failureCode: 'BULK_NOT_SUPPORTED',
        errorMessage: 'Bulk newsletter campaigns must use a dedicated newsletter provider.',
        retryEligible: false,
        isPreview: false,
      };
    }

    if (!this.supportsArbitraryRecipients && this.allowedDestinations.size > 0 && !this.allowedDestinations.has(validTo)) {
      return {
        ok: false,
        providerName: 'cloudflare_email',
        status: 'blocked_by_config',
        failureCode: 'RECIPIENT_NOT_VERIFIED',
        errorMessage: 'Sending mode restricts delivery to verified administrator destinations only.',
        retryEligible: false,
        isPreview: false,
      };
    }

    const domain = validFrom.split('@')[1] || 'salikramtimalsina.com.np';
    const msgId = `${payload.id}@${domain}`;
    const rawMime = buildRawMimeMessage({ ...payload, fromEmail: validFrom, toEmail: validTo }, msgId);

    try {
      let msgObject: unknown;
      if (this.messageFactory) {
        msgObject = this.messageFactory(validFrom, validTo, rawMime);
      } else {
        try {
          // Dynamically import native cloudflare:email only inside Cloudflare Workers runtime
          const modName = 'cloudflare:email';
          const cfEmail = (await import(/* @vite-ignore */ modName)) as {
            EmailMessage?: new (from: string, to: string, raw: string) => unknown;
          };
          if (cfEmail?.EmailMessage) {
            msgObject = new cfEmail.EmailMessage(validFrom, validTo, rawMime);
          } else {
            msgObject = { from: validFrom, to: validTo, raw: rawMime };
          }
        } catch {
          msgObject = { from: validFrom, to: validTo, raw: rawMime };
        }
      }

      const sendResult = await this.binding.send(msgObject);
      const providerMsgId =
        sendResult && typeof sendResult === 'object' && 'messageId' in sendResult
          ? String((sendResult as { messageId?: string }).messageId || msgId)
          : msgId;

      return {
        ok: true,
        providerName: 'cloudflare_email',
        providerMessageId: providerMsgId,
        status: 'accepted',
        acceptedAt: new Date().toISOString(),
        failureCode: null,
        errorMessage: null,
        retryEligible: false,
        isPreview: false,
      };
    } catch (err) {
      const msg = (err as Error)?.message || 'Cloudflare Email Sending failed.';
      const restricted = /not verified|destination|allowed|restricted|forbidden/i.test(msg);
      return {
        ok: false,
        providerName: 'cloudflare_email',
        status: restricted ? 'blocked_by_config' : 'failed',
        failureCode: restricted ? 'DESTINATION_RESTRICTED' : 'SEND_ERROR',
        errorMessage: msg.slice(0, 300),
        retryEligible: !restricted,
        isPreview: false,
      };
    }
  }
}

export class ExternalTransactionalProvider implements EmailProvider {
  readonly name: EmailProviderName = 'external_transactional';
  readonly supportsArbitraryRecipients = true;
  private apiKey?: string;
  private endpoint?: string;

  constructor(opts: { apiKey?: string; endpoint?: string }) {
    this.apiKey = opts.apiKey?.trim();
    this.endpoint = opts.endpoint?.trim();
  }

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    if (!this.apiKey || !this.endpoint) {
      return {
        ok: false,
        providerName: 'external_transactional',
        status: 'blocked_by_config',
        failureCode: 'EXTERNAL_CREDENTIALS_MISSING',
        errorMessage: 'External transactional email secrets are not configured in the Worker environment.',
        retryEligible: false,
        isPreview: false,
      };
    }
    const validTo = validateEmailAddress(payload.toEmail);
    const validFrom = validateSenderIdentity(payload.fromEmail);
    if (!validTo || !validFrom) {
      return {
        ok: false,
        providerName: 'external_transactional',
        status: 'failed',
        failureCode: 'INVALID_ADDRESS',
        errorMessage: 'Invalid sender or recipient address.',
        retryEligible: false,
        isPreview: false,
      };
    }
    // Note: Only invokes configured HTTPS endpoint (never arbitrary user-supplied URLs)
    if (!this.endpoint.startsWith('https://')) {
      return {
        ok: false,
        providerName: 'external_transactional',
        status: 'blocked_by_config',
        failureCode: 'INSECURE_ENDPOINT',
        errorMessage: 'External provider endpoint must use HTTPS.',
        retryEligible: false,
        isPreview: false,
      };
    }
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          from: `${payload.fromName} <${validFrom}>`,
          to: [validTo],
          reply_to: payload.replyTo || OFFICIAL_EMAIL_IDENTITY.email,
          subject: sanitizeHeaderValue(payload.subject, 180),
          html: payload.htmlBody,
          text: payload.textBody,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          providerName: 'external_transactional',
          status: 'failed',
          failureCode: `HTTP_${res.status}`,
          errorMessage: `External provider rejected email (${res.status}).`,
          retryEligible: res.status >= 500 || res.status === 429,
          isPreview: false,
        };
      }
      const data = (await res.json().catch(() => ({}))) as { id?: string; messageId?: string };
      return {
        ok: true,
        providerName: 'external_transactional',
        providerMessageId: data.id || data.messageId || `ext-${payload.id}`,
        status: 'accepted',
        acceptedAt: new Date().toISOString(),
        failureCode: null,
        errorMessage: null,
        retryEligible: false,
        isPreview: false,
      };
    } catch (err) {
      return {
        ok: false,
        providerName: 'external_transactional',
        status: 'failed',
        failureCode: 'NETWORK_ERROR',
        errorMessage: ((err as Error)?.message || 'Network error sending email.').slice(0, 260),
        retryEligible: true,
        isPreview: false,
      };
    }
  }
}

export function resolveEffectiveSendingMode(env: EmailRuntimeEnv, comm: CommunicationSettings): EmailSendingMode {
  const envMode = (env.EMAIL_SENDING_MODE || '').trim().toLowerCase() as EmailSendingMode;
  const isProd = env.isProduction !== false;

  // Never allow development_preview in production
  if (isProd && (comm.sendingMode === 'development_preview' || envMode === 'development_preview')) {
    return 'disabled';
  }
  const validModes: EmailSendingMode[] = [
    'disabled',
    'development_preview',
    'verified_admin_only',
    'transactional_enabled',
    'external_provider_enabled',
  ];
  if (envMode && validModes.includes(envMode) && envMode !== 'disabled') {
    return envMode;
  }
  if (comm.sendingMode && validModes.includes(comm.sendingMode)) {
    return comm.sendingMode;
  }
  return isProd ? 'disabled' : 'development_preview';
}

export function resolveEmailProvider(
  env: EmailRuntimeEnv,
  comm: CommunicationSettings,
  customMockProvider?: EmailProvider
): EmailProvider {
  if (customMockProvider) return customMockProvider;

  const isProd = env.isProduction !== false;
  const mode = resolveEffectiveSendingMode(env, comm);
  if (mode === 'disabled') {
    return new DisabledEmailProvider();
  }
  if (mode === 'development_preview' && !isProd) {
    return new DevelopmentPreviewEmailProvider();
  }
  if (mode === 'external_provider_enabled') {
    return new ExternalTransactionalProvider({
      apiKey: env.EXTERNAL_EMAIL_API_KEY,
      endpoint: env.EXTERNAL_EMAIL_ENDPOINT,
    });
  }

  const verifiedAdminSet = new Set<string>(comm.verifiedAdminOnlyDestinations || []);
  const envAdminDest = validateEmailAddress(env.ADMIN_NOTIFICATION_EMAIL);
  if (envAdminDest) verifiedAdminSet.add(envAdminDest);

  return new CloudflareEmailProvider({
    binding: env.EMAIL,
    supportsArbitraryRecipients: mode === 'transactional_enabled',
    allowedDestinations: Array.from(verifiedAdminSet),
    allowedSenders: [
      OFFICIAL_EMAIL_IDENTITY.email,
      AUTOMATED_EMAIL_IDENTITY.email,
      ...(env.OFFICIAL_EMAIL_FROM ? [env.OFFICIAL_EMAIL_FROM] : []),
      ...(env.AUTOMATED_EMAIL_FROM ? [env.AUTOMATED_EMAIL_FROM] : []),
    ],
  });
}

export function getAdminNotificationDestination(env: EmailRuntimeEnv, comm: CommunicationSettings): string | null {
  const fromEnv = validateEmailAddress(env.ADMIN_NOTIFICATION_EMAIL);
  if (fromEnv) return fromEnv;
  if (comm.verifiedAdminOnlyDestinations.length > 0) {
    return validateEmailAddress(comm.verifiedAdminOnlyDestinations[0]);
  }
  return validateEmailAddress(env.CONTACT_RECIPIENT_EMAIL || OFFICIAL_EMAIL_IDENTITY.email);
}

export function getEmailProviderStatus(env: EmailRuntimeEnv, comm: CommunicationSettings): EmailProviderStatusInfo {
  const isProd = env.isProduction !== false;
  const mode = resolveEffectiveSendingMode(env, comm);
  const cfBindingPresent = Boolean(env.EMAIL && typeof env.EMAIL.send === 'function');
  const adminDestConfigured = Boolean(validateEmailAddress(env.ADMIN_NOTIFICATION_EMAIL) || comm.verifiedAdminOnlyDestinations.length > 0);
  const externalConfigured = Boolean(env.EXTERNAL_EMAIL_API_KEY && env.EXTERNAL_EMAIL_ENDPOINT);
  const newsletterConfigured = Boolean(env.NEWSLETTER_PROVIDER_API_KEY || comm.newsletterBulkProviderConfigured);

  let statusLabel: EmailProviderStatusLabel = 'Disabled';
  let provider: EmailProviderName = 'disabled';
  let supportsArbitraryRecipients = false;
  let message = 'Outbound email sending is currently disabled. All messages are safely saved in D1.';

  if (mode === 'development_preview' && !isProd) {
    statusLabel = 'Development Preview';
    provider = 'development_preview';
    supportsArbitraryRecipients = true;
    message = 'PREVIEW ONLY — Emails are captured locally in the preview outbox. No real emails are sent.';
  } else if (mode === 'verified_admin_only') {
    provider = 'cloudflare_email';
    supportsArbitraryRecipients = false;
    statusLabel = cfBindingPresent ? 'Administrator Only' : 'Not Configured';
    message = cfBindingPresent
      ? 'Cloudflare Email Sending is restricted to verified administrator destinations only. Visitor acknowledgments stay disabled.'
      : 'Cloudflare EMAIL binding is missing in this environment.';
  } else if (mode === 'transactional_enabled') {
    provider = 'cloudflare_email';
    supportsArbitraryRecipients = cfBindingPresent;
    statusLabel = cfBindingPresent ? 'Configured' : 'Not Configured';
    message = cfBindingPresent
      ? 'Cloudflare native Email Sending binding detected for transactional correspondence.'
      : 'Configure [[send_email]] binding in Cloudflare Workers to enable transactional sending.';
  } else if (mode === 'external_provider_enabled') {
    provider = 'external_transactional';
    supportsArbitraryRecipients = externalConfigured;
    statusLabel = externalConfigured ? 'External Sending Available' : 'Not Configured';
    message = externalConfigured
      ? 'External transactional email provider is configured via server-side secrets.'
      : 'Add EXTERNAL_EMAIL_API_KEY and EXTERNAL_EMAIL_ENDPOINT Worker secrets to enable external sending.';
  }

  return {
    provider,
    sendingMode: mode,
    statusLabel,
    cfEmailBindingPresent: cfBindingPresent,
    cfRoutingDocumented: true,
    adminDestinationConfigured: adminDestConfigured,
    supportsArbitraryRecipients,
    externalProviderConfigured: externalConfigured,
    newsletterProviderConfigured: newsletterConfigured,
    inboundWorkerAvailable: true,
    isDevelopmentPreview: mode === 'development_preview' && !isProd,
    officialIdentity: OFFICIAL_EMAIL_IDENTITY,
    automatedIdentity: AUTOMATED_EMAIL_IDENTITY,
    replyTo: env.EMAIL_REPLY_TO || OFFICIAL_EMAIL_IDENTITY.email,
    lastCheckedAt: new Date().toISOString(),
    message,
    freePlanNote:
      'On Cloudflare Workers Free plan, native send_email can only deliver to verified destination addresses. Arbitrary visitor auto-replies require upgrading Email Sending or configuring an external transactional provider.',
  };
}
