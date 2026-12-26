// Phase 3 — Unified Communication, Email Identities, Templates, Notifications,
// Moving Ticker, Notice Banners, Popup Announcements, Newsletter & Automation Logic.
// Pure shared helpers runnable identically in Cloudflare Workers, Node/Express, and React.

import { SALIKRAM_ASSET_URLS, isLegacyTemplateAssetUrl } from './salikramTemplateAssets';

export type EmailSendingMode =
  | 'disabled'
  | 'development_preview'
  | 'verified_admin_only'
  | 'transactional_enabled'
  | 'external_provider_enabled';

export type EmailProviderName =
  | 'disabled'
  | 'development_preview'
  | 'cloudflare_email'
  | 'external_transactional'
  | 'newsletter_provider';

export type EmailDeliveryStatus =
  | 'draft'
  | 'queued'
  | 'processing'
  | 'accepted'
  | 'delivered'
  | 'failed'
  | 'retry_scheduled'
  | 'bounced'
  | 'suppressed'
  | 'cancelled'
  | 'blocked_by_config';

export type MessageFolder =
  | 'inbox'
  | 'unread'
  | 'starred'
  | 'replied'
  | 'sent'
  | 'drafts'
  | 'scheduled'
  | 'archived'
  | 'spam'
  | 'trash';

export type NotificationCategory =
  | 'contact_message'
  | 'comment'
  | 'comment_moderation'
  | 'newsletter_subscriber'
  | 'article_review'
  | 'article_published'
  | 'article_publish_failed'
  | 'admin_activity'
  | 'backup_completed'
  | 'backup_failed'
  | 'maintenance_scheduled'
  | 'maintenance_started'
  | 'maintenance_completed'
  | 'ad_campaign_started'
  | 'ad_campaign_expired'
  | 'email_delivery_failed'
  | 'integration_error'
  | 'storage_warning';

export interface EmailIdentity {
  key: 'official' | 'automated';
  displayName: string;
  email: string;
  purpose: string;
  defaultReplyTo: string;
}

export const OFFICIAL_EMAIL_IDENTITY: EmailIdentity = {
  key: 'official',
  displayName: 'Salikram Timalsina',
  email: 'info@salikramtimalsina.com.np',
  purpose: 'Official replies, personal correspondence, contact form replies, and manual outreach.',
  defaultReplyTo: 'info@salikramtimalsina.com.np',
};

export const AUTOMATED_EMAIL_IDENTITY: EmailIdentity = {
  key: 'automated',
  displayName: 'Salikram Timalsina Website',
  email: 'website@salikramtimalsina.com.np',
  purpose: 'Automatic acknowledgments, contact notifications, subscription confirmations, and system alerts.',
  defaultReplyTo: 'info@salikramtimalsina.com.np',
};

export const AUTHORISED_SENDER_EMAILS = new Set<string>([
  OFFICIAL_EMAIL_IDENTITY.email,
  AUTOMATED_EMAIL_IDENTITY.email,
]);

export interface EmailOutboxRecord {
  id: string;
  idempotencyKey?: string | null;
  messageId?: string | null;
  conversationId?: string | null;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  direction: 'outbound' | 'inbound';
  folder: string;
  senderEmail: string;
  senderName: string;
  toEmail: string;
  ccEmails?: string | null;
  bccEmails?: string | null;
  replyTo?: string | null;
  subject: string;
  htmlBody: string;
  textBody: string;
  templateKey?: string | null;
  triggerEvent?: string | null;
  providerName: EmailProviderName | string;
  providerMessageId?: string | null;
  status: EmailDeliveryStatus;
  failureCode?: string | null;
  errorMessage?: string | null;
  retryEligible: boolean;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt?: string | null;
  scheduledAt?: string | null;
  queuedAt?: string | null;
  acceptedAt?: string | null;
  deliveredAt?: string | null;
  sentBy?: string | null;
  isPreview: boolean;
  headers?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface EmailDeliveryAttempt {
  id: string;
  outboxId: string;
  attemptNumber: number;
  providerName: string;
  status: string;
  providerMessageId?: string | null;
  failureCode?: string | null;
  errorMessage?: string | null;
  attemptedAt: string;
}

export interface EmailTemplateRecord {
  key: string;
  name: string;
  category: 'transactional' | 'newsletter' | 'system' | 'correspondence';
  subject: string;
  htmlBody: string;
  textBody: string;
  enabled: boolean;
  updatedBy?: string | null;
  updatedAt: string;
}

export interface AutoReplySettings {
  contactAcknowledgmentEnabled: boolean;
  categorySpecificEnabled: boolean;
  categoryReplies: Record<string, { subject: string; body: string }>;
  subscriptionConfirmationEnabled: boolean;
  welcomeEmailEnabled: boolean;
  officeHoursEnabled: boolean;
  officeHoursMessage: string;
  adminNotificationsEnabled: boolean;
  brandHeaderEnabled: boolean;
  brandLogoUrl: string;
  signatureText: string;
  footerText: string;
  includeSocialLinks: boolean;
}

export interface CommunicationSettings {
  sendingMode: EmailSendingMode;
  provider: EmailProviderName;
  officialFromEmail: string;
  officialFromName: string;
  automatedFromEmail: string;
  automatedFromName: string;
  defaultReplyTo: string;
  verifiedAdminOnlyDestinations: string[];
  newsletterDoubleOptIn: boolean;
  newsletterConfirmationExpiryHours: number;
  newsletterBulkProviderConfigured: boolean;
  newsletterSendingEnabled: boolean;
  inboundWorkerDocumented: boolean;
  rateLimitMaxPerWindow: number;
  rateLimitWindowMinutes: number;
  autoReply: AutoReplySettings;
  notificationPreferences: {
    pollIntervalSeconds: number;
    mutedCategories: NotificationCategory[];
    emailOnFailure: boolean;
  };
  signatureTemplates: Array<{ id: string; name: string; html: string; isDefault?: boolean }>;
}

export interface TickerSettings {
  enabled: boolean;
  pillLabel: string;
  pillBgColor: string;
  pillTextColor: string;
  icon: 'sparkles' | 'megaphone' | 'bell' | 'dot' | 'none';
  textColor: string;
  fontSize: string;
  heightPx: number;
  speedSeconds: number;
  mobileSpeedSeconds: number;
  direction: 'rtl' | 'ltr' | 'static' | 'rotate';
  fadeTransition: boolean;
  separator: string;
  maxItems: number;
  showOnMobile: boolean;
  staticWhenSingle: boolean;
  autoIncludeArticles: boolean;
  autoIncludeVideos: boolean;
  autoIncludeGallery: boolean;
  autoIncludeDocuments: boolean;
  autoIncludePages: boolean;
  autoIncludeMaintenance: boolean;
  autoExpiryDays: number;
  excludedCategories: string[];
}

export interface PopupAnnouncementConfig {
  enabled: boolean;
  title: string;
  description: string;
  imageUrl: string;
  buttonText: string;
  buttonUrl: string;
  delaySeconds: number;
  startsAt: string | null;
  endsAt: string | null;
  frequency: 'once_per_session' | 'once_per_day' | 'once_per_version' | 'every_visit';
  version: string;
  showDesktop: boolean;
  showMobile: boolean;
}

export interface AdminNotificationRecord {
  id: string;
  category: NotificationCategory;
  severity: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  targetModule?: string | null;
  targetTab?: string | null;
  dedupeKey?: string | null;
  archived: boolean;
  readAt?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AutomationRuleRecord {
  id: string;
  triggerEvent: string;
  name: string;
  description: string;
  actionType: string;
  conditions: Record<string, unknown>;
  delayMinutes: number;
  enabled: boolean;
  lastRunAt?: string | null;
  lastResult?: string | null;
  lastError?: string | null;
  updatedAt: string;
}

export interface AutomationExecutionRecord {
  id: string;
  ruleId: string;
  triggerEvent: string;
  entityKey: string;
  idempotencyKey?: string | null;
  status: string;
  detail?: string | null;
  executedAt: string;
}

export type EmailProviderStatusLabel =
  | 'Not Configured'
  | 'Configured'
  | 'Verified'
  | 'Administrator Only'
  | 'External Sending Available'
  | 'Restricted'
  | 'Failed'
  | 'Disabled'
  | 'Development Preview';

export interface EmailProviderStatusInfo {
  provider: EmailProviderName;
  sendingMode: EmailSendingMode;
  statusLabel: EmailProviderStatusLabel;
  cfEmailBindingPresent: boolean;
  cfRoutingDocumented: boolean;
  adminDestinationConfigured: boolean;
  supportsArbitraryRecipients: boolean;
  externalProviderConfigured: boolean;
  newsletterProviderConfigured: boolean;
  inboundWorkerAvailable: boolean;
  isDevelopmentPreview: boolean;
  officialIdentity: EmailIdentity;
  automatedIdentity: EmailIdentity;
  replyTo: string;
  controlledBy: 'environment' | 'cms_restriction' | 'production_guard' | 'contradictory_config' | 'default';
  configError?: string | null;
  envProvider?: string | null;
  envSendingMode?: string | null;
  lastCheckedAt: string;
  message: string;
  freePlanNote: string;
}

export const DEFAULT_AUTO_REPLY_SETTINGS: AutoReplySettings = {
  contactAcknowledgmentEnabled: false,
  categorySpecificEnabled: false,
  categoryReplies: {},
  subscriptionConfirmationEnabled: false,
  welcomeEmailEnabled: false,
  officeHoursEnabled: false,
  officeHoursMessage: 'I typically respond within 1–2 business days (Asia/Kathmandu).',
  adminNotificationsEnabled: true,
  brandHeaderEnabled: true,
  brandLogoUrl: `https://salikramtimalsina.com.np${SALIKRAM_ASSET_URLS.branding.logoEmail}`,
  signatureText: 'Warm regards,\n\nSalikram Timalsina\nSalikram Timalsina — Digital Space\nhttps://salikramtimalsina.com.np',
  footerText: 'Official correspondence from salikramtimalsina.com.np.',
  includeSocialLinks: true,
};

export const DEFAULT_COMMUNICATION_SETTINGS: CommunicationSettings = {
  sendingMode: 'disabled',
  provider: 'disabled',
  officialFromEmail: OFFICIAL_EMAIL_IDENTITY.email,
  officialFromName: OFFICIAL_EMAIL_IDENTITY.displayName,
  automatedFromEmail: AUTOMATED_EMAIL_IDENTITY.email,
  automatedFromName: AUTOMATED_EMAIL_IDENTITY.displayName,
  defaultReplyTo: OFFICIAL_EMAIL_IDENTITY.email,
  verifiedAdminOnlyDestinations: [],
  newsletterDoubleOptIn: true,
  newsletterConfirmationExpiryHours: 48,
  newsletterBulkProviderConfigured: false,
  newsletterSendingEnabled: false,
  inboundWorkerDocumented: true,
  rateLimitMaxPerWindow: 5,
  rateLimitWindowMinutes: 15,
  autoReply: DEFAULT_AUTO_REPLY_SETTINGS,
  notificationPreferences: {
    pollIntervalSeconds: 45,
    mutedCategories: [],
    emailOnFailure: true,
  },
  signatureTemplates: [
    {
      id: 'sig-official',
      name: 'Official Signature',
      html: '<p>Warm regards,<br/><strong>Salikram Timalsina</strong><br/>Digital Space · <a href="https://salikramtimalsina.com.np">salikramtimalsina.com.np</a><br/>info@salikramtimalsina.com.np</p>',
      isDefault: true,
    },
    {
      id: 'sig-short',
      name: 'Brief Reply',
      html: '<p>Best,<br/><strong>Salikram</strong><br/>salikramtimalsina.com.np</p>',
      isDefault: false,
    },
  ],
};

export const DEFAULT_TICKER_SETTINGS: TickerSettings = {
  enabled: true,
  pillLabel: 'Latest Updates',
  pillBgColor: '#0667FD',
  pillTextColor: '#FFFFFF',
  icon: 'sparkles',
  textColor: '',
  fontSize: '12px',
  heightPx: 38,
  speedSeconds: 36,
  mobileSpeedSeconds: 26,
  direction: 'rtl',
  fadeTransition: false,
  separator: '◆',
  maxItems: 10,
  showOnMobile: true,
  staticWhenSingle: true,
  autoIncludeArticles: false,
  autoIncludeVideos: false,
  autoIncludeGallery: false,
  autoIncludeDocuments: false,
  autoIncludePages: false,
  autoIncludeMaintenance: true,
  autoExpiryDays: 30,
  excludedCategories: [],
};

export const DEFAULT_POPUP_CONFIG: PopupAnnouncementConfig = {
  enabled: false,
  title: 'Welcome to Salikram Timalsina',
  description: '',
  imageUrl: '',
  buttonText: 'Explore Articles',
  buttonUrl: '/articles',
  delaySeconds: 4,
  startsAt: null,
  endsAt: null,
  frequency: 'once_per_session',
  version: 'v1',
  showDesktop: true,
  showMobile: true,
};

export const DEFAULT_AUTOMATION_RULES: AutomationRuleRecord[] = [
  {
    id: 'rule-contact-notify',
    triggerEvent: 'contact_submitted',
    name: 'Notify Administrator on Contact Message',
    description: 'Create a persistent unread notification whenever a visitor submits the contact form.',
    actionType: 'create_notification',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-contact-admin-email',
    triggerEvent: 'contact_submitted',
    name: 'Queue Administrator Alert Email',
    description: 'Send an alert email to the verified server-side administrator destination when supported.',
    actionType: 'queue_admin_email',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-contact-auto-reply',
    triggerEvent: 'contact_submitted',
    name: 'Queue Visitor Automatic Acknowledgment',
    description: 'Send the editable acknowledgment email only when enabled and supported for external recipients.',
    actionType: 'queue_visitor_ack',
    conditions: {},
    delayMinutes: 0,
    enabled: false,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-comment-mod',
    triggerEvent: 'comment_submitted',
    name: 'Create Comment Moderation Notification',
    description: 'Alert administrators when a new reader comment awaits moderation.',
    actionType: 'create_notification',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-article-ticker',
    triggerEvent: 'article_published',
    name: 'Add Published Article to Latest Updates',
    description: 'Automatically add a ticker announcement when an article is published (never drafts).',
    actionType: 'create_ticker_update',
    conditions: {},
    delayMinutes: 0,
    enabled: false,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-article-notify',
    triggerEvent: 'article_published',
    name: 'Notify Dashboard on Article Published',
    description: 'Record a notification when a scheduled or immediate article goes live.',
    actionType: 'create_notification',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-article-nl-draft',
    triggerEvent: 'article_published',
    name: 'Create Newsletter Draft for New Article',
    description: 'Prepare a newsletter draft for manual review whenever a new article is published.',
    actionType: 'create_newsletter_draft',
    conditions: {},
    delayMinutes: 0,
    enabled: false,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-video-ticker',
    triggerEvent: 'video_published',
    name: 'Add Published Video to Latest Updates',
    description: 'Automatically add a ticker update when a video is published.',
    actionType: 'create_ticker_update',
    conditions: {},
    delayMinutes: 0,
    enabled: false,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-document-ticker',
    triggerEvent: 'document_published',
    name: 'Add Published Document to Latest Updates',
    description: 'Automatically add a ticker update when a public document is published.',
    actionType: 'create_ticker_update',
    conditions: {},
    delayMinutes: 0,
    enabled: false,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-maintenance-notice',
    triggerEvent: 'maintenance_scheduled',
    name: 'Create Maintenance Notice & Alert',
    description: 'Create an administrator notification and optional notice banner when maintenance is scheduled.',
    actionType: 'create_notification',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-backup-failed',
    triggerEvent: 'backup_failed',
    name: 'Alert on Backup Failure',
    description: 'Create a high-priority notification if a backup operation fails.',
    actionType: 'create_notification',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'rule-email-failed',
    triggerEvent: 'email_delivery_failed',
    name: 'Alert on Email Delivery Failure',
    description: 'Create a notification when an outbound email exhausts retries or fails permanently.',
    actionType: 'create_notification',
    conditions: {},
    delayMinutes: 0,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
];

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplateRecord[] = [
  {
    key: 'contact_acknowledgment',
    name: 'Contact Acknowledgment (Auto-Reply)',
    category: 'transactional',
    subject: 'Thank you for contacting Salikram Timalsina',
    htmlBody: `<p>Dear {{visitor_name}},</p>
<p>Thank you for reaching out through my official website.</p>
<p>Your message has been received successfully. I appreciate your time and interest and will respond as soon as possible.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;">
  <tr><td style="padding:10px 14px;font-size:13px;color:#475569;"><strong>Reference Number:</strong> {{reference_number}}</td></tr>
  <tr><td style="padding:10px 14px;font-size:13px;color:#475569;border-top:1px solid #E2E8F0;"><strong>Subject:</strong> {{subject}}</td></tr>
</table>
<p>You can also reach me directly at <a href="mailto:{{official_email}}" style="color:#0667FD;">{{official_email}}</a>.</p>
<p>Warm regards,<br/><strong>Salikram Timalsina</strong><br/>Digital Space<br/><a href="{{website_url}}" style="color:#0667FD;">{{website_url}}</a></p>`,
    textBody: `Dear {{visitor_name}},

Thank you for reaching out through my official website.

Your message has been received successfully.
I appreciate your time and interest and will respond as soon as possible.

Reference Number: {{reference_number}}

Subject: {{subject}}

You can also reach me directly at {{official_email}}.

Warm regards,

Salikram Timalsina
Digital Space
{{website_url}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'admin_contact_notification',
    name: 'Administrator Contact Notification',
    category: 'system',
    subject: 'New Website Message — {{subject}}',
    htmlBody: `<p>You have received a new message through your official website.</p>
<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#F8FAFC;border:1px solid #E2E8F0;">
  <tr><td style="padding:8px 12px;font-size:13px;"><strong>Reference:</strong> {{reference_number}}</td></tr>
  <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #E2E8F0;"><strong>Name:</strong> {{visitor_name}}</td></tr>
  <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #E2E8F0;"><strong>Email:</strong> {{visitor_email}}</td></tr>
  <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #E2E8F0;"><strong>Category:</strong> {{category}}</td></tr>
  <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #E2E8F0;"><strong>Date:</strong> {{submission_date}}</td></tr>
</table>
<p><strong>Message:</strong></p>
<div style="padding:14px;background:#FFFFFF;border-left:4px solid #0667FD;border:1px solid #E2E8F0;white-space:pre-wrap;font-size:14px;">{{message}}</div>
<p style="margin-top:20px;"><a href="{{admin_message_url}}" style="display:inline-block;padding:10px 18px;background:#0667FD;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;">Open Administration Console to Reply</a></p>`,
    textBody: `You have received a new message through your official website.

Reference: {{reference_number}}
Name: {{visitor_name}}
Email: {{visitor_email}}
Category: {{category}}
Date: {{submission_date}}

Message:

{{message}}

Open Administration Console to reply: {{admin_message_url}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'official_manual_reply',
    name: 'Official Manual Reply',
    category: 'correspondence',
    subject: 'Re: {{subject}}',
    htmlBody: `<p>Dear {{visitor_name}},</p>
<p>{{reply_body}}</p>
<p style="margin-top:20px;">Warm regards,<br/><strong>Salikram Timalsina</strong><br/><a href="{{website_url}}" style="color:#0667FD;">{{website_url}}</a><br/>{{official_email}}</p>`,
    textBody: `Dear {{visitor_name}},\n\n{{reply_body}}\n\nWarm regards,\nSalikram Timalsina\n{{website_url}}\n{{official_email}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'newsletter_confirmation',
    name: 'Newsletter Subscription Confirmation',
    category: 'newsletter',
    subject: 'Confirm Your Newsletter Subscription',
    htmlBody: `<p>Hello,</p>
<p>Thank you for subscribing to the official website of Salikram Timalsina.</p>
<p>Please confirm your email address to receive new articles, videos, photographs, documents and updates.</p>
<p style="margin:22px 0;"><a href="{{confirm_url}}" style="display:inline-block;padding:11px 22px;background:#0667FD;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;">Confirm My Subscription</a></p>
<p style="font-size:12px;color:#64748B;">If you did not request this subscription, you can ignore this email.</p>
<p style="margin-top:20px;">Warm regards,<br/><strong>Salikram Timalsina</strong><br/><a href="{{website_url}}" style="color:#0667FD;">{{website_url}}</a></p>`,
    textBody: `Hello,

Thank you for subscribing to the official website of Salikram Timalsina.

Please confirm your email address to receive new articles, videos, photographs, documents and updates.

Confirm My Subscription:
{{confirm_url}}

If you did not request this subscription, you can ignore this email.

Warm regards,
Salikram Timalsina

{{website_url}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'newsletter_welcome',
    name: 'Newsletter Welcome Email',
    category: 'newsletter',
    subject: 'Welcome to Salikram Timalsina Updates',
    htmlBody: `<p>Dear {{visitor_name}},</p>
<p>Thank you for confirming your subscription! You will now receive thoughtful articles, guides, videos, and Himalayan photography directly from <a href="{{website_url}}" style="color:#0667FD;">{{website_name}}</a>.</p>
<p style="font-size:12px;color:#64748B;margin-top:20px;">Manage or unsubscribe anytime: <a href="{{unsubscribe_url}}" style="color:#0667FD;">Unsubscribe</a></p>`,
    textBody: `Dear {{visitor_name}},\n\nThank you for confirming your subscription to {{website_name}} ({{website_url}}).\n\nUnsubscribe anytime: {{unsubscribe_url}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'newsletter_campaign',
    name: 'Newsletter Campaign Layout',
    category: 'newsletter',
    subject: '{{subject}}',
    htmlBody: `<div>{{campaign_body}}</div>
<hr style="border:none;border-top:1px solid #E2E8F0;margin:24px 0;"/>
<p style="font-size:12px;color:#64748B;">You received this email because you subscribed at {{website_url}}. <a href="{{unsubscribe_url}}" style="color:#0667FD;">Unsubscribe</a></p>`,
    textBody: `{{campaign_body}}\n\n---\nUnsubscribe: {{unsubscribe_url}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'maintenance_notification',
    name: 'Maintenance Notification',
    category: 'system',
    subject: 'Website Maintenance Notice — {{website_name}}',
    htmlBody: `<p>Hello,</p>
<p>Scheduled maintenance has been configured for <strong>{{website_name}}</strong>.</p>
<p><strong>Window:</strong> {{submission_date}}</p>
<p>We appreciate your patience while improvements are deployed.</p>`,
    textBody: `Scheduled maintenance for {{website_name}}.\nWindow: {{submission_date}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'article_announcement',
    name: 'Article Publication Announcement',
    category: 'newsletter',
    subject: 'New Article: {{subject}}',
    htmlBody: `<p>A new article has been published on <strong>{{website_name}}</strong>.</p>
<h2 style="margin:12px 0;color:#012040;">{{subject}}</h2>
<p><a href="{{website_url}}" style="display:inline-block;padding:10px 18px;background:#0667FD;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;">Read Article</a></p>`,
    textBody: `New article published on {{website_name}}: {{subject}}\nRead more at {{website_url}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'comment_reply_notification',
    name: 'Comment Reply Notification',
    category: 'transactional',
    subject: 'Reply to your comment on {{subject}}',
    htmlBody: `<p>Dear {{visitor_name}},</p>
<p>Salikram Timalsina replied to your comment on <strong>{{subject}}</strong>.</p>
<p><a href="{{website_url}}" style="color:#0667FD;">View conversation on {{website_name}}</a></p>`,
    textBody: `Dear {{visitor_name}},\n\nSalikram Timalsina replied to your comment on {{subject}}.\nVisit {{website_url}} to read the reply.`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    key: 'system_alert',
    name: 'System Alert',
    category: 'system',
    subject: '[CMS Alert] {{subject}}',
    htmlBody: `<p><strong>System alert from {{website_name}}</strong></p>
<p>{{message}}</p>
<p style="font-size:12px;color:#64748B;">Timestamp: {{submission_date}}</p>`,
    textBody: `System alert from {{website_name}}\n\n{{message}}\nTimestamp: {{submission_date}}`,
    enabled: true,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
];

export const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:'"]+@[^\s@<>()[\]\\,;:'"]+\.[^\s@<>()[\]\\,;:'"]{2,}$/;

export function validateEmailAddress(email: string | undefined | null): string | null {
  if (!email) return null;
  const trimmed = String(email).trim().toLowerCase();
  if (trimmed.length > 254 || /[\r\n\0]/.test(trimmed)) return null;
  return EMAIL_REGEX.test(trimmed) ? trimmed : null;
}

export function sanitizeHeaderValue(value: string | undefined | null, maxLen = 200): string {
  return String(value || '')
    .replace(/[\r\n\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateSenderIdentity(
  fromEmail: string,
  allowedEmails: string[] = Array.from(AUTHORISED_SENDER_EMAILS)
): string | null {
  const valid = validateEmailAddress(fromEmail);
  if (!valid) return null;
  const normalizedAllowed = new Set(allowedEmails.map((e) => e.trim().toLowerCase()));
  return normalizedAllowed.has(valid) ? valid : null;
}

export function escapeHtmlForEmail(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatKathmanduTimestamp(iso: string | undefined | null): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return String(iso);
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kathmandu',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(parsed)) + ' NPT';
  } catch {
    return iso;
  }
}

export function generateContactReferenceNumber(dateIso: string, uniqueSuffix?: string | number): string {
  const d = new Date(dateIso);
  let ymd = '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kathmandu',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value || String(d.getUTCFullYear());
    const m = parts.find((p) => p.type === 'month')?.value || String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = parts.find((p) => p.type === 'day')?.value || String(d.getUTCDate()).padStart(2, '0');
    ymd = `${y}${m}${day}`;
  } catch {
    ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  }
  const suffix =
    typeof uniqueSuffix === 'number'
      ? String(uniqueSuffix).padStart(4, '0').slice(-4)
      : uniqueSuffix
        ? String(uniqueSuffix).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6)
        : String(Math.floor(1000 + Math.random() * 9000));
  return `ST-${ymd}-${suffix}`;
}

export interface TemplateRenderVariables {
  visitor_name?: string;
  visitor_email?: string;
  subject?: string;
  category?: string;
  reference_number?: string;
  submission_date?: string;
  website_name?: string;
  website_url?: string;
  official_email?: string;
  current_year?: string;
  message?: string;
  admin_message_url?: string;
  reply_body?: string;
  confirm_url?: string;
  confirmation_url?: string;
  unsubscribe_url?: string;
  subscriber_name?: string;
  subscriber_email?: string;
  expiry_hours?: string;
  campaign_body?: string;
}

export interface EmailSocialLink {
  label: string;
  url: string;
}

function resolveSafeEmailUrl(raw: string | undefined | null, baseWebsiteUrl: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return `${baseWebsiteUrl.replace(/\/+$/, '')}${trimmed}`;
  }
  return '';
}

export function buildBrandedEmailHtml(params: {
  title?: string;
  bodyHtml: string;
  websiteName?: string;
  tagline?: string;
  websiteUrl?: string;
  officialEmail?: string;
  footerText?: string;
  logoUrl?: string;
  initials?: string;
  socialLinks?: EmailSocialLink[];
  includeSocialLinks?: boolean;
  showHeader?: boolean;
  year?: string;
}): string {
  const rawSiteUrl = (params.websiteUrl || 'https://salikramtimalsina.com.np').trim();
  const safeBaseUrl = /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : 'https://salikramtimalsina.com.np';
  const siteName = escapeHtmlForEmail(params.websiteName || 'Salikram Timalsina');
  const taglineText = escapeHtmlForEmail(params.tagline || 'Digital Space');
  const siteUrl = escapeHtmlForEmail(safeBaseUrl);
  const officialEmail = escapeHtmlForEmail(params.officialEmail || OFFICIAL_EMAIL_IDENTITY.email);
  const year = escapeHtmlForEmail(params.year || String(new Date().getUTCFullYear()));
  const initials = escapeHtmlForEmail(
    (params.initials ||
      (params.websiteName || 'ST')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0])
        .join('')
        .toUpperCase()) ||
      'ST'
  );
  const safeLogoUrl = resolveSafeEmailUrl(params.logoUrl, safeBaseUrl);
  const footer = escapeHtmlForEmail(
    params.footerText || `© ${year} ${params.websiteName || 'Salikram Timalsina'} · ${safeBaseUrl}`
  );
  const safeSocials =
    params.includeSocialLinks && Array.isArray(params.socialLinks)
      ? params.socialLinks
          .map((s) => ({
            label: sanitizeHeaderValue(s.label, 40),
            url: resolveSafeEmailUrl(s.url, safeBaseUrl),
          }))
          .filter((s) => s.label && s.url)
          .slice(0, 6)
      : [];

  const socialRowHtml = safeSocials.length
    ? `<div style="margin-top:6px;">${safeSocials
        .map(
          (s) =>
            `<a href="${escapeHtmlForEmail(s.url)}" style="color:#475569;text-decoration:none;font-weight:600;">${escapeHtmlForEmail(s.label)}</a>`
        )
        .join(' &middot; ')}</div>`
    : '';

  const brandBadgeHtml = safeLogoUrl
    ? `<img src="${escapeHtmlForEmail(safeLogoUrl)}" alt="${siteName}" width="36" height="36" style="display:block;width:36px;height:36px;border-radius:8px;object-fit:cover;background:#0667FD;"/>`
    : `<div style="width:36px;height:36px;border-radius:8px;background:#0667FD;color:#FFFFFF;font-family:Arial,sans-serif;font-weight:800;font-size:15px;line-height:36px;text-align:center;">${initials}</div>`;

  const header =
    params.showHeader === false
      ? ''
      : `<tr>
          <td style="background:#012040;padding:20px 28px;border-radius:12px 12px 0 0;">
            <table role="presentation" style="width:100%;border-collapse:collapse;">
              <tr>
                <td style="width:40px;vertical-align:middle;">
                  ${brandBadgeHtml}
                </td>
                <td style="vertical-align:middle;padding-left:12px;">
                  <div style="font-family:Arial,sans-serif;font-size:16px;font-weight:700;color:#FFFFFF;line-height:1.2;">${siteName}</div>
                  <div style="font-family:Arial,sans-serif;font-size:11px;color:#93C5FD;">${taglineText}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeHtmlForEmail(params.title || siteName)}</title></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;">
  <table role="presentation" style="width:100%;border-collapse:collapse;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" style="width:100%;max-width:600px;border-collapse:collapse;background:#FFFFFF;border-radius:12px;border:1px solid #E2E8F0;">
          ${header}
          <tr>
            <td style="padding:28px;font-size:15px;line-height:1.65;color:#1E293B;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;padding:18px 28px;border-top:1px solid #E2E8F0;border-radius:0 0 12px 12px;font-size:12px;color:#64748B;line-height:1.5;">
              <div>${footer}</div>
              <div style="margin-top:4px;"><a href="${siteUrl}" style="color:#0667FD;text-decoration:none;">${siteUrl}</a> &middot; <a href="mailto:${officialEmail}" style="color:#0667FD;text-decoration:none;">${officialEmail}</a></div>
              ${socialRowHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildEmailBrandingOpts(
  settings: import('./types').SiteSettings,
  comm: CommunicationSettings,
  extra?: { allowMessageVariable?: boolean; allowRawHtmlCampaign?: boolean; wrapBranded?: boolean }
) {
  const identity = settings.templateDesign?.identity;
  const domain = settings.domain || 'salikramtimalsina.com.np';
  const websiteUrl = `https://${domain}`;
  const candidateLogo = comm.autoReply.brandLogoUrl || identity?.darkLogoUrl || identity?.logoUrl || '';
  const logoUrl = !candidateLogo || isLegacyTemplateAssetUrl(candidateLogo)
    ? SALIKRAM_ASSET_URLS.branding.logoEmail
    : candidateLogo;
  const currentYear = String(new Date().getUTCFullYear());
  const rawFooter = comm.autoReply.footerText || settings.footerCopyright || DEFAULT_AUTO_REPLY_SETTINGS.footerText;
  const resolvedFooter = rawFooter.replace(/\{year\}/gi, currentYear);
  const visibleSocials = Array.isArray(settings.socialLinks)
    ? settings.socialLinks
        .filter((s) => s.visible && s.url)
        .map((s) => ({ label: s.label || s.platform, url: s.url }))
    : [];

  return {
    allowMessageVariable: extra?.allowMessageVariable,
    allowRawHtmlCampaign: extra?.allowRawHtmlCampaign,
    wrapBranded: extra?.wrapBranded,
    footerText: resolvedFooter,
    showHeader: comm.autoReply.brandHeaderEnabled,
    tagline: identity?.personalQuotation || settings.tagline || identity?.authorRoleTitle || 'Digital Space',
    logoUrl: resolveSafeEmailUrl(logoUrl, websiteUrl),
    initials: identity?.initials,
    socialLinks: visibleSocials,
    includeSocialLinks: comm.autoReply.includeSocialLinks,
  };
}

export function renderEmailTemplate(
  template: Pick<EmailTemplateRecord, 'key' | 'subject' | 'htmlBody' | 'textBody'>,
  vars: TemplateRenderVariables,
  opts?: {
    allowMessageVariable?: boolean;
    allowRawHtmlCampaign?: boolean;
    wrapBranded?: boolean;
    footerText?: string;
    showHeader?: boolean;
    tagline?: string;
    logoUrl?: string;
    initials?: string;
    socialLinks?: EmailSocialLink[];
    includeSocialLinks?: boolean;
  }
): { subject: string; htmlBody: string; textBody: string } {
  const year = vars.current_year || String(new Date().getUTCFullYear());
  const baseVars: Record<string, string> = {
    visitor_name: String(vars.visitor_name || 'Visitor'),
    visitor_email: String(vars.visitor_email || ''),
    subject: String(vars.subject || ''),
    category: String(vars.category || 'General Inquiry'),
    reference_number: String(vars.reference_number || ''),
    submission_date: String(vars.submission_date || ''),
    website_name: String(vars.website_name || 'Salikram Timalsina'),
    website_url: String(vars.website_url || 'https://salikramtimalsina.com.np'),
    official_email: String(vars.official_email || OFFICIAL_EMAIL_IDENTITY.email),
    current_year: year,
    admin_message_url: String(vars.admin_message_url || 'https://admin.salikramtimalsina.com.np/messages'),
    confirm_url: String(vars.confirm_url || 'https://salikramtimalsina.com.np'),
    unsubscribe_url: String(vars.unsubscribe_url || 'https://salikramtimalsina.com.np/newsletter/unsubscribe'),
    reply_body: String(vars.reply_body || ''),
    // Security: NEVER reflect unrestricted visitor message inside visitor auto-acknowledgments!
    message: opts?.allowMessageVariable && template.key !== 'contact_acknowledgment' ? String(vars.message || '') : '',
    campaign_body: String(vars.campaign_body || ''),
  };

  const interpolateText = (src: string) =>
    src.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, k: string) => {
      const key = k.toLowerCase();
      return key in baseVars ? baseVars[key] : '';
    });

  const interpolateHtml = (src: string) =>
    src.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, k: string) => {
      const key = k.toLowerCase();
      if (!(key in baseVars)) return '';
      if (opts?.allowRawHtmlCampaign && (key === 'campaign_body' || key === 'reply_body')) {
        return baseVars[key];
      }
      return escapeHtmlForEmail(baseVars[key]);
    });

  const subject = sanitizeHeaderValue(interpolateText(template.subject), 180);
  const rawHtmlBody = interpolateHtml(template.htmlBody);
  const textBody = interpolateText(template.textBody);
  const htmlBody =
    opts?.wrapBranded === false
      ? rawHtmlBody
      : buildBrandedEmailHtml({
          title: subject,
          bodyHtml: rawHtmlBody,
          websiteName: baseVars.website_name,
          tagline: opts?.tagline,
          websiteUrl: baseVars.website_url,
          officialEmail: baseVars.official_email,
          footerText: opts?.footerText,
          logoUrl: opts?.logoUrl,
          initials: opts?.initials,
          socialLinks: opts?.socialLinks,
          includeSocialLinks: opts?.includeSocialLinks,
          showHeader: opts?.showHeader,
          year,
        });

  return { subject, htmlBody, textBody };
}

export function computeBackoffIso(attemptCount: number, nowMs: number = Date.now()): string {
  // Exponential backoff bounded to 6 hours max: 2m, 10m, 30m, 2h, 6h
  const minutes = Math.min(360, Math.pow(2, Math.max(1, attemptCount)) * 2);
  return new Date(nowMs + minutes * 60_000).toISOString();
}

export function canRetryEmailStatus(status: EmailDeliveryStatus, attemptCount: number, maxAttempts: number): boolean {
  if (attemptCount >= maxAttempts) return false;
  return status === 'failed' || status === 'retry_scheduled';
}

export function mergeCommunicationSettings(raw?: Partial<CommunicationSettings> | null): CommunicationSettings {
  return {
    ...DEFAULT_COMMUNICATION_SETTINGS,
    ...(raw || {}),
    autoReply: {
      ...DEFAULT_AUTO_REPLY_SETTINGS,
      ...(raw?.autoReply || {}),
      categoryReplies: {
        ...(raw?.autoReply?.categoryReplies || {}),
      },
    },
    notificationPreferences: {
      ...DEFAULT_COMMUNICATION_SETTINGS.notificationPreferences,
      ...(raw?.notificationPreferences || {}),
      mutedCategories: Array.isArray(raw?.notificationPreferences?.mutedCategories)
        ? raw.notificationPreferences.mutedCategories
        : [],
    },
    verifiedAdminOnlyDestinations: Array.isArray(raw?.verifiedAdminOnlyDestinations)
      ? raw.verifiedAdminOnlyDestinations.map((x) => String(x).trim().toLowerCase()).filter((x) => EMAIL_REGEX.test(x))
      : [],
    newsletterConfirmationExpiryHours: Math.max(
      1,
      Math.min(168, Number(raw?.newsletterConfirmationExpiryHours) || DEFAULT_COMMUNICATION_SETTINGS.newsletterConfirmationExpiryHours)
    ),
    signatureTemplates:
      Array.isArray(raw?.signatureTemplates) && raw.signatureTemplates.length > 0
        ? raw.signatureTemplates
        : DEFAULT_COMMUNICATION_SETTINGS.signatureTemplates,
  };
}

export function mergeTickerSettings(raw?: Partial<TickerSettings> | null, legacySpeedSeconds?: number): TickerSettings {
  const merged = {
    ...DEFAULT_TICKER_SETTINGS,
    ...(typeof legacySpeedSeconds === 'number' && legacySpeedSeconds > 0 ? { speedSeconds: legacySpeedSeconds } : {}),
    ...(raw || {}),
    excludedCategories: Array.isArray(raw?.excludedCategories) ? raw.excludedCategories : [],
  };
  merged.speedSeconds = Math.max(8, Math.min(180, Number(merged.speedSeconds) || DEFAULT_TICKER_SETTINGS.speedSeconds));
  merged.mobileSpeedSeconds = Math.max(6, Math.min(180, Number(merged.mobileSpeedSeconds) || DEFAULT_TICKER_SETTINGS.mobileSpeedSeconds));
  return merged;
}

export function mergePopupConfig(raw?: Partial<PopupAnnouncementConfig> | null): PopupAnnouncementConfig {
  return {
    ...DEFAULT_POPUP_CONFIG,
    ...(raw || {}),
  };
}

export function safeHtmlToPlainText(html: string): string {
  return String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Explicit allowlist serializer for public API bootstrap & public previews.
// Guarantees private communication config, admin destinations, provider credentials,
// internal templates, logs, automation rules, and tokens are NEVER leaked publicly.
export function serializePublicSiteSettings(
  settings: import('./types').SiteSettings,
  opts?: { maintenanceMinimal?: boolean }
): Record<string, unknown> {
  const tickerConfig = mergeTickerSettings(settings.tickerConfig, settings.tickerSpeedSeconds);
  const popupConfig = mergePopupConfig(settings.popupConfig);
  const safeMaintenance = settings.maintenance
    ? {
        enabled: Boolean(settings.maintenance.enabled),
        mode: settings.maintenance.mode,
        scope: settings.maintenance.scope || 'full',
        partialPaths: Array.isArray(settings.maintenance.partialPaths) ? settings.maintenance.partialPaths : [],
        templateStyle: settings.maintenance.templateStyle || 'professional',
        status: settings.maintenance.status,
        startDate: settings.maintenance.startDate,
        startTime: settings.maintenance.startTime,
        endDate: settings.maintenance.endDate,
        endTime: settings.maintenance.endTime,
        startsAtIso: settings.maintenance.startsAtIso || null,
        endsAtIso: settings.maintenance.endsAtIso || null,
        autoRestore: Boolean(settings.maintenance.autoRestore),
        heading: settings.maintenance.heading,
        description: settings.maintenance.description,
        customLogoUrl: settings.maintenance.customLogoUrl,
        backgroundColor: settings.maintenance.backgroundColor,
        backgroundImageUrl: settings.maintenance.backgroundImageUrl,
        showCountdown: Boolean(settings.maintenance.showCountdown),
        expectedReturnText: settings.maintenance.expectedReturnText,
        contactEmail: settings.maintenance.contactEmail || OFFICIAL_EMAIL_IDENTITY.email,
        showSocialLinks: Boolean(settings.maintenance.showSocialLinks),
        lastCompletedAt: settings.maintenance.lastCompletedAt || null,
        history: [],
      }
    : undefined;

  const base: Record<string, unknown> = {
    siteName: settings.siteName,
    tagline: settings.tagline,
    bio: settings.bio,
    domain: settings.domain,
    contactEmail: OFFICIAL_EMAIL_IDENTITY.email,
    automatedEmail: AUTOMATED_EMAIL_IDENTITY.email,
    location: settings.location,
    timezone: settings.timezone,
    dateFormat: settings.dateFormat,
    defaultTheme: settings.defaultTheme,
    maintenanceMode: Boolean(settings.maintenanceMode),
    maintenance: safeMaintenance,
    demoAdPlaceholders: Boolean(settings.demoAdPlaceholders),
    showTicker: Boolean(settings.showTicker),
    tickerSpeedSeconds: tickerConfig.speedSeconds,
    tickerConfig,
    popupConfig,
    primaryColor: settings.primaryColor,
    accentColor: settings.accentColor,
    footerCopyright: settings.footerCopyright,
    footerCredit: settings.footerCredit,
    footerQuickLinks: settings.footerQuickLinks,
    footerInfoLinks: settings.footerInfoLinks,
    navigation: settings.navigation,
    socialLinks: settings.socialLinks,
    contactFaqs: opts?.maintenanceMinimal ? [] : settings.contactFaqs,
    sidebarConfig: opts?.maintenanceMinimal ? undefined : settings.sidebarConfig,
    templateDesign: settings.templateDesign,
    adsConfig: opts?.maintenanceMinimal ? undefined : settings.adsConfig,
    seoConfig: settings.seoConfig
      ? {
          defaultTitleSuffix: settings.seoConfig.defaultTitleSuffix,
          defaultDescription: settings.seoConfig.defaultDescription,
          defaultOgImage: settings.seoConfig.defaultOgImage,
          twitterHandle: settings.seoConfig.twitterHandle,
          enableJsonLd: settings.seoConfig.enableJsonLd !== false,
          noindexPaths: Array.isArray(settings.seoConfig.noindexPaths) ? settings.seoConfig.noindexPaths : [],
        }
      : undefined,
    analyticsConfig:
      opts?.maintenanceMinimal || !settings.analyticsConfig
        ? undefined
        : {
            ga4Enabled: Boolean(settings.analyticsConfig.ga4Enabled),
            ga4MeasurementId: settings.analyticsConfig.ga4Enabled ? settings.analyticsConfig.ga4MeasurementId : '',
            cfWebAnalyticsEnabled: Boolean(settings.analyticsConfig.cfWebAnalyticsEnabled),
            cfAnalyticsToken: settings.analyticsConfig.cfWebAnalyticsEnabled ? settings.analyticsConfig.cfAnalyticsToken : '',
            respectDoNotTrack: settings.analyticsConfig.respectDoNotTrack !== false,
            requireConsentBanner: Boolean(settings.analyticsConfig.requireConsentBanner),
            consentBannerText: settings.analyticsConfig.consentBannerText,
          },
  };

  return base;
}

