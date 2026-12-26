import React, { useEffect, useState } from 'react';
import { SALIKRAM_ASSET_URLS } from '../../../shared/salikramTemplateAssets';

/**
 * Circular portrait brand mark (Salikram's face) paired with editable serif name once only.
 * Never renders the legacy ST monogram or mountain SVG, and never stretches a square logo.
 */
export function V2BrandLogo({
  variant = 'light',
  name = 'Salikram Timalsina',
  tagline,
  logoUrl,
  mobileLogoUrl,
  compact = false,
  sizePx,
  mobileSizePx,
  showName = true,
  className = '',
}: {
  variant?: 'light' | 'dark';
  name?: string;
  tagline?: string;
  logoUrl?: string;
  mobileLogoUrl?: string;
  compact?: boolean;
  sizePx?: number;
  mobileSizePx?: number;
  showName?: boolean;
  className?: string;
}) {
  const [desktopErr, setDesktopErr] = useState(false);
  const [desktopFallbackErr, setDesktopFallbackErr] = useState(false);
  const [mobileErr, setMobileErr] = useState(false);
  const [mobileFallbackErr, setMobileFallbackErr] = useState(false);

  const safeLogo = String(logoUrl || '').trim() || SALIKRAM_ASSET_URLS.branding.logoPortrait;
  const safeMobileLogo = String(mobileLogoUrl || '').trim() || safeLogo || SALIKRAM_ASSET_URLS.branding.logoMobile;

  useEffect(() => {
    setDesktopErr(false);
  }, [safeLogo]);

  useEffect(() => {
    setMobileErr(false);
  }, [safeMobileLogo]);

  const activeDesktop = !desktopErr
    ? safeLogo
    : !desktopFallbackErr
      ? SALIKRAM_ASSET_URLS.branding.logoPortrait
      : '';
  const activeMobile = !mobileErr
    ? safeMobileLogo
    : !mobileFallbackErr
      ? SALIKRAM_ASSET_URLS.branding.logoMobile
      : '';

  const textColor = variant === 'dark' ? 'text-white' : 'text-[#081B32] dark:text-white';
  const resolvedDesktopSize = sizePx ?? (compact ? 32 : 42);
  const resolvedMobileSize = mobileSizePx ?? (compact ? 32 : 36);
  const showDesktopImg = Boolean(activeDesktop);
  const showMobileImg = Boolean(activeMobile);
  const hasAnyImg = showDesktopImg || showMobileImg;

  return (
    <span className={`inline-flex items-center gap-3 shrink-0 select-none ${className}`}>
      {showMobileImg && (
        <img
          src={activeMobile}
          alt={name}
          width={resolvedMobileSize}
          height={resolvedMobileSize}
          onError={() => {
            if (!mobileErr && safeMobileLogo !== SALIKRAM_ASSET_URLS.branding.logoMobile) {
              setMobileErr(true);
            } else {
              setMobileFallbackErr(true);
            }
          }}
          referrerPolicy="no-referrer"
          className="sm:hidden rounded-full aspect-square object-cover object-top ring-1 ring-[#FF7000]/50 shadow-sm shrink-0 bg-[#0D223B]"
          style={{ width: resolvedMobileSize, height: resolvedMobileSize }}
        />
      )}
      {showDesktopImg && (
        <img
          src={activeDesktop}
          alt={name}
          width={resolvedDesktopSize}
          height={resolvedDesktopSize}
          onError={() => {
            if (!desktopErr && safeLogo !== SALIKRAM_ASSET_URLS.branding.logoPortrait) {
              setDesktopErr(true);
            } else {
              setDesktopFallbackErr(true);
            }
          }}
          referrerPolicy="no-referrer"
          className="hidden sm:block rounded-full aspect-square object-cover object-top ring-1 ring-[#FF7000]/50 shadow-sm shrink-0 bg-[#0D223B]"
          style={{ width: resolvedDesktopSize, height: resolvedDesktopSize }}
        />
      )}
      {showName && (
        <>
          {hasAnyImg && <span className="h-6 w-[1.5px] bg-[#FF7000]/80 shrink-0" aria-hidden="true" />}
          <span className="flex flex-col leading-tight min-w-0">
            <span
              className={`font-v2-serif font-bold tracking-tight whitespace-nowrap ${
                compact ? 'text-[15px]' : 'text-[18px] sm:text-[19px]'
              } ${textColor}`}
            >
              {name}
            </span>
            {tagline && (
              <span
                className={`text-[11px] leading-snug mt-0.5 ${
                  variant === 'dark' ? 'text-slate-300' : 'text-[#64748B] dark:text-slate-400'
                }`}
              >
                {tagline}
              </span>
            )}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * Renders only a real uploaded signature image.
 * Returns null when no signature asset is configured (never draws fake SVG strokes).
 */
export function V2Signature({
  customUrl,
  name = 'Salikram Timalsina',
  className = 'w-36 h-11',
}: {
  customUrl?: string;
  name?: string;
  color?: string;
  className?: string;
}) {
  const safe = String(customUrl || '').trim();
  if (!safe) return null;
  return (
    <img
      src={safe}
      alt={`${name} signature`}
      referrerPolicy="no-referrer"
      className={`${className} object-contain`}
    />
  );
}
