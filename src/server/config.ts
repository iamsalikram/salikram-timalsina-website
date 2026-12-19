import path from 'node:path';

export interface ServerConfig {
  port: number;
  isProd: boolean;
  enablePreviewAdmin: boolean;
  sqliteDbPath: string;
  siteDomain: string;
  adminDomain: string;
  mediaDomain: string;
  cfAccessTeamDomain: string;
  contactRecipientEmail: string;
  automatedSenderEmail: string;
  officialEmailFrom: string;
  adminNotificationEmail: string;
  emailReplyTo: string;
  emailProvider: string;
  emailSendingMode: string;
}

export function getServerConfig(): ServerConfig {
  const isProd = process.env.NODE_ENV === 'production';
  // Temporary preview admin is allowed ONLY in isolated non-production environments
  const enablePreviewAdmin = !isProd && (process.env.ENABLE_PREVIEW_ADMIN ?? 'true') !== 'false';

  const envDbPath = process.env.SQLITE_DB_PATH?.trim();
  const sqliteDbPath = envDbPath
    ? path.resolve(process.cwd(), envDbPath)
    : path.resolve(process.cwd(), isProd ? './data/salikram-prod.db' : './data/salikram-dev-preview.db');

  return {
    port: Number(process.env.PORT || 3000),
    isProd,
    enablePreviewAdmin,
    sqliteDbPath,
    siteDomain: process.env.SITE_DOMAIN?.trim() || 'salikramtimalsina.com.np',
    adminDomain: process.env.ADMIN_DOMAIN?.trim() || 'admin.salikramtimalsina.com.np',
    mediaDomain: process.env.MEDIA_DOMAIN?.trim() || 'media.salikramtimalsina.com.np',
    cfAccessTeamDomain: process.env.CF_ACCESS_TEAM_DOMAIN?.trim() || 'iamsalikram.cloudflareaccess.com',
    contactRecipientEmail: process.env.CONTACT_RECIPIENT_EMAIL?.trim() || 'info@salikramtimalsina.com.np',
    automatedSenderEmail: process.env.AUTOMATED_EMAIL_FROM?.trim() || 'website@salikramtimalsina.com.np',
    officialEmailFrom: process.env.OFFICIAL_EMAIL_FROM?.trim() || 'info@salikramtimalsina.com.np',
    adminNotificationEmail: process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || '',
    emailReplyTo: process.env.EMAIL_REPLY_TO?.trim() || 'info@salikramtimalsina.com.np',
    emailProvider: process.env.EMAIL_PROVIDER?.trim() || (isProd ? 'disabled' : 'development_preview'),
    emailSendingMode: process.env.EMAIL_SENDING_MODE?.trim() || (isProd ? 'disabled' : 'development_preview'),
  };
}
