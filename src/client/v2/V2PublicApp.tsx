import React, { useEffect, useState } from 'react';
import { Monitor, RotateCcw, Smartphone, Tablet, X } from 'lucide-react';
import type { PublicBootstrapData } from '../api';
import {
  LegalPage,
  NewsletterConfirmPage,
  NewsletterUnsubscribePage,
  RssFeedPage,
  SearchPage,
  SitemapPage,
} from '../components/PublicUtilityPages';
import { useRouter } from '../router';
import { V2I18nProvider } from '../i18n/v2I18n';
import { mergeV2SiteConfig } from '../../shared/v2Defaults';
import { resolveSiteIdentity } from '../../shared/v2Identity';
import type { V2PublicBundle } from '../../shared/v2Types';
import { fetchSitePreviewBundle, fetchV2PublicBundle } from '../v2Api';
import { V2BrandLogo } from './components/V2BrandMark';
import { V2Shell } from './components/V2Shell';
import { V2WelcomePage } from './pages/V2WelcomePage';
import { V2HomePage } from './pages/V2HomePage';
import { V2AboutPage } from './pages/V2AboutPage';
import { V2ArticlesPage } from './pages/V2ArticlesPage';
import { V2ArticleReaderPage } from './pages/V2ArticleReaderPage';
import { V2LiteraturePage } from './pages/V2LiteraturePage';
import { V2TravelPage } from './pages/V2TravelPage';
import { V2PhotographyPage } from './pages/V2PhotographyPage';
import { V2VideosPage } from './pages/V2VideosPage';
import { V2LearningResourcesPage } from './pages/V2LearningResourcesPage';
import { V2DownloadsPage } from './pages/V2DownloadsPage';
import { V2SocialWallPage } from './pages/V2SocialWallPage';
import { V2ContactGuestbookPage } from './pages/V2ContactGuestbookPage';
import { V2LifeLatelyPage } from './pages/V2LifeLatelyPage';

const ENTER_TRANSITION_MS = 900;

function shouldShowWelcomeInitially(pathname: string, isPreviewMode: boolean): boolean {
  if (isPreviewMode) return false;
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/welcome') return true;
  if (clean !== '/') return false;
  if (typeof window === 'undefined') return true;
  try {
    if (window.localStorage.getItem('st_skip_welcome') === '1') return false;
    if (window.sessionStorage.getItem('st_entered_space') === '1') return false;
  } catch {
    return true;
  }
  return true;
}

export function DigitalSpaceApp({
  data,
  isPreviewMode = false,
  onExitPreview,
}: {
  data: PublicBootstrapData;
  isPreviewMode?: boolean;
  onExitPreview?: () => void;
}) {
  const { pathname, navigate } = useRouter();
  const [bundle, setBundle] = useState<V2PublicBundle | null>(null);
  const [previewAuthError, setPreviewAuthError] = useState<string | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [enteredSession, setEnteredSession] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('st_entered_space') === '1';
    } catch {
      return false;
    }
  });
  const [transitioning, setTransitioning] = useState(false);
  const [justEntered, setJustEntered] = useState(false);

  const isDevPreviewRoute = Boolean(
    import.meta.env.DEV &&
      (pathname === '/__preview/site' ||
        pathname.startsWith('/__preview/site/') ||
        pathname === '/__preview/v2' ||
        pathname.startsWith('/__preview/v2/'))
  );

  useEffect(() => {
    let active = true;
    const loader = isPreviewMode
      ? fetchSitePreviewBundle({ previewDemo: isDevPreviewRoute })
      : fetchV2PublicBundle();

    loader
      .then((b) => {
        if (!active) return;
        setBundle(b);
        setPreviewAuthError(null);
      })
      .catch((err) => {
        if (!active) return;
        setBundle(null);
        if (isPreviewMode) {
          setPreviewAuthError((err as Error)?.message || 'Authentication required to view draft preview.');
        }
      });
    return () => {
      active = false;
    };
  }, [isPreviewMode, isDevPreviewRoute]);

  const v2Config = mergeV2SiteConfig(bundle?.config);
  const identity = resolveSiteIdentity(v2Config, data.settings);

  // Sync custom CMS icons, description, OpenGraph & social sharing metadata from Site Identity
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const upsertMeta = (selector: string, attrs: Record<string, string>, content: string) => {
      if (!content) return;
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };
    const upsertLink = (selector: string, attrs: Record<string, string>, href: string) => {
      if (!href) return;
      let link = document.head.querySelector(selector) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        for (const [k, v] of Object.entries(attrs)) link.setAttribute(k, v);
        document.head.appendChild(link);
      }
      link.href = href;
    };

    upsertLink('link[rel="icon"]:not([sizes])', { rel: 'icon' }, identity.faviconUrl);
    upsertLink('link[rel="icon"][sizes="192x192"]', { rel: 'icon', sizes: '192x192' }, identity.browserIconUrl);
    upsertLink('link[rel="icon"][sizes="512x512"]', { rel: 'icon', sizes: '512x512' }, identity.appIconUrl);
    upsertLink('link[rel="apple-touch-icon"]', { rel: 'apple-touch-icon' }, identity.appleTouchIconUrl);

    if (identity.siteDisplayName) {
      upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name' }, identity.siteDisplayName);
      if (pathname === '/' || pathname === '/welcome' || pathname.startsWith('/__preview/site')) {
        document.title = identity.siteDisplayName;
        upsertMeta('meta[property="og:title"]', { property: 'og:title' }, identity.siteDisplayName);
        upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, identity.siteDisplayName);
      }
    }
    if (identity.websiteDescription) {
      upsertMeta('meta[name="description"]', { name: 'description' }, identity.websiteDescription);
      upsertMeta('meta[property="og:description"]', { property: 'og:description' }, identity.websiteDescription);
      upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, identity.websiteDescription);
    }
    if (identity.socialShareImageUrl) {
      upsertMeta('meta[property="og:image"]', { property: 'og:image' }, identity.socialShareImageUrl);
      upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, identity.socialShareImageUrl);
    }
  }, [
    identity.faviconUrl,
    identity.browserIconUrl,
    identity.appIconUrl,
    identity.appleTouchIconUrl,
    identity.siteDisplayName,
    identity.websiteDescription,
    identity.socialShareImageUrl,
    pathname,
  ]);

  const literature = bundle?.literature || [];
  const travel = bundle?.travel || [];
  const socialPosts = bundle?.socialPosts || [];
  const guestbook = bundle?.guestbook || [];
  const lifeLately = bundle?.lifeLately || [];

  // Normalize preview path prefix when opened from Admin Console
  const normalizedPath = (() => {
    const p = pathname.replace(/\/+$/, '') || '/';
    if (p === '/__preview/site' || p === '/admin/preview/site' || p === '/__preview/v2' || p === '/admin/preview/v2') return '/';
    if (p.startsWith('/__preview/site/')) return p.slice('/__preview/site'.length) || '/';
    if (p.startsWith('/admin/preview/site/')) return p.slice('/admin/preview/site'.length) || '/';
    if (p.startsWith('/__preview/v2/')) return p.slice('/__preview/v2'.length) || '/';
    if (p.startsWith('/admin/preview/v2/')) return p.slice('/admin/preview/v2'.length) || '/';
    return p;
  })();

  const segs = normalizedPath === '/' ? [] : normalizedPath.slice(1).split('/');
  const previewBlocked = isPreviewMode;

  const isWelcomeEligible =
    normalizedPath === '/welcome' ||
    (normalizedPath === '/' &&
      !enteredSession &&
      v2Config.welcome.enabled !== false &&
      shouldShowWelcomeInitially(normalizedPath, isPreviewMode));

  const triggerEnterSpace = (skipNext: boolean) => {
    if (transitioning) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const motionOff = v2Config.welcome.motionEnabled === false || v2Config.welcome.animationEnabled === false;

    try {
      window.sessionStorage.setItem('st_entered_space', '1');
      if (skipNext) window.localStorage.setItem('st_skip_welcome', '1');
    } catch {
      // ignore storage errors
    }

    const focusHomeHeading = () => {
      window.requestAnimationFrame(() => {
        const heading = document.querySelector<HTMLElement>('main h1');
        if (heading) {
          if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
          heading.classList.add('outline-none', 'focus:outline-none');
          heading.focus({ preventScroll: true });
        }
      });
    };

    if (reducedMotion || motionOff) {
      setEnteredSession(true);
      if (normalizedPath === '/welcome') navigate('/');
      window.setTimeout(focusHomeHeading, 40);
      return;
    }

    setTransitioning(true);
    setJustEntered(true);
    window.setTimeout(() => {
      setEnteredSession(true);
      setTransitioning(false);
      if (normalizedPath === '/welcome') navigate('/');
      focusHomeHeading();
      window.setTimeout(() => setJustEntered(false), 500);
    }, ENTER_TRANSITION_MS);
  };

  const previewBanner = isPreviewMode ? (
    <div className="v2-no-print bg-[#FF7000] text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 z-50">
      <div className="flex items-center gap-2 font-semibold">
        <span>Draft Preview — {identity.siteDisplayName}</span>
        <span className="hidden sm:inline opacity-90">· Public submissions paused</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="hidden md:flex items-center gap-1 bg-black/15 rounded-lg p-0.5">
          {([
            ['desktop', Monitor, 'Desktop'],
            ['tablet', Tablet, 'Tablet'],
            ['mobile', Smartphone, 'Mobile'],
          ] as const).map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPreviewViewport(mode)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                previewViewport === mode ? 'bg-white text-[#081B32]' : 'text-white/90 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => navigate('/welcome')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white font-semibold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Replay Welcome</span>
        </button>
        {onExitPreview && (
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#081B32] hover:bg-[#0D223B] text-white font-semibold"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit Preview</span>
          </button>
        )}
      </div>
    </div>
  ) : null;

  if (isPreviewMode && previewAuthError) {
    return (
      <div className="min-h-screen bg-[#081B32] text-white flex flex-col">
        {previewBanner}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0D223B] border border-white/15 p-6 text-center space-y-4 shadow-xl">
            <p className="text-xs font-bold tracking-[0.18em] text-[#FF7000] uppercase">Draft Preview Restricted</p>
            <h1 className="font-v2-serif font-bold text-xl">Administrator Sign-In Required</h1>
            <p className="text-xs text-slate-300 leading-relaxed">{previewAuthError}</p>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="px-5 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold"
              >
                Return to Admin Console
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const showWelcomeOverlay = isWelcomeEligible || transitioning;

  let darkBody = false;
  let content: React.ReactNode;

  if (normalizedPath === '/' || normalizedPath === '/welcome') {
    content = (
      <V2HomePage
        data={data}
        v2Config={v2Config}
        literature={literature}
        socialPosts={socialPosts}
        previewBlocked={previewBlocked}
      />
    );
  } else if (normalizedPath === '/about') {
    content = <V2AboutPage v2Config={v2Config} />;
  } else if (normalizedPath === '/articles') {
    content = <V2ArticlesPage data={data} v2Config={v2Config} previewBlocked={previewBlocked} />;
  } else if (segs.length === 2 && segs[0] === 'articles') {
    content = (
      <V2ArticleReaderPage
        data={data}
        v2Config={v2Config}
        slug={segs[1]}
        previewBlocked={previewBlocked}
      />
    );
  } else if (normalizedPath === '/literature') {
    content = (
      <V2LiteraturePage
        v2Config={v2Config}
        items={literature}
        previewBlocked={previewBlocked}
      />
    );
  } else if (segs.length === 2 && segs[0] === 'literature') {
    content = (
      <V2LiteraturePage
        v2Config={v2Config}
        items={literature}
        activeSlug={segs[1]}
        previewBlocked={previewBlocked}
      />
    );
  } else if (normalizedPath === '/travel' || (segs.length === 2 && segs[0] === 'travel')) {
    content = <V2TravelPage v2Config={v2Config} destinations={travel} />;
  } else if (normalizedPath === '/gallery' || normalizedPath === '/photos') {
    content = <V2PhotographyPage data={data} v2Config={v2Config} />;
  } else if (segs.length === 2 && (segs[0] === 'gallery' || segs[0] === 'photos')) {
    content = <V2PhotographyPage data={data} v2Config={v2Config} albumSlug={segs[1]} />;
  } else if (normalizedPath === '/videos') {
    darkBody = true;
    content = <V2VideosPage data={data} v2Config={v2Config} />;
  } else if (segs.length === 2 && segs[0] === 'videos') {
    darkBody = true;
    content = <V2VideosPage data={data} v2Config={v2Config} videoSlug={segs[1]} />;
  } else if (normalizedPath === '/resources' || normalizedPath === '/learning-resources') {
    content = <V2LearningResourcesPage documents={data.documents} v2Config={v2Config} />;
  } else if (normalizedPath === '/documents' || normalizedPath === '/downloads') {
    content = <V2DownloadsPage documents={data.documents} v2Config={v2Config} />;
  } else if (segs.length === 2 && (segs[0] === 'documents' || segs[0] === 'downloads')) {
    content = <V2DownloadsPage documents={data.documents} v2Config={v2Config} />;
  } else if (normalizedPath === '/social' || normalizedPath === '/social-wall') {
    content = <V2SocialWallPage socialPosts={socialPosts} settings={data.settings} v2Config={v2Config} />;
  } else if (normalizedPath === '/contact' || normalizedPath === '/guestbook') {
    content = (
      <V2ContactGuestbookPage
        settings={data.settings}
        v2Config={v2Config}
        guestbook={guestbook}
        turnstileSiteKey={data.turnstileSiteKey || undefined}
        previewBlocked={previewBlocked}
      />
    );
  } else if (normalizedPath === '/life-lately') {
    content = <V2LifeLatelyPage items={lifeLately} articles={data.articles} v2Config={v2Config} />;
  } else if (normalizedPath === '/search') {
    content = <SearchPage data={data} />;
  } else if (normalizedPath === '/privacy-policy') {
    content = <LegalPage data={data} slug="privacy-policy" customHtml={v2Config.legalContent?.privacyHtml} />;
  } else if (normalizedPath === '/terms-of-service') {
    content = <LegalPage data={data} slug="terms-of-service" customHtml={v2Config.legalContent?.termsHtml} />;
  } else if (normalizedPath === '/disclaimer') {
    content = <LegalPage data={data} slug="disclaimer" customHtml={v2Config.legalContent?.disclaimerHtml} />;
  } else if (normalizedPath === '/sitemap') {
    content = <SitemapPage data={data} pageVisibility={v2Config.pageVisibility} />;
  } else if (normalizedPath === '/rss') {
    content = <RssFeedPage data={data} />;
  } else if (normalizedPath === '/newsletter/confirm') {
    content = <NewsletterConfirmPage data={data} />;
  } else if (normalizedPath === '/newsletter/unsubscribe') {
    content = <NewsletterUnsubscribePage data={data} />;
  } else {
    content = (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-4">
        <div className="flex justify-center">
          <V2BrandLogo
            variant="light"
            sizePx={56}
            mobileSizePx={48}
            showName={false}
            logoUrl={identity.headerLogoLightUrl}
            mobileLogoUrl={identity.mobileLogoUrl}
            name={identity.displayPersonalName}
          />
        </div>
        <p className="text-xs font-bold tracking-[0.18em] text-[#FF7000] uppercase">404</p>
        <h1 className="font-v2-serif font-bold text-3xl text-[#0B1930] dark:text-white">Page Not Found</h1>
        <p className="text-sm text-[#64748B] dark:text-slate-400">
          The page you are looking for does not exist or has moved.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold"
        >
          Return Home
        </button>
      </div>
    );
  }

  const wrappedShell = (
    <div
      className={justEntered ? 'ds-home-reveal' : undefined}
      {...(showWelcomeOverlay ? { inert: true as unknown as boolean } : {})}
      aria-hidden={showWelcomeOverlay ? true : undefined}
    >
      <V2Shell
        settings={data.settings}
        v2Config={v2Config}
        darkBody={darkBody}
        previewBanner={previewBanner}
      >
        {content}
      </V2Shell>
    </div>
  );

  return (
    <V2I18nProvider defaultLocale={v2Config.defaultLocale} overrides={bundle?.translations}>
      {/* Keep the real homepage mounted underneath (inert) while Welcome overlays and zooms away */}
      {showWelcomeOverlay && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {previewBanner}
          <V2WelcomePage
            settings={data.settings}
            v2Config={v2Config}
            exiting={transitioning}
            onEnter={triggerEnterSpace}
          />
        </div>
      )}
      {isPreviewMode && previewViewport !== 'desktop' ? (
        <div className="min-h-screen bg-[#0B1E35] flex flex-col items-center">
          <div
            className={`w-full shadow-2xl border-x border-white/15 bg-white dark:bg-[#071526] transition-all ${
              previewViewport === 'mobile' ? 'max-w-[390px]' : 'max-w-[768px]'
            }`}
          >
            {wrappedShell}
          </div>
        </div>
      ) : (
        wrappedShell
      )}
    </V2I18nProvider>
  );
}

// Re-export under previous alias only if referenced internally during refactor
export { DigitalSpaceApp as V2PublicApp };
