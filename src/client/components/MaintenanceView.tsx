import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  LayoutDashboard,
  Mail,
  RotateCcw,
  Settings,
  Wrench,
} from 'lucide-react';
import type { MaintenanceConfig, SiteSettings } from '../../shared/types';
import { formatKathmanduDateTime, getDefaultMaintenanceConfig } from '../../shared/maintenance';
import { SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
import { STLogoMark, SocialIcon } from './BrandMark';

interface MaintenanceViewProps {
  settings: SiteSettings;
  maintenanceOverride?: MaintenanceConfig;
  serverNowIso?: string;
  previewEnabled?: boolean;
  isInlinePreview?: boolean;
  restoring?: boolean;
  onPreviewOriginalSite?: () => void;
  onDisableMaintenance?: () => Promise<void> | void;
  onOpenAdminConsole?: () => void;
  onOpenGeneralSettings?: () => void;
}

export function MaintenanceView({
  settings,
  maintenanceOverride,
  serverNowIso,
  previewEnabled = false,
  isInlinePreview = false,
  restoring = false,
  onPreviewOriginalSite,
  onDisableMaintenance,
  onOpenAdminConsole,
  onOpenGeneralSettings,
}: MaintenanceViewProps) {
  const maint: MaintenanceConfig = useMemo(
    () => ({
      ...getDefaultMaintenanceConfig(settings.contactEmail || 'info@salikramtimalsina.com.np'),
      ...(maintenanceOverride || settings.maintenance || {}),
    }),
    [maintenanceOverride, settings.contactEmail, settings.maintenance]
  );

  // Sync countdown against server clock offset
  const clockOffsetMs = useMemo(() => {
    if (!serverNowIso) return 0;
    const srv = Date.parse(serverNowIso);
    return Number.isNaN(srv) ? 0 : srv - Date.now();
  }, [serverNowIso]);

  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 1000);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  const endMs = maint.endsAtIso ? Date.parse(maint.endsAtIso) : NaN;
  const remainingMs = !Number.isNaN(endMs) ? Math.max(0, endMs - nowMs) : null;

  const countdown = useMemo(() => {
    if (remainingMs === null) return null;
    const totalSec = Math.floor(remainingMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;
    return { days, hours, minutes, seconds };
  }, [remainingMs]);

  const contactEmail = maint.contactEmail || settings.contactEmail || 'info@salikramtimalsina.com.np';
  const expectedDisplay =
    maint.expectedReturnText?.trim() ||
    (maint.endsAtIso ? formatKathmanduDateTime(maint.endsAtIso) : '');

  const bgColor = maint.backgroundColor || '#081B32';
  const effectiveBgImage =
    (maint.backgroundImageUrl && maint.backgroundImageUrl.trim()) ||
    SALIKRAM_ASSET_URLS.welcome.desktop;
  const showDevRecovery = import.meta.env.DEV && previewEnabled && !isInlinePreview;

  return (
    <div
      className="relative min-h-screen flex flex-col items-center justify-center text-white px-4 py-10 overflow-hidden"
      style={{
        backgroundColor: bgColor,
        backgroundImage: `linear-gradient(180deg, rgba(8,27,50,0.82), rgba(8,27,50,0.94)), url(${effectiveBgImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Subtle Himalayan silhouette matching approved brand motif */}
      <svg
        viewBox="0 0 1440 180"
        preserveAspectRatio="none"
        className="absolute bottom-0 inset-x-0 w-full h-36 opacity-20 pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M0 180 L190 95 L380 142 L610 52 L840 128 L1080 62 L1280 115 L1440 82 L1440 180 Z"
          fill="#38BDF8"
          fillOpacity="0.35"
        />
        <path
          d="M0 180 L250 120 L490 155 L740 88 L980 146 L1220 98 L1440 132 L1440 180 Z"
          fill="#FFFFFF"
          fillOpacity="0.18"
        />
      </svg>

      <div className="relative z-10 w-full max-w-2xl space-y-6 text-center">
        {/* Branding Header */}
        <div className="flex flex-col items-center gap-2.5">
          {maint.customLogoUrl ? (
            <img
              src={maint.customLogoUrl}
              alt={settings.siteName}
              onError={(e) => {
                const el = e.currentTarget;
                if (el.dataset.fb !== '1') {
                  el.dataset.fb = '1';
                  el.src = SALIKRAM_ASSET_URLS.branding.logoPortrait;
                }
              }}
              className="h-16 w-16 object-cover object-top rounded-full ring-1 ring-[#FF7000]/50 shadow-md bg-[#081B32]"
            />
          ) : (
            <STLogoMark
              variant="white"
              size={64}
              logoUrl={settings.templateDesign?.identity?.logoUrl}
              name={settings.siteName}
            />
          )}
          <div className="font-display font-bold text-lg tracking-tight text-white">
            {settings.siteName}
          </div>
          <p className="text-xs italic text-sky-200">&ldquo;{settings.tagline}&rdquo;</p>
        </div>

        {/* Main Maintenance Card */}
        <div className="rounded-2xl bg-[#031B38]/90 border border-white/15 shadow-2xl px-6 py-7 sm:px-8 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#155EEF]/25 border border-sky-400/35 text-sky-200 text-xs font-semibold">
            <Wrench className="w-3.5 h-3.5 text-sky-300" />
            <span>{maint.status === 'Maintenance Scheduled' ? 'Maintenance Preview' : 'Scheduled Maintenance'}</span>
          </div>

          <div className="space-y-2">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight text-white">
              {maint.heading || 'Scheduled Maintenance in Progress'}
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed max-w-xl mx-auto">
              {maint.description}
            </p>
          </div>

          {/* Countdown Timer */}
          {maint.showCountdown && countdown && (
            <div className="pt-1">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-sky-300 mb-2">
                Estimated Time Remaining
              </div>
              <div className="grid grid-cols-4 gap-2.5 max-w-sm mx-auto">
                {[
                  { label: 'Days', val: countdown.days },
                  { label: 'Hours', val: countdown.hours },
                  { label: 'Minutes', val: countdown.minutes },
                  { label: 'Seconds', val: countdown.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-xl bg-[#01132C]/90 border border-white/10 py-2.5 px-2"
                  >
                    <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-white">
                      {String(unit.val).padStart(2, '0')}
                    </div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400 mt-0.5">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Expected Return & Contact */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs text-slate-300">
            {expectedDisplay && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                <span>Expected Return: <strong className="text-white">{expectedDisplay}</strong></span>
              </div>
            )}
            <a
              href={`mailto:${contactEmail}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-sky-400" />
              <span>{contactEmail}</span>
            </a>
          </div>

          {/* Social Links */}
          {maint.showSocialLinks && settings.socialLinks.some((s) => s.visible) && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {settings.socialLinks
                .filter((s) => s.visible)
                .sort((a, b) => a.order - b.order)
                .map((s) => (
                  <a
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    style={{ backgroundColor: s.color }}
                    className="w-8 h-8 rounded-full text-white flex items-center justify-center hover:scale-105 transition-transform border border-white/20"
                  >
                    <SocialIcon platform={s.platform} className="w-3.5 h-3.5" />
                  </a>
                ))}
            </div>
          )}
        </div>

        {/* Isolated Development Preview Recovery Controls — stripped from production builds */}
        {showDevRecovery && (
          <section
            aria-label="Development Preview Recovery Controls"
            className="rounded-2xl bg-[#02162E]/95 border border-[#155EEF]/50 shadow-xl p-5 text-left space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Development Preview Recovery
                </div>
                <p className="text-[11.5px] text-slate-300 mt-0.5">
                  Visible only in isolated development preview so you can always inspect or restore the site.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#155EEF]/30 border border-sky-400/30 text-[10px] font-semibold text-sky-200">
                Dev Preview Only
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={onPreviewOriginalSite}
                className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-[#0667FD] hover:bg-[#155EEF] text-white text-xs font-semibold transition-colors shadow-sm"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Original Website</span>
              </button>

              <button
                type="button"
                disabled={restoring}
                onClick={onDisableMaintenance}
                className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-xs font-semibold transition-colors shadow-sm disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{restoring ? 'Restoring Website...' : 'Disable Maintenance & Restore Website'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenAdminConsole}
                className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-[#0A2547] hover:bg-[#103463] border border-[#1E497A] text-white text-xs font-semibold transition-colors"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-sky-300" />
                <span>Open Admin Console</span>
              </button>

              <button
                type="button"
                onClick={onOpenGeneralSettings}
                className="inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-[#0A2547] hover:bg-[#103463] border border-[#1E497A] text-white text-xs font-semibold transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-sky-300" />
                <span>Open General Settings</span>
              </button>
            </div>
          </section>
        )}

        <div className="text-[11px] text-slate-400">
          {settings.footerCopyright}
        </div>
      </div>
    </div>
  );
}
