import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Calendar, Clock, MapPin, Moon, Pause, Play, Sun } from 'lucide-react';
import type { SiteSettings } from '../../../shared/types';
import { SALIKRAM_ASSET_URLS } from '../../../shared/salikramTemplateAssets';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { useDeviceClock } from '../../hooks/useDeviceClock';
import { useV2I18n } from '../../i18n/v2I18n';
import { useTheme } from '../../theme';
import { V2BrandLogo, V2Signature } from '../components/V2BrandMark';
import { V2SocialLinksRow } from '../components/V2EditorialUI';

const IMAGE_WAIT_CAP_MS = 1400;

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

  const w = v2Config.welcome;
  const identity = resolveSiteIdentity(v2Config, settings, locale);
  const autoDurationMs = Math.max(1000, Math.min(10000, Math.round((w.autoEntrySeconds ?? 3) * 1000)));
  const reducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const [skipNext, setSkipNext] = useState(false);
  const [imgReady, setImgReady] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const enteredRef = useRef(false);
  const elapsedRef = useRef(0);
  const skipNextRef = useRef(false);
  const autoEntryAllowed = w.autoEntryEnabled !== false && !reducedMotion && !exiting;
  const showPauseResume = w.showPauseResume !== false && autoEntryAllowed;
  const showProgressBar = w.showProgressBar !== false && autoEntryAllowed;

  const weatherTemp =
    clock.weather?.available && clock.weather.tempC !== undefined
      ? v2Config.clockWeather.weatherUnit === 'F'
        ? `${clock.weather.tempF}°F`
        : `${clock.weather.tempC}°C`
      : null;

  useEffect(() => {
    skipNextRef.current = skipNext;
  }, [skipNext]);

  const handleEnter = useCallback(
    (skipOverride?: boolean) => {
      if (enteredRef.current || exiting) return;
      enteredRef.current = true;
      const shouldSkip = skipOverride ?? skipNextRef.current;
      if (shouldSkip) {
        try {
          window.localStorage.setItem('st_skip_welcome', '1');
        } catch {
          // ignore storage restrictions
        }
      }
      onEnter(shouldSkip);
    },
    [exiting, onEnter]
  );

  // Bounded image wait so slow/missing backdrops never trap visitors on Welcome
  useEffect(() => {
    if (imgReady || imgError) return;
    const cap = window.setTimeout(() => setImgReady(true), IMAGE_WAIT_CAP_MS);
    return () => window.clearTimeout(cap);
  }, [imgReady, imgError]);

  // Pause auto-entry whenever tab becomes hidden
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Controlled 3s auto-entry timer with clean pause/resume, pure state updates, and Skip next time support
  useEffect(() => {
    if (!autoEntryAllowed || !imgReady || paused || enteredRef.current) return;
    let lastTick = performance.now();
    const id = window.setInterval(() => {
      if (enteredRef.current) {
        window.clearInterval(id);
        return;
      }
      const now = performance.now();
      const delta = Math.max(0, Math.min(250, now - lastTick));
      lastTick = now;
      const next = Math.min(autoDurationMs, elapsedRef.current + delta);
      elapsedRef.current = next;
      setElapsedMs(next);
      if (next >= autoDurationMs) {
        window.clearInterval(id);
        handleEnter(skipNextRef.current);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [autoDurationMs, autoEntryAllowed, handleEnter, imgReady, paused]);

  const pauseOnInteraction = () => {
    if (autoEntryAllowed && !paused) {
      setPaused(true);
    }
  };

  const progressPct = Math.min(100, Math.max(0, (elapsedMs / autoDurationMs) * 100));
  const eyebrowText =
    locale === 'ne' ? w.eyebrowNe || 'नमस्ते, म' : w.eyebrow || 'Namaste, I’m';
  const headlineText =
    locale === 'ne' ? identity.welcomeHeadlineNe : identity.welcomeHeadline;
  const subtitleText =
    locale === 'ne' ? identity.welcomeSubtitleNe : identity.welcomeSubtitle;
  const ctaText =
    locale === 'ne' ? w.ctaLabelNe || 'वेबसाइट प्रवेश गर्नुहोस्' : w.ctaLabel || 'Enter website';

  const shouldRenderOptionalPortrait =
    identity.showMainPortrait && Boolean(identity.welcomePortraitUrl);

  return (
    <div
      className={`v2-editorial ds-welcome-stage relative min-h-screen w-full overflow-hidden bg-[#081B32] text-white flex flex-col justify-between ${
        exiting ? 'ds-welcome-exit pointer-events-none' : ''
      }`}
    >
      {/* Responsive ridge backdrop with perspective depth-zoom on exit */}
      <div
        className={`absolute inset-0 ds-welcome-bg bg-[#081B32] ${exiting ? 'ds-welcome-bg-exit' : ''}`}
        aria-hidden="true"
      >
        {!imgError && (
          <picture className="block w-full h-full">
            {identity.welcomeMobileBackdropUrl &&
              identity.welcomeMobileBackdropUrl !== identity.welcomeDesktopBackdropUrl && (
                <source media="(max-width: 639px)" srcSet={identity.welcomeMobileBackdropUrl} />
              )}
            <img
              src={identity.welcomeDesktopBackdropUrl}
              alt=""
              width={1600}
              height={900}
              loading="eager"
              decoding="async"
              onLoad={() => setImgReady(true)}
              onError={(e) => {
                const el = e.currentTarget;
                if (el.dataset.fb !== '1' && identity.welcomeDesktopBackdropUrl !== SALIKRAM_ASSET_URLS.welcome.desktop) {
                  el.dataset.fb = '1';
                  el.src = SALIKRAM_ASSET_URLS.welcome.desktop;
                  setImgReady(true);
                  return;
                }
                setImgError(true);
                setImgReady(true);
              }}
              className="w-full h-full object-cover object-bottom sm:object-center"
            />
          </picture>
        )}
      </div>

      {/* Subtle navy gradient scrim for legible foreground copy */}
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#081B32]/88 via-[#081B32]/52 to-[#081B32]/22"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#081B32]/88 via-transparent to-[#081B32]/42"
        aria-hidden="true"
      />

      {/* Optional Main Portrait — OFF by default to keep face logo singular */}
      {shouldRenderOptionalPortrait && (
        <div
          className={`hidden lg:flex items-end absolute right-10 xl:right-16 bottom-24 w-[26%] max-w-[310px] pointer-events-none select-none z-10 ds-welcome-content ${
            exiting ? 'ds-welcome-content-exit' : ''
          }`}
          aria-hidden="true"
        >
          <div className="relative w-full aspect-[4/5] rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-[#0D223B]">
            <img
              src={identity.welcomePortraitUrl}
              alt=""
              width={960}
              height={1200}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const el = e.currentTarget;
                if (el.dataset.fb !== '1' && identity.welcomePortraitUrl !== SALIKRAM_ASSET_URLS.welcome.portrait) {
                  el.dataset.fb = '1';
                  el.src = SALIKRAM_ASSET_URLS.welcome.portrait;
                  return;
                }
                el.style.display = 'none';
              }}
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
          sizePx={52}
          mobileSizePx={42}
          logoUrl={identity.welcomeLogoUrl}
          mobileLogoUrl={identity.mobileLogoUrl}
          name={identity.displayPersonalName}
        />

        <div className="flex items-center gap-3 text-sm" onFocus={pauseOnInteraction}>
          {w.showLanguageSelector !== false && (
            <div className="inline-flex items-center gap-1.5" role="group" aria-label="Language switch">
              <button
                type="button"
                onClick={() => {
                  pauseOnInteraction();
                  setLocale('en');
                }}
                className={locale === 'en' ? 'text-white font-semibold' : 'text-slate-300 hover:text-white'}
              >
                English
              </button>
              <span className="text-[#FF7000]" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => {
                  pauseOnInteraction();
                  setLocale('ne');
                }}
                lang="ne"
                className={locale === 'ne' ? 'text-white font-semibold' : 'text-slate-300 hover:text-white'}
              >
                नेपाली
              </button>
            </div>
          )}
          {v2Config.enableDarkModeToggle && (
            <button
              type="button"
              onClick={() => {
                pauseOnInteraction();
                toggleLightDark();
              }}
              aria-label="Toggle theme"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              {themeMode === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
        </div>
      </header>

      {/* Center Editorial Copy */}
      <main
        className={`relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 lg:py-8 flex flex-col justify-center ds-welcome-content ${
          exiting ? 'ds-welcome-content-exit' : ''
        }`}
      >
        <div className="max-w-xl space-y-4">
          <p
            lang={locale === 'ne' ? 'ne' : undefined}
            className="text-xs sm:text-sm font-bold tracking-[0.2em] text-[#FF7000] uppercase"
          >
            {eyebrowText}
          </p>
          <h1
            lang={locale === 'ne' ? 'ne' : undefined}
            className="font-v2-serif font-bold text-4xl sm:text-6xl lg:text-7xl leading-[1.06] tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            {headlineText}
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
            {subtitleText}
          </p>

          <div className="pt-4 flex flex-wrap items-center gap-4" onFocus={pauseOnInteraction}>
            <button
              type="button"
              onClick={() => handleEnter()}
              disabled={exiting}
              className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-base font-semibold shadow-lg transition-colors duration-200 cursor-pointer disabled:opacity-90"
            >
              <span lang={locale === 'ne' ? 'ne' : undefined}>{ctaText}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </button>

            {showPauseResume && (
              <button
                type="button"
                onClick={() => {
                  if (paused) {
                    setPaused(false);
                  } else {
                    setPaused(true);
                  }
                }}
                aria-label={paused ? 'Resume auto-entry' : 'Pause auto-entry'}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-white/25 bg-[#081B32]/45 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{paused ? 'Resume' : 'Pause'}</span>
              </button>
            )}

            {w.showSkipOption && (
              <label
                onClick={pauseOnInteraction}
                className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={skipNext}
                  onChange={(e) => {
                    pauseOnInteraction();
                    skipNextRef.current = e.target.checked;
                    setSkipNext(e.target.checked);
                  }}
                  className="w-4 h-4 rounded border-white/40 accent-[#FF7000]"
                />
                <span lang={locale === 'ne' ? 'ne' : undefined}>{t('welcome.skipNextTime')}</span>
              </label>
            )}
          </div>
        </div>
      </main>

      {/* Bottom Device-Local Clock, Optional Weather & Social Links */}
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

      {/* Slim Auto-Entry Progress Line */}
      {showProgressBar && (
        <div
          className="relative z-20 h-[2px] w-full bg-white/10 overflow-hidden"
          role="progressbar"
          aria-label="Automatic entry progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPct)}
        >
          <div
            className="h-full bg-[#FF7000] transition-[width] duration-75 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}
    </div>
  );
}
