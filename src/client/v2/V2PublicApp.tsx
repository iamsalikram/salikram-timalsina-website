import React, { useEffect, useState } from 'react';
import { Monitor, Smartphone, Tablet, X } from 'lucide-react';
import type { PublicBootstrapData } from '../api';
import {
  LegalPage,
  NewsletterConfirmPage,
  NewsletterUnsubscribePage,
  RssFeedPage,
  SearchPage,
  SitemapPage,
} from '../pages/PublicPages';
import { useRouter } from '../router';
import { V2I18nProvider } from '../i18n/v2I18n';
import { mergeV2SiteConfig } from '../../shared/v2Defaults';
import {
  V2_PREVIEW_GUESTBOOK,
  V2_PREVIEW_LIFE_LATELY,
  V2_PREVIEW_LITERATURE,
  V2_PREVIEW_SOCIAL_POSTS,
  V2_PREVIEW_TRAVEL,
} from '../../shared/v2PreviewSeed';
import type { V2PublicBundle } from '../../shared/v2Types';
import { fetchV2PublicBundle } from '../v2Api';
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

export function V2PublicApp({
  data,
  isPreviewMode = false,
  devSwitcher,
  onExitPreview,
}: {
  data: PublicBootstrapData;
  isPreviewMode?: boolean;
  devSwitcher?: React.ReactNode;
  onExitPreview?: () => void;
}) {
  const { pathname, navigate } = useRouter();
  const [bundle, setBundle] = useState<V2PublicBundle | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  useEffect(() => {
    let active = true;
    fetchV2PublicBundle()
      .then((b) => {
        if (active) setBundle(b);
      })
      .catch(() => {
        if (active) setBundle(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const v2Config = mergeV2SiteConfig(bundle?.config);
  const allowSeedFallback = Boolean(isPreviewMode || import.meta.env.DEV);

  const literature =
    bundle?.literature && bundle.literature.length > 0
      ? bundle.literature
      : allowSeedFallback
      ? V2_PREVIEW_LITERATURE
      : [];
  const travel =
    bundle?.travel && bundle.travel.length > 0
      ? bundle.travel
      : allowSeedFallback
      ? V2_PREVIEW_TRAVEL
      : [];
  const socialPosts =
    bundle?.socialPosts && bundle.socialPosts.length > 0
      ? bundle.socialPosts
      : allowSeedFallback
      ? V2_PREVIEW_SOCIAL_POSTS
      : [];
  const guestbook =
    bundle?.guestbook && bundle.guestbook.length > 0
      ? bundle.guestbook
      : allowSeedFallback
      ? V2_PREVIEW_GUESTBOOK
      : [];
  const lifeLately =
    bundle?.lifeLately && bundle.lifeLately.length > 0
      ? bundle.lifeLately
      : allowSeedFallback
      ? V2_PREVIEW_LIFE_LATELY
      : [];

  // Normalize preview prefix if visited at /__preview/v2 or /admin/preview/v2
  const normalizedPath = (() => {
    let p = pathname.replace(/\/+$/, '') || '/';
    if (p === '/__preview/v2' || p === '/admin/preview/v2') return '/';
    if (p.startsWith('/__preview/v2/')) return p.slice('/__preview/v2'.length) || '/';
    if (p.startsWith('/admin/preview/v2/')) return p.slice('/admin/preview/v2'.length) || '/';
    return p;
  })();

  const segs = normalizedPath === '/' ? [] : normalizedPath.slice(1).split('/');
  const previewBlocked = isPreviewMode;

  const previewBanner = isPreviewMode ? (
    <div className="v2-no-print bg-[#FF7000] text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 z-50">
      <div className="flex items-center gap-2 font-semibold">
        <span>PREVIEW MODE — Version 2.0 (Not Published Live)</span>
        <span className="hidden sm:inline opacity-90">· Real emails & submissions paused</span>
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
  ) : (
    devSwitcher
  );

  // Full-bleed Welcome Cover
  if (normalizedPath === '/welcome') {
    return (
      <V2I18nProvider defaultLocale={v2Config.defaultLocale} overrides={bundle?.translations}>
        {previewBanner}
        <V2WelcomePage
          settings={data.settings}
          v2Config={v2Config}
          onEnter={() => navigate('/')}
        />
      </V2I18nProvider>
    );
  }

  let darkBody = false;
  let content: React.ReactNode;

  if (normalizedPath === '/') {
    content = (
      <V2HomePage
        data={data}
        v2Config={v2Config}
        literature={literature}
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
    content = <LegalPage data={data} slug="privacy-policy" />;
  } else if (normalizedPath === '/terms-of-service') {
    content = <LegalPage data={data} slug="terms-of-service" />;
  } else if (normalizedPath === '/sitemap') {
    content = <SitemapPage data={data} />;
  } else if (normalizedPath === '/rss') {
    content = <RssFeedPage data={data} />;
  } else if (normalizedPath === '/newsletter/confirm') {
    content = <NewsletterConfirmPage data={data} />;
  } else if (normalizedPath === '/newsletter/unsubscribe') {
    content = <NewsletterUnsubscribePage data={data} />;
  } else {
    content = (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-4">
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
    <V2Shell
      settings={data.settings}
      v2Config={v2Config}
      darkBody={darkBody}
      previewBanner={previewBanner}
    >
      {content}
    </V2Shell>
  );

  return (
    <V2I18nProvider defaultLocale={v2Config.defaultLocale} overrides={bundle?.translations}>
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
