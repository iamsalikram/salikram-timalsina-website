import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  Database,
  Mail,
  MessageSquare,
  Search,
  Send,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { formatKathmanduTimestamp, type AdminNotificationRecord, type NotificationCategory } from '../../../shared/communication';
import type { AdminModuleKey } from '../../../shared/types';
import type { createAdminClient } from '../../api';
import { CMS_BTN_DANGER, CMS_BTN_PRIMARY, CMS_BTN_SECONDARY, CMS_INPUT_CLS, ModuleTabs } from './CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

const NOTIF_TABS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'content', label: 'Content' },
  { id: 'messages', label: 'Messages' },
  { id: 'comments', label: 'Comments' },
  { id: 'newsletter', label: 'Newsletter' },
  { id: 'ads', label: 'Advertisements' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'system', label: 'System' },
  { id: 'archived', label: 'Archived' },
] as const;

export function NotificationCategoryIcon({ category }: { category: NotificationCategory }) {
  const cls = 'w-4 h-4 shrink-0';
  if (category === 'contact_message' || category === 'email_delivery_failed') return <Mail className={`${cls} text-[#155EEF]`} />;
  if (category === 'comment' || category === 'comment_moderation') return <MessageSquare className={`${cls} text-sky-600`} />;
  if (category === 'newsletter_subscriber') return <Send className={`${cls} text-emerald-600`} />;
  if (category === 'article_review' || category === 'article_published' || category === 'article_publish_failed') return <BookOpen className={`${cls} text-indigo-600`} />;
  if (category === 'maintenance_scheduled' || category === 'maintenance_started' || category === 'maintenance_completed') return <Wrench className={`${cls} text-amber-600`} />;
  if (category === 'backup_completed' || category === 'backup_failed') return <Database className={`${cls} text-slate-600`} />;
  if (category === 'ad_campaign_started' || category === 'ad_campaign_expired') return <Activity className={`${cls} text-purple-600`} />;
  if (category === 'integration_error' || category === 'storage_warning') return <AlertTriangle className={`${cls} text-red-600`} />;
  return <Bell className={`${cls} text-slate-500`} />;
}

export function NotificationCenterModal({
  open,
  onClose,
  client,
  onNavigate,
  onCountChanged,
}: {
  open: boolean;
  onClose: () => void;
  client: AdminClient;
  onNavigate: (module: AdminModuleKey, opts?: { tab?: string }) => void;
  onCountChanged?: (unread: number) => void;
}) {
  const [tab, setTab] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<AdminNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const load = async () => {
    setLoading(true);
    try {
      const res = await client.fetchNotifications({ category: tab, search });
      setItems(res.items || []);
      setUnreadCount(res.unreadCount || 0);
      onCountChanged?.(res.unreadCount || 0);
    } catch {
      // keep previous state on transient network error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    load().catch(() => {});
  }, [open, tab]);

  if (!open) return null;

  const runBulk = async (action: 'read' | 'unread' | 'archive' | 'unarchive' | 'delete') => {
    if (!selectedIds.size) return;
    await client.bulkNotifications(Array.from(selectedIds), action);
    setSelectedIds(new Set());
    await load();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-bold text-[#101828] dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#155EEF]" />
              <span>Notification Centre</span>
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 tabular-nums">
                {unreadCount} unread
              </span>
            </h2>
            <p className="text-[11px] text-[#667085] dark:text-slate-400">
              Persistent read states tracked individually per administrator account.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await client.markAllNotificationsRead();
                await load();
              }}
              className={CMS_BTN_SECONDARY}
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
            <button type="button" aria-label="Close notification centre" onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3 space-y-2.5 border-b border-[#E4E7EC] dark:border-[#123661] pb-3">
          <ModuleTabs
            activeTab={tab}
            onChange={(next) => {
              setTab(next);
              setSelectedIds(new Set());
            }}
            tabs={NOTIF_TABS.map((t) => ({ id: t.id, label: t.label }))}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') load().catch(() => {});
                }}
                placeholder="Search notifications..."
                className={`${CMS_INPUT_CLS} pl-8`}
              />
            </div>
            <button type="button" onClick={() => load()} className={CMS_BTN_SECONDARY}>Filter</button>
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => runBulk('read')} className={CMS_BTN_SECONDARY}>
                  <Check className="w-3 h-3" /> Read
                </button>
                <button type="button" onClick={() => runBulk('archive')} className={CMS_BTN_SECONDARY}>
                  <Archive className="w-3 h-3" /> Archive
                </button>
                <button type="button" onClick={() => runBulk('delete')} className={CMS_BTN_DANGER}>
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E4E7EC] dark:divide-[#123661]">
          {loading && items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading notifications...</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">No notifications match this filter.</div>
          ) : (
            items.map((n) => {
              const unread = !n.readAt && !n.archived;
              return (
                <div
                  key={n.id}
                  className={`p-3.5 flex items-start gap-3 text-xs ${
                    unread ? 'bg-[#F5FAFF] dark:bg-[#07264D]/60' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(n.id)}
                    onChange={(e) => {
                      const next = new Set(selectedIds);
                      if (e.target.checked) next.add(n.id);
                      else next.delete(n.id);
                      setSelectedIds(next);
                    }}
                    className="mt-1"
                  />
                  <div className="mt-0.5"><NotificationCategoryIcon category={n.category} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`text-[12.5px] ${unread ? 'font-bold text-[#101828] dark:text-white' : 'font-medium text-[#344054] dark:text-slate-200'}`}>
                        {n.title}
                      </span>
                      <span className="text-[10.5px] text-slate-400 whitespace-nowrap">{formatKathmanduTimestamp(n.createdAt)}</span>
                    </div>
                    <p className="text-[#475467] dark:text-slate-300 mt-0.5">{n.message}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      {n.targetModule && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (unread) await client.markNotificationRead(n.id, true).catch(() => {});
                            onNavigate(n.targetModule as AdminModuleKey, n.targetTab ? { tab: n.targetTab } : undefined);
                            onClose();
                          }}
                          className={CMS_BTN_PRIMARY}
                        >
                          Open Record →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await client.markNotificationRead(n.id, unread);
                          await load();
                        }}
                        className={CMS_BTN_SECONDARY}
                      >
                        {unread ? 'Mark Read' : 'Mark Unread'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
