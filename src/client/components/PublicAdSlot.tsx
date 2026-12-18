import React, { useEffect, useRef, useState } from 'react';
import { resolvePlacementRenderState } from '../../shared/adsLogic';
import type { AdPlacementPageGroup, ArticleRecord } from '../../shared/types';
import { trackPublicAdEvent, type PublicBootstrapData } from '../api';

function detectViewportDevice(): 'desktop' | 'tablet' | 'mobile' {
  if (typeof window === 'undefined') return 'desktop';
  if (window.innerWidth < 640) return 'mobile';
  if (window.innerWidth < 1024) return 'tablet';
  return 'desktop';
}

export function PublicAdSlot({
  placementKey,
  pageGroup,
  data,
  article,
  preferredAdId,
  customLabel,
  alignOverride,
  tall = false,
  isPreviewOrAdmin = false,
  className = '',
}: {
  placementKey: string;
  pageGroup: AdPlacementPageGroup;
  data: Pick<PublicBootstrapData, 'settings' | 'adSlots' | 'adItems'>;
  article?: ArticleRecord | null;
  preferredAdId?: string;
  customLabel?: string;
  alignOverride?: 'left' | 'center' | 'right';
  tall?: boolean;
  isPreviewOrAdmin?: boolean;
  className?: string;
}) {
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>(detectViewportDevice);
  const impressionKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const onResize = () => setDevice(detectViewportDevice());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const resolved = resolvePlacementRenderState({
    placementKey,
    pageGroup,
    device,
    siteSettings: data.settings,
    adSlots: data.adSlots || [],
    adItems: data.adItems || [],
    article,
    preferredAdId,
    isPreviewOrAdmin: isPreviewOrAdmin || Boolean(data.settings.adsConfig?.adsense?.disableInAdminAndPreview && isPreviewOrAdmin),
  });

  useEffect(() => {
    if (!resolved.shouldRender) return;
    if (isPreviewOrAdmin) return;
    if (resolved.renderMode === 'placeholder') return;
    const adId = resolved.adItem?.id || '';
    const key = `${placementKey}::${adId}`;
    if (impressionKeyRef.current === key) return;
    impressionKeyRef.current = key;
    trackPublicAdEvent(
      placementKey,
      'impression',
      typeof window !== 'undefined' ? window.location.pathname : '/',
      adId || undefined
    );
  }, [resolved, placementKey, isPreviewOrAdmin]);

  if (!resolved.shouldRender) return null;

  const displayLabel = customLabel || resolved.label;
  const align = alignOverride || resolved.placement.alignment || 'center';
  const alignWrap =
    align === 'left' ? 'items-start text-left' : align === 'right' ? 'items-end text-right' : 'items-center text-center';
  const borderRadius = resolved.placement.borderRadius || '12px';

  // Safe Google AdSense slot (strictly suppressed in admin/editor/dev preview)
  if (resolved.renderMode === 'adsense') {
    const pubId = data.settings.adsConfig?.adsense?.publisherId;
    if (!pubId || !resolved.adsenseSlotId || isPreviewOrAdmin) return null;
    return (
      <aside aria-label={displayLabel || 'Advertisement'} className={`flex flex-col ${alignWrap} my-4 ${className}`}>
        {displayLabel && (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            {displayLabel}
          </span>
        )}
        <div
          style={{ maxWidth: resolved.placement.maxWidth || '100%', borderRadius }}
          className="w-full overflow-hidden border border-[#E2E8F0] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03162D] p-2"
        >
          <ins
            className="adsbygoogle block"
            style={{ display: 'block' }}
            data-ad-client={pubId}
            data-ad-slot={resolved.adsenseSlotId}
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        </div>
      </aside>
    );
  }

  // Custom Creative (AdItemRecord or Legacy AdSlotRecord)
  if (resolved.renderMode === 'custom') {
    const item = resolved.adItem;
    const legacy = resolved.legacySlot;
    const imageUrl = item?.imageUrl || legacy?.customImageUrl || '';
    const linkUrl = item?.linkUrl || legacy?.customLinkUrl || '#';
    const altText = item?.altText || item?.title || item?.name || legacy?.customLabel || resolved.placement.name;
    const title = item?.title || '';
    const bodyText = item?.bodyText || '';
    const ctaLabel = item?.ctaLabel || '';
    const openNewTab = item ? item.openNewTab : true;
    const rel = item?.sponsoredRel === false ? 'noopener noreferrer' : 'sponsored noopener noreferrer';

    const handleClick = () => {
      if (isPreviewOrAdmin) return;
      trackPublicAdEvent(
        placementKey,
        'click',
        typeof window !== 'undefined' ? window.location.pathname : '/',
        item?.id
      );
    };

    return (
      <aside aria-label={displayLabel || 'Sponsored'} className={`flex flex-col ${alignWrap} my-4 ${className}`}>
        {displayLabel && (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            {displayLabel}
          </span>
        )}
        {imageUrl && !bodyText ? (
          <a
            href={isPreviewOrAdmin ? '#' : linkUrl}
            target={!isPreviewOrAdmin && openNewTab ? '_blank' : undefined}
            rel={!isPreviewOrAdmin ? rel : undefined}
            onClick={(e) => {
              if (isPreviewOrAdmin) e.preventDefault();
              else handleClick();
            }}
            style={{ maxWidth: resolved.placement.maxWidth || '100%', borderRadius }}
            className="block w-full overflow-hidden border border-[#E2E8F0] dark:border-[#123661] hover:border-[#155EEF] transition-colors bg-white dark:bg-[#041F3E]"
          >
            <img
              src={imageUrl}
              alt={altText}
              className="w-full h-auto max-h-60 object-cover block"
              referrerPolicy="no-referrer"
            />
          </a>
        ) : (
          <a
            href={isPreviewOrAdmin ? '#' : linkUrl}
            target={!isPreviewOrAdmin && openNewTab ? '_blank' : undefined}
            rel={!isPreviewOrAdmin ? rel : undefined}
            onClick={(e) => {
              if (isPreviewOrAdmin) e.preventDefault();
              else handleClick();
            }}
            style={{ maxWidth: resolved.placement.maxWidth || '100%', borderRadius }}
            className="w-full border border-[#E2E8F0] dark:border-[#123661] hover:border-[#155EEF] bg-white dark:bg-[#041F3E] p-4 flex flex-col sm:flex-row items-center gap-4 text-left transition-colors"
          >
            {imageUrl && (
              <img
                src={imageUrl}
                alt={altText}
                className="w-full sm:w-44 h-28 rounded-lg object-cover shrink-0 bg-slate-100"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="flex-1 min-w-0 space-y-1">
              {item?.advertiserName && (
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#155EEF] dark:text-[#38BDF8]">
                  {item.advertiserName}
                </div>
              )}
              {title && <div className="font-display font-bold text-sm text-[#101828] dark:text-white">{title}</div>}
              {bodyText && <p className="text-xs text-[#475467] dark:text-slate-300 line-clamp-2">{bodyText}</p>}
            </div>
            {ctaLabel && (
              <span className="px-3.5 py-2 rounded-lg bg-[#155EEF] text-white text-xs font-semibold shrink-0">
                {ctaLabel}
              </span>
            )}
          </a>
        )}
      </aside>
    );
  }

  // Neutral Reference Placeholder (only rendered when explicitly enabled in Ads Settings)
  return (
    <aside aria-label={displayLabel || 'Advertisement'} className={`flex flex-col ${alignWrap} my-3 ${className}`}>
      <div
        style={{ maxWidth: resolved.placement.maxWidth || '100%', borderRadius }}
        className={`w-full bg-[#DDE2F3] dark:bg-[#0D2748] border border-[#CBD5E1]/70 dark:border-[#183E6B] px-4 ${
          tall ? 'py-7' : 'py-3.5'
        } flex items-center justify-center gap-3`}
      >
        <span className="px-2 py-0.5 rounded bg-[#94A3B8] dark:bg-[#1E4775] text-white text-[10px] font-semibold shrink-0">
          {displayLabel || 'Ad'}
        </span>
        <div className="text-left">
          <div className="text-[12.5px] font-semibold text-[#1E293B] dark:text-slate-100 leading-tight">
            {resolved.placement.name}
          </div>
          <div className="text-[11px] text-[#475569] dark:text-slate-400 leading-tight mt-0.5">
            Recommended size: {resolved.placement.recommendedSize}
          </div>
        </div>
      </div>
    </aside>
  );
}
