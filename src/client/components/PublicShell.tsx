import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FileText,
  Home as HomeIcon,
  Image as ImageIcon,
  Mail,
  MapPin,
  Menu,
  Monitor,
  Moon,
  Phone,
  Search,
  Sun,
  User,
  Video,
  X,
} from 'lucide-react';
import { isAnnouncementVisibleNow } from '../../shared/maintenance';
import type { AnnouncementRecord, SiteSettings, ThemeChoice } from '../../shared/types';
import { Link, useRouter } from '../router';
import { useTheme } from '../theme';
import { SocialIcon, STLogoMark } from './BrandMark';

const isCustomLogoAsset = (url?: string): url is string =>
  Boolean(url && url.trim() && !url.endsWith('/hero_right_scene.png'));

export function PublicHeader({
  settings,
  onSelectInEditor,
  isSelected,
  previewMode,
  viewportMode,
}: {
  settings: SiteSettings;
  onSelectInEditor?: () => void;
  isSelected?: boolean;
  previewMode?: boolean;
  viewportMode?: 'desktop' | 'tablet' | 'mobile';
}) {
  const { pathname, navigate } = useRouter();
  const { choice, resolved, setChoice, toggleLightDark } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const forceMobile = Boolean(previewMode && viewportMode === 'mobile');

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (previewMode) return;
    if (searchTerm.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
      setSearchOpen(false);
      setDrawerOpen(false);
    }
  };

  const navIcon = (href: string) => {
    switch (href) {
      case '/':
        return <HomeIcon className="w-4 h-4" />;
      case '/about':
        return <User className="w-4 h-4" />;
      case '/articles':
        return <BookOpen className="w-4 h-4" />;
      case '/videos':
        return <Video className="w-4 h-4" />;
      case '/gallery':
        return <ImageIcon className="w-4 h-4" />;
      case '/documents':
        return <FileText className="w-4 h-4" />;
      default:
        return <FileText className="w-4 h-4" />;
    }
  };

  const hdrDesign = settings.templateDesign?.header;
  const idDesign = settings.templateDesign?.identity;
  const stickyHeader = hdrDesign?.sticky !== false;
  const showLogo = hdrDesign?.showLogo !== false;
  const showTagline = hdrDesign?.showTagline !== false;
  const showSearchBtn = hdrDesign?.showSearch !== false;
  const showThemeBtn = hdrDesign?.showThemeToggle !== false && settings.templateDesign?.darkMode?.allowVisitorToggle !== false;
  const desktopLogo =
    resolved === 'dark' && isCustomLogoAsset(idDesign?.darkLogoUrl)
      ? idDesign!.darkLogoUrl
      : isCustomLogoAsset(idDesign?.logoUrl)
        ? idDesign!.logoUrl
        : null;
  const mobileLogo = isCustomLogoAsset(idDesign?.mobileLogoUrl) ? idDesign!.mobileLogoUrl : desktopLogo;
  const brandQuote = idDesign?.personalQuotation?.trim() || settings.tagline;

  return (
    <>
      <header
        onClick={(e) => {
          if (onSelectInEditor) {
            e.preventDefault();
            e.stopPropagation();
            onSelectInEditor();
          }
        }}
        className={`bg-white dark:bg-[#03162D] border-b border-[#E2E8F0] dark:border-[#103057] ${
          stickyHeader ? 'sticky top-0 z-30' : 'relative z-30'
        } transition-colors ${isSelected ? 'ring-2 ring-[#0667FD] ring-inset' : ''}`}
      >
        <div className="max-w-[1380px] mx-auto px-2.5 sm:px-6 lg:px-8 h-[60px] flex items-center justify-between gap-1.5 sm:gap-4">
          <Link
            href={previewMode ? '#' : '/'}
            onClick={(e) => {
              if (previewMode) e.preventDefault();
            }}
            className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0667FD] rounded-md"
          >
            {showLogo && (
              mobileLogo || desktopLogo ? (
                <>
                  {mobileLogo && (
                    <img
                      src={mobileLogo}
                      alt={settings.siteName}
                      className="sm:hidden w-8 h-8 rounded-lg object-contain shrink-0"
                    />
                  )}
                  {desktopLogo && (
                    <img
                      src={desktopLogo}
                      alt={settings.siteName}
                      className="hidden sm:block w-[34px] h-[34px] rounded-lg object-contain shrink-0"
                    />
                  )}
                  {!desktopLogo && (
                    <span className="hidden sm:inline-flex">
                      <STLogoMark variant={resolved === 'dark' ? 'white' : 'navy'} size={34} initials={idDesign?.initials} />
                    </span>
                  )}
                </>
              ) : (
                <STLogoMark variant={resolved === 'dark' ? 'white' : 'navy'} size={34} initials={idDesign?.initials} />
              )
            )}
            <div className="leading-none min-w-0">
              <div className="font-display font-extrabold text-[14px] min-[375px]:text-[15.5px] sm:text-[17px] tracking-tight text-[#071A3A] dark:text-white whitespace-nowrap truncate">
                {idDesign?.shortName?.trim() ? (
                  <>
                    <span className="sm:hidden">{idDesign.shortName}</span>
                    <span className="hidden sm:inline">{settings.siteName}</span>
                  </>
                ) : (
                  settings.siteName
                )}
              </div>
              {showTagline && brandQuote && (
                <div className="text-[9px] min-[375px]:text-[9.5px] sm:text-[10.5px] italic text-[#0667FD] dark:text-[#38BDF8] mt-0.5 whitespace-nowrap truncate max-w-[140px] min-[375px]:max-w-[180px] sm:max-w-none">
                  &ldquo;{brandQuote}&rdquo;
                </div>
              )}
            </div>
          </Link>

          <nav
            aria-label="Primary navigation"
            className={forceMobile ? 'hidden' : 'hidden md:flex items-center gap-5'}
          >
            {settings.navigation
              .filter((n) => n.visible)
              .sort((a, b) => a.order - b.order)
              .map((item) => {
                const active = isActive(item.href);
                const children = (item.children || []).filter((c) => c.visible !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
                return (
                  <div key={item.id} className="relative group">
                    <Link
                      href={previewMode ? '#' : item.href}
                      target={!previewMode && item.openInNewTab ? '_blank' : undefined}
                      rel={!previewMode && item.openInNewTab ? 'noopener noreferrer' : undefined}
                      onClick={(e) => {
                        if (previewMode) e.preventDefault();
                      }}
                      className={`relative py-4 inline-flex items-center gap-1 text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0667FD] rounded ${
                        active
                          ? 'text-[#0667FD] dark:text-[#38BDF8] font-semibold'
                          : 'text-[#334155] dark:text-slate-300 hover:text-[#0667FD] dark:hover:text-white'
                      }`}
                    >
                      <span>{item.label}</span>
                      {children.length > 0 && <ChevronDown className="w-3.5 h-3.5 opacity-70" />}
                      {active && (
                        <span className="absolute left-0 right-0 bottom-0 h-[2.5px] bg-[#0667FD] dark:bg-[#38BDF8] rounded-full" />
                      )}
                    </Link>
                    {children.length > 0 && !previewMode && (
                      <div className="invisible opacity-0 group-hover:visible group-hover:opacity-100 focus-within:visible focus-within:opacity-100 transition-all absolute left-0 top-full pt-1 z-40">
                        <div className="w-48 rounded-xl bg-white dark:bg-[#07203F] border border-[#E2E8F0] dark:border-[#143963] shadow-lg py-1.5">
                          {children.map((ch) => (
                            <Link
                              key={ch.id}
                              href={ch.href}
                              target={ch.openInNewTab ? '_blank' : undefined}
                              rel={ch.openInNewTab ? 'noopener noreferrer' : undefined}
                              className="block px-3.5 py-2 text-xs font-medium text-[#334155] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0D2E57] hover:text-[#0667FD] dark:hover:text-[#38BDF8]"
                            >
                              {ch.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            {showSearchBtn && (
              <button
                type="button"
                aria-label="Search site"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchOpen((v) => !v);
                  setThemeMenuOpen(false);
                }}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#F1F5F9] dark:bg-[#0A2547] hover:bg-[#E2E8F0] dark:hover:bg-[#123663] text-[#334155] dark:text-slate-200 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0667FD]"
              >
                <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}

            {showThemeBtn && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Toggle color theme"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleLightDark();
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setThemeMenuOpen((v) => !v);
                  }}
                  title="Switch Light / Dark (right-click for options)"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0F172A] dark:bg-[#1E3A5F] text-white hover:opacity-90 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0667FD]"
                >
                  {resolved === 'dark' ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                </button>

              {themeMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 mt-2 w-40 rounded-xl bg-white dark:bg-[#07203F] border border-[#E2E8F0] dark:border-[#143963] shadow-lg py-1.5 z-50 text-xs"
                >
                  {(
                    [
                      { id: 'site-default', label: 'Site Default', icon: Monitor },
                      { id: 'system', label: 'System Auto', icon: Monitor },
                      { id: 'light', label: 'Light Mode', icon: Sun },
                      { id: 'dark', label: 'Dark Mode', icon: Moon },
                    ] as { id: ThemeChoice; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setChoice(opt.id);
                        setThemeMenuOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 flex items-center gap-2 text-left hover:bg-slate-100 dark:hover:bg-[#0D2E57] ${
                        choice === opt.id ? 'text-[#0667FD] dark:text-[#38BDF8] font-semibold' : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <opt.icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
              </div>
            )}

            <button
              type="button"
              aria-label="Open menu"
              onClick={(e) => {
                e.stopPropagation();
                setDrawerOpen(true);
              }}
              className={`${
                forceMobile ? 'flex' : 'md:hidden flex'
              } w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#F1F5F9] dark:bg-[#0A2547] text-[#0F172A] dark:text-white items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0667FD]`}
            >
              <Menu className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-[#E2E8F0] dark:border-[#103057] bg-[#F8FAFC] dark:bg-[#021226] py-2.5 px-4">
            <form onSubmit={handleSearchSubmit} className="max-w-[1380px] mx-auto px-0 sm:px-2 lg:px-4 flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search articles, videos, gallery, documents..."
                autoFocus
                className="flex-1 bg-white dark:bg-[#061D3A] border border-[#CBD5E1] dark:border-[#183E6B] rounded-lg px-3 py-1.5 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0667FD]"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#0667FD] text-white text-xs font-semibold hover:bg-[#0555D4] whitespace-nowrap"
              >
                Search
              </button>
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer matching design board lower-center */}
      {drawerOpen && (
        <div
          className={`fixed inset-0 z-50 flex ${forceMobile ? '' : 'md:hidden'}`}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setDrawerOpen(false)} />
          <aside className="relative ml-auto w-[285px] max-w-[85vw] h-full bg-gradient-to-b from-[#003975] to-[#011B3D] text-white flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                {mobileLogo ? (
                  <img src={mobileLogo} alt={settings.siteName} className="w-8 h-8 rounded-lg object-contain shrink-0" />
                ) : (
                  <STLogoMark variant="white" size={32} initials={idDesign?.initials} />
                )}
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm leading-tight truncate">{idDesign?.shortName?.trim() || settings.siteName}</div>
                  {brandQuote && <div className="text-[10px] italic text-sky-300 truncate">&ldquo;{brandQuote}&rdquo;</div>}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {settings.navigation
                .filter((n) => n.visible)
                .sort((a, b) => a.order - b.order)
                .map((item) => {
                  const active = isActive(item.href);
                  const children = (item.children || []).filter((c) => c.visible !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
                  return (
                    <div key={item.id} className="space-y-0.5">
                      <Link
                        href={previewMode ? '#' : item.href}
                        target={!previewMode && item.openInNewTab ? '_blank' : undefined}
                        rel={!previewMode && item.openInNewTab ? 'noopener noreferrer' : undefined}
                        onClick={(e) => {
                          if (previewMode) e.preventDefault();
                          setDrawerOpen(false);
                        }}
                        className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          active ? 'bg-[#0667FD] text-white shadow-sm' : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        {navIcon(item.href)}
                        <span>{item.label}</span>
                      </Link>
                      {children.length > 0 && (
                        <div className="pl-9 space-y-0.5">
                          {children.map((ch) => (
                            <Link
                              key={ch.id}
                              href={previewMode ? '#' : ch.href}
                              target={!previewMode && ch.openInNewTab ? '_blank' : undefined}
                              rel={!previewMode && ch.openInNewTab ? 'noopener noreferrer' : undefined}
                              onClick={(e) => {
                                if (previewMode) e.preventDefault();
                                setDrawerOpen(false);
                              }}
                              className="block px-3 py-1.5 rounded-md text-xs text-sky-200 hover:text-white hover:bg-white/10"
                            >
                              {ch.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              <Link
                href={previewMode ? '#' : '/search'}
                onClick={(e) => {
                  if (previewMode) e.preventDefault();
                  setDrawerOpen(false);
                }}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10"
              >
                <Search className="w-4 h-4" />
                <span>Search</span>
              </Link>
              <Link
                href={previewMode ? '#' : '/contact'}
                onClick={(e) => {
                  if (previewMode) e.preventDefault();
                  setDrawerOpen(false);
                }}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10"
              >
                <Mail className="w-4 h-4" />
                <span>Contact</span>
              </Link>
            </nav>

            <div className="p-4 border-t border-white/10 space-y-2">
              <div className="text-[11px] text-sky-200/80 uppercase tracking-wider font-semibold">Theme</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['site-default', 'system', 'light', 'dark'] as ThemeChoice[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setChoice(t)}
                    className={`px-2 py-1.5 rounded text-xs font-medium capitalize ${
                      choice === t ? 'bg-[#0667FD] text-white' : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {t === 'site-default' ? 'Default' : t}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

export function LatestUpdatesStrip({
  announcements,
  pillLabel,
  separator,
  tickerConfig,
  onSelectInEditor,
  isSelected,
  previewMode,
}: {
  announcements: AnnouncementRecord[];
  pillLabel?: string;
  separator?: string;
  tickerConfig?: import('../../shared/communication').TickerSettings;
  onSelectInEditor?: () => void;
  isSelected?: boolean;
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
      className={`flex items-center shrink-0 gap-4 pr-6 text-[#334155] dark:text-slate-300 whitespace-nowrap ${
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
            <span className="text-[#0667FD] dark:text-[#38BDF8] text-[10px]" aria-hidden="true">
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
            className="hover:text-[#0667FD] dark:hover:text-[#38BDF8] transition-colors inline-flex items-center gap-1"
          >
            <span className="font-semibold text-[#0F172A] dark:text-white">{a.label}:</span>{' '}
            <span>{a.text}</span>
          </Link>
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div
      role="region"
      aria-label={effectiveLabel}
      onClick={(e) => {
        if (onSelectInEditor) {
          e.preventDefault();
          e.stopPropagation();
          onSelectInEditor();
        }
      }}
      className={`bg-[#F8FAFC] dark:bg-[#021226] border-b border-[#E2E8F0] dark:border-[#103057] ${
        tickerConfig?.showOnMobile === false ? 'hidden sm:block' : ''
      } ${isSelected ? 'ring-2 ring-[#0667FD] ring-inset' : ''}`}
    >
      <div
        className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 flex items-center gap-3"
        style={{ minHeight: `${Math.max(32, tickerConfig?.heightPx || 38)}px` }}
      >
        <span
          className="text-white text-[11px] font-semibold px-3 py-0.5 rounded-full whitespace-nowrap shrink-0"
          style={{
            backgroundColor: tickerConfig?.pillBgColor || '#0667FD',
            color: tickerConfig?.pillTextColor || '#FFFFFF',
          }}
        >
          {effectiveLabel}
        </span>

        {/* Ticker Viewport */}
        <div
          className="ticker-viewport flex-1 min-w-0 overflow-hidden relative"
          style={{
            maskImage: 'linear-gradient(to right, transparent 0%, black 2%, black 98%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 2%, black 98%, transparent 100%)',
          }}
        >
          {shouldRotate ? (
            <div
              key={eligible[rotateIdx % eligible.length]?.id}
              className={`truncate text-[#334155] dark:text-slate-300 ${tickerConfig?.fadeTransition ? 'transition-opacity duration-300' : ''}`}
              style={{ fontSize: tickerConfig?.fontSize || '12px' }}
            >
              <Link
                href={previewMode ? '#' : eligible[rotateIdx % eligible.length].href}
                onClick={(e) => {
                  if (previewMode) e.preventDefault();
                }}
                className="hover:text-[#0667FD] dark:hover:text-[#38BDF8] transition-colors"
              >
                <span className="font-semibold text-[#0F172A] dark:text-white">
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

        {/* Accessible Pause / Resume toggle */}
        {!isStatic && (
          <button
            type="button"
            aria-label={paused ? 'Resume latest updates ticker' : 'Pause latest updates ticker'}
            aria-pressed={paused}
            title={paused ? 'Resume updates' : 'Pause updates'}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPaused((p) => !p);
            }}
            className="w-6 h-6 rounded-full border border-[#CBD5E1] dark:border-[#1E497A] bg-white dark:bg-[#041C3A] text-[#334155] dark:text-slate-200 hover:border-[#0667FD] flex items-center justify-center shrink-0 text-[10px] font-bold"
          >
            {paused ? '▶' : '❚❚'}
          </button>
        )}
      </div>
    </div>
  );
}

export function PublicFooter({
  settings,
  onSelectInEditor,
  isSelected,
  previewMode,
  previewEnabled,
  viewportMode,
}: {
  settings: SiteSettings;
  onSelectInEditor?: () => void;
  isSelected?: boolean;
  previewMode?: boolean;
  previewEnabled?: boolean;
  viewportMode?: 'desktop' | 'tablet' | 'mobile';
}) {
  const year = new Date().getFullYear();
  const idDesign = settings.templateDesign?.identity;
  const ftrDesign = settings.templateDesign?.footer;
  const rawCopyright = ftrDesign?.copyrightText || settings.footerCopyright || '© {year} Salikram Timalsina. All rights reserved.';
  const autoYear = ftrDesign?.autoCopyrightYear !== false;
  const displayCopyright = autoYear
    ? rawCopyright.replace(/\{year\}/gi, String(year)).replace(/\b20\d{2}\b/, (m) => (year >= Number(m) ? String(year) : m))
    : rawCopyright.replace(/\{year\}/gi, String(year));
  const footerLogo = isCustomLogoAsset(idDesign?.darkLogoUrl)
    ? idDesign!.darkLogoUrl
    : isCustomLogoAsset(idDesign?.logoUrl)
      ? idDesign!.logoUrl
      : null;
  const brandQuote = idDesign?.personalQuotation?.trim() || settings.tagline;
  const brandBio = idDesign?.shortIntro?.trim() || settings.bio;
  const optionalPhone = idDesign?.optionalPhone?.trim();

  const gridClass =
    previewMode && viewportMode === 'mobile'
      ? 'grid grid-cols-1 gap-6 pb-7'
      : previewMode && viewportMode === 'tablet'
        ? 'grid grid-cols-2 gap-6 pb-7'
        : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-8';

  const brandSpan = previewMode && viewportMode === 'tablet' ? 'col-span-2' : previewMode && viewportMode === 'mobile' ? '' : 'lg:col-span-4';
  const col2Span = previewMode && (viewportMode === 'mobile' || viewportMode === 'tablet') ? '' : 'lg:col-span-2';
  const col3Span = previewMode && (viewportMode === 'mobile' || viewportMode === 'tablet') ? '' : 'lg:col-span-2';
  const col4Span = previewMode && viewportMode === 'tablet' ? 'col-span-2' : previewMode && viewportMode === 'mobile' ? '' : 'lg:col-span-4';

  const showTempPreviewLink = !previewMode && import.meta.env.DEV && Boolean(previewEnabled);

  return (
    <footer
      onClick={(e) => {
        if (onSelectInEditor) {
          e.preventDefault();
          e.stopPropagation();
          onSelectInEditor();
        }
      }}
      className={`bg-[#012040] dark:bg-[#01132C] text-white mt-8 ${isSelected ? 'ring-2 ring-[#38BDF8] ring-inset' : ''}`}
    >
      <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-10 pb-6">
        <div className={gridClass}>
          <div className={`${brandSpan} space-y-3`}>
            <div className="flex items-center gap-2.5">
              {footerLogo ? (
                <img src={footerLogo} alt={settings.siteName} className="w-10 h-10 rounded-lg object-contain shrink-0" />
              ) : (
                <STLogoMark variant="white" size={40} initials={idDesign?.initials} />
              )}
              <div>
                <div className="font-display font-bold text-lg leading-tight">{settings.siteName}</div>
                {brandQuote && <div className="text-[11px] italic text-sky-300">&ldquo;{brandQuote}&rdquo;</div>}
              </div>
            </div>
            {brandBio && <p className="text-xs leading-relaxed text-slate-300 max-w-sm">{brandBio}</p>}
          </div>

          <div className={`${col2Span} space-y-2.5`}>
            <h3 className="font-display font-semibold text-sm text-white">Quick Links</h3>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {(settings.footerQuickLinks && settings.footerQuickLinks.length > 0
                ? settings.footerQuickLinks.filter((l) => l.visible !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                : settings.navigation.filter((n) => n.visible).map((n) => ({
                    id: n.id,
                    label: n.label,
                    href: n.href,
                    openInNewTab: n.openInNewTab,
                  }))
              ).map((n) => (
                <li key={n.id}>
                  <Link
                    href={previewMode ? '#' : n.href}
                    target={!previewMode && n.openInNewTab ? '_blank' : undefined}
                    rel={!previewMode && n.openInNewTab ? 'noopener noreferrer' : undefined}
                    onClick={(e) => {
                      if (previewMode) e.preventDefault();
                    }}
                    className="hover:text-white transition-colors inline-flex items-center gap-1.5"
                  >
                    <span className="text-sky-400">•</span> {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={`${col3Span} space-y-2.5`}>
            <h3 className="font-display font-semibold text-sm text-white">Information</h3>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {(settings.footerInfoLinks && settings.footerInfoLinks.length > 0
                ? settings.footerInfoLinks.filter((l) => l.visible !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                : [
                    { id: 'fi-contact', label: 'Contact', href: '/contact', openInNewTab: false },
                    { id: 'fi-privacy', label: 'Privacy Policy', href: '/privacy-policy', openInNewTab: false },
                    { id: 'fi-terms', label: 'Terms of Service', href: '/terms-of-service', openInNewTab: false },
                    { id: 'fi-sitemap', label: 'Sitemap', href: '/sitemap', openInNewTab: false },
                  ]
              ).map((l) => (
                <li key={l.id || l.href}>
                  <Link
                    href={previewMode ? '#' : l.href}
                    target={!previewMode && l.openInNewTab ? '_blank' : undefined}
                    rel={!previewMode && l.openInNewTab ? 'noopener noreferrer' : undefined}
                    onClick={(e) => {
                      if (previewMode) e.preventDefault();
                    }}
                    className="hover:text-white transition-colors inline-flex items-center gap-1.5"
                  >
                    <span className="text-sky-400">•</span> {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={`${col4Span} space-y-3`}>
            <h3 className="font-display font-semibold text-sm text-white">Let&apos;s Connect</h3>
            <div className="space-y-2 text-xs text-slate-300">
              <a
                href={previewMode ? '#' : `mailto:${settings.contactEmail}`}
                onClick={(e) => {
                  if (previewMode) e.preventDefault();
                }}
                className="flex items-center gap-2 hover:text-white transition-colors break-all"
              >
                <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>{settings.contactEmail}</span>
              </a>
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>{settings.location}</span>
              </div>
              {optionalPhone && (
                <a
                  href={previewMode ? '#' : `tel:${optionalPhone.replace(/\s+/g, '')}`}
                  onClick={(e) => {
                    if (previewMode) e.preventDefault();
                  }}
                  className="flex items-center gap-2 hover:text-white transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{optionalPhone}</span>
                </a>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              {settings.socialLinks
                .filter((s) => s.visible)
                .sort((a, b) => a.order - b.order)
                .map((s) => (
                  <a
                    key={s.id}
                    href={previewMode ? '#' : s.url}
                    target={previewMode ? undefined : '_blank'}
                    rel={previewMode ? undefined : 'noopener noreferrer'}
                    onClick={(e) => {
                      if (previewMode) e.preventDefault();
                    }}
                    aria-label={s.label}
                    style={{ backgroundColor: s.color }}
                    className="w-8 h-8 rounded-full text-white flex items-center justify-center hover:scale-105 transition-transform border border-white/15"
                  >
                    <SocialIcon platform={s.platform} className="w-3.5 h-3.5" />
                  </a>
                ))}
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 pt-5 text-center text-xs text-slate-400 space-y-1">
          <div>{displayCopyright}</div>
          {settings.footerCredit && (
            <div className="text-[11px] text-slate-400/80">{settings.footerCredit}</div>
          )}
        </div>

        {showTempPreviewLink && (
          <div className="border-t border-white/10 mt-3 pt-2.5 flex items-center justify-center">
            <Link
              href="/__preview/admin"
              className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#93C5FD] hover:text-white transition-colors"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Admin Console</span>
              <span className="text-[10px] text-slate-400">(Draft Preview)</span>
            </Link>
          </div>
        )}
      </div>
    </footer>
  );
}
