import React, { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Mail,
  Megaphone,
  MessageSquare,
  Monitor,
  Palette,
  Reply,
  RotateCcw,
  Settings,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Upload,
  Users,
  Video,
  Wrench,
  X,
  Zap,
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
import { STLogoMark } from '../components/BrandMark';
import { getPublicSiteUrl } from '../api';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CmsCard,
  CmsDrawer,
  CmsEmptyState,
  ModuleTabs,
  StatusText,
} from '../components/admin/CmsUi';

type OverviewTabKey = 'overview' | 'content-summary' | 'performance' | 'website-health' | 'recent-activity';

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
  const [localTab, setLocalTab] = useState<OverviewTabKey>('overview');
  const [endingMaint, setEndingMaint] = useState(false);
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [commTab, setCommTab] = useState<'comments' | 'messages'>('comments');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [checklistExpanded, setChecklistExpanded] = useState(false);

  const currentTab: OverviewTabKey =
    activeTab && ['overview', 'content-summary', 'performance', 'website-health', 'recent-activity'].includes(activeTab)
      ? (activeTab as OverviewTabKey)
      : localTab;

  const handleSetTab = (t: string) => {
    setLocalTab(t as OverviewTabKey);
    onTabChange?.(t);
  };

  const effectivePrefs: AdminUiPreferences = preferences || getDefaultAdminUiPreferences();
  const sortedWidgets = [...effectivePrefs.dashboardWidgets].sort((a, b) => a.order - b.order);
  const isWidgetVisible = (id: string) => sortedWidgets.find((w) => w.id === id)?.visible ?? true;
  const widgetOrderMap = new Map(sortedWidgets.map((w, idx) => [w.id, idx]));

  const toggleWidgetVisibility = async (id: string) => {
    const nextWidgets = sortedWidgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    await onSavePreferences?.({ ...effectivePrefs, dashboardWidgets: nextWidgets });
  };

  const moveWidget = async (id: string, dir: -1 | 1) => {
    const idx = sortedWidgets.findIndex((w) => w.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sortedWidgets.length) return;
    const next = [...sortedWidgets];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    const reordered = next.map((w, i) => ({ ...w, order: i + 1 }));
    await onSavePreferences?.({ ...effectivePrefs, dashboardWidgets: reordered });
  };

  const resetWidgets = async () => {
    const defaults = getDefaultAdminUiPreferences();
    await onSavePreferences?.({
      ...effectivePrefs,
      dashboardWidgets: defaults.dashboardWidgets,
      dashboardDensity: 'comfortable',
    });
  };

  const kpiCards: Array<{
    label: string;
    value: number;
    subtext: string;
    icon: React.ComponentType<{ className?: string }>;
    target: AdminModuleKey;
    tab?: string;
  }> = [
    { label: 'Published Articles', value: overview.kpis.publishedArticles, subtext: 'Live on site', icon: Check, target: 'articles', tab: 'published' },
    { label: 'Article Drafts', value: overview.kpis.draftArticles, subtext: 'Unpublished', icon: Edit3, target: 'articles', tab: 'drafts' },
    { label: 'Scheduled Posts', value: overview.kpis.scheduledArticles, subtext: 'Publish queue', icon: CalendarIcon, target: 'articles', tab: 'scheduled' },
    { label: 'Pending Review', value: overview.kpis.pendingReviewArticles, subtext: 'Editorial review', icon: Clock, target: 'articles', tab: 'pending_review' },
    { label: 'Active Ads', value: overview.kpis.activeAdsCount, subtext: `${overview.kpis.enabledAdPlacements}/${overview.kpis.totalAdPlacements} slots`, icon: Activity, target: 'ads', tab: 'active' },
    { label: 'Pending Comments', value: overview.kpis.pendingComments, subtext: 'Moderation queue', icon: MessageSquare, target: 'comments' },
    { label: 'Unread Messages', value: overview.kpis.unreadMessages, subtext: 'Contact inbox', icon: Mail, target: 'messages' },
    { label: 'Verified Subscribers', value: overview.kpis.subscribersCount, subtext: 'Newsletter list', icon: Users, target: 'newsletter' },
  ];

  const compact = effectivePrefs.dashboardDensity === 'compact';
  const series = overview.analytics.trafficSeries[timeframe] || [];
  const maxTraffic = Math.max(...series.flatMap((s) => [s.current, s.previous]), 10);

  const buildPath = (pts: number[], w: number, h: number, maxVal: number) =>
    pts
      .map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * w;
        const y = h - (v / maxVal) * (h - 14) - 7;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  const radius = 32;
  const circ = 2 * Math.PI * radius;
  let offset = 0;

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
    {
      id: 'site-identity',
      group: 'Brand & Layout',
      title: 'Site Identity, Personal Name & Tagline',
      hint: td?.identity?.personalName ? `Active: ${td.identity.personalName}` : 'Verify site title, tagline & copyright details',
      autoVerified: Boolean(settings?.siteName && settings?.tagline && td?.identity?.personalName),
      target: 'template-editor',
      tab: 'identity',
    },
    {
      id: 'brand-logos',
      group: 'Brand & Layout',
      title: 'Upload Custom Light, Dark & Mobile Logos & Favicon',
      hint: isCustomAsset(td?.identity?.logoUrl)
        ? 'Custom brand logo asset configured'
        : 'Still using default placeholder asset — upload custom brand logo & favicon',
      autoVerified: isCustomAsset(td?.identity?.logoUrl) && isCustomAsset(td?.identity?.faviconUrl),
      target: 'template-editor',
      tab: 'identity',
    },
    {
      id: 'hero-portrait',
      group: 'Brand & Layout',
      title: 'Hero Headline, Quotation & Personal Portrait',
      hint: heroPortrait && !heroPortrait.endsWith('/hero_right_scene.png')
        ? 'Custom hero portrait & framing active'
        : 'Update hero portrait & focal crop in Home Manager',
      autoVerified: Boolean(heroPortrait && !heroPortrait.endsWith('/hero_right_scene.png')),
      target: 'home-manager',
    },
    {
      id: 'about-profile',
      group: 'Personal Content',
      title: 'Complete About Me Profile, Journey & CV/Resume',
      hint: hasStructuredAbout
        ? 'Structured personal bio/sections detected'
        : 'Add structured education, experience, skills & CV link without placeholders',
      autoVerified: hasStructuredAbout,
      target: 'pages',
    },
    {
      id: 'nav-footer',
      group: 'Brand & Layout',
      title: 'Navigation Menu & Dynamic {year} Copyright',
      hint: settings?.footerCopyright?.includes('{year}') || td?.footer?.autoCopyrightYear
        ? 'Auto-updating copyright year enabled'
        : 'Configure navigation items & copyright template',
      autoVerified: Boolean((settings?.navigation?.length || 0) > 0 && (td?.footer?.autoCopyrightYear || settings?.footerCopyright?.includes('{year}'))),
      target: 'template-editor',
      tab: 'navigation',
    },
    {
      id: 'social-urls',
      group: 'Personal Content',
      title: 'Connect Official Social Media Profile URLs',
      hint: hasCustomSocial
        ? 'Custom social profile link detected'
        : 'Replace generic platform URLs with your actual social handles',
      autoVerified: hasCustomSocial,
      target: 'template-editor',
      tab: 'social',
    },
    {
      id: 'contact-faqs',
      group: 'Personal Content',
      title: 'Official Contact Email & Contact Page FAQs',
      hint: settings?.contactEmail ? `Contact address: ${settings.contactEmail}` : 'Verify official contact address and FAQ items',
      autoVerified: Boolean(settings?.contactEmail && (settings?.contactFaqs?.length || 0) > 0),
      target: 'messages',
    },
    {
      id: 'resend-email',
      group: 'Integrations & Security',
      title: 'Verify Resend Transactional Email & Auto-Replies',
      hint: emailInt && emailInt.status !== 'unconfigured'
        ? `Provider status: ${emailInt.status}`
        : 'Check Resend domain verification and test dispatch in Integrations',
      autoVerified: Boolean(emailInt && emailInt.status !== 'unconfigured'),
      target: 'integrations',
    },
    {
      id: 'turnstile-bot',
      group: 'Integrations & Security',
      title: 'Configure Cloudflare Turnstile Anti-Spam Keys',
      hint: turnstileInt && turnstileInt.status !== 'unconfigured'
        ? `Turnstile status: ${turnstileInt.status}`
        : 'Bind Turnstile site/secret keys for Contact, Comments & Newsletter forms',
      autoVerified: Boolean(turnstileInt && turnstileInt.status !== 'unconfigured'),
      target: 'security',
    },
    {
      id: 'seo-verification',
      group: 'SEO & Growth',
      title: 'SEO Meta Defaults, JSON-LD & Search Verification',
      hint: settings?.seoConfig?.googleVerificationCode || settings?.seoConfig?.bingVerificationCode
        ? 'Search verification code configured'
        : 'Add Google/Bing verification codes and inspect default OG image',
      autoVerified: Boolean(
        settings?.seoConfig?.enableJsonLd !== false &&
          (settings?.seoConfig?.googleVerificationCode || settings?.seoConfig?.bingVerificationCode)
      ),
      target: 'seo',
    },
    {
      id: 'analytics-tags',
      group: 'SEO & Growth',
      title: 'Connect Google Analytics 4 or Cloudflare Analytics',
      hint: settings?.analyticsConfig?.ga4Enabled || settings?.analyticsConfig?.cfWebAnalyticsEnabled
        ? 'External analytics beacon enabled'
        : 'Optional: enable GA4 Measurement ID or Cloudflare Web Analytics token',
      autoVerified: Boolean(
        (settings?.analyticsConfig?.ga4Enabled && settings?.analyticsConfig?.ga4MeasurementId) ||
          (settings?.analyticsConfig?.cfWebAnalyticsEnabled && settings?.analyticsConfig?.cfAnalyticsToken)
      ),
      target: 'settings',
    },
    {
      id: 'documents-resources',
      group: 'Personal Content',
      title: 'Publish Real Educational Documents & Study Files',
      hint: documents.some((d) => !SEEDED_DOCUMENT_IDS.has(d.id) && d.status === 'published')
        ? 'Original published study documents detected'
        : `Upload original PDF/DOCX resources (${mediaAssets.length} media assets uploaded)`,
      autoVerified: documents.some((d) => !SEEDED_DOCUMENT_IDS.has(d.id) && d.status === 'published'),
      target: 'documents',
    },
    {
      id: 'ads-readiness',
      group: 'SEO & Growth',
      title: 'Disable Demo Ad Placeholders & Configure Real Slots',
      hint: settings?.demoAdPlaceholders === false
        ? `Demo placeholders disabled (${adSlots.filter((s) => s.enabled).length} slots enabled)`
        : 'Turn off demo ad placeholders in Advertisement Manager before launch',
      autoVerified: settings?.demoAdPlaceholders === false,
      target: 'ads',
    },
    {
      id: 'demo-cleanup',
      group: 'Launch Operations',
      title: 'Archive or Remove Remaining Sample Demo Content',
      hint: activeSeededArticles === 0 && activeSeededDocs === 0
        ? 'No active seeded demo articles or documents remaining'
        : `${activeSeededArticles} seeded articles & ${activeSeededDocs} seeded docs active — review in Cleanup Tool`,
      autoVerified: activeSeededArticles === 0 && activeSeededDocs === 0,
      target: 'backup',
    },
    {
      id: 'd1-migration-0007',
      group: 'Launch Operations',
      title: 'Apply Remote D1 Migration 0007 (Educational & Payment Columns)',
      hint: 'Run: npx wrangler d1 migrations apply salikram-cms-db --remote — check off once verified',
      autoVerified: false,
      target: 'backup',
    },
    {
      id: 'prelaunch-backup',
      group: 'Launch Operations',
      title: 'Create & Verify Pre-Launch Full CMS Backup',
      hint: overview.latestBackupAt
        ? `Latest snapshot recorded: ${overview.latestBackupAt}`
        : 'Generate a full database + media inventory backup before public launch',
      autoVerified: Boolean(overview.latestBackupAt),
      target: 'backup',
    },
  ];

  const completedChecklistCount = setupChecklist.filter((item) => item.autoVerified || manualDoneSet.has(item.id)).length;
  const checklistPct = Math.round((completedChecklistCount / setupChecklist.length) * 100);

  return (
    <div className="space-y-3.5">
      {/* Editorial Dashboard Header matching reference 15 */}
      <section className="flex flex-wrap items-center justify-between gap-4 pb-1">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-v2-serif font-bold text-2xl sm:text-3xl text-[#081B32] dark:text-white tracking-tight">
              Dashboard
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {settings?.maintenanceMode ? 'Maintenance Active' : 'Online'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400 mt-0.5">
            Welcome back, Salikram. Here&apos;s what&apos;s happening with your site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateModule('version-manager')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] hover:border-[#FF7000] text-[#081B32] dark:text-white text-xs font-semibold transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-[#FF7000]" />
            <span>Versions</span>
          </button>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] hover:border-[#FF7000] text-[#081B32] dark:text-slate-200 text-xs font-semibold transition-colors"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>
          <button
            type="button"
            onClick={onNewArticle}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <span>+ New post</span>
          </button>
        </div>
      </section>

      {/* 4 Pastel-Tinted Editorial KPI Cards (Real Database Metrics Only) */}
      {currentTab === 'overview' && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Visitors',
              value: overview.analytics.totalVisitors || '0',
              sub: `${overview.analytics.uniqueVisitors || '0'} unique`,
              tint: 'from-[#FFF8F1] to-[#FFEDE0] dark:from-[#0D223B] dark:to-[#1C2A3A]',
              iconBg: 'bg-[#FFF1E5] text-[#FF7000]',
              wave: '#FDBA74',
              Icon: Users,
              target: 'analytics' as AdminModuleKey,
            },
            {
              label: 'Views',
              value: overview.analytics.pageViews || '0',
              sub: overview.analytics.rangeLabel || 'Recorded views',
              tint: 'from-[#F4F8FF] to-[#E6F0FF] dark:from-[#0D223B] dark:to-[#132944]',
              iconBg: 'bg-[#E6F0FF] text-[#2563EB]',
              wave: '#93C5FD',
              Icon: Eye,
              target: 'analytics' as AdminModuleKey,
            },
            {
              label: 'Downloads',
              value: String(overview.analytics.interactionCounts?.documentDownloads ?? 0),
              sub: `${overview.kpis.documents} published files`,
              tint: 'from-[#F7F5FF] to-[#ECE7FF] dark:from-[#0D223B] dark:to-[#1B2240]',
              iconBg: 'bg-[#EDE9FE] text-[#7C3AED]',
              wave: '#C4B5FD',
              Icon: HardDrive,
              target: 'documents' as AdminModuleKey,
            },
            {
              label: 'Posts',
              value: String(overview.kpis.publishedArticles),
              sub: `${overview.kpis.draftArticles} drafts · ${overview.kpis.totalArticles} total`,
              tint: 'from-[#FFF9F2] to-[#FEF1DE] dark:from-[#0D223B] dark:to-[#242936]',
              iconBg: 'bg-[#FFEDD5] text-[#EA580C]',
              wave: '#FCD34D',
              Icon: FileText,
              target: 'articles' as AdminModuleKey,
            },
          ].map(({ label, value, sub, tint, iconBg, wave, Icon, target }) => (
            <button
              key={label}
              type="button"
              onClick={() => onNavigateModule(target)}
              className={`relative overflow-hidden text-left rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-gradient-to-br ${tint} p-4 shadow-xs hover:border-[#FF7000] transition-all flex items-center gap-3.5`}
            >
              <div className={`w-11 h-11 rounded-full ${iconBg} flex items-center justify-center shrink-0 relative z-10`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="relative z-10 min-w-0">
                <p className="text-xs font-semibold text-[#374151] dark:text-slate-300">{label}</p>
                <p className="font-v2-serif font-bold text-2xl text-[#081B32] dark:text-white leading-tight tabular-nums">
                  {value}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate mt-0.5">{sub}</p>
              </div>
              <svg viewBox="0 0 120 42" className="absolute bottom-0 right-0 w-28 h-10 opacity-35 pointer-events-none" aria-hidden="true">
                <path d="M0 32 Q 25 22 48 28 T 96 14 L 120 8 L 120 42 L 0 42 Z" fill={wave} />
              </svg>
            </button>
          ))}
        </section>
      )}

      {/* Traffic Overview + Home Manager Quick Panel matching reference 15 */}
      {currentTab === 'overview' && (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-[2px] bg-[#FF7000]" aria-hidden="true" />
                <h2 className="font-v2-serif font-bold text-lg text-[#081B32] dark:text-white">Traffic Overview</h2>
              </div>
              <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] overflow-hidden text-xs">
                {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTimeframe(tf)}
                    className={`px-3 py-1.5 font-semibold capitalize transition-colors ${
                      timeframe === tf
                        ? 'bg-[#FF7000] text-white'
                        : 'bg-white dark:bg-[#0D223B] text-[#64748B] dark:text-slate-300 hover:text-[#FF7000]'
                    }`}
                  >
                    {tf === 'daily' ? '7 Days' : tf === 'weekly' ? '30 Days' : 'Monthly'}
                  </button>
                ))}
              </div>
            </div>

            {series.length > 0 ? (
              <div className="w-full overflow-hidden">
                <svg viewBox="0 0 640 190" className="w-full h-44" role="img" aria-label="Traffic overview chart">
                  <defs>
                    <linearGradient id="v2TrafficGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF7000" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#FF7000" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[30, 70, 110, 150].map((y) => (
                    <line key={y} x1="0" y1={y} x2="640" y2={y} stroke="#E5E7EB" strokeOpacity="0.55" strokeWidth="1" />
                  ))}
                  {(() => {
                    const line = buildPath(series.map((s) => s.current), 620, 160, maxTraffic);
                    const area = `${line} L 620 165 L 0 165 Z`;
                    return (
                      <>
                        <path d={area} transform="translate(10, 8)" fill="url(#v2TrafficGrad)" />
                        <path d={line} transform="translate(10, 8)" fill="none" stroke="#FF7000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                      </>
                    );
                  })()}
                </svg>
                <div className="flex justify-between text-[10.5px] text-[#64748B] dark:text-slate-400 px-2 mt-1">
                  {series.slice(0, 8).map((s) => (
                    <span key={s.label} className="truncate">{s.label}</span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-[#64748B]">No analytics data recorded yet for this range.</div>
            )}
          </div>

          <div className="xl:col-span-4 rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-[2px] bg-[#FF7000]" aria-hidden="true" />
                <h2 className="font-v2-serif font-bold text-lg text-[#081B32] dark:text-white">Home Manager</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('home-manager')}
                className="text-xs font-semibold text-[#FF7000] hover:underline"
              >
                Edit
              </button>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Active blocks on your live homepage layout.
            </p>
            <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
              {(homeLayout?.blocks || []).slice(0, 7).map((blk) => (
                <div
                  key={blk.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] bg-[#FCFBF9] dark:bg-[#081B32] text-xs"
                >
                  <span className="font-semibold text-[#081B32] dark:text-white truncate">{blk.label}</span>
                  <span
                    className={`w-8 h-4.5 rounded-full flex items-center px-0.5 shrink-0 ${
                      blk.visible ? 'bg-[#FF7000] justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Active Maintenance Alert Banner */}
      {settings?.maintenanceMode && (
        <section
          aria-label="Active Maintenance Status"
          className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="text-xs text-amber-950 dark:text-amber-100">
            <strong>Website Under Maintenance:</strong>{' '}
            {settings.maintenance?.scope === 'partial'
              ? `Partial routes (${(settings.maintenance.partialPaths || []).join(', ')}) are paused.`
              : 'Public visitors currently see the maintenance screen. All CMS tools remain active.'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (onPreviewWebsite ? onPreviewWebsite() : navigate('/'))}
              className={CMS_BTN_SECONDARY}
            >
              <Eye className="w-3.5 h-3.5 text-[#155EEF]" />
              <span>Preview Site</span>
            </button>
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
              <Check className="w-3.5 h-3.5" />
              <span>{endingMaint ? 'Restoring...' : 'Restore Online'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('maintenance')}
              className={CMS_BTN_SECONDARY}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance Centre</span>
            </button>
          </div>
        </section>
      )}

      {/* Collapsible 16-Item Personalisation & Launch Readiness Checklist */}
      {effectivePrefs.checklistDismissed ? (
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] text-xs">
          <div className="flex items-center gap-2 text-[#475467] dark:text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-[#155EEF]" />
            <span>
              <strong>Personalisation Setup Checklist</strong> ({completedChecklistCount}/{setupChecklist.length} complete)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSavePreferences?.({ ...effectivePrefs, checklistDismissed: false })}
            className="text-[11.5px] font-semibold text-[#155EEF] hover:underline"
          >
            Show Setup Checklist
          </button>
        </div>
      ) : (
        <section
          aria-label="Personalisation Setup Checklist"
          className="rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-sm overflow-hidden"
        >
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#F9FAFB] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] dark:bg-blue-950/60 text-[#155EEF] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display font-bold text-[13.5px] text-[#101828] dark:text-white">
                    Personalisation &amp; Launch Readiness Checklist
                  </h2>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#EFF4FF] dark:bg-blue-950/70 text-[#155EEF] dark:text-sky-300 tabular-nums">
                    {completedChecklistCount} / {setupChecklist.length} ({checklistPct}%)
                  </span>
                </div>
                <p className="text-[11.5px] text-[#667085] dark:text-slate-400">
                  Live auto-checks combined with manual pre-launch sign-offs so your personal site ships cleanly.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:block w-28 h-2 rounded-full bg-slate-200 dark:bg-[#0D2E54] overflow-hidden">
                <div
                  className="h-full bg-[#155EEF] transition-all duration-300"
                  style={{ width: `${checklistPct}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => setChecklistExpanded((v) => !v)}
                className={CMS_BTN_SECONDARY}
              >
                {checklistExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>{checklistExpanded ? 'Collapse' : 'Expand 16 Items'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSavePreferences?.({ ...effectivePrefs, checklistDismissed: true })}
                title="Dismiss checklist (can be restored anytime)"
                aria-label="Dismiss Personalisation Checklist"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#0A2547]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {checklistExpanded && (
            <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {setupChecklist.map((item, idx) => {
                const isDone = item.autoVerified || manualDoneSet.has(item.id);
                const statusLabel = item.autoVerified
                  ? 'Auto-Verified'
                  : manualDoneSet.has(item.id)
                    ? 'Marked Done'
                    : 'Pending';
                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-2.5 flex items-start justify-between gap-2.5 transition-colors ${
                      isDone
                        ? 'border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-[#E4E7EC] dark:border-[#123661] bg-[#F9FAFB]/60 dark:bg-[#03152D]/60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleChecklistManual(item.id)}
                        disabled={item.autoVerified}
                        title={
                          item.autoVerified
                            ? 'Automatically verified from saved settings'
                            : manualDoneSet.has(item.id)
                              ? 'Unmark completion'
                              : 'Mark step complete'
                        }
                        className="mt-0.5 shrink-0 text-[#155EEF] disabled:cursor-default"
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 hover:text-[#155EEF]" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-[12px] font-semibold text-[#101828] dark:text-white">
                            {item.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#667085] dark:text-slate-400 mt-0.5 leading-snug">
                          {item.hint}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-[10.5px]">
                          <span className="font-semibold text-slate-500 dark:text-slate-400">{item.group}</span>
                          <span>·</span>
                          <span
                            className={`font-semibold ${
                              isDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateModule(item.target, item.tab ? { tab: item.tab } : undefined)}
                      className="shrink-0 text-[11px] font-semibold text-[#155EEF] dark:text-sky-300 hover:underline whitespace-nowrap pt-0.5"
                    >
                      Configure →
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 5 Overview Module Tabs */}
      <ModuleTabs
        activeTab={currentTab}
        onChange={handleSetTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'content-summary', label: 'Content Summary', count: overview.contentSummary?.length },
          { id: 'performance', label: 'Performance' },
          { id: 'website-health', label: 'Website Health' },
          { id: 'recent-activity', label: 'Recent Activity', count: overview.auditLogs.length },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {currentTab === 'overview' && (
        <div className="flex flex-col gap-3.5">
          {isWidgetVisible('kpis') && (
            <section
              style={{ order: widgetOrderMap.get('kpis') ?? 1 }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
            >
              {kpiCards.map((c) => {
                const Icon = c.icon;
                return (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => onNavigateModule(c.target, c.tab ? { tab: c.tab } : undefined)}
                    className={`bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] hover:border-[#155EEF] rounded-xl ${
                      compact ? 'p-2.5' : 'p-3'
                    } text-left transition-colors flex flex-col justify-between gap-2`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#667085] dark:text-slate-400 truncate">
                        {c.label}
                      </span>
                      <Icon className="w-4 h-4 text-[#155EEF] shrink-0" />
                    </div>
                    <div>
                      <div className="font-display font-bold text-[20px] leading-tight tabular-nums text-[#101828] dark:text-white">
                        {c.value.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[#667085] dark:text-slate-400 mt-0.5 truncate">
                        {c.subtext}
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>
          )}

          {isWidgetVisible('quick_actions') && (
            <div style={{ order: widgetOrderMap.get('quick_actions') ?? 2 }}>
              <CmsCard title="Quick Actions" subtitle="Jump straight into authoring, media, or site appearance">
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                  {[
                    { label: 'Write Article', icon: Edit3, fn: onNewArticle },
                    { label: 'Home Manager', icon: Palette, fn: () => onNavigateModule('home-manager') },
                    { label: 'Template Editor', icon: Sliders, fn: () => onNavigateModule('template-editor') },
                    { label: 'Manage Ads', icon: Megaphone, fn: () => onNavigateModule('ads') },
                    { label: 'Add Page', icon: FileText, fn: () => onNavigateModule('pages') },
                    { label: 'Add Video', icon: Video, fn: () => onNavigateModule('videos') },
                    { label: 'Upload Media', icon: Upload, fn: () => onNavigateModule('media') },
                    { label: 'Maintenance', icon: Wrench, fn: () => onNavigateModule('maintenance') },
                  ].map((qa) => (
                    <button
                      key={qa.label}
                      type="button"
                      onClick={qa.fn}
                      className="rounded-lg border border-[#E4E7EC] dark:border-[#123661] hover:border-[#155EEF] bg-[#F9FAFB] dark:bg-[#03152D] p-2.5 flex flex-col items-center justify-center text-center gap-1.5 transition-colors"
                    >
                      <qa.icon className="w-4 h-4 text-[#155EEF]" />
                      <span className="text-[11.5px] font-semibold text-[#101828] dark:text-slate-200 whitespace-nowrap">
                        {qa.label}
                      </span>
                    </button>
                  ))}
                </div>
              </CmsCard>
            </div>
          )}

          {isWidgetVisible('recent_articles') && (
            <div
              style={{ order: widgetOrderMap.get('recent_articles') ?? 3 }}
              className="grid grid-cols-1 xl:grid-cols-12 gap-3.5"
            >
              <div className="xl:col-span-7">
                <CmsCard
                  title="Recent Articles"
                  subtitle="Latest content updates across published, draft, scheduled, and review states"
                  actions={
                    <button
                      type="button"
                      onClick={() => onNavigateModule('articles')}
                      className="text-[12px] font-semibold text-[#155EEF] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Articles Manager</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  }
                >
                  {overview.recentArticles.length === 0 ? (
                    <CmsEmptyState
                      title="No articles yet"
                      description="Create your first article using the Visual Article Editor."
                      action={
                        <button type="button" onClick={onNewArticle} className={CMS_BTN_PRIMARY}>
                          Write First Article
                        </button>
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[12px]">
                        <thead>
                          <tr className="text-left text-[11px] font-semibold text-[#667085] dark:text-slate-400 border-b border-[#E4E7EC] dark:border-[#123661]">
                            <th className="pb-2 pr-3">Title</th>
                            <th className="pb-2 pr-3">Category</th>
                            <th className="pb-2 pr-3">Status</th>
                            <th className="pb-2 pr-3">Views</th>
                            <th className="pb-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2F4F7] dark:divide-[#0D2E54]">
                          {overview.recentArticles.slice(0, 6).map((art) => (
                            <tr key={art.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547]/40">
                              <td className="py-2.5 pr-3">
                                <div className="flex items-center gap-2.5 max-w-[260px]">
                                  <img
                                    src={art.coverImage}
                                    alt={art.title}
                                    className="w-9 h-6 rounded object-cover shrink-0 bg-slate-100"
                                  />
                                  <span className="font-semibold text-[#101828] dark:text-white truncate">
                                    {art.title}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 pr-3 text-[#475467] dark:text-slate-300 whitespace-nowrap">
                                {art.category}
                              </td>
                              <td className="py-2.5 pr-3">
                                <StatusText status={art.workflowState === 'pending_review' ? 'pending_review' : art.status} />
                              </td>
                              <td className="py-2.5 pr-3 tabular-nums font-medium">
                                {art.views.toLocaleString()}
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onNavigateModule('articles')}
                                  className="text-[11.5px] font-semibold text-[#155EEF] hover:underline mr-2.5"
                                >
                                  Edit
                                </button>
                                {art.status === 'published' && (
                                  <button
                                    type="button"
                                    onClick={() => window.open(getPublicSiteUrl(`/articles/${art.slug}`), '_blank', 'noopener')}
                                    aria-label={`View ${art.title}`}
                                    className="inline-flex text-slate-400 hover:text-[#155EEF]"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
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
              </div>

              <div className="xl:col-span-5">
                {isWidgetVisible('moderation') && (
                  <CmsCard
                    title="Moderation & Inbox Queue"
                    actions={
                      <div className="flex items-center gap-1 bg-[#F2F4F7] dark:bg-[#0A2547] p-0.5 rounded-lg text-[11px]">
                        <button
                          type="button"
                          onClick={() => setCommTab('comments')}
                          className={`px-2.5 py-1 rounded-md font-semibold ${
                            commTab === 'comments' ? 'bg-white dark:bg-[#041C3A] text-[#155EEF] shadow-sm' : 'text-[#475467] dark:text-slate-300'
                          }`}
                        >
                          Comments ({overview.recentComments.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCommTab('messages')}
                          className={`px-2.5 py-1 rounded-md font-semibold ${
                            commTab === 'messages' ? 'bg-white dark:bg-[#041C3A] text-[#155EEF] shadow-sm' : 'text-[#475467] dark:text-slate-300'
                          }`}
                        >
                          Messages ({overview.recentMessages.length})
                        </button>
                      </div>
                    }
                  >
                    {commTab === 'comments' ? (
                      overview.recentComments.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-500">No reader comments yet.</div>
                      ) : (
                        <div className="divide-y divide-[#F2F4F7] dark:divide-[#0D2E54]">
                          {overview.recentComments.slice(0, 5).map((cm) => (
                            <div key={cm.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="font-semibold text-[#101828] dark:text-white truncate">
                                  {cm.authorName} · <StatusText status={cm.status} />
                                </div>
                                <div className="text-[11.5px] text-[#667085] dark:text-slate-400 truncate">
                                  {cm.content}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {cm.status !== 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() => onApproveComment(cm.id)}
                                    title="Approve comment"
                                    className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-semibold"
                                  >
                                    Approve
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onNavigateModule('comments')}
                                  aria-label="Open Comments"
                                  className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-[#0A2547]"
                                >
                                  <Reply className="w-3.5 h-3.5 text-[#155EEF]" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : overview.recentMessages.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500">No contact messages yet.</div>
                    ) : (
                      <div className="divide-y divide-[#F2F4F7] dark:divide-[#0D2E54]">
                        {overview.recentMessages.slice(0, 5).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => onNavigateModule('messages')}
                            className="w-full py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547]/40"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#101828] dark:text-white truncate">
                                {m.senderName} · <StatusText status={m.status} />
                              </div>
                              <div className="text-[11.5px] text-[#667085] dark:text-slate-400 truncate">
                                {m.subject}
                              </div>
                            </div>
                            <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">{m.createdAt}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </CmsCard>
                )}
              </div>
            </div>
          )}

          {isWidgetVisible('ads_overview') && (
            <div style={{ order: widgetOrderMap.get('ads_overview') ?? 4 }}>
              <CmsCard
                title="Advertisement Control Summary"
                subtitle="Global delivery status, active slot coverage, and direct impression/click counters"
                actions={
                  <button
                    type="button"
                    onClick={() => onNavigateModule('ads')}
                    className={CMS_BTN_PRIMARY}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Open Advertisement Manager</span>
                  </button>
                }
              >
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#F9FAFB] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                    <div className="text-[#667085] dark:text-slate-400 text-[11px]">Master Delivery</div>
                    <div className="font-bold text-sm mt-1">
                      {overview.earnings.monetizationActive ? 'Enabled' : 'Paused / Off'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F9FAFB] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                    <div className="text-[#667085] dark:text-slate-400 text-[11px]">Enabled Placements</div>
                    <div className="font-bold text-sm mt-1 tabular-nums">
                      {overview.kpis.enabledAdPlacements} / {overview.kpis.totalAdPlacements}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F9FAFB] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                    <div className="text-[#667085] dark:text-slate-400 text-[11px]">Ad Impressions</div>
                    <div className="font-bold text-sm mt-1 tabular-nums">{overview.earnings.impressions}</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F9FAFB] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                    <div className="text-[#667085] dark:text-slate-400 text-[11px]">Ad Clicks · CTR</div>
                    <div className="font-bold text-sm mt-1 tabular-nums">
                      {overview.earnings.clicks} · {overview.earnings.ctr}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F9FAFB] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                    <div className="text-[#667085] dark:text-slate-400 text-[11px]">Google AdSense</div>
                    <div className="font-bold text-sm mt-1">
                      {overview.earnings.adsenseConfigured ? 'Configured' : 'Not Configured'}
                    </div>
                  </div>
                </div>
              </CmsCard>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CONTENT INVENTORY & DIAGNOSTICS */}
      {currentTab === 'content-summary' && (
        <div className="space-y-3">
          {loadWarnings.length > 0 && (
            <div className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Data loading failure:</strong> Could not load {loadWarnings.join(', ')}. Counts are not masked as complete; retry to verify live records.
              </span>
              {onRefreshWorkspace && (
                <button
                  type="button"
                  onClick={onRefreshWorkspace}
                  className="px-3 py-1 rounded-lg bg-red-700 text-white font-semibold"
                >
                  Retry Load
                </button>
              )}
            </div>
          )}
          <CmsCard
            title="Content Inventory & Diagnostic Summary"
            subtitle="Live counts across every module. Click any count to open the exact filtered workspace tab."
          >
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-left text-[11px] font-semibold text-[#667085] dark:text-slate-400 border-b border-[#E4E7EC] dark:border-[#123661]">
                    <th className="py-2 pr-3">Content Type</th>
                    <th className="py-2 pr-2.5 text-right">Total</th>
                    <th className="py-2 pr-2.5 text-right">Published / Active</th>
                    <th className="py-2 pr-2.5 text-right">Draft / Pending</th>
                    <th className="py-2 pr-2.5 text-right">Scheduled</th>
                    <th className="py-2 pr-2.5 text-right">Pending Review</th>
                    <th className="py-2 pr-2.5 text-right">Archived / Disabled</th>
                    <th className="py-2 pr-2.5 text-right">Trash</th>
                    <th className="py-2 pr-3 text-right">Homepage Eligible</th>
                    <th className="py-2 pr-3">Diagnostic</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7] dark:divide-[#0D2E54]">
                  {(overview.contentSummary || []).map((row) => {
                    const key = row.module.toLowerCase();
                    const modKey: AdminModuleKey =
                      row.moduleKey ||
                      (key.includes('article')
                        ? 'articles'
                        : key.includes('page')
                          ? 'pages'
                          : key.includes('video')
                            ? 'videos'
                            : key.includes('gallery')
                              ? 'gallery'
                              : key.includes('document')
                                ? 'documents'
                                : key.includes('announcement')
                                  ? 'announcements'
                                  : key.includes('comment')
                                    ? 'comments'
                                    : key.includes('message')
                                      ? 'messages'
                                      : key.includes('subscriber')
                                        ? 'newsletter'
                                        : 'ads');

                    const getTab = (col: 'total' | 'published' | 'draft' | 'scheduled' | 'pendingReview' | 'archivedDisabled' | 'trash'): string | undefined => {
                      if (modKey === 'articles') {
                        if (col === 'total') return 'all';
                        if (col === 'published') return 'published';
                        if (col === 'draft') return 'drafts';
                        if (col === 'scheduled') return 'scheduled';
                        if (col === 'pendingReview') return 'pending-review';
                        if (col === 'archivedDisabled') return 'archived';
                        if (col === 'trash') return 'trash';
                      }
                      if (modKey === 'ads') {
                        if (col === 'total') return 'all';
                        if (col === 'published') return 'active';
                        if (col === 'draft' || col === 'archivedDisabled') return 'paused';
                        if (col === 'scheduled') return 'scheduled';
                      }
                      if (modKey === 'comments') {
                        if (col === 'total') return 'all';
                        if (col === 'published') return 'approved';
                        if (col === 'draft') return 'pending';
                        if (col === 'trash') return 'spam';
                      }
                      if (modKey === 'messages') {
                        if (col === 'total') return 'all';
                        if (col === 'published') return 'replied';
                        if (col === 'draft') return 'unread';
                        if (col === 'archivedDisabled') return 'archived';
                      }
                      if (modKey === 'pages' || modKey === 'videos' || modKey === 'gallery' || modKey === 'documents') {
                        if (col === 'total') return 'all';
                        if (col === 'published') return 'published';
                        if (col === 'draft') return 'draft';
                        if (col === 'trash') return 'trashed';
                      }
                      return undefined;
                    };

                    const archDisabledCount = (row.archived ?? 0) + (row.disabled ?? 0);
                    const diagColor =
                      row.diagnosticStatus === 'ok'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                        : row.diagnosticStatus === 'empty'
                          ? 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-[#0A2547] dark:text-slate-300 dark:border-[#163B66]'
                          : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';

                    const diagText =
                      row.diagnosticNote ||
                      (row.total === 0
                        ? 'No records available'
                        : row.published === 0
                          ? 'Available but unpublished'
                          : 'Publicly live');

                    const CellBtn = ({ val, tab, cls = '' }: { val: number; tab?: string; cls?: string }) => (
                      <button
                        type="button"
                        onClick={() => onNavigateModule(modKey, tab ? { tab } : undefined)}
                        title={`Open ${row.module}${tab ? ` (${tab})` : ''}`}
                        className={`inline-block px-1.5 py-0.5 rounded hover:bg-[#EFF4FF] dark:hover:bg-[#0A2547] hover:text-[#155EEF] tabular-nums transition-colors ${cls}`}
                      >
                        {val.toLocaleString()}
                      </button>
                    );

                    return (
                      <tr key={row.module} className="hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547]/40">
                        <td className="py-2.5 pr-3 font-semibold text-[#101828] dark:text-white whitespace-nowrap">{row.module}</td>
                        <td className="py-2.5 pr-2.5 text-right font-bold">
                          <CellBtn val={row.total} tab={getTab('total')} />
                        </td>
                        <td className="py-2.5 pr-2.5 text-right text-[#027A48] dark:text-emerald-300 font-semibold">
                          <CellBtn val={row.published} tab={getTab('published')} />
                        </td>
                        <td className="py-2.5 pr-2.5 text-right">
                          <CellBtn val={row.draft} tab={getTab('draft')} />
                        </td>
                        <td className="py-2.5 pr-2.5 text-right">
                          <CellBtn val={row.scheduled ?? 0} tab={getTab('scheduled')} />
                        </td>
                        <td className="py-2.5 pr-2.5 text-right">
                          <CellBtn val={row.pendingReview ?? 0} tab={getTab('pendingReview')} />
                        </td>
                        <td className="py-2.5 pr-2.5 text-right">
                          <CellBtn val={archDisabledCount} tab={getTab('archivedDisabled')} />
                        </td>
                        <td className="py-2.5 pr-2.5 text-right">
                          <CellBtn val={row.trashed ?? 0} tab={getTab('trash')} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <button
                            type="button"
                            onClick={() => onNavigateModule((row.homepageEligible ?? 0) > 0 ? 'home-manager' : modKey, (row.homepageEligible ?? 0) > 0 ? undefined : { tab: getTab('published') })}
                            className="inline-block px-1.5 py-0.5 rounded hover:bg-[#EFF4FF] dark:hover:bg-[#0A2547] hover:text-[#155EEF] tabular-nums"
                          >
                            {(row.homepageEligible ?? row.published).toLocaleString()}
                          </button>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${diagColor}`}>
                            {diagText}
                          </span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onNavigateModule(modKey, getTab('total') ? { tab: getTab('total') } : undefined)}
                            className="text-[12px] font-semibold text-[#155EEF] hover:underline"
                          >
                            Manage →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CmsCard>
        </div>
      )}

      {/* TAB 3: PERFORMANCE */}
      {currentTab === 'performance' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
          <div className="xl:col-span-7">
            <CmsCard
              title="Traffic & Engagement Telemetry"
              subtitle="Recorded first-party pageview events without synthetic padding"
              actions={
                <div className="flex items-center gap-1 bg-[#F2F4F7] dark:bg-[#0A2547] p-0.5 rounded-lg text-[11px]">
                  {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`px-2.5 py-1 rounded-md font-semibold capitalize ${
                        timeframe === tf ? 'bg-[#155EEF] text-white' : 'text-[#475467] dark:text-slate-300'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              }
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                {[
                  { label: 'Total Visitors', val: overview.analytics.totalVisitors, icon: Users },
                  { label: 'Unique Visitors', val: overview.analytics.uniqueVisitors, icon: Users },
                  { label: 'Page Views', val: overview.analytics.pageViews, icon: Eye },
                  { label: 'Avg. Engagement', val: overview.analytics.avgEngagement, icon: Clock },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg p-3 border border-[#E4E7EC] dark:border-[#123661] bg-[#F9FAFB] dark:bg-[#03152D]">
                    <div className="text-[11px] text-[#667085] dark:text-slate-400">{m.label}</div>
                    <div className="font-display font-bold text-lg tabular-nums mt-0.5">{m.val}</div>
                  </div>
                ))}
              </div>
              <svg viewBox="0 0 360 120" className="w-full h-36" role="img" aria-label="Traffic trend chart">
                {[0, 30, 60, 90].map((y) => (
                  <line key={y} x1="20" y1={y + 10} x2="345" y2={y + 10} stroke="currentColor" strokeOpacity="0.08" />
                ))}
                <g transform="translate(22, 8)">
                  <path d={buildPath(series.map((s) => s.previous), 320, 90, maxTraffic)} fill="none" stroke="#94A3B8" strokeWidth="2" />
                  <path d={buildPath(series.map((s) => s.current), 320, 90, maxTraffic)} fill="none" stroke="#155EEF" strokeWidth="2.5" />
                </g>
              </svg>
            </CmsCard>
          </div>

          <div className="xl:col-span-5 space-y-3.5">
            <CmsCard title="Traffic Sources & Devices">
              <div className="flex items-center gap-4 mb-4">
                <svg viewBox="0 0 84 84" className="w-20 h-20 shrink-0" role="img" aria-label="Traffic sources">
                  {overview.analytics.sources.map((src) => {
                    const dash = (src.percent / 100) * circ;
                    const seg = (
                      <circle
                        key={src.name}
                        cx="42"
                        cy="42"
                        r={radius}
                        fill="none"
                        stroke={src.color}
                        strokeWidth="11"
                        strokeDasharray={`${dash} ${circ - dash}`}
                        strokeDashoffset={-offset}
                        transform="rotate(-90 42 42)"
                      />
                    );
                    offset += dash;
                    return seg;
                  })}
                </svg>
                <div className="flex-1 space-y-1.5 text-xs">
                  {overview.analytics.sources.map((src) => (
                    <div key={src.name} className="flex items-center justify-between">
                      <span>{src.name}</span>
                      <span className="font-bold tabular-nums">{src.percent}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['Desktop', 'Mobile', 'Tablet'] as const).map((name) => {
                  const found = overview.analytics.devices.find((d) => d.name === name);
                  const Icon = name === 'Desktop' ? Monitor : name === 'Mobile' ? Smartphone : Tablet;
                  return (
                    <div key={name} className="rounded-lg border border-[#E4E7EC] dark:border-[#123661] p-2.5 text-center">
                      <Icon className="w-4 h-4 mx-auto text-[#155EEF]" />
                      <div className="text-[11px] text-[#667085] mt-1">{name}</div>
                      <div className="font-bold text-xs tabular-nums">{found ? `${found.percent}%` : '0%'}</div>
                    </div>
                  );
                })}
              </div>
            </CmsCard>

            <CmsCard title="Top Performing Routes">
              {overview.analytics.topPages.length === 0 ? (
                <div className="text-xs text-slate-500">No route views recorded yet.</div>
              ) : (
                <div className="space-y-2 text-xs">
                  {overview.analytics.topPages.map((p) => (
                    <div key={p.path} className="flex items-center justify-between py-1 border-b border-[#F2F4F7] dark:border-[#0D2E54] last:border-0">
                      <span className="truncate font-mono text-[11.5px]">{p.path}</span>
                      <span className="font-bold tabular-nums">{p.views.toLocaleString()} views</span>
                    </div>
                  ))}
                </div>
              )}
            </CmsCard>
          </div>
        </div>
      )}

      {/* TAB 4: WEBSITE HEALTH */}
      {currentTab === 'website-health' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <CmsCard title="Public Availability & Maintenance">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#667085]">Public Mode</span>
                <span className="font-bold">{settings?.maintenanceMode ? 'Maintenance Active' : 'Online'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Primary Domain</span>
                <span className="font-semibold">{settings?.domain || 'salikramtimalsina.com.np'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Timezone</span>
                <span className="font-semibold">{settings?.timezone || 'Asia/Kathmandu'}</span>
              </div>
              <div className="pt-2">
                <button type="button" onClick={() => onNavigateModule('maintenance')} className={CMS_BTN_SECONDARY}>
                  Open Maintenance Centre
                </button>
              </div>
            </div>
          </CmsCard>

          <CmsCard title="Media Storage & Backups">
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#667085]">Stored Media Files</span>
                <span className="font-bold tabular-nums">{overview.mediaCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Recorded Media Size</span>
                <span className="font-bold tabular-nums">
                  {overview.storageBytes > 0 ? `${(overview.storageBytes / (1024 * 1024)).toFixed(2)} MB` : '0.00 MB'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#667085]">Latest Backup</span>
                <span className="font-semibold tabular-nums">{overview.latestBackupAt || 'None recorded'}</span>
              </div>
              <div className="pt-2 flex gap-2">
                <button type="button" onClick={() => onNavigateModule('media')} className={CMS_BTN_SECONDARY}>
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>Media Library</span>
                </button>
                <button type="button" onClick={() => onNavigateModule('backup')} className={CMS_BTN_PRIMARY}>
                  Backups
                </button>
              </div>
            </div>
          </CmsCard>

          <CmsCard title="Security & Integrations">
            <div className="space-y-2 text-xs">
              {(settings?.integrations || []).slice(0, 4).map((intg) => (
                <div key={intg.id} className="flex justify-between items-center">
                  <span className="truncate">{intg.name}</span>
                  <StatusText status={intg.status === 'unconfigured' ? 'Not Configured' : intg.status} />
                </div>
              ))}
              <div className="pt-2">
                <button type="button" onClick={() => onNavigateModule('security')} className={CMS_BTN_SECONDARY}>
                  Open Security Module
                </button>
              </div>
            </div>
          </CmsCard>
        </div>
      )}

      {/* TAB 5: RECENT ACTIVITY */}
      {currentTab === 'recent-activity' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-8">
            <CmsCard
              title="Administrative Activity Log"
              actions={
                <button type="button" onClick={() => onNavigateModule('activity-logs')} className={CMS_BTN_SECONDARY}>
                  Full Audit Logs →
                </button>
              }
            >
              {overview.auditLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">No audit events recorded yet.</div>
              ) : (
                <div className="divide-y divide-[#F2F4F7] dark:divide-[#0D2E54]">
                  {overview.auditLogs.map((log) => (
                    <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-[#101828] dark:text-white">{log.summary}</div>
                        <div className="text-[11px] text-[#667085] dark:text-slate-400">
                          {log.actorName} ({log.actorEmail}) · {log.action}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                        {log.createdAt}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CmsCard>
          </div>

          <div className="lg:col-span-4">
            <CmsCard title="Scheduled Queue">
              {!overview.calendarEvents?.length ? (
                <div className="py-8 text-center text-xs text-slate-500">No scheduled articles or maintenance windows.</div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {overview.calendarEvents.map((ev) => (
                    <div key={ev.id} className="p-2.5 rounded-lg border border-[#E4E7EC] dark:border-[#123661]">
                      <div className="font-semibold text-[#101828] dark:text-white">{ev.subtitle}</div>
                      <div className="text-[11px] text-[#667085] dark:text-slate-400 mt-0.5 tabular-nums">
                        {ev.title} · {ev.dateIso}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CmsCard>
          </div>
        </div>
      )}

      {/* Dashboard Widget Customizer Drawer */}
      <CmsDrawer
        open={customizeOpen}
        title="Customize Overview Dashboard"
        subtitle="Show, hide, reorder widgets, or switch display density (persisted to your profile)"
        onClose={() => setCustomizeOpen(false)}
        footer={
          <>
            <button type="button" onClick={resetWidgets} className={CMS_BTN_SECONDARY}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Default</span>
            </button>
            <button type="button" onClick={() => setCustomizeOpen(false)} className={CMS_BTN_PRIMARY}>
              Done
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div>
            <div className="font-semibold mb-1.5">Layout Density</div>
            <div className="grid grid-cols-2 gap-2">
              {(['comfortable', 'compact'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSavePreferences?.({ ...effectivePrefs, dashboardDensity: d })}
                  className={`py-2 rounded-lg border text-xs font-semibold capitalize ${
                    effectivePrefs.dashboardDensity === d
                      ? 'border-[#155EEF] bg-blue-50 text-[#155EEF] dark:bg-blue-950/60 dark:text-sky-300'
                      : 'border-[#D0D5DD] dark:border-[#123661]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold">Overview Widgets</div>
            {sortedWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#E4E7EC] dark:border-[#123661]"
              >
                <label className="flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={w.visible}
                    onChange={() => toggleWidgetVisibility(w.id)}
                  />
                  <span>{w.label}</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidget(w.id, -1)}
                    aria-label={`Move ${w.label} up`}
                    className="p-1 rounded border border-[#D0D5DD] dark:border-[#123661] disabled:opacity-35"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedWidgets.length - 1}
                    onClick={() => moveWidget(w.id, 1)}
                    aria-label={`Move ${w.label} down`}
                    className="p-1 rounded border border-[#D0D5DD] dark:border-[#123661] disabled:opacity-35"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CmsDrawer>
    </div>
  );
}
