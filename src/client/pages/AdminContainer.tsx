import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { findGroupForModule } from '../../shared/cmsNav';
import { getDefaultAdminUiPreferences } from '../../shared/templateDefaults';
import type {
  AdSlotRecord,
  AdminOverviewData,
  AdminUiPreferences,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  PageRecord,
  SiteSettings,
  VideoRecord,
} from '../../shared/types';
import { createAdminClient, getPublicSiteUrl } from '../api';
import { createV2AdminClient } from '../v2Api';
import { resolveSiteIdentity } from '../../shared/v2Identity';
import type { V2SiteConfig } from '../../shared/v2Types';
import {
  AdminShell,
  resolveAdminRouteAlias,
  type AdminModuleKey,
  type CreateActionKey,
} from '../components/AdminShell';
import { STLogoMark } from '../components/BrandMark';
import { NotificationCenterModal } from '../components/admin/NotificationCenter';
import { FirstUseTourModal } from '../admin/HelpCenterPage';
import type { AdminNotificationRecord } from '../../shared/communication';
import { useRouter } from '../router';
import { AdminDashboardView } from './AdminDashboard';
import { AdminModuleContent } from './AdminModules';
import { HomeManagerView } from './HomeManagerPage';

const ArticleManagerPage = React.lazy(() =>
  import('./ArticleManagerPage').then((m) => ({ default: m.ArticleManagerPage }))
);
const TemplateEditorPage = React.lazy(() =>
  import('./TemplateEditorPage').then((m) => ({ default: m.TemplateEditorPage }))
);
const AdsManagerPage = React.lazy(() =>
  import('./AdsManagerPage').then((m) => ({ default: m.AdsManagerPage }))
);
const MaintenanceCenterPage = React.lazy(() =>
  import('./MaintenanceCenterPage').then((m) => ({ default: m.MaintenanceCenterPage }))
);
const V2AdminModuleView = React.lazy(() =>
  import('../v2/admin/V2AdminModules').then((m) => ({ default: m.V2AdminModuleView }))
);
const WebsiteDesignerPage = React.lazy(() =>
  import('../admin/WebsiteDesignerPage').then((m) => ({ default: m.WebsiteDesignerPage }))
);
const HelpCenterPage = React.lazy(() =>
  import('../admin/HelpCenterPage').then((m) => ({ default: m.HelpCenterPage }))
);
const AdminAuthFlow = React.lazy(() =>
  import('../admin/AdminAuthPages').then((m) => ({ default: m.AdminAuthFlow }))
);
const MyAccountPage = React.lazy(() =>
  import('../admin/MyAccountPage').then((m) => ({ default: m.MyAccountPage }))
);
const AdminLoginAppearancePage = React.lazy(() =>
  import('../admin/AdminLoginAppearancePage').then((m) => ({ default: m.AdminLoginAppearancePage }))
);

interface AuthStatusResponse {
  authenticated: boolean;
  needsBootstrap: boolean;
  passcodeConfigured?: boolean;
  previewAllowed: boolean;
  authMode?: string;
  configError?: string | null;
  authMethod?: string;
  accessAuthenticated?: boolean;
  nativeAuthenticated?: boolean;
  initialPasswordSetupEligible?: boolean;
  passwordConfigured?: boolean;
  mfaEnabled?: boolean;
  turnstileSiteKey?: string;
  turnstileRequired?: boolean;
  user?: { email: string; name?: string; role?: string } | null;
}

export function AdminContainer({
  previewDemo,
  initialModule,
  onPublicDataChanged,
}: {
  previewDemo: boolean;
  initialModule?: AdminModuleKey;
  onPublicDataChanged: () => void;
}) {
  const { pathname, query, navigate } = useRouter();
  const isAdminHost = typeof window !== 'undefined' && window.location.hostname.toLowerCase().startsWith('admin.');
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState(isAdminHost);
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [authRefreshKey, setAuthRefreshKey] = useState(0);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [preferences, setPreferences] = useState<AdminUiPreferences>(() => getDefaultAdminUiPreferences());
  const [homeBundle, setHomeBundle] = useState<{
    draft: HomeLayoutDocument;
    published: HomeLayoutDocument;
    revisions: HomeLayoutDocument[];
    settings: SiteSettings;
    announcements: AnnouncementRecord[];
    articles: ArticleRecord[];
    videos: VideoRecord[];
    albums: GalleryAlbumRecord[];
    documents: DocumentRecord[];
    adSlots: AdSlotRecord[];
    mediaAssets: MediaAssetRecord[];
    pages: PageRecord[];
  } | null>(null);

  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<{
    message: string;
    endpoint?: string;
    status?: number;
  } | null>(null);
  const [partialLoadWarnings, setPartialLoadWarnings] = useState<string[]>([]);
  const [startCreatingArticle, setStartCreatingArticle] = useState(false);
  const [startCreatingAd, setStartCreatingAd] = useState(false);
  const [returnedFromHomeManager, setReturnedFromHomeManager] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authSitePreview, setAuthSitePreview] = useState(false);
  const [notifCenterOpen, setNotifCenterOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [persistedNotifications, setPersistedNotifications] = useState<AdminNotificationRecord[]>([]);
  const [persistedUnreadCount, setPersistedUnreadCount] = useState<number>(0);
  const [siteConfigLive, setSiteConfigLive] = useState<V2SiteConfig | null>(null);

  const resolvedRoute = useMemo((): { module: AdminModuleKey; defaultTab?: string } => {
    if (initialModule) return { module: initialModule };
    if (previewDemo) {
      const prefix = '/__preview/admin/';
      if (pathname.startsWith(prefix)) {
        const seg = pathname.slice(prefix.length).split('/')[0];
        return resolveAdminRouteAlias(seg) || { module: 'overview' };
      }
      return { module: 'overview' };
    }
    if (isAdminHost) {
      const clean = pathname.replace(/^\/+/, '').split('/')[0];
      return resolveAdminRouteAlias(clean) || { module: 'overview' };
    }
    const prefix = '/admin/';
    if (pathname.startsWith(prefix)) {
      const seg = pathname.slice(prefix.length).split('/')[0];
      return resolveAdminRouteAlias(seg) || { module: 'overview' };
    }
    if (pathname === '/home-manager') return { module: 'home-manager' };
    return { module: 'overview' };
  }, [initialModule, pathname, previewDemo, isAdminHost]);

  const activeModule = resolvedRoute.module;
  const activeTab = query.get('tab') || resolvedRoute.defaultTab || '';
  const activeModuleRef = useRef<AdminModuleKey>(activeModule);
  activeModuleRef.current = activeModule;

  useEffect(() => {
    const targetGroup = findGroupForModule(activeModule);
    setPreferences((prev) => {
      if (prev.keepMultipleGroupsOpen) {
        if (prev.expandedGroups.includes(targetGroup)) return prev;
        return { ...prev, expandedGroups: [...prev.expandedGroups, targetGroup] };
      }
      if (prev.expandedGroups.length === 1 && prev.expandedGroups[0] === targetGroup) return prev;
      return { ...prev, expandedGroups: [targetGroup] };
    });
  }, [activeModule]);

  const isTestNativeQuery = query.get('authTest') === 'native';
  const cleanAuthPath = pathname.replace(/\/+$/, '');
  const isResetPasswordRoute = cleanAuthPath === '/reset-password' || cleanAuthPath === '/admin/reset-password';
  const isForgotPasswordRoute = cleanAuthPath === '/forgot-password' || cleanAuthPath === '/admin/forgot-password';
  const isForcedAuthScreen = isResetPasswordRoute || isForgotPasswordRoute;
  const isAuthorized =
    !isForcedAuthScreen && ((previewDemo && import.meta.env.DEV) || Boolean(token) || Boolean(authStatus?.authenticated));

  const client = useMemo(
    () => createAdminClient({ previewDemo: previewDemo && import.meta.env.DEV, token }),
    [previewDemo, token]
  );
  const v2Client = useMemo(
    () => createV2AdminClient({ previewDemo: previewDemo && import.meta.env.DEV, token }),
    [previewDemo, token]
  );
  const adminIdentity = useMemo(
    () => (siteConfigLive ? resolveSiteIdentity(siteConfigLive, homeBundle?.settings) : null),
    [siteConfigLive, homeBundle?.settings]
  );

  // Check authentication status for protected admin routes
  useEffect(() => {
    if (previewDemo && import.meta.env.DEV) return;
    setAuthStatusLoading(true);
    setAuthStatusError(null);
    const qs = isTestNativeQuery ? '?authTest=native' : '';
    fetch(`/api/auth/status${qs}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : { 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'same-origin',
    })
      .then(async (r) => {
        const s = await r.json().catch(() => ({}));
        if (!r.ok) {
          throw new Error((s as { error?: string }).error || `Authentication check failed (${r.status})`);
        }
        setAuthStatus(s as AuthStatusResponse);
      })
      .catch((err) => {
        setAuthStatusError((err as Error).message || 'Unable to verify authentication status');
      })
      .finally(() => {
        setAuthStatusLoading(false);
      });
  }, [previewDemo, token, isTestNativeQuery, authRefreshKey]);

  const loadOverviewAndHome = useCallback(async () => {
    if (!isAuthorized) return;
    setAdminLoading(true);
    setAdminError(null);

    try {
      const [
        ovRes,
        hmRes,
        settingsRes,
        announcementsRes,
        articlesRes,
        videosRes,
        albumsRes,
        documentsRes,
        adSlotsRes,
        mediaRes,
        pagesRes,
        prefsRes,
      ] = await Promise.allSettled([
        client.getOverview(),
        client.getHome(),
        client.getSettings(),
        client.listAnnouncements(),
        client.listArticles(),
        client.listVideos(),
        client.listGallery(),
        client.listDocuments(),
        client.listAds(),
        client.listMedia(),
        client.listPages(),
        client.fetchAdminPreferences(),
      ]);

      if (ovRes.status === 'rejected') {
        const err = ovRes.reason as Error & { status?: number };
        if (err.status === 401 && !previewDemo) {
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, nativeAuthenticated: false, user: null } : null));
          setAuthRefreshKey((k) => k + 1);
          return;
        }
        setAdminError({
          message: err.message || 'Failed to load administration overview',
          endpoint: '/api/admin/overview',
          status: err.status,
        });
        return;
      }

      if (hmRes.status === 'rejected') {
        const err = hmRes.reason as Error & { status?: number };
        if (err.status === 401 && !previewDemo) {
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, nativeAuthenticated: false, user: null } : null));
          setAuthRefreshKey((k) => k + 1);
          return;
        }
        setAdminError({
          message: err.message || 'Failed to load homepage layout and revisions',
          endpoint: '/api/admin/home',
          status: err.status,
        });
        return;
      }

      if (settingsRes.status === 'rejected') {
        const err = settingsRes.reason as Error & { status?: number };
        if (err.status === 401 && !previewDemo) {
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, nativeAuthenticated: false, user: null } : null));
          setAuthRefreshKey((k) => k + 1);
          return;
        }
        setAdminError({
          message: err.message || 'Failed to load site settings',
          endpoint: '/api/admin/settings',
          status: err.status,
        });
        return;
      }

      const warnings: string[] = [];
      const announcements = announcementsRes.status === 'fulfilled' ? announcementsRes.value : (warnings.push('Announcements'), []);
      const articles = articlesRes.status === 'fulfilled' ? articlesRes.value : (warnings.push('Articles'), []);
      const videos = videosRes.status === 'fulfilled' ? videosRes.value : (warnings.push('Videos'), []);
      const albums = albumsRes.status === 'fulfilled' ? albumsRes.value : (warnings.push('Gallery Albums'), []);
      const documents = documentsRes.status === 'fulfilled' ? documentsRes.value : (warnings.push('Documents'), []);
      const adSlots = adSlotsRes.status === 'fulfilled' ? adSlotsRes.value : (warnings.push('Ad Slots'), []);
      const mediaAssets = mediaRes.status === 'fulfilled' ? mediaRes.value : (warnings.push('Media Assets'), []);
      const pages = pagesRes.status === 'fulfilled' ? pagesRes.value : (warnings.push('Pages'), []);
      setPartialLoadWarnings(warnings);

      if (prefsRes.status === 'fulfilled' && prefsRes.value) {
        const merged = { ...getDefaultAdminUiPreferences(), ...prefsRes.value };
        const targetGroup = findGroupForModule(activeModuleRef.current);
        const expandedGroups = merged.keepMultipleGroupsOpen
          ? (merged.expandedGroups.includes(targetGroup)
              ? merged.expandedGroups
              : [...merged.expandedGroups, targetGroup])
          : [targetGroup];
        setPreferences({ ...merged, expandedGroups });
      }

      setOverview(ovRes.value);
      v2Client
        .getSiteConfig()
        .then((res) => setSiteConfigLive(res.liveConfig))
        .catch(() => {});
      setHomeBundle({
        draft: hmRes.value.draft,
        published: hmRes.value.published,
        revisions: hmRes.value.revisions,
        settings: settingsRes.value,
        announcements,
        articles,
        videos,
        albums,
        documents,
        adSlots,
        mediaAssets,
        pages,
      });
    } catch (e) {
      setAdminError({
        message: (e as Error).message || 'Unexpected error loading administration workspace',
      });
    } finally {
      setAdminLoading(false);
    }
  }, [client, isAuthorized, v2Client]);

  useEffect(() => {
    loadOverviewAndHome().catch(() => {});
  }, [loadOverviewAndHome]);

  const loadPersistedNotifications = useCallback(async () => {
    if (!isAuthorized) return;
    try {
      const res = await client.fetchNotifications();
      setPersistedNotifications(res.items || []);
      setPersistedUnreadCount(res.unreadCount || 0);
    } catch {
      // Keep previous notification state on transient error
    }
  }, [client, isAuthorized]);

  useEffect(() => {
    if (!isAuthorized) return;
    loadPersistedNotifications();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadPersistedNotifications();
    }, 45000);
    const onVis = () => {
      if (typeof document !== 'undefined' && !document.hidden) loadPersistedNotifications();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isAuthorized, loadPersistedNotifications]);

  // Keep admin maintenance status synced automatically when active or scheduled
  useEffect(() => {
    if (!isAuthorized) return;
    const isMaint = Boolean(homeBundle?.settings.maintenanceMode);
    const isSched = homeBundle?.settings.maintenance?.status === 'Maintenance Scheduled';
    if (!isMaint && !isSched) return;
    const timer = setInterval(() => {
      client
        .getMaintenance()
        .then((res) => {
          if (res.maintenanceMode !== isMaint || res.status !== homeBundle?.settings.maintenance?.status) {
            loadOverviewAndHome().catch(() => {});
            onPublicDataChanged();
          }
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [client, homeBundle?.settings.maintenance?.status, homeBundle?.settings.maintenanceMode, isAuthorized, loadOverviewAndHome, onPublicDataChanged]);

  const buildModuleUrl = useCallback(
    (mod: AdminModuleKey, tab?: string) => {
      let base: string;
      if (previewDemo) {
        base = mod === 'overview' ? '/__preview/admin' : `/__preview/admin/${mod}`;
      } else if (isAdminHost) {
        base = mod === 'overview' ? '/overview' : `/${mod}`;
      } else if (mod === 'overview') {
        base = '/admin';
      } else if (mod === 'home-manager') {
        base = '/home-manager';
      } else {
        base = `/admin/${mod}`;
      }
      if (tab && tab.trim()) {
        return `${base}?tab=${encodeURIComponent(tab.trim())}`;
      }
      return base;
    },
    [previewDemo, isAdminHost]
  );

  const selectModule = useCallback(
    (mod: AdminModuleKey, opts?: { fromHomeManager?: boolean; tab?: string }) => {
      setReturnedFromHomeManager(Boolean(opts?.fromHomeManager) && mod !== 'home-manager');
      const targetGroup = findGroupForModule(mod);
      setPreferences((prev) => {
        if (prev.keepMultipleGroupsOpen) {
          if (prev.expandedGroups.includes(targetGroup)) return prev;
          return { ...prev, expandedGroups: [...prev.expandedGroups, targetGroup] };
        }
        return { ...prev, expandedGroups: [targetGroup] };
      });
      navigate(buildModuleUrl(mod, opts?.tab));
    },
    [buildModuleUrl, navigate]
  );

  const handleTabChange = useCallback(
    (nextTab: string) => {
      navigate(buildModuleUrl(activeModule, nextTab), { replace: true });
    },
    [activeModule, buildModuleUrl, navigate]
  );

  const savePreferences = useCallback(
    async (next: AdminUiPreferences) => {
      setPreferences(next);
      try {
        await client.saveAdminPreferences(next);
      } catch {
        // Ignore transient preference save failures
      }
    },
    [client]
  );

  const handleCreateAction = useCallback(
    (kind: CreateActionKey) => {
      switch (kind) {
        case 'article':
          setStartCreatingArticle(true);
          selectModule('articles', { tab: 'all' });
          break;
        case 'literature':
          selectModule('literature');
          break;
        case 'advertisement':
          setStartCreatingAd(true);
          selectModule('ads', { tab: 'all' });
          break;
        case 'page':
          selectModule('pages');
          break;
        case 'video':
          selectModule('videos');
          break;
        case 'album':
          selectModule('gallery');
          break;
        case 'document':
          selectModule('settings', { tab: 'archived' });
          break;
        case 'media':
          selectModule('media');
          break;
        case 'announcement':
          selectModule('announcements');
          break;
      }
    },
    [selectModule]
  );

  const handleAuthViewNavigate = useCallback(
    (nextView: 'login' | 'forgot-password' | 'reset-password') => {
      const base = isAdminHost ? '' : '/admin';
      const qs = isTestNativeQuery ? '?authTest=native' : '';
      if (nextView === 'forgot-password') navigate(`${base}/forgot-password${qs}`);
      else if (nextView === 'reset-password') navigate(`${base}/reset-password${qs}`);
      else navigate(`${isAdminHost ? '/' : '/admin'}${qs}`);
    },
    [isAdminHost, isTestNativeQuery, navigate]
  );

  const notifCounts = useMemo(
    () => ({
      pendingComments: overview?.kpis.pendingComments || 0,
      unreadMessages: overview?.kpis.unreadMessages || 0,
      scheduledArticles: overview?.kpis.scheduledArticles || 0,
      pendingReviewArticles: overview?.kpis.pendingReviewArticles || 0,
    }),
    [overview]
  );

  if (!previewDemo && !isForcedAuthScreen && (authStatusLoading || (!authStatus && !authStatusError))) {
    return (
      <div className="min-h-screen bg-[#081B32] flex items-center justify-center p-4 text-white">
        <div className="flex flex-col items-center gap-3">
          <STLogoMark size={38} logoUrl={adminIdentity?.adminLogoUrl} name={adminIdentity?.personalName || 'Salikram Timalsina'} />
          <div className="w-5 h-5 border-2 border-[#FF7000] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    // In strict Cloudflare Access mode, keep verified Access re-auth prompt
    if (authStatus?.authMode === 'access' && !isForcedAuthScreen && isAdminHost) {
      return (
        <div className="min-h-screen bg-[#081B32] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-[#101828] rounded-lg border border-[#E4E7EC] shadow-lg p-6 space-y-4">
            <div className="text-center space-y-2">
              <div className="flex justify-center">
                <STLogoMark size={40} logoUrl={adminIdentity?.adminLogoUrl} name={adminIdentity?.personalName || 'Salikram Timalsina'} />
              </div>
              <h1 className="text-[22px] font-semibold text-[#081B32]" style={{ fontFamily: 'Georgia, serif' }}>
                Cloudflare Access Session Required
              </h1>
              <p className="text-[14px] text-[#475467]">
                {authStatusError ||
                  'Your Cloudflare Access session could not be verified or has expired. Re-authenticate to continue to the Administration Console.'}
              </p>
            </div>
            <div className="space-y-2 pt-1">
              <a
                href="/cdn-cgi/access/logout"
                className="w-full h-11 rounded-md bg-[#FF7000] hover:bg-[#E06000] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Re-authenticate via Cloudflare Access</span>
              </a>
              <button
                type="button"
                onClick={() => setAuthRefreshKey((k) => k + 1)}
                className="w-full h-10 rounded-md border border-[#D0D5DD] text-[#081B32] text-[14px] font-medium hover:bg-[#F9FAFB]"
              >
                Retry Verification
              </button>
            </div>
            <div className="pt-2 border-t border-[#EAECF0] text-[13px] text-[#475467] flex justify-between">
              <a href={getPublicSiteUrl('/')} className="hover:underline">
                ← Return to website
              </a>
            </div>
          </div>
        </div>
      );
    }

    const authView = isResetPasswordRoute
      ? 'reset-password'
      : isForgotPasswordRoute
        ? 'forgot-password'
        : 'login';

    return (
      <Suspense fallback={<div className="min-h-screen bg-[#081B32]" />}>
        <AdminAuthFlow
          initialView={authView}
          resetTokenFromUrl={query.get('token') || ''}
          authMode={authStatus?.authMode || 'native'}
          configError={authStatus?.configError || null}
          turnstileSiteKey={authStatus?.turnstileSiteKey || ''}
          turnstileRequired={Boolean(authStatus?.turnstileRequired)}
          onNavigateView={handleAuthViewNavigate}
          onSignedIn={() => {
            setAuthRefreshKey((k) => k + 1);
            if (isTestNativeQuery) {
              navigate(isAdminHost ? '/' : '/admin');
            }
          }}
        />
      </Suspense>
    );
  }

  const moduleSuspenseFallback = (
    <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
      <div className="w-5 h-5 border-2 border-[#155EEF] border-t-transparent rounded-full animate-spin" />
      <span>Loading workspace module...</span>
    </div>
  );

  return (
    <AdminShell
      activeModule={activeModule}
      activeTabLabel={activeTab || undefined}
      onSelectModule={selectModule}
      onCreateAction={handleCreateAction}
      onSignOut={async () => {
        setToken(null);
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }).catch(() => {});
        if (
          authStatus?.authMode === 'native' ||
          (authStatus?.authMethod === 'native_password' && !authStatus?.accessAuthenticated)
        ) {
          setAuthRefreshKey((k) => k + 1);
          navigate(isAdminHost ? '/' : '/admin');
        } else if (isAdminHost) {
          window.location.href = '/cdn-cgi/access/logout';
        } else {
          window.location.href = getPublicSiteUrl('/');
        }
      }}
      isDemoPreview={previewDemo}
      adminSearch={client.adminSearch}
      notifCounts={notifCounts}
      persistedNotifications={persistedNotifications}
      persistedUnreadCount={persistedUnreadCount}
      onOpenNotificationCenter={() => setNotifCenterOpen(true)}
      onMarkNotificationRead={async (id) => {
        await client.markNotificationRead(id, true).catch(() => {});
        loadPersistedNotifications();
      }}
      onMarkAllNotificationsRead={async () => {
        await client.markAllNotificationsRead().catch(() => {});
        loadPersistedNotifications();
      }}
      sidebarCollapsed={preferences.sidebarCollapsed}
      expandedGroups={preferences.expandedGroups}
      keepMultipleGroupsOpen={Boolean(preferences.keepMultipleGroupsOpen)}
      onToggleKeepMultipleGroups={() =>
        savePreferences({
          ...preferences,
          keepMultipleGroupsOpen: !preferences.keepMultipleGroupsOpen,
          expandedGroups: !preferences.keepMultipleGroupsOpen
            ? preferences.expandedGroups
            : [findGroupForModule(activeModule)],
        })
      }
      onToggleCollapse={() =>
        savePreferences({ ...preferences, sidebarCollapsed: !preferences.sidebarCollapsed })
      }
      onToggleGroup={(groupId) => {
        const exists = preferences.expandedGroups.includes(groupId);
        const expandedGroups = preferences.keepMultipleGroupsOpen
          ? exists
            ? preferences.expandedGroups.filter((g) => g !== groupId)
            : [...preferences.expandedGroups, groupId]
          : exists
            ? []
            : [groupId];
        savePreferences({ ...preferences, expandedGroups });
      }}
      adminLocale={preferences.adminLocale || 'en'}
      onChangeAdminLocale={(adminLocale) => savePreferences({ ...preferences, adminLocale })}
      onOpenTour={() => setTourOpen(true)}
      userName={authStatus?.user?.name || adminIdentity?.personalName || 'Salikram Timalsina'}
      userRole={authStatus?.user?.role || 'Owner'}
      brandTitle={adminIdentity?.personalName || 'Salikram Timalsina'}
      adminLogoUrl={adminIdentity?.adminLogoUrl || undefined}
      adminAvatarUrl={adminIdentity?.adminAvatarUrl || undefined}
    >
      {toast && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#DAFBE1]/70 border border-[#ACEEBB] text-[#1A7F37] text-[14px] font-medium flex items-center justify-between gap-3">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-[13px] underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {adminError && !overview ? (
        <div className="max-w-xl mx-auto my-8 p-5 bg-white dark:bg-[#041F3E] rounded-xl border border-red-200 dark:border-red-900/50 shadow-sm space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="space-y-1 flex-1">
              <h2 className="text-[16px] font-semibold text-red-900 dark:text-red-200">
                {adminError.status === 401 || adminError.status === 403
                  ? 'Administrative Authorization Required'
                  : 'Unable to Load Administration Workspace'}
              </h2>
              <p className="text-[13px] text-[#59636E] dark:text-slate-300">
                {adminError.message}
              </p>
              {adminError.endpoint && (
                <div className="text-[12px] font-mono text-[#59636E] dark:text-slate-400">
                  Endpoint: <span className="text-[#155EEF]">{adminError.endpoint}</span>
                  {adminError.status && <span> (HTTP {adminError.status})</span>}
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-[#103057] flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={adminLoading}
              onClick={() => loadOverviewAndHome()}
              className="px-4 py-2 rounded-lg bg-[#155EEF] hover:bg-[#124ED1] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${adminLoading ? 'animate-spin' : ''}`} />
              <span>{adminLoading ? 'Retrying...' : 'Retry'}</span>
            </button>

            {isAdminHost && (adminError.status === 401 || adminError.status === 403) && authStatus?.authMode === 'access' && (
              <a
                href="/cdn-cgi/access/logout"
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
              >
                Re-authenticate via Cloudflare Access
              </a>
            )}
            {(adminError.status === 401 || adminError.status === 403) && authStatus?.authMode !== 'access' && (
              <button
                type="button"
                onClick={() => {
                  setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, nativeAuthenticated: false, user: null } : null));
                  setAuthRefreshKey((k) => k + 1);
                }}
                className="px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold"
              >
                Sign In Again
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                window.location.href = getPublicSiteUrl('/');
              }}
              className="px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#155EEF]"
            >
              Return to Public Website →
            </button>
          </div>
        </div>
      ) : !overview ? (
        <div className="p-12 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2">
          <div className="w-5 h-5 border-2 border-[#155EEF] border-t-transparent rounded-full animate-spin" />
          <span>Loading administration workspace...</span>
        </div>
      ) : activeModule === 'overview' ? (
        <AdminDashboardView
          overview={overview}
          integrations={homeBundle?.settings.integrations}
          settings={homeBundle?.settings}
          articles={homeBundle?.articles}
          documents={homeBundle?.documents}
          pages={homeBundle?.pages}
          mediaAssets={homeBundle?.mediaAssets}
          adSlots={homeBundle?.adSlots}
          homeLayout={homeBundle?.published}
          preferences={preferences}
          activeTab={activeTab || 'overview'}
          loadWarnings={partialLoadWarnings}
          onRefreshWorkspace={() => loadOverviewAndHome()}
          onTabChange={handleTabChange}
          onSavePreferences={savePreferences}
          onNavigateModule={(m, opts) => selectModule(m, opts)}
          onNewArticle={() => handleCreateAction('article')}
          onQuickPublishHome={async () => {
            const pub = await client.publishHome('Quick publish from Dashboard');
            setToast(`Homepage v${pub.versionNumber} published live.`);
            await loadOverviewAndHome();
            onPublicDataChanged();
          }}
          onApproveComment={async (id) => {
            await client.updateComment(id, { status: 'approved' });
            setToast('Comment approved for public display.');
            await loadOverviewAndHome();
            onPublicDataChanged();
          }}
          onPreviewWebsite={async () => {
            if (previewDemo && import.meta.env.DEV) {
              navigate('/?previewSite=1');
            } else {
              window.open(getPublicSiteUrl('/'), '_blank');
            }
          }}
          onEndMaintenance={async () => {
            await client.disableMaintenance();
            setToast('Maintenance ended and original website restored online.');
            await loadOverviewAndHome();
            onPublicDataChanged();
          }}
        />
      ) : activeModule === 'website-designer' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <WebsiteDesignerPage
            previewDemo={previewDemo}
            token={token}
            activeTab={activeTab || undefined}
            onTabChange={handleTabChange}
            onNavigateModule={selectModule}
            onOpenPreview={() => setAuthSitePreview(true)}
            onDataChanged={async () => {
              await loadOverviewAndHome();
              onPublicDataChanged();
            }}
          />
        </Suspense>
      ) : activeModule === 'login-appearance' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <AdminLoginAppearancePage previewDemo={previewDemo && import.meta.env.DEV} />
        </Suspense>
      ) : activeModule === 'account' || activeModule === 'users' || activeModule === 'security' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <MyAccountPage
            activeTab={activeTab || (activeModule === 'security' ? 'security' : 'profile')}
            onTabChange={handleTabChange}
            previewDemo={previewDemo && import.meta.env.DEV}
            onSignedOutAll={() => {
              setToken(null);
              setAuthRefreshKey((k) => k + 1);
            }}
          />
        </Suspense>
      ) : activeModule === 'help' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <HelpCenterPage onNavigate={(m) => selectModule(m)} onStartTour={() => setTourOpen(true)} />
        </Suspense>
      ) : activeModule === 'home-manager' && homeBundle ? (
        <HomeManagerView
          initialDraft={homeBundle.draft}
          published={homeBundle.published}
          revisions={homeBundle.revisions}
          settings={homeBundle.settings}
          announcements={homeBundle.announcements}
          articles={homeBundle.articles}
          videos={homeBundle.videos}
          albums={homeBundle.albums}
          documents={homeBundle.documents}
          adSlots={homeBundle.adSlots}
          mediaAssets={homeBundle.mediaAssets}
          client={client}
          activeTabSlug={activeTab || undefined}
          onTabSlugChange={handleTabChange}
          onNavigateModule={selectModule}
          onRefreshAll={async () => {
            await loadOverviewAndHome();
            onPublicDataChanged();
          }}
          homepageViews={overview?.analytics?.topPages?.find((p) => p.path === '/' || p.path.startsWith('/ '))?.views}
          onSaveDraft={async (doc) => {
            const saved = await client.saveHomeDraft(doc);
            await loadOverviewAndHome();
            return saved;
          }}
          onPublish={async (note) => {
            const pub = await client.publishHome(note);
            await loadOverviewAndHome();
            onPublicDataChanged();
            return pub;
          }}
          onSchedule={async (scheduledAt, doc) => {
            const sch = await client.scheduleHome(scheduledAt, doc);
            await loadOverviewAndHome();
            return sch;
          }}
          onRollback={async (versionId) => {
            const rb = await client.rollbackHome(versionId);
            await loadOverviewAndHome();
            return rb;
          }}
          onReset={async () => {
            const rst = await client.resetHome();
            await loadOverviewAndHome();
            return rst;
          }}
        />
      ) : activeModule === 'articles' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <ArticleManagerPage
            client={client}
            activeTab={activeTab || 'all'}
            onTabChange={handleTabChange}
            startCreating={startCreatingArticle}
            onClearTriggers={() => setStartCreatingArticle(false)}
          />
        </Suspense>
      ) : activeModule === 'template-editor' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <TemplateEditorPage
            client={client}
            activeTab={activeTab || 'overview'}
            onTabChange={handleTabChange}
          />
        </Suspense>
      ) : activeModule === 'ads' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <AdsManagerPage
            client={client}
            activeTab={activeTab || 'overview'}
            onTabChange={handleTabChange}
            startCreating={startCreatingAd}
            onClearTriggers={() => setStartCreatingAd(false)}
          />
        </Suspense>
      ) : activeModule === 'maintenance' ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <MaintenanceCenterPage
            client={client}
            activeTab={activeTab || 'overview'}
            onTabChange={handleTabChange}
            onSettingsSynced={async () => {
              await loadOverviewAndHome();
              onPublicDataChanged();
            }}
          />
        </Suspense>
      ) : (
        [
          'welcome-page',
          'site-identity',
          'about-manager',
          'literature',
          'travel',
          'social-wall',
          'guestbook',
          'life-lately',
          'languages',
        ].includes(activeModule)
      ) ? (
        <Suspense fallback={moduleSuspenseFallback}>
          <V2AdminModuleView
            moduleKey={activeModule}
            activeTab={activeTab || undefined}
            onTabChange={handleTabChange}
            client={client}
            previewDemo={previewDemo}
            token={token}
            onPreviewV2={() => navigate(previewDemo ? '/__preview/site' : '/admin/preview/site')}
            onDataChanged={async () => {
              await loadOverviewAndHome();
              onPublicDataChanged();
            }}
          />
        </Suspense>
      ) : (
        <AdminModuleContent
          moduleKey={activeModule}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onNavigateModule={(m, opts) => selectModule(m, opts)}
          client={client}
          v2Client={v2Client}
          token={token}
          overview={overview}
          startCreatingArticle={startCreatingArticle}
          onClearCreatingArticle={() => setStartCreatingArticle(false)}
          onOpenHomeManager={() => selectModule('home-manager')}
          fromHomeManager={returnedFromHomeManager}
          onDataChanged={async () => {
            await loadOverviewAndHome();
            await loadPersistedNotifications();
            onPublicDataChanged();
          }}
          previewDemo={previewDemo && import.meta.env.DEV}
        />
      )}

      <NotificationCenterModal
        open={notifCenterOpen}
        onClose={() => setNotifCenterOpen(false)}
        client={client}
        onNavigate={(mod, opts) => selectModule(mod, opts)}
        onCountChanged={(unread) => {
          setPersistedUnreadCount(unread);
          loadPersistedNotifications();
        }}
      />

      <FirstUseTourModal
        open={tourOpen}
        onClose={() => {
          setTourOpen(false);
          if (!preferences.tourCompleted) {
            savePreferences({ ...preferences, tourCompleted: true });
          }
        }}
      />

      {authSitePreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex flex-col">
          <div className="bg-[#081B32] text-white px-4 py-2 flex items-center justify-between text-[14px] border-b border-white/15">
            <span className="font-medium">
              Draft Website Preview — {adminIdentity?.siteDisplayName || 'Salikram Timalsina — Digital Space'}
            </span>
            <button
              type="button"
              onClick={() => setAuthSitePreview(false)}
              className="h-8 px-3 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-[13px] font-medium"
            >
              Close Preview
            </button>
          </div>
          <iframe
            title="Website Draft Preview"
            src={previewDemo ? '/__preview/site' : '/admin/preview/site'}
            className="flex-1 w-full bg-white border-0"
          />
        </div>
      )}
    </AdminShell>
  );
}
