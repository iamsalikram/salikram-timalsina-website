import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  List,
  Mail,
  MapPin,
  MessageSquare,
  Play,
  Printer,
  Quote,
  Rss,
  Search,
  Share2,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { getDefaultAdvertisementSettings } from '../../shared/adsLogic';
import { DEFAULT_SITE_SETTINGS } from '../../shared/defaults';
import { documentMatchesSearch, getDocumentAttachments } from '../../shared/documentMeta';
import { resolveSidebarTemplate } from '../../shared/homeLayout';
import {
  buildArticleRenderSegments,
  computeReadingStats,
  extractHeadingsAndInjectIds,
  sanitizeRichArticleHtml,
} from '../../shared/htmlSanitizer';
import type {
  ArticleRecord,
  CommentRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  PageRecord,
  SidebarTemplateKey,
  SidebarWidgetItem,
  VideoRecord,
} from '../../shared/types';
import {
  fetchPublicAlbum,
  fetchPublicArticle,
  fetchPublicDocument,
  fetchPublicPage,
  fetchPublicVideo,
  searchPublic,
  submitComment,
  submitContact,
  subscribeNewsletter,
  confirmNewsletter,
  unsubscribeNewsletter,
  trackPublicInteraction,
  type PublicBootstrapData,
} from '../api';
import { Link, useRouter } from '../router';
import { useTheme } from '../theme';
import { FileTypeBadge, SocialIcon } from '../components/BrandMark';
import { AdSlotBand } from '../components/HomeSections';
import { PublicAdSlot } from '../components/PublicAdSlot';
import { PublicNoticeBannerSlot, PublicPopupAnnouncement } from '../components/PublicNotices';
import { LatestUpdatesStrip, PublicFooter, PublicHeader } from '../components/PublicShell';
import { TurnstileWidget } from '../components/TurnstileWidget';

function PublicPageLayout({
  data,
  children,
}: {
  data: PublicBootstrapData;
  children: React.ReactNode;
}) {
  const { pathname } = useRouter();
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#02162E] text-[#0F172A] dark:text-white transition-colors">
      <PublicNoticeBannerSlot announcements={data.announcements} placement="banner_above_header" currentPath={pathname} />
      <PublicHeader settings={data.settings} />
      <PublicNoticeBannerSlot announcements={data.announcements} placement="banner_below_header" currentPath={pathname} />
      {data.settings.showTicker && (
        <LatestUpdatesStrip announcements={data.announcements} tickerConfig={data.settings.tickerConfig} />
      )}
      <PublicNoticeBannerSlot announcements={data.announcements} placement="banner_below_ticker" currentPath={pathname} />
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 py-6">{children}</main>
      <PublicNoticeBannerSlot announcements={data.announcements} placement="banner_above_footer" currentPath={pathname} />
      <PublicFooter settings={data.settings} previewEnabled={data.previewEnabled} />
      <PublicPopupAnnouncement config={data.settings.popupConfig} />
    </div>
  );
}

interface TocHeading {
  id: string;
  level?: 2 | 3 | 4;
  text: string;
}

function extractHeadingsAndDecorate(html: string): { html: string; headings: TocHeading[] } {
  return extractHeadingsAndInjectIds(html || '');
}

function useResolvedSidebar(data: PublicBootstrapData, templateKey: SidebarTemplateKey) {
  const tpl = resolveSidebarTemplate(data.settings.sidebarConfig || DEFAULT_SITE_SETTINGS.sidebarConfig, templateKey);
  const enabledWidgets = tpl.enabled ? tpl.widgets.filter((w) => w.enabled) : [];
  const hasSidebar = tpl.enabled && enabledWidgets.length > 0;
  return { tpl, enabledWidgets, hasSidebar };
}

function getMainAndAsideOrder(hasSidebar: boolean, placement: 'left' | 'right', mobileBehavior: 'bottom' | 'top' | 'hidden', sticky: boolean) {
  if (!hasSidebar) {
    return { mainCls: 'lg:col-span-12', asideCls: '' };
  }
  const mainOrder = `${mobileBehavior === 'top' ? 'order-2' : 'order-1'} ${placement === 'left' ? 'lg:order-2' : 'lg:order-1'}`;
  const asideOrder = `${mobileBehavior === 'hidden' ? 'hidden lg:block' : mobileBehavior === 'top' ? 'order-1' : 'order-2'} ${
    placement === 'left' ? 'lg:order-1' : 'lg:order-2'
  } ${sticky ? 'lg:sticky lg:top-20' : ''}`;
  return {
    mainCls: `lg:col-span-8 ${mainOrder}`,
    asideCls: `lg:col-span-4 space-y-5 ${asideOrder}`,
  };
}

function DynamicSidebar({
  pageKey,
  data,
  headings = [],
  relatedArticles,
  relatedVideos,
  currentArticleSlug,
  currentArticle,
}: {
  pageKey: SidebarTemplateKey;
  data: PublicBootstrapData;
  headings?: TocHeading[];
  relatedArticles?: ArticleRecord[];
  relatedVideos?: VideoRecord[];
  currentArticleSlug?: string;
  currentArticle?: ArticleRecord | null;
}) {
  const { navigate } = useRouter();
  const { resolved } = useTheme();
  const [sbQuery, setSbQuery] = useState('');
  const [sbEmail, setSbEmail] = useState('');
  const [sbTurnstile, setSbTurnstile] = useState('');
  const [sbTurnstileResetKey, setSbTurnstileResetKey] = useState(0);
  const [sbSubLoading, setSbSubLoading] = useState(false);
  const [sbSubState, setSbSubState] = useState<{ type: 'idle' | 'success' | 'error'; msg?: string }>({ type: 'idle' });

  const { tpl, enabledWidgets, hasSidebar } = useResolvedSidebar(data, pageKey);
  if (!hasSidebar) return null;
  const { asideCls } = getMainAndAsideOrder(hasSidebar, tpl.placement, tpl.mobileBehavior, tpl.sticky);

  const categoryCounts = ['Lifestyle', 'Productivity', 'Travel', 'Technology', 'Photography', 'General'].map((c) => ({
    name: c,
    count: data.articles.filter((a) => a.category.toLowerCase() === c.toLowerCase()).length,
  }));

  const trendingArticles = [...data.articles]
    .sort((a, b) => (b.featured ? 3500 : 0) + b.views * 0.45 - ((a.featured ? 3500 : 0) + a.views * 0.45));
  const recentArticles = [...data.articles]
    .filter((a) => a.slug !== currentArticleSlug)
    .sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0));
  const mostViewedArticles = [...data.articles].sort((a, b) => b.views - a.views);
  const relArts = relatedArticles && relatedArticles.length > 0 ? relatedArticles : recentArticles;
  const popVideos = [...data.videos].sort((a, b) => b.views - a.views);
  const latestVideos = [...(relatedVideos || data.videos)].sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0));
  const latestDocs = [...data.documents];
  const popDocs = [...data.documents].sort((a, b) => b.downloads - a.downloads);
  const galPhotos = data.albums.flatMap((al) => (al.photos || []).map((p) => ({ ...p, albumSlug: al.slug })));

  const renderWidget = (w: SidebarWidgetItem) => {
    const widgetLimit = typeof w.limit === 'number' && w.limit > 0 ? w.limit : undefined;
    switch (w.id) {
      case 'search':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (sbQuery.trim()) navigate(`/search?q=${encodeURIComponent(sbQuery.trim())}`);
              }}
              className="flex gap-1.5"
            >
              <input
                type="search"
                value={sbQuery}
                onChange={(e) => setSbQuery(e.target.value)}
                placeholder="Search site..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
              />
              <button type="submit" aria-label="Search" className="px-3 py-1.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold">
                <Search className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        );

      case 'about_me':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-3">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="flex items-center gap-3">
              <img
                src="/assets/extracted/about_portrait.png"
                alt={data.settings.siteName}
                className="w-16 h-16 rounded-xl object-cover object-top shrink-0 border border-[#E2E8F0] dark:border-[#183E6B]"
                referrerPolicy="no-referrer"
              />
              <div className="min-w-0">
                <div className="font-display font-bold text-xs">{data.settings.siteName}</div>
                <div className="text-[11px] italic text-[#0667FD] dark:text-[#38BDF8] truncate">&ldquo;{data.settings.tagline}&rdquo;</div>
              </div>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">{data.settings.bio}</p>
            <Link href="/about" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline">
              <span>More about me</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        );

      case 'toc':
        if (!headings.length) return null;
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
              <List className="w-4 h-4 text-[#0667FD]" />
              <span>{w.label}</span>
            </h3>
            <ul className="space-y-1.5 text-xs">
              {headings.map((h) => (
                <li key={h.id}>
                  <a
                    href={`#${h.id}`}
                    className="block py-0.5 text-[#334155] dark:text-slate-300 hover:text-[#0667FD] dark:hover:text-[#38BDF8] transition-colors"
                  >
                    • {h.text}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );

      case 'categories':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="space-y-1">
              {categoryCounts.map((c) => (
                <Link
                  key={c.name}
                  href={`/articles?category=${encodeURIComponent(c.name)}`}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs hover:bg-[#F1F5F9] dark:hover:bg-[#0A294E] transition-colors"
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="px-2 py-0.5 rounded bg-[#EFF6FF] dark:bg-[#0A2C56] text-[#0667FD] dark:text-[#38BDF8] text-[10px] font-semibold tabular-nums">
                    {c.count}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        );

      case 'trending_articles':
      case 'recent_articles':
      case 'most_viewed_articles':
      case 'related_articles': {
        const list = (
          w.id === 'trending_articles'
            ? trendingArticles
            : w.id === 'most_viewed_articles'
              ? mostViewedArticles
              : w.id === 'related_articles'
                ? relArts
                : recentArticles
        ).slice(0, widgetLimit || 4);
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-3">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="space-y-2.5">
              {list.map((t) => (
                <Link key={t.id} href={`/articles/${t.slug}`} className="flex items-center gap-3 group">
                  <img
                    src={t.coverImage}
                    alt={t.title}
                    loading="lazy"
                    decoding="async"
                    className="w-16 h-12 rounded-lg object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold group-hover:text-[#0667FD] dark:group-hover:text-[#38BDF8] line-clamp-2">
                      {t.title}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums mt-0.5">
                      {w.id === 'recent_articles' ? t.publishedAt : `${t.views.toLocaleString()} views`}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      }

      case 'popular_videos':
      case 'latest_videos': {
        const vids = (w.id === 'popular_videos' ? popVideos : latestVideos).slice(0, widgetLimit || 3);
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-3">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="space-y-2.5">
              {vids.map((rv) => (
                <Link key={rv.id} href={`/videos/${rv.slug}`} className="flex items-center gap-3 group">
                  <div className="relative w-20 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                    <img src={rv.thumbnailUrl} alt={rv.title} loading="lazy" decoding="async" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-white text-[9px] font-mono">
                      {rv.duration}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold group-hover:text-[#0667FD] line-clamp-2">{rv.title}</div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">{rv.views.toLocaleString()} views</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      }

      case 'latest_documents':
      case 'popular_downloads': {
        const docs = (w.id === 'popular_downloads' ? popDocs : latestDocs).slice(0, widgetLimit || 3);
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="space-y-2">
              {docs.map((d) => (
                <Link
                  key={d.id}
                  href={`/documents/${d.slug}`}
                  className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-[#F8FAFC] dark:hover:bg-[#0A294E]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileTypeBadge fileType={d.fileType} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{d.title}</div>
                      <div className="text-[10.5px] text-[#64748B] tabular-nums">
                        {d.fileSize} · {d.downloads} downloads
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      }

      case 'gallery_highlights':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">{w.label}</h3>
              <Link href="/gallery" className="text-[11px] font-semibold text-[#0667FD]">View All</Link>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {galPhotos.slice(0, widgetLimit || 4).map((ph) => (
                <Link key={ph.id} href={`/gallery/${ph.albumSlug}`} className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100">
                  <img src={ph.imageUrl} alt={ph.altText} loading="lazy" decoding="async" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </Link>
              ))}
            </div>
          </div>
        );

      case 'ad_sidebar': {
        if (pageKey === 'articleDetail') {
          return (
            <React.Fragment key={w.id}>
              <PublicAdSlot
                placementKey="article_sidebar_top"
                pageGroup="article_detail"
                data={data}
                article={currentArticle}
                tall
                isPreviewOrAdmin={Boolean(data.previewEnabled)}
              />
              <PublicAdSlot
                placementKey="article_sidebar_middle"
                pageGroup="article_detail"
                data={data}
                article={currentArticle}
                isPreviewOrAdmin={Boolean(data.previewEnabled)}
              />
            </React.Fragment>
          );
        }
        if (pageKey === 'articles' || pageKey === 'videos' || pageKey === 'documents') {
          const slotKey =
            pageKey === 'articles'
              ? 'articles_sidebar_top'
              : pageKey === 'videos'
                ? 'videos_sidebar'
                : 'documents_sidebar';
          const group =
            pageKey === 'articles'
              ? 'articles_listing'
              : pageKey === 'videos'
                ? 'videos'
                : 'documents';
          return (
            <PublicAdSlot
              key={w.id}
              placementKey={slotKey}
              pageGroup={group}
              data={data}
              tall
              isPreviewOrAdmin={Boolean(data.previewEnabled)}
            />
          );
        }
        return (
          <AdSlotBand
            key={w.id}
            slot={data.adSlots.find((s) => s.slotKey === 'sidebar_ad')}
            demoMode={data.settings.demoAdPlaceholders}
            tall
            settings={data.settings}
            adSlots={data.adSlots}
            adItems={data.adItems}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />
        );
      }

      case 'newsletter':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-300">Get the latest articles and resources in your inbox.</p>
            {sbSubState.type === 'success' ? (
              <div className="space-y-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 p-3">
                <p className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">{sbSubState.msg}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSbSubState({ type: 'idle' });
                    setSbTurnstile('');
                    setSbTurnstileResetKey((k) => k + 1);
                  }}
                  className="text-[11px] font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline"
                >
                  Subscribe Another Email
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (sbSubLoading || !sbEmail.trim()) return;
                  setSbSubLoading(true);
                  setSbSubState({ type: 'idle' });
                  try {
                    const res = await subscribeNewsletter({ email: sbEmail.trim(), turnstileToken: sbTurnstile || undefined });
                    setSbSubState({ type: 'success', msg: res.message });
                    setSbTurnstile('');
                    setSbTurnstileResetKey((k) => k + 1);
                    if (res.status === 'created' || res.status === 'pending') setSbEmail('');
                  } catch (err) {
                    setSbTurnstile('');
                    setSbTurnstileResetKey((k) => k + 1);
                    setSbSubState({ type: 'error', msg: (err as Error).message || 'Subscription failed' });
                  } finally {
                    setSbSubLoading(false);
                  }
                }}
                className="space-y-2"
              >
                <input
                  type="email"
                  required
                  value={sbEmail}
                  onChange={(e) => setSbEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                />
                {data.turnstileSiteKey && (
                  <TurnstileWidget
                    action="newsletter"
                    siteKey={data.turnstileSiteKey}
                    theme={resolved === 'dark' ? 'dark' : 'light'}
                    resetKey={sbTurnstileResetKey}
                    onVerify={setSbTurnstile}
                  />
                )}
                <button
                  type="submit"
                  disabled={sbSubLoading}
                  className="w-full py-1.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4] disabled:opacity-60"
                >
                  {sbSubLoading ? 'Subscribing...' : 'Subscribe'}
                </button>
                {sbSubState.type === 'error' && sbSubState.msg && (
                  <div className="text-[11px] text-red-600 dark:text-red-400">{sbSubState.msg}</div>
                )}
              </form>
            )}
          </div>
        );

      case 'social_links':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="flex items-center gap-2 flex-wrap">
              {data.settings.socialLinks
                .filter((s) => s.visible)
                .map((s) => (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    style={{ backgroundColor: s.color }}
                    className="w-8 h-8 rounded-full text-white flex items-center justify-center hover:scale-105 transition-transform"
                  >
                    <SocialIcon platform={s.platform} className="w-3.5 h-3.5" />
                  </a>
                ))}
            </div>
          </div>
        );

      case 'popular_tags':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#0667FD]" />
              <span>{w.label}</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set(data.articles.flatMap((a) => a.tags || []))).slice(0, widgetLimit || 12).map((tag) => (
                <Link
                  key={tag}
                  href={`/search?q=${encodeURIComponent(tag)}`}
                  className="px-2.5 py-1 rounded-md bg-[#F1F5F9] dark:bg-[#0A294E] text-[11px] font-medium hover:text-[#0667FD]"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          </div>
        );

      case 'monthly_archives': {
        const months = Array.from(new Set(data.articles.map((a) => (a.publishedAt || '').replace(/,\s*\d+/, '').trim()).filter(Boolean)));
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <ul className="space-y-1 text-xs">
              {(months.length ? months : ['December 2026']).slice(0, widgetLimit || 8).map((m) => (
                <li key={m}>
                  <Link href="/articles" className="text-[#475569] dark:text-slate-300 hover:text-[#0667FD]">
                    • {m}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      }

      case 'latest_updates':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2.5">
            <h3 className="font-display font-bold text-sm">{w.label}</h3>
            <div className="space-y-2">
              {data.announcements.slice(0, widgetLimit || 4).map((an) => (
                <Link key={an.id} href={an.href} className="block text-xs hover:text-[#0667FD]">
                  <span className="font-semibold text-[#0667FD] dark:text-[#38BDF8]">{an.label}: </span>
                  <span className="text-[#334155] dark:text-slate-300">{an.text}</span>
                </Link>
              ))}
            </div>
          </div>
        );

      case 'custom_text':
        return (
          <div key={w.id} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-2">
            <h3 className="font-display font-bold text-sm">{w.customTitle || w.label}</h3>
            {w.customText && (
              <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {w.customText}
              </p>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return <aside className={asideCls}>{enabledWidgets.map(renderWidget)}</aside>;
}

function TemplateSidebarGrid({
  pageKey,
  data,
  children,
}: {
  pageKey: SidebarTemplateKey;
  data: PublicBootstrapData;
  children: React.ReactNode;
}) {
  const sb = useResolvedSidebar(data, pageKey);
  if (!sb.hasSidebar) return <>{children}</>;
  const { mainCls } = getMainAndAsideOrder(sb.hasSidebar, sb.tpl.placement, sb.tpl.mobileBehavior, sb.tpl.sticky);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className={mainCls}>{children}</div>
      <DynamicSidebar pageKey={pageKey} data={data} />
    </div>
  );
}

/* ================= 02. ABOUT PAGE ================= */
export function AboutPage({ data }: { data: PublicBootstrapData }) {
  const [page, setPage] = useState<PageRecord | null>(null);
  useEffect(() => {
    fetchPublicPage('about').then(setPage).catch(() => {});
  }, []);

  const c = (page?.content || {}) as Record<string, unknown>;
  const idDesign = data.settings.templateDesign?.identity;
  const isNonEmpty = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.trim() !== '<p></p>';

  const highlights = Array.isArray(c.highlights)
    ? (c.highlights as Array<{ id: string; icon: string; title: string; subtitle: string; text: string }>).filter(
        (h) => h && (h.title?.trim() || h.text?.trim())
      )
    : [];
  const education = Array.isArray(c.education)
    ? (c.education as Array<{ id: string; degree: string; institution: string; period?: string; location?: string; description?: string }>).filter(
        (item) => item && (item.degree?.trim() || item.institution?.trim())
      )
    : [];
  const experience = Array.isArray(c.experience)
    ? (c.experience as Array<{ id: string; role: string; organization: string; period?: string; location?: string; description?: string }>).filter(
        (item) => item && (item.role?.trim() || item.organization?.trim())
      )
    : [];
  const skills = Array.isArray(c.skills)
    ? (c.skills as Array<string | { id?: string; name: string; category?: string }>)
        .map((s, idx) => (typeof s === 'string' ? { id: `sk-${idx}`, name: s } : { id: s.id || `sk-${idx}`, name: s.name, category: s.category }))
        .filter((s) => s.name?.trim())
    : [];
  const achievements = Array.isArray(c.achievements)
    ? (c.achievements as Array<{ id: string; title: string; year?: string; detail?: string }>).filter((a) => a && a.title?.trim())
    : [];
  const certifications = Array.isArray(c.certifications)
    ? (c.certifications as Array<{ id: string; title: string; issuer?: string; year?: string; credentialUrl?: string }>).filter(
        (cert) => cert && cert.title?.trim()
      )
    : [];
  const publications = Array.isArray(c.publications)
    ? (c.publications as Array<{ id: string; title: string; venue?: string; year?: string; url?: string }>).filter(
        (pub) => pub && pub.title?.trim()
      )
    : [];
  const interests = Array.isArray(c.interests)
    ? (c.interests as string[]).map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  const iconNode = (icon: string) => {
    switch (icon) {
      case 'graduation':
        return <GraduationCap className="w-5 h-5 text-[#0667FD]" />;
      case 'briefcase':
        return <Briefcase className="w-5 h-5 text-[#10B981]" />;
      case 'sparkles':
        return <Sparkles className="w-5 h-5 text-[#8B5CF6]" />;
      default:
        return <Award className="w-5 h-5 text-[#F59E0B]" />;
    }
  };

  const coverPhotoUrl = isNonEmpty(c.coverPhotoUrl) ? String(c.coverPhotoUrl) : '';
  const personalQuotation = isNonEmpty(c.personalQuotation)
    ? String(c.personalQuotation)
    : idDesign?.personalQuotation?.trim() || '';
  const locationLabel = isNonEmpty(c.location) ? String(c.location) : data.settings.location;
  const resumeUrl = isNonEmpty(c.resumeUrl) ? String(c.resumeUrl) : '';
  const resumeLabel = isNonEmpty(c.resumeLabel) ? String(c.resumeLabel) : 'View / Download CV';
  const showSocialProfiles = c.showSocialProfiles !== false;
  const activeSocials = data.settings.socialLinks.filter((s) => s.visible).sort((a, b) => a.order - b.order);

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="about" data={data}>
        <div className="space-y-6">
          {/* Profile Hero */}
          <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl overflow-hidden">
            {coverPhotoUrl && (
              <div className="h-40 sm:h-52 w-full bg-slate-100 dark:bg-[#02162E] overflow-hidden border-b border-[#E2E8F0] dark:border-[#123661]">
                <img
                  src={coverPhotoUrl}
                  alt={(c.heading as string) || data.settings.siteName}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}
            <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-4">
                <img
                  src={(c.portraitImage as string) || idDesign?.authorPhotoUrl || '/assets/extracted/about_portrait.png'}
                  alt={idDesign?.personalName || data.settings.siteName}
                  className="w-full max-w-[260px] mx-auto aspect-[4/5] object-cover rounded-2xl border border-[#E2E8F0] dark:border-[#183E6B] shadow-sm"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="md:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold uppercase tracking-wider text-[#0667FD] dark:text-[#38BDF8]">
                  <span>{(c.subtitle as string) || idDesign?.authorRoleTitle || 'Writer, Lifelong Learner & Digital Creator from Nepal'}</span>
                  {locationLabel && (
                    <span className="inline-flex items-center gap-1 normal-case tracking-normal text-[#64748B] dark:text-slate-300 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-[#0667FD] dark:text-[#38BDF8]" />
                      {locationLabel}
                    </span>
                  )}
                </div>
                <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#071A3A] dark:text-white">
                  {(c.heading as string) || 'About Me'}
                </h1>
                {personalQuotation && (
                  <blockquote className="pl-3.5 border-l-2 border-[#0667FD] italic text-xs sm:text-sm text-[#475569] dark:text-slate-300">
                    &ldquo;{personalQuotation}&rdquo;
                  </blockquote>
                )}
                {typeof c.intro === 'string' && /<[a-z][\s\S]*>/i.test(c.intro) ? (
                  <div
                    className="cms-article-prose text-sm sm:text-[15px] leading-relaxed text-[#334155] dark:text-slate-200"
                    dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(c.intro) }}
                  />
                ) : (
                  <p className="text-sm sm:text-[15px] leading-relaxed text-[#334155] dark:text-slate-200">
                    {(isNonEmpty(c.intro) ? (c.intro as string) : '') ||
                      idDesign?.shortIntro ||
                      data.settings.bio}
                  </p>
                )}
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href="/articles"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4]"
                  >
                    <span>Read My Articles</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] text-xs font-semibold hover:border-[#0667FD]"
                  >
                    <span>Get in Touch</span>
                  </Link>
                  {resumeUrl && (
                    <a
                      href={resumeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F1F5F9] dark:bg-[#0A294E] text-[#0F172A] dark:text-white text-xs font-semibold hover:bg-[#E2E8F0] dark:hover:bg-[#123663]"
                    >
                      <Download className="w-3.5 h-3.5 text-[#0667FD] dark:text-[#38BDF8]" />
                      <span>{resumeLabel}</span>
                    </a>
                  )}
                </div>
                {showSocialProfiles && activeSocials.length > 0 && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    {activeSocials.map((s) => (
                      <a
                        key={s.id}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={s.label}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E8F0] dark:border-[#163D6B] text-[11px] font-medium text-[#334155] dark:text-slate-200 hover:border-[#0667FD] transition-colors"
                      >
                        <SocialIcon platform={s.platform} className="w-3.5 h-3.5" />
                        <span>{s.label}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Detailed Biography (optional) */}
          {isNonEmpty(c.detailedBio) && (
            <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-xl text-[#071A3A] dark:text-white">Biography</h2>
              {typeof c.detailedBio === 'string' && /<[a-z][\s\S]*>/i.test(c.detailedBio) ? (
                <div
                  className="cms-article-prose text-sm leading-relaxed text-[#475569] dark:text-slate-300"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(c.detailedBio) }}
                />
              ) : (
                <p className="text-sm leading-relaxed text-[#475569] dark:text-slate-300 whitespace-pre-line">
                  {String(c.detailedBio)}
                </p>
              )}
            </section>
          )}

          {/* Journey */}
          {isNonEmpty(c.journeyText) && (
            <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-xl text-[#071A3A] dark:text-white">
                {(c.journeyTitle as string) || 'My Journey'}
              </h2>
              {typeof c.journeyText === 'string' && /<[a-z][\s\S]*>/i.test(c.journeyText) ? (
                <div
                  className="cms-article-prose text-sm leading-relaxed text-[#475569] dark:text-slate-300"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(c.journeyText) }}
                />
              ) : (
                <p className="text-sm leading-relaxed text-[#475569] dark:text-slate-300">
                  {String(c.journeyText)}
                </p>
              )}
            </section>
          )}

          {/* Legacy/Highlight Cards (only if configured in CMS) */}
          {highlights.length > 0 && (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {highlights.map((h) => (
                <div
                  key={h.id}
                  className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#F1F5F9] dark:bg-[#0A294E] flex items-center justify-center">
                    {iconNode(h.icon)}
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-[#0F172A] dark:text-white">{h.title}</h3>
                    {h.subtitle && <div className="text-xs font-medium text-[#0667FD] dark:text-[#38BDF8]">{h.subtitle}</div>}
                  </div>
                  <p className="text-xs leading-relaxed text-[#64748B] dark:text-slate-300">{h.text}</p>
                </div>
              ))}
            </section>
          )}

          {/* Experience & Education */}
          {(experience.length > 0 || education.length > 0) && (
            <div className={`grid grid-cols-1 ${experience.length > 0 && education.length > 0 ? 'lg:grid-cols-2' : ''} gap-5`}>
              {experience.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-4">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-[#10B981]" />
                    <span>Experience</span>
                  </h2>
                  <div className="space-y-4">
                    {experience.map((item) => (
                      <div key={item.id} className="pl-3.5 border-l-2 border-[#E2E8F0] dark:border-[#163D6B] space-y-1">
                        <div className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{item.role}</div>
                        <div className="text-xs font-medium text-[#0667FD] dark:text-[#38BDF8]">
                          {item.organization}
                          {item.location ? ` · ${item.location}` : ''}
                        </div>
                        {item.period && <div className="text-[11px] text-[#64748B] dark:text-slate-400">{item.period}</div>}
                        {item.description && <p className="text-xs leading-relaxed text-[#475569] dark:text-slate-300">{item.description}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {education.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-4">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <GraduationCap className="w-5 h-5 text-[#0667FD]" />
                    <span>Education</span>
                  </h2>
                  <div className="space-y-4">
                    {education.map((item) => (
                      <div key={item.id} className="pl-3.5 border-l-2 border-[#E2E8F0] dark:border-[#163D6B] space-y-1">
                        <div className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{item.degree}</div>
                        <div className="text-xs font-medium text-[#0667FD] dark:text-[#38BDF8]">
                          {item.institution}
                          {item.location ? ` · ${item.location}` : ''}
                        </div>
                        {item.period && <div className="text-[11px] text-[#64748B] dark:text-slate-400">{item.period}</div>}
                        {item.description && <p className="text-xs leading-relaxed text-[#475569] dark:text-slate-300">{item.description}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Skills & Interests */}
          {(skills.length > 0 || interests.length > 0) && (
            <div className={`grid grid-cols-1 ${skills.length > 0 && interests.length > 0 ? 'lg:grid-cols-2' : ''} gap-5`}>
              {skills.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#8B5CF6]" />
                    <span>Skills & Expertise</span>
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {skills.map((s) => (
                      <span
                        key={s.id}
                        className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0A294E] border border-[#E2E8F0] dark:border-[#163D6B] text-xs font-medium text-[#0F172A] dark:text-slate-100"
                      >
                        {s.name}
                      </span>
                    ))}
                  </div>
                </section>
              )}
              {interests.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-[#0667FD]" />
                    <span>Topics & Interests</span>
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {interests.map((topic, idx) => (
                      <span
                        key={`${topic}-${idx}`}
                        className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-[#06244C] border border-[#BFDBFE] dark:border-[#1E497A] text-xs font-medium text-[#0667FD] dark:text-[#38BDF8]"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Achievements, Certifications & Publications */}
          {(achievements.length > 0 || certifications.length > 0 || publications.length > 0) && (
            <div className="space-y-5">
              {achievements.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <Award className="w-5 h-5 text-[#F59E0B]" />
                    <span>Achievements & Highlights</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {achievements.map((a) => (
                      <div key={a.id} className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{a.title}</span>
                          {a.year && <span className="text-[11px] font-semibold text-[#0667FD] dark:text-[#38BDF8]">{a.year}</span>}
                        </div>
                        {a.detail && <p className="text-xs text-[#64748B] dark:text-slate-300">{a.detail}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {certifications.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <BadgeCheck className="w-5 h-5 text-[#10B981]" />
                    <span>Certifications & Credentials</span>
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {certifications.map((cert) => (
                      <div key={cert.id} className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-1">
                        <div className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{cert.title}</div>
                        <div className="text-xs text-[#64748B] dark:text-slate-300">
                          {[cert.issuer, cert.year].filter(Boolean).join(' · ')}
                        </div>
                        {cert.credentialUrl && (
                          <a
                            href={cert.credentialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline pt-1"
                          >
                            <span>Verify Credential</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {publications.length > 0 && (
                <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white flex items-center gap-2">
                    <FileText className="w-5 h-5 text-[#0667FD]" />
                    <span>Selected Publications & Works</span>
                  </h2>
                  <ul className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
                    {publications.map((pub) => (
                      <li key={pub.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-[#0F172A] dark:text-white">{pub.title}</div>
                          <div className="text-xs text-[#64748B] dark:text-slate-400">
                            {[pub.venue, pub.year].filter(Boolean).join(' · ')}
                          </div>
                        </div>
                        {pub.url && (
                          <a
                            href={pub.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline shrink-0"
                          >
                            <span>Read</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Philosophy & Closing */}
          {isNonEmpty(c.closingText) && (
            <section className="bg-[#EFF6FF] dark:bg-[#042347] border border-[#BFDBFE] dark:border-[#163D6B] rounded-2xl p-6 space-y-2">
              <h2 className="font-display font-bold text-lg text-[#071A3A] dark:text-white">
                {(c.closingTitle as string) || 'Philosophy & Looking Ahead'}
              </h2>
              {typeof c.closingText === 'string' && /<[a-z][\s\S]*>/i.test(c.closingText) ? (
                <div
                  className="cms-article-prose text-sm leading-relaxed text-[#334155] dark:text-slate-200"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(c.closingText) }}
                />
              ) : (
                <p className="text-sm leading-relaxed text-[#334155] dark:text-slate-200">
                  {String(c.closingText)}
                </p>
              )}
            </section>
          )}
        </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 03. ARTICLES LISTING PAGE ================= */
export function ArticlesListPage({ data }: { data: PublicBootstrapData }) {
  const { query, navigate } = useRouter();
  const initialCat = query.get('category') || 'All';
  const [category, setCategory] = useState(initialCat);
  const [search, setSearch] = useState('');
  const [pageNum, setPageNum] = useState(1);

  useEffect(() => {
    setCategory(query.get('category') || 'All');
    setPageNum(1);
  }, [query]);

  const categories = ['All', 'Lifestyle', 'Productivity', 'Travel', 'Technology', 'Photography', 'General'];
  const filtered = data.articles.filter((a) => {
    const matchCat = category === 'All' || a.category.toLowerCase() === category.toLowerCase();
    const matchSearch =
      !search.trim() ||
      a.title.toLowerCase().includes(search.toLowerCase()) ||
      a.excerpt.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const perPage = 6;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const paged = filtered.slice((pageNum - 1) * perPage, pageNum * perPage);
  const featured = data.articles.find((a) => a.featured) || data.articles[0];
  const trending = [...data.articles].sort((a, b) => b.views - a.views).slice(0, 4);

  return (
    <PublicPageLayout data={data}>
      <div className="space-y-6">
        <PublicAdSlot
          placementKey="articles_top_banner"
          pageGroup="articles_listing"
          data={data}
          isPreviewOrAdmin={Boolean(data.previewEnabled)}
        />
        {/* Featured Banner */}
        {featured && (
          <Link
            href={`/articles/${featured.slug}`}
            className="relative block rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#123661] h-52 sm:h-64 group"
          >
            <img
              src={featured.coverImage}
              alt={featured.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-6 flex flex-col justify-end">
              <span className="inline-block w-fit px-2.5 py-0.5 rounded bg-[#0667FD] text-white text-[11px] font-semibold mb-2">
                {featured.category}
              </span>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white max-w-2xl">
                {featured.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1 line-clamp-1 max-w-2xl">{featured.excerpt}</p>
            </div>
          </Link>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setPageNum(1);
                  navigate(cat === 'All' ? '/articles' : `/articles?category=${encodeURIComponent(cat)}`, { replace: true });
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  category === cat
                    ? 'bg-[#0667FD] text-white'
                    : 'bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] text-[#475569] dark:text-slate-300 hover:border-[#0667FD]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPageNum(1);
              }}
              placeholder="Filter articles..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#041F3E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs focus:outline-none focus:ring-2 focus:ring-[#0667FD]"
            />
          </div>
        </div>

        {/* Main Grid + Dynamic CMS Sidebar */}
        {(() => {
          const sb = useResolvedSidebar(data, 'articles');
          const { mainCls } = getMainAndAsideOrder(sb.hasSidebar, sb.tpl.placement, sb.tpl.mobileBehavior, sb.tpl.sticky);
          return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={`${mainCls} space-y-5`}>
            {paged.length === 0 ? (
              <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-8 text-center space-y-2">
                <p className="font-semibold text-sm">No published articles match this filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('All');
                    setSearch('');
                  }}
                  className="text-xs font-semibold text-[#0667FD] hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {paged.map((art) => (
                  <Link
                    key={art.id}
                    href={`/articles/${art.slug}`}
                    className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl overflow-hidden flex flex-col transition-colors"
                  >
                    <img
                      src={art.coverImage}
                      alt={art.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-40 object-cover bg-slate-100"
                      referrerPolicy="no-referrer"
                    />
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <span className="text-[11px] font-semibold text-[#0667FD] dark:text-[#38BDF8]">{art.category}</span>
                        <h2 className="font-display font-bold text-base text-[#0F172A] dark:text-white mt-1 line-clamp-2">
                          {art.title}
                        </h2>
                        <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1.5 line-clamp-2">{art.excerpt}</p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums pt-2 border-t border-[#F1F5F9] dark:border-[#0D2E54]">
                        <span>{art.publishedAt}</span>
                        <span>{art.readingTime}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={pageNum <= 1}
                  onClick={() => setPageNum((p) => p - 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] text-xs font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs tabular-nums text-[#64748B]">
                  Page {pageNum} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={pageNum >= totalPages}
                  onClick={() => setPageNum((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] text-xs font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <DynamicSidebar pageKey="articles" data={data} relatedArticles={trending} />
        </div>
          );
        })()}
      </div>
    </PublicPageLayout>
  );
}

/* ================= 04. ARTICLE DETAIL PAGE ================= */
export function ArticleDetailPage({ data, slug }: { data: PublicBootstrapData; slug: string }) {
  const { resolved } = useTheme();
  const [state, setState] = useState<{
    loading: boolean;
    article: ArticleRecord | null;
    comments: CommentRecord[];
    related: ArticleRecord[];
  }>({ loading: true, article: null, comments: [], related: [] });

  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cBody, setCBody] = useState('');
  const [cTurnstile, setCTurnstile] = useState('');
  const [cTurnstileResetKey, setCTurnstileResetKey] = useState(0);
  const [cStatus, setCStatus] = useState<{ ok?: boolean; msg?: string; loading?: boolean }>({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [tocOpen, setTocOpen] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    setState((s) => ({ ...s, loading: true }));
    fetchPublicArticle(slug)
      .then((res) => {
        if (!res) setState({ loading: false, article: null, comments: [], related: [] });
        else setState({ loading: false, ...res });
      })
      .catch(() => setState({ loading: false, article: null, comments: [], related: [] }));
  }, [slug]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.max(0, Math.min(100, (window.scrollY / total) * 100));
      setScrollProgress(pct);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [slug]);

  const decorated = useMemo(
    () => extractHeadingsAndDecorate(state.article?.bodyHtml || ''),
    [state.article?.bodyHtml]
  );

  const readingStats = useMemo(
    () => computeReadingStats(state.article?.bodyHtml || '', state.article?.meta?.manualReadingTime || state.article?.readingTime),
    [state.article?.bodyHtml, state.article?.meta?.manualReadingTime, state.article?.readingTime]
  );

  const renderSegments = useMemo(() => {
    if (!state.article) return [];
    const adsConfig = data.settings.adsConfig || getDefaultAdvertisementSettings();
    const artAds = state.article.meta?.adSettings;
    return buildArticleRenderSegments(decorated.html, {
      allowManualAds: artAds?.allowManualPlacements !== false && !artAds?.disableAllAds,
      allowAutoAds: !artAds?.disableAutoInArticleAds && !artAds?.disableAllAds,
      autoSettings: adsConfig.autoInArticle,
      articleWords: readingStats.words,
      articleCategory: state.article.category,
      articleTags: state.article.tags,
      articleSlug: state.article.slug,
      maxAutoOverride: artAds?.maxAutoAdsOverride,
    });
  }, [decorated.html, state.article, data.settings.adsConfig, readingStats.words]);

  const sb = useResolvedSidebar(data, 'articleDetail');

  if (state.loading) {
    return (
      <PublicPageLayout data={data}>
        <div className="py-12 text-center text-sm text-slate-500">Loading article...</div>
      </PublicPageLayout>
    );
  }
  if (!state.article) return <NotFoundPage data={data} />;

  const art = state.article;
  const shareUrl = typeof window !== 'undefined' ? window.location.href : `https://${data.settings.domain}/articles/${art.slug}`;
  const { mainCls } = getMainAndAsideOrder(sb.hasSidebar, sb.tpl.placement, sb.tpl.mobileBehavior, sb.tpl.sticky);

  const idxInFeed = data.articles.findIndex((a) => a.slug === art.slug);
  const prevArticle = idxInFeed > 0 ? data.articles[idxInFeed - 1] : null;
  const nextArticle = idxInFeed >= 0 && idxInFeed < data.articles.length - 1 ? data.articles[idxInFeed + 1] : null;

  const authorAvatar =
    art.meta?.authorAvatar ||
    data.settings.templateDesign?.identity?.authorPhotoUrl ||
    '/assets/extracted/about_portrait.png';
  const authorRole = data.settings.templateDesign?.identity?.authorRoleTitle || 'Writer & Digital Creator';
  const authorBio = art.meta?.authorBio || data.settings.bio;
  const authorSignature =
    art.meta?.authorSignatureText || data.settings.templateDesign?.identity?.authorSignatureText || `— ${art.authorName}`;
  const showProgressBar = art.meta?.showProgressBar !== false;
  const showCoverImage = art.meta?.showCoverImage !== false && Boolean(art.coverImage);
  const showToc = art.meta?.showToc !== false && decorated.headings.length >= 2;
  const showShareButtons = art.meta?.showShareButtons !== false;
  const showAuthorBioBox = art.meta?.showAuthorBioBox !== false;
  const showAuthorSignature = art.meta?.showAuthorSignature !== false;
  const showRelatedArticles = art.meta?.showRelatedArticles !== false && state.related.length > 0;
  const updatedDisplayMode = art.meta?.updatedDisplayMode || 'auto';
  const showUpdatedDate =
    updatedDisplayMode === 'both' ||
    (updatedDisplayMode === 'auto' && Boolean(art.updatedAt) && art.updatedAt.slice(0, 10) !== (art.publishedAt || '').slice(0, 10));

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cStatus.loading) return;
    setCStatus({ loading: true });
    try {
      const res = await submitComment({
        targetSlug: art.slug,
        targetTitle: art.title,
        authorName: cName,
        authorEmail: cEmail,
        content: cBody,
        turnstileToken: cTurnstile || undefined,
      });
      setCStatus({ ok: true, msg: res.message });
      setCName('');
      setCEmail('');
      setCBody('');
      setCTurnstile('');
      setCTurnstileResetKey((k) => k + 1);
    } catch (err) {
      setCTurnstile('');
      setCTurnstileResetKey((k) => k + 1);
      setCStatus({ ok: false, msg: err instanceof Error ? err.message : 'Unable to post comment' });
    }
  };

  return (
    <PublicPageLayout data={data}>
      {showProgressBar && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-transparent pointer-events-none"
        >
          <div
            className="h-full bg-[#155EEF] dark:bg-[#38BDF8] transition-[width] duration-75"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      )}

      <PublicAdSlot
        placementKey="article_above_header"
        pageGroup="article_detail"
        data={data}
        article={art}
        isPreviewOrAdmin={Boolean(data.previewEnabled)}
        className="mb-4"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <article
          className={`${mainCls} bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-5 sm:p-8 space-y-5`}
        >
          {/* Editorial Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B] dark:text-slate-400">
            <Link href="/" className="hover:text-[#0667FD] dark:hover:text-[#38BDF8]">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            <Link href="/articles" className="hover:text-[#0667FD] dark:hover:text-[#38BDF8]">Articles</Link>
            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            <Link href={`/articles?category=${encodeURIComponent(art.category)}`} className="font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline">
              {art.category}
            </Link>
          </nav>

          {/* Article Header & Author Meta */}
          <header className="space-y-3">
            <h1 className="font-display font-extrabold text-2xl sm:text-[34px] leading-[1.22] tracking-tight text-[#071A3A] dark:text-white">
              {art.title}
            </h1>
            {art.subtitle && (
              <p className="text-base sm:text-lg text-[#475569] dark:text-slate-300 leading-relaxed font-normal">
                {art.subtitle}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] dark:border-[#0D2E54]">
              <div className="flex items-center gap-2.5">
                <img
                  src={authorAvatar}
                  alt={art.authorName}
                  className="w-9 h-9 rounded-full object-cover object-top border border-[#E2E8F0] dark:border-[#183E6B]"
                  referrerPolicy="no-referrer"
                />
                <div className="text-xs leading-tight">
                  <div className="font-bold text-[#0F172A] dark:text-white">{art.authorName}</div>
                  <div className="text-[11px] text-[#64748B] dark:text-slate-400">{authorRole}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums">
                {art.publishedAt && <span>Published {art.publishedAt}</span>}
                {showUpdatedDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Updated {art.updatedAt.slice(0, 10)}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{readingStats.readingTimeLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{art.views.toLocaleString()} views</span>
              </div>
            </div>
          </header>

          <PublicAdSlot
            placementKey="article_below_title"
            pageGroup="article_detail"
            data={data}
            article={art}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />

          {showCoverImage && (
            <figure className="space-y-1.5">
              <img
                src={art.coverImage}
                alt={art.title}
                className="w-full h-56 sm:h-80 object-cover rounded-xl border border-[#E2E8F0] dark:border-[#123661]"
                referrerPolicy="no-referrer"
              />
            </figure>
          )}

          <PublicAdSlot
            placementKey="article_below_cover"
            pageGroup="article_detail"
            data={data}
            article={art}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />

          {/* Collapsible Table of Contents */}
          {showToc && (
            <section
              aria-label="Table of Contents"
              className="rounded-xl border border-[#E2E8F0] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03162D] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-[#0F172A] dark:text-white hover:bg-slate-100/70 dark:hover:bg-[#062244]"
              >
                <span className="inline-flex items-center gap-2">
                  <List className="w-4 h-4 text-[#155EEF] dark:text-[#38BDF8]" />
                  <span>In This Article ({decorated.headings.length} sections)</span>
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${tocOpen ? 'rotate-180' : ''}`} />
              </button>
              {tocOpen && (
                <ul className="px-4 pb-3.5 pt-1 space-y-1.5 text-xs border-t border-[#E2E8F0] dark:border-[#123661]">
                  {decorated.headings.map((h) => (
                    <li key={h.id} className={h.level === 3 ? 'pl-4' : h.level === 4 ? 'pl-7' : ''}>
                      <a
                        href={`#${h.id}`}
                        className="text-[#334155] dark:text-slate-300 hover:text-[#155EEF] dark:hover:text-[#38BDF8] font-medium block py-0.5"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <PublicAdSlot
            placementKey="article_before_body"
            pageGroup="article_detail"
            data={data}
            article={art}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />

          {/* Structured Prose + Manual & Auto In-Article Ads */}
          <div className="space-y-4">
            {renderSegments.map((seg, idx) =>
              seg.kind === 'html' ? (
                <div
                  key={`prose-${idx}`}
                  className="cms-article-prose text-[16.5px] leading-[1.78] text-[#101828] dark:text-slate-100"
                  dangerouslySetInnerHTML={{ __html: seg.html }}
                />
              ) : (
                <PublicAdSlot
                  key={`ad-${idx}-${seg.placementKey}`}
                  placementKey={seg.placementKey}
                  pageGroup="article_detail"
                  data={data}
                  article={art}
                  preferredAdId={seg.adId}
                  alignOverride={seg.align}
                  customLabel={seg.customLabel}
                  isPreviewOrAdmin={Boolean(data.previewEnabled)}
                />
              )
            )}
          </div>

          <PublicAdSlot
            placementKey="article_end_of_body"
            pageGroup="article_detail"
            data={data}
            article={art}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />

          {art.quoteText && (
            <blockquote className="rounded-xl bg-[#EFF6FF] dark:bg-[#07264D] border border-[#BFDBFE] dark:border-[#183E6B] p-5 flex gap-3">
              <Quote className="w-6 h-6 text-[#0667FD] dark:text-[#38BDF8] shrink-0" />
              <div>
                <p className="italic text-sm sm:text-base font-medium text-[#071A3A] dark:text-white">{art.quoteText}</p>
                {art.quoteAuthor && (
                  <footer className="text-xs text-[#64748B] dark:text-slate-300 mt-1.5">— {art.quoteAuthor}</footer>
                )}
              </div>
            </blockquote>
          )}

          {/* Tags & Share / Print Actions */}
          <div className="pt-4 border-t border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(art.tags || []).map((t) => (
                <Link
                  key={t}
                  href={`/search?q=${encodeURIComponent(t)}`}
                  className="px-2.5 py-1 rounded-md bg-[#F1F5F9] dark:bg-[#0A294E] text-[11px] font-medium hover:text-[#0667FD]"
                >
                  #{t}
                </Link>
              ))}
            </div>
            {showShareButtons && (
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <span className="text-[#64748B] inline-flex items-center gap-1">
                  <Share2 className="w-3.5 h-3.5" /> Share:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl).catch(() => {});
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] hover:border-[#0667FD] font-semibold"
                >
                  {copiedLink ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] hover:border-[#0667FD] font-semibold print:hidden"
                >
                  <Printer className="w-3 h-3" />
                  <span>Print</span>
                </button>
                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] hover:border-[#0667FD] font-semibold"
                >
                  LinkedIn
                </a>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] hover:border-[#0667FD] font-semibold"
                >
                  Facebook
                </a>
              </div>
            )}
          </div>

          {/* Author Bio Card */}
          {showAuthorBioBox && (
            <section className="rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <img
                src={authorAvatar}
                alt={art.authorName}
                className="w-16 h-16 rounded-xl object-cover object-top border border-[#E2E8F0] dark:border-[#183E6B] shrink-0"
                referrerPolicy="no-referrer"
              />
              <div className="flex-1 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{art.authorName}</div>
                    <div className="text-[11px] font-medium text-[#155EEF] dark:text-[#38BDF8]">{authorRole}</div>
                  </div>
                  <Link href="/about" className="text-xs font-semibold text-[#155EEF] dark:text-[#38BDF8] hover:underline">
                    Full Biography →
                  </Link>
                </div>
                <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">{authorBio}</p>
                {showAuthorSignature && authorSignature && (
                  <div className="text-xs italic font-semibold text-[#64748B] dark:text-slate-400 pt-0.5">
                    {authorSignature}
                  </div>
                )}
              </div>
            </section>
          )}

          <PublicAdSlot
            placementKey="article_after_author"
            pageGroup="article_detail"
            data={data}
            article={art}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />

          {/* Previous / Next Article Navigation */}
          {(prevArticle || nextArticle) && (
            <nav aria-label="Article sequence navigation" className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {prevArticle ? (
                <Link
                  href={`/articles/${prevArticle.slug}`}
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#123661] hover:border-[#155EEF] p-3.5 text-left transition-colors"
                >
                  <div className="text-[11px] font-semibold text-[#64748B] inline-flex items-center gap-1">
                    <ArrowLeft className="w-3 h-3" /> Previous Article
                  </div>
                  <div className="font-display font-bold text-xs text-[#0F172A] dark:text-white mt-1 line-clamp-1">
                    {prevArticle.title}
                  </div>
                </Link>
              ) : (
                <div />
              )}
              {nextArticle && (
                <Link
                  href={`/articles/${nextArticle.slug}`}
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#123661] hover:border-[#155EEF] p-3.5 text-right transition-colors"
                >
                  <div className="text-[11px] font-semibold text-[#64748B] inline-flex items-center gap-1">
                    Next Article <ArrowRight className="w-3 h-3" />
                  </div>
                  <div className="font-display font-bold text-xs text-[#0F172A] dark:text-white mt-1 line-clamp-1">
                    {nextArticle.title}
                  </div>
                </Link>
              )}
            </nav>
          )}

          {/* Related Articles */}
          {showRelatedArticles && (
            <section className="pt-4 border-t border-[#E2E8F0] dark:border-[#123661] space-y-3">
              <h2 className="font-display font-bold text-lg">Related Articles</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {state.related.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/articles/${rel.slug}`}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] overflow-hidden bg-[#F8FAFC] dark:bg-[#02162E]"
                  >
                    <img src={rel.coverImage} alt={rel.title} loading="lazy" decoding="async" className="w-full h-24 object-cover" referrerPolicy="no-referrer" />
                    <div className="p-2.5 text-xs font-semibold line-clamp-2">{rel.title}</div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <PublicAdSlot
            placementKey="article_before_comments"
            pageGroup="article_detail"
            data={data}
            article={art}
            isPreviewOrAdmin={Boolean(data.previewEnabled)}
          />

          {/* Moderated Comments */}
          {art.commentsEnabled && (
            <section className="pt-4 border-t border-[#E2E8F0] dark:border-[#123661] space-y-4">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#0667FD]" />
                <span>Comments ({state.comments.length})</span>
              </h2>
              {state.comments.length > 0 && (
                <div className="space-y-3">
                  {state.comments.map((cm) => (
                    <div key={cm.id} className="rounded-xl bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661] p-3.5 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{cm.authorName}</span>
                        <span className="text-[#64748B]">{cm.createdAt}</span>
                      </div>
                      <p className="text-xs text-[#334155] dark:text-slate-300">{cm.content}</p>
                      {cm.replyText && (
                        <div className="mt-2 pl-3 border-l-2 border-[#0667FD] text-xs text-[#0667FD] dark:text-[#38BDF8]">
                          <span className="font-semibold">Salikram:</span> {cm.replyText}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleCommentSubmit} className="space-y-3 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Your name *"
                    className="px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                  />
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    placeholder="Email (optional, kept private)"
                    className="px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  value={cBody}
                  onChange={(e) => setCBody(e.target.value)}
                  placeholder="Share your thoughts (reviewed before publishing)..."
                  className="w-full px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                />
                {data.turnstileSiteKey && (
                  <TurnstileWidget
                    action="comment"
                    siteKey={data.turnstileSiteKey}
                    theme={resolved === 'dark' ? 'dark' : 'light'}
                    resetKey={cTurnstileResetKey}
                    onVerify={setCTurnstile}
                  />
                )}
                <button
                  type="submit"
                  disabled={cStatus.loading}
                  className="px-4 py-2 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4] disabled:opacity-60"
                >
                  {cStatus.loading ? 'Submitting...' : 'Post Comment'}
                </button>
                {cStatus.msg && (
                  <p className={`text-xs ${cStatus.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{cStatus.msg}</p>
                )}
              </form>
            </section>
          )}
        </article>

        <DynamicSidebar
          pageKey="articleDetail"
          data={data}
          headings={decorated.headings}
          relatedArticles={state.related}
          currentArticleSlug={art.slug}
          currentArticle={art}
        />
      </div>

      <PublicAdSlot
        placementKey="article_bottom_banner"
        pageGroup="article_detail"
        data={data}
        article={art}
        isPreviewOrAdmin={Boolean(data.previewEnabled)}
        className="mt-6"
      />
    </PublicPageLayout>
  );
}

/* ================= 05. VIDEOS PAGE ================= */
export function VideosPage({ data }: { data: PublicBootstrapData }) {
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('All');
  const categories = ['All', ...Array.from(new Set(data.videos.map((v) => v.category)))];
  const filtered = data.videos.filter((v) => {
    const okCat = cat === 'All' || v.category === cat;
    const okQ = !search.trim() || v.title.toLowerCase().includes(search.toLowerCase());
    return okCat && okQ;
  });
  const featured = filtered[0] || data.videos[0];
  const sb = useResolvedSidebar(data, 'videos');
  const { mainCls } = getMainAndAsideOrder(sb.hasSidebar, sb.tpl.placement, sb.tpl.mobileBehavior, sb.tpl.sticky);

  return (
    <PublicPageLayout data={data}>
      <div className="space-y-6">
        <PublicAdSlot
          placementKey="videos_top_banner"
          pageGroup="videos"
          data={data}
          isPreviewOrAdmin={Boolean(data.previewEnabled)}
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-2xl text-[#071A3A] dark:text-white">Videos</h1>
            <p className="text-xs text-[#64748B] dark:text-slate-400">Travel vlogs, nature 4K films, and productivity walkthroughs.</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  cat === c ? 'bg-[#0667FD] text-white' : 'bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661]'
                }`}
              >
                {c}
              </button>
            ))}
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search videos..."
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#041F3E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={`${mainCls} space-y-5`}>
            {featured && (
              <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl overflow-hidden">
                <div className="aspect-video bg-slate-950">
                  {featured.sourceType === 'mp4' ? (
                    <video src={featured.sourceUrl} controls poster={featured.thumbnailUrl} className="w-full h-full object-cover" />
                  ) : (
                    <iframe
                      src={featured.sourceUrl}
                      title={featured.title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  )}
                </div>
                <div className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display font-bold text-lg">{featured.title}</h2>
                    <p className="text-xs text-[#64748B] dark:text-slate-300 mt-0.5">{featured.description}</p>
                  </div>
                  <Link
                    href={`/videos/${featured.slug}`}
                    className="px-3.5 py-2 rounded-lg bg-[#0667FD] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Open Page
                  </Link>
                </div>
              </div>
            )}

            <PublicAdSlot
              placementKey="videos_below_player"
              pageGroup="videos"
              data={data}
              isPreviewOrAdmin={Boolean(data.previewEnabled)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((vid) => (
                <Link
                  key={vid.id}
                  href={`/videos/${vid.slug}`}
                  className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl overflow-hidden group"
                >
                  <div className="relative aspect-video bg-slate-900">
                    <img src={vid.thumbnailUrl} alt={vid.title} loading="lazy" decoding="async" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="w-10 h-10 rounded-full bg-slate-950/75 border-2 border-white text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </span>
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono">
                      {vid.duration}
                    </span>
                  </div>
                  <div className="p-3">
                    <h3 className="font-display font-bold text-sm line-clamp-1">{vid.title}</h3>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 tabular-nums">
                      {vid.views.toLocaleString()} views · {vid.publishedAt}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <DynamicSidebar pageKey="videos" data={data} relatedVideos={data.videos} />
        </div>
      </div>
    </PublicPageLayout>
  );
}

/* ================= 06. VIDEO DETAIL PAGE ================= */
export function VideoDetailPage({ data, slug }: { data: PublicBootstrapData; slug: string }) {
  const [state, setState] = useState<{ loading: boolean; video: VideoRecord | null; related: VideoRecord[] }>({
    loading: true,
    video: null,
    related: [],
  });

  useEffect(() => {
    setState((s) => ({ ...s, loading: true }));
    fetchPublicVideo(slug)
      .then((res) => (res ? setState({ loading: false, ...res }) : setState({ loading: false, video: null, related: [] })))
      .catch(() => setState({ loading: false, video: null, related: [] }));
  }, [slug]);

  if (state.loading) return <PublicPageLayout data={data}><div className="py-12 text-center text-sm text-slate-500">Loading video...</div></PublicPageLayout>;
  if (!state.video) return <NotFoundPage data={data} />;
  const v = state.video;
  const sb = useResolvedSidebar(data, 'videoDetail');
  const { mainCls } = getMainAndAsideOrder(sb.hasSidebar, sb.tpl.placement, sb.tpl.mobileBehavior, sb.tpl.sticky);

  return (
    <PublicPageLayout data={data}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${mainCls} bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl overflow-hidden`}
        >
          <div className="aspect-video bg-slate-950">
            {v.sourceType === 'mp4' ? (
              <video
                src={v.sourceUrl}
                controls
                poster={v.thumbnailUrl}
                onPlay={() =>
                  trackPublicInteraction({
                    eventType: 'video_play',
                    path: `/videos/${v.slug}`,
                    entityType: 'video',
                    entitySlug: v.slug,
                  })
                }
                className="w-full h-full object-cover"
              />
            ) : (
              <iframe
                src={v.sourceUrl}
                title={v.title}
                onLoad={() =>
                  trackPublicInteraction({
                    eventType: 'video_play',
                    path: `/videos/${v.slug}`,
                    entityType: 'video',
                    entitySlug: v.slug,
                  })
                }
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            )}
          </div>
          <div className="p-6 space-y-3">
            <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
              <span className="font-semibold text-[#0667FD]">{v.category}</span>
              <span aria-hidden="true">·</span>
              <span>{v.duration}</span>
              <span aria-hidden="true">·</span>
              <span>{v.views.toLocaleString()} views</span>
              <span aria-hidden="true">·</span>
              <span>{v.publishedAt}</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl">{v.title}</h1>
            <p className="text-sm leading-relaxed text-[#475569] dark:text-slate-300">{v.description}</p>
            <PublicAdSlot
              placementKey="videos_below_player"
              pageGroup="videos"
              data={data}
              isPreviewOrAdmin={Boolean(data.previewEnabled)}
            />
          </div>
        </div>
        <DynamicSidebar pageKey="videoDetail" data={data} relatedVideos={state.related} />
      </div>
    </PublicPageLayout>
  );
}

/* ================= 07. GALLERY PAGE ================= */
export function GalleryListPage({ data }: { data: PublicBootstrapData }) {
  const [cat, setCat] = useState('All');
  const categories = ['All', ...Array.from(new Set(data.albums.map((a) => a.category)))];
  const filtered = data.albums.filter((a) => cat === 'All' || a.category === cat);

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="gallery" data={data}>
      <div className="space-y-6">
        <PublicAdSlot
          placementKey="gallery_top_banner"
          pageGroup="gallery"
          data={data}
          isPreviewOrAdmin={Boolean(data.previewEnabled)}
        />
        <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#123661] h-48 sm:h-56">
          <img
            src="/assets/extracted/gallery_1.png"
            alt="Gallery cover"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#012040]/85 via-[#012040]/50 to-transparent p-6 sm:p-8 flex flex-col justify-center">
            <h1 className="font-display font-extrabold text-3xl text-white">Gallery</h1>
            <p className="text-sm text-slate-200 mt-1 max-w-md">
              Curated photography albums capturing Himalayan horizons, alpine flora, and travel stories.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                cat === c ? 'bg-[#0667FD] text-white' : 'bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((alb) => (
            <Link
              key={alb.id}
              href={`/gallery/${alb.slug}`}
              className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-2xl overflow-hidden group"
            >
              <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                <img
                  src={alb.coverImage}
                  alt={alb.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#0667FD] dark:text-[#38BDF8] font-semibold">
                  <span>{alb.category}</span>
                  <span>{alb.photoCount || alb.photos?.length || 0} photos</span>
                </div>
                <h2 className="font-display font-bold text-base">{alb.title}</h2>
                <p className="text-xs text-[#64748B] dark:text-slate-300 line-clamp-2">{alb.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 08. GALLERY ALBUM PAGE + LIGHTBOX ================= */
export function GalleryAlbumPage({ data, slug }: { data: PublicBootstrapData; slug: string }) {
  const [album, setAlbum] = useState<GalleryAlbumRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchPublicAlbum(slug)
      .then((al) => {
        setAlbum(al);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [slug]);

  const photos = album?.photos || [];

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? null : (i + 1) % photos.length));
      if (e.key === 'ArrowLeft') setLightboxIdx((i) => (i === null ? null : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, photos.length]);

  if (loading) return <PublicPageLayout data={data}><div className="py-12 text-center text-sm text-slate-500">Loading album...</div></PublicPageLayout>;
  if (!album) return <NotFoundPage data={data} />;

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="galleryAlbum" data={data}>
      <div className="space-y-6">
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Link href="/gallery" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Albums</span>
            </Link>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl">{album.title}</h1>
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-300 max-w-2xl">{album.description}</p>
            <div className="text-xs text-[#64748B] dark:text-slate-400">
              {album.category} · {photos.length} Photos · {album.publishedAt}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {photos.map((ph, idx) => (
            <button
              key={ph.id}
              type="button"
              onClick={() => {
                setLightboxIdx(idx);
                trackPublicInteraction({
                  eventType: 'gallery_open',
                  path: `/gallery/${album.slug}`,
                  entityType: 'gallery',
                  entitySlug: album.slug,
                });
              }}
              className="text-left bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0667FD]"
            >
              <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                <img
                  src={ph.imageUrl}
                  alt={ph.altText}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-3">
                <div className="font-semibold text-xs">{ph.title}</div>
                {ph.caption && <div className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">{ph.caption}</div>}
              </div>
            </button>
          ))}
        </div>
      </div>
      </TemplateSidebarGrid>

      {lightboxIdx !== null && photos[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            aria-label="Close lightbox"
            onClick={() => setLightboxIdx(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length);
            }}
            className="absolute left-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="max-w-4xl w-full text-center space-y-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={photos[lightboxIdx].imageUrl}
              alt={photos[lightboxIdx].altText}
              className="max-h-[78vh] mx-auto rounded-xl object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="text-white text-sm font-semibold">{photos[lightboxIdx].title}</div>
            {photos[lightboxIdx].caption && <div className="text-slate-300 text-xs">{photos[lightboxIdx].caption}</div>}
          </div>
          <button
            type="button"
            aria-label="Next photo"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((lightboxIdx + 1) % photos.length);
            }}
            className="absolute right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </PublicPageLayout>
  );
}

/* ================= 09. DOCUMENTS PAGE ================= */
export function DocumentsListPage({ data }: { data: PublicBootstrapData }) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [levelFilter, setLevelFilter] = useState('All');
  const [gradeFilter, setGradeFilter] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [languageFilter, setLanguageFilter] = useState('All');

  const types = ['All', 'PDF', 'DOCX', 'PPTX'];
  const levels = useMemo(
    () => Array.from(new Set(data.documents.map((d) => d.educationLevel).filter(Boolean))) as string[],
    [data.documents]
  );
  const grades = useMemo(
    () => Array.from(new Set(data.documents.map((d) => d.grade).filter(Boolean))) as string[],
    [data.documents]
  );
  const subjects = useMemo(
    () => Array.from(new Set(data.documents.map((d) => d.subject).filter(Boolean))) as string[],
    [data.documents]
  );
  const languages = useMemo(
    () => Array.from(new Set(data.documents.map((d) => d.language).filter(Boolean))) as string[],
    [data.documents]
  );

  const filtered = data.documents.filter((d) => {
    const okType = typeFilter === 'All' || d.fileType === typeFilter || (d.files || []).some((f) => f.visible !== false && f.fileType === typeFilter);
    const okLevel = levelFilter === 'All' || d.educationLevel === levelFilter;
    const okGrade = gradeFilter === 'All' || d.grade === gradeFilter;
    const okSubject = subjectFilter === 'All' || d.subject === subjectFilter;
    const okLang = languageFilter === 'All' || d.language === languageFilter;
    const okQ = documentMatchesSearch(d, search);
    return okType && okLevel && okGrade && okSubject && okLang && okQ;
  });

  const sb = useResolvedSidebar(data, 'documents');
  const { mainCls } = getMainAndAsideOrder(sb.hasSidebar, sb.tpl.placement, sb.tpl.mobileBehavior, sb.tpl.sticky);

  return (
    <PublicPageLayout data={data}>
      <div className="space-y-5">
        <PublicAdSlot
          placementKey="documents_top_banner"
          pageGroup="documents"
          data={data}
          isPreviewOrAdmin={Boolean(data.previewEnabled)}
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-extrabold text-2xl">Documents &amp; Resources</h1>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Guides, study notes, syllabus PDFs, and presentation decks ready to preview and download.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {types.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  typeFilter === t ? 'bg-[#0667FD] text-white' : 'bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661]'
                }`}
              >
                {t}
              </button>
            ))}
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topic, subject, Nepali/English..."
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#041F3E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs min-w-[210px]"
            />
          </div>
        </div>

        {(levels.length > 0 || grades.length > 0 || subjects.length > 0 || languages.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] text-xs">
            {levels.length > 0 && (
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                aria-label="Filter by education level"
                className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B]"
              >
                <option value="All">All Levels</option>
                {levels.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            )}
            {grades.length > 0 && (
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                aria-label="Filter by grade or class"
                className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B]"
              >
                <option value="All">All Grades / Classes</option>
                {grades.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            )}
            {subjects.length > 0 && (
              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter by subject"
                className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B]"
              >
                <option value="All">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            )}
            {languages.length > 0 && (
              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                aria-label="Filter by language"
                className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B]"
              >
                <option value="All">All Languages</option>
                {languages.map((lang) => (
                  <option key={lang} value={lang}>{lang}</option>
                ))}
              </select>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={`${mainCls} bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl divide-y divide-[#E2E8F0] dark:divide-[#123661]`}>
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#64748B]">No documents match this filter.</div>
            ) : (
              filtered.map((doc) => {
                const attachments = getDocumentAttachments(doc, false);
                return (
                  <div key={doc.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <FileTypeBadge fileType={doc.fileType} />
                      <div className="space-y-1">
                        <Link href={`/documents/${doc.slug}`} className="font-display font-bold text-base hover:text-[#0667FD]">
                          {doc.title}
                        </Link>
                        {(doc.educationLevel || doc.grade || doc.subject || doc.resourceType) && (
                          <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                            {[doc.educationLevel, doc.grade, doc.subject, doc.resourceType, doc.language]
                              .filter(Boolean)
                              .map((badge, i) => (
                                <span
                                  key={`${doc.id}-meta-${i}`}
                                  className="px-2 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#0A294E] text-[#334155] dark:text-slate-200 font-medium"
                                >
                                  {badge}
                                </span>
                              ))}
                          </div>
                        )}
                        <p className="text-xs text-[#64748B] dark:text-slate-300">{doc.description}</p>
                        <div className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                          {attachments.length > 1 ? `${attachments.length} attached files · ` : ''}
                          {doc.fileType} · {doc.fileSize} · v{doc.version} · {doc.downloads} downloads
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/documents/${doc.slug}`}
                        className="px-3.5 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] text-xs font-semibold hover:border-[#0667FD]"
                      >
                        {attachments.length > 1 ? `Open (${attachments.length})` : 'Preview'}
                      </Link>
                      {doc.allowDownload && (
                        <a
                          href={`/api/documents/${doc.slug}/download`}
                          download={doc.fileName}
                          onClick={() =>
                            trackPublicInteraction({
                              eventType: 'document_download',
                              path: `/documents/${doc.slug}`,
                              entityType: 'document',
                              entitySlug: doc.slug,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <DynamicSidebar pageKey="documents" data={data} />
        </div>
      </div>
    </PublicPageLayout>
  );
}

/* ================= 10. INDIVIDUAL DOCUMENT PAGE ================= */
export function DocumentDetailPage({ data, slug }: { data: PublicBootstrapData; slug: string }) {
  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFileId, setSelectedFileId] = useState<string>('');

  useEffect(() => {
    setLoading(true);
    fetchPublicDocument(slug)
      .then((d) => {
        setDoc(d);
        const first = d ? getDocumentAttachments(d, false)[0] : null;
        setSelectedFileId(first?.id || '');
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [slug]);

  if (loading) return <PublicPageLayout data={data}><div className="py-12 text-center text-sm text-slate-500">Loading document...</div></PublicPageLayout>;
  if (!doc) return <NotFoundPage data={data} />;

  const attachments = getDocumentAttachments(doc, false);
  const activeAttachment = attachments.find((f) => f.id === selectedFileId) || attachments[0] || {
    id: 'primary',
    title: doc.title,
    fileName: doc.fileName,
    fileType: doc.fileType,
    fileSize: doc.fileSize,
    fileUrl: doc.fileUrl,
    allowPreview: doc.allowPreview,
    allowDownload: doc.allowDownload,
    visible: true,
    order: 1,
    downloads: doc.downloads,
  };
  const canPreview = Boolean(doc.allowPreview && activeAttachment.allowPreview !== false);
  const canDownload = Boolean(doc.allowDownload && activeAttachment.allowDownload !== false);
  const downloadHref =
    activeAttachment.id && activeAttachment.id !== 'primary'
      ? `/api/documents/${doc.slug}/download?fileId=${encodeURIComponent(activeAttachment.id)}`
      : `/api/documents/${doc.slug}/download`;

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="documentDetail" data={data}>
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <FileTypeBadge fileType={activeAttachment.fileType} />
              <div>
                <Link href="/documents" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0667FD] hover:underline mb-1">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Documents</span>
                </Link>
                <h1 className="font-display font-extrabold text-xl sm:text-2xl">{doc.title}</h1>
                <p className="text-xs text-[#64748B] dark:text-slate-300 mt-1">{doc.description}</p>
                {(doc.educationLevel || doc.grade || doc.subject || doc.unit || doc.chapter || doc.topic || doc.language) && (
                  <div className="flex flex-wrap gap-1.5 mt-2 text-[11px]">
                    {[doc.educationLevel, doc.grade, doc.subject, doc.unit, doc.chapter, doc.topic, doc.academicYear, doc.language]
                      .filter(Boolean)
                      .map((metaItem, idx) => (
                        <span
                          key={`${doc.id}-tag-${idx}`}
                          className="px-2 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#0A294E] text-[#334155] dark:text-slate-200 font-medium"
                        >
                          {metaItem}
                        </span>
                      ))}
                  </div>
                )}
                <div className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1.5 tabular-nums">
                  {activeAttachment.fileType} ({activeAttachment.fileSize}) · Version {doc.version} · Updated {doc.publishedAt}
                </div>
              </div>
            </div>
            {canDownload && (
              <a
                href={downloadHref}
                download={activeAttachment.fileName}
                onClick={() =>
                  trackPublicInteraction({
                    eventType: 'document_download',
                    path: `/documents/${doc.slug}`,
                    entityType: 'document',
                    entitySlug: doc.slug,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4] shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Download File</span>
              </a>
            )}
          </div>

          {attachments.length > 1 && (
            <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-bold text-[#071A3A] dark:text-white">
                Included Files ({attachments.length})
              </div>
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
                {attachments.map((att) => {
                  const isActive = att.id === activeAttachment.id;
                  const itemHref = att.id === 'primary' ? `/api/documents/${doc.slug}/download` : `/api/documents/${doc.slug}/download?fileId=${encodeURIComponent(att.id)}`;
                  return (
                    <div key={att.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedFileId(att.id)}
                        className={`flex items-center gap-2.5 text-left font-medium ${isActive ? 'text-[#0667FD] dark:text-[#38BDF8] font-bold' : 'text-[#0F172A] dark:text-slate-200'}`}
                      >
                        <FileTypeBadge fileType={att.fileType} />
                        <div>
                          <div>{att.title || att.fileName}</div>
                          <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                            {att.fileType} · {att.fileSize}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedFileId(att.id)}
                          className={`px-3 py-1 rounded-lg border text-[11px] font-semibold ${
                            isActive ? 'border-[#0667FD] bg-[#EFF6FF] dark:bg-[#06244C] text-[#0667FD] dark:text-[#38BDF8]' : 'border-[#CBD5E1] dark:border-[#183E6B]'
                          }`}
                        >
                          {isActive ? 'Selected' : 'Select'}
                        </button>
                        {doc.allowDownload && att.allowDownload !== false && (
                          <a
                            href={itemHref}
                            download={att.fileName}
                            onClick={() =>
                              trackPublicInteraction({
                                eventType: 'document_download',
                                path: `/documents/${doc.slug}`,
                                entityType: 'document',
                                entitySlug: doc.slug,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0667FD] text-white text-[11px] font-semibold hover:bg-[#0555D4]"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl overflow-hidden">
            {activeAttachment.fileType === 'PDF' && canPreview ? (
              <iframe src={activeAttachment.fileUrl} title={activeAttachment.title || doc.title} className="w-full h-[540px] bg-slate-100" />
            ) : (
              <div className="p-10 text-center space-y-3">
                <FileText className="w-12 h-12 mx-auto text-[#0667FD]" />
                <h2 className="font-display font-bold text-lg">
                  {canPreview
                    ? `Browser Preview Unavailable for ${activeAttachment.fileType}`
                    : 'Preview Disabled for This File'}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-300 max-w-md mx-auto">
                  {canDownload ? (
                    <>
                      Download <strong>{activeAttachment.fileName}</strong> ({activeAttachment.fileSize}) to open and view it offline.
                    </>
                  ) : (
                    'Downloads are currently disabled for this attachment.'
                  )}
                </p>
                {canDownload && (
                  <a
                    href={downloadHref}
                    download={activeAttachment.fileName}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4]"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download {activeAttachment.fileType}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 11. CONTACT PAGE ================= */
export function ContactPage({ data }: { data: PublicBootstrapData }) {
  const { resolved } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [status, setStatus] = useState<{
    ok?: boolean;
    msg?: string;
    loading?: boolean;
    referenceNumber?: string;
    autoReplyStatus?: string;
  }>({});
  const [openFaq, setOpenFaq] = useState<string | null>(data.settings.contactFaqs[0]?.id || null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status.loading) return;
    setStatus({ loading: true });
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await submitContact({
        name,
        email,
        subject,
        category,
        message,
        idempotencyKey,
        turnstileToken: turnstileToken || undefined,
      });
      setStatus({
        ok: true,
        msg: res.message,
        referenceNumber: res.referenceNumber,
        autoReplyStatus: res.autoReplyStatus,
      });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } catch (err) {
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
      setStatus({ ok: false, msg: err instanceof Error ? err.message : 'Unable to send message' });
    }
  };

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="contact" data={data}>
      <div className="space-y-6">
        <div className="rounded-2xl bg-gradient-to-r from-[#0667FD] to-[#1D4ED8] text-white p-6 sm:p-8">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl">Let&apos;s Connect</h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
            Have a question, collaboration idea, or feedback on an article or resource? Send a message below.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {status.ok ? (
            <div className="lg:col-span-7 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                <p className="text-sm font-semibold">{status.msg}</p>
                {status.referenceNumber && (
                  <p className="font-mono text-xs">Reference ID: {status.referenceNumber}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setStatus({});
                  setTurnstileToken('');
                  setTurnstileResetKey((k) => k + 1);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4]"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="c-name" className="text-xs font-semibold">Name *</label>
                  <input
                    id="c-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="c-email" className="text-xs font-semibold">Email *</label>
                  <input
                    id="c-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="c-subject" className="text-xs font-semibold">Subject *</label>
                  <input
                    id="c-subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="How can we collaborate?"
                    className="w-full px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="c-cat" className="text-xs font-semibold">Category</label>
                  <select
                    id="c-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                  >
                    {['General Inquiry', 'Collaboration', 'Speaking & Events', 'Resource Feedback', 'Media & Licensing'].map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="c-msg" className="text-xs font-semibold">Message *</label>
                <textarea
                  id="c-msg"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your message..."
                  className="w-full px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
                />
              </div>

              {data.turnstileSiteKey && (
                <TurnstileWidget
                  action="contact"
                  siteKey={data.turnstileSiteKey}
                  theme={resolved === 'dark' ? 'dark' : 'light'}
                  resetKey={turnstileResetKey}
                  onVerify={setTurnstileToken}
                />
              )}

              <button
                type="submit"
                disabled={status.loading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4] disabled:opacity-60"
              >
                <span>{status.loading ? 'Sending...' : 'Send Message'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {status.msg && status.ok === false && (
                <div className="p-3 rounded-lg text-xs font-medium bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60">
                  <p>{status.msg}</p>
                </div>
              )}
            </form>
          )}

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-5 space-y-3">
              <h2 className="font-display font-bold text-base">Get in Touch</h2>
              <div className="space-y-2 text-xs text-[#475569] dark:text-slate-300">
                <a href={`mailto:${data.settings.contactEmail}`} className="flex items-center gap-2 hover:text-[#0667FD]">
                  <Mail className="w-4 h-4 text-[#0667FD]" />
                  <span>{data.settings.contactEmail}</span>
                </a>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0667FD]" />
                  <span>{data.settings.location}</span>
                </div>
              </div>
              <div className="pt-2">
                <div className="text-xs font-semibold mb-2">Connect With Me</div>
                <div className="flex items-center gap-2">
                  {data.settings.socialLinks.filter((s) => s.visible).map((s) => (
                    <a
                      key={s.id}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.label}
                      style={{ backgroundColor: s.color }}
                      className="w-8 h-8 rounded-full text-white flex items-center justify-center"
                    >
                      <SocialIcon platform={s.platform} className="w-3.5 h-3.5" />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-5 space-y-2.5">
              <h2 className="font-display font-bold text-base">Frequently Asked Questions</h2>
              {data.settings.contactFaqs.map((faq) => {
                const open = openFaq === faq.id;
                return (
                  <div key={faq.id} className="border border-[#E2E8F0] dark:border-[#123661] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : faq.id)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between text-left text-xs font-semibold"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && <p className="px-3.5 pb-3 text-xs text-[#64748B] dark:text-slate-300">{faq.answer}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 15B. DEDICATED RSS FEED PAGE ================= */
/* ================= 12. SEARCH RESULTS PAGE ================= */
export function SearchPage({ data }: { data: PublicBootstrapData }) {
  const { query, navigate } = useRouter();
  const qParam = query.get('q') || '';
  const [inputQ, setInputQ] = useState(qParam);
  const [typeFilter, setTypeFilter] = useState('all');
  const [results, setResults] = useState<Array<{ id: string; type: string; title: string; excerpt: string; href: string; thumbnail?: string; meta: string }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setInputQ(qParam);
    if (!qParam.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    searchPublic(qParam, typeFilter)
      .then((res) => {
        setResults(res.results);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [qParam, typeFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(inputQ.trim())}`);
  };

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="search" data={data}>
      <div className="max-w-3xl mx-auto space-y-5">
        <PublicAdSlot
          placementKey="search_top_banner"
          pageGroup="search"
          data={data}
          isPreviewOrAdmin={Boolean(data.previewEnabled)}
        />
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-5 space-y-4">
          <h1 className="font-display font-extrabold text-2xl">Search Results</h1>
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="search"
              value={inputQ}
              onChange={(e) => setInputQ(e.target.value)}
              placeholder="Search articles, videos, gallery, documents..."
              className="flex-1 px-3.5 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-sm"
            />
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0667FD] text-white text-xs font-semibold">
              Search
            </button>
          </form>
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'all', label: 'All' },
              { id: 'articles', label: 'Articles' },
              { id: 'videos', label: 'Videos' },
              { id: 'gallery', label: 'Gallery' },
              { id: 'documents', label: 'Documents' },
              { id: 'pages', label: 'Pages' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  typeFilter === t.id ? 'bg-[#0667FD] text-white' : 'bg-[#F1F5F9] dark:bg-[#0A2547]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {!qParam.trim() ? (
          <div className="text-center py-10 text-sm text-[#64748B]">Enter a keyword above to search published content.</div>
        ) : loading ? (
          <div className="text-center py-10 text-sm text-[#64748B]">Searching...</div>
        ) : results.length === 0 ? (
          <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-8 text-center space-y-2">
            <p className="font-semibold text-sm">No results found for &ldquo;{qParam}&rdquo;.</p>
            <p className="text-xs text-[#64748B]">Try searching for habits, travel, productivity, or nature.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {results.map((r) => (
              <Link
                key={`${r.type}-${r.id}`}
                href={r.href}
                className="flex items-center gap-4 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl p-3.5"
              >
                {r.thumbnail && (
                  <img src={r.thumbnail} alt={r.title} loading="lazy" decoding="async" className="w-20 h-14 rounded-lg object-cover shrink-0" referrerPolicy="no-referrer" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-[#0667FD] dark:text-[#38BDF8]">
                    {r.type} · {r.meta}
                  </div>
                  <h2 className="font-display font-bold text-sm mt-0.5 truncate">{r.title}</h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-300 line-clamp-1 mt-0.5">{r.excerpt}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 13 & 14. LEGAL PAGES (PRIVACY & TERMS) ================= */
export function LegalPage({ data, slug }: { data: PublicBootstrapData; slug: 'privacy-policy' | 'terms-of-service' }) {
  const [page, setPage] = useState<PageRecord | null>(null);
  useEffect(() => {
    fetchPublicPage(slug).then(setPage).catch(() => {});
  }, [slug]);

  const c = (page?.content || {}) as {
    lastUpdated?: string;
    intro?: string;
    sections?: { id: string; title: string; body: string }[];
  };

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey={slug === 'privacy-policy' ? 'privacy' : 'terms'} data={data}>
      <div className="max-w-3xl mx-auto bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl">
            {page?.title || (slug === 'privacy-policy' ? 'Privacy Policy' : 'Terms of Service')}
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">Last updated: {c.lastUpdated || 'December 15, 2026'}</p>
          {typeof c.intro === 'string' && /<[a-z][\s\S]*>/i.test(c.intro) ? (
            <div
              className="cms-article-prose text-sm text-[#334155] dark:text-slate-200 mt-3"
              dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(c.intro) }}
            />
          ) : (
            <p className="text-sm text-[#334155] dark:text-slate-200 mt-3">{c.intro}</p>
          )}
        </div>

        {c.sections && c.sections.length > 0 && (
          <div className="bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Contents</div>
            <ul className="space-y-1 text-xs">
              {c.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-5">
          {(c.sections || []).map((s) => (
            <section key={s.id} id={s.id} className="space-y-1.5 scroll-mt-20">
              <h2 className="font-display font-bold text-base">{s.title}</h2>
              {typeof s.body === 'string' && /<[a-z][\s\S]*>/i.test(s.body) ? (
                <div
                  className="cms-article-prose text-sm leading-relaxed text-[#475569] dark:text-slate-300"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(s.body) }}
                />
              ) : (
                <p className="text-sm leading-relaxed text-[#475569] dark:text-slate-300">{s.body}</p>
              )}
            </section>
          ))}
        </div>
      </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 15. SITEMAP PAGE ================= */
export function SitemapPage({ data }: { data: PublicBootstrapData }) {
  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="sitemap" data={data}>
      <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl">Sitemap</h1>
            <p className="text-xs text-[#64748B] dark:text-slate-400">All visible published sections and pages on {data.settings.domain}.</p>
          </div>
          <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0667FD] hover:underline">
            <span>XML Sitemap</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="space-y-2">
            <h2 className="font-display font-bold text-base border-b border-[#E2E8F0] dark:border-[#123661] pb-1.5">Main Pages</h2>
            <ul className="space-y-1.5 text-xs">
              {data.settings.navigation.filter((n) => n.visible).map((n) => (
                <li key={n.id}>
                  <Link href={n.href} className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">{n.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h2 className="font-display font-bold text-base border-b border-[#E2E8F0] dark:border-[#123661] pb-1.5">Information</h2>
            <ul className="space-y-1.5 text-xs">
              <li><Link href="/contact" className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">Contact</Link></li>
              <li><Link href="/privacy-policy" className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">Privacy Policy</Link></li>
              <li><Link href="/terms-of-service" className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">Terms of Service</Link></li>
              <li><Link href="/search" className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">Search</Link></li>
              {data.pages
                .filter((p) => p.showInSitemap && !['about', 'contact', 'privacy-policy', 'terms-of-service'].includes(p.slug))
                .map((p) => (
                  <li key={p.id}>
                    <Link href={`/${p.slug}`} className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">{p.title}</Link>
                  </li>
                ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h2 className="font-display font-bold text-base border-b border-[#E2E8F0] dark:border-[#123661] pb-1.5">Published Articles</h2>
            <ul className="space-y-1.5 text-xs">
              {data.articles.map((a) => (
                <li key={a.id}>
                  <Link href={`/articles/${a.slug}`} className="text-[#0667FD] dark:text-[#38BDF8] hover:underline">{a.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= RSS FEED PAGE (/rss) ================= */
export function RssFeedPage({ data }: { data: PublicBootstrapData }) {
  const [copied, setCopied] = useState(false);
  const feedUrl = typeof window !== 'undefined' ? `${window.location.origin}/rss.xml` : '/rss.xml';
  const latestArticles = [...data.articles]
    .sort((a, b) => String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt)))
    .slice(0, 15);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(feedUrl).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }).catch(() => {});
    }
  };

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="custom" data={data}>
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <Rss className="w-3.5 h-3.5" />
                  <span>RSS 2.0 Feed</span>
                </p>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#071A3A] dark:text-white">
                  RSS Feed — {data.settings.siteName}
                </h1>
                <p className="text-sm text-[#64748B] dark:text-slate-300 max-w-2xl">
                  Subscribe to published articles and updates in any RSS reader such as Feedly, Inoreader, NetNewsWire, or Thunderbird.
                </p>
              </div>
              <a
                href="/rss.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0667FD] hover:bg-[#0555D4] text-white text-xs font-semibold"
              >
                <Rss className="w-3.5 h-3.5" />
                <span>Open XML Feed</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
              <code className="flex-1 min-w-0 truncate text-xs font-mono text-[#071A3A] dark:text-slate-200">{feedUrl}</code>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#041F3E] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#082A52]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Feed URL'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                <p className="font-semibold text-[#071A3A] dark:text-white">1. Copy the Feed URL</p>
                <p className="text-[#64748B] dark:text-slate-400 mt-0.5">Use the button above to copy the RSS XML address.</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                <p className="font-semibold text-[#071A3A] dark:text-white">2. Paste in Your Reader</p>
                <p className="text-[#64748B] dark:text-slate-400 mt-0.5">Add it as a new source inside any standard RSS 2.0 client.</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                <p className="font-semibold text-[#071A3A] dark:text-white">3. Stay Updated</p>
                <p className="text-[#64748B] dark:text-slate-400 mt-0.5">New articles appear automatically when published.</p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-[#123661] pb-2">
              <h2 className="font-display font-bold text-base">Latest Feed Entries ({latestArticles.length})</h2>
              <Link href="/articles" className="text-xs font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline">
                Browse All Articles
              </Link>
            </div>
            {latestArticles.length === 0 ? (
              <p className="text-xs text-[#64748B] dark:text-slate-400 py-4">
                No published articles are currently available in the feed.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
                {latestArticles.map((article) => (
                  <li key={article.id} className="py-3 flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <Link href={`/articles/${article.slug}`} className="font-semibold text-sm text-[#071A3A] dark:text-white hover:text-[#0667FD] dark:hover:text-[#38BDF8]">
                        {article.title}
                      </Link>
                      {article.excerpt && (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 line-clamp-1 mt-0.5">{article.excerpt}</p>
                      )}
                    </div>
                    <span className="text-[11px] text-[#64748B] dark:text-slate-400 shrink-0">
                      {(article.publishedAt || article.createdAt).slice(0, 10)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= CUSTOM PAGE OR 404 ================= */
export function CustomOrNotFoundPage({ data, slug }: { data: PublicBootstrapData; slug: string }) {
  const [page, setPage] = useState<PageRecord | null | undefined>(undefined);
  useEffect(() => {
    setPage(undefined);
    fetchPublicPage(slug)
      .then((p) => setPage(p))
      .catch(() => setPage(null));
  }, [slug]);

  if (page === undefined) {
    return <PublicPageLayout data={data}><div className="py-12 text-center text-sm text-slate-500">Loading...</div></PublicPageLayout>;
  }
  if (!page) return <NotFoundPage data={data} />;

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="custom" data={data}>
      <article className="max-w-3xl mx-auto bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 sm:p-8 space-y-4">
        <h1 className="font-display font-extrabold text-3xl">{page.title}</h1>
        <div
          className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed"
          dangerouslySetInnerHTML={{ __html: String((page.content as { bodyHtml?: string }).bodyHtml || '') }}
        />
      </article>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 16. 404 PAGE ================= */
export function NotFoundPage({ data }: { data: PublicBootstrapData }) {
  const { navigate } = useRouter();
  const [q, setQ] = useState('');

  return (
    <PublicPageLayout data={data}>
      <TemplateSidebarGrid pageKey="custom" data={data}>
      <div className="max-w-lg mx-auto py-10 text-center space-y-4">
        <img
          src="/assets/extracted/404_illustration.png"
          alt="404 Page Not Found mountain trail sign"
          className="w-56 mx-auto rounded-xl"
          referrerPolicy="no-referrer"
        />
        <h1 className="font-display font-extrabold text-3xl text-[#071A3A] dark:text-white">Page Not Found</h1>
        <p className="text-sm text-[#64748B] dark:text-slate-300">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="flex items-center justify-center gap-3 pt-1">
          <Link href="/" className="px-4 py-2 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4]">
            Go to Home
          </Link>
          <Link href="/articles" className="px-4 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] text-xs font-semibold">
            Explore Articles
          </Link>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
          }}
          className="pt-2 flex items-center gap-2 max-w-sm mx-auto"
        >
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search on this website..."
            className="flex-1 px-3.5 py-2 rounded-lg bg-white dark:bg-[#041F3E] border border-[#CBD5E1] dark:border-[#183E6B] text-xs"
          />
          <button type="submit" aria-label="Search" className="p-2 rounded-lg bg-[#0667FD] text-white">
            <Search className="w-4 h-4" />
          </button>
        </form>
      </div>
      </TemplateSidebarGrid>
    </PublicPageLayout>
  );
}

/* ================= 17. NEWSLETTER CONFIRM & UNSUBSCRIBE PAGES ================= */
export function NewsletterConfirmPage({ data }: { data: PublicBootstrapData }) {
  const { query } = useRouter();
  const [token, setToken] = useState(query.get('token') || '');
  const [state, setState] = useState<{ type: 'idle' | 'loading' | 'done' | 'error'; msg?: string }>({ type: 'idle' });

  useEffect(() => {
    const qToken = query.get('token');
    if (qToken && state.type === 'idle') {
      setState({ type: 'loading' });
      confirmNewsletter(qToken)
        .then((res) => setState({ type: 'done', msg: res.message }))
        .catch((err) => setState({ type: 'error', msg: (err as Error).message }));
    }
  }, [query, state.type]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setState({ type: 'loading' });
    try {
      const res = await confirmNewsletter(token.trim());
      setState({ type: 'done', msg: res.message });
    } catch (err) {
      setState({ type: 'error', msg: (err as Error).message });
    }
  };

  return (
    <PublicPageLayout data={data}>
      <div className="max-w-lg mx-auto bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 sm:p-8 space-y-4">
        <h1 className="font-display font-extrabold text-2xl">Confirm Newsletter Subscription</h1>
        <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">
          Confirm your subscription to receive official updates from {data.settings.siteName}.
        </p>

        {state.type !== 'done' && (
          <form onSubmit={handleConfirm} className="space-y-3">
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Confirmation token from email"
              className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-sm font-mono"
            />
            <button
              type="submit"
              disabled={state.type === 'loading'}
              className="px-5 py-2 rounded-lg bg-[#0667FD] hover:bg-[#0555D4] text-white text-xs font-semibold"
            >
              {state.type === 'loading' ? 'Confirming...' : 'Confirm Subscription'}
            </button>
          </form>
        )}

        {state.msg && (
          <p className={`text-xs font-medium ${state.type === 'error' ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {state.msg}
          </p>
        )}

        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0667FD] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Homepage</span>
        </Link>
      </div>
    </PublicPageLayout>
  );
}

export function NewsletterUnsubscribePage({ data }: { data: PublicBootstrapData }) {
  const { query } = useRouter();
  const [token, setToken] = useState(query.get('token') || '');
  const [state, setState] = useState<{ type: 'idle' | 'loading' | 'done' | 'error'; msg?: string }>({ type: 'idle' });

  useEffect(() => {
    const qToken = query.get('token');
    if (qToken && state.type === 'idle') {
      setState({ type: 'loading' });
      unsubscribeNewsletter({ token: qToken })
        .then((res) => setState({ type: 'done', msg: res.message }))
        .catch((err) => setState({ type: 'error', msg: (err as Error).message }));
    }
  }, [query, state.type]);

  const handleUnsubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setState({ type: 'loading' });
    try {
      const res = await unsubscribeNewsletter({ token: token.trim() });
      setState({ type: 'done', msg: res.message });
    } catch (err) {
      setState({ type: 'error', msg: (err as Error).message });
    }
  };

  return (
    <PublicPageLayout data={data}>
      <div className="max-w-lg mx-auto bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl p-6 sm:p-8 space-y-4">
        <h1 className="font-display font-extrabold text-2xl">Newsletter Preferences</h1>
        <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">
          For your privacy, unsubscribing requires the personal unsubscribe link or token sent in newsletter emails from {data.settings.siteName}.
        </p>

        {state.type !== 'done' && (
          <form onSubmit={handleUnsubscribe} className="space-y-3">
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Unsubscribe token from email"
              className="w-full px-3.5 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-sm font-mono"
            />
            <button
              type="submit"
              disabled={state.type === 'loading'}
              className="px-5 py-2 rounded-lg bg-[#0667FD] hover:bg-[#0555D4] text-white text-xs font-semibold"
            >
              {state.type === 'loading' ? 'Updating...' : 'Unsubscribe'}
            </button>
          </form>
        )}

        {state.msg && (
          <p className={`text-xs font-medium ${state.type === 'error' ? 'text-red-600' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {state.msg}
          </p>
        )}

        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0667FD] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Homepage</span>
        </Link>
      </div>
    </PublicPageLayout>
  );
}
