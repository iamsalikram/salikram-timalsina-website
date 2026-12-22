import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { isAnnouncementVisibleNow } from '../../shared/maintenance';
import type { PopupAnnouncementConfig } from '../../shared/communication';
import type { AnnouncementRecord } from '../../shared/types';
import { Link } from '../router';

export function PublicNoticeBannerSlot({
  announcements,
  placement,
  currentPath = '/',
}: {
  announcements: AnnouncementRecord[];
  placement: 'banner_above_header' | 'banner_below_header' | 'banner_below_ticker' | 'banner_above_footer';
  currentPath?: string;
}) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const matching = announcements.filter((a) => {
    if (a.placement !== placement) return false;
    if (dismissed.has(a.id)) return false;
    if (!isAnnouncementVisibleNow(a)) return false;
    if (a.pageTargets?.length && !a.pageTargets.includes('all')) {
      return a.pageTargets.some((p) => p === currentPath || (p !== '/' && currentPath.startsWith(p)));
    }
    return true;
  });

  if (!matching.length) return null;

  return (
    <div className="space-y-0">
      {matching.map((b) => (
        <div
          key={b.id}
          style={{
            backgroundColor: b.bgColor || undefined,
            color: b.textColor || undefined,
          }}
          className="bg-[#012040] text-white border-b border-white/10"
        >
          <div className="max-w-[1380px] mx-auto px-4 py-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold">{b.label}:</span>
              <span className="truncate">{b.text}</span>
              {b.href && (
                <Link
                  href={b.href}
                  target={b.openNewTab ? '_blank' : undefined}
                  rel={b.openNewTab ? 'noopener noreferrer' : undefined}
                  className="underline font-semibold hover:opacity-80 whitespace-nowrap"
                >
                  Learn more →
                </Link>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setDismissed((prev) => new Set([...prev, b.id]))}
              className="p-1 rounded hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function PublicPopupAnnouncement({ config }: { config?: PopupAnnouncementConfig | null }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!config?.enabled || !config.title) return;
    const now = Date.now();
    if (config.startsAt && now < Date.parse(config.startsAt)) return;
    if (config.endsAt && now > Date.parse(config.endsAt)) return;

    const storageKey = `st-popup-${config.version || 'v1'}`;
    try {
      if (config.frequency === 'once_per_session' && sessionStorage.getItem(storageKey)) return;
      if (config.frequency === 'once_per_version' && localStorage.getItem(storageKey)) return;
      if (config.frequency === 'once_per_day') {
        const last = Number(localStorage.getItem(storageKey) || '0');
        if (last && now - last < 86_400_000) return;
      }
    } catch {
      // ignore storage restrictions
    }

    const timer = setTimeout(() => {
      setVisible(true);
    }, Math.max(0, (config.delaySeconds || 0) * 1000));
    return () => clearTimeout(timer);
  }, [config]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  const dismiss = () => {
    setVisible(false);
    if (!config) return;
    const storageKey = `st-popup-${config.version || 'v1'}`;
    try {
      if (config.frequency === 'once_per_session') sessionStorage.setItem(storageKey, '1');
      if (config.frequency === 'once_per_version') localStorage.setItem(storageKey, '1');
      if (config.frequency === 'once_per_day') localStorage.setItem(storageKey, String(Date.now()));
    } catch {
      // ignore
    }
  };

  if (!visible || !config?.enabled) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={config.title}
      className={`fixed inset-0 z-50 bg-slate-950/60 items-center justify-center p-4 ${
        !config.showMobile ? 'hidden sm:flex' : !config.showDesktop ? 'flex sm:hidden' : 'flex'
      }`}
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E2E8F0] dark:border-[#123661] shadow-2xl overflow-hidden">
        {config.imageUrl && (
          <img src={config.imageUrl} alt={config.title} className="w-full h-44 object-cover" />
        )}
        <div className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-display font-bold text-[#0F172A] dark:text-white">{config.title}</h3>
            <button type="button" aria-label="Close announcement" onClick={dismiss} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#0A2547]">
              <X className="w-4 h-4" />
            </button>
          </div>
          {config.description && (
            <p className="text-sm text-[#475467] dark:text-slate-300 leading-relaxed">{config.description}</p>
          )}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={dismiss} className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#CBD5E1] dark:border-[#1E497A]">
              Dismiss
            </button>
            {config.buttonUrl && config.buttonText && (
              <Link
                href={config.buttonUrl}
                onClick={dismiss}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0667FD] hover:bg-[#0555D4] text-white"
              >
                {config.buttonText}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LatestUpdatesStrip({
  announcements,
  pillLabel,
  separator,
  tickerConfig,
  previewMode,
}: {
  announcements: AnnouncementRecord[];
  pillLabel?: string;
  separator?: string;
  tickerConfig?: import('../../shared/communication').TickerSettings;
  previewMode?: boolean;
}) {
  const [paused, setPaused] = useState(false);
  const [rotateIdx, setRotateIdx] = useState(0);

  const cfgEnabled = tickerConfig ? tickerConfig.enabled : true;
  const maxItems = tickerConfig?.maxItems && tickerConfig.maxItems > 0 ? tickerConfig.maxItems : 12;
  const eligible = (previewMode
    ? announcements
    : announcements.filter((a) => (!a.placement || a.placement === 'ticker') && isAnnouncementVisibleNow(a))
  ).slice(0, maxItems);

  const direction = tickerConfig?.direction || 'rtl';
  const effectiveLabel = pillLabel || tickerConfig?.pillLabel || 'Latest Updates';
  const effectiveSeparator = separator || tickerConfig?.separator || '◆';
  const speedSec = Math.max(8, tickerConfig?.speedSeconds || 36);
  const mobileSpeedSec = Math.max(6, tickerConfig?.mobileSpeedSeconds || 26);
  const shouldRotate = direction === 'rotate' && eligible.length > 1;
  const isStatic =
    direction === 'static' ||
    (Boolean(tickerConfig?.staticWhenSingle ?? true) && eligible.length === 1);

  useEffect(() => {
    if (!shouldRotate || paused) return;
    const t = setInterval(() => {
      setRotateIdx((i) => (i + 1) % eligible.length);
    }, Math.max(2500, Math.round((speedSec / Math.max(2, eligible.length)) * 500)));
    return () => clearInterval(t);
  }, [shouldRotate, paused, eligible.length, speedSec]);

  if (!cfgEnabled || !eligible.length) return null;

  const renderGroup = (isDuplicate: boolean) => (
    <div
      aria-hidden={isDuplicate || undefined}
      className={`flex items-center shrink-0 gap-4 pr-6 text-[#374151] dark:text-slate-300 whitespace-nowrap ${
        isDuplicate ? 'select-none' : ''
      }`}
      style={{
        fontSize: tickerConfig?.fontSize || '12px',
        color: tickerConfig?.textColor || undefined,
      }}
    >
      {eligible.map((a, idx) => (
        <React.Fragment key={`${isDuplicate ? 'dup' : 'src'}-${a.id}`}>
          {(idx > 0 || isDuplicate) && (
            <span className="text-[#FF7000] text-[10px]" aria-hidden="true">
              {effectiveSeparator}
            </span>
          )}
          <Link
            href={previewMode ? '#' : a.href}
            tabIndex={isDuplicate ? -1 : undefined}
            target={a.openNewTab && !previewMode ? '_blank' : undefined}
            rel={a.openNewTab && !previewMode ? 'noopener noreferrer' : undefined}
            onClick={(e) => {
              if (previewMode) e.preventDefault();
            }}
            className="hover:text-[#FF7000] transition-colors inline-flex items-center gap-1"
          >
            <span className="font-semibold text-[#0B1930] dark:text-white">{a.label}:</span>{' '}
            <span>{a.text}</span>
          </Link>
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div role="region" aria-label={effectiveLabel} className="bg-[#FCFBF9] dark:bg-[#081B32] border-b border-[#E5E7EB] dark:border-[#1C3554]">
      <div
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-3"
        style={{ minHeight: `${Math.max(32, tickerConfig?.heightPx || 38)}px` }}
      >
        <span
          className="text-white text-[11px] font-semibold px-3 py-0.5 rounded-full whitespace-nowrap shrink-0"
          style={{
            backgroundColor: tickerConfig?.pillBgColor || '#FF7000',
            color: tickerConfig?.pillTextColor || '#FFFFFF',
          }}
        >
          {effectiveLabel}
        </span>
        <div className="ticker-viewport flex-1 min-w-0 overflow-hidden relative">
          {shouldRotate ? (
            <div key={eligible[rotateIdx % eligible.length]?.id} className="truncate text-xs text-[#374151] dark:text-slate-300">
              <Link
                href={previewMode ? '#' : eligible[rotateIdx % eligible.length].href}
                onClick={(e) => {
                  if (previewMode) e.preventDefault();
                }}
                className="hover:text-[#FF7000]"
              >
                <span className="font-semibold text-[#0B1930] dark:text-white">
                  {eligible[rotateIdx % eligible.length].label}:
                </span>{' '}
                {eligible[rotateIdx % eligible.length].text}
              </Link>
            </div>
          ) : isStatic ? (
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar whitespace-nowrap">
              {renderGroup(false)}
            </div>
          ) : (
            <div
              className={`ticker-track ${direction === 'ltr' ? 'ticker-ltr' : ''} ${paused ? 'ticker-paused' : ''}`}
              style={
                {
                  '--ticker-duration': `${speedSec}s`,
                  '--ticker-duration-mobile': `${mobileSpeedSec}s`,
                } as React.CSSProperties
              }
            >
              {renderGroup(false)}
              {renderGroup(true)}
            </div>
          )}
        </div>
        {!isStatic && (
          <button
            type="button"
            aria-label={paused ? 'Resume latest updates ticker' : 'Pause latest updates ticker'}
            aria-pressed={paused}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPaused((p) => !p);
            }}
            className="w-6 h-6 rounded-full border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-[#374151] dark:text-slate-200 hover:border-[#FF7000] flex items-center justify-center shrink-0 text-[10px] font-bold"
          >
            {paused ? '▶' : '❚❚'}
          </button>
        )}
      </div>
    </div>
  );
}

