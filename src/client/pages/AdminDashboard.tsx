import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Compass,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Mail,
  MessageSquare,
  Palette,
  Plus,
  Sparkles,
  Users,
  Video,
  Wrench,
  X,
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
import { getDefaultAdminUiPreferences } from '../../shared/templateDefaults';
import { SEEDED_ARTICLE_IDS, SEEDED_DOCUMENT_IDS } from '../../shared/demoCleanup';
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
  articles = [],
  documents = [],
  pages = [],
  mediaAssets = [],
  adSlots = [],
  homeLayout,
  preferences,
  activeTab = 'overview',
  onTabChange,
  onSavePreferences,
  onNavigateModule,
  onNewArticle,
  onQuickPublishHome,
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
  onQuickPublishHome: () => void;
  onApproveComment: (id: string) => void;
  onPreviewWebsite?: () => void;
  onEndMaintenance?: () => Promise<void> | void;
  loadWarnings?: string[];
  onRefreshWorkspace?: () => void;
}) {
  const { navigate } = useRouter();
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [commTab, setCommTab] = useState<'comments' | 'messages'>('messages');
  const [checklistExpanded, setChecklistExpanded] = useState(false);
  const [endingMaint, setEndingMaint] = useState(false);

  const effectivePrefs: AdminUiPreferences = preferences || getDefaultAdminUiPreferences();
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

  // 16-item Personalisation & Launch Readiness Checklist (preserved from existing app)
  const manualDoneSet = new Set(effectivePrefs.checklistManualDone || []);
  const toggleChecklistManual = async (id: string) => {
    const next = new Set(manualDoneSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    await onSavePreferences?.({ ...effectivePrefs, checklistManualDone: Array.from(next) });
  };

  const td = settings?.templateDesign;
  const isCustomAsset = (u?: string) => Boolean(u && u.trim() && !u.endsWith('/hero_right_scene.png'));
  const heroBlock = homeLayout?.blocks?.find((b) => b.type === 'hero');
  const heroPortrait = String((heroBlock?.content as Record<string, unknown> | undefined)?.imageUrl || '');
  const aboutPage = pages.find((p) => p.id === 'pg-about' || p.slug === 'about');
  const aboutContent = (aboutPage?.content || {}) as Record<string, unknown>;
  const hasStructuredAbout = Boolean(
    aboutContent.detailedBio ||
      (Array.isArray(aboutContent.experience) && aboutContent.experience.length > 0) ||
      (Array.isArray(aboutContent.education) && aboutContent.education.length > 0) ||
      (Array.isArray(aboutContent.skills) && aboutContent.skills.length > 0) ||
      aboutContent.cvUrl
  );
  const bareSocialDefaults = new Set([
    'https://facebook.com',
    'https://instagram.com',
    'https://youtube.com',
    'https://tiktok.com',
    'https://linkedin.com',
    'https://x.com',
    'https://twitter.com',
  ]);
  const hasCustomSocial = (settings?.socialLinks || []).some(
    (s) => s.visible && s.url && !bareSocialDefaults.has(s.url.replace(/\/+$/, '').toLowerCase())
  );
  const emailInt = (settings?.integrations || []).find(
    (i) => i.id.includes('email') || i.id.includes('resend') || i.provider.toLowerCase().includes('resend')
  );
  const turnstileInt = (settings?.integrations || []).find(
    (i) => i.id.includes('turnstile') || i.provider.toLowerCase().includes('turnstile')
  );
  const activeSeededArticles = articles.filter(
    (a) => SEEDED_ARTICLE_IDS.has(a.id) && a.status !== 'archived' && a.status !== 'trashed'
  ).length;
  const activeSeededDocs = documents.filter(
    (d) => SEEDED_DOCUMENT_IDS.has(d.id) && d.status === 'published'
  ).length;

  const setupChecklist: Array<{
    id: string;
    group: string;
    title: string;
    hint: string;
    autoVerified: boolean;
    target: AdminModuleKey;
    tab?: string;
  }> = [
    { id: 'site-identity', group: 'Brand & Layout', title: 'Site Identity, Personal Name & Tagline', hint: td?.identity?.personalName ? `Active: ${td.identity.personalName}` : 'Verify site title, tagline & copyright details', autoVerified: Boolean(settings?.siteName && settings?.tagline && td?.identity?.personalName), target: 'site-identity' },
    { id: 'brand-logos', group: 'Brand & Layout', title: 'Upload Custom Light, Dark & Mobile Logos & Favicon', hint: isCustomAsset(td?.identity?.logoUrl) ? 'Custom brand logo asset configured' : 'Upload your official logos & icons in Site Identity', autoVerified: isCustomAsset(td?.identity?.logoUrl) && isCustomAsset(td?.identity?.faviconUrl), target: 'site-identity' },
    { id: 'hero-portrait', group: 'Brand & Layout', title: 'Hero Headline, Quotation & Personal Portrait', hint: heroPortrait && !heroPortrait.endsWith('/hero_right_scene.png') ? 'Custom hero portrait active' : 'Update hero portrait in Website Designer', autoVerified: Boolean(heroPortrait && !heroPortrait.endsWith('/hero_right_scene.png')), target: 'website-designer' },
    { id: 'about-profile', group: 'Personal Content', title: 'Complete About Me Profile, Journey & CV', hint: hasStructuredAbout ? 'Structured personal profile detected' : 'Add your bio, journey milestones & CV link', autoVerified: hasStructuredAbout, target: 'about-manager' },
    { id: 'nav-footer', group: 'Brand & Layout', title: 'Navigation Menu & Dynamic {year} Copyright', hint: settings?.footerCopyright?.includes('{year}') || td?.footer?.autoCopyrightYear ? 'Auto-updating copyright year enabled' : 'Configure navigation items & copyright template', autoVerified: Boolean((settings?.navigation?.length || 0) > 0 && (td?.footer?.autoCopyrightYear || settings?.footerCopyright?.includes('{year}'))), target: 'template-editor', tab: 'navigation' },
    { id: 'social-urls', group: 'Personal Content', title: 'Connect Official Social Media Profile URLs', hint: hasCustomSocial ? 'Custom social profile link detected' : 'Replace generic platform links with your actual handles', autoVerified: hasCustomSocial, target: 'template-editor', tab: 'social' },
    { id: 'contact-faqs', group: 'Personal Content', title: 'Official Contact Email & Contact Page FAQs', hint: settings?.contactEmail ? `Contact address: ${settings.contactEmail}` : 'Verify official contact address and FAQ items', autoVerified: Boolean(settings?.contactEmail && (settings?.contactFaqs?.length || 0) > 0), target: 'messages' },
    { id: 'resend-email', group: 'Integrations & Security', title: 'Verify Resend Transactional Email & Auto-Replies', hint: emailInt && emailInt.status !== 'unconfigured' ? `Provider status: ${emailInt.status}` : 'Check Resend status in Integrations', autoVerified: Boolean(emailInt && emailInt.status !== 'unconfigured'), target: 'integrations' },
    { id: 'turnstile-bot', group: 'Integrations & Security', title: 'Configure Cloudflare Turnstile Anti-Spam Keys', hint: turnstileInt && turnstileInt.status !== 'unconfigured' ? `Turnstile status: ${turnstileInt.status}` : 'Protect public forms with Turnstile', autoVerified: Boolean(turnstileInt && turnstileInt.status !== 'unconfigured'), target: 'security' },
    { id: 'seo-verification', group: 'SEO & Growth', title: 'SEO Meta Defaults, JSON-LD & Search Verification', hint: settings?.seoConfig?.googleVerificationCode || settings?.seoConfig?.bingVerificationCode ? 'Search verification code configured' : 'Add Google/Bing verification codes in SEO Manager', autoVerified: Boolean(settings?.seoConfig?.enableJsonLd !== false && (settings?.seoConfig?.googleVerificationCode || settings?.seoConfig?.bingVerificationCode)), target: 'seo' },
    { id: 'analytics-tags', group: 'SEO & Growth', title: 'Connect Google Analytics 4 or Cloudflare Analytics', hint: settings?.analyticsConfig?.ga4Enabled || settings?.analyticsConfig?.cfWebAnalyticsEnabled ? 'External analytics beacon enabled' : 'Optional: connect GA4 or Cloudflare Analytics', autoVerified: Boolean((settings?.analyticsConfig?.ga4Enabled && settings?.analyticsConfig?.ga4MeasurementId) || (settings?.analyticsConfig?.cfWebAnalyticsEnabled && settings?.analyticsConfig?.cfAnalyticsToken)), target: 'settings' },
    { id: 'documents-resources', group: 'Personal Content', title: 'Publish Real Educational Documents & Study Files', hint: documents.some((d) => !SEEDED_DOCUMENT_IDS.has(d.id) && d.status === 'published') ? 'Original study documents detected' : `Upload PDF/DOCX resources (${mediaAssets.length} media files)`, autoVerified: documents.some((d) => !SEEDED_DOCUMENT_IDS.has(d.id) && d.status === 'published'), target: 'documents' },
    { id: 'ads-readiness', group: 'SEO & Growth', title: 'Disable Demo Ad Placeholders & Configure Real Slots', hint: settings?.demoAdPlaceholders === false ? `${adSlots.filter((s) => s.enabled).length} slots enabled` : 'Disable demo placeholders in Monetisation', autoVerified: settings?.demoAdPlaceholders === false, target: 'ads' },
    { id: 'demo-cleanup', group: 'Launch Operations', title: 'Archive or Remove Remaining Sample Demo Content', hint: activeSeededArticles === 0 && activeSeededDocs === 0 ? 'No sample demo items active' : `${activeSeededArticles} sample articles & ${activeSeededDocs} sample docs active`, autoVerified: activeSeededArticles === 0 && activeSeededDocs === 0, target: 'backup' },
    { id: 'd1-migration-0007', group: 'Launch Operations', title: 'Verify Remote D1 Schema Migrations Applied', hint: 'Confirm all database migrations are up to date on Cloudflare D1', autoVerified: false, target: 'backup' },
    { id: 'prelaunch-backup', group: 'Launch Operations', title: 'Create & Verify Pre-Launch Full CMS Backup', hint: overview.latestBackupAt ? `Latest backup: ${overview.latestBackupAt}` : 'Save a full backup before major changes', autoVerified: Boolean(overview.latestBackupAt), target: 'backup' },
  ];

  const completedChecklistCount = setupChecklist.filter((item) => item.autoVerified || manualDoneSet.has(item.id)).length;
  const checklistPct = Math.round((completedChecklistCount / setupChecklist.length) * 100);

  const publishedContentTotal =
    overview.kpis.publishedArticles + overview.kpis.totalVideos + overview.kpis.galleryAlbums + overview.kpis.documents;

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
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[12px] font-medium ${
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
          <button
            type="button"
            onClick={() => onNavigateModule('website-designer')}
            className={CMS_BTN_PRIMARY}
          >
            <Palette className="w-4 h-4" />
            <span>Customise Website</span>
          </button>
          <button type="button" onClick={onNewArticle} className={CMS_BTN_SECONDARY}>
            <Plus className="w-4 h-4" />
            <span>Create New</span>
          </button>
          <button
            type="button"
            onClick={() => (onPreviewWebsite ? onPreviewWebsite() : window.open(getPublicSiteUrl('/'), '_blank'))}
            className={CMS_BTN_SECONDARY}
          >
            <ExternalLink className="w-4 h-4" />
            <span>View Website</span>
          </button>
        </div>
      </section>

      {/* Partial Load Warning Banner if any non-critical feed failed */}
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

      {/* Active Maintenance Notice */}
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
            <button type="button" onClick={() => onNavigateModule('maintenance')} className={CMS_BTN_SECONDARY}>
              <Wrench className="w-4 h-4" />
              <span>Manage Maintenance</span>
            </button>
          </div>
        </section>
      )}

      {/* Optional View Tabs when navigated via sidebar sub-links */}
      {(activeTab === 'recent-activity' || activeTab === 'website-health') && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onTabChange?.('overview')}
            className={CMS_BTN_SECONDARY}
          >
            ← Back to Overview
          </button>
        </div>
      )}

      {/* Dedicated Website Health Focus View */}
      {activeTab === 'website-health' ? (
        <CmsCard title="Website Health & System Status" subtitle="Real-time checks from your saved configuration and server overview.">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { label: 'Public Website', value: settings?.maintenanceMode ? 'Maintenance' : 'Online', ok: !settings?.maintenanceMode },
              { label: 'Latest Backup', value: overview.latestBackupAt || 'Not recorded yet', ok: Boolean(overview.latestBackupAt) },
              { label: 'Media Library', value: `${mediaAssets.length} files stored`, ok: true },
              { label: 'Unread Messages', value: `${overview.kpis.unreadMessages} waiting`, ok: overview.kpis.unreadMessages === 0 },
              { label: 'Pending Comments', value: `${overview.kpis.pendingComments} awaiting review`, ok: overview.kpis.pendingComments === 0 },
              { label: 'Published Content', value: `${publishedContentTotal} total items`, ok: publishedContentTotal > 0 },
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
        <CmsCard title="Recent Administrator Activity" subtitle="Latest actions recorded by the system.">
          {overview.auditLogs.length === 0 ? (
            <CmsEmptyState title="No activity recorded yet" description="Actions such as publishing, updating settings, and moderating comments will appear here." />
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
          {/* 4 Primary Summary KPI Cards (Real Database Metrics Only) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {[
              {
                label: 'Total Visitors',
                value: String(overview.analytics.totalVisitors ?? 0),
                sub: `${overview.analytics.uniqueVisitors ?? 0} unique visitors`,
                icon: Users,
                iconCls: 'bg-[#FFF4EB] text-[#FF7000]',
                target: 'analytics' as AdminModuleKey,
              },
              {
                label: 'Page Views',
                value: String(overview.analytics.pageViews ?? 0),
                sub: overview.analytics.rangeLabel || 'Recorded views',
                icon: Eye,
                iconCls: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-sky-300',
                target: 'analytics' as AdminModuleKey,
              },
              {
                label: 'Published Content',
                value: String(publishedContentTotal),
                sub: `${overview.kpis.publishedArticles} articles · ${overview.kpis.totalVideos} videos`,
                icon: FileText,
                iconCls: 'bg-[#DAFBE1]/60 text-[#1A7F37] dark:bg-emerald-950/50 dark:text-emerald-300',
                target: 'articles' as AdminModuleKey,
              },
              {
                label: 'Downloads',
                value: String(overview.analytics.interactionCounts?.documentDownloads ?? 0),
                sub: `${overview.kpis.documents} learning files`,
                icon: HardDrive,
                iconCls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
                target: 'documents' as AdminModuleKey,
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
                  <p className="text-[24px] font-semibold text-[#1F2328] dark:text-white leading-tight tabular-nums">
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

          {/* Row 2: Traffic Chart (Left) + Quick Actions Grid (Right) */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7">
              <CmsCard
                title="Traffic Overview"
                subtitle="Genuine visitor activity recorded by your website."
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
                    <svg viewBox="0 0 640 190" className="w-full h-44" role="img" aria-label="Traffic overview chart">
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
                    No visitor traffic recorded yet for this period.
                  </div>
                )}
              </CmsCard>
            </div>

            <div className="xl:col-span-5">
              <CmsCard title="Quick Actions" subtitle="Jump straight into your everyday tasks.">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Write Article', icon: Edit3, fn: onNewArticle },
                    { label: 'Add Literature', icon: BookOpen, fn: () => onNavigateModule('literature') },
                    { label: 'Upload Photos', icon: ImageIcon, fn: () => onNavigateModule('gallery') },
                    { label: 'Add Video', icon: Video, fn: () => onNavigateModule('videos') },
                    { label: 'Upload Notes', icon: FolderOpen, fn: () => onNavigateModule('documents') },
                    { label: 'Add Travel Story', icon: Compass, fn: () => onNavigateModule('travel') },
                    { label: 'Edit Homepage', icon: Palette, fn: () => onNavigateModule('website-designer') },
                    { label: 'View Messages', icon: Mail, fn: () => onNavigateModule('messages') },
                  ].map((qa) => (
                    <button
                      key={qa.label}
                      type="button"
                      onClick={qa.fn}
                      className="rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] hover:border-[#FF7000] hover:bg-[#FFF9F5] dark:hover:bg-[#FF7000]/10 px-3 py-2 flex items-center gap-2.5 text-left transition-colors min-h-[42px] cursor-pointer"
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
              </CmsCard>
            </div>
          </section>

          {/* Row 3: Recent Publications + Recent Messages & Comments */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7">
              <CmsCard
                title="Recent Publications"
                subtitle="Latest articles across draft, review, scheduled, and published states."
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
                title="Messages & Comments"
                subtitle="Respond to readers and moderate waiting comments."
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

          {/* Row 4: Website Health + Recent Admin Activity */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5">
              <CmsCard title="Website Health" subtitle="Quick snapshot of site readiness and backups.">
                <div className="space-y-1">
                  {[
                    { icon: Globe, label: 'Site Status', value: settings?.maintenanceMode ? 'Maintenance' : 'Online' },
                    { icon: Activity, label: 'Drafts & Review', value: `${overview.kpis.draftArticles} drafts · ${overview.kpis.pendingReviewArticles} in review` },
                    { icon: MessageSquare, label: 'Subscribers', value: `${overview.kpis.subscribersCount} verified` },
                    { icon: HardDrive, label: 'Latest Backup', value: overview.latestBackupAt ? new Date(overview.latestBackupAt).toLocaleDateString() : 'Not created yet' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-3 py-2 border-b border-[#E5E9EE] dark:border-[#1E3552] last:border-b-0">
                      <div className="flex items-center gap-2.5 text-[14px] text-[#59636E] dark:text-slate-300">
                        <item.icon className="w-4 h-4 text-[#FF7000] shrink-0" />
                        <span>{item.label}</span>
                      </div>
                      <span className="text-[13px] font-medium text-[#1F2328] dark:text-white">{item.value}</span>
                    </div>
                  ))}
                  <div className="pt-2.5 flex flex-wrap gap-2">
                    <button type="button" onClick={onQuickPublishHome} className={CMS_BTN_SECONDARY}>
                      Publish Homepage Draft
                    </button>
                    <button type="button" onClick={() => onNavigateModule('backup')} className={CMS_BTN_SECONDARY}>
                      Backups
                    </button>
                  </div>
                </div>
              </CmsCard>
            </div>

            <div className="xl:col-span-7">
              <CmsCard
                title="Recent Admin Activity"
                subtitle="Latest updates made in your console."
                actions={
                  <button
                    type="button"
                    onClick={() => onTabChange?.('recent-activity')}
                    className="text-[13px] font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                }
              >
                {overview.auditLogs.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[#59636E] dark:text-slate-400">
                    No activity recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E9EE] dark:divide-[#1E3552]">
                    {overview.auditLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-[#1F2328] dark:text-white truncate">{log.action}</p>
                          <p className="text-[12px] text-[#59636E] dark:text-slate-400">{log.actorEmail}</p>
                        </div>
                        <span className="text-[12px] text-[#59636E] dark:text-slate-400 tabular-nums shrink-0">
                          {new Date(log.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CmsCard>
            </div>
          </section>

          {/* Collapsible Personalisation Setup Checklist */}
          {effectivePrefs.checklistDismissed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1E3552] text-[13px]">
              <div className="flex items-center gap-2 text-[#59636E] dark:text-slate-300">
                <Sparkles className="w-4 h-4 text-[#FF7000]" />
                <span>
                  <strong className="font-semibold text-[#1F2328] dark:text-white">Website Setup Checklist</strong> — {completedChecklistCount} of {setupChecklist.length} complete
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSavePreferences?.({ ...effectivePrefs, checklistDismissed: false })}
                className="font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline cursor-pointer"
              >
                Show Checklist
              </button>
            </div>
          ) : (
            <section className="rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1E3552] overflow-hidden">
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#F9FAFB] dark:bg-[#081B32] border-b border-[#E5E9EE] dark:border-[#1E3552]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FFF4EB] text-[#FF7000] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#1F2328] dark:text-white">
                      Website Setup Checklist ({completedChecklistCount}/{setupChecklist.length} · {checklistPct}%)
                    </h2>
                    <p className="text-[13px] text-[#59636E] dark:text-slate-400">
                      Track branding, content, email, security, and backup readiness.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChecklistExpanded((v) => !v)}
                    className={CMS_BTN_SECONDARY}
                  >
                    {checklistExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    <span>{checklistExpanded ? 'Collapse' : 'Open Checklist'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Hide setup checklist"
                    onClick={() => onSavePreferences?.({ ...effectivePrefs, checklistDismissed: true })}
                    className="w-8 h-8 rounded-lg border border-transparent hover:border-[#D0D5DD] flex items-center justify-center text-[#59636E] dark:text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {checklistExpanded && (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {setupChecklist.map((item, idx) => {
                    const isDone = item.autoVerified || manualDoneSet.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border px-3.5 py-2.5 flex items-start justify-between gap-2.5 ${
                          isDone
                            ? 'border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/20 dark:border-emerald-900/50'
                            : 'border-[#D1D9E0]/80 dark:border-[#1E3552] bg-[#F9FAFB]/60 dark:bg-[#081B32]/60'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            disabled={item.autoVerified}
                            onClick={() => toggleChecklistManual(item.id)}
                            aria-label={isDone ? `Unmark ${item.title}` : `Mark ${item.title} done`}
                            className="mt-0.5 shrink-0 cursor-pointer"
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-[#1A7F37]" />
                            ) : (
                              <Circle className="w-4 h-4 text-[#8C959F] hover:text-[#FF7000]" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="text-[14px] font-medium text-[#1F2328] dark:text-white leading-snug">
                              {String(idx + 1).padStart(2, '0')}. {item.title}
                            </p>
                            <p className="text-[12px] text-[#59636E] dark:text-slate-400 mt-0.5">{item.hint}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateModule(item.target, item.tab ? { tab: item.tab } : undefined)}
                          className="text-[12px] font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Open →
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
