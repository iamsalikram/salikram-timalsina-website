import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import type {
  AdSlotRecord,
  AdminOverviewData,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeLayoutDocument,
  SiteSettings,
  VideoRecord,
} from '../../shared/types';
import { createAdminClient, getPublicSiteUrl, type PublicBootstrapData } from '../api';
import { ADMIN_NAV_GROUPS, AdminShell, type AdminModuleKey } from '../components/AdminShell';
import { STLogoMark } from '../components/BrandMark';
import { HomePageRenderer } from '../components/HomeSections';
import { useRouter } from '../router';
import { AdminDashboardView } from './AdminDashboard';
import { AdminModuleContent } from './AdminModules';
import { HomeManagerView } from './HomeManagerPage';

const VALID_MODULE_KEYS = new Set<AdminModuleKey>(
  ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.key))
);

interface AuthStatusResponse {
  authenticated: boolean;
  needsBootstrap: boolean;
  passcodeConfigured: boolean;
  previewAllowed: boolean;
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
  const { pathname, navigate } = useRouter();
  const isAdminHost = typeof window !== 'undefined' && window.location.hostname.toLowerCase().startsWith('admin.');
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse & { authMode?: string; user?: { email: string } } | null>(null);
  const [email, setEmail] = useState('iamsalikram2057@gmail.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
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
  } | null>(null);
  const [startCreatingArticle, setStartCreatingArticle] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authSitePreview, setAuthSitePreview] = useState<PublicBootstrapData | null>(null);

  const activeModule: AdminModuleKey = useMemo(() => {
    if (initialModule) return initialModule;
    if (previewDemo) {
      const prefix = '/__preview/admin/';
      if (pathname.startsWith(prefix)) {
        const seg = pathname.slice(prefix.length).split('/')[0] as AdminModuleKey;
        if (VALID_MODULE_KEYS.has(seg)) return seg;
      }
      return 'dashboard';
    }
    if (isAdminHost) {
      const clean = pathname.replace(/^\/+/, '').split('/')[0] as AdminModuleKey;
      if (VALID_MODULE_KEYS.has(clean)) return clean;
      return 'dashboard';
    }
    const prefix = '/admin/';
    if (pathname.startsWith(prefix)) {
      const seg = pathname.slice(prefix.length).split('/')[0] as AdminModuleKey;
      if (VALID_MODULE_KEYS.has(seg)) return seg;
    }
    if (pathname === '/home-manager') return 'home-manager';
    return 'dashboard';
  }, [initialModule, pathname, previewDemo, isAdminHost]);

  const isAuthorized = (previewDemo && import.meta.env.DEV) || Boolean(token) || Boolean(authStatus?.authenticated);

  const client = useMemo(
    () => createAdminClient({ previewDemo: previewDemo && import.meta.env.DEV, token }),
    [previewDemo, token]
  );

  // Check authentication status for protected admin routes
  useEffect(() => {
    if (previewDemo && import.meta.env.DEV) return;
    fetch('/api/auth/status', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: 'same-origin',
    })
      .then((r) => r.json())
      .then((s: AuthStatusResponse & { authenticated?: boolean; user?: { email: string }; authMode?: string }) => {
        setAuthStatus(s);
      })
      .catch(() => {});
  }, [previewDemo, token]);

  const loadOverviewAndHome = useCallback(async () => {
    if (!isAuthorized) return;
    const [ov, hm, settings, announcements, articles, videos, albums, documents, adSlots] = await Promise.all([
      client.getOverview(),
      client.getHome(),
      client.getSettings(),
      client.listAnnouncements(),
      client.listArticles(),
      client.listVideos(),
      client.listGallery(),
      client.listDocuments(),
      client.listAds(),
    ]);
    setOverview(ov);
    setHomeBundle({
      draft: hm.draft,
      published: hm.published,
      revisions: hm.revisions,
      settings,
      announcements,
      articles,
      videos,
      albums,
      documents,
      adSlots,
    });
  }, [client, isAuthorized]);

  useEffect(() => {
    loadOverviewAndHome().catch(() => {});
  }, [loadOverviewAndHome]);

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

  const selectModule = (mod: AdminModuleKey) => {
    if (previewDemo) {
      navigate(mod === 'dashboard' ? '/__preview/admin' : `/__preview/admin/${mod}`);
    } else if (isAdminHost) {
      navigate(mod === 'dashboard' ? '/dashboard' : `/${mod}`);
    } else {
      if (mod === 'dashboard') navigate('/admin');
      else if (mod === 'home-manager') navigate('/home-manager');
      else navigate(`/admin/${mod}`);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint = authStatus?.needsBootstrap ? '/api/auth/bootstrap' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
      } else {
        setToken(data.token);
        setPassword('');
      }
    } catch {
      setAuthError('Unable to reach authentication server.');
    } finally {
      setAuthLoading(false);
    }
  };

  const notifCounts = useMemo(
    () => ({
      pendingComments: overview?.recentComments.filter((c) => c.status === 'pending').length || 0,
      unreadMessages: overview?.recentMessages.filter((m) => m.status === 'unread').length || 0,
      scheduledArticles: overview?.kpis.scheduledArticles || 0,
    }),
    [overview]
  );

  if (!isAuthorized) {
    const needsBootstrap = authStatus?.needsBootstrap;
    return (
      <div className="min-h-screen bg-[#01132C] flex items-center justify-center p-4 text-white">
        <div className="w-full max-w-md bg-white dark:bg-[#041F3E] text-[#0F172A] dark:text-white rounded-2xl border border-[#E2E8F0] dark:border-[#123661] shadow-2xl p-6 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="flex justify-center">
              <STLogoMark size={52} />
            </div>
            <h1 className="font-display font-extrabold text-xl">Administration Console</h1>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              {needsBootstrap
                ? 'First-run setup: create your owner administrator password to unlock CMS controls.'
                : 'Sign in with your administrator credentials or Cloudflare Access identity.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Administrator Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {needsBootstrap ? 'Create Owner Password (min 8 chars)' : 'Password / Admin Passcode'}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-10 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-sm"
              />
            </div>
            {authError && (
              <div className="p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-medium">
                {authError}
              </div>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full h-10 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {needsBootstrap ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>{authLoading ? 'Verifying...' : needsBootstrap ? 'Claim Owner Account & Sign In' : 'Sign In'}</span>
            </button>
          </form>

          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between text-xs text-slate-500">
            <button
              type="button"
              onClick={() => {
                window.location.href = getPublicSiteUrl('/');
              }}
              className="hover:text-[#155EEF] font-medium"
            >
              ← Return to Website
            </button>
            {import.meta.env.DEV && (
              <button type="button" onClick={() => navigate('/__preview/admin')} className="text-[#155EEF] font-semibold">
                Open Isolated Demo Preview →
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminShell
      activeModule={activeModule}
      onSelectModule={selectModule}
      onNewPost={() => {
        setStartCreatingArticle(true);
        selectModule('articles');
      }}
      onSignOut={() => {
        setToken(null);
        if (isAdminHost) {
          window.location.href = '/cdn-cgi/access/logout';
        } else {
          window.location.href = getPublicSiteUrl('/');
        }
      }}
      isDemoPreview={previewDemo}
      adminSearch={client.adminSearch}
      notifCounts={notifCounts}
    >
      {toast && (
        <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-[11px] underline">
            Dismiss
          </button>
        </div>
      )}

      {!overview ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading administration workspace...</div>
      ) : activeModule === 'dashboard' ? (
        <AdminDashboardView
          overview={overview}
          integrations={homeBundle?.settings.integrations}
          settings={homeBundle?.settings}
          onNavigateModule={selectModule}
          onNewArticle={() => {
            setStartCreatingArticle(true);
            selectModule('articles');
          }}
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
      ) : (
        <AdminModuleContent
          moduleKey={activeModule}
          client={client}
          overview={overview}
          startCreatingArticle={startCreatingArticle}
          onClearCreatingArticle={() => setStartCreatingArticle(false)}
          onOpenHomeManager={() => selectModule('home-manager')}
          onDataChanged={async () => {
            await loadOverviewAndHome();
            onPublicDataChanged();
          }}
        />
      )}

      {authSitePreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex flex-col">
          <div className="bg-[#01132C] text-white px-4 py-2.5 flex items-center justify-between text-xs border-b border-white/15">
            <span className="font-semibold">
              Authenticated Website Preview (Maintenance Mode remains Active for public visitors)
            </span>
            <button
              type="button"
              onClick={() => setAuthSitePreview(null)}
              className="px-3 py-1 rounded bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-semibold"
            >
              Close Preview
            </button>
          </div>
          <div className="flex-1 overflow-y-auto bg-[#F8FAFC]">
            <HomePageRenderer
              layout={authSitePreview.homeLayout}
              settings={authSitePreview.settings}
              announcements={authSitePreview.announcements}
              articles={authSitePreview.articles}
              videos={authSitePreview.videos}
              albums={authSitePreview.albums}
              documents={authSitePreview.documents}
              adSlots={authSitePreview.adSlots}
              previewEnabled={false}
            />
          </div>
        </div>
      )}
    </AdminShell>
  );
}
