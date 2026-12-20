import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  Eye,
  Mail,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Send,
  Smartphone,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AUTOMATED_EMAIL_IDENTITY,
  buildBrandedEmailHtml,
  formatKathmanduTimestamp,
  type CommunicationSettings,
  type EmailProviderStatusInfo,
  type EmailTemplateRecord,
} from '../../shared/communication';
import type { NewsletterCampaignRecord, SubscriberRecord } from '../../shared/types';
import type { createAdminClient } from '../api';
import {
  CMS_BTN_DANGER,
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
  CmsEmptyState,
  CmsPageHeader,
  CmsToastBanner,
  ModuleTabs,
} from '../components/admin/CmsUi';

const TiptapArticleEditor = React.lazy(() =>
  import('../components/editor/TiptapArticleEditor').then((m) => ({ default: m.TiptapArticleEditor }))
);

type AdminClient = ReturnType<typeof createAdminClient>;

const NL_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'subscribers', label: 'Subscribers' },
  { id: 'pending', label: 'Pending Confirmation' },
  { id: 'active', label: 'Active Subscribers' },
  { id: 'unsubscribed', label: 'Unsubscribed' },
  { id: 'groups', label: 'Subscriber Groups' },
  { id: 'campaigns', label: 'Campaigns' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'sent', label: 'Sent' },
  { id: 'templates', label: 'Templates' },
  { id: 'reports', label: 'Reports' },
  { id: 'settings', label: 'Settings' },
] as const;

function emptyCampaign(): NewsletterCampaignRecord {
  return {
    id: '',
    campaignName: '',
    subject: '',
    previewText: '',
    headerImage: '',
    groupName: 'General',
    bodyHtml: '<p>Write your newsletter update here...</p>',
    plainText: '',
    status: 'draft',
    scheduledAt: null,
    recipientCount: 0,
    sentAt: null,
    createdAt: '',
    updatedAt: '',
  };
}

export function NewsletterCenterPage({
  client,
  activeTab: initialTab,
  onTabChange,
}: {
  client: AdminClient;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}) {
  const [tab, setTab] = useState<string>(initialTab || 'overview');
  const [subscribers, setSubscribers] = useState<SubscriberRecord[]>([]);
  const [campaigns, setCampaigns] = useState<NewsletterCampaignRecord[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [commSettings, setCommSettings] = useState<CommunicationSettings | null>(null);
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatusInfo | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editing, setEditing] = useState<NewsletterCampaignRecord | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [confirmSendCampaign, setConfirmSendCampaign] = useState<NewsletterCampaignRecord | null>(null);

  useEffect(() => {
    if (initialTab && NL_TABS.some((t) => t.id === initialTab)) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const switchTab = (next: string) => {
    setTab(next);
    onTabChange?.(next);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [subs, camps, emailSt, comm] = await Promise.all([
        client.listSubscribersExtended(),
        client.listNewsletterCampaigns(),
        client.fetchEmailStatus(),
        client.fetchCommBundle(),
      ]);
      setSubscribers(subs || []);
      setCampaigns(camps || []);
      setCommSettings(emailSt.settings);
      setProviderStatus(emailSt.status);
      setTemplates((comm.templates || []).filter((t) => t.category === 'newsletter'));
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to load newsletter workspace' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    const active = subscribers.filter((s) => s.status === 'verified');
    const pending = subscribers.filter((s) => s.status === 'pending');
    const unsub = subscribers.filter((s) => s.status === 'unsubscribed' || s.status === 'suppressed');
    const drafts = campaigns.filter((c) => c.status === 'draft');
    const scheduled = campaigns.filter((c) => c.status === 'scheduled');
    const sent = campaigns.filter((c) => c.status === 'sent');
    return {
      allSubs: subscribers.length,
      active: active.length,
      pending: pending.length,
      unsub: unsub.length,
      campaigns: campaigns.length,
      drafts: drafts.length,
      scheduled: scheduled.length,
      sent: sent.length,
    };
  }, [subscribers, campaigns]);

  const groupCounts = useMemo(() => {
    const map: Record<string, { total: number; verified: number; pending: number }> = {};
    for (const s of subscribers) {
      const g = s.groupName || 'General';
      if (!map[g]) map[g] = { total: 0, verified: 0, pending: 0 };
      map[g].total += 1;
      if (s.status === 'verified') map[g].verified += 1;
      if (s.status === 'pending') map[g].pending += 1;
    }
    return Object.entries(map).sort((a, b) => b[1].total - a[1].total);
  }, [subscribers]);

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (tab === 'pending' && s.status !== 'pending') return false;
      if (tab === 'active' && s.status !== 'verified') return false;
      if (tab === 'unsubscribed' && s.status !== 'unsubscribed' && s.status !== 'suppressed') return false;
      if (!q) return true;
      return `${s.email} ${s.name || ''} ${s.groupName || ''}`.toLowerCase().includes(q);
    });
  }, [subscribers, tab, search]);

  const filteredCampaigns = useMemo(() => {
    if (tab === 'drafts') return campaigns.filter((c) => c.status === 'draft');
    if (tab === 'scheduled') return campaigns.filter((c) => c.status === 'scheduled');
    if (tab === 'sent') return campaigns.filter((c) => c.status === 'sent');
    return campaigns;
  }, [campaigns, tab]);

  const handleSaveCampaign = async (targetStatus?: 'draft' | 'scheduled' | 'sent', record?: NewsletterCampaignRecord) => {
    const c = record || editing;
    if (!c) return;
    if (!c.subject.trim()) {
      setToast({ type: 'err', text: 'Campaign subject line is required.' });
      return;
    }
    setSaving(true);
    try {
      const nextStatus = targetStatus || c.status;
      if (nextStatus === 'sent' && !commSettings?.newsletterBulkProviderConfigured) {
        setToast({
          type: 'err',
          text: 'Bulk newsletter sending is blocked until an approved bulk email provider is configured. Campaign saved as draft instead.',
        });
        await client.saveNewsletterCampaign({ ...c, status: 'draft' });
      } else {
        await client.saveNewsletterCampaign({ ...c, status: nextStatus });
        setToast({
          type: 'ok',
          text:
            nextStatus === 'draft'
              ? 'Newsletter campaign saved as draft.'
              : nextStatus === 'scheduled'
              ? 'Newsletter campaign scheduled.'
              : 'Newsletter campaign marked sent.',
        });
      }
      setEditing(null);
      setConfirmSendCampaign(null);
      await load();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to save campaign' });
    } finally {
      setSaving(false);
    }
  };

  const handleResendConfirm = async (id: string) => {
    setSaving(true);
    try {
      const res = await client.resendSubscriberConfirmation(id);
      if (res.delivered) {
        setToast({ type: 'ok', text: res.note || 'Confirmation email sent.' });
      } else if (res.isPreview && res.ok) {
        setToast({ type: 'ok', text: res.note || 'Confirmation email captured in Development Preview (no real email sent).' });
      } else {
        setToast({ type: 'err', text: res.note || 'Email delivery is not configured. Confirmation has not been sent.' });
      }
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSubStatus = async (sub: SubscriberRecord, status: SubscriberRecord['status']) => {
    setSaving(true);
    try {
      await client.updateSubscriber(sub.id, { status });
      setToast({ type: 'ok', text: `Subscriber ${sub.email} updated to ${status}.` });
      await load();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!commSettings) return;
    setSaving(true);
    try {
      const res = await client.saveEmailSettings({
        newsletterDoubleOptIn: commSettings.newsletterDoubleOptIn,
        newsletterSendingEnabled: commSettings.newsletterSendingEnabled,
        newsletterConfirmationExpiryHours: commSettings.newsletterConfirmationExpiryHours,
      });
      setCommSettings(res.settings);
      setToast({ type: 'ok', text: 'Newsletter settings saved.' });
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const previewHtml = useMemo(() => {
    if (!editing) return '';
    return buildBrandedEmailHtml({
      title: editing.subject || 'Newsletter Preview',
      bodyHtml: editing.bodyHtml,
      footerText: commSettings?.autoReply?.footerText,
      logoUrl: commSettings?.autoReply?.brandLogoUrl,
      showHeader: commSettings?.autoReply?.brandHeaderEnabled,
    });
  }, [editing, commSettings]);

  const isSubscriberTab =
    tab === 'subscribers' || tab === 'pending' || tab === 'active' || tab === 'unsubscribed';
  const isCampaignTab = tab === 'campaigns' || tab === 'drafts' || tab === 'scheduled' || tab === 'sent';

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Newsletter Management Centre"
        subtitle="Double opt-in subscriber management, groups, token-secured unsubscribe protection, visual campaign drafting, and honest bulk-provider safeguards."
        actions={
          <>
            <a
              href="/api/admin/newsletter/export"
              className={CMS_BTN_SECONDARY}
              download="newsletter-subscribers.csv"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </a>
            <button type="button" onClick={load} className={CMS_BTN_SECONDARY} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button type="button" onClick={() => setEditing(emptyCampaign())} className={CMS_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Campaign</span>
            </button>
          </>
        }
      />

      {/* Bulk provider safeguard banner */}
      {!commSettings?.newsletterBulkProviderConfigured && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Bulk newsletter sending is safely paused.</strong> Cloudflare Email Routing / Workers{' '}
            <code className="font-mono">send_email</code> is designed for transactional mail and verified destinations,
            not mass newsletters. You can draft, preview, schedule, and manage subscribers here; live bulk dispatch
            requires configuring an approved external provider secret (e.g., Resend / Postmark / Brevo).
          </div>
        </div>
      )}

      <CmsToastBanner msg={toast} onClose={() => setToast(null)} />

      <ModuleTabs
        activeTab={tab}
        onChange={switchTab}
        tabs={NL_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          count:
            t.id === 'subscribers'
              ? counts.allSubs
              : t.id === 'pending'
              ? counts.pending
              : t.id === 'active'
              ? counts.active
              : t.id === 'unsubscribed'
              ? counts.unsub
              : t.id === 'campaigns'
              ? counts.campaigns
              : t.id === 'drafts'
              ? counts.drafts
              : t.id === 'scheduled'
              ? counts.scheduled
              : t.id === 'sent'
              ? counts.sent
              : undefined,
        }))}
      />

      {/* Overview */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] rounded-xl p-4">
              <div className="text-[11.5px] text-slate-500">Active Verified</div>
              <div className="text-2xl font-extrabold tabular-nums mt-0.5 text-emerald-600">{counts.active}</div>
            </div>
            <div className="bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] rounded-xl p-4">
              <div className="text-[11.5px] text-slate-500">Pending Confirmation</div>
              <div className="text-2xl font-extrabold tabular-nums mt-0.5 text-amber-600">{counts.pending}</div>
            </div>
            <div className="bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] rounded-xl p-4">
              <div className="text-[11.5px] text-slate-500">Campaign Drafts</div>
              <div className="text-2xl font-extrabold tabular-nums mt-0.5 text-[#155EEF]">{counts.drafts}</div>
            </div>
            <div className="bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] rounded-xl p-4">
              <div className="text-[11.5px] text-slate-500">Unsubscribed</div>
              <div className="text-2xl font-extrabold tabular-nums mt-0.5 text-slate-500">{counts.unsub}</div>
            </div>
          </div>

          <CmsCard title="Sender & Opt-In Safeguards">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-slate-500">Automated Identity</div>
                <div className="font-semibold mt-0.5">{AUTOMATED_EMAIL_IDENTITY.displayName}</div>
                <div className="font-mono text-[11px] text-[#155EEF]">{AUTOMATED_EMAIL_IDENTITY.email}</div>
              </div>
              <div>
                <div className="text-slate-500">Double Opt-In</div>
                <div className="font-semibold mt-0.5">
                  {commSettings?.newsletterDoubleOptIn !== false ? 'Enabled (Recommended)' : 'Disabled'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Provider Mode</div>
                <div className="font-semibold mt-0.5">
                  {providerStatus?.statusLabel || 'Disabled'}
                </div>
              </div>
            </div>
          </CmsCard>
        </div>
      )}

      {/* Subscribers Tables */}
      {isSubscriberTab && (
        <CmsCard
          title="Subscriber Directory"
          subtitle="Unsubscribe links require each subscriber's private random token — email-only unsubscribing is disabled to protect privacy."
          actions={
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email, name, or group..."
              className={`${CMS_INPUT_CLS} w-64`}
            />
          }
        >
          {filteredSubs.length === 0 ? (
            <CmsEmptyState
              title="No subscribers match this view"
              description="New visitors subscribing via the homepage or footer appear here as Pending Confirmation when double opt-in is enabled."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Subscriber</th>
                    <th className="py-2 pr-3">Group</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Consent</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {filteredSubs.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#07203F]/50">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-[#101828] dark:text-white">{s.email}</div>
                        {s.name && <div className="text-[11px] text-slate-500">{s.name}</div>}
                      </td>
                      <td className="py-2.5 pr-3">{s.groupName || 'General'}</td>
                      <td className="py-2.5 pr-3 capitalize">
                        <span
                          className={`font-semibold ${
                            s.status === 'verified'
                              ? 'text-emerald-600'
                              : s.status === 'pending'
                              ? 'text-amber-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {s.status === 'verified' ? 'Active' : s.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] text-slate-500 whitespace-nowrap">
                        {formatKathmanduTimestamp(s.confirmedAt || s.consentAt || s.createdAt)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                        {s.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleResendConfirm(s.id)}
                            disabled={saving}
                            className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] hover:bg-slate-50 dark:hover:bg-[#0A2547] font-semibold"
                          >
                            Resend Confirm
                          </button>
                        )}
                        {s.status !== 'unsubscribed' ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateSubStatus(s, 'unsubscribed')}
                            className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 font-semibold"
                          >
                            Unsubscribe
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateSubStatus(s, 'pending')}
                            className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] hover:bg-slate-50 dark:hover:bg-[#0A2547] font-semibold"
                          >
                            Set Pending
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CmsCard>
      )}

      {/* Groups */}
      {tab === 'groups' && (
        <CmsCard title="Subscriber Groups">
          {groupCounts.length === 0 ? (
            <CmsEmptyState title="No subscriber groups yet" description="Groups appear automatically as visitors subscribe." />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {groupCounts.map(([name, stats]) => (
                <div key={name} className="p-4 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-1">
                  <div className="font-display font-bold text-sm">{name}</div>
                  <div className="text-xs text-slate-500">
                    Total: <strong>{stats.total}</strong> · Active: <strong className="text-emerald-600">{stats.verified}</strong> · Pending: <strong className="text-amber-600">{stats.pending}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      )}

      {/* Campaigns */}
      {isCampaignTab && (
        <CmsCard
          title="Newsletter Campaigns"
          subtitle="Draft with the visual rich text editor, preview on desktop & mobile, and review before dispatching."
        >
          {filteredCampaigns.length === 0 ? (
            <CmsEmptyState
              title="No campaigns in this view"
              description="Create your first newsletter campaign draft."
              action={
                <button type="button" onClick={() => setEditing(emptyCampaign())} className={CMS_BTN_PRIMARY}>
                  <Plus className="w-3.5 h-3.5" /> Create Campaign
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
              {filteredCampaigns.map((c) => (
                <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-sm text-[#101828] dark:text-white truncate">{c.subject}</div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-3">
                      <span className="capitalize font-semibold">{c.status}</span>
                      <span>Group: {c.groupName || 'General'}</span>
                      <span>Recipients: {c.recipientCount || 0}</span>
                      {c.scheduledAt && <span>Scheduled: {formatKathmanduTimestamp(c.scheduledAt)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button type="button" onClick={() => setEditing({ ...c })} className={CMS_BTN_SECONDARY}>
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    {c.status !== 'sent' && (
                      <button
                        type="button"
                        onClick={() => setConfirmSendCampaign(c)}
                        className={CMS_BTN_PRIMARY}
                      >
                        <Send className="w-3.5 h-3.5" /> Send
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Delete campaign"
                      onClick={async () => {
                        await client.deleteNewsletterCampaign(c.id);
                        setToast({ type: 'ok', text: 'Campaign deleted.' });
                        await load();
                      }}
                      className="p-2 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      )}

      {/* Templates */}
      {tab === 'templates' && (
        <CmsCard title="Newsletter Email Templates" subtitle="Edit confirmation, welcome, and digest templates in Messages & Email → Email Templates.">
          <div className="space-y-2.5 text-xs">
            {templates.length === 0 ? (
              <p className="text-slate-500">Default templates loaded automatically.</p>
            ) : (
              templates.map((t) => (
                <div key={t.key} className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">{t.name}</div>
                    <div className="text-[11px] text-slate-500">Subject: {t.subject}</div>
                  </div>
                  <span className={t.enabled ? 'text-emerald-600 font-semibold' : 'text-slate-400'}>
                    {t.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              ))
            )}
          </div>
        </CmsCard>
      )}

      {/* Reports */}
      {tab === 'reports' && (
        <CmsCard title="Newsletter Reports" subtitle="Honest delivery metrics — no estimated open rates or fabricated statistics are shown.">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500">Verification Rate</div>
              <div className="text-2xl font-extrabold tabular-nums mt-1">
                {counts.allSubs > 0 ? `${Math.round((counts.active / counts.allSubs) * 100)}%` : '0%'}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500">Total Campaigns Sent</div>
              <div className="text-2xl font-extrabold tabular-nums mt-1">{counts.sent}</div>
            </div>
            <div className="p-4 rounded-xl border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-slate-500">Unsubscribed Total</div>
              <div className="text-2xl font-extrabold tabular-nums mt-1">{counts.unsub}</div>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Settings */}
      {tab === 'settings' && commSettings && (
        <CmsCard
          title="Newsletter Preferences"
          actions={
            <button type="button" onClick={handleSaveSettings} disabled={saving} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" /> Save Settings
            </button>
          }
        >
          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={commSettings.newsletterDoubleOptIn}
                onChange={(e) => setCommSettings({ ...commSettings, newsletterDoubleOptIn: e.target.checked })}
              />
              Require double opt-in confirmation for new subscribers (Recommended)
            </label>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={commSettings.newsletterSendingEnabled}
                onChange={(e) => setCommSettings({ ...commSettings, newsletterSendingEnabled: e.target.checked })}
              />
              Allow automated newsletter confirmation / welcome emails when provider is ready
            </label>
            <div className="max-w-xs pt-1">
              <label htmlFor="nl-expiry-hours" className="block font-semibold mb-1">
                Confirmation Link Expiry (hours)
              </label>
              <input
                id="nl-expiry-hours"
                type="number"
                min={1}
                max={168}
                value={commSettings.newsletterConfirmationExpiryHours || 48}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(168, Number(e.target.value) || 48));
                  setCommSettings({ ...commSettings, newsletterConfirmationExpiryHours: val });
                }}
                className={CMS_INPUT_CLS}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Single-use double opt-in confirmation tokens remain valid between 1 and 168 hours (default 48h).
              </p>
            </div>
            <p className="text-slate-500">
              Unsubscribe token protection is permanently enforced server-side so visitors cannot unsubscribe other people by guessing an email address.
            </p>
          </div>
        </CmsCard>
      )}

      {/* Campaign Visual Editor Modal */}
      {editing && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E4E7EC] dark:border-[#123661] pb-3">
              <h2 className="font-display font-bold text-base">
                {editing.id ? 'Edit Newsletter Campaign' : 'New Newsletter Campaign'}
              </h2>
              <button type="button" aria-label="Close editor" onClick={() => setEditing(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
              <div className="lg:col-span-7 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Subject Line *</label>
                    <input
                      className={CMS_INPUT_CLS}
                      value={editing.subject}
                      onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                      placeholder="Latest reflections & updates"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Target Group</label>
                    <input
                      className={CMS_INPUT_CLS}
                      value={editing.groupName}
                      onChange={(e) => setEditing({ ...editing, groupName: e.target.value })}
                      placeholder="General"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Preview Text</label>
                  <input
                    className={CMS_INPUT_CLS}
                    value={editing.previewText || ''}
                    onChange={(e) => setEditing({ ...editing, previewText: e.target.value })}
                    placeholder="Short snippet shown in inbox lists"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Newsletter Body</label>
                  <Suspense fallback={<div className="p-4 text-slate-400">Loading editor...</div>}>
                    <TiptapArticleEditor
                      client={client}
                      value={editing.bodyHtml}
                      onChange={(html) => setEditing({ ...editing, bodyHtml: html })}
                    />
                  </Suspense>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Schedule For (optional)</label>
                  <input
                    type="datetime-local"
                    className={CMS_INPUT_CLS}
                    value={editing.scheduledAt ? editing.scheduledAt.slice(0, 16) : ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                      })
                    }
                  />
                </div>
              </div>

              <div className="lg:col-span-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-[#155EEF]" /> Sandboxed Preview
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('desktop')}
                      className={`p-1.5 rounded ${previewDevice === 'desktop' ? 'bg-[#155EEF] text-white' : 'border border-[#CBD5E1] dark:border-[#1E497A]'}`}
                      aria-label="Desktop preview"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice('mobile')}
                      className={`p-1.5 rounded ${previewDevice === 'mobile' ? 'bg-[#155EEF] text-white' : 'border border-[#CBD5E1] dark:border-[#1E497A]'}`}
                      aria-label="Mobile preview"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="border border-[#E4E7EC] dark:border-[#123661] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#021226] p-2">
                  <iframe
                    title="Newsletter preview"
                    sandbox=""
                    srcDoc={previewHtml}
                    className={`bg-white rounded-lg mx-auto block border-0 ${previewDevice === 'mobile' ? 'w-[340px] h-[440px]' : 'w-full h-[440px]'}`}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E4E7EC] dark:border-[#123661]">
              <button type="button" onClick={() => setEditing(null)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button type="button" disabled={saving} onClick={() => handleSaveCampaign('draft')} className={CMS_BTN_SECONDARY}>
                <Save className="w-3.5 h-3.5" /> Save Draft
              </button>
              {editing.scheduledAt && (
                <button type="button" disabled={saving} onClick={() => handleSaveCampaign('scheduled')} className={CMS_BTN_SECONDARY}>
                  Schedule Campaign
                </button>
              )}
              <button type="button" disabled={saving} onClick={() => setConfirmSendCampaign(editing)} className={CMS_BTN_PRIMARY}>
                <Send className="w-3.5 h-3.5" /> Send Campaign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Send Confirmation */}
      {confirmSendCampaign && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-5 space-y-4">
            <h3 className="font-display font-bold text-base">Confirm Newsletter Dispatch</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Campaign: <strong>{confirmSendCampaign.subject}</strong>
              <br />
              {commSettings?.newsletterBulkProviderConfigured
                ? 'Ready to send to verified subscribers in the selected group.'
                : 'No bulk email provider is currently configured. Confirming will safely keep this campaign as a Draft and alert you without sending any real emails.'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmSendCampaign(null)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCampaign('sent', confirmSendCampaign)}
                className={commSettings?.newsletterBulkProviderConfigured ? CMS_BTN_PRIMARY : CMS_BTN_DANGER}
              >
                {commSettings?.newsletterBulkProviderConfigured ? 'Confirm & Send' : 'Acknowledge & Keep Draft'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
