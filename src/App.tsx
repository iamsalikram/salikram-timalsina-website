import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  createAdminClient,
  fetchAdminPublicPreview,
  fetchPublicBootstrap,
  fetchPublicMaintenanceStatus,
  trackPublicPageView,
  type PublicBootstrapData,
} from './client/api';
import { MaintenanceView } from './client/components/MaintenanceView';
import { V2I18nProvider } from './client/i18n/v2I18n';
import { RouterProvider, useRouter } from './client/router';
import { applyRouteSeo } from './client/seo';
import { ThemeProvider } from './client/theme';
import { DigitalSpaceApp } from './client/v2/V2PublicApp';
import { V2WelcomePage } from './client/v2/pages/V2WelcomePage';
import { DEFAULT_SITE_SETTINGS } from './shared/defaults';
import { evaluateMaintenanceForPath } from './shared/maintenance';
import { buildRouteSeoData } from './shared/seoServer';
import { DEFAULT_V2_SITE_CONFIG } from './shared/v2Defaults';
import { SALIKRAM_ASSET_URLS } from './shared/salikramTemplateAssets';

const AdminContainer = React.lazy(() =>
  import('./client/pages/AdminContainer').then((m) => ({ default: m.AdminContainer }))
);

const EMPTY_BOOTSTRAP_FALLBACK: PublicBootstrapData = {
  previewEnabled: false,
  serverNowIso: new Date().toISOString(),
  settings: {
    ...DEFAULT_SITE_SETTINGS,
    siteName: 'Salikram Timalsina — Digital Space',
    contactEmail: 'info@salikramtimalsina.com.np',
  },
  homeLayout: {
    id: 'home-live',
    versionNumber: 1,
    status: 'published',
    editorName: 'Salikram Timalsina',
    createdAt: '',
    blocks: [],
    seo: {
      title: 'Salikram Timalsina — Digital Space',
      description: 'Educator, writer, photographer and lifelong learner from Nepal.',
      canonical: 'https://salikramtimalsina.com.np/',
      robots: 'index, follow',
      ogImage: SALIKRAM_ASSET_URLS.social.share,
    },
  },
  announcements: [],
  articles: [],
  videos: [],
  albums: [],
  documents: [],
  pages: [],
  adSlots: [],
  adItems: [],
};

function canShowInstantWelcome(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (
    clean.startsWith('/newsletter/') ||
    clean === '/reset-password' ||
    clean === '/forgot-password' ||
    clean.startsWith('/admin')
  ) {
    return false;
  }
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

function AppRoutes() {
  const { pathname, query, navigate } = useRouter();
  const [publicData, setPublicData] = useState<PublicBootstrapData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [devPreviewOriginalSite, setDevPreviewOriginalSite] = useState(false);
  const [restoringFromMaint, setRestoringFromMaint] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState<'accepted' | 'declined' | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.localStorage.getItem('st_analytics_consent');
      return saved === 'accepted' || saved === 'declined' ? saved : null;
    } catch {
      return null;
    }
  });
  const lastTrackedPathRef = useRef<string>('');

  const isAdminHostname =
    typeof window !== 'undefined' && window.location.hostname.toLowerCase().startsWith('admin.');
  const previewHomeDraft = import.meta.env.DEV && query.get('previewHome') === '1';
  const previewSiteQuery = import.meta.env.DEV && query.get('previewSite') === '1';

  const isAdminPreviewRoute =
    import.meta.env.DEV && (pathname === '/__preview/admin' || pathname.startsWith('/__preview/admin/'));
  const isProtectedAdminRoute =
    isAdminHostname ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/home-manager' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password';

  const isSitePreviewPath =
    (import.meta.env.DEV &&
      (pathname === '/__preview/site' ||
        pathname.startsWith('/__preview/site/') ||
        pathname === '/__preview/v2' ||
        pathname.startsWith('/__preview/v2/'))) ||
    pathname === '/admin/preview/site' ||
    pathname.startsWith('/admin/preview/site/') ||
    pathname === '/admin/preview/v2' ||
    pathname.startsWith('/admin/preview/v2/');

  const reloadPublicData = useCallback(() => {
    if (isAdminHostname && !isSitePreviewPath) return Promise.resolve();
    if (isSitePreviewPath && isAdminHostname) {
      return fetchAdminPublicPreview()
        .then((d) => {
          setPublicData(d);
          setLoadError(null);
        })
        .catch((e) => {
          const status = (e as Error & { status?: number }).status;
          if (status === 401 || status === 403) {
            navigate('/', { replace: true });
            return;
          }
          setLoadError((e as Error).message);
        });
    }
    return fetchPublicBootstrap(previewHomeDraft)
      .then((d) => {
        setPublicData(d);
        setLoadError(null);
      })
      .catch((e) => setLoadError((e as Error).message));
  }, [isAdminHostname, isSitePreviewPath, previewHomeDraft]);

  useEffect(() => {
    if (isAdminHostname && !isSitePreviewPath) return;
    reloadPublicData();
  }, [isAdminHostname, isSitePreviewPath, reloadPublicData]);

  // Continuous open-tab maintenance status check
  useEffect(() => {
    if (isAdminPreviewRoute || isProtectedAdminRoute || isSitePreviewPath || !publicData) return;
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

    const poll = setInterval(checkStatus, 4000);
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
  }, [isAdminPreviewRoute, isProtectedAdminRoute, isSitePreviewPath, publicData, reloadPublicData]);

  // Apply SEO tags and privacy-respecting pageview telemetry
  useEffect(() => {
    if (isAdminPreviewRoute || isProtectedAdminRoute || isSitePreviewPath || !publicData) return;
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    const segs = cleanPath === '/' ? [] : cleanPath.slice(1).split('/');
    const matchedArticle = segs.length === 2 && segs[0] === 'articles' ? publicData.articles.find((a) => a.slug === segs[1]) : null;
    const matchedVideo = segs.length === 2 && segs[0] === 'videos' ? publicData.videos.find((v) => v.slug === segs[1]) : null;
    const matchedAlbum = segs.length === 2 && segs[0] === 'gallery' ? publicData.albums.find((al) => al.slug === segs[1]) : null;
    const matchedDoc = segs.length === 2 && segs[0] === 'documents' ? publicData.documents.find((d) => d.slug === segs[1]) : null;
    const matchedPage =
      cleanPath === '/about'
        ? publicData.pages.find((p) => p.slug === 'about')
        : cleanPath === '/contact'
        ? publicData.pages.find((p) => p.slug === 'contact')
        : segs.length === 1
        ? publicData.pages.find((p) => p.slug === segs[0])
        : null;

    const seoMeta = buildRouteSeoData({
      pathname: cleanPath,
      settings: publicData.settings,
      homeLayout: publicData.homeLayout,
      article: matchedArticle,
      video: matchedVideo,
      album: matchedAlbum,
      documentRecord: matchedDoc,
      page: matchedPage,
    });
    applyRouteSeo(seoMeta);

    const aCfg = publicData.settings.analyticsConfig;
    const dntBlocked =
      aCfg?.respectDoNotTrack !== false &&
      typeof navigator !== 'undefined' &&
      (navigator.doNotTrack === '1' || (window as unknown as { doNotTrack?: string }).doNotTrack === '1');
    const consentBlocked = Boolean(aCfg?.requireConsentBanner) && analyticsConsent !== 'accepted';

    if (!publicData.settings.maintenanceMode && !dntBlocked && !consentBlocked && lastTrackedPathRef.current !== cleanPath) {
      lastTrackedPathRef.current = cleanPath;
      trackPublicPageView({
        eventType: 'pageview',
        path: cleanPath,
        ...(matchedArticle
          ? { entityType: 'article', entitySlug: matchedArticle.slug }
          : matchedVideo
          ? { entityType: 'video', entitySlug: matchedVideo.slug }
          : matchedAlbum
          ? { entityType: 'gallery', entitySlug: matchedAlbum.slug }
          : matchedDoc
          ? { entityType: 'document', entitySlug: matchedDoc.slug }
          : {}),
      });
    }
  }, [pathname, publicData, analyticsConsent, isAdminPreviewRoute, isProtectedAdminRoute, isSitePreviewPath]);

  const adminFallback = (
    <div className="min-h-screen flex items-center justify-center bg-[#081B32] text-xs font-medium text-slate-200">
      Salikram Timalsina — Admin Console
    </div>
  );

  // Admin preview (dev only — compiled out in production)
  if (isAdminPreviewRoute) {
    return (
      <ThemeProvider siteDefault="light">
        <Suspense fallback={adminFallback}>
          <AdminContainer previewDemo={true} onPublicDataChanged={reloadPublicData} />
        </Suspense>
      </ThemeProvider>
    );
  }

  // Protected live Admin Console routes (excluding /admin/preview/*)
  if ((isProtectedAdminRoute && !isSitePreviewPath) || (isAdminHostname && !isSitePreviewPath)) {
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

  // Error recovery state
  if (loadError && !publicData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#081B32] text-white p-6">
        <div className="max-w-md text-center space-y-3">
          <h1 className="font-v2-serif font-bold text-xl">Unable to connect</h1>
          <p className="text-xs text-slate-300">{loadError}</p>
          <button
            type="button"
            onClick={() => reloadPublicData()}
            className="px-5 py-2 rounded-full bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Instant Frame-1 Welcome Screen on eligible first visit to / (ZERO loading screen!)
  if (!publicData && !isSitePreviewPath && canShowInstantWelcome(pathname)) {
    return (
      <ThemeProvider siteDefault="light">
        <V2I18nProvider defaultLocale={DEFAULT_V2_SITE_CONFIG.defaultLocale}>
          <V2WelcomePage
            settings={EMPTY_BOOTSTRAP_FALLBACK.settings}
            v2Config={DEFAULT_V2_SITE_CONFIG}
            onEnter={(skipNext) => {
              try {
                window.sessionStorage.setItem('st_entered_space', '1');
                if (skipNext) window.localStorage.setItem('st_skip_welcome', '1');
              } catch {
                // ignore storage errors
              }
              navigate('/');
            }}
          />
        </V2I18nProvider>
      </ThemeProvider>
    );
  }

  // Seamless empty-shell render while deep-link data resolves (no noisy loading text)
  if (!publicData) {
    return <div className="min-h-screen bg-[#081B32]" aria-busy="true" />;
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
      if (previewSiteQuery) navigate('/');
    } finally {
      setRestoringFromMaint(false);
    }
  };

  const maintForPath = evaluateMaintenanceForPath(publicData.settings, pathname);
  if (maintForPath.activeForPath && !devBypassAllowed && !isSitePreviewPath) {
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

  return (
    <ThemeProvider siteDefault="light">
      <DigitalSpaceApp
        data={publicData}
        isPreviewMode={isSitePreviewPath}
        onExitPreview={() => navigate(import.meta.env.DEV ? '/__preview/admin' : '/admin')}
      />
      {publicData.settings.analyticsConfig?.requireConsentBanner &&
        analyticsConsent === null &&
        !publicData.settings.maintenanceMode &&
        !(
          publicData.settings.analyticsConfig?.respectDoNotTrack !== false &&
          typeof navigator !== 'undefined' &&
          navigator.doNotTrack === '1'
        ) && (
          <div
            role="region"
            aria-label="Analytics privacy notice"
            className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] shadow-xl rounded-2xl p-4 text-xs space-y-3"
          >
            <p className="text-[#0B1930] dark:text-slate-200 leading-relaxed">
              {publicData.settings.analyticsConfig.consentBannerText ||
                'This website uses privacy-respecting analytics to measure readership and improve educational resources.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.setItem('st_analytics_consent', 'declined');
                  } catch {
                    // ignore
                  }
                  setAnalyticsConsent('declined');
                }}
                className="px-3 py-1.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] font-semibold text-[#64748B] dark:text-slate-300"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.setItem('st_analytics_consent', 'accepted');
                  } catch {
                    // ignore
                  }
                  setAnalyticsConsent('accepted');
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white font-semibold"
              >
                Accept Analytics
              </button>
            </div>
          </div>
        )}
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
