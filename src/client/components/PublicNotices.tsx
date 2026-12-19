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
