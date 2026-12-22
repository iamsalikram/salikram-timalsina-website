import React, { useState } from 'react';
import { ArrowRight, Calendar, Clock, MapPin, Moon, Sun } from 'lucide-react';
import type { SiteSettings } from '../../../shared/types';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { useDeviceClock } from '../../hooks/useDeviceClock';
import { useV2I18n } from '../../i18n/v2I18n';
import { useTheme } from '../../theme';
import { V2BrandLogo, V2Signature } from '../components/V2BrandMark';
import { V2ResilientImg, V2SocialLinksRow } from '../components/V2EditorialUI';

export function V2WelcomePage({
  settings,
  v2Config,
  exiting = false,
  onEnter,
}: {
  settings: SiteSettings;
  v2Config: V2SiteConfig;
  exiting?: boolean;
  onEnter: (skipNext: boolean) => void;
}) {
  const { locale, setLocale, t } = useV2I18n();
  const { resolved: themeMode, toggleLightDark } = useTheme();
  const clock = useDeviceClock(v2Config.clockWeather, locale, v2Config.enableNepaliNumerals);
  const [skipNext, setSkipNext] = useState(false);

  const w = v2Config.welcome;
  const identity = resolveSiteIdentity(v2Config, settings, locale);
  const weatherTemp =
    clock.weather?.available && clock.weather.tempC !== undefined
      ? v2Config.clockWeather.weatherUnit === 'F'
        ? `${clock.weather.tempF}°F`
        : `${clock.weather.tempC}°C`
      : null;

  const handleEnter = () => {
    if (exiting) return;
    if (skipNext) {
      try {
        window.localStorage.setItem('st_skip_welcome', '1');
      } catch {
        // ignore storage restrictions
      }
    }
    onEnter(skipNext);
  };

  return (
    <div
      className={`v2-editorial relative min-h-screen w-full overflow-hidden bg-[#081B32] text-white flex flex-col justify-between ${
        exiting ? 'ds-welcome-exit pointer-events-none' : ''
      }`}
    >
      {/* Full-bleed Mountain Sunset Backdrop with subtle cinematic zoom on Enter */}
      <div
        className={`absolute inset-0 ds-welcome-bg ${exiting ? 'ds-welcome-bg-exit' : ''}`}
        aria-hidden="true"
      >
        <V2ResilientImg
          src={identity.welcomeBackdropUrl}
          alt="Mountain sunset backdrop"
          className="w-full h-full object-cover"
        />
      </div>

      {/* Left/Bottom atmospheric contrast scrim */}
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#081B32]/92 via-[#081B32]/58 to-[#081B32]/20"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#081B32]/90 via-transparent to-[#081B32]/45"
        aria-hidden="true"
      />

      {/* Right-side Framed Portrait (Desktop) */}
      {w.portraitImage && (
        <div
          className={`hidden lg:flex items-end absolute right-10 xl:right-16 bottom-24 w-[28%] max-w-[330px] pointer-events-none select-none z-10 ds-welcome-content ${
            exiting ? 'ds-welcome-content-exit' : ''
          }`}
          aria-hidden="true"
        >
          <div className="relative w-full aspect-[4/5] rounded-t-[180px] rounded-b-2xl overflow-hidden border-2 border-white/25 shadow-2xl bg-[#0D223B]">
            <img
              src={w.portraitImage}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#081B32]/80 to-transparent" />
          </div>
        </div>
      )}

      {/* Top Welcome Bar */}
      <header
        className={`relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pt-6 flex items-center justify-between gap-4 ds-welcome-content ${
          exiting ? 'ds-welcome-content-exit' : ''
        }`}
      >
        <V2BrandLogo
          variant="dark"
          compact
          logoUrl={identity.welcomeLogoUrl}
          mobileLogoUrl={identity.mobileLogoUrl}
          name={identity.displayPersonalName}
        />
        <div className="flex items-center gap-3 text-sm">
          <div className="inline-flex items-center gap-1.5" role="group" aria-label="Language switch">
            <button
              type="button"
              onClick={() => setLocale('en')}
              className={locale === 'en' ? 'text-white font-semibold' : 'text-slate-300 hover:text-white'}
            >
              English
            </button>
            <span className="text-[#FF7000]" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => setLocale('ne')}
              lang="ne"
              className={locale === 'ne' ? 'text-white font-semibold' : 'text-slate-300 hover:text-white'}
            >
              नेपाली
            </button>
          </div>
          {v2Config.enableDarkModeToggle && (
            <button
              type="button"
              onClick={toggleLightDark}
              aria-label="Toggle theme"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
        </div>
      </header>

      {/* Center Hero Stack */}
      <main
        className={`relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 lg:py-8 flex flex-col justify-center ds-welcome-content ${
          exiting ? 'ds-welcome-content-exit' : ''
        }`}
      >
        <div className="max-w-xl space-y-4">
          <p
            lang={locale === 'ne' ? 'ne' : undefined}
            className="text-xs sm:text-sm font-bold tracking-[0.22em] text-[#FF7000] uppercase"
          >
            {locale === 'ne' ? w.eyebrowNe : w.eyebrow}
          </p>
          <h1
            lang={locale === 'ne' ? 'ne' : undefined}
            className="font-v2-serif font-bold text-5xl sm:text-6xl lg:text-7xl leading-[1.06] tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            {locale === 'ne' ? identity.welcomeHeadlineNe : identity.welcomeHeadline}
          </h1>
          {w.showSignature && (
            <div className="pt-1">
              <V2Signature
                customUrl={w.signatureImage || identity.signatureUrl}
                name={identity.displayPersonalName}
                color="#FFFFFF"
                className="w-44 h-12 opacity-90"
              />
            </div>
          )}
          <p
            lang={locale === 'ne' ? 'ne' : undefined}
            className="font-v2-serif italic text-lg sm:text-xl text-slate-200 leading-relaxed max-w-lg"
          >
            {locale === 'ne' ? identity.welcomeSubtitleNe : identity.welcomeSubtitle}
          </p>

          <div className="pt-4 flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={handleEnter}
              disabled={exiting}
              className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-base font-semibold shadow-lg transition-all duration-300 cursor-pointer disabled:opacity-90"
            >
              <span lang={locale === 'ne' ? 'ne' : undefined}>
                {locale === 'ne' ? w.ctaLabelNe : w.ctaLabel}
              </span>
              <ArrowRight className="w-4.5 h-4.5 transition-transform duration-300 group-hover:translate-x-1" />
            </button>
            {w.showSkipOption && (
              <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={skipNext}
                  onChange={(e) => setSkipNext(e.target.checked)}
                  className="w-4 h-4 rounded border-white/40 accent-[#FF7000]"
                />
                <span lang={locale === 'ne' ? 'ne' : undefined}>{t('welcome.skipNextTime')}</span>
              </label>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Device-Local Clock + Socials Strip */}
      <div
        role="contentinfo"
        className={`relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 pb-6 pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-white/15 bg-transparent ds-welcome-content ${
          exiting ? 'ds-welcome-content-exit' : ''
        }`}
      >
        {w.showClock && (
          <div className="space-y-1.5 tabular-nums">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xl sm:text-3xl font-v2-serif font-semibold text-white">
              <span className="inline-flex items-center gap-2">
                <Clock className="w-5 h-5 text-[#FF7000]" />
                <span>{clock.timeText}</span>
              </span>
              {weatherTemp && w.showWeather && (
                <span className="inline-flex items-center gap-1.5 text-lg text-slate-200 font-v2-sans font-medium">
                  <Sun className="w-4 h-4 text-[#FF9E44]" />
                  <span>{weatherTemp}</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-300">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#FF7000]" />
                <span>{clock.locationLabel}</span>
              </span>
              <span aria-hidden="true" className="text-[#FF7000]">|</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>{clock.gregorianText}</span>
              </span>
              {w.showBsDate && clock.bsText && (
                <>
                  <span aria-hidden="true" className="text-[#FF7000]">|</span>
                  <span className="font-medium text-white">{clock.bsText}</span>
                </>
              )}
            </div>
          </div>
        )}

        {w.showSocials && <V2SocialLinksRow links={settings.socialLinks} dark />}
      </div>
    </div>
  );
}
