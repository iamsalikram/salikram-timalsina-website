import React, { useEffect, useMemo, useState } from 'react';
import { Mail, Menu, Moon, Search, Sun, X } from 'lucide-react';
import type { SiteSettings } from '../../../shared/types';
import { getConfiguredVisibleSocialLinks } from '../../../shared/salikramTemplate';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { V2SiteConfig } from '../../../shared/v2Types';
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

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  const primaryNav = useMemo(() => {
    const defaultLinks = [
      { id: 'nav-home', label: t('nav.home'), labelNe: 'गृहपृष्ठ', href: '/', visible: true, order: 1 },
      { id: 'nav-articles', label: t('nav.articles'), labelNe: 'लेखहरू', href: '/articles', visible: true, order: 2 },
      { id: 'nav-literature', label: t('nav.literature'), labelNe: 'साहित्य', href: '/literature', visible: true, order: 3 },
      { id: 'nav-travel', label: t('nav.travel'), labelNe: 'यात्रा', href: '/travel', visible: true, order: 4 },
      { id: 'nav-photos', label: t('nav.photos'), labelNe: 'तस्बिरहरू', href: '/gallery', visible: true, order: 5 },
      { id: 'nav-videos', label: t('nav.videos'), labelNe: 'भिडियोहरू', href: '/videos', visible: true, order: 6 },
    ];
    const configured =
      Array.isArray(v2Config.headerNav) && v2Config.headerNav.length > 0
        ? [...v2Config.headerNav].filter((item) => item.visible !== false).sort((a, b) => a.order - b.order)
        : defaultLinks;

    return configured.slice(0, 6).map((item) => ({
      href: item.href,
      label: locale === 'ne' ? item.labelNe || item.label : item.label,
      match: (p: string) =>
        item.href === '/'
          ? p === '/'
          : item.href === '/gallery'
            ? p.startsWith('/gallery') || p.startsWith('/photos')
            : p.startsWith(item.href),
    }));
  }, [locale, t, v2Config.headerNav]);

  const identity = resolveSiteIdentity(v2Config, settings, locale);
  const publicEmail = identity.publicContactEmail;
  const headerLogoUrl =
    themeMode === 'dark' ? identity.headerLogoDarkUrl : identity.headerLogoLightUrl;
  const footerTagline =
    locale === 'ne'
      ? v2Config.footerConfig?.taglineNe || v2Config.tagline || identity.tagline
      : v2Config.footerConfig?.tagline || v2Config.tagline || identity.tagline;
  const visibleSocials = getConfiguredVisibleSocialLinks(settings.socialLinks);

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

      {/* Single Compact Sticky Header (Official Logo + 6 Nav Items + Search + Language + Theme) */}
      <header className="v2-no-print sticky top-0 z-40 bg-white/95 dark:bg-[#0B1E35]/95 backdrop-blur border-b border-[#E5E7EB] dark:border-[#1C3554]">
        <div className="max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF7000] rounded">
            <V2BrandLogo
              variant="light"
              sizePx={40}
              mobileSizePx={34}
              logoUrl={headerLogoUrl}
              mobileLogoUrl={identity.mobileLogoUrl}
              name={identity.displayPersonalName}
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-[14px] font-medium" aria-label="Primary navigation">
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
          </nav>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Open search"
              className="p-2 rounded-lg text-[#0B1930] dark:text-slate-200 hover:text-[#FF7000] hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <Search className="w-4.5 h-4.5" />
            </button>

            <div
              className="hidden sm:inline-flex items-center gap-1.5 text-[13px] px-2.5 py-1 rounded-full border border-[#E5E7EB] dark:border-[#1C3554]"
              role="group"
              aria-label="Language switch"
            >
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`whitespace-nowrap transition-colors ${
                  locale === 'en' ? 'text-[#0B1930] dark:text-white font-semibold' : 'text-[#64748B] dark:text-slate-400 hover:text-[#FF7000]'
                }`}
              >
                English
              </button>
              <span className="text-[#FF7000]" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => setLocale('ne')}
                lang="ne"
                className={`whitespace-nowrap transition-colors ${
                  locale === 'ne' ? 'text-[#0B1930] dark:text-white font-semibold' : 'text-[#64748B] dark:text-slate-400 hover:text-[#FF7000]'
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
                className="p-2 rounded-lg text-[#0B1930] dark:text-slate-200 hover:text-[#FF7000] hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                {themeMode === 'dark' ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              className="lg:hidden p-2 text-[#0B1930] dark:text-white hover:text-[#FF7000]"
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

        {/* Mobile Drawer showing exact 6 primary links + compact language switch */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0B1E35] px-4 py-4 space-y-2 max-h-[75vh] overflow-y-auto">
            {primaryNav.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    active
                      ? 'bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] font-semibold'
                      : 'text-[#0B1930] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="pt-2 mt-2 border-t border-[#E5E7EB] dark:border-[#1C3554] flex items-center justify-between px-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLocale('en')}
                  className={locale === 'en' ? 'text-[#FF7000]' : 'text-[#64748B] dark:text-slate-400'}
                >
                  English
                </button>
                <span className="text-[#D2D5DA]">|</span>
                <button
                  type="button"
                  onClick={() => setLocale('ne')}
                  lang="ne"
                  className={locale === 'ne' ? 'text-[#FF7000]' : 'text-[#64748B] dark:text-slate-400'}
                >
                  नेपाली
                </button>
              </div>
              <Link href="/about" className="text-xs font-medium text-[#64748B] dark:text-slate-300 hover:text-[#FF7000]">
                {t('nav.about')}
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Clean Personal Magazine Footer (Identity · Information Links · Connect · Copyright) */}
      <footer className="v2-no-print bg-[#081B32] text-white border-t border-white/10 mt-auto">
        <div className="max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
            <div className="md:col-span-5 space-y-3">
              <Link href="/" className="inline-block">
                <V2BrandLogo
                  variant="dark"
                  sizePx={42}
                  mobileSizePx={36}
                  logoUrl={identity.footerLogoUrl}
                  name={identity.displayPersonalName}
                  tagline={footerTagline}
                />
              </Link>
            </div>

            <div className="md:col-span-4 md:border-l md:border-white/15 md:pl-6 space-y-3">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#FF9C4D]">
                {t('footer.information')}
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-300">
                <Link href="/about" className="hover:text-white transition-colors">About Me</Link>
                <Link href="/contact" className="hover:text-white transition-colors">Contact</Link>
                <Link href="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
                <Link href="/disclaimer" className="hover:text-white transition-colors">Disclaimer</Link>
                <Link href="/terms-of-service" className="hover:text-white transition-colors">Terms of Use</Link>
                <Link href="/sitemap" className="hover:text-white transition-colors">Sitemap</Link>
                <Link href="/rss" className="hover:text-white transition-colors">RSS Feed</Link>
              </div>
            </div>

            <div className="md:col-span-3 md:border-l md:border-white/15 md:pl-6 space-y-3">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#FF9C4D]">
                {t('footer.connect')}
              </p>
              {v2Config.footerConfig?.showEmail !== false && publicEmail && (
                <a
                  href={`mailto:${publicEmail}`}
                  className="flex items-center gap-2 text-sm text-slate-300 hover:text-[#FF7000] transition-colors break-all"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>{publicEmail}</span>
                </a>
              )}
              {v2Config.footerConfig?.showSocials !== false && visibleSocials.length > 0 && (
                <V2SocialLinksRow links={settings.socialLinks} dark size="sm" />
              )}
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>{identity.copyrightText}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
