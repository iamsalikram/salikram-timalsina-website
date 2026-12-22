// Dedicated transactional security emails for Private Single-Owner Authentication.
// Kept strictly separate from newsletter campaigns, subscriber preferences, and editable public email templates.

import { escapeHtml, sanitizeUrl } from '../shared/securityHelpers';
import {
  DevelopmentPreviewEmailProvider,
  ExternalTransactionalProvider,
  type EmailProvider,
  type EmailRuntimeEnv,
  type SendEmailResult,
} from './emailProviders';

export const SECURITY_EMAIL_FROM = 'website@salikramtimalsina.com.np';
export const SECURITY_EMAIL_FROM_NAME = 'Salikram Timalsina Website';

export interface SecurityEmailPayload {
  id: string;
  toEmail: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  headers?: Record<string, string>;
}

function wrapSecurityEmailHtml(params: {
  title: string;
  logoUrl?: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const safeLogo = params.logoUrl ? sanitizeUrl(params.logoUrl) : '';
  const logoHtml =
    safeLogo && safeLogo !== '#'
      ? `<img src="${escapeHtml(safeLogo)}" alt="ST" width="40" height="40" style="display:block;border-radius:8px;border:1px solid rgba(255,255,255,0.18);" />`
      : `<div style="width:40px;height:40px;border-radius:8px;background:#FF7000;color:#FFFFFF;font-family:Georgia,serif;font-weight:700;font-size:18px;line-height:40px;text-align:center;">ST</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4F6F9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background-color:#081B32;padding:24px 28px;border-bottom:3px solid #FF7000;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:14px;">${logoHtml}</td>
                  <td style="vertical-align:middle;">
                    <div style="font-family:Georgia,serif;font-size:18px;font-weight:700;color:#FFFFFF;line-height:1.25;">Salikram Timalsina</div>
                    <div style="font-size:12px;color:#CBD5E1;letter-spacing:0.04em;text-transform:uppercase;margin-top:2px;">Private Administration Console</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 24px 28px;font-size:15px;line-height:1.65;color:#1F2937;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:18px 28px;font-size:12px;line-height:1.5;color:#64748B;">
              <strong style="color:#081B32;">Salikram Timalsina</strong><br />
              Private Administration Console<br />
              ${escapeHtml(params.footerNote || 'This is an automated security notification. Please do not reply to this message.')}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildPasswordResetEmail(params: {
  resetUrl: string;
  logoUrl?: string;
  expiresMinutes?: number;
}): { subject: string; htmlBody: string; textBody: string; headers: Record<string, string> } {
  const expiresMinutes = params.expiresMinutes ?? 15;
  const safeResetUrl = params.resetUrl;
  const subject = 'Reset your Administration Console password';

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello Salikram,</p>
    <p style="margin:0 0 18px 0;">We received a request to reset the password for your Salikram Timalsina Administration Console.</p>
    <p style="margin:0 0 22px 0;">Use the button below to create a new password.</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td style="border-radius:6px;background-color:#FF7000;">
          <a href="${escapeHtml(safeResetUrl)}" clicktracking="off" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:6px;">Reset Password</a>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 12px 0;font-size:14px;color:#374151;">This secure link will expire in <strong>${expiresMinutes} minutes</strong> and can only be used once.</p>
    <p style="margin:0 0 18px 0;font-size:13px;color:#64748B;">If you did not request this change, you can safely ignore this email. Your password will remain unchanged.</p>
    <p style="margin:0;padding-top:14px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;word-break:break-all;">
      Direct link: <a href="${escapeHtml(safeResetUrl)}" clicktracking="off" style="color:#081B32;">${escapeHtml(safeResetUrl)}</a>
    </p>`;

  const textBody = [
    'Hello Salikram,',
    '',
    'We received a request to reset the password for your Salikram Timalsina Administration Console.',
    '',
    'Use the link below to create a new password:',
    safeResetUrl,
    '',
    `This secure link will expire in ${expiresMinutes} minutes and can only be used once.`,
    '',
    'If you did not request this change, you can safely ignore this email. Your password will remain unchanged.',
    '',
    'Salikram Timalsina',
    'Private Administration Console',
  ].join('\n');

  return {
    subject,
    htmlBody: wrapSecurityEmailHtml({ title: subject, logoUrl: params.logoUrl, bodyHtml }),
    textBody,
    headers: {
      'X-Auto-Response-Suppress': 'All',
      'Auto-Submitted': 'auto-generated',
      'X-Entity-Ref-ID': `st-reset-${Date.now()}`,
    },
  };
}

export function buildPasswordChangedEmail(params: {
  occurredAt: string;
  deviceSummary: string;
  logoUrl?: string;
  isInitialSetup?: boolean;
}): { subject: string; htmlBody: string; textBody: string; headers: Record<string, string> } {
  const subject = params.isInitialSetup
    ? 'Initial password configured for your Administration Console'
    : 'Your Administration Console password was changed';
  const heading = params.isInitialSetup
    ? 'Your initial administrator password has been established.'
    : 'Your Administration Console password was changed successfully.';
  const extra = params.isInitialSetup
    ? 'The one-time initial password setup flow is now permanently closed.'
    : 'All existing signed-in browser sessions have been revoked for your protection.';

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello Salikram,</p>
    <p style="margin:0 0 14px 0;">${escapeHtml(heading)}</p>
    <p style="margin:0 0 18px 0;font-size:14px;color:#374151;">${escapeHtml(extra)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;margin:0 0 18px 0;">
      <tr><td style="padding:12px 16px;font-size:13px;color:#334155;">
        <strong>Time:</strong> ${escapeHtml(params.occurredAt)}<br />
        <strong>Device:</strong> ${escapeHtml(params.deviceSummary || 'Unknown device')}
      </td></tr>
    </table>
    <p style="margin:0;font-size:13px;color:#B45309;">If you did not perform this action, review your security settings immediately and switch ADMIN_AUTH_MODE back to Cloudflare Access mode.</p>`;

  const textBody = [
    'Hello Salikram,',
    '',
    heading,
    extra,
    '',
    `Time: ${params.occurredAt}`,
    `Device: ${params.deviceSummary || 'Unknown device'}`,
    '',
    'If you did not perform this action, review your security settings immediately and switch ADMIN_AUTH_MODE back to Cloudflare Access mode.',
    '',
    'Salikram Timalsina',
    'Private Administration Console',
  ].join('\n');

  return {
    subject,
    htmlBody: wrapSecurityEmailHtml({ title: subject, logoUrl: params.logoUrl, bodyHtml }),
    textBody,
    headers: { 'X-Auto-Response-Suppress': 'All', 'Auto-Submitted': 'auto-generated' },
  };
}

export function buildMfaChangedEmail(params: {
  action: 'enabled' | 'disabled' | 'recovery_regenerated';
  occurredAt: string;
  deviceSummary: string;
  logoUrl?: string;
}): { subject: string; htmlBody: string; textBody: string; headers: Record<string, string> } {
  const map = {
    enabled: {
      subject: 'Two-factor authentication enabled',
      message: 'Authenticator-app two-factor authentication (MFA) is now enabled on your Administration Console account.',
    },
    disabled: {
      subject: 'Two-factor authentication disabled',
      message: 'Two-factor authentication (MFA) has been disabled on your Administration Console account.',
    },
    recovery_regenerated: {
      subject: 'MFA recovery codes regenerated',
      message: 'A new set of single-use MFA recovery codes was generated and previous recovery codes were invalidated.',
    },
  };
  const info = map[params.action];
  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello Salikram,</p>
    <p style="margin:0 0 16px 0;">${escapeHtml(info.message)}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;margin:0 0 18px 0;">
      <tr><td style="padding:12px 16px;font-size:13px;color:#334155;">
        <strong>Time:</strong> ${escapeHtml(params.occurredAt)}<br />
        <strong>Device:</strong> ${escapeHtml(params.deviceSummary || 'Unknown device')}
      </td></tr>
    </table>
    <p style="margin:0;font-size:13px;color:#B45309;">If you did not perform this action, change your password immediately and revert ADMIN_AUTH_MODE to Access mode.</p>`;

  const textBody = [
    'Hello Salikram,',
    '',
    info.message,
    `Time: ${params.occurredAt}`,
    `Device: ${params.deviceSummary || 'Unknown device'}`,
    '',
    'If you did not perform this action, change your password immediately and revert ADMIN_AUTH_MODE to Access mode.',
    '',
    'Salikram Timalsina',
    'Private Administration Console',
  ].join('\n');

  return {
    subject: info.subject,
    htmlBody: wrapSecurityEmailHtml({ title: info.subject, logoUrl: params.logoUrl, bodyHtml }),
    textBody,
    headers: { 'X-Auto-Response-Suppress': 'All', 'Auto-Submitted': 'auto-generated' },
  };
}

export function resolveSecurityEmailProvider(
  env: EmailRuntimeEnv,
  customProvider?: EmailProvider
): EmailProvider | null {
  if (customProvider) return customProvider;
  const apiKey = (env.EXTERNAL_EMAIL_API_KEY || env.EMAIL_PROVIDER_API_KEY || '').trim();
  const endpoint = (env.EXTERNAL_EMAIL_ENDPOINT || '').trim();
  if (apiKey && endpoint && endpoint.startsWith('https://')) {
    return new ExternalTransactionalProvider({
      apiKey,
      endpoint,
      allowedSenders: [SECURITY_EMAIL_FROM, env.AUTOMATED_EMAIL_FROM || SECURITY_EMAIL_FROM],
    });
  }
  if (env.isProduction === false) {
    return new DevelopmentPreviewEmailProvider();
  }
  return null;
}

export async function sendSecurityEmail(params: {
  env: EmailRuntimeEnv;
  payload: SecurityEmailPayload;
  customProvider?: EmailProvider;
}): Promise<SendEmailResult> {
  const provider = resolveSecurityEmailProvider(params.env, params.customProvider);
  if (!provider) {
    return {
      ok: false,
      providerName: 'external_transactional',
      status: 'blocked_by_config',
      failureCode: 'SECURITY_EMAIL_PROVIDER_NOT_CONFIGURED',
      errorMessage: 'Transactional email provider (Resend) is not configured for security emails.',
      retryEligible: false,
      isPreview: false,
    };
  }
  return provider.send({
    id: params.payload.id,
    fromEmail: params.env.AUTOMATED_EMAIL_FROM || SECURITY_EMAIL_FROM,
    fromName: SECURITY_EMAIL_FROM_NAME,
    toEmail: params.payload.toEmail,
    replyTo: params.env.EMAIL_REPLY_TO || 'info@salikramtimalsina.com.np',
    subject: params.payload.subject,
    htmlBody: params.payload.htmlBody,
    textBody: params.payload.textBody,
    headers: params.payload.headers,
  });
}
