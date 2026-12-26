import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Clock,
  Mail,
  MapPin,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { SiteSettings } from '../../../shared/types';
import { getConfiguredVisibleSocialLinks } from '../../../shared/salikramTemplate';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { useDeviceClock } from '../../hooks/useDeviceClock';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link, useRouter } from '../../router';
import { useTheme } from '../../theme';
import { V2BrandLogo } from './V2BrandMark';
import { V2SocialLinksRow } from './V2EditorialUI';

export function V2Shell({
  settings,
  v2Config,
  darkBody = false,
  previewBanner,
  children,
}: {
  settings: SiteSettings;
  v2Config: V2SiteConfig;
  darkBody?: boolean;
  previewBanner?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { pathname, navigate } = useRouter();
  const { locale, setLocale, t } = useV2I18n();
  const { resolved: themeMode, toggleLightDark } = useTheme();
  const clock = useDeviceClock(v2Config.clockWeather, locale, v2Config.enableNepaliNumerals);

  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDown = (ev: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(ev.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const primaryNav = [
    { href: '/', label: t('nav.home'), match: (p: string) => p === '/' },
    { href: '/about', label: t('nav.about'), match: (p: string) => p === '/about' },
    { href: '/articles', label: t('nav.articles'), match: (p: string) => p.startsWith('/articles') },
    { href: '/literature', label: t('nav.literature'), match: (p: string) => p.startsWith('/literature') },
    { href: '/travel', label: t('nav.travel'), match: (p: string) => p.startsWith('/travel') },
    { href: '/gallery', label: t('nav.photos'), match: (p: string) => p.startsWith('/gallery') || p.startsWith('/photos') },
    { href: '/videos', label: t('nav.videos'), match: (p: string) => p.startsWith('/videos') },
  ];

  const moreNav = [
    { href: '/resources', label: t('nav.resources') },
    { href: '/documents', label: t('nav.downloads') },
    { href: '/social', label: t('nav.social') },
    { href: '/life-lately', label: t('nav.lifeLately') },
    { href: '/contact', label: t('nav.contact') },
    { href: '/welcome', label: t('nav.welcome') },
  ];

  const identity = resolveSiteIdentity(v2Config, settings, locale);
  const publicEmail = identity.publicContactEmail;
  const headerLogoUrl =
    themeMode === 'dark' ? identity.headerLogoDarkUrl : identity.headerLogoLightUrl;
  const weatherTemp =
    clock.weather?.available && clock.weather.tempC !== undefined
      ? v2Config.clockWeather.weatherUnit === 'F'
        ? `${clock.weather.tempF}°F`
        : `${clock.weather.tempC}°C`
      : null;

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    setSearchOpen(false);
  };

  return (
    <div
      className={`v2-editorial min-h-screen flex flex-col ${
        darkBody ? 'bg-[#081B32] text-slate-100' : 'bg-[#FCFBF9] dark:bg-[#071526] text-[#0B1930] dark:text-slate-100'
      }`}
    >
      {previewBanner}

      {/* Top Utility Bar (Desktop & Tablet) */}
      <div className="v2-no-print bg-[#081B32] text-white text-[12px] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3.5 overflow-x-auto no-scrollbar min-w-0 tabular-nums">
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-slate-200">
              <MapPin className="w-3.5 h-3.5 text-slate-300" />
              <span>{clock.locationLabel}</span>
            </span>
            <span className="text-[#FF7000] select-none" aria-hidden="true">|</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-slate-100 font-medium">
              <Clock className="w-3.5 h-3.5 text-slate-300" />
              <span>{clock.timeNoSecText}</span>
            </span>
            {v2Config.clockWeather.showGregorianDate && (
              <>
                <span className="hidden sm:inline text-[#FF7000] select-none" aria-hidden="true">|</span>
                <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-slate-200">
                  <Calendar className="w-3.5 h-3.5 text-slate-300" />
                  <span>{clock.gregorianText}</span>
                </span>
              </>
            )}
            {v2Config.clockWeather.showBsCalendar && clock.bsText && (
              <>
                <span className="hidden md:inline text-[#FF7000] select-none" aria-hidden="true">|</span>
                <span className="hidden md:inline whitespace-nowrap shrink-0 text-slate-100 font-v2-sans">
                  {clock.bsText}
                </span>
              </>
            )}
            {weatherTemp && (
              <>
                <span className="hidden lg:inline text-[#FF7000] select-none" aria-hidden="true">|</span>
                <span className="hidden lg:inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-slate-200">
                  <Sun className="w-3.5 h-3.5 text-[#FF9E44]" />
                  <span>{weatherTemp}</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="inline-flex items-center gap-1.5 text-[12px]" role="group" aria-label="Language switch">
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`whitespace-nowrap transition-colors ${
                  locale === 'en' ? 'text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                English
              </button>
              <span className="text-[#FF7000]" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => setLocale('ne')}
                className={`whitespace-nowrap transition-colors ${
                  locale === 'ne' ? 'text-white font-semibold' : 'text-slate-400 hover:text-white'
                }`}
              >
                नेपाली
              </button>
            </div>
            {v2Config.enableDarkModeToggle && (
              <button
                type="button"
                onClick={toggleLightDark}
                aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-1 text-slate-200 hover:text-[#FF7000] transition-colors"
              >
                {themeMode === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header className="v2-no-print sticky top-0 z-40 bg-white/95 dark:bg-[#0B1E35]/95 backdrop-blur border-b border-[#E5E7EB] dark:border-[#1C3554]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF7000] rounded">
            <V2BrandLogo
              variant="light"
              sizePx={42}
              mobileSizePx={36}
              logoUrl={headerLogoUrl}
              mobileLogoUrl={identity.mobileLogoUrl}
              name={identity.displayPersonalName}
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-[14px] font-medium" aria-label="Primary navigation">
            {primaryNav.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[#0B1930] dark:text-white font-semibold'
                      : 'text-[#374151] dark:text-slate-300 hover:text-[#FF7000]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] bg-[#FF7000] rounded-full" />
                  )}
                </Link>
              );
            })}

            <div className="relative" ref={moreRef}>
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
                className="inline-flex items-center gap-1 py-1 text-[#374151] dark:text-slate-300 hover:text-[#FF7000] whitespace-nowrap shrink-0 transition-colors"
              >
                <span>{t('nav.more')}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {moreOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] rounded-xl shadow-xl py-1.5 z-50">
                  {moreNav.map((m) => (
                    <Link
                      key={m.href}
                      href={m.href}
                      className={`block px-4 py-2 text-sm transition-colors ${
                        pathname.startsWith(m.href)
                          ? 'bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] font-semibold'
                          : 'text-[#0B1930] dark:text-slate-200 hover:bg-[#FCFBF9] dark:hover:bg-white/5'
                      }`}
                    >
                      {m.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Open search"
              className="p-2 text-[#0B1930] dark:text-slate-200 hover:text-[#FF7000] transition-colors"
            >
              <Search className="w-4.5 h-4.5" />
            </button>
          </nav>

          {/* Mobile Controls */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search"
              className="p-2 text-[#0B1930] dark:text-white hover:text-[#FF7000]"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              className="p-2 text-[#0B1930] dark:text-white hover:text-[#FF7000]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Inline Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-[#E5E7EB] dark:border-[#1C3554] bg-[#FCFBF9] dark:bg-[#081B32] px-4 py-3">
            <form onSubmit={submitSearch} className="max-w-3xl mx-auto flex items-center gap-2">
              <Search className="w-4 h-4 text-[#64748B] shrink-0" />
              <input
                autoFocus
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('nav.searchPlaceholder')}
                className="flex-1 bg-transparent text-sm text-[#0B1930] dark:text-white placeholder:text-[#64748B] focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold shrink-0"
              >
                Search
              </button>
            </form>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0B1E35] px-4 py-4 space-y-1 max-h-[75vh] overflow-y-auto">
            {[...primaryNav.map((i) => ({ href: i.href, label: i.label })), ...moreNav].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                  (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href))
                    ? 'bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] font-semibold'
                    : 'text-[#0B1930] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Compact Himalayan Navy Footer */}
      <footer className="v2-no-print bg-[#081B32] text-white border-t border-white/10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5">
              <Link href="/" className="inline-block">
                <V2BrandLogo
                  variant="dark"
                  sizePx={42}
                  mobileSizePx={36}
                  logoUrl={identity.footerLogoUrl}
                  name={identity.displayPersonalName}
                  tagline={identity.tagline}
                />
              </Link>
            </div>

            <div className="md:col-span-4 md:border-l md:border-white/15 md:pl-6 space-y-1.5 text-sm">
              <p className="font-semibold text-white">{t('footer.contact')}</p>
              <a
                href={`mailto:${publicEmail}`}
                className="flex items-center gap-2 text-slate-300 hover:text-[#FF7000] transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span>{publicEmail}</span>
              </a>
              <p className="flex items-center gap-2 text-slate-300">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>{identity.publicLocation}</span>
              </p>
            </div>

            {getConfiguredVisibleSocialLinks(settings.socialLinks).length > 0 && (
              <div className="md:col-span-3 md:border-l md:border-white/15 md:pl-6 space-y-2">
                <p className="text-sm font-semibold text-white">{t('footer.followMe')}</p>
                <V2SocialLinksRow links={settings.socialLinks} dark size="sm" />
              </div>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>{identity.copyrightText}</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
              <Link href="/terms-of-service" className="hover:text-white transition-colors">Terms</Link>
              <Link href="/sitemap" className="hover:text-white transition-colors">Sitemap</Link>
              <Link href="/rss" className="hover:text-white transition-colors">RSS</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
