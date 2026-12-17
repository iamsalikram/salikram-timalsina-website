import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Database,
  DollarSign,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Mail,
  Megaphone,
  MessageSquare,
  Monitor,
  MoreHorizontal,
  MousePointerClick,
  Palette,
  Percent,
  Plus,
  RefreshCw,
  Reply,
  Settings,
  ShieldCheck,
  Smartphone,
  Tablet,
  TrendingDown,
  TrendingUp,
  Upload,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import type { AdminOverviewData, SiteSettings } from '../../shared/types';
import { useRouter } from '../router';
import type { AdminModuleKey } from '../components/AdminShell';
import { STLogoMark } from '../components/BrandMark';
import { getPublicSiteUrl } from '../api';

export function AdminDashboardView({
  overview,
  integrations,
  settings,
  onNavigateModule,
  onNewArticle,
  onQuickPublishHome,
  onApproveComment,
  onPreviewWebsite,
  onEndMaintenance,
}: {
  overview: AdminOverviewData;
  integrations?: SiteSettings['integrations'];
  settings?: SiteSettings;
  onNavigateModule: (mod: AdminModuleKey) => void;
  onNewArticle: () => void;
  onQuickPublishHome: () => void;
  onApproveComment: (id: string) => void;
  onPreviewWebsite?: () => void;
  onEndMaintenance?: () => Promise<void> | void;
}) {
  const { navigate } = useRouter();
  const [endingMaint, setEndingMaint] = useState(false);
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [commTab, setCommTab] = useState<'comments' | 'messages'>('comments');
  const [calMonth, setCalMonth] = useState(() =>
    overview.isDemoMode
      ? { year: 2026, month: 11 }
      : { year: new Date().getFullYear(), month: new Date().getMonth() }
  );
  const [selectedDay, setSelectedDay] = useState(() =>
    overview.isDemoMode ? 15 : new Date().getDate()
  );

  const isDemo = overview.isDemoMode;
  const liveLabel = isDemo ? '' : 'Live DB';

  const kpiCards: Array<{
    label: string;
    value: number;
    delta: string;
    up: boolean;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
    iconColor: string;
    target: AdminModuleKey;
  }> = [
    { label: 'Total Articles', value: overview.kpis.totalArticles, delta: isDemo ? '+12.4%' : liveLabel, up: true, icon: FileText, tint: 'bg-blue-50 dark:bg-blue-950/60', iconColor: 'text-blue-600', target: 'articles' },
    { label: 'Published', value: overview.kpis.publishedArticles, delta: isDemo ? '+14.1%' : liveLabel, up: true, icon: Check, tint: 'bg-emerald-50 dark:bg-emerald-950/60', iconColor: 'text-emerald-600', target: 'articles' },
    { label: 'Drafts', value: overview.kpis.draftArticles, delta: isDemo ? '-8.6%' : 'Unpublished', up: isDemo ? false : true, icon: Edit3, tint: 'bg-amber-50 dark:bg-amber-950/60', iconColor: 'text-amber-600', target: 'articles' },
    { label: 'Scheduled', value: overview.kpis.scheduledArticles, delta: isDemo ? '+20.0%' : 'Queued', up: true, icon: CalendarIcon, tint: 'bg-rose-50 dark:bg-rose-950/60', iconColor: 'text-rose-600', target: 'articles' },
    { label: 'Total Pages', value: overview.kpis.totalPages, delta: isDemo ? '+5.9%' : liveLabel, up: true, icon: BookOpen, tint: 'bg-indigo-50 dark:bg-indigo-950/60', iconColor: 'text-indigo-600', target: 'pages' },
    { label: 'Total Videos', value: overview.kpis.totalVideos, delta: isDemo ? '+16.7%' : liveLabel, up: true, icon: Video, tint: 'bg-red-50 dark:bg-red-950/60', iconColor: 'text-red-600', target: 'videos' },
    { label: 'Gallery Photos', value: overview.kpis.galleryPhotos, delta: isDemo ? '+22.5%' : liveLabel, up: true, icon: ImageIcon, tint: 'bg-green-50 dark:bg-green-950/60', iconColor: 'text-green-600', target: 'gallery' },
    { label: 'Documents', value: overview.kpis.documents, delta: isDemo ? '+12.0%' : liveLabel, up: true, icon: FolderPlus, tint: 'bg-orange-50 dark:bg-orange-950/60', iconColor: 'text-orange-600', target: 'documents' },
  ];

  const series = overview.analytics.trafficSeries[timeframe];
  const maxTraffic = Math.max(...series.flatMap((s) => [s.current, s.previous]), isDemo ? 10000 : 10);

  const buildPath = (pts: number[], w: number, h: number, maxVal: number) => {
    return pts
      .map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * w;
        const y = h - (v / maxVal) * (h - 14) - 7;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const revPts = overview.earnings.revenueSeries;
  const maxRev = Math.max(...revPts.map((r) => r.value), 240);
  const revLine = buildPath(revPts.map((r) => r.value), 260, 88, maxRev);
  const revArea = `${revLine} L 260 88 L 0 88 Z`;

  // Donut segments calculation
  const radius = 32;
  const circ = 2 * Math.PI * radius;
  let offset = 0;

  // Calendar grid
  const firstDay = new Date(calMonth.year, calMonth.month, 1).getDay();
  const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
  const monthName = new Date(calMonth.year, calMonth.month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const calCells: Array<{ day: number; inMonth: boolean }> = [];
  for (let i = 0; i < firstDay; i++) calCells.push({ day: 29 + i, inMonth: false });
  for (let d = 1; d <= daysInMonth; d++) calCells.push({ day: d, inMonth: true });
  while (calCells.length % 7 !== 0) calCells.push({ day: calCells.length - daysInMonth - firstDay + 1, inMonth: false });

  return (
    <div className="space-y-2.5">
      {/* Row 1: Blue Mountain Welcome Banner (y≈58-145) */}
      <section className="relative rounded-xl overflow-hidden bg-gradient-to-r from-[#1A6AD7] via-[#0B54E6] to-[#0031FA] text-white px-4 py-3.5 shadow-sm">
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="absolute inset-0 w-full h-full opacity-25 pointer-events-none" aria-hidden="true">
          <path d="M0 120 L160 55 L320 92 L520 35 L720 88 L910 42 L1200 95 L1200 120 Z" fill="#FFFFFF" fillOpacity="0.22" />
          <path d="M0 120 L220 75 L440 105 L640 58 L840 96 L1080 55 L1200 88 L1200 120 Z" fill="#38BDF8" fillOpacity="0.28" />
        </svg>

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <STLogoMark variant="circle" size={46} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-[19px] leading-tight">Welcome back, Salikram!</h1>
                {overview.isDemoMode && (
                  <span className="px-2 py-0.5 rounded bg-white/20 text-[10px] font-semibold tracking-wide text-white">
                    Demo Data
                  </span>
                )}
              </div>
              <p className="text-[11.5px] italic text-sky-100">&ldquo;Success is a series of small wins.&rdquo;</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  settings?.maintenanceMode
                    ? 'bg-amber-400 animate-pulse'
                    : settings?.maintenance?.status === 'Maintenance Scheduled'
                    ? 'bg-sky-300'
                    : 'bg-emerald-400'
                }`}
              />
              <div>
                <div className="text-blue-100/90 text-[10px]">Website Status</div>
                <div
                  className={`font-semibold ${
                    settings?.maintenanceMode ? 'text-amber-200' : 'text-emerald-300'
                  }`}
                >
                  {settings?.maintenanceMode ? 'Website Under Maintenance' : 'Website Online'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-200" />
              <div>
                <div className="text-blue-100/90 text-[10px]">Domain</div>
                <div className="font-semibold">{settings?.domain || 'salikramtimalsina.com.np'}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-sky-200" />
              <div>
                <div className="text-blue-100/90 text-[10px]">Last Updated</div>
                <div className="font-semibold tabular-nums">
                  {isDemo
                    ? 'Dec 15, 2026, 10:24 AM'
                    : overview.lastUpdatedAt
                    ? new Date(overview.lastUpdatedAt).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                        timeZone: 'Asia/Kathmandu',
                      })
                    : 'Live Sync'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                settings?.maintenanceMode && onPreviewWebsite
                  ? onPreviewWebsite()
                  : window.open(getPublicSiteUrl('/'), '_blank')
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#155EEF] text-[11.5px] font-semibold hover:bg-blue-50 shadow-sm"
            >
              <span>View Website</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onQuickPublishHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 border border-white/30 text-white text-[11.5px] font-semibold hover:bg-white/25"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Quick Publish</span>
            </button>
          </div>
        </div>
      </section>

      {/* Prominent Maintenance Status Banner (shown dynamically when active or scheduled) */}
      {settings?.maintenanceMode && (
        <section
          aria-label="Active Maintenance Status"
          className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
            <div>
              <span className="font-bold text-amber-950 dark:text-amber-100">Website Under Maintenance</span>
              <span className="text-amber-800 dark:text-amber-200 ml-2">
                Public visitors currently see the maintenance notice. All CMS tools remain active.
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => (onPreviewWebsite ? onPreviewWebsite() : navigate('/'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#041F3E] border border-amber-300 dark:border-[#1E497A] text-[#0F172A] dark:text-white text-[11.5px] font-semibold hover:bg-amber-100/60"
            >
              <Eye className="w-3.5 h-3.5 text-[#155EEF]" />
              <span>Preview Website</span>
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-[11.5px] font-semibold disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{endingMaint ? 'Restoring...' : 'End Maintenance'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('settings')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#01132C] hover:bg-[#0A2547] text-white text-[11.5px] font-semibold"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Manage Settings</span>
            </button>
          </div>
        </section>
      )}

      {!settings?.maintenanceMode && settings?.maintenance?.status === 'Maintenance Scheduled' && (
        <section
          aria-label="Scheduled Maintenance Notice"
          className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 text-sky-900 dark:text-sky-100">
            <Clock className="w-3.5 h-3.5 text-[#155EEF]" />
            <span>
              <strong>Website Online</strong> · Maintenance Scheduled for{' '}
              <span className="font-semibold tabular-nums">
                {settings.maintenance.startDate} {settings.maintenance.startTime} → {settings.maintenance.endDate}{' '}
                {settings.maintenance.endTime} NPT
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('settings')}
            className="text-[11.5px] font-semibold text-[#155EEF] hover:underline"
          >
            Manage Schedule →
          </button>
        </section>
      )}

      {/* Row 2: 8 Equal KPI Cards (y≈154-221) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onNavigateModule(c.target)}
              className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#155EEF] rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <div className={`w-9 h-9 rounded-full ${c.tint} flex items-center justify-center shrink-0`}>
                <Icon className={`w-4 h-4 ${c.iconColor}`} />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-[17px] leading-tight tabular-nums text-[#0F172A] dark:text-white">
                  {c.value}
                </div>
                <div className="text-[10.5px] text-[#64748B] dark:text-slate-400 truncate">{c.label}</div>
                <div className={`inline-flex items-center gap-0.5 text-[10px] font-semibold tabular-nums ${c.up ? 'text-emerald-600' : 'text-red-500'}`}>
                  {c.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  <span>{c.delta}</span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Row 3: Website Analytics (left) & Earnings & Advertisements (right) (y≈234-587) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch">
        {/* Website Analytics */}
        <div className="xl:col-span-6 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#155EEF]" />
              <h2 className="font-display font-bold text-[13.5px]">Website Analytics</h2>
            </div>
            <div className="flex items-center gap-1 bg-[#F1F5F9] dark:bg-[#0A2547] p-0.5 rounded-lg text-[11px]">
              {(['daily', 'weekly', 'monthly'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded-md font-semibold capitalize transition-colors ${
                    timeframe === tf ? 'bg-[#155EEF] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: 'Total Visitors', val: overview.analytics.totalVisitors, delta: isDemo ? '↑ +18.7%' : 'Recorded', icon: Users, color: 'text-blue-600', bg: 'bg-blue-50/70 dark:bg-blue-950/40' },
              { label: 'Unique Visitors', val: overview.analytics.uniqueVisitors, delta: isDemo ? '↑ +15.9%' : 'Unique hashes', icon: UserCheckCompact, color: 'text-sky-600', bg: 'bg-sky-50/70 dark:bg-sky-950/40' },
              { label: 'Page Views', val: overview.analytics.pageViews, delta: isDemo ? '↑ +21.3%' : 'Events', icon: Eye, color: 'text-indigo-600', bg: 'bg-indigo-50/70 dark:bg-indigo-950/40' },
              { label: 'Avg. Engagement', val: overview.analytics.avgEngagement, delta: isDemo ? '↑ +12.6%' : 'Avg duration', icon: Clock, color: 'text-purple-600', bg: 'bg-purple-50/70 dark:bg-purple-950/40' },
            ].map((m) => (
              <div key={m.label} className={`${m.bg} rounded-lg p-2 flex items-center gap-2 border border-[#E2E8F0]/60 dark:border-[#123661]`}>
                <m.icon className={`w-4 h-4 ${m.color} shrink-0`} />
                <div className="min-w-0">
                  <div className="font-display font-bold text-[13.5px] leading-tight tabular-nums">{m.val}</div>
                  <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">{m.label}</div>
                  <div className="text-[9.5px] font-semibold text-emerald-600 tabular-nums">{m.delta}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Website Traffic Trend */}
            <div className="md:col-span-7 border border-[#E2E8F0] dark:border-[#123661] rounded-lg p-2.5">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="font-bold">Website Traffic Trend</span>
                <div className="flex items-center gap-2.5 text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-0.5 bg-[#2563EB]" /> Current Period</span>
                  <span className="inline-flex items-center gap-1"><span className="w-2 h-0.5 bg-[#A78BFA]" /> Previous Period</span>
                </div>
              </div>
              <svg viewBox="0 0 300 105" className="w-full h-[108px]" role="img" aria-label="Website traffic trend chart">
                {[0, 25, 50, 75].map((y) => (
                  <line key={y} x1="24" y1={y + 10} x2="295" y2={y + 10} stroke="currentColor" strokeOpacity="0.08" />
                ))}
                <g transform="translate(26, 8)">
                  <path
                    d={buildPath(series.map((s) => s.previous), 266, 80, maxTraffic)}
                    fill="none"
                    stroke="#A78BFA"
                    strokeWidth="2"
                  />
                  <path
                    d={buildPath(series.map((s) => s.current), 266, 80, maxTraffic)}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="2.4"
                  />
                  {series.map((s, idx) => {
                    const cx = (idx / Math.max(1, series.length - 1)) * 266;
                    const cy = 80 - (s.current / maxTraffic) * 66 - 7;
                    return <circle key={s.label} cx={cx} cy={cy} r="2.8" fill="#2563EB" />;
                  })}
                </g>
                {series.map((s, idx) => (
                  <text
                    key={s.label}
                    x={26 + (idx / Math.max(1, series.length - 1)) * 266}
                    y="101"
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="#64748B"
                  >
                    {s.label}
                  </text>
                ))}
              </svg>
            </div>

            {/* Traffic Sources Donut */}
            <div className="md:col-span-5 border border-[#E2E8F0] dark:border-[#123661] rounded-lg p-2.5 flex flex-col justify-between">
              <div className="text-[11px] font-bold">Traffic Sources</div>
              <div className="flex items-center gap-2.5 my-auto">
                <svg viewBox="0 0 84 84" className="w-20 h-20 shrink-0" role="img" aria-label="Traffic sources breakdown">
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
                  <text x="42" y="40" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">
                    {overview.analytics.pageViews}
                  </text>
                  <text x="42" y="50" textAnchor="middle" fontSize="7.5" fill="#64748B">
                    Visits
                  </text>
                </svg>
                <div className="flex-1 space-y-1 text-[10px]">
                  {overview.analytics.sources.map((src) => (
                    <div key={src.name} className="flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: src.color }} />
                        <span className="truncate">{src.name}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{src.percent}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Device Distribution + Top Performing Pages */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 space-y-1.5">
              <div className="text-[11px] font-bold">Device Distribution</div>
              <div className="grid grid-cols-3 gap-2">
                {(['Desktop', 'Mobile', 'Tablet'] as const).map((name) => {
                  const found = overview.analytics.devices.find((d) => d.name === name);
                  const pct = found ? `${found.percent}%` : '0%';
                  const Icon = name === 'Desktop' ? Monitor : name === 'Mobile' ? Smartphone : Tablet;
                  const bg =
                    name === 'Desktop'
                      ? 'bg-blue-50/70 dark:bg-blue-950/40'
                      : name === 'Mobile'
                      ? 'bg-purple-50/70 dark:bg-purple-950/40'
                      : 'bg-emerald-50/70 dark:bg-emerald-950/40';
                  const color =
                    name === 'Desktop' ? 'text-blue-600' : name === 'Mobile' ? 'text-purple-600' : 'text-emerald-600';
                  return (
                    <div key={name} className={`${bg} rounded-lg p-2 text-center border border-[#E2E8F0]/60 dark:border-[#123661]`}>
                      <Icon className={`w-4 h-4 mx-auto ${color}`} />
                      <div className="text-[10px] text-slate-500 mt-1">{name}</div>
                      <div className="text-[12px] font-bold tabular-nums">{pct}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-6 space-y-1.5">
              <div className="text-[11px] font-bold">Top Performing Pages</div>
              <div className="space-y-1 text-[10.5px]">
                {overview.analytics.topPages.map((p, idx) => (
                  <div key={p.path} className="flex items-center justify-between gap-2 py-0.5 border-b border-slate-100 dark:border-[#103057] last:border-0">
                    <span className="truncate font-medium">
                      {idx + 1}. {p.path}
                    </span>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-bold">{p.views.toLocaleString()}</span>
                      <span className="text-emerald-600 font-semibold">↑ {p.delta}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Earnings & Advertisements */}
        <div className="xl:col-span-6 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-amber-500" />
              <h2 className="font-display font-bold text-[13.5px]">Earnings & Advertisements</h2>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                overview.earnings.monetizationActive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Monetization: {overview.earnings.monetizationActive ? 'Active' : isDemo ? 'Demo Preview' : 'Not Configured'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Estimated Earnings', val: overview.earnings.estimatedEarnings, delta: isDemo ? '↑ +19.8%' : overview.earnings.monetizationActive ? 'Provider active' : 'Awaiting Ad Network', bg: 'bg-purple-50/70 dark:bg-purple-950/40' },
              { label: "Today's Earnings", val: overview.earnings.todayEarnings, delta: isDemo ? '↑ +12.1%' : 'No ad payout feed', bg: 'bg-emerald-50/70 dark:bg-emerald-950/40' },
              { label: 'Monthly Earnings', val: overview.earnings.monthlyEarnings, delta: isDemo ? '↑ +19.8%' : 'Direct telemetry', bg: 'bg-amber-50/70 dark:bg-amber-950/40' },
            ].map((e) => (
              <div key={e.label} className={`${e.bg} rounded-lg p-2.5 border border-[#E2E8F0]/60 dark:border-[#123661]`}>
                <div className="font-display font-bold text-[15px] tabular-nums">{e.val}</div>
                <div className="text-[10px] text-[#64748B] dark:text-slate-400">{e.label}</div>
                <div className={`text-[10px] font-semibold tabular-nums mt-0.5 ${isDemo ? 'text-emerald-600' : 'text-slate-500 dark:text-slate-400'}`}>{e.delta}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 space-y-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Ad Impressions', val: overview.earnings.impressions, icon: Eye, color: 'text-blue-600' },
                  { label: 'Ad Clicks', val: overview.earnings.clicks, icon: MousePointerClick, color: 'text-purple-600' },
                  { label: 'CTR', val: overview.earnings.ctr, icon: Percent, color: 'text-rose-600' },
                  { label: 'Page RPM', val: overview.earnings.rpm, icon: DollarSign, color: 'text-emerald-600' },
                ].map((m) => (
                  <div key={m.label} className="border border-[#E2E8F0] dark:border-[#123661] rounded-lg p-1.5 text-center">
                    <m.icon className={`w-3.5 h-3.5 mx-auto ${m.color}`} />
                    <div className="text-[11.5px] font-bold tabular-nums mt-0.5">{m.val}</div>
                    <div className="text-[9px] text-slate-500 truncate">{m.label}</div>
                  </div>
                ))}
              </div>

              <div className="border border-[#E2E8F0] dark:border-[#123661] rounded-lg p-2.5">
                <div className="text-[11px] font-bold mb-1">Revenue Trend (Estimated)</div>
                <svg viewBox="0 0 280 105" className="w-full h-[106px]" role="img" aria-label="Estimated revenue trend">
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <g transform="translate(10, 4)">
                    <path d={revArea} fill="url(#revGrad)" />
                    <path d={revLine} fill="none" stroke="#7C3AED" strokeWidth="2.2" />
                    {revPts.map((pt, idx) => {
                      const cx = (idx / Math.max(1, revPts.length - 1)) * 260;
                      const cy = 88 - (pt.value / maxRev) * 74 - 7;
                      return <circle key={pt.date} cx={cx} cy={cy} r="2.6" fill="#7C3AED" />;
                    })}
                  </g>
                  {revPts.map((pt, idx) => (
                    <text key={pt.date} x={10 + (idx / Math.max(1, revPts.length - 1)) * 260} y="102" textAnchor="middle" fontSize="8" fill="#64748B">
                      {pt.date}
                    </text>
                  ))}
                </svg>
              </div>
            </div>

            {/* Advertisement Placements Diagram + 7 Active Slots */}
            <div className="md:col-span-5 border border-[#E2E8F0] dark:border-[#123661] rounded-lg p-2.5 flex flex-col justify-between space-y-2">
              <div className="text-[11px] font-bold">Advertisement Placements</div>
              <div className="grid grid-cols-12 gap-2 items-center">
                {/* Miniature wireframe */}
                <div className="col-span-5 bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661] rounded-md p-1.5 space-y-1 text-[6.5px] font-bold text-white text-center">
                  <div className="bg-[#3B82F6] py-1 rounded">Header Banner</div>
                  <div className="h-5 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="bg-[#F59E0B] py-1 rounded">Below-Hero Ad</div>
                  <div className="grid grid-cols-3 gap-1">
                    <div className="col-span-2 space-y-1">
                      <div className="bg-[#10B981] py-1 rounded">In-Feed Ad</div>
                      <div className="bg-[#38BDF8] py-1 rounded">In-Article Ad</div>
                    </div>
                    <div className="bg-[#8B5CF6] rounded flex items-center justify-center p-0.5">Sidebar Ad</div>
                  </div>
                  <div className="bg-[#F472B6] py-1 rounded">Above-Footer Ad</div>
                </div>

                {/* 7 Status Rows */}
                <div className="col-span-7 space-y-1 text-[9.5px]">
                  {overview.adSlots.slice(0, 7).map((slot, i) => {
                    const colors = ['#3B82F6', '#F59E0B', '#0EA5E9', '#8B5CF6', '#10B981', '#06B6D4', '#EC4899'];
                    return (
                      <div key={slot.id} className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1 truncate">
                          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: colors[i % colors.length] }} />
                          <span className="truncate">{slot.name}</span>
                        </span>
                        <span className={`px-1.5 py-0.2 rounded text-[8.5px] font-semibold ${slot.enabled ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-100 text-slate-500'}`}>
                          {slot.enabled ? 'Active' : 'Off'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigateModule('ads')}
                className="w-full py-1.5 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Manage Ads</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Row 4: Recent Articles + Quick Actions + Recent Comments & Messages (y≈599-797) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch">
        {/* Recent Articles */}
        <div className="xl:col-span-5 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#155EEF]" />
                <h2 className="font-display font-bold text-[13.5px]">Recent Articles</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('articles')}
                className="text-[11px] font-semibold text-[#155EEF] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1"
              >
                <span>View All Articles</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[10.5px]">
                <thead>
                  <tr className="text-left text-slate-400 border-b border-[#E2E8F0] dark:border-[#123661]">
                    <th className="pb-1.5 pr-1.5 font-semibold">#</th>
                    <th className="pb-1.5 pr-2.5 font-semibold whitespace-nowrap">Article Title</th>
                    <th className="pb-1.5 pr-2.5 font-semibold whitespace-nowrap">Category</th>
                    <th className="pb-1.5 pr-3 font-semibold whitespace-nowrap">Published Date</th>
                    <th className="pb-1.5 pr-2.5 font-semibold whitespace-nowrap">Views</th>
                    <th className="pb-1.5 pr-2.5 font-semibold whitespace-nowrap">Status</th>
                    <th className="pb-1.5 font-semibold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0D2E54]">
                  {overview.recentArticles.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-400 dark:text-slate-500 text-xs">
                        No articles recorded yet.
                      </td>
                    </tr>
                  ) : overview.recentArticles.slice(0, 4).map((art, i) => (
                    <tr key={art.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0A2547]/40">
                      <td className="py-2 pr-1.5 tabular-nums text-slate-400">{i + 1}</td>
                      <td className="py-2 pr-2.5">
                        <div className="flex items-center gap-2 max-w-[155px]">
                          <img src={art.coverImage} alt={art.title} className="w-8 h-5 rounded object-cover shrink-0" />
                          <span className="font-semibold truncate">{art.title}</span>
                        </div>
                      </td>
                      <td className="py-2 pr-2">
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 text-[9.5px] font-semibold">
                          {art.category}
                        </span>
                      </td>
                      <td className="py-2 pr-2 tabular-nums text-slate-500 whitespace-nowrap">{art.publishedAt || 'Dec 18, 2026'}</td>
                      <td className="py-2 pr-2 tabular-nums font-semibold">{art.views > 0 ? art.views.toLocaleString() : '—'}</td>
                      <td className="py-2 pr-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold capitalize ${
                            art.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : art.status === 'draft'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                          }`}
                        >
                          {art.status}
                        </span>
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <button type="button" onClick={() => onNavigateModule('articles')} aria-label="Edit article" className="p-1 hover:text-[#155EEF]">
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => window.open(getPublicSiteUrl(`/articles/${art.slug}`), '_blank')}
                          aria-label="Open article"
                          className="p-1 hover:text-[#155EEF]"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                        <button type="button" onClick={() => onNavigateModule('articles')} aria-label="More options" className="p-1 hover:text-[#155EEF]">
                          <MoreHorizontal className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Quick Actions 4x2 */}
        <div className="xl:col-span-3 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2 mb-2.5">
            <Zap className="w-4 h-4 text-amber-500" />
            <h2 className="font-display font-bold text-[13.5px]">Quick Actions</h2>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Write New Article', icon: Edit3, bg: 'bg-blue-50 dark:bg-blue-950/60', color: 'text-blue-600', fn: onNewArticle },
              { label: 'Create Page', icon: FileText, bg: 'bg-purple-50 dark:bg-purple-950/60', color: 'text-purple-600', fn: () => onNavigateModule('pages') },
              { label: 'Add Video', icon: Video, bg: 'bg-red-50 dark:bg-red-950/60', color: 'text-red-600', fn: () => onNavigateModule('videos') },
              { label: 'Upload Photos', icon: Upload, bg: 'bg-emerald-50 dark:bg-emerald-950/60', color: 'text-emerald-600', fn: () => onNavigateModule('gallery') },
              { label: 'Add Document', icon: FolderPlus, bg: 'bg-amber-50 dark:bg-amber-950/60', color: 'text-amber-600', fn: () => onNavigateModule('documents') },
              { label: 'Manage Advertisements', icon: Megaphone, bg: 'bg-orange-50 dark:bg-orange-950/60', color: 'text-orange-600', fn: () => onNavigateModule('ads') },
              { label: 'Customize Website', icon: Palette, bg: 'bg-indigo-50 dark:bg-indigo-950/60', color: 'text-indigo-600', fn: () => onNavigateModule('home-manager') },
              { label: 'View Website', icon: ExternalLink, bg: 'bg-sky-50 dark:bg-sky-950/60', color: 'text-sky-600', fn: () => window.open(getPublicSiteUrl('/'), '_blank') },
            ].map((qa) => (
              <button
                key={qa.label}
                type="button"
                onClick={qa.fn}
                className={`${qa.bg} border border-[#E2E8F0]/70 dark:border-[#123661] hover:border-[#155EEF] rounded-lg p-2 flex flex-col items-center justify-center text-center gap-1 min-h-[68px] transition-colors`}
              >
                <qa.icon className={`w-4 h-4 ${qa.color}`} />
                <span className="text-[9.5px] font-semibold leading-tight text-[#0F172A] dark:text-slate-200">{qa.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Recent Comments & Messages */}
        <div className="xl:col-span-4 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-[#155EEF]" />
                <h2 className="font-display font-bold text-[13px]">Recent Comments & Messages</h2>
              </div>
              <div className="flex items-center gap-1 text-[10px]">
                <button
                  type="button"
                  onClick={() => setCommTab('comments')}
                  className={`px-2 py-0.5 rounded font-semibold ${commTab === 'comments' ? 'bg-blue-50 text-[#155EEF] dark:bg-blue-950' : 'text-slate-500'}`}
                >
                  Comments <span className="text-red-500">({overview.isDemoMode ? 24 : overview.recentComments.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCommTab('messages')}
                  className={`px-2 py-0.5 rounded font-semibold ${commTab === 'messages' ? 'bg-blue-50 text-[#155EEF] dark:bg-blue-950' : 'text-slate-500'}`}
                >
                  Messages <span className="text-red-500">({overview.isDemoMode ? 6 : overview.recentMessages.length})</span>
                </button>
              </div>
            </div>

            {commTab === 'comments' ? (
              <div className="space-y-2">
                {overview.recentComments.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 dark:text-slate-500 text-xs">
                    No comments recorded yet.
                  </div>
                ) : (
                  overview.recentComments.slice(0, 3).map((cm) => (
                    <div key={cm.id} className="flex items-center justify-between gap-2 text-[10.5px] py-1 border-b border-slate-100 dark:border-[#0D2E54] last:border-0">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-7 h-7 rounded-full bg-slate-200 dark:bg-[#0D2E54] font-bold text-[10px] flex items-center justify-center shrink-0">
                          {cm.authorName.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold truncate">{cm.authorName}</div>
                          <div className="text-[10px] text-slate-500 truncate">{cm.content}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 max-w-[100px]">
                        <div className="text-[10px] text-[#155EEF] truncate">{cm.targetTitle}</div>
                        <div className="text-[9.5px] text-slate-400">{cm.createdAt}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveComment(cm.id)}
                          title="Approve"
                          className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center hover:bg-emerald-100"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateModule('comments')}
                          title="Reply"
                          className="w-6 h-6 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-100"
                        >
                          <Reply className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {overview.recentMessages.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 dark:text-slate-500 text-xs">
                    No messages received yet.
                  </div>
                ) : (
                  overview.recentMessages.slice(0, 3).map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 text-[10.5px] py-1 border-b border-slate-100 dark:border-[#0D2E54] last:border-0">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{m.senderName} — {m.subject}</div>
                        <div className="text-[10px] text-slate-500 truncate">{m.body}</div>
                      </div>
                      <span className="text-[9.5px] text-slate-400 shrink-0">{m.createdAt}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="pt-2 mt-2 border-t border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between text-[10px]">
            <div className="flex items-center gap-3">
              <span className="text-amber-600 font-semibold">Pending Moderation: {overview.isDemoMode ? 5 : overview.recentComments.filter((c) => c.status === 'pending').length}</span>
              <span className="text-rose-600 font-semibold">Unread Messages: {overview.isDemoMode ? 6 : overview.recentMessages.filter((m) => m.status === 'unread').length}</span>
            </div>
            <button type="button" onClick={() => onNavigateModule('messages')} className="text-[#155EEF] font-semibold hover:underline">
              View All Messages →
            </button>
          </div>
        </div>
      </section>

      {/* Row 5: Publishing Calendar + Recent Activity + Website Health (y≈810-1013) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-stretch">
        {/* Publishing Calendar */}
        <div className="xl:col-span-4 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2 mb-2">
            <CalendarIcon className="w-4 h-4 text-[#155EEF]" />
            <h2 className="font-display font-bold text-[13.5px]">Publishing Calendar</h2>
          </div>

          <div className="grid grid-cols-12 gap-3 items-start">
            <div className="col-span-6">
              <div className="flex items-center justify-between text-[11px] font-bold mb-1.5">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    setCalMonth((c) => (c.month === 0 ? { year: c.year - 1, month: 11 } : { ...c, month: c.month - 1 }))
                  }
                  className="p-0.5 hover:bg-slate-100 dark:hover:bg-[#0A2547] rounded"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span>{monthName}</span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    setCalMonth((c) => (c.month === 11 ? { year: c.year + 1, month: 0 } : { ...c, month: c.month + 1 }))
                  }
                  className="p-0.5 hover:bg-slate-100 dark:hover:bg-[#0A2547] rounded"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] text-slate-400 mb-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center text-[10px]">
                {calCells.map((cell, i) => {
                  const isSel = cell.inMonth && cell.day === selectedDay;
                  const eventDays = new Set(
                    (overview.calendarEvents || [])
                      .map((ev) => {
                        const d = new Date(ev.dateIso);
                        if (Number.isNaN(d.getTime())) return -1;
                        return d.getFullYear() === calMonth.year && d.getMonth() === calMonth.month ? d.getDate() : -1;
                      })
                      .filter((d) => d > 0)
                  );
                  const hasDot = cell.inMonth && (isDemo ? [10, 14, 18, 20, 25].includes(cell.day) : eventDays.has(cell.day));
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!cell.inMonth}
                      onClick={() => cell.inMonth && setSelectedDay(cell.day)}
                      className={`relative h-6 rounded flex items-center justify-center tabular-nums ${
                        !cell.inMonth
                          ? 'text-slate-300 dark:text-slate-600'
                          : isSel
                          ? 'bg-[#155EEF] text-white font-bold'
                          : 'hover:bg-slate-100 dark:hover:bg-[#0A2547]'
                      }`}
                    >
                      {cell.day}
                      {hasDot && !isSel && (
                        <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#155EEF]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="col-span-6 space-y-2 text-[10px]">
              {isDemo ? (
                [
                  { title: 'Scheduled Article', sub: 'The Beauty of Travel and Exploration', time: 'Dec 18, 2026 · 10:00 AM', icon: CalendarIcon, bg: 'bg-purple-50 dark:bg-purple-950/60', color: 'text-purple-600' },
                  { title: 'Upcoming Announcement', sub: 'Website content update & new series', time: 'Dec 20, 2026 · 3:00 PM', icon: Bell, bg: 'bg-blue-50 dark:bg-blue-950/60', color: 'text-blue-600' },
                  { title: 'Newsletter', sub: 'Monthly newsletter to subscribers', time: 'Dec 25, 2026 · 9:00 AM', icon: Mail, bg: 'bg-amber-50 dark:bg-amber-950/60', color: 'text-amber-600' },
                ].map((ev) => (
                  <div key={ev.title} className="flex items-start gap-2">
                    <div className={`w-6 h-6 rounded-md ${ev.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                      <ev.icon className={`w-3.5 h-3.5 ${ev.color}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold truncate">{ev.title}</div>
                      <div className="text-slate-500 truncate">{ev.sub}</div>
                      <div className="text-[9px] text-slate-400 tabular-nums">{ev.time}</div>
                    </div>
                  </div>
                ))
              ) : (overview.calendarEvents || []).length > 0 ? (
                (overview.calendarEvents || []).slice(0, 3).map((ev) => (
                  <div key={ev.id} className="flex items-start gap-2">
                    <div className="w-6 h-6 rounded-md bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center shrink-0 mt-0.5">
                      <CalendarIcon className="w-3.5 h-3.5 text-[#155EEF]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold truncate">{ev.title}</div>
                      <div className="text-slate-500 truncate">{ev.subtitle}</div>
                      <div className="text-[9px] text-slate-400 tabular-nums">
                        {new Date(ev.dateIso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' })}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] text-slate-500 space-y-1.5">
                  <div className="font-semibold text-[#0F172A] dark:text-slate-200">No upcoming scheduled events</div>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('articles')}
                    className="text-[#155EEF] font-semibold hover:underline"
                  >
                    Schedule article or update →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent Administration Activity */}
        <div className="xl:col-span-4 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#155EEF]" />
              <h2 className="font-display font-bold text-[13.5px]">Recent Administration Activity</h2>
            </div>
            <button type="button" onClick={() => onNavigateModule('users')} className="text-[11px] font-semibold text-[#155EEF] hover:underline">
              View All Activity →
            </button>
          </div>
          <div className="space-y-1.5 text-[10.5px]">
            {overview.auditLogs.length === 0 ? (
              <div className="py-6 text-center text-slate-400 dark:text-slate-500 text-xs">
                No administration activity recorded yet.
              </div>
            ) : (
              overview.auditLogs.slice(0, 7).map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#155EEF] flex items-center justify-center shrink-0">
                      <FileText className="w-3 h-3" />
                    </span>
                    <span className="truncate">{log.summary}</span>
                  </div>
                  <span className="text-[9.5px] text-slate-400 shrink-0 tabular-nums">{log.createdAt}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Website Health & Management */}
        <div className="xl:col-span-4 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center gap-2 mb-2.5">
            <ShieldCheck className="w-4 h-4 text-[#155EEF]" />
            <h2 className="font-display font-bold text-[13.5px]">Website Health & Management</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(() => {
              const bytes = overview.storageBytes || 0;
              const mb = bytes / (1024 * 1024);
              const storagePct = Math.min(100, Math.max(bytes > 0 ? 2 : 0, Math.round((bytes / (500 * 1024 * 1024)) * 100)));
              const storageLabel = isDemo
                ? '4.2 GB / 10 GB (42%)'
                : `${mb < 1 ? `${Math.round(bytes / 1024)} KB` : `${mb.toFixed(1)} MB`} · ${overview.mediaCount ?? 0} files`;
              const connectedCount = (integrations || []).filter((i) => i.status === 'connected').length;
              const pendingCnt = overview.pendingUpdatesCount ?? 0;

              return [
                {
                  label: 'Website Availability',
                  val: settings?.maintenanceMode ? 'Maintenance (503)' : 'Online',
                  dot: settings?.maintenanceMode ? 'bg-amber-500' : 'bg-emerald-500',
                  icon: Globe,
                  tint: settings?.maintenanceMode
                    ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/60'
                    : 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
                },
                {
                  label: 'Domain Status',
                  val: settings?.domain ? settings.domain : 'Not Configured',
                  dot: settings?.domain ? 'bg-emerald-500' : 'bg-amber-500',
                  icon: ShieldCheck,
                  tint: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
                },
                {
                  label: 'SEO Overview',
                  val: isDemo ? 'Health: 92/100' : overview.kpis.publishedArticles > 0 ? 'Meta & Sitemap Active' : 'Needs Review',
                  dot: 'bg-emerald-500',
                  icon: SearchIconSmall,
                  tint: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
                },
                {
                  label: 'Media Storage',
                  val: storageLabel,
                  progress: isDemo ? 42 : storagePct,
                  icon: HardDrive,
                  tint: 'text-blue-600 bg-blue-50 dark:bg-blue-950/60',
                },
                {
                  label: 'Security Status',
                  val: 'RBAC + Rate Limits',
                  dot: 'bg-emerald-500',
                  icon: Lock,
                  tint: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
                },
                {
                  label: 'Backup Status',
                  val: isDemo
                    ? 'Last: Dec 15, 2026'
                    : overview.latestBackupAt
                    ? `Last: ${overview.latestBackupAt.slice(0, 10)}`
                    : 'No Backup Yet',
                  dot: overview.latestBackupAt || isDemo ? 'bg-emerald-500' : 'bg-amber-500',
                  icon: Database,
                  tint: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
                },
                isDemo
                  ? { label: 'Integration Status', val: '3 Active', dot: 'bg-emerald-500', icon: Cloud, tint: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60' }
                  : connectedCount > 0
                  ? { label: 'Integration Status', val: `${connectedCount} Connected`, dot: 'bg-emerald-500', icon: Cloud, tint: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60' }
                  : { label: 'Integration Status', val: 'Not Configured', dot: 'bg-amber-500', icon: Cloud, tint: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60' },
                {
                  label: 'Pending Updates',
                  val: isDemo ? '2 Updates' : pendingCnt > 0 ? `${pendingCnt} Pending` : 'Up to date',
                  dot: pendingCnt > 0 || isDemo ? 'bg-amber-500' : 'bg-emerald-500',
                  icon: RefreshCw,
                  tint: pendingCnt > 0 || isDemo ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/60' : 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60',
                },
              ];
            })().map((h) => (
              <div key={h.label} className="border border-[#E2E8F0] dark:border-[#123661] rounded-lg p-2 space-y-1">
                <div className={`w-6 h-6 rounded-full ${h.tint} flex items-center justify-center`}>
                  <h.icon className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] font-bold leading-tight">{h.label}</div>
                {h.progress !== undefined ? (
                  <div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden my-1">
                      <div className="h-full bg-[#155EEF] rounded-full" style={{ width: `${h.progress}%` }} />
                    </div>
                    <div className="text-[9px] text-slate-500 tabular-nums">{h.val}</div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300">
                    <span className={`w-1.5 h-1.5 rounded-full ${h.dot}`} />
                    <span className="truncate">{h.val}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function UserCheckCompact({ className }: { className?: string }) {
  return <Users className={className} />;
}

function SearchIconSmall({ className }: { className?: string }) {
  return <Activity className={className} />;
}
