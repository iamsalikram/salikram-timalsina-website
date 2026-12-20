import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  AUTOMATED_EMAIL_IDENTITY,
  OFFICIAL_EMAIL_IDENTITY,
  formatKathmanduTimestamp,
  type AutomationExecutionRecord,
  type AutomationRuleRecord,
  type CommunicationSettings,
  type EmailProviderStatusInfo,
} from '../../shared/communication';
import type { createAdminClient } from '../api';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CmsCard,
  CmsToastBanner,
} from '../components/admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

export function EmailIntegrationsSection({ client }: { client: AdminClient }) {
  const [status, setStatus] = useState<EmailProviderStatusInfo | null>(null);
  const [settings, setSettings] = useState<CommunicationSettings | null>(null);
  const [rules, setRules] = useState<AutomationRuleRecord[]>([]);
  const [history, setHistory] = useState<AutomationExecutionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmTest, setConfirmTest] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [em, auto] = await Promise.all([client.fetchEmailStatus(), client.fetchAutomations()]);
      setStatus(em.status);
      setSettings(em.settings);
      setRules(auto.rules || []);
      setHistory(auto.history || []);
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to load email & automation status' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleToggleRule = async (rule: AutomationRuleRecord) => {
    try {
      const updated = await client.updateAutomationRule(rule.id, { enabled: !rule.enabled });
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setToast({ type: 'ok', text: `${rule.name} ${updated.enabled ? 'enabled' : 'paused'}.` });
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    }
  };

  const handleSendTest = async () => {
    setConfirmTest(false);
    setSendingTest(true);
    try {
      const res = await client.sendTestEmail('admin_contact_notification', true);
      if (res.providerStatus) setStatus(res.providerStatus);
      if (res.ok) {
        setToast({
          type: 'ok',
          text: res.isPreview
            ? `Test email recorded in Development Preview (${res.emailStatus || 'preview_only'}) — NO REAL EMAIL SENT.`
            : `Test administrator email accepted by provider (${res.emailStatus || 'accepted'}).`,
        });
      } else {
        setToast({
          type: 'err',
          text: `${res.error || 'Email provider did not accept test email.'}${res.emailStatus ? ` [${res.emailStatus}]` : ''}`,
        });
      }
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-4">
      <CmsToastBanner msg={toast} onClose={() => setToast(null)} />

      <CmsCard
        title="Email Communication & Provider Status"
        subtitle="Non-secret configuration status for Cloudflare Email Routing, Workers send_email binding, and optional external providers."
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={load} className={CMS_BTN_SECONDARY} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmTest(true)}
              disabled={sendingTest}
              className={CMS_BTN_PRIMARY}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingTest ? 'Sending...' : 'Test Administrator Email'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {status?.isDevelopmentPreview && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>PREVIEW ONLY — NO REAL EMAIL SENT in local development preview.</span>
            </div>
          )}
          {status?.configError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200 flex items-start gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Configuration warning:</strong> {status.configError}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#155EEF]" /> Official Correspondence
                </span>
                <span className="text-[10.5px] font-semibold text-emerald-600">Identity Ready</span>
              </div>
              <div className="font-semibold">{OFFICIAL_EMAIL_IDENTITY.displayName}</div>
              <div className="font-mono text-[#155EEF]">{OFFICIAL_EMAIL_IDENTITY.email}</div>
              <p className="text-slate-500 text-[11px]">{OFFICIAL_EMAIL_IDENTITY.purpose}</p>
            </div>

            <div className="p-3.5 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#155EEF]" /> Automated Website Identity
                </span>
                <span className="text-[10.5px] font-semibold text-emerald-600">Identity Ready</span>
              </div>
              <div className="font-semibold">{AUTOMATED_EMAIL_IDENTITY.displayName}</div>
              <div className="font-mono text-[#155EEF]">{AUTOMATED_EMAIL_IDENTITY.email}</div>
              <p className="text-slate-500 text-[11px]">
                Default Reply-To: <span className="font-mono">{AUTOMATED_EMAIL_IDENTITY.defaultReplyTo}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500 text-[11px]">Effective Sending Mode</div>
              <div className="font-bold mt-0.5">{status?.statusLabel || 'Disabled'}</div>
              <div className="text-[10.5px] text-slate-500 mt-0.5 font-mono">
                {status?.sendingMode || 'disabled'}
              </div>
              {status?.controlledBy && (
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  Controlled by: <strong className="text-slate-700 dark:text-slate-200">{status.controlledBy}</strong>
                </div>
              )}
            </div>
            <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500 text-[11px]">Cloudflare send_email Binding</div>
              <div className={`font-bold mt-0.5 flex items-center gap-1 ${status?.cfEmailBindingPresent ? 'text-emerald-600' : 'text-amber-600'}`}>
                {status?.cfEmailBindingPresent ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                <span>{status?.cfEmailBindingPresent ? 'Bound (EMAIL)' : 'Not Bound'}</span>
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">
                Env provider: <code className="font-mono">{status?.envProvider || '(unset)'}</code>
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500 text-[11px]">External Transactional API</div>
              <div className="font-bold mt-0.5">
                {status?.externalProviderConfigured ? 'Secret Configured' : 'Not Configured'}
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">
                Env mode: <code className="font-mono">{status?.envSendingMode || '(unset)'}</code>
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500 text-[11px]">Bulk Newsletter Provider</div>
              <div className="font-bold mt-0.5">
                {settings?.newsletterBulkProviderConfigured ? 'Configured' : 'Not Configured'}
              </div>
              <div className="text-[10.5px] text-slate-500 mt-0.5">
                Admin dest: {status?.adminDestinationConfigured ? 'Configured' : 'Not set'}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661] text-[11.5px] text-slate-600 dark:text-slate-300 space-y-1">
            <div>
              <strong>Cloudflare Email Routing:</strong> Existing forwarding for{' '}
              <code className="font-mono">info@salikramtimalsina.com.np</code> is preserved untouched. Private forwarding
              destination addresses are never exposed in public API responses or client code.
            </div>
            <div>
              <strong>Production Limits:</strong> Free-tier Workers{' '}
              <code className="font-mono">send_email</code> supports transactional notifications to verified destination
              addresses unless an external transactional provider secret is configured. See{' '}
              <code className="font-mono">EMAIL_SETUP.md</code> for step-by-step setup.
            </div>
          </div>
        </div>
      </CmsCard>

      {/* Automations Rules */}
      <CmsCard
        title="Website Automation Rules"
        subtitle="Enable or pause event-driven automations for content publishing, contact acknowledgments, newsletter confirmations, and system alerts."
      >
        <div className="space-y-2.5 text-xs">
          {rules.length === 0 ? (
            <p className="text-slate-500">No automation rules loaded yet.</p>
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#155EEF]" />
                    <span>{r.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{r.description}</div>
                  <div className="text-[10.5px] font-mono text-slate-400">
                    Trigger: {r.triggerEvent} → Action: {r.actionType}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleRule(r)}
                  className={r.enabled ? CMS_BTN_PRIMARY : CMS_BTN_SECONDARY}
                >
                  {r.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            ))
          )}
        </div>

        {history.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#E4E7EC] dark:border-[#123661]">
            <h4 className="font-semibold text-xs mb-2">Recent Automation Executions</h4>
            <div className="space-y-1.5 text-[11px]">
              {history.slice(0, 10).map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                  <span className="truncate">
                    <strong>{h.ruleId}</strong> · {h.triggerEvent} ({h.status})
                  </span>
                  <span className="text-slate-400 whitespace-nowrap">{formatKathmanduTimestamp(h.executedAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CmsCard>

      {confirmTest && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-5 space-y-4">
            <h3 className="font-display font-bold text-base">Send Test Administrator Email?</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {status?.isDevelopmentPreview
                ? 'Development Preview mode is active — this will record a simulated preview log without sending any real email.'
                : 'This will send a single test administrator email using the active server email provider to the configured ADMIN_NOTIFICATION_EMAIL destination.'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmTest(false)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button type="button" onClick={handleSendTest} className={CMS_BTN_PRIMARY}>
                Send Test Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
