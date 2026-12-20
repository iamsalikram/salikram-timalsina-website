import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Camera,
  Clock,
  Download,
  Home,
  Layers,
  Mail,
  Monitor,
  Plane,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { buildOrderedHomeRows, computePairedGridLayout, getBlockVisibilityClasses } from '../../shared/homeLayout';
import type {
  AdItemRecord,
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeBlock,
  HomeLayoutDocument,
  SiteSettings,
  VideoRecord,
} from '../../shared/types';
import { PublicAdSlot } from './PublicAdSlot';
import { subscribeNewsletter, trackPublicAdEvent } from '../api';
import { Link } from '../router';
import { useTheme } from '../theme';
import { FileTypeBadge } from './BrandMark';
import { PublicNoticeBannerSlot, PublicPopupAnnouncement } from './PublicNotices';
import { LatestUpdatesStrip, PublicFooter, PublicHeader } from './PublicShell';
import { TurnstileWidget } from './TurnstileWidget';

function CategoryIcon({ name, color }: { name: string; color: string }) {
  const props = { className: 'w-5 h-5', style: { color } };
  switch (name) {
    case 'home':
      return <Home {...props} />;
    case 'calendar':
      return <Calendar {...props} />;
    case 'plane':
      return <Plane {...props} />;
    case 'monitor':
      return <Monitor {...props} />;
    case 'camera':
      return <Camera {...props} />;
    default:
      return <Layers {...props} />;
  }
}

export function buildBlockStyle(blk?: HomeBlock, isDark?: boolean): React.CSSProperties {
  const s = blk?.style;
  if (!s) return {};
  const out: React.CSSProperties = {};
  const bg = isDark && s.darkBackgroundColor ? s.darkBackgroundColor : s.backgroundColor;
  const fg = isDark && s.darkTextColor ? s.darkTextColor : s.textColor;
  if (s.gradient) out.background = s.gradient;
  else if (bg) out.backgroundColor = bg;
  if (fg) out.color = fg;
  if (s.opacity && s.opacity !== '1') {
    const op = Number(s.opacity);
    if (!Number.isNaN(op)) out.opacity = op;
  }
  if (s.fontFamily) out.fontFamily = s.fontFamily;
  if (s.fontSize) out.fontSize = s.fontSize;
  if (s.fontWeight) out.fontWeight = s.fontWeight;
  if (s.lineHeight) out.lineHeight = s.lineHeight;
  if (s.letterSpacing) out.letterSpacing = s.letterSpacing;
  if (s.textAlign) out.textAlign = s.textAlign as React.CSSProperties['textAlign'];
  if (s.borderRadius) out.borderRadius = s.borderRadius;
  if (s.borderWidth) {
    out.borderWidth = s.borderWidth;
    out.borderStyle = 'solid';
  }
  if (s.borderColor) out.borderColor = s.borderColor;
  if (s.padding) out.padding = s.padding;
  if (s.margin) out.margin = s.margin;
  if (s.shadow && s.shadow !== 'none') {
    out.boxShadow =
      s.shadow === 'lg'
        ? '0 16px 36px rgba(15, 23, 42, 0.14)'
        : s.shadow === 'md'
          ? '0 8px 22px rgba(15, 23, 42, 0.09)'
          : '0 2px 6px rgba(15, 23, 42, 0.05)';
  }
  if (blk?.layout?.maxWidth) {
    out.maxWidth = blk.layout.maxWidth;
    if (blk.layout.alignment === 'center') {
      out.marginLeft = 'auto';
      out.marginRight = 'auto';
    }
  }
  return out;
}

function buildResponsiveImageStyle(
  blk: HomeBlock | undefined,
  fallbackPos: string,
  editorMode: boolean,
  viewportMode: 'desktop' | 'tablet' | 'mobile'
): React.CSSProperties {
  const s = blk?.style;
  const desktop = s?.focalPointDesktop || fallbackPos;
  const tablet = s?.focalPointTablet || desktop;
  const mobile = s?.focalPointMobile || tablet;
  const fit = s?.imageFit || 'cover';
  if (editorMode) {
    const pos = viewportMode === 'mobile' ? mobile : viewportMode === 'tablet' ? tablet : desktop;
    return { objectPosition: pos, objectFit: fit };
  }
  return {
    '--focal-desktop': desktop,
    '--focal-tablet': tablet,
    '--focal-mobile': mobile,
    '--focal-fit': fit,
  } as React.CSSProperties;
}

function isAdWithinSchedule(slot?: AdSlotRecord): boolean {
  if (!slot) return true;
  const now = new Date().toISOString().slice(0, 10);
  if (slot.startDate && now < slot.startDate) return false;
  if (slot.expiryDate && now > slot.expiryDate) return false;
  return true;
}

export interface AdSlotBandProps {
  slot?: AdSlotRecord;
  block?: HomeBlock;
  demoMode?: boolean;
  tall?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  settings?: SiteSettings;
  adSlots?: AdSlotRecord[];
  adItems?: AdItemRecord[];
  isPreviewOrAdmin?: boolean;
}

export function AdSlotBand(props: AdSlotBandProps) {
  const { block, slot, tall = false, onSelect, settings, adSlots, adItems, isPreviewOrAdmin = false } = props;
  const resolvedPlacementKey =
    (block?.content?.slotKey as string) ||
    slot?.slotKey ||
    (block?.type === 'ad_header' ? 'header_banner' : block?.type === 'ad_content' ? 'homepage_content' : 'above_footer');

  // Respect Phase 2 Master Ads & Placement rules whenever settings.adsConfig is present outside the visual editor
  if (!onSelect && settings?.adsConfig) {
    return (
      <PublicAdSlot
        placementKey={resolvedPlacementKey}
        pageGroup="homepage"
        data={{ settings, adSlots: adSlots || (slot ? [slot] : []), adItems: adItems || [] }}
        customLabel={(block?.content?.badgeText as string) || undefined}
        tall={tall}
        isPreviewOrAdmin={isPreviewOrAdmin}
      />
    );
  }

  return <LegacyAdSlotBand {...props} />;
}

function LegacyAdSlotBand({
  slot,
  block,
  demoMode = true,
  tall = false,
  selected,
  onSelect,
  settings,
}: AdSlotBandProps) {
  const impressionSentRef = useRef<string | null>(null);
  const masterOff = !onSelect && settings?.adsConfig?.masterEnabled === false;
  const canDisplay =
    !masterOff &&
    (Boolean(onSelect) ||
      Boolean(slot && slot.enabled && isAdWithinSchedule(slot) && ((slot.mode === 'custom' && slot.customImageUrl) || (slot.mode === 'adsense' && slot.adsenseSlotId) || demoMode)) ||
      (!slot && demoMode));

  useEffect(() => {
    if (masterOff || onSelect || !slot || !slot.enabled || !isAdWithinSchedule(slot)) return;
    if (slot.mode === 'disabled' && !demoMode) return;
    if (impressionSentRef.current === slot.slotKey) return;
    impressionSentRef.current = slot.slotKey;
    trackPublicAdEvent(slot.slotKey, 'impression', typeof window !== 'undefined' ? window.location.pathname : '/');
  }, [masterOff, slot, demoMode, onSelect]);

  // In production collapse disabled, expired, or unfilled ads
  if (masterOff || !canDisplay) return null;
  if (slot && !slot.enabled && !demoMode && !onSelect) return null;
  if (!slot && !demoMode && !onSelect) return null;
  if (!isAdWithinSchedule(slot) && !onSelect) return null;

  const title = (block?.content?.title as string) || `Advertisement (${slot?.name || 'Banner'})`;
  const subtitle = (block?.content?.subtitle as string) || `Recommended size: ${slot?.recommendedSize || '970 × 90 or 728 × 90'}`;
  const badgeText = (block?.content?.badgeText as string) || 'Ad';
  const alignClass =
    slot?.alignment === 'left'
      ? 'justify-start text-left'
      : slot?.alignment === 'right'
        ? 'justify-end text-right'
        : 'justify-center text-center';
  const customBg = slot?.backgroundColor || undefined;
  const padY = slot?.spacingY || undefined;

  if (slot?.mode === 'custom' && slot.customImageUrl) {
    return (
      <div
        id={block?.advanced?.anchorId || undefined}
        onClick={(e) => {
          if (onSelect) {
            e.preventDefault();
            e.stopPropagation();
            onSelect();
          } else {
            trackPublicAdEvent(slot.slotKey, 'click', typeof window !== 'undefined' ? window.location.pathname : '/');
          }
        }}
        style={{ backgroundColor: customBg, paddingTop: padY, paddingBottom: padY }}
        className={`rounded-xl overflow-hidden border border-[#CBD5E1] dark:border-[#143963] flex ${alignClass} ${
          selected ? 'ring-2 ring-[#0667FD]' : ''
        }`}
      >
        <a href={onSelect ? '#' : slot.customLinkUrl || '#'} target={onSelect ? undefined : '_blank'} rel="noopener noreferrer" className="block relative w-full">
          <img
            src={slot.customImageUrl}
            alt={slot.customLabel || title}
            className="w-full h-auto max-h-48 object-cover"
            referrerPolicy="no-referrer"
          />
          <span className="absolute top-2 left-2 px-1.5 py-0.5 text-[10px] font-semibold bg-slate-900/70 text-white rounded">
            {badgeText}
          </span>
        </a>
      </div>
    );
  }

  if (!demoMode && !onSelect) return null;

  return (
    <div
      id={block?.advanced?.anchorId || undefined}
      onClick={(e) => {
        if (onSelect) {
          e.preventDefault();
          e.stopPropagation();
          onSelect();
        }
      }}
      style={{
        backgroundColor: customBg,
        paddingTop: padY || undefined,
        paddingBottom: padY || undefined,
      }}
      className={`rounded-xl bg-[#DDE2F3] dark:bg-[#0D2748] border border-[#CBD5E1]/70 dark:border-[#183E6B] px-4 ${
        padY ? '' : tall ? 'py-7' : 'py-3.5'
      } flex items-center gap-3 transition-all ${alignClass} ${selected ? 'ring-2 ring-[#0667FD]' : ''} ${
        onSelect ? 'cursor-pointer hover:border-[#0667FD]' : ''
      }`}
    >
      <span className="px-2 py-0.5 rounded bg-[#94A3B8] dark:bg-[#1E4775] text-white text-[10px] font-semibold shrink-0">
        {badgeText}
      </span>
      <div className="text-left">
        <div className="text-[12.5px] font-semibold text-[#1E293B] dark:text-slate-100 leading-tight">{title}</div>
        <div className="text-[11px] text-[#475569] dark:text-slate-400 leading-tight mt-0.5">{subtitle}</div>
      </div>
    </div>
  );
}

function getColumnSpanClass(_blk: HomeBlock, _defaultSpan: '7' | '5', _forceMobile: boolean, _forceTablet: boolean) {
  return 'flex flex-col min-w-0';
}

export interface HomePageRendererProps {
  layout: HomeLayoutDocument;
  settings: SiteSettings;
  announcements: AnnouncementRecord[];
  articles: ArticleRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  documents: DocumentRecord[];
  adSlots: AdSlotRecord[];
  adItems?: AdItemRecord[];
  editorMode?: boolean;
  viewportMode?: 'desktop' | 'tablet' | 'mobile';
  selectedBlockId?: string | null;
  onSelectBlock?: (blockId: string) => void;
  previewEnabled?: boolean;
  turnstileSiteKey?: string;
}

export function HomePageRenderer({
  layout,
  settings,
  announcements,
  articles,
  videos,
  albums,
  documents,
  adSlots,
  adItems = [],
  editorMode = false,
  viewportMode = 'desktop',
  selectedBlockId,
  onSelectBlock,
  previewEnabled = false,
  turnstileSiteKey,
}: HomePageRendererProps) {
  const { resolved } = useTheme();
  const isDark = resolved === 'dark';
  const [articleTabs, setArticleTabs] = useState<Record<string, 'latest' | 'trending' | 'views'>>({});
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [turnstileTokens, setTurnstileTokens] = useState<Record<string, string>>({});
  const [turnstileResetKeys, setTurnstileResetKeys] = useState<Record<string, number>>({});
  const [subStates, setSubStates] = useState<Record<string, { type: 'idle' | 'loading' | 'success' | 'error'; msg?: string }>>({});
  const [lightboxPhoto, setLightboxPhoto] = useState<{ imageUrl: string; title: string; altText: string; caption?: string; albumSlug?: string } | null>(null);

  const forceMobile = editorMode && viewportMode === 'mobile';
  const forceTablet = editorMode && viewportMode === 'tablet';

  const isVisibleInViewport = (b?: HomeBlock) => {
    if (!b || !b.visible) return false;
    if (editorMode) {
      if (viewportMode === 'mobile') return b.visibleMobile;
      if (viewportMode === 'tablet') return b.visibleTablet;
      return b.visibleDesktop;
    }
    return b.visibleDesktop || b.visibleTablet || b.visibleMobile;
  };

  const visClass = (b: HomeBlock, display: 'block' | 'grid' | 'flex' = 'block') =>
    editorMode ? '' : getBlockVisibilityClasses(b, display);

  const selectProps = (b?: HomeBlock) =>
    editorMode && b && onSelectBlock
      ? {
          onClick: (e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            onSelectBlock(b.id);
          },
          className: `cursor-pointer transition-shadow ${
            selectedBlockId === b.id ? 'ring-2 ring-[#0667FD] ring-offset-2 dark:ring-offset-[#02142B]' : 'hover:ring-1 hover:ring-[#0667FD]/50'
          }`,
        }
      : {};

  const orderedRows = buildOrderedHomeRows(layout.blocks);
  const topBlocks = orderedRows.map((r) => r.block).filter((b) => b.type === 'header' || b.type === 'ticker');
  const bottomBlocks = orderedRows.map((r) => r.block).filter((b) => b.type === 'footer');
  const mainRows = orderedRows.filter(
    (r) => r.block.type !== 'header' && r.block.type !== 'ticker' && r.block.type !== 'footer'
  );

  const featuredBlockRef =
    mainRows.find((r) => r.block.type === 'featured_article')?.block ||
    mainRows.flatMap((r) => r.children || []).find((b) => b.type === 'featured_article');
  const globalFeaturedSlug = (featuredBlockRef?.content?.articleSlug as string) || (featuredBlockRef?.content?.featuredArticleSlug as string);
  const globalFeaturedArticle =
    articles.find((a) => a.slug === globalFeaturedSlug) ||
    articles.find((a) => a.featured) ||
    articles[0];

  const catGridClass = forceMobile
    ? 'grid grid-cols-2 gap-3'
    : forceTablet
      ? 'grid grid-cols-3 gap-3'
      : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3';

  const galleryGridClass = forceMobile
    ? 'flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3 grid grid-cols-2 gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
    : 'flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

  const handleSubscribe = async (blockId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (editorMode) return;
    if (subStates[blockId]?.type === 'loading') return;
    const email = (emails[blockId] || '').trim();
    if (!email) return;
    setSubStates((prev) => ({ ...prev, [blockId]: { type: 'loading' } }));
    try {
      const res = await subscribeNewsletter({
        email,
        turnstileToken: turnstileTokens[blockId] || undefined,
      });
      setSubStates((prev) => ({ ...prev, [blockId]: { type: 'success', msg: res.message } }));
      setTurnstileTokens((prev) => ({ ...prev, [blockId]: '' }));
      setTurnstileResetKeys((prev) => ({ ...prev, [blockId]: (prev[blockId] || 0) + 1 }));
      if (res.status === 'created' || res.status === 'pending') {
        setEmails((prev) => ({ ...prev, [blockId]: '' }));
      }
    } catch (err) {
      setTurnstileTokens((prev) => ({ ...prev, [blockId]: '' }));
      setTurnstileResetKeys((prev) => ({ ...prev, [blockId]: (prev[blockId] || 0) + 1 }));
      setSubStates((prev) => ({
        ...prev,
        [blockId]: { type: 'error', msg: err instanceof Error ? err.message : 'Subscription failed' },
      }));
    }
  };

  const renderSingleBlock = (blk: HomeBlock, opts?: { inPairedColumn?: boolean; defaultSpan?: '7' | '5' }) => {
    if (!isVisibleInViewport(blk)) return null;
    const colClass = opts?.inPairedColumn
      ? getColumnSpanClass(blk, opts.defaultSpan || '7', forceMobile, forceTablet)
      : '';
    const usesFlexContainer =
      blk.type === 'featured_article' ||
      blk.type === 'about_me' ||
      blk.type === 'gallery_highlights' ||
      blk.type === 'documents_resources' ||
      (Boolean(opts?.inPairedColumn) && blk.type !== 'articles_feed' && blk.type !== 'popular_videos');
    const vCls = visClass(blk, usesFlexContainer ? 'flex' : 'block');
    const customCls = blk.advanced?.customClass || '';
    const sp = selectProps(blk);

    switch (blk.type) {
      case 'hero': {
        const bgImage = (blk.content?.backgroundImage as string) || '';
        const cropMode = (blk.content?.cropMode as string) || 'top';
        const fallbackCrop = cropMode === 'center' ? 'center center' : cropMode === 'bottom' ? 'center bottom' : 'center top';
        const heroImgStyle = buildResponsiveImageStyle(blk, fallbackCrop, editorMode, viewportMode);
        const overlayOpacity =
          blk.content?.overlayOpacity !== undefined && blk.content?.overlayOpacity !== ''
            ? Math.max(0, Math.min(0.95, Number(blk.content.overlayOpacity)))
            : 0.72;
        const primaryStyle: React.CSSProperties = {
          backgroundColor: (blk.content?.primaryCtaBg as string) || undefined,
          color: (blk.content?.primaryCtaColor as string) || undefined,
        };
        const secondaryStyle: React.CSSProperties = {
          backgroundColor: (blk.content?.secondaryCtaBg as string) || undefined,
          color: (blk.content?.secondaryCtaColor as string) || undefined,
        };
        return (
          <section
            key={blk.id}
            id={blk.advanced?.anchorId || 'hero'}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass} ${vCls} ${customCls} relative rounded-2xl overflow-hidden border border-[#DDE7F3] dark:border-[#123661] bg-gradient-to-br from-[#F4F8FD] via-[#EFF6FD] to-[#E5EFFB] dark:from-[#031B38] dark:via-[#042347] dark:to-[#021933] shadow-sm ${sp.className || ''}`}
          >
            {bgImage && (
              <>
                <img
                  src={bgImage}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  referrerPolicy="no-referrer"
                />
                <div
                  className="absolute inset-0 bg-[#EFF6FD] dark:bg-[#042347] pointer-events-none"
                  style={{ opacity: overlayOpacity }}
                />
              </>
            )}

            <svg
              viewBox="0 0 900 320"
              preserveAspectRatio="none"
              className="hidden sm:block absolute inset-0 w-full h-full pointer-events-none opacity-[0.09] dark:opacity-[0.16]"
              aria-hidden="true"
            >
              <path d="M0 320 L0 185 L120 120 L235 190 L380 85 L525 180 L670 115 L900 220 L900 320 Z" fill="#0667FD" />
              <path d="M0 320 L0 235 L165 170 L300 235 L470 140 L630 220 L900 175 L900 320 Z" fill="#38BDF8" />
            </svg>

            <div
              className={`relative grid grid-cols-1 ${
                forceMobile ? 'min-h-[300px]' : 'sm:grid-cols-12 items-center min-h-[300px] sm:min-h-[360px] lg:min-h-[385px]'
              }`}
            >
              <div className={`${forceMobile ? 'block' : 'sm:hidden'} relative h-48 w-full overflow-hidden`}>
                <img
                  src={(blk.content?.portraitImage as string) || '/assets/extracted/hero_right_scene.png'}
                  alt={(blk.content?.portraitAlt as string) || 'Salikram Timalsina'}
                  style={heroImgStyle}
                  fetchPriority="high"
                  decoding="async"
                  className="w-full h-full cms-focal-img"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#EFF6FD] dark:from-[#042347] to-transparent" />
              </div>

              {!forceMobile && (
                <div className="hidden sm:block absolute inset-y-0 right-0 w-[48%] md:w-[46%] lg:w-[44%] pointer-events-none overflow-hidden">
                  <img
                    src={(blk.content?.portraitImage as string) || '/assets/extracted/hero_right_scene.png'}
                    alt={(blk.content?.portraitAlt as string) || 'Salikram Timalsina'}
                    style={heroImgStyle}
                    fetchPriority="high"
                    decoding="async"
                    className="w-full h-full cms-focal-img"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-y-0 left-0 w-[22%] bg-gradient-to-r from-[#EFF6FD] via-[#EFF6FD]/65 to-transparent dark:from-[#042347] dark:via-[#042347]/65 dark:to-transparent" />
                </div>
              )}

              {(blk.content?.showWaves ?? true) && !forceMobile && (
                <svg
                  viewBox="0 0 800 110"
                  preserveAspectRatio="none"
                  className="hidden sm:block absolute bottom-0 right-0 w-[68%] h-[78px] pointer-events-none z-[5]"
                  aria-hidden="true"
                >
                  <path d="M80 110 C210 60, 340 85, 480 48 C610 15, 710 38, 800 5 L800 110 Z" fill="#38BDF8" fillOpacity="0.88" />
                  <path d="M190 110 C310 75, 430 92, 560 58 C670 30, 745 48, 800 24 L800 110 Z" fill="#0667FD" />
                </svg>
              )}

              <div className={`relative z-10 ${forceMobile ? 'px-5 py-5' : 'sm:col-span-7 px-6 sm:px-10 lg:px-12 py-7 sm:py-9'} space-y-3.5`}>
                <h1
                  className={`font-display font-extrabold ${
                    forceMobile ? 'text-[34px]' : 'text-[36px] sm:text-[48px] lg:text-[54px]'
                  } leading-[1.03] tracking-tight text-[#071A3A] dark:text-white`}
                >
                  {(blk.content?.firstName as string) || 'Salikram'}
                  <br />
                  {(blk.content?.lastName as string) || 'Timalsina'}
                </h1>
                <p className="text-[15px] sm:text-[17px] font-semibold italic text-[#0667FD] dark:text-[#38BDF8]">
                  {(blk.content?.quote as string) || '"Success is a series of small wins."'}
                </p>
                <p className="text-[13px] sm:text-[14px] leading-relaxed text-[#334155] dark:text-slate-200 max-w-[470px]">
                  {(blk.content?.description as string) || settings.bio}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={editorMode ? '#' : ((blk.content?.primaryCtaHref as string) || '/articles')}
                    onClick={(e) => {
                      if (editorMode) e.preventDefault();
                    }}
                    style={primaryStyle}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0667FD] hover:bg-[#0555D4] text-white text-[13px] font-semibold shadow-sm transition-colors whitespace-nowrap"
                  >
                    <span>{(blk.content?.primaryCtaLabel as string) || 'Explore Articles'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href={editorMode ? '#' : ((blk.content?.secondaryCtaHref as string) || '/about')}
                    onClick={(e) => {
                      if (editorMode) e.preventDefault();
                    }}
                    style={secondaryStyle}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white dark:bg-[#07264D] border border-[#CBD5E1] dark:border-[#1E497A] hover:border-[#0667FD] text-[#0F172A] dark:text-white text-[13px] font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>{(blk.content?.secondaryCtaLabel as string) || 'About Me'}</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        );
      }

      case 'ad_header':
      case 'ad_content':
      case 'ad_footer': {
        const slotKey =
          (blk.content?.slotKey as string) ||
          (blk.type === 'ad_header' ? 'header_banner' : blk.type === 'ad_content' ? 'homepage_content' : 'above_footer');
        return (
          <div key={blk.id} className={`${colClass} ${vCls} ${customCls}`}>
            <AdSlotBand
              slot={adSlots.find((s) => s.slotKey === slotKey)}
              block={blk}
              demoMode={settings.demoAdPlaceholders}
              tall={blk.type === 'ad_content'}
              selected={selectedBlockId === blk.id}
              onSelect={editorMode && onSelectBlock ? () => onSelectBlock(blk.id) : undefined}
              settings={settings}
              adSlots={adSlots}
              adItems={adItems}
              isPreviewOrAdmin={editorMode || previewEnabled}
            />
          </div>
        );
      }

      case 'categories': {
        const items = (blk.content?.items as Array<{
          id: string;
          name: string;
          subtitle: string;
          icon: string;
          color: string;
          tint: string;
          href: string;
        }>) || [];
        const showSubtitles = blk.content?.showSubtitles !== false;
        const cardLayout = (blk.content?.cardLayout as string) || 'grid-6';
        const effectiveCatGrid = forceMobile
          ? 'grid grid-cols-2 gap-3'
          : forceTablet
            ? 'grid grid-cols-3 gap-3'
            : cardLayout === 'grid-3'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'
              : catGridClass;
        return (
          <section
            key={blk.id}
            id={blk.advanced?.anchorId || 'categories'}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass} ${vCls} ${customCls} space-y-3 ${sp.className || ''}`}
          >
            <h2 className="font-display font-bold text-[18px] text-[#0F172A] dark:text-white">
              {(blk.content?.heading as string) || 'Explore by Category'}
            </h2>
            <div className={effectiveCatGrid}>
              {items.map((cat) => (
                <Link
                  key={cat.id}
                  href={editorMode ? '#' : cat.href}
                  onClick={(e) => {
                    if (editorMode) e.preventDefault();
                  }}
                  className={`group bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl ${
                    cardLayout === 'compact' ? 'p-2.5 flex-row text-left' : 'p-3.5 flex-col text-center'
                  } transition-all shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center gap-2`}
                >
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center transition-transform group-hover:scale-105 shrink-0" style={{ backgroundColor: cat.tint }}>
                    <CategoryIcon name={cat.icon} color={cat.color} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-tight truncate">{cat.name}</div>
                    {showSubtitles && cat.subtitle && (
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-tight">{cat.subtitle}</div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      }

      case 'featured_article': {
        const mode = (blk.content?.mode as string) || 'manual';
        const slugTarget = (blk.content?.articleSlug as string) || (blk.content?.featuredArticleSlug as string);
        const feat =
          mode === 'latest'
            ? articles[0]
            : articles.find((a) => a.slug === slugTarget) || globalFeaturedArticle;
        const emptyBehavior = (blk.content?.emptyBehavior as string) || 'hide';
        if (!feat) {
          if (emptyBehavior === 'message' || emptyBehavior === 'fallback' || editorMode) {
            return (
              <div
                key={blk.id}
                id={blk.advanced?.anchorId || undefined}
                {...sp}
                style={buildBlockStyle(blk, isDark)}
                className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
              >
                <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white mb-2.5">
                  {(blk.content?.heading as string) || 'Featured Article'}
                </h2>
                <div className="flex-1 bg-white dark:bg-[#041F3E] border border-dashed border-[#CBD5E1] dark:border-[#1E4775] rounded-xl p-5 flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
                  {(blk.content?.emptyMessage as string) || (editorMode ? 'Featured Article (hidden publicly until an article is published)' : 'No featured article published yet.')}
                </div>
              </div>
            );
          }
          return null;
        }
        const showBadge = blk.content?.showBadge !== false;
        const showImage = blk.content?.showImage !== false;
        const showExcerpt = blk.content?.showExcerpt !== false;
        const showDate = blk.content?.showDate !== false;
        const showReadingTime = blk.content?.showReadingTime !== false;
        const ctaLabel = (blk.content?.ctaLabel as string) || '';
        return (
          <div
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
          >
            <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white mb-2.5">
              {(blk.content?.heading as string) || 'Featured Article'}
            </h2>
            <Link
              href={editorMode ? '#' : `/articles/${feat.slug}`}
              onClick={(e) => {
                if (editorMode) e.preventDefault();
              }}
              className={`flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl p-3.5 flex ${
                forceMobile ? 'flex-col' : 'flex-col sm:flex-row'
              } gap-4 items-stretch shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors`}
            >
              {showImage && (
                <div className={`${forceMobile ? '' : 'sm:w-[44%]'} shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800`}>
                  <img
                    src={(blk.content?.imageOverride as string) || feat.coverImage}
                    alt={feat.title}
                    style={buildResponsiveImageStyle(blk, 'center center', editorMode, viewportMode)}
                    loading="lazy"
                    decoding="async"
                    className={`w-full ${forceMobile ? 'h-40' : 'h-36 sm:h-full'} cms-focal-img`}
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}
              <div className="flex-1 flex flex-col justify-between py-0.5">
                <div>
                  {showBadge && (
                    <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FEF3C7] text-[#D97706] dark:bg-amber-950/60 dark:text-amber-300">
                      {(blk.content?.badgeOverride as string) || feat.category}
                    </span>
                  )}
                  <h3 className={`font-display font-bold text-[16px] leading-snug text-[#0F172A] dark:text-white ${showBadge ? 'mt-2' : ''}`}>
                    {(blk.content?.titleOverride as string) || feat.title}
                  </h3>
                  {showExcerpt && (
                    <p className="text-[12px] text-[#64748B] dark:text-slate-300 mt-1.5 line-clamp-2 leading-relaxed">
                      {(blk.content?.excerptOverride as string) || feat.excerpt}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-3 text-[11.5px] text-[#64748B] dark:text-slate-400">
                  <div className="flex items-center gap-2 tabular-nums">
                    {showDate && (
                      <>
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        <span>{feat.publishedAt}</span>
                      </>
                    )}
                    {showDate && showReadingTime && <span aria-hidden="true">·</span>}
                    {showReadingTime && <span>{feat.readingTime}</span>}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[#0667FD] dark:text-[#38BDF8] font-semibold">
                    {ctaLabel && <span className="text-[11.5px]">{ctaLabel}</span>}
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>
          </div>
        );
      }

      case 'about_me':
        return (
          <div
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
          >
            <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white mb-2.5">
              {(blk.content?.heading as string) || 'About Me'}
            </h2>
            <div className="flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 flex items-center gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <img
                src={(blk.content?.portraitImage as string) || '/assets/extracted/about_portrait.png'}
                alt="Salikram Timalsina"
                style={buildResponsiveImageStyle(blk, 'center top', editorMode, viewportMode)}
                loading="lazy"
                decoding="async"
                className="w-24 h-28 rounded-xl cms-focal-img shrink-0 border border-[#E2E8F0] dark:border-[#183E6B]"
                referrerPolicy="no-referrer"
              />
              <div className="flex-1 space-y-3">
                <p className="text-[12px] leading-relaxed text-[#334155] dark:text-slate-300">
                  {(blk.content?.bio as string) ||
                    'Welcome to my personal website. Here I share my thoughts, ideas, photography, videos and useful resources that inspire a positive and productive life.'}
                </p>
                <Link
                  href={editorMode ? '#' : ((blk.content?.ctaHref as string) || '/about')}
                  onClick={(e) => {
                    if (editorMode) e.preventDefault();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] hover:border-[#0667FD] text-[12px] font-semibold text-[#0667FD] dark:text-[#38BDF8] transition-colors"
                >
                  <span>{(blk.content?.ctaLabel as string) || 'Read More'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        );

      case 'articles_feed': {
        const enabledTabs = [
          blk.content?.enableTab1 !== false
            ? ({ id: 'latest', label: (blk.content?.tab1Label as string) || 'Latest Articles' } as const)
            : null,
          blk.content?.enableTab2 !== false
            ? ({ id: 'trending', label: (blk.content?.tab2Label as string) || 'Trending' } as const)
            : null,
          blk.content?.enableTab3 !== false
            ? ({ id: 'views', label: (blk.content?.tab3Label as string) || 'Most Viewed' } as const)
            : null,
        ].filter((t): t is { id: 'latest' | 'trending' | 'views'; label: string } => Boolean(t));

        const fallbackTab = enabledTabs[0]?.id || 'latest';
        const currentTab = enabledTabs.some((t) => t.id === articleTabs[blk.id]) ? articleTabs[blk.id] : fallbackTab;
        const limit = Number(blk.content?.maxItems) > 0 ? Number(blk.content?.maxItems) : 3;
        const excludeFeatured = blk.content?.excludeFeatured !== false;
        const manualSlugs = Array.isArray(blk.content?.selectedArticleSlugs)
          ? (blk.content.selectedArticleSlugs as string[])
          : [];

        const feedList = (() => {
          if (manualSlugs.length > 0) {
            const matched = manualSlugs
              .map((s) => articles.find((a) => a.slug === s))
              .filter((x): x is ArticleRecord => Boolean(x));
            if (matched.length > 0) return matched.slice(0, limit);
          }
          const nonFeatured = excludeFeatured ? articles.filter((a) => a.id !== globalFeaturedArticle?.id) : articles;
          const base = nonFeatured.length > 0 ? nonFeatured : articles;
          if (currentTab === 'views') {
            return [...base].sort((a, b) => b.views - a.views).slice(0, limit);
          }
          if (currentTab === 'trending') {
            return [...base]
              .sort((a, b) => {
                const scoreA = (a.featured ? 4000 : 0) + a.views * 0.45 + (Date.parse(a.publishedAt || '') || 0) / 1e8;
                const scoreB = (b.featured ? 4000 : 0) + b.views * 0.45 + (Date.parse(b.publishedAt || '') || 0) / 1e8;
                return scoreB - scoreA;
              })
              .slice(0, limit);
          }
          return [...base].sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0)).slice(0, limit);
        })();

        const emptyBehavior = (blk.content?.emptyBehavior as string) || 'hide';
        if (feedList.length === 0) {
          if (emptyBehavior === 'hide' && !editorMode) return null;
          return (
            <div
              key={blk.id}
              id={blk.advanced?.anchorId || undefined}
              {...sp}
              style={buildBlockStyle(blk, isDark)}
              className={`${colClass ? colClass.replace('flex flex-col', 'space-y-2.5') : 'space-y-2.5'} ${vCls} ${customCls} ${sp.className || ''}`}
            >
              <div className="bg-white dark:bg-[#041F3E] border border-dashed border-[#CBD5E1] dark:border-[#1E4775] rounded-xl p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {(blk.content?.emptyMessage as string) || (editorMode ? 'Articles Feed (hidden publicly until articles are published)' : 'No articles published yet.')}
              </div>
            </div>
          );
        }

        const cardLayout = (blk.content?.cardLayout as string) || 'list';
        const showThumb = blk.content?.showThumbnail !== false;
        const showCat = blk.content?.showCategoryBadge === true;
        const showDate = blk.content?.showDate !== false;
        const showReadingTime = blk.content?.showReadingTime !== false;
        const showExcerpt = blk.content?.showExcerpt === true;

        return (
          <div
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass ? colClass.replace('flex flex-col', 'space-y-2.5') : 'space-y-2.5'} ${vCls} ${customCls} ${sp.className || ''}`}
          >
            {enabledTabs.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Article feeds">
                {enabledTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={currentTab === tab.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setArticleTabs((prev) => ({ ...prev, [blk.id]: tab.id }));
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors whitespace-nowrap ${
                      currentTab === tab.id
                        ? 'bg-[#0667FD] text-white shadow-sm'
                        : 'bg-white dark:bg-[#041F3E] text-[#475569] dark:text-slate-300 border border-[#E2E8F0] dark:border-[#123661] hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            <div className={cardLayout === 'grid' && !forceMobile ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : 'space-y-2.5'}>
              {feedList.map((art) => (
                <Link
                  key={art.id}
                  href={editorMode ? '#' : `/articles/${art.slug}`}
                  onClick={(e) => {
                    if (editorMode) e.preventDefault();
                  }}
                  className={`flex ${cardLayout === 'grid' ? 'flex-col items-stretch' : 'items-center'} gap-3.5 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl p-2.5 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]`}
                >
                  {showThumb && (
                    <img
                      src={art.coverImage}
                      alt={art.title}
                      loading="lazy"
                      decoding="async"
                      className={`${cardLayout === 'grid' ? 'w-full h-28' : 'w-24 h-14'} rounded-lg object-cover shrink-0 bg-slate-100`}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    {showCat && (
                      <span className="inline-block px-1.5 py-0.5 mb-1 rounded text-[10px] font-semibold bg-blue-50 text-[#0667FD] dark:bg-sky-950/60 dark:text-sky-300">
                        {art.category}
                      </span>
                    )}
                    <h3 className="font-display font-bold text-[14px] text-[#0F172A] dark:text-white truncate">{art.title}</h3>
                    {showExcerpt && (
                      <p className="text-[11.5px] text-[#64748B] dark:text-slate-300 line-clamp-2 mt-0.5">{art.excerpt}</p>
                    )}
                    {(showDate || showReadingTime) && (
                      <div className="flex items-center gap-2 text-[11.5px] text-[#64748B] dark:text-slate-400 mt-1 tabular-nums">
                        {showDate && (
                          <>
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{art.publishedAt}</span>
                          </>
                        )}
                        {showDate && showReadingTime && <span aria-hidden="true">·</span>}
                        {showReadingTime && <span>{art.readingTime}</span>}
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      }

      case 'popular_videos': {
        const limit = Number(blk.content?.maxItems) > 0 ? Number(blk.content?.maxItems) : 2;
        const sortMode = (blk.content?.sortMode as string) || 'default';
        const selectedSlugs = Array.isArray(blk.content?.selectedVideoSlugs)
          ? (blk.content.selectedVideoSlugs as string[])
          : [];
        const sortedPool =
          sortMode === 'views'
            ? [...videos].sort((a, b) => b.views - a.views)
            : sortMode === 'latest'
              ? [...videos].sort((a, b) => (Date.parse(b.publishedAt || '') || 0) - (Date.parse(a.publishedAt || '') || 0))
              : videos;
        const list =
          selectedSlugs.length > 0
            ? selectedSlugs
                .map((s) => videos.find((v) => v.slug === s))
                .filter((x): x is VideoRecord => Boolean(x))
                .slice(0, limit)
            : sortedPool.slice(0, limit);

        const emptyBehavior = (blk.content?.emptyBehavior as string) || 'hide';
        if (list.length === 0) {
          if (emptyBehavior === 'hide' && !editorMode) return null;
          return (
            <div
              key={blk.id}
              id={blk.advanced?.anchorId || undefined}
              {...sp}
              style={buildBlockStyle(blk, isDark)}
              className={`${colClass ? colClass.replace('flex flex-col', 'space-y-2.5') : 'space-y-2.5'} ${vCls} ${customCls} ${sp.className || ''}`}
            >
              <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white pt-1">
                {(blk.content?.heading as string) || 'Popular Videos'}
              </h2>
              <div className="bg-white dark:bg-[#041F3E] border border-dashed border-[#CBD5E1] dark:border-[#1E4775] rounded-xl p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {(blk.content?.emptyMessage as string) || (editorMode ? 'Popular Videos (hidden publicly until videos are published)' : 'No videos published yet.')}
              </div>
            </div>
          );
        }

        const showDuration = blk.content?.showDuration !== false;
        const showViews = blk.content?.showViews !== false;
        const showDate = blk.content?.showDate !== false;
        const cardLayout = (blk.content?.cardLayout as string) || 'list';

        return (
          <div
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass ? colClass.replace('flex flex-col', 'space-y-2.5') : 'space-y-2.5'} ${vCls} ${customCls} ${sp.className || ''}`}
          >
            <div className="flex items-center justify-between pt-1">
              <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white">
                {(blk.content?.heading as string) || 'Popular Videos'}
              </h2>
            </div>
            <div className={cardLayout === 'grid' && !forceMobile ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : 'space-y-2.5'}>
              {list.map((vid) => (
                <Link
                  key={vid.id}
                  href={editorMode ? '#' : `/videos/${vid.slug}`}
                  onClick={(e) => {
                    if (editorMode) e.preventDefault();
                  }}
                  className={`flex ${cardLayout === 'grid' ? 'flex-col items-stretch' : 'items-center'} gap-3.5 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#0667FD] rounded-xl p-2.5 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]`}
                >
                  <div className={`relative ${cardLayout === 'grid' ? 'w-full h-32' : 'w-32 h-[72px]'} rounded-lg overflow-hidden shrink-0 bg-slate-900`}>
                    <img
                      src={vid.thumbnailUrl}
                      alt={vid.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover opacity-90"
                      referrerPolicy="no-referrer"
                    />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="w-8 h-8 rounded-full bg-slate-950/75 border-2 border-white/90 text-white flex items-center justify-center">
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      </span>
                    </span>
                    {showDuration && (
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-mono tabular-nums">
                        {vid.duration}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display font-bold text-[14px] text-[#0F172A] dark:text-white truncate">{vid.title}</h3>
                    {(showViews || showDate) && (
                      <div className="flex items-center gap-1.5 text-[11.5px] text-[#64748B] dark:text-slate-400 mt-1 tabular-nums">
                        {showViews && (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>{vid.views >= 1000 ? `${(vid.views / 1000).toFixed(1)}K` : vid.views} views</span>
                          </>
                        )}
                        {showViews && showDate && <span aria-hidden="true">·</span>}
                        {showDate && <span>{vid.publishedAt}</span>}
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      }

      case 'gallery_highlights': {
        const limit = Number(blk.content?.maxItems) > 0 ? Number(blk.content?.maxItems) : 4;
        const selectionMode = (blk.content?.selectionMode as string) || 'all';
        const selectedAlbumSlug = (blk.content?.selectedAlbumSlug as string) || '';
        const selectedPhotoIds = Array.isArray(blk.content?.selectedPhotoIds)
          ? (blk.content.selectedPhotoIds as string[])
          : [];
        const allPool = albums.flatMap((al) => (al.photos || []).map((ph) => ({ ...ph, albumSlug: al.slug })));
        const albumFiltered =
          selectionMode === 'album' && selectedAlbumSlug
            ? (albums.find((a) => a.slug === selectedAlbumSlug)?.photos || []).map((ph) => ({ ...ph, albumSlug: selectedAlbumSlug }))
            : allPool;
        const photos =
          selectionMode === 'manual' || selectedPhotoIds.length > 0
            ? selectedPhotoIds
                .map((id) => allPool.find((p) => p.id === id))
                .filter((x): x is (typeof allPool)[number] => Boolean(x))
                .slice(0, limit)
            : (albumFiltered.length > 0 || (blk.content?.emptyBehavior as string) !== 'fallback' ? albumFiltered : allPool).slice(0, limit);

        const emptyBehavior = (blk.content?.emptyBehavior as string) || 'hide';
        if (photos.length === 0) {
          if (emptyBehavior === 'hide' && !editorMode) return null;
          return (
            <div
              key={blk.id}
              id={blk.advanced?.anchorId || undefined}
              {...sp}
              style={buildBlockStyle(blk, isDark)}
              className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
            >
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white">
                  {(blk.content?.heading as string) || 'Gallery Highlights'}
                </h2>
              </div>
              <div className="flex-1 bg-white dark:bg-[#041F3E] border border-dashed border-[#CBD5E1] dark:border-[#1E4775] rounded-xl p-5 flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
                {(blk.content?.emptyMessage as string) || (editorMode ? 'Gallery Highlights (hidden publicly until photos are published)' : 'No gallery photos published yet.')}
              </div>
            </div>
          );
        }

        const thumbSize = (blk.content?.thumbSize as string) || 'md';
        const effectiveGalleryGrid = forceMobile
          ? 'flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3 grid grid-cols-2 gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
          : thumbSize === 'lg'
            ? 'flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3 grid grid-cols-2 gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
            : galleryGridClass;
        const enableLightbox = blk.content?.enableLightbox !== false;
        const showCaptions = blk.content?.showCaptions === true;

        return (
          <div
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white">
                {(blk.content?.heading as string) || 'Gallery Highlights'}
              </h2>
              <Link
                href={editorMode ? '#' : ((blk.content?.ctaHref as string) || '/gallery')}
                onClick={(e) => {
                  if (editorMode) e.preventDefault();
                }}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
              >
                <span>{(blk.content?.ctaLabel as string) || 'View Gallery'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className={effectiveGalleryGrid}>
              {photos.map((ph) =>
                enableLightbox && !editorMode ? (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => setLightboxPhoto(ph)}
                    className="rounded-lg overflow-hidden aspect-[4/3] bg-slate-100 dark:bg-slate-800 group relative text-left"
                  >
                    <img
                      src={ph.imageUrl}
                      alt={ph.altText}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      referrerPolicy="no-referrer"
                    />
                    {showCaptions && ph.title && (
                      <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 text-white text-[10px] px-2 py-1 truncate">
                        {ph.title}
                      </span>
                    )}
                  </button>
                ) : (
                  <Link
                    key={ph.id}
                    href={editorMode ? '#' : `/gallery/${ph.albumSlug || 'nature-photography-collection'}`}
                    onClick={(e) => {
                      if (editorMode) e.preventDefault();
                    }}
                    className="rounded-lg overflow-hidden aspect-[4/3] bg-slate-100 dark:bg-slate-800 group relative"
                  >
                    <img
                      src={ph.imageUrl}
                      alt={ph.altText}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      referrerPolicy="no-referrer"
                    />
                    {showCaptions && ph.title && (
                      <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 text-white text-[10px] px-2 py-1 truncate">
                        {ph.title}
                      </span>
                    )}
                  </Link>
                )
              )}
            </div>
          </div>
        );
      }

      case 'documents_resources': {
        const limit = Number(blk.content?.maxItems) > 0 ? Number(blk.content?.maxItems) : 3;
        const selectedSlugs = Array.isArray(blk.content?.selectedDocumentSlugs)
          ? (blk.content.selectedDocumentSlugs as string[])
          : [];
        const list =
          selectedSlugs.length > 0
            ? selectedSlugs
                .map((s) => documents.find((d) => d.slug === s))
                .filter((x): x is DocumentRecord => Boolean(x))
                .slice(0, limit)
            : documents.slice(0, limit);

        const emptyBehavior = (blk.content?.emptyBehavior as string) || 'hide';
        if (list.length === 0) {
          if (emptyBehavior === 'hide' && !editorMode) return null;
          return (
            <div
              key={blk.id}
              id={blk.advanced?.anchorId || undefined}
              {...sp}
              style={buildBlockStyle(blk, isDark)}
              className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
            >
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white">
                  {(blk.content?.heading as string) || 'Documents & Resources'}
                </h2>
              </div>
              <div className="flex-1 bg-white dark:bg-[#041F3E] border border-dashed border-[#CBD5E1] dark:border-[#1E4775] rounded-xl p-5 flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
                {(blk.content?.emptyMessage as string) || (editorMode ? 'Documents & Resources (hidden publicly until files are published)' : 'No documents published yet.')}
              </div>
            </div>
          );
        }

        const showFileType = blk.content?.showFileType !== false;
        const showFileSize = blk.content?.showFileSize !== false;
        const showDownloadIcon = blk.content?.showDownloadIcon !== false;
        const showDownloadsCount = blk.content?.showDownloadsCount === true;

        return (
          <div
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass || 'flex flex-col'} ${vCls} ${customCls} ${sp.className || ''}`}
          >
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white">
                {(blk.content?.heading as string) || 'Documents & Resources'}
              </h2>
              <Link
                href={editorMode ? '#' : ((blk.content?.ctaHref as string) || '/documents')}
                onClick={(e) => {
                  if (editorMode) e.preventDefault();
                }}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline whitespace-nowrap"
              >
                <span>{(blk.content?.ctaLabel as string) || 'View All'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="flex-1 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#123661] shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              {list.map((doc) => (
                <div key={doc.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  {showFileType && <FileTypeBadge fileType={doc.fileType} />}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={editorMode ? '#' : `/documents/${doc.slug}`}
                      onClick={(e) => {
                        if (editorMode) e.preventDefault();
                      }}
                      className="text-[13px] font-semibold text-[#0F172A] dark:text-white hover:text-[#0667FD] dark:hover:text-[#38BDF8] truncate block"
                    >
                      {doc.title}
                    </Link>
                    {(showFileType || showFileSize || showDownloadsCount) && (
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                        {showFileType ? doc.fileType : ''}
                        {showFileType && showFileSize ? ` (${doc.fileSize})` : showFileSize ? doc.fileSize : ''}
                        {showDownloadsCount ? ` · ${doc.downloads} downloads` : ''}
                      </div>
                    )}
                  </div>
                  {showDownloadIcon && doc.allowDownload && (
                    <a
                      href={editorMode ? '#' : `/api/documents/${doc.slug}/download`}
                      download={doc.fileName}
                      onClick={(e) => {
                        if (editorMode) e.preventDefault();
                      }}
                      aria-label={`Download ${doc.title}`}
                      className="p-2 rounded-lg text-[#0667FD] dark:text-[#38BDF8] hover:bg-blue-50 dark:hover:bg-[#0A2B54] transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      }

      case 'newsletter': {
        const curState = subStates[blk.id] || { type: 'idle' };
        return (
          <section
            key={blk.id}
            id={blk.advanced?.anchorId || 'newsletter'}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass} ${vCls} ${customCls} bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${sp.className || ''}`}
          >
            <div
              className={`flex ${
                forceMobile || forceTablet
                  ? 'flex-col gap-4'
                  : 'flex-col md:flex-row md:items-center justify-between gap-4'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] dark:bg-[#0A2C56] text-[#0667FD] dark:text-[#38BDF8] flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-[15.5px] text-[#0F172A] dark:text-white">
                    {(blk.content?.heading as string) || 'Subscribe to Newsletter'}
                  </h2>
                  <p className="text-[12px] text-[#64748B] dark:text-slate-300">
                    {(blk.content?.description as string) ||
                      'Get the latest articles, videos and updates directly in your inbox.'}
                  </p>
                </div>
              </div>

              {curState.type === 'success' ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-4 py-2.5">
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 flex-1">{curState.msg}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubStates((prev) => ({ ...prev, [blk.id]: { type: 'idle' } }));
                      setTurnstileTokens((prev) => ({ ...prev, [blk.id]: '' }));
                      setTurnstileResetKeys((prev) => ({ ...prev, [blk.id]: (prev[blk.id] || 0) + 1 }));
                    }}
                    className="text-xs font-semibold text-[#0667FD] dark:text-[#38BDF8] hover:underline whitespace-nowrap text-left sm:text-right"
                  >
                    Subscribe Another Email
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => handleSubscribe(blk.id, e)}
                  className={`flex flex-col gap-2 ${forceMobile ? '' : 'md:min-w-[390px]'}`}
                >
                  <div className={`flex ${forceMobile ? 'flex-col' : 'flex-col sm:flex-row items-stretch sm:items-center'} gap-2`}>
                    <input
                      type="email"
                      required
                      value={emails[blk.id] || ''}
                      onChange={(e) => setEmails((prev) => ({ ...prev, [blk.id]: e.target.value }))}
                      placeholder={(blk.content?.placeholder as string) || 'Enter your email address'}
                      aria-label="Email address for newsletter"
                      className="flex-1 px-3.5 py-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B] text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0667FD]"
                    />
                    <button
                      type="submit"
                      disabled={curState.type === 'loading'}
                      style={{
                        backgroundColor: (blk.content?.buttonBg as string) || undefined,
                        color: (blk.content?.buttonColor as string) || undefined,
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0667FD] hover:bg-[#0555D4] disabled:opacity-60 text-white text-[13px] font-semibold transition-colors whitespace-nowrap"
                    >
                      <span>{curState.type === 'loading' ? 'Subscribing...' : ((blk.content?.buttonLabel as string) || 'Subscribe')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {!editorMode && turnstileSiteKey && (
                    <TurnstileWidget
                      action="newsletter"
                      siteKey={turnstileSiteKey}
                      theme={isDark ? 'dark' : 'light'}
                      resetKey={turnstileResetKeys[blk.id] || 0}
                      onVerify={(tok: string) => setTurnstileTokens((prev) => ({ ...prev, [blk.id]: tok }))}
                    />
                  )}
                </form>
              )}
            </div>
            {curState.type === 'error' && curState.msg && (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {curState.msg}
              </p>
            )}
          </section>
        );
      }

      case 'custom_section': {
        const elementKind = ((blk.content?.elementKind as string) || 'callout').toLowerCase();
        const heading = (blk.content?.heading as string) || (blk.label as string) || 'Custom Section';
        const body = (blk.content?.body as string) || (blk.content?.description as string) || '';
        const buttonLabel = (blk.content?.buttonLabel as string) || '';
        const buttonHref = (blk.content?.buttonHref as string) || '/contact';
        if (elementKind === 'spacer') {
          return (
            <div
              key={blk.id}
              id={blk.advanced?.anchorId || undefined}
              {...sp}
              style={{ height: (blk.content?.height as string) || '32px', ...buildBlockStyle(blk, isDark) }}
              className={`${colClass} ${vCls} ${customCls} ${sp.className || ''}`}
              aria-hidden={!editorMode}
            >
              {editorMode && (
                <div className="h-full border border-dashed border-sky-300 dark:border-sky-700 rounded-lg flex items-center justify-center text-[11px] text-slate-400">
                  Spacer ({(blk.content?.height as string) || '32px'})
                </div>
              )}
            </div>
          );
        }
        return (
          <section
            key={blk.id}
            id={blk.advanced?.anchorId || undefined}
            {...sp}
            style={buildBlockStyle(blk, isDark)}
            className={`${colClass} ${vCls} ${customCls} bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${sp.className || ''}`}
          >
            {elementKind === 'quote' ? (
              <blockquote className="border-l-4 border-[#0667FD] pl-4 py-1 space-y-1">
                <p className="text-[15px] italic font-medium text-[#0F172A] dark:text-white">&ldquo;{body || heading}&rdquo;</p>
                {heading && body && <footer className="text-xs text-[#64748B] dark:text-slate-400">— {heading}</footer>}
              </blockquote>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  {elementKind === 'callout' && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#0667FD] dark:text-[#38BDF8]">
                      <Sparkles className="w-3 h-3" /> Highlight
                    </span>
                  )}
                  <h2 className="font-display font-bold text-[17px] text-[#0F172A] dark:text-white">{heading}</h2>
                  {body && <p className="text-[13px] text-[#475569] dark:text-slate-300 leading-relaxed">{body}</p>}
                </div>
                {buttonLabel && (
                  <Link
                    href={editorMode ? '#' : buttonHref}
                    onClick={(e) => {
                      if (editorMode) e.preventDefault();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0667FD] hover:bg-[#0555D4] text-white text-xs font-semibold shrink-0"
                  >
                    <span>{buttonLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}
          </section>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#02162E] text-[#0F172A] dark:text-white transition-colors">
      {!editorMode && (
        <PublicNoticeBannerSlot announcements={announcements} placement="banner_above_header" currentPath="/" />
      )}
      {topBlocks.map((blk) => {
        if (!isVisibleInViewport(blk)) return null;
        if (blk.type === 'header') {
          return (
            <React.Fragment key={blk.id}>
              <PublicHeader
                settings={settings}
                previewMode={editorMode}
                viewportMode={editorMode ? viewportMode : undefined}
                isSelected={selectedBlockId === blk.id}
                onSelectInEditor={editorMode && onSelectBlock ? () => onSelectBlock(blk.id) : undefined}
              />
              {!editorMode && (
                <PublicNoticeBannerSlot announcements={announcements} placement="banner_below_header" currentPath="/" />
              )}
            </React.Fragment>
          );
        }
        if (blk.type === 'ticker' && settings.showTicker) {
          return (
            <React.Fragment key={blk.id}>
              <LatestUpdatesStrip
                announcements={announcements}
                tickerConfig={settings.tickerConfig}
                pillLabel={(blk.content?.pillLabel as string) || settings.tickerConfig?.pillLabel || 'Latest Updates'}
                separator={(blk.content?.separator as string) || settings.tickerConfig?.separator || '◆'}
                previewMode={editorMode}
                isSelected={selectedBlockId === blk.id}
                onSelectInEditor={editorMode && onSelectBlock ? () => onSelectBlock(blk.id) : undefined}
              />
              {!editorMode && (
                <PublicNoticeBannerSlot announcements={announcements} placement="banner_below_ticker" currentPath="/" />
              )}
            </React.Fragment>
          );
        }
        return null;
      })}

      <main className="flex-1 w-full max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 pb-6 space-y-5">
        {mainRows.map((row) => {
          const rowBlk = row.block;
          if (!isVisibleInViewport(rowBlk)) return null;

          if (rowBlk.type === 'paired_row_1' || rowBlk.type === 'paired_row_2' || rowBlk.type === 'paired_row_3') {
            const visibleChildren = (row.children || []).filter((c) => isVisibleInViewport(c));
            if (visibleChildren.length === 0) return null;
            const renderedChildren = visibleChildren
              .map((child, idx) =>
                renderSingleBlock(child, {
                  inPairedColumn: visibleChildren.length > 1,
                  defaultSpan: idx % 2 === 0 ? '7' : '5',
                })
              )
              .filter(Boolean);
            if (renderedChildren.length === 0) return null;

            const gridLayout = computePairedGridLayout(
              rowBlk,
              renderedChildren.length,
              forceMobile || forceTablet
            );
            const rowStyle: React.CSSProperties & { '--paired-cols'?: string } = {
              ...buildBlockStyle(rowBlk, isDark),
              ...(gridLayout.gridTemplateColumns ? { '--paired-cols': gridLayout.gridTemplateColumns } : {}),
            };
            const pairedClass =
              gridLayout.mode === 'paired'
                ? 'grid grid-cols-1 lg:[grid-template-columns:var(--paired-cols)] gap-4 items-stretch'
                : 'grid grid-cols-1 gap-4 items-stretch';

            return (
              <section
                key={rowBlk.id}
                id={rowBlk.advanced?.anchorId || undefined}
                style={rowStyle}
                className={`${pairedClass} ${visClass(rowBlk, 'grid')} ${rowBlk.advanced?.customClass || ''}`}
              >
                {renderedChildren}
              </section>
            );
          }

          return renderSingleBlock(rowBlk);
        })}
      </main>

      {!editorMode && (
        <PublicNoticeBannerSlot announcements={announcements} placement="banner_above_footer" currentPath="/" />
      )}
      {bottomBlocks.map((blk) => {
        if (!isVisibleInViewport(blk)) return null;
        return (
          <PublicFooter
            key={blk.id}
            settings={settings}
            previewMode={editorMode}
            previewEnabled={previewEnabled}
            viewportMode={editorMode ? viewportMode : undefined}
            isSelected={selectedBlockId === blk.id}
            onSelectInEditor={editorMode && onSelectBlock ? () => onSelectBlock(blk.id) : undefined}
          />
        );
      })}
      {!editorMode && <PublicPopupAnnouncement config={settings.popupConfig} />}

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="max-w-3xl w-full bg-white dark:bg-[#041F3E] rounded-2xl overflow-hidden border border-slate-700/60 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-[#123661]">
              <div>
                <h3 className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{lightboxPhoto.title}</h3>
                {lightboxPhoto.caption && <p className="text-xs text-slate-500 dark:text-slate-400">{lightboxPhoto.caption}</p>}
              </div>
              <div className="flex items-center gap-2">
                {lightboxPhoto.albumSlug && (
                  <Link
                    href={`/gallery/${lightboxPhoto.albumSlug}`}
                    onClick={() => setLightboxPhoto(null)}
                    className="px-2.5 py-1 rounded-lg bg-[#0667FD] text-white text-xs font-semibold"
                  >
                    Open Album
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#07264D]"
                  aria-label="Close lightbox"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh]">
              <img
                src={lightboxPhoto.imageUrl}
                alt={lightboxPhoto.altText}
                className="max-h-[75vh] w-auto object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
