import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Palette,
  Users,
  Video,
  Wrench,
} from 'lucide-react';
import type {
  AdSlotRecord,
  AdminModuleKey,
  AdminOverviewData,
  AdminUiPreferences,
  ArticleRecord,
  DocumentRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  PageRecord,
  SiteSettings,
} from '../../shared/types';
import { useRouter } from '../router';
import { getPublicSiteUrl } from '../api';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CmsCard,
  CmsEmptyState,
  StatusText,
} from '../components/admin/CmsUi';

export function AdminDashboardView({
  overview,
  settings,
  mediaAssets = [],
  activeTab = 'overview',
  onTabChange,
  onNavigateModule,
  onNewArticle,
  onApproveComment,
  onPreviewWebsite,
  onEndMaintenance,
  loadWarnings = [],
  onRefreshWorkspace,
}: {
  overview: AdminOverviewData;
  integrations?: SiteSettings['integrations'];
  settings?: SiteSettings;
  articles?: ArticleRecord[];
  documents?: DocumentRecord[];
  pages?: PageRecord[];
  mediaAssets?: MediaAssetRecord[];
  adSlots?: AdSlotRecord[];
  homeLayout?: HomeLayoutDocument;
  preferences?: AdminUiPreferences;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onSavePreferences?: (next: AdminUiPreferences) => Promise<void> | void;
  onNavigateModule: (mod: AdminModuleKey, opts?: { tab?: string }) => void;
  onNewArticle: () => void;
  onQuickPublishHome?: () => void;
  onApproveComment: (id: string) => void;
  onPreviewWebsite?: () => void;
  onEndMaintenance?: () => Promise<void> | void;
  loadWarnings?: string[];
  onRefreshWorkspace?: () => void;
}) {
  const { navigate } = useRouter();
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [commTab, setCommTab] = useState<'messages' | 'comments'>('messages');
  const [endingMaint, setEndingMaint] = useState(false);

  const series = overview.analytics.trafficSeries[timeframe] || [];
  const maxTraffic = Math.max(...series.flatMap((s) => [s.current, s.previous]), 10);

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const buildPath = (pts: number[], w: number, h: number, maxVal: number) =>
    pts
      .map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * w;
        const y = h - (v / maxVal) * (h - 18) - 9;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  const publishedContentTotal =
    overview.kpis.publishedArticles + overview.kpis.totalVideos + overview.kpis.galleryAlbums;

  return (
    <div className="space-y-4">
      {/* Top Greeting & Primary Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-[24px] font-semibold tracking-[-0.015em] text-[#1F2328] dark:text-white leading-snug">
            Welcome back, Salikram!
          </h1>
          <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-[#59636E] dark:text-slate-400">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium ${
                settings?.maintenanceMode
                  ? 'bg-[#FFF8C5]/70 text-[#9A6700] border border-[#FAE17D] dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                  : 'bg-[#DAFBE1]/60 text-[#1A7F37] border border-[#ACEEBB] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${settings?.maintenanceMode ? 'bg-amber-500' : 'bg-[#1A7F37]'}`} />
              {settings?.maintenanceMode ? 'Maintenance Mode' : 'Website Online'}
            </span>
            <span>{todayLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onNewArticle} className={CMS_BTN_PRIMARY}>
            <Edit3 className="w-4 h-4" />
            <span>Write Article</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('website-designer')}
            className={CMS_BTN_SECONDARY}
          >
            <Palette className="w-4 h-4" />
            <span>Edit Website</span>
          </button>
          <button
            type="button"
            onClick={() => (onPreviewWebsite ? onPreviewWebsite() : navigate('/'))}
            className={CMS_BTN_SECONDARY}
          >
            <ExternalLink className="w-4 h-4" />
            <span>View Website</span>
          </button>
        </div>
      </section>

      {loadWarnings.length > 0 && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[13px] text-[#9A6700] dark:text-amber-200">
          <span>Some sections took longer to load: {loadWarnings.join(', ')}.</span>
          {onRefreshWorkspace && (
            <button type="button" onClick={onRefreshWorkspace} className="font-medium underline cursor-pointer">
              Refresh
            </button>
          )}
        </div>
      )}

      {settings?.maintenanceMode && (
        <section className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[14px] text-[#9A6700] dark:text-amber-100">
            <strong className="font-semibold">Maintenance is active.</strong> Public visitors currently see the maintenance notice.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={endingMaint}
              onClick={async () => {
                if (!onEndMaintenance) return;
                setEndingMaint(true);
                try {
                  await onEndMaintenance();
                } finally {
                  setEndingMaint(false);
                }
              }}
              className={CMS_BTN_PRIMARY}
            >
              <Check className="w-4 h-4" />
              <span>{endingMaint ? 'Restoring...' : 'Restore Online'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('settings', { tab: 'maintenance' })}
              className={CMS_BTN_SECONDARY}
            >
              <Wrench className="w-4 h-4" />
              <span>Manage Maintenance</span>
            </button>
          </div>
        </section>
      )}

      {(activeTab === 'recent-activity' || activeTab === 'website-health') && (
        <div>
          <button
            type="button"
            onClick={() => onTabChange?.('overview')}
            className={CMS_BTN_SECONDARY}
          >
            ← Back to Dashboard
          </button>
        </div>
      )}

      {activeTab === 'website-health' ? (
        <CmsCard title="Website Status" subtitle="Live snapshot of your website and pending items.">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: 'Public Website', value: settings?.maintenanceMode ? 'Maintenance' : 'Online', ok: !settings?.maintenanceMode },
              { label: 'Latest Backup', value: overview.latestBackupAt || 'Not recorded yet', ok: Boolean(overview.latestBackupAt) },
              { label: 'Media Library', value: `${mediaAssets.length} files stored`, ok: true },
              { label: 'Unread Messages', value: `${overview.kpis.unreadMessages} waiting`, ok: overview.kpis.unreadMessages === 0 },
              { label: 'Pending Comments', value: `${overview.kpis.pendingComments} awaiting review`, ok: overview.kpis.pendingComments === 0 },
              { label: 'Published Items', value: `${publishedContentTotal} active items`, ok: publishedContentTotal > 0 },
            ].map((row) => (
              <div key={row.label} className="rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] p-3 flex items-start gap-2.5">
                <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${row.ok ? 'text-[#1A7F37]' : 'text-[#9A6700]'}`} />
                <div>
                  <p className="text-[14px] font-medium text-[#1F2328] dark:text-white">{row.label}</p>
                  <p className="text-[13px] text-[#59636E] dark:text-slate-400 mt-0.5">{row.value}</p>
                </div>
              </div>
            ))}
          </div>
        </CmsCard>
      ) : activeTab === 'recent-activity' ? (
        <CmsCard title="Recent Activity" subtitle="Latest actions saved in your workspace.">
          {overview.auditLogs.length === 0 ? (
            <CmsEmptyState title="No activity recorded yet" description="Publishing articles, updating pages, and moderating reader notes appear here." />
          ) : (
            <div className="divide-y divide-[#E5E9EE] dark:divide-[#1E3552]">
              {overview.auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <p className="text-[14px] font-medium text-[#1F2328] dark:text-white">{log.action}</p>
                    <p className="text-[12px] text-[#59636E] dark:text-slate-400">
                      {log.actorEmail} · {log.entityType}
                    </p>
                  </div>
                  <span className="text-[12px] text-[#59636E] dark:text-slate-400 tabular-nums">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      ) : (
        <>
          {/* 4 Clean KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {[
              {
                label: 'Visitors',
                value: String(overview.analytics.totalVisitors ?? 0),
                sub: `${overview.analytics.pageViews ?? 0} page views`,
                icon: Users,
                iconCls: 'bg-[#FFF4EB] text-[#FF7000]',
                target: 'analytics' as AdminModuleKey,
              },
              {
                label: 'Articles',
                value: String(overview.kpis.publishedArticles ?? 0),
                sub: `${overview.kpis.draftArticles ?? 0} drafts`,
                icon: FileText,
                iconCls: 'bg-[#DAFBE1]/60 text-[#1A7F37] dark:bg-emerald-950/50 dark:text-emerald-300',
                target: 'articles' as AdminModuleKey,
              },
              {
                label: 'Photos',
                value: String(overview.kpis.galleryAlbums ?? 0),
                sub: `${mediaAssets.length} media files`,
                icon: ImageIcon,
                iconCls: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-sky-300',
                target: 'gallery' as AdminModuleKey,
              },
              {
                label: 'Videos',
                value: String(overview.kpis.totalVideos ?? 0),
                sub: 'Cinema & clips',
                icon: Video,
                iconCls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
                target: 'videos' as AdminModuleKey,
              },
            ].map((card) => (
              <button
                key={card.label}
                type="button"
                onClick={() => onNavigateModule(card.target)}
                className="text-left rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1E3552] hover:border-[#FF7000] px-4 py-3.5 transition-colors flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[13px] font-medium text-[#59636E] dark:text-slate-400">{card.label}</p>
                  <p className="text-[26px] font-semibold text-[#1F2328] dark:text-white leading-tight tabular-nums">
                    {card.value}
                  </p>
                  <p className="text-[12px] text-[#59636E] dark:text-slate-400 truncate">{card.sub}</p>
                </div>
                <div className={`w-9 h-9 rounded-lg ${card.iconCls} flex items-center justify-center shrink-0`}>
                  <card.icon className="w-[18px] h-[18px]" />
                </div>
              </button>
            ))}
          </section>

          {/* Row 2: Visitor Activity + 6 Quick Actions */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7">
              <CmsCard
                title="Visitor Activity"
                subtitle="Genuine views recorded on your website."
                actions={
                  <div className="inline-flex items-center rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] overflow-hidden">
                    {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
                      <button
                        key={tf}
                        type="button"
                        onClick={() => setTimeframe(tf)}
                        className={`h-7 px-2.5 text-[12px] font-medium transition-colors cursor-pointer ${
                          timeframe === tf
                            ? 'bg-[#FF7000] text-white'
                            : 'bg-white dark:bg-[#081B32] text-[#59636E] dark:text-slate-300 hover:text-[#1F2328]'
                        }`}
                      >
                        {tf === 'daily' ? '7 Days' : tf === 'weekly' ? '30 Days' : 'Monthly'}
                      </button>
                    ))}
                  </div>
                }
              >
                {series.length > 0 ? (
                  <div>
                    <svg viewBox="0 0 640 190" className="w-full h-44" role="img" aria-label="Visitor activity chart">
                      <defs>
                        <linearGradient id="cmsTrafficGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FF7000" stopOpacity="0.24" />
                          <stop offset="100%" stopColor="#FF7000" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {[25, 70, 115, 160].map((y) => (
                        <line key={y} x1="0" y1={y} x2="640" y2={y} stroke="#E5E9EE" strokeWidth="1" />
                      ))}
                      {(() => {
                        const line = buildPath(series.map((s) => s.current), 620, 155, maxTraffic);
                        const area = `${line} L 620 165 L 0 165 Z`;
                        return (
                          <>
                            <path d={area} transform="translate(10, 10)" fill="url(#cmsTrafficGrad)" />
                            <path d={line} transform="translate(10, 10)" fill="none" stroke="#FF7000" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                          </>
                        );
                      })()}
                    </svg>
                    <div className="flex justify-between text-[12px] text-[#59636E] dark:text-slate-400 px-1.5 mt-1">
                      {series.slice(0, 7).map((s) => (
                        <span key={s.label} className="truncate">{s.label}</span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="py-10 text-center text-[13px] text-[#59636E] dark:text-slate-400">
                    No visitor activity recorded yet for this period.
                  </div>
                )}
              </CmsCard>
            </div>

            <div className="xl:col-span-5">
              <CmsCard title="Quick Actions" subtitle="Jump straight into publishing or editing.">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: 'Write Article', icon: Edit3, fn: onNewArticle },
                    { label: 'Add Literature', icon: BookOpen, fn: () => onNavigateModule('literature') },
                    { label: 'Add Travel Story', icon: Compass, fn: () => onNavigateModule('travel') },
                    { label: 'Upload Photos', icon: ImageIcon, fn: () => onNavigateModule('gallery') },
                    { label: 'Add Video', icon: Video, fn: () => onNavigateModule('videos') },
                    { label: 'Edit Website', icon: Palette, fn: () => onNavigateModule('website-designer') },
                  ].map((qa) => (
                    <button
                      key={qa.label}
                      type="button"
                      onClick={qa.fn}
                      className="rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] hover:border-[#FF7000] hover:bg-[#FFF9F5] dark:hover:bg-[#FF7000]/10 px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors min-h-[46px] cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-md bg-[#FFF4EB] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
                        <qa.icon className="w-4 h-4" />
                      </span>
                      <span className="text-[13px] font-medium text-[#1F2328] dark:text-white leading-tight truncate">
                        {qa.label}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="pt-3 mt-3 border-t border-[#E5E9EE] dark:border-[#1E3552] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#59636E] dark:text-slate-400">
                  <span>
                    Latest backup:{' '}
                    <strong className="font-medium text-[#1F2328] dark:text-white">
                      {overview.latestBackupAt ? new Date(overview.latestBackupAt).toLocaleDateString() : 'Not created yet'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('settings', { tab: 'backup' })}
                    className="font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline cursor-pointer"
                  >
                    Open Backups →
                  </button>
                </div>
              </CmsCard>
            </div>
          </section>

          {/* Row 3: Recent Publications + Recent Messages / Pending Comments */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7">
              <CmsCard
                title="Recent Publications"
                subtitle="Latest articles across draft and published states."
                actions={
                  <button
                    type="button"
                    onClick={() => onNavigateModule('articles')}
                    className="inline-flex items-center gap-1 text-[13px] font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline cursor-pointer"
                  >
                    <span>All Articles</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                }
              >
                {overview.recentArticles.length === 0 ? (
                  <CmsEmptyState
                    title="No articles yet"
                    description="Write your first article to see it listed here."
                    action={
                      <button type="button" onClick={onNewArticle} className={CMS_BTN_PRIMARY}>
                        Write First Article
                      </button>
                    }
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[14px]">
                      <thead>
                        <tr className="text-left text-[12px] font-medium text-[#59636E] dark:text-slate-400 border-b border-[#E5E9EE] dark:border-[#1E3552]">
                          <th className="pb-2 pr-3">Title</th>
                          <th className="pb-2 pr-3">Status</th>
                          <th className="pb-2 pr-3">Views</th>
                          <th className="pb-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E9EE] dark:divide-[#1E3552]">
                        {overview.recentArticles.slice(0, 5).map((art) => (
                          <tr key={art.id} className="hover:bg-[#F6F8FA] dark:hover:bg-white/5">
                            <td className="py-2.5 pr-3">
                              <span className="font-medium text-[#1F2328] dark:text-white line-clamp-1">
                                {art.title}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <StatusText status={art.workflowState === 'pending_review' ? 'pending_review' : art.status} />
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums text-[13px] text-[#59636E] dark:text-slate-300">
                              {art.views.toLocaleString()}
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onNavigateModule('articles')}
                                className="text-[13px] font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CmsCard>
            </div>

            <div className="xl:col-span-5">
              <CmsCard
                title="Reader Inbox & Comments"
                subtitle="Latest contact messages and comments awaiting review."
                actions={
                  <div className="inline-flex rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setCommTab('messages')}
                      className={`h-7 px-2.5 text-[12px] font-medium cursor-pointer ${
                        commTab === 'messages' ? 'bg-[#FF7000] text-white' : 'text-[#59636E] dark:text-slate-300'
                      }`}
                    >
                      Messages ({overview.kpis.unreadMessages})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommTab('comments')}
                      className={`h-7 px-2.5 text-[12px] font-medium cursor-pointer ${
                        commTab === 'comments' ? 'bg-[#FF7000] text-white' : 'text-[#59636E] dark:text-slate-300'
                      }`}
                    >
                      Comments ({overview.kpis.pendingComments})
                    </button>
                  </div>
                }
              >
                {commTab === 'messages' ? (
                  overview.recentMessages.length === 0 ? (
                    <p className="py-6 text-center text-[13px] text-[#59636E] dark:text-slate-400">
                      No contact messages yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#E5E9EE] dark:divide-[#1E3552]">
                      {overview.recentMessages.slice(0, 4).map((msg) => (
                        <button
                          key={msg.id}
                          type="button"
                          onClick={() => onNavigateModule('messages')}
                          className="w-full text-left py-2.5 hover:bg-[#F6F8FA] dark:hover:bg-white/5 rounded-md px-2 -mx-2 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-medium text-[#1F2328] dark:text-white truncate">{msg.senderName}</span>
                            {msg.status === 'unread' && (
                              <span className="text-[12px] font-medium text-[#FF7000]">Unread</span>
                            )}
                          </div>
                          <p className="text-[13px] text-[#59636E] dark:text-slate-400 line-clamp-1 mt-0.5">{msg.subject || msg.body}</p>
                        </button>
                      ))}
                    </div>
                  )
                ) : overview.recentComments.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[#59636E] dark:text-slate-400">
                    No comments awaiting review.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E9EE] dark:divide-[#1E3552]">
                    {overview.recentComments.slice(0, 4).map((cmt) => (
                      <div key={cmt.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-medium text-[#1F2328] dark:text-white truncate">{cmt.authorName}</span>
                          {cmt.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => onApproveComment(cmt.id)}
                              className="text-[12px] font-medium text-[#1A7F37] hover:underline cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                        </div>
                        <p className="text-[13px] text-[#59636E] dark:text-slate-400 line-clamp-2">{cmt.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CmsCard>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
