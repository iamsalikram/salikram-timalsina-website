import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Inbox,
  Mail,
  MailOpen,
  Monitor,
  PenSquare,
  RefreshCw,
  Reply,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldAlert,
  Smartphone,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  AUTOMATED_EMAIL_IDENTITY,
  OFFICIAL_EMAIL_IDENTITY,
  formatKathmanduTimestamp,
  renderEmailTemplate,
  safeHtmlToPlainText,
  type CommunicationSettings,
  type EmailOutboxRecord,
  type EmailProviderStatusInfo,
  type EmailTemplateRecord,
} from '../../shared/communication';
import type { MessageRecord } from '../../shared/types';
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

const COMM_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'unread', label: 'Unread' },
  { id: 'starred', label: 'Starred' },
  { id: 'replied', label: 'Replied' },
  { id: 'sent', label: 'Sent' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'archived', label: 'Archived' },
  { id: 'spam', label: 'Spam' },
  { id: 'trash', label: 'Trash' },
  { id: 'templates', label: 'Email Templates' },
  { id: 'auto-replies', label: 'Automatic Replies' },
  { id: 'logs', label: 'Delivery Logs' },
  { id: 'settings', label: 'Settings' },
] as const;

const TEMPLATE_VARS = [
  '{{visitor_name}}',
  '{{visitor_email}}',
  '{{subject}}',
  '{{category}}',
  '{{reference_number}}',
  '{{submission_date}}',
  '{{website_name}}',
  '{{website_url}}',
  '{{official_email}}',
  '{{current_year}}',
];

function StatusPill({ status, isPreview }: { status?: string | null; isPreview?: boolean }) {
  const s = (status || 'pending').toLowerCase();
  if (isPreview || s === 'preview_only' || s === 'preview_sent') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
        PREVIEW ONLY — NO REAL EMAIL SENT
      </span>
    );
  }
  const map: Record<string, string> = {
    accepted: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    delivered: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    stored: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
    saved: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
    queued: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300',
    retry_scheduled: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    failed: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
    blocked_by_config: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    unavailable_provider_restricted: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    disabled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${map[s] || map.disabled}`}>
      {s.replace(/_/g, ' ')}
    </span>
  );
}

export function MessagesEmailPage({
  client,
  activeTab,
  onTabChange,
  onChanged,
}: {
  client: AdminClient;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onChanged?: () => Promise<void> | void;
}) {
  const initialTab = COMM_TABS.some((t) => t.id === activeTab) ? (activeTab as string) : 'inbox';
  const [tab, setTabState] = useState<string>(initialTab);
  const setTab = (next: string) => {
    setTabState(next);
    onTabChange?.(next);
  };

  useEffect(() => {
    if (activeTab && COMM_TABS.some((t) => t.id === activeTab)) {
      setTabState(activeTab);
    }
  }, [activeTab]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [commSettings, setCommSettings] = useState<CommunicationSettings | null>(null);
  const [providerStatus, setProviderStatus] = useState<EmailProviderStatusInfo | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [outbox, setOutbox] = useState<EmailOutboxRecord[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [folderCounts, setFolderCounts] = useState<Record<string, number>>({});

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [thread, setThread] = useState<EmailOutboxRecord[]>([]);
  const [noteDraft, setNoteDraft] = useState('');

  // Compose / Reply drawer state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeMode, setComposeMode] = useState<'compose' | 'reply'>('compose');
  const [composeFrom, setComposeFrom] = useState(OFFICIAL_EMAIL_IDENTITY.email);
  const [composeTo, setComposeTo] = useState('');
  const [composeCc, setComposeCc] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeHtml, setComposeHtml] = useState('<p></p>');
  const [composeScheduledAt, setComposeScheduledAt] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  // Template editor state
  const [editingTplKey, setEditingTplKey] = useState('contact_acknowledgment');
  const [tplPreviewDevice, setTplPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [tplDraft, setTplDraft] = useState<EmailTemplateRecord | null>(null);

  const loadBundle = async () => {
    setLoading(true);
    try {
      const b = await client.fetchCommBundle();
      setCommSettings(b.settings);
      setProviderStatus(b.providerStatus);
      setMessages(b.messages || []);
      setOutbox(b.outbox || []);
      setTemplates(b.templates || []);
      setFolderCounts(b.folderCounts || {});
      if (!tplDraft && b.templates?.length) {
        setTplDraft(b.templates.find((t) => t.key === editingTplKey) || b.templates[0]);
      }
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to load Messages & Email.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBundle().catch(() => {});
  }, []);

  const selectedMessage = useMemo(
    () => messages.find((m) => m.id === selectedMsgId) || null,
    [messages, selectedMsgId]
  );

  useEffect(() => {
    if (!selectedMsgId) {
      setThread([]);
      setNoteDraft('');
      return;
    }
    client
      .fetchMessageThread(selectedMsgId)
      .then((res) => {
        setThread(res.thread || []);
        setNoteDraft(res.message?.internalNotes || '');
      })
      .catch(() => {});
  }, [selectedMsgId]);

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((m) => {
      if (tab === 'unread' && (m.status !== 'unread' || m.folder === 'trash' || m.folder === 'spam')) return false;
      if (tab === 'starred' && (!m.starred || m.folder === 'trash')) return false;
      if (tab === 'replied' && (m.status !== 'replied' || m.folder === 'trash')) return false;
      if (tab === 'archived' && m.status !== 'archived' && m.folder !== 'archived') return false;
      if (tab === 'spam' && m.status !== 'spam' && m.folder !== 'spam') return false;
      if (tab === 'trash' && m.folder !== 'trash') return false;
      if (tab === 'inbox' && (m.status === 'archived' || m.status === 'spam' || m.folder === 'trash' || m.folder === 'archived' || m.folder === 'spam')) return false;
      if (!q) return true;
      return `${m.senderName} ${m.senderEmail} ${m.subject} ${m.body} ${m.referenceNumber || ''} ${m.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [messages, tab, search]);

  const filteredOutbox = useMemo(() => {
    const q = search.trim().toLowerCase();
    return outbox.filter((o) => {
      if (tab === 'drafts' && o.status !== 'draft') return false;
      if (tab === 'scheduled' && !(o.folder === 'scheduled' && o.status === 'queued')) return false;
      if (tab === 'sent' && o.status === 'draft') return false;
      if (!q) return true;
      return `${o.toEmail} ${o.senderEmail} ${o.subject} ${o.status} ${o.triggerEvent || ''}`.toLowerCase().includes(q);
    });
  }, [outbox, tab, search]);

  const isFolderView = ['inbox', 'unread', 'starred', 'replied', 'archived', 'spam', 'trash'].includes(tab);
  const isOutboxFolderView = ['sent', 'drafts', 'scheduled'].includes(tab);

  const openComposeNew = () => {
    setComposeMode('compose');
    setComposeFrom(OFFICIAL_EMAIL_IDENTITY.email);
    setComposeTo('');
    setComposeCc('');
    setComposeSubject('');
    const sig = commSettings?.signatureTemplates?.find((s) => s.isDefault)?.html || '';
    setComposeHtml(`<p></p>${sig}`);
    setComposeScheduledAt('');
    setComposeOpen(true);
  };

  const openReply = (msg: MessageRecord) => {
    setComposeMode('reply');
    setComposeFrom(OFFICIAL_EMAIL_IDENTITY.email);
    setComposeTo(msg.senderEmail);
    setComposeCc('');
    setComposeSubject(`Re: ${msg.subject}${msg.referenceNumber ? ` [${msg.referenceNumber}]` : ''}`);
    const sig = commSettings?.signatureTemplates?.find((s) => s.isDefault)?.html || '';
    setComposeHtml(`<p>Dear ${msg.senderName},</p><p></p>${sig}`);
    setComposeScheduledAt('');
    setComposeOpen(true);
  };

  const handleComposeSubmit = async (action: 'draft' | 'schedule' | 'send') => {
    setBusy(true);
    setToast(null);
    try {
      const payload = {
        action,
        fromEmail: composeFrom,
        toEmail: composeTo,
        ccEmails: composeCc || undefined,
        subject: composeSubject,
        htmlBody: composeHtml,
        textBody: safeHtmlToPlainText(composeHtml),
        scheduledAt: action === 'schedule' ? composeScheduledAt : null,
        confirmSend: action === 'send',
      };
      const res =
        composeMode === 'reply' && selectedMessage
          ? await client.replyToMessage(selectedMessage.id, payload)
          : await client.composeEmail(payload);
      if (!res.ok) {
        setToast({ type: 'err', text: res.error || 'Could not process email.' });
      } else {
        setToast({
          type: 'ok',
          text: res.isPreview
            ? 'PREVIEW ONLY — NO REAL EMAIL SENT. Stored in local preview outbox.'
            : action === 'draft'
              ? 'Email draft saved.'
              : action === 'schedule'
                ? 'Email scheduled in outbox queue.'
                : res.outbox?.status === 'blocked_by_config'
                  ? 'Outbound sending is disabled. Saved as blocked draft — use Copy Reply or Open Email App.'
                  : 'Email accepted by configured provider.',
        });
        setComposeOpen(false);
        setConfirmSendOpen(false);
        await loadBundle();
        await onChanged?.();
      }
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const updateMsg = async (id: string, patch: Partial<MessageRecord>) => {
    try {
      await client.updateMessage(id, patch);
      await loadBundle();
      await onChanged?.();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    }
  };

  const handleBulk = async (action: 'read' | 'unread' | 'star' | 'archive' | 'spam' | 'trash' | 'restore' | 'delete') => {
    if (!selectedIds.size) return;
    setBusy(true);
    try {
      await client.bulkUpdateMessages(Array.from(selectedIds), action);
      setSelectedIds(new Set());
      setToast({ type: 'ok', text: `Applied "${action}" to ${selectedIds.size} message(s).` });
      await loadBundle();
      await onChanged?.();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async (patch: Partial<CommunicationSettings>, msg = 'Communication settings saved.') => {
    setBusy(true);
    setToast(null);
    try {
      const res = await client.saveEmailSettings(patch);
      setCommSettings(res.settings);
      setProviderStatus(res.status);
      setToast({ type: 'ok', text: msg });
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const renderedTemplatePreview = useMemo(() => {
    if (!tplDraft) return null;
    return renderEmailTemplate(
      tplDraft,
      {
        visitor_name: 'Aarav Sharma',
        visitor_email: 'reader@example.com',
        subject: 'Question about productivity resources',
        category: 'General Inquiry',
        reference_number: 'ST-20261219-0001',
        submission_date: 'Dec 19, 2026, 10:15 AM NPT',
        website_name: 'Salikram Timalsina',
        website_url: 'https://salikramtimalsina.com.np',
        official_email: OFFICIAL_EMAIL_IDENTITY.email,
        message: 'Sample message preview shown only in administrator notifications.',
        confirm_url: 'https://salikramtimalsina.com.np/newsletter/confirm?token=preview',
        unsubscribe_url: 'https://salikramtimalsina.com.np/newsletter/unsubscribe?token=preview',
        expiry_hours: String(commSettings?.newsletterConfirmationExpiryHours || 48),
      },
      { allowMessageVariable: tplDraft.key === 'admin_contact_notification' || tplDraft.key === 'system_alert' }
    );
  }, [tplDraft, commSettings?.newsletterConfirmationExpiryHours]);

  if (loading && !commSettings) {
    return <div className="p-10 text-center text-xs text-slate-500">Loading Messages & Email Centre...</div>;
  }

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Messages & Email"
        subtitle="Unified inbox, official replies, automatic acknowledgments, branded templates, and delivery queue."
        meta={
          providerStatus?.isDevelopmentPreview
            ? 'PREVIEW ONLY — NO REAL EMAIL SENT'
            : providerStatus?.statusLabel || 'Disabled'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => loadBundle()} className={CMS_BTN_SECONDARY}>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button type="button" onClick={openComposeNew} className={CMS_BTN_PRIMARY}>
              <PenSquare className="w-3.5 h-3.5" />
              <span>Compose Email</span>
            </button>
          </div>
        }
      />

      {providerStatus?.isDevelopmentPreview && (
        <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            <strong>PREVIEW ONLY — NO REAL EMAIL SENT:</strong> Local development captures outbound emails inside the preview outbox. Production uses native Cloudflare Email Sending when configured.
          </span>
        </div>
      )}

      <ModuleTabs
        activeTab={tab}
        onChange={setTab}
        tabs={COMM_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          count: folderCounts[t.id],
        }))}
      />

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      {/* Overview */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Unread Messages</div>
              <div className="text-2xl font-display font-bold mt-1 tabular-nums">{folderCounts.unread || 0}</div>
              <button type="button" onClick={() => setTab('unread')} className="text-[11px] font-semibold text-[#155EEF] mt-1">
                Open Unread →
              </button>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Outbound Provider</div>
              <div className="text-lg font-display font-bold mt-1">{providerStatus?.statusLabel || 'Disabled'}</div>
              <div className="text-[11px] text-[#667085] mt-1 truncate">{providerStatus?.provider}</div>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Sent / Drafts</div>
              <div className="text-2xl font-display font-bold mt-1 tabular-nums">
                {folderCounts.sent || 0} / {folderCounts.drafts || 0}
              </div>
              <button type="button" onClick={() => setTab('logs')} className="text-[11px] font-semibold text-[#155EEF] mt-1">
                View Delivery Logs →
              </button>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]">
              <div className="text-xs text-[#667085] dark:text-slate-400">Visitor Auto-Reply</div>
              <div className="text-lg font-display font-bold mt-1">
                {commSettings?.autoReply.contactAcknowledgmentEnabled ? 'Enabled' : 'Disabled'}
              </div>
              <button type="button" onClick={() => setTab('auto-replies')} className="text-[11px] font-semibold text-[#155EEF] mt-1">
                Configure →
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <CmsCard title="Configured Email Identities">
              <div className="space-y-2.5 text-xs">
                {[OFFICIAL_EMAIL_IDENTITY, AUTOMATED_EMAIL_IDENTITY].map((idn) => (
                  <div key={idn.key} className="p-3 rounded-lg border border-[#E4E7EC] dark:border-[#123661]">
                    <div className="font-bold text-[#101828] dark:text-white">{idn.displayName}</div>
                    <div className="font-mono text-[#155EEF]">{idn.email}</div>
                    <div className="text-[#667085] dark:text-slate-400 mt-1">{idn.purpose}</div>
                  </div>
                ))}
              </div>
            </CmsCard>
            <CmsCard title="Provider Readiness & Limitations">
              <div className="space-y-2 text-xs text-[#344054] dark:text-slate-300">
                <p>{providerStatus?.message}</p>
                <p className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661] text-[11px]">
                  {providerStatus?.freePlanNote}
                </p>
              </div>
            </CmsCard>
          </div>
        </div>
      )}

      {/* 3-Panel Desktop Inbox / Folder View */}
      {isFolderView && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* Left Panel: Folders */}
          <div className="lg:col-span-2 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-2 space-y-0.5 text-xs">
            {[
              { id: 'inbox', label: 'Inbox', icon: Inbox },
              { id: 'unread', label: 'Unread', icon: Mail },
              { id: 'starred', label: 'Starred', icon: Star },
              { id: 'replied', label: 'Replied', icon: Reply },
              { id: 'sent', label: 'Sent', icon: Send },
              { id: 'drafts', label: 'Drafts', icon: FileText },
              { id: 'scheduled', label: 'Scheduled', icon: Clock },
              { id: 'archived', label: 'Archived', icon: Archive },
              { id: 'spam', label: 'Spam', icon: ShieldAlert },
              { id: 'trash', label: 'Trash', icon: Trash2 },
            ].map((f) => {
              const Icon = f.icon;
              const active = tab === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTab(f.id)}
                  className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-[#EEF4FF] dark:bg-[#0A2B55] text-[#155EEF] dark:text-sky-300 font-semibold'
                      : 'text-[#475467] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#072347]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5" />
                    <span>{f.label}</span>
                  </span>
                  {(folderCounts[f.id] || 0) > 0 && (
                    <span className="text-[10px] font-bold tabular-nums">{folderCounts[f.id]}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Middle Panel: Message List */}
          <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] overflow-hidden">
            <div className="p-2.5 border-b border-[#E4E7EC] dark:border-[#123661] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search sender, subject, ref..."
                  className={`${CMS_INPUT_CLS} pl-8`}
                />
              </div>
              {selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="font-semibold text-[#155EEF] mr-1">{selectedIds.size} selected</span>
                  <button type="button" onClick={() => handleBulk('read')} className="px-2 py-1 rounded border border-[#E4E7EC]">Read</button>
                  <button type="button" onClick={() => handleBulk('archive')} className="px-2 py-1 rounded border border-[#E4E7EC]">Archive</button>
                  <button type="button" onClick={() => handleBulk('spam')} className="px-2 py-1 rounded border border-[#E4E7EC]">Spam</button>
                  <button type="button" onClick={() => handleBulk('trash')} className="px-2 py-1 rounded border border-[#E4E7EC] text-red-600">Trash</button>
                </div>
              )}
            </div>
            <div className="divide-y divide-[#E4E7EC] dark:divide-[#123661] max-h-[580px] overflow-y-auto">
              {filteredMessages.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">No messages in this folder.</div>
              ) : (
                filteredMessages.map((m) => {
                  const selected = selectedMsgId === m.id;
                  const checked = selectedIds.has(m.id);
                  return (
                    <div
                      key={m.id}
                      onClick={() => setSelectedMsgId(m.id)}
                      className={`p-3 cursor-pointer transition-colors ${
                        selected ? 'bg-[#EEF4FF] dark:bg-[#0A2B55]' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#072347]'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const next = new Set(selectedIds);
                            if (e.target.checked) next.add(m.id);
                            else next.delete(m.id);
                            setSelectedIds(next);
                          }}
                          className="mt-1"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs truncate ${m.status === 'unread' ? 'font-bold text-[#101828] dark:text-white' : 'font-medium text-[#344054] dark:text-slate-200'}`}>
                              {m.senderName}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label="Toggle star"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateMsg(m.id, { starred: !m.starred });
                                }}
                              >
                                <Star className={`w-3.5 h-3.5 ${m.starred ? 'text-amber-500 fill-amber-400' : 'text-slate-300'}`} />
                              </button>
                            </div>
                          </div>
                          <div className="text-[12px] font-semibold truncate text-[#101828] dark:text-slate-100 mt-0.5">
                            {m.subject}
                          </div>
                          <div className="text-[11px] text-[#667085] dark:text-slate-400 truncate mt-0.5">{m.body}</div>
                          <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] text-slate-400">
                            <span className="font-mono">{m.referenceNumber || m.source || 'contact'}</span>
                            <span>{formatKathmanduTimestamp(m.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Selected Conversation */}
          <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] p-4 min-h-[380px]">
            {!selectedMessage ? (
              <CmsEmptyState
                title="Select a message"
                description="Choose a message from the list to view full details, delivery statuses, internal notes, and reply history."
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E4E7EC] dark:border-[#123661]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-display font-bold text-[#101828] dark:text-white">
                        {selectedMessage.subject}
                      </h3>
                      {selectedMessage.referenceNumber && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0A2547] font-mono text-[10.5px] font-semibold">
                          {selectedMessage.referenceNumber}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#667085] dark:text-slate-300 mt-1">
                      <strong>{selectedMessage.senderName}</strong> &lt;{selectedMessage.senderEmail}&gt; · {selectedMessage.category}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Received: {formatKathmanduTimestamp(selectedMessage.createdAt)} · Source: {selectedMessage.source === 'inbound_email' ? 'Domain Email Routing' : 'Website Contact Form'}
                    </div>
                  </div>
                </div>

                {/* Delivery status chips */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-slate-500">Storage:</span> <StatusPill status="saved" />
                  <span className="text-slate-500">Admin Alert:</span> <StatusPill status={selectedMessage.adminEmailStatus} />
                  <span className="text-slate-500">Auto-Reply:</span> <StatusPill status={selectedMessage.autoReplyStatus} />
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => openReply(selectedMessage)} className={CMS_BTN_PRIMARY}>
                    <Reply className="w-3.5 h-3.5" /> Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMsg(selectedMessage.id, { status: selectedMessage.status === 'unread' ? 'read' : 'unread' })}
                    className={CMS_BTN_SECONDARY}
                  >
                    {selectedMessage.status === 'unread' ? 'Mark Read' : 'Mark Unread'}
                  </button>
                  <button type="button" onClick={() => updateMsg(selectedMessage.id, { starred: !selectedMessage.starred })} className={CMS_BTN_SECONDARY}>
                    <Star className="w-3.5 h-3.5" /> {selectedMessage.starred ? 'Unstar' : 'Star'}
                  </button>
                  <button type="button" onClick={() => updateMsg(selectedMessage.id, { status: 'archived', folder: 'archived' })} className={CMS_BTN_SECONDARY}>
                    Archive
                  </button>
                  <button type="button" onClick={() => updateMsg(selectedMessage.id, { status: 'spam', folder: 'spam' })} className={CMS_BTN_SECONDARY}>
                    Spam
                  </button>
                  <button type="button" onClick={() => updateMsg(selectedMessage.id, { folder: 'trash' })} className={CMS_BTN_DANGER}>
                    Trash
                  </button>
                </div>

                {/* Body */}
                <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661] text-[13px] whitespace-pre-wrap leading-relaxed text-[#101828] dark:text-slate-100">
                  {selectedMessage.body}
                </div>

                {/* Reply / Outbound History */}
                {thread.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#344054] dark:text-slate-200">Conversation & Delivery History</div>
                    {thread.map((item) => (
                      <div key={item.id} className="p-3 rounded-lg border border-[#E4E7EC] dark:border-[#123661] text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">
                            {item.triggerEvent === 'contact_admin_alert'
                              ? 'Admin Alert'
                              : item.triggerEvent === 'contact_auto_reply'
                                ? 'Visitor Auto-Reply'
                                : 'Outbound Email'}{' '}
                            → {item.toEmail}
                          </span>
                          <StatusPill status={item.status} isPreview={item.isPreview} />
                        </div>
                        <div className="text-[#667085] dark:text-slate-400">{item.subject}</div>
                        <div className="text-[10.5px] text-slate-400">{formatKathmanduTimestamp(item.createdAt)} · Provider: {item.providerName}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Internal notes */}
                <div className="space-y-1.5 pt-2 border-t border-[#E4E7EC] dark:border-[#123661]">
                  <label className="text-xs font-bold text-[#344054] dark:text-slate-200">Internal Notes (Private)</label>
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Add private notes for this conversation..."
                    className={CMS_TEXTAREA_CLS}
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await client.saveMessageNote(selectedMessage.id, noteDraft);
                      setToast({ type: 'ok', text: 'Internal note saved.' });
                      await loadBundle();
                    }}
                    className={CMS_BTN_SECONDARY}
                  >
                    <Save className="w-3.5 h-3.5" /> Save Note
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sent / Drafts / Scheduled Outbox Folders */}
      {isOutboxFolderView && (
        <CmsCard
          title={tab === 'drafts' ? 'Draft Emails' : tab === 'scheduled' ? 'Scheduled Emails' : 'Sent & Queued Outbox'}
          actions={
            <button type="button" onClick={openComposeNew} className={CMS_BTN_PRIMARY}>
              <PenSquare className="w-3.5 h-3.5" /> Compose New
            </button>
          }
        >
          {filteredOutbox.length === 0 ? (
            <CmsEmptyState title="No emails in this folder" description="Drafts, scheduled messages, and sent correspondence appear here." />
          ) : (
            <div className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
              {filteredOutbox.map((o) => (
                <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#101828] dark:text-white truncate">{o.subject}</div>
                    <div className="text-[#667085] dark:text-slate-400">
                      From: {o.senderEmail} → To: {o.toEmail} · {formatKathmanduTimestamp(o.createdAt)}
                    </div>
                    {o.errorMessage && <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{o.errorMessage}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusPill status={o.status} isPreview={o.isPreview} />
                    {o.status === 'failed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await client.retryEmailOutbox(o.id);
                          await loadBundle();
                        }}
                        className={CMS_BTN_SECONDARY}
                      >
                        Retry
                      </button>
                    )}
                    {o.status === 'queued' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await client.cancelEmailOutbox(o.id);
                          await loadBundle();
                        }}
                        className={CMS_BTN_DANGER}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      )}

      {/* Delivery Logs */}
      {tab === 'logs' && (
        <CmsCard
          title="Email Queue & Delivery Logs"
          subtitle="Tracks queued, accepted, preview-only, retry-scheduled, blocked, and failed delivery attempts."
          actions={
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await client.processEmailOutbox();
                  setToast({ type: 'ok', text: `Processed ${res.processed} queued email(s): ${res.accepted} accepted, ${res.blocked} blocked, ${res.failed} failed.` });
                  await loadBundle();
                } finally {
                  setBusy(false);
                }
              }}
              className={CMS_BTN_PRIMARY}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Process Due Queue
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F8FAFC] dark:bg-[#03152D] text-[#667085] dark:text-slate-400">
                <tr>
                  <th className="p-2.5">Recipient</th>
                  <th className="p-2.5">Subject</th>
                  <th className="p-2.5">Trigger</th>
                  <th className="p-2.5">Provider</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Attempts</th>
                  <th className="p-2.5">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                {outbox.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      No outbound email records logged yet.
                    </td>
                  </tr>
                ) : (
                  outbox.map((o) => (
                    <tr key={o.id}>
                      <td className="p-2.5 font-mono text-[11px]">{o.toEmail}</td>
                      <td className="p-2.5 max-w-[240px] truncate">{o.subject}</td>
                      <td className="p-2.5">{o.triggerEvent || '—'}</td>
                      <td className="p-2.5 font-mono text-[11px]">{o.providerName}</td>
                      <td className="p-2.5"><StatusPill status={o.status} isPreview={o.isPreview} /></td>
                      <td className="p-2.5 tabular-nums">{o.attemptCount}/{o.maxAttempts}</td>
                      <td className="p-2.5 whitespace-nowrap text-[11px] text-slate-500">{formatKathmanduTimestamp(o.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CmsCard>
      )}

      {/* Email Templates Editor */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-1.5">
            {templates.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setEditingTplKey(t.key);
                  setTplDraft({ ...t });
                }}
                className={`w-full p-3 rounded-xl border text-left text-xs transition-colors ${
                  editingTplKey === t.key
                    ? 'border-[#155EEF] bg-[#EEF4FF] dark:bg-[#0A2B55]'
                    : 'border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#041C3A]'
                }`}
              >
                <div className="font-bold text-[#101828] dark:text-white">{t.name}</div>
                <div className="text-[11px] text-[#667085] dark:text-slate-400 truncate mt-0.5">{t.subject}</div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {tplDraft && (
              <CmsCard
                title={`Edit Template: ${tplDraft.name}`}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await client.resetEmailTemplate(tplDraft.key);
                        setTplDraft(r);
                        setToast({ type: 'ok', text: 'Template reset to official default.' });
                        await loadBundle();
                      }}
                      className={CMS_BTN_SECONDARY}
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Default
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await client.sendTestEmail(tplDraft.key, true);
                        setToast({
                          type: r.ok ? 'ok' : 'err',
                          text: r.isPreview
                            ? 'PREVIEW ONLY — Test email captured in preview outbox.'
                            : r.ok
                              ? 'Test email processed.'
                              : r.error || 'Could not send test email.',
                        });
                        await loadBundle();
                      }}
                      className={CMS_BTN_SECONDARY}
                    >
                      <Send className="w-3.5 h-3.5" /> Test to Admin
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await client.saveEmailTemplate(tplDraft.key, tplDraft);
                        setToast({ type: 'ok', text: 'Email template saved.' });
                        await loadBundle();
                      }}
                      className={CMS_BTN_PRIMARY}
                    >
                      <Save className="w-3.5 h-3.5" /> Save Template
                    </button>
                  </div>
                }
              >
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Subject</label>
                    <input
                      value={tplDraft.subject}
                      onChange={(e) => setTplDraft({ ...tplDraft, subject: e.target.value })}
                      className={CMS_INPUT_CLS}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {TEMPLATE_VARS.map((v) => (
                      <code key={v} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0A2547] text-[10px]">
                        {v}
                      </code>
                    ))}
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">HTML Body (Visual Editor)</label>
                    <Suspense fallback={<div className="p-4 text-xs text-slate-400">Loading editor...</div>}>
                      <TiptapArticleEditor
                        client={client}
                        value={tplDraft.htmlBody}
                        onChange={(html) => setTplDraft({ ...tplDraft, htmlBody: html })}
                        minHeightPx={200}
                      />
                    </Suspense>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Plain-Text Alternative</label>
                    <textarea
                      rows={5}
                      value={tplDraft.textBody}
                      onChange={(e) => setTplDraft({ ...tplDraft, textBody: e.target.value })}
                      className={`${CMS_TEXTAREA_CLS} font-mono`}
                    />
                  </div>
                  {renderedTemplatePreview && (
                    <div className="pt-3 border-t border-[#E4E7EC] dark:border-[#123661] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">Responsive Preview</span>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => setTplPreviewDevice('desktop')} className={tplPreviewDevice === 'desktop' ? CMS_BTN_PRIMARY : CMS_BTN_SECONDARY}>
                            <Monitor className="w-3.5 h-3.5" /> Desktop
                          </button>
                          <button type="button" onClick={() => setTplPreviewDevice('mobile')} className={tplPreviewDevice === 'mobile' ? CMS_BTN_PRIMARY : CMS_BTN_SECONDARY}>
                            <Smartphone className="w-3.5 h-3.5" /> Mobile
                          </button>
                        </div>
                      </div>
                      <div className="bg-slate-100 dark:bg-[#03152D] p-3 rounded-xl flex justify-center">
                        <iframe
                          title="Email template preview"
                          sandbox=""
                          srcDoc={renderedTemplatePreview.htmlBody}
                          className={`bg-white rounded-lg border border-slate-200 ${tplPreviewDevice === 'mobile' ? 'w-[360px]' : 'w-full'} h-[420px]`}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </CmsCard>
            )}
          </div>
        </div>
      )}

      {/* Automatic Replies */}
      {tab === 'auto-replies' && commSettings && (
        <CmsCard
          title="Automatic Replies & Acknowledgments"
          subtitle="All visitor auto-replies remain safely disabled until a supported external/transactional provider is verified."
          actions={
            <button type="button" disabled={busy} onClick={() => saveSettings(commSettings, 'Auto-reply settings saved.')} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" /> Save Auto-Replies
            </button>
          }
        >
          <div className="space-y-3 text-xs">
            {[
              { key: 'adminNotificationsEnabled', label: 'Enable administrator notification emails on contact form submission' },
              { key: 'contactAcknowledgmentEnabled', label: 'Enable automatic visitor contact acknowledgment (requires external/transactional provider)' },
              { key: 'categorySpecificEnabled', label: 'Enable category-specific acknowledgment messages' },
              { key: 'subscriptionConfirmationEnabled', label: 'Enable newsletter double opt-in confirmation email' },
              { key: 'welcomeEmailEnabled', label: 'Enable welcome email after subscription confirmation' },
              { key: 'officeHoursEnabled', label: 'Include office-hours response expectation note' },
              { key: 'brandHeaderEnabled', label: 'Include ST navy branded header in outgoing emails' },
              { key: 'includeSocialLinks', label: 'Include official website & social links in email footer' },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E4E7EC] dark:border-[#123661]">
                <input
                  type="checkbox"
                  checked={Boolean((commSettings.autoReply as unknown as Record<string, unknown>)[item.key])}
                  onChange={(e) =>
                    setCommSettings({
                      ...commSettings,
                      autoReply: { ...commSettings.autoReply, [item.key]: e.target.checked },
                    })
                  }
                />
                <span className="font-medium text-[#101828] dark:text-slate-100">{item.label}</span>
              </label>
            ))}

            <div className="grid md:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block font-semibold mb-1">Office-Hours Message</label>
                <textarea
                  rows={3}
                  value={commSettings.autoReply.officeHoursMessage}
                  onChange={(e) =>
                    setCommSettings({ ...commSettings, autoReply: { ...commSettings.autoReply, officeHoursMessage: e.target.value } })
                  }
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email Signature</label>
                <textarea
                  rows={3}
                  value={commSettings.autoReply.signatureText}
                  onChange={(e) =>
                    setCommSettings({ ...commSettings, autoReply: { ...commSettings.autoReply, signatureText: e.target.value } })
                  }
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Communication Settings */}
      {tab === 'settings' && commSettings && (
        <CmsCard
          title="Communication & Sending Mode Settings"
          subtitle="Credentials are never entered or stored in frontend forms; configure Worker secrets via Cloudflare."
          actions={
            <button type="button" disabled={busy} onClick={() => saveSettings(commSettings)} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" /> Save Settings
            </button>
          }
        >
          <div className="grid md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Sending Mode</label>
              <select
                value={commSettings.sendingMode}
                onChange={(e) => setCommSettings({ ...commSettings, sendingMode: e.target.value as CommunicationSettings['sendingMode'] })}
                className={CMS_INPUT_CLS}
              >
                <option value="disabled">Disabled (Store Only)</option>
                <option value="development_preview">Development Preview (Local Only — Blocked in Prod)</option>
                <option value="verified_admin_only">Verified Administrator Only (Cloudflare Free Plan)</option>
                <option value="transactional_enabled">Transactional Email Enabled (Cloudflare send_email)</option>
                <option value="external_provider_enabled">External Transactional Provider (Worker Secrets)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Reply-To Address</label>
              <input value={OFFICIAL_EMAIL_IDENTITY.email} disabled className={CMS_INPUT_CLS} />
            </div>
            <div>
              <label className="block font-semibold mb-1">Contact Form Rate Limit (per window)</label>
              <input
                type="number"
                min={1}
                max={30}
                value={commSettings.rateLimitMaxPerWindow}
                onChange={(e) => setCommSettings({ ...commSettings, rateLimitMaxPerWindow: Number(e.target.value) || 5 })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Rate Limit Window (minutes)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={commSettings.rateLimitWindowMinutes}
                onChange={(e) => setCommSettings({ ...commSettings, rateLimitWindowMinutes: Number(e.target.value) || 15 })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <label className="flex items-center gap-2 md:col-span-2">
              <input
                type="checkbox"
                checked={commSettings.newsletterDoubleOptIn}
                onChange={(e) => setCommSettings({ ...commSettings, newsletterDoubleOptIn: e.target.checked })}
              />
              <span>Require Double Opt-In confirmation tokens for new newsletter subscriptions</span>
            </label>
          </div>
        </CmsCard>
      )}

      {/* Compose / Reply Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E4E7EC] dark:border-[#123661]">
              <h3 className="font-display font-bold text-base">
                {composeMode === 'reply' ? 'Reply to Conversation' : 'Compose Official Email'}
              </h3>
              <button type="button" onClick={() => setComposeOpen(false)} aria-label="Close composer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">From (Authorised Identity)</label>
                <select value={composeFrom} onChange={(e) => setComposeFrom(e.target.value)} className={CMS_INPUT_CLS}>
                  <option value={OFFICIAL_EMAIL_IDENTITY.email}>{OFFICIAL_EMAIL_IDENTITY.displayName} &lt;{OFFICIAL_EMAIL_IDENTITY.email}&gt;</option>
                  <option value={AUTOMATED_EMAIL_IDENTITY.email}>{AUTOMATED_EMAIL_IDENTITY.displayName} &lt;{AUTOMATED_EMAIL_IDENTITY.email}&gt;</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">To</label>
                <input value={composeTo} onChange={(e) => setComposeTo(e.target.value)} className={CMS_INPUT_CLS} placeholder="recipient@example.com" />
              </div>
              <div>
                <label className="block font-semibold mb-1">CC (Optional)</label>
                <input value={composeCc} onChange={(e) => setComposeCc(e.target.value)} className={CMS_INPUT_CLS} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Schedule (Optional ISO/Date)</label>
                <input type="datetime-local" value={composeScheduledAt} onChange={(e) => setComposeScheduledAt(e.target.value)} className={CMS_INPUT_CLS} />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Subject</label>
                <input value={composeSubject} onChange={(e) => setComposeSubject(e.target.value)} className={CMS_INPUT_CLS} />
              </div>
            </div>
            <Suspense fallback={<div className="p-4 text-xs text-slate-400">Loading editor...</div>}>
              <TiptapArticleEditor client={client} value={composeHtml} onChange={setComposeHtml} minHeightPx={200} />
            </Suspense>

            {providerStatus?.sendingMode === 'disabled' && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>Outbound email sending is disabled. You can save as draft, copy your reply, or open your email app.</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(safeHtmlToPlainText(composeHtml));
                      setToast({ type: 'ok', text: 'Reply copied to clipboard.' });
                    }}
                    className={CMS_BTN_SECONDARY}
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Reply
                  </button>
                  <a
                    href={`mailto:${encodeURIComponent(composeTo)}?subject=${encodeURIComponent(composeSubject)}&body=${encodeURIComponent(safeHtmlToPlainText(composeHtml))}`}
                    className={CMS_BTN_SECONDARY}
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Email App
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E4E7EC] dark:border-[#123661]">
              <button type="button" disabled={busy} onClick={() => handleComposeSubmit('draft')} className={CMS_BTN_SECONDARY}>
                <Save className="w-3.5 h-3.5" /> Save Draft
              </button>
              {composeScheduledAt && (
                <button type="button" disabled={busy} onClick={() => handleComposeSubmit('schedule')} className={CMS_BTN_SECONDARY}>
                  <Clock className="w-3.5 h-3.5" /> Schedule
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => setConfirmSendOpen(true)} className={CMS_BTN_PRIMARY}>
                <Send className="w-3.5 h-3.5" /> Send Email
              </button>
            </div>

            {confirmSendOpen && (
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-[#0A2547] border border-blue-200 dark:border-sky-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Confirm sending to <strong>{composeTo}</strong> from <strong>{composeFrom}</strong>?
                  {providerStatus?.isDevelopmentPreview && ' (PREVIEW ONLY — no real email will be dispatched.)'}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirmSendOpen(false)} className={CMS_BTN_SECONDARY}>Cancel</button>
                  <button type="button" disabled={busy} onClick={() => handleComposeSubmit('send')} className={CMS_BTN_PRIMARY}>
                    <Check className="w-3.5 h-3.5" /> Confirm Send
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
