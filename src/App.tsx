import React, { Suspense, useCallback, useEffect, useState } from 'react';
import {
  createAdminClient,
  fetchAdminPublicPreview,
  fetchPublicBootstrap,
  fetchPublicMaintenanceStatus,
  trackPublicPageView,
  type PublicBootstrapData,
} from './client/api';
import { HomePageRenderer } from './client/components/HomeSections';
import { MaintenanceView } from './client/components/MaintenanceView';
import {
  AboutPage,
  ArticleDetailPage,
  ArticlesListPage,
  ContactPage,
  CustomOrNotFoundPage,
  DocumentDetailPage,
  DocumentsListPage,
  GalleryAlbumPage,
  GalleryListPage,
  LegalPage,
  NewsletterConfirmPage,
  NewsletterUnsubscribePage,
  SearchPage,
  SitemapPage,
  VideoDetailPage,
  VideosPage,
} from './client/pages/PublicPages';
import { RouterProvider, useRouter } from './client/router';
import { applyRouteSeo } from './client/seo';
import { ThemeProvider } from './client/theme';
import { evaluateMaintenanceForPath } from './shared/maintenance';
import type { HomeLayoutDocument } from './shared/types';

const AdminContainer = React.lazy(() =>
  import('./client/pages/AdminContainer').then((m) => ({ default: m.AdminContainer }))
);

interface IframePreviewState {
  layout: HomeLayoutDocument | null;
  viewportMode: 'desktop' | 'tablet' | 'mobile';
  selectedBlockId: string | null;
  themeMode: 'light' | 'dark' | null;
}

function AppRoutes() {
  const { pathname, query, navigate } = useRouter();
  const [publicData, setPublicData] = useState<PublicBootstrapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [devPreviewOriginalSite, setDevPreviewOriginalSite] = useState(false);
  const [restoringFromMaint, setRestoringFromMaint] = useState(false);
  const [iframeDraft, setIframeDraft] = useState<IframePreviewState>({
    layout: null,
    viewportMode: 'desktop',
    selectedBlockId: null,
    themeMode: null,
  });

  const isAdminHostname =
    typeof window !== 'undefined' && window.location.hostname.toLowerCase().startsWith('admin.');
  const isIframePreview = query.get('iframePreview') === '1' && (isAdminHostname || import.meta.env.DEV);
  const previewHomeDraft = import.meta.env.DEV && query.get('previewHome') === '1';
  const previewSiteQuery = import.meta.env.DEV && query.get('previewSite') === '1';

  const reloadPublicData = useCallback(() => {
    if (isAdminHostname && !isIframePreview) {
      return Promise.resolve();
    }
    if (isIframePreview && isAdminHostname) {
      return fetchAdminPublicPreview()
        .then((d) => {
          setPublicData(d);
          setLoadError(null);
        })
        .catch((e) => setLoadError((e as Error).message));
    }
    if (isIframePreview && import.meta.env.DEV && query.get('previewDemo') === '1') {
      return fetchAdminPublicPreview({ previewDemo: true })
        .then((d) => {
          setPublicData(d);
          setLoadError(null);
        })
        .catch((e) => setLoadError((e as Error).message));
    }
    return fetchPublicBootstrap(previewHomeDraft)
      .then((d) => {
        setPublicData(d);
        setLoadError(null);
      })
      .catch((e) => setLoadError((e as Error).message));
  }, [isIframePreview, isAdminHostname, previewHomeDraft, query]);

  useEffect(() => {
    if (isAdminHostname && !isIframePreview) return;
    reloadPublicData();
  }, [isAdminHostname, isIframePreview, reloadPublicData]);

  // Listen to Home Manager draft updates when rendered inside the isolated preview iframe
  useEffect(() => {
    if (!isIframePreview) return;
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const data = ev.data as {
        type?: string;
        layout?: HomeLayoutDocument;
        viewportMode?: 'desktop' | 'tablet' | 'mobile';
        selectedBlockId?: string | null;
        themeMode?: 'light' | 'dark';
      };
      if (data?.type === 'cms-home-draft-preview' && data.layout) {
        setIframeDraft({
          layout: data.layout,
          viewportMode: data.viewportMode || 'desktop',
          selectedBlockId: data.selectedBlockId || null,
          themeMode: data.themeMode || null,
        });
      }
    };
    window.addEventListener('message', onMessage);
    window.parent?.postMessage({ type: 'cms-home-draft-ready' }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, [isIframePreview]);

  const isAdminPreviewRoute =
    import.meta.env.DEV && (pathname === '/__preview/admin' || pathname.startsWith('/__preview/admin/'));
  const isProtectedAdminRoute =
    (isAdminHostname && !isIframePreview) || pathname === '/admin' || pathname.startsWith('/admin/') || (pathname === '/home-manager' && !isIframePreview);

  // Open-tab live Maintenance switching: continuously verify public maintenance status while visible + on focus/visibilitychange
  useEffect(() => {
    if (isAdminPreviewRoute || isProtectedAdminRoute || isIframePreview || !publicData) return;

    const currentMaintState = Boolean(publicData.settings.maintenanceMode);
    let cancelled = false;

    const checkStatus = () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      fetchPublicMaintenanceStatus()
        .then((st) => {
          if (cancelled) return;
          if (st.maintenanceActive !== currentMaintState) {
            setDevPreviewOriginalSite(false);
            reloadPublicData();
          }
        })
        .catch(() => {});
    };

    const poll = setInterval(checkStatus, 2500);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkStatus();
    };
    window.addEventListener('focus', checkStatus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearInterval(poll);
      window.removeEventListener('focus', checkStatus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdminPreviewRoute, isProtectedAdminRoute, isIframePreview, publicData, reloadPublicData]);

  // Apply SEO tags and lightweight privacy-respecting pageview telemetry on public routes
  useEffect(() => {
    if (isAdminPreviewRoute || isProtectedAdminRoute || isIframePreview || !publicData) return;
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    const homeSeo = publicData.homeLayout?.seo;
    applyRouteSeo({
      title:
        cleanPath === '/'
          ? homeSeo?.title || `${publicData.settings.siteName} — "${publicData.settings.tagline}"`
          : `${publicData.settings.siteName} — ${cleanPath.replace(/^\//, '').replace(/-/g, ' ')}`,
      description: homeSeo?.description || publicData.settings.bio,
      canonicalPath: cleanPath,
      domain: publicData.settings.domain,
      robots: homeSeo?.robots || 'index, follow',
      ogImage: homeSeo?.ogImage,
    });
    if (!publicData.settings.maintenanceMode) {
      trackPublicPageView({ path: cleanPath });
    }
  }, [pathname, publicData, isAdminPreviewRoute, isProtectedAdminRoute, isIframePreview]);

  const adminFallback = (
    <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] dark:bg-[#011631] text-xs font-medium text-slate-500 dark:text-slate-300">
      Loading Administration Console...
    </div>
  );

  // Isolated dev preview admin route — compiled out in production
  if (isAdminPreviewRoute) {
    return (
      <ThemeProvider siteDefault="light">
        <Suspense fallback={adminFallback}>
          <AdminContainer previewDemo={true} onPublicDataChanged={reloadPublicData} />
        </Suspense>
      </ThemeProvider>
    );
  }

  // Protected live Admin Console & Home Manager routes (never blocked by public bootstrap or maintenance)
  if ((isAdminHostname && !isIframePreview) || pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <ThemeProvider siteDefault="light">
        <Suspense fallback={adminFallback}>
          <AdminContainer
            previewDemo={false}
            initialModule={pathname === '/home-manager' || pathname === '/admin/home-manager' ? 'home-manager' : undefined}
            onPublicDataChanged={reloadPublicData}
          />
        </Suspense>
      </ThemeProvider>
    );
  }

  if (pathname === '/home-manager' && !isIframePreview) {
    return (
      <ThemeProvider siteDefault="light">
        <Suspense fallback={adminFallback}>
          <AdminContainer previewDemo={false} initialModule="home-manager" onPublicDataChanged={reloadPublicData} />
        </Suspense>
      </ThemeProvider>
    );
  }

  // Isolated Home Manager draft preview inside responsive iframe (loads published baseline via protected admin preview endpoint)
  if (isIframePreview) {
    if (loadError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-[#0F172A] p-6">
          <div className="max-w-md text-center space-y-2">
            <h1 className="font-display font-bold text-sm">Unable to load preview</h1>
            <p className="text-xs text-slate-500">{loadError}</p>
            <button
              type="button"
              onClick={() => reloadPublicData()}
              className="px-3 py-1.5 rounded-lg bg-[#155EEF] text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    if (!publicData) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-[#0F172A]">
          <div className="text-xs font-medium text-slate-500">Loading Preview...</div>
        </div>
      );
    }
    const activeLayout = iframeDraft.layout || publicData.homeLayout;
    return (
      <ThemeProvider siteDefault={iframeDraft.themeMode || publicData.settings.defaultTheme}>
        <HomePageRenderer
          layout={activeLayout}
          settings={publicData.settings}
          announcements={publicData.announcements}
          articles={publicData.articles}
          videos={publicData.videos}
          albums={publicData.albums}
          documents={publicData.documents}
          adSlots={publicData.adSlots}
          adItems={publicData.adItems}
          editorMode={true}
          viewportMode={iframeDraft.viewportMode}
          selectedBlockId={iframeDraft.selectedBlockId}
          onSelectBlock={(blockId) => {
            window.parent?.postMessage({ type: 'cms-home-draft-select', blockId }, window.location.origin);
          }}
          previewEnabled={publicData.previewEnabled}
        />
      </ThemeProvider>
    );
  }

  // ==================== PUBLIC WEBSITE ROUTES ====================
  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-[#0F172A] p-6">
        <div className="max-w-md text-center space-y-2">
          <h1 className="font-display font-bold text-lg">Unable to load site data</h1>
          <p className="text-xs text-slate-500">{loadError}</p>
          <button
            type="button"
            onClick={() => reloadPublicData()}
            className="px-4 py-2 rounded-lg bg-[#155EEF] text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!publicData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-[#0F172A]">
        <div className="text-xs font-medium text-slate-500">Loading Salikram Timalsina...</div>
      </div>
    );
  }

  const devBypassAllowed =
    import.meta.env.DEV &&
    Boolean(publicData.previewEnabled) &&
    (devPreviewOriginalSite || previewSiteQuery);

  const handleDevDisableMaintenance = async () => {
    if (!(import.meta.env.DEV && publicData.previewEnabled)) return;
    setRestoringFromMaint(true);
    try {
      const client = createAdminClient({ previewDemo: true });
      await client.disableMaintenance();
      setDevPreviewOriginalSite(false);
      await reloadPublicData();
      if (previewSiteQuery) {
        navigate('/');
      }
    } finally {
      setRestoringFromMaint(false);
    }
  };

  const maintForPath = evaluateMaintenanceForPath(publicData.settings, pathname);
  if (maintForPath.activeForPath && !devBypassAllowed) {
    return (
      <ThemeProvider siteDefault={publicData.settings.defaultTheme}>
        <MaintenanceView
          settings={publicData.settings}
          serverNowIso={publicData.serverNowIso}
          previewEnabled={Boolean(publicData.previewEnabled)}
          restoring={restoringFromMaint}
          onPreviewOriginalSite={() => {
            if (import.meta.env.DEV && publicData.previewEnabled) {
              setDevPreviewOriginalSite(true);
              navigate('/?previewSite=1');
            }
          }}
          onDisableMaintenance={handleDevDisableMaintenance}
          onOpenAdminConsole={() => {
            if (import.meta.env.DEV && publicData.previewEnabled) {
              navigate('/__preview/admin');
            }
          }}
          onOpenGeneralSettings={() => {
            if (import.meta.env.DEV && publicData.previewEnabled) {
              navigate('/__preview/admin/settings');
            }
          }}
        />
      </ThemeProvider>
    );
  }

  const clean = pathname.replace(/\/+$/, '') || '/';
  const segs = clean === '/' ? [] : clean.slice(1).split('/');
  const tplDesign = publicData.settings.templateDesign;

  let pageView: React.ReactNode;
  if (clean === '/') {
    pageView = (
      <HomePageRenderer
        layout={publicData.homeLayout}
        settings={publicData.settings}
        announcements={publicData.announcements}
        articles={publicData.articles}
        videos={publicData.videos}
        albums={publicData.albums}
        documents={publicData.documents}
        adSlots={publicData.adSlots}
        adItems={publicData.adItems}
        previewEnabled={publicData.previewEnabled}
        turnstileSiteKey={publicData.turnstileSiteKey || undefined}
      />
    );
  } else if (clean === '/about') {
    pageView = <AboutPage data={publicData} />;
  } else if (clean === '/articles') {
    pageView = <ArticlesListPage data={publicData} />;
  } else if (segs.length === 2 && segs[0] === 'articles') {
    pageView = <ArticleDetailPage data={publicData} slug={segs[1]} />;
  } else if (clean === '/videos') {
    pageView = <VideosPage data={publicData} />;
  } else if (segs.length === 2 && segs[0] === 'videos') {
    pageView = <VideoDetailPage data={publicData} slug={segs[1]} />;
  } else if (clean === '/gallery') {
    pageView = <GalleryListPage data={publicData} />;
  } else if (segs.length === 2 && segs[0] === 'gallery') {
    pageView = <GalleryAlbumPage data={publicData} slug={segs[1]} />;
  } else if (clean === '/documents') {
    pageView = <DocumentsListPage data={publicData} />;
  } else if (segs.length === 2 && segs[0] === 'documents') {
    pageView = <DocumentDetailPage data={publicData} slug={segs[1]} />;
  } else if (clean === '/contact') {
    pageView = <ContactPage data={publicData} />;
  } else if (clean === '/search') {
    pageView = <SearchPage data={publicData} />;
  } else if (clean === '/privacy-policy') {
    pageView = <LegalPage data={publicData} slug="privacy-policy" />;
  } else if (clean === '/terms-of-service') {
    pageView = <LegalPage data={publicData} slug="terms-of-service" />;
  } else if (clean === '/sitemap') {
    pageView = <SitemapPage data={publicData} />;
  } else if (clean === '/newsletter/confirm') {
    pageView = <NewsletterConfirmPage data={publicData} />;
  } else if (clean === '/newsletter/unsubscribe') {
    pageView = <NewsletterUnsubscribePage data={publicData} />;
  } else if (segs.length === 1) {
    pageView = <CustomOrNotFoundPage data={publicData} slug={segs[0]} />;
  } else {
    pageView = <CustomOrNotFoundPage data={publicData} slug="__not_found__" />;
  }

  return (
    <ThemeProvider siteDefault={tplDesign?.darkMode?.defaultMode || publicData.settings.defaultTheme}>
      {tplDesign?.customCss?.enabled && tplDesign.customCss.cssText?.trim() && (
        <style id="cms-custom-template-css">
          {tplDesign.customCss.cssText.replace(/<\/style/gi, '')}
        </style>
      )}
      <div
        style={
          tplDesign
            ? ({
                '--cms-primary': tplDesign.colors?.primaryBlue || publicData.settings.primaryColor,
                '--cms-accent': tplDesign.colors?.accentSky || publicData.settings.accentColor,
                '--cms-reading-width': `${tplDesign.layout?.articleReadingWidthPx || 760}px`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {publicData.settings.maintenanceMode && devBypassAllowed && (
          <div className="bg-[#01132C] text-white border-b border-[#155EEF]/50 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-amber-200">
                Previewing Original Website (Maintenance Mode is still Active for visitors)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDevPreviewOriginalSite(false);
                  navigate('/');
                }}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-semibold"
              >
                View Maintenance Page
              </button>
              <button
                type="button"
                onClick={() => navigate('/__preview/admin')}
                className="px-2.5 py-1 rounded bg-[#0667FD] hover:bg-[#155EEF] text-white font-semibold"
              >
                Open Admin Console
              </button>
              <button
                type="button"
                disabled={restoringFromMaint}
                onClick={handleDevDisableMaintenance}
                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50"
              >
                {restoringFromMaint ? 'Restoring...' : 'End Maintenance'}
              </button>
            </div>
          </div>
        )}
        {pageView}
      </div>
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <AppRoutes />
    </RouterProvider>
  );
}
