import type {
  AdCampaignRecord,
  AdItemRecord,
  AdSlotRecord,
  AdminOverviewData,
  AdminUiPreferences,
  AdvertisementSettings,
  AnalyticsDateRangeQuery,
  AnnouncementRecord,
  ArticleRecord,
  ArticleRevisionRecord,
  AuditLogRecord,
  BackupRecord,
  CategoryRecord,
  CommentRecord,
  DocumentRecord,
  FooterLinkItem,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  MaintenanceConfig,
  MaintenanceStatus,
  MessageRecord,
  NavigationItem,
  NewsletterCampaignRecord,
  PageRecord,
  PageSidebarConfig,
  RedirectRecord,
  SiteSettings,
  SocialLinkItem,
  SubscriberRecord,
  TagRecord,
  TemplateDesignConfig,
  TemplateRevisionEntry,
  UserProfileRecord,
  UserRecord,
  VideoRecord,
} from '../shared/types';
import type { BackupConflictSummary } from '../shared/cmsLogic';
import type {
  HomeImportExecuteRequest,
  HomeImportExecuteResult,
  HomeImportHistoryEntry,
  HomeImportJob,
  HomeImportMode,
  HomeImportRollbackStepResponse,
  HomeImportStepResponse,
  HomeTemplateMeta,
  ImportComparisonReport,
  ImportSectionKey,
  RollbackConflictResolution,
  RollbackInspectionReport,
  TemplateValidationReport,
} from '../shared/homeImport';

export interface PublicBootstrapData {
  previewEnabled?: boolean;
  serverNowIso?: string;
  turnstileSiteKey?: string | null;
  homeLayout: HomeLayoutDocument;
  settings: SiteSettings;
  announcements: AnnouncementRecord[];
  articles: ArticleRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  documents: DocumentRecord[];
  adSlots: AdSlotRecord[];
  adItems?: AdItemRecord[];
  categories?: CategoryRecord[];
  pages: { id: string; slug: string; title: string; template: string; showInSitemap: boolean }[];
}

export interface PublicMaintenanceStatusResponse {
  ok: boolean;
  serverNowIso: string;
  maintenanceActive: boolean;
  status: MaintenanceStatus;
  startsAtIso: string | null;
  endsAtIso: string | null;
  autoRestore: boolean;
  previewEnabled: boolean;
}

export const PRODUCTION_PUBLIC_ORIGIN = 'https://salikramtimalsina.com.np';

export function isAdminHostnameRuntime(): boolean {
  return typeof window !== 'undefined' && window.location.hostname.toLowerCase().startsWith('admin.');
}

export function getPublicSiteUrl(targetPath = '/'): string {
  const normalized = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
  if (isAdminHostnameRuntime() || !import.meta.env.DEV) {
    return normalized === '/' ? PRODUCTION_PUBLIC_ORIGIN : `${PRODUCTION_PUBLIC_ORIGIN}${normalized}`;
  }
  return normalized;
}

export async function fetchPublicBootstrap(previewHome = false): Promise<PublicBootstrapData> {
  const res = await fetch(`/api/public/bootstrap${previewHome ? '?previewHome=1' : ''}`);
  if (!res.ok) throw new Error('Failed to load site data');
  return res.json();
}

export async function fetchAdminPublicPreview(opts?: {
  previewDemo?: boolean;
  token?: string | null;
}): Promise<PublicBootstrapData> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (opts?.previewDemo && import.meta.env.DEV) {
    headers['x-preview-demo'] = '1';
  }
  if (opts?.token) {
    headers['Authorization'] = `Bearer ${opts.token}`;
  }
  const res = await fetch('/api/admin/public-preview', { headers, credentials: 'same-origin' });
  if (!res.ok) {
    const err = new Error('Failed to load authenticated preview data');
    (err as any).status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchPublicMaintenanceStatus(): Promise<PublicMaintenanceStatusResponse> {
  const res = await fetch('/api/public/maintenance-status', { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to check maintenance status');
  return res.json();
}

export async function fetchPublicArticle(slug: string): Promise<{ article: ArticleRecord; comments: CommentRecord[]; related: ArticleRecord[] } | null> {
  const res = await fetch(`/api/public/articles/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Failed to fetch article');
  return res.json();
}

export async function fetchPublicPage(slug: string): Promise<PageRecord | null> {
  const res = await fetch(`/api/public/pages/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Failed to fetch page');
  return res.json();
}

export async function fetchPublicVideo(slug: string): Promise<{ video: VideoRecord; related: VideoRecord[] } | null> {
  const res = await fetch(`/api/public/videos/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Failed to fetch video');
  return res.json();
}

export async function fetchPublicAlbum(slug: string): Promise<GalleryAlbumRecord | null> {
  const res = await fetch(`/api/public/gallery/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Failed to fetch album');
  return res.json();
}

export async function fetchPublicDocument(slug: string): Promise<DocumentRecord | null> {
  const res = await fetch(`/api/public/documents/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Failed to fetch document');
  return res.json();
}

export async function searchPublic(q: string, type = 'all'): Promise<{ query: string; results: Array<{ id: string; type: string; title: string; excerpt: string; href: string; thumbnail?: string; meta: string }> }> {
  const res = await fetch(`/api/public/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`);
  if (!res.ok) throw new Error('Search failed');
  return res.json();
}

export async function submitComment(payload: {
  targetSlug: string;
  targetTitle: string;
  authorName: string;
  authorEmail?: string;
  content: string;
  turnstileToken?: string;
}) {
  const res = await fetch('/api/public/comments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to submit comment');
  return data;
}

export async function submitContact(payload: {
  name: string;
  email: string;
  subject: string;
  category: string;
  message: string;
  idempotencyKey?: string;
  turnstileToken?: string;
}) {
  const res = await fetch('/api/public/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to send message');
  return data as {
    ok: boolean;
    message: string;
    referenceNumber?: string;
    adminNotificationStatus?: string;
    autoReplyStatus?: string;
    duplicate?: boolean;
  };
}

export async function subscribeNewsletter(payload: {
  email: string;
  name?: string;
  groupName?: string;
  turnstileToken?: string;
}) {
  const res = await fetch('/api/public/newsletter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to subscribe');
  return data as { status: 'created' | 'duplicate' | 'pending'; message: string };
}

export async function confirmNewsletter(token: string) {
  const res = await fetch('/api/public/newsletter/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to confirm subscription');
  return data as { ok: boolean; confirmed: boolean; message: string };
}

export async function unsubscribeNewsletter(input: string | { email?: string; token?: string }) {
  const payload = typeof input === 'string' ? { token: input } : input;
  const res = await fetch('/api/public/newsletter/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to unsubscribe');
  return data as { ok: boolean; unsubscribed: boolean; message: string };
}

export function trackPublicPageView(payload: {
  eventType?: 'pageview' | 'video_play' | 'gallery_open' | 'document_download';
  path: string;
  entityType?: string;
  entitySlug?: string;
  durationSeconds?: number;
}) {
  if (typeof window === 'undefined') return;
  fetch('/api/public/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, referrer: document.referrer || '' }),
    keepalive: true,
  }).catch(() => {});
}

export const trackPublicInteraction = trackPublicPageView;

export function trackPublicAdEvent(slotKey: string, eventType: 'impression' | 'click', reqPath: string, adId?: string) {
  if (typeof window === 'undefined') return;
  fetch('/api/public/ad-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slotKey, eventType, path: reqPath, ...(adId ? { adId } : {}) }),
    keepalive: true,
  }).catch(() => {});
}

export function createAdminClient(opts: { previewDemo: boolean; token?: string | null }) {
  const headers = (extra?: Record<string, string>) => {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...extra,
    };
    if (opts.previewDemo && import.meta.env.DEV) {
      h['x-preview-demo'] = '1';
    }
    if (opts.token) {
      h['Authorization'] = `Bearer ${opts.token}`;
    }
    return h;
  };

  async function req<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers: headers(init?.headers as Record<string, string> | undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      (err as any).status = res.status;
      throw err;
    }
    return data as T;
  }

  return {
    getOverview: () => req<AdminOverviewData>('/api/admin/overview'),
    getHome: () => req<{ draft: HomeLayoutDocument; published: HomeLayoutDocument; revisions: HomeLayoutDocument[] }>('/api/admin/home'),
    saveHomeDraft: (layout: HomeLayoutDocument) => req<HomeLayoutDocument>('/api/admin/home/draft', { method: 'PUT', body: JSON.stringify(layout) }),
    publishHome: (note?: string) => req<HomeLayoutDocument>('/api/admin/home/publish', { method: 'POST', body: JSON.stringify({ note }) }),
    scheduleHome: (scheduledAt: string, layout: HomeLayoutDocument) =>
      req<HomeLayoutDocument>('/api/admin/home/schedule', { method: 'POST', body: JSON.stringify({ scheduledAt, layout }) }),
    rollbackHome: (versionId: string) => req<HomeLayoutDocument>('/api/admin/home/rollback', { method: 'POST', body: JSON.stringify({ versionId }) }),
    resetHome: () => req<HomeLayoutDocument>('/api/admin/home/reset', { method: 'POST', body: '{}' }),
    getHomeTemplates: () => req<{ templates: HomeTemplateMeta[] }>('/api/admin/home/templates'),
    getOriginalTemplatePreview: () => req<PublicBootstrapData>('/api/admin/home/templates/original-preview'),
    validateHomeImport: (templateId?: string) =>
      req<TemplateValidationReport>('/api/admin/home/import/validate', {
        method: 'POST',
        body: JSON.stringify({ templateId }),
      }),
    previewHomeImport: (payload: { templateId?: string; mode: HomeImportMode; selectedKeys: ImportSectionKey[] }) =>
      req<ImportComparisonReport>('/api/admin/home/import/preview', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    startHomeImport: (payload: HomeImportExecuteRequest) =>
      req<{ ok: boolean; job: HomeImportJob; importEntry: HomeImportHistoryEntry; progressPercent: number }>(
        '/api/admin/home/import/start',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    stepHomeImport: (jobId: string) =>
      req<HomeImportStepResponse>('/api/admin/home/import/step', {
        method: 'POST',
        body: JSON.stringify({ jobId }),
      }),
    cancelHomeImport: (jobId: string) =>
      req<{
        ok: boolean;
        done: boolean;
        remainingItems: number;
        job: HomeImportJob;
        importEntry: HomeImportHistoryEntry;
      }>('/api/admin/home/import/cancel', {
        method: 'POST',
        body: JSON.stringify({ jobId }),
      }),
    getHomeImportJob: (jobId: string) =>
      req<{ job: HomeImportJob }>(`/api/admin/home/import/jobs/${encodeURIComponent(jobId)}`),
    approveScheduledSampleContent: (payload: { articleIds: string[]; publishNow?: boolean }) =>
      req<{ ok: boolean; approvedCount: number }>('/api/admin/home/import/approve-scheduled', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    executeHomeImport: (payload: HomeImportExecuteRequest) =>
      req<HomeImportExecuteResult>('/api/admin/home/import/execute', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    publishImportedHome: (payload?: { importId?: string; note?: string; approveScheduledIds?: string[] }) =>
      req<{
        ok: boolean;
        publishedLayout: HomeLayoutDocument;
        settings: SiteSettings;
        promotedCount: number;
        importEntry: HomeImportHistoryEntry | null;
      }>('/api/admin/home/import/publish', {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }),
    listHomeImportHistory: () => req<{ history: HomeImportHistoryEntry[] }>('/api/admin/home/import/history'),
    inspectHomeImportRollback: (jobId: string) =>
      req<RollbackInspectionReport>('/api/admin/home/import/rollback/inspect', {
        method: 'POST',
        body: JSON.stringify({ jobId }),
      }),
    stepHomeImportRollback: (payload: {
      jobId: string;
      conflictResolutions?: Record<string, RollbackConflictResolution>;
    }) =>
      req<HomeImportRollbackStepResponse>('/api/admin/home/import/rollback/step', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    rollbackHomeImport: (importId: string, conflictResolutions?: Record<string, RollbackConflictResolution>) =>
      req<{
        ok: boolean;
        importEntry: HomeImportHistoryEntry;
        draftLayout: HomeLayoutDocument;
        publishedLayout: HomeLayoutDocument;
        settings: SiteSettings;
      }>('/api/admin/home/import/rollback', {
        method: 'POST',
        body: JSON.stringify({ importId, conflictResolutions }),
      }),

    listArticles: () => req<ArticleRecord[]>('/api/admin/articles'),
    saveArticle: (a: ArticleRecord & { confirmUnpublish?: boolean; revisionNote?: string }) =>
      req<ArticleRecord>('/api/admin/articles', { method: 'POST', body: JSON.stringify(a) }),
    bulkArticles: (ids: string[], action: 'published' | 'draft' | 'archived' | 'trashed' | 'delete') =>
      req<{ ok: boolean; affected: number }>('/api/admin/articles/bulk', { method: 'POST', body: JSON.stringify({ ids, action }) }),
    deleteArticle: (id: string) => req('/api/admin/articles/' + id, { method: 'DELETE' }),

    listPages: () => req<PageRecord[]>('/api/admin/pages'),
    savePage: (p: PageRecord) => req<PageRecord>('/api/admin/pages', { method: 'POST', body: JSON.stringify(p) }),
    deletePage: (id: string) => req('/api/admin/pages/' + id, { method: 'DELETE' }),

    listVideos: () => req<VideoRecord[]>('/api/admin/videos'),
    saveVideo: (v: VideoRecord) => req<VideoRecord>('/api/admin/videos', { method: 'POST', body: JSON.stringify(v) }),
    deleteVideo: (id: string) => req('/api/admin/videos/' + id, { method: 'DELETE' }),

    listGallery: () => req<GalleryAlbumRecord[]>('/api/admin/gallery'),
    saveAlbum: (al: GalleryAlbumRecord) => req<GalleryAlbumRecord>('/api/admin/gallery', { method: 'POST', body: JSON.stringify(al) }),
    deleteAlbum: (id: string) => req('/api/admin/gallery/' + id, { method: 'DELETE' }),
    savePhoto: (ph: GalleryPhotoRecord) => req<GalleryPhotoRecord>('/api/admin/gallery/photos', { method: 'POST', body: JSON.stringify(ph) }),
    deletePhoto: (id: string) => req('/api/admin/gallery/photos/' + id, { method: 'DELETE' }),

    listDocuments: () => req<DocumentRecord[]>('/api/admin/documents'),
    saveDocument: (d: DocumentRecord) => req<DocumentRecord>('/api/admin/documents', { method: 'POST', body: JSON.stringify(d) }),
    deleteDocument: (id: string) => req('/api/admin/documents/' + id, { method: 'DELETE' }),

    listMedia: () => req<MediaAssetRecord[]>('/api/admin/media'),
    getMediaUsage: (id: string) => req<{ refs: { entityType: string; id: string; title: string }[] }>(`/api/admin/media/${id}/usage`),
    uploadMedia: (payload: { fileName: string; mimeType: string; base64Data: string; folder?: string; altText?: string; replaceAssetId?: string }) =>
      req<MediaAssetRecord>('/api/admin/upload', { method: 'POST', body: JSON.stringify(payload) }),
    deleteMedia: (id: string) => req('/api/admin/media/' + id, { method: 'DELETE' }),

    listComments: () => req<CommentRecord[]>('/api/admin/comments'),
    updateComment: (id: string, patch: Partial<CommentRecord>) => req<CommentRecord>('/api/admin/comments/' + id, { method: 'PATCH', body: JSON.stringify(patch) }),
    deleteComment: (id: string) => req('/api/admin/comments/' + id, { method: 'DELETE' }),

    listMessages: () => req<MessageRecord[]>('/api/admin/messages'),
    updateMessage: (id: string, patch: Partial<MessageRecord>) => req<MessageRecord>('/api/admin/messages/' + id, { method: 'PATCH', body: JSON.stringify(patch) }),

    listSubscribers: () => req<SubscriberRecord[]>('/api/admin/newsletter'),
    updateSubscriber: (id: string, patch: Partial<SubscriberRecord>) => req('/api/admin/newsletter/' + id, { method: 'PATCH', body: JSON.stringify(patch) }),
    listNewsletterCampaigns: () => req<NewsletterCampaignRecord[]>('/api/admin/newsletter/campaigns'),
    saveNewsletterCampaign: (c: NewsletterCampaignRecord) =>
      req<NewsletterCampaignRecord>('/api/admin/newsletter/campaigns', { method: 'POST', body: JSON.stringify(c) }),
    deleteNewsletterCampaign: (id: string) => req('/api/admin/newsletter/campaigns/' + id, { method: 'DELETE' }),

    listAnnouncements: () => req<AnnouncementRecord[]>('/api/admin/announcements'),
    saveAnnouncement: (a: AnnouncementRecord) => req<AnnouncementRecord>('/api/admin/announcements', { method: 'POST', body: JSON.stringify(a) }),
    deleteAnnouncement: (id: string) => req('/api/admin/announcements/' + id, { method: 'DELETE' }),

    listAds: () => req<AdSlotRecord[]>('/api/admin/ads'),
    saveAd: (ad: AdSlotRecord) => req<AdSlotRecord>('/api/admin/ads', { method: 'POST', body: JSON.stringify(ad) }),

    getSettings: () => req<SiteSettings>('/api/admin/settings'),
    saveSettings: (s: SiteSettings) => req<SiteSettings>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(s) }),

    getMaintenance: () =>
      req<{
        serverNowIso: string;
        maintenanceMode: boolean;
        status: MaintenanceStatus;
        maintenance: MaintenanceConfig;
        settings: SiteSettings;
      }>('/api/admin/maintenance'),
    saveMaintenanceConfig: (patch: Partial<MaintenanceConfig>) =>
      req<{ serverNowIso: string; maintenanceMode: boolean; maintenance: MaintenanceConfig; settings: SiteSettings }>(
        '/api/admin/maintenance/config',
        { method: 'PUT', body: JSON.stringify(patch) }
      ),
    activateMaintenance: (payload?: Partial<MaintenanceConfig>) =>
      req<{ serverNowIso: string; maintenanceMode: boolean; maintenance: MaintenanceConfig; settings: SiteSettings }>(
        '/api/admin/maintenance/activate',
        { method: 'POST', body: JSON.stringify(payload || {}) }
      ),
    extendMaintenance: (minutes: number) =>
      req<{ serverNowIso: string; maintenanceMode: boolean; maintenance: MaintenanceConfig; settings: SiteSettings }>(
        '/api/admin/maintenance/extend',
        { method: 'POST', body: JSON.stringify({ minutes }) }
      ),
    scheduleMaintenance: (payload: Partial<MaintenanceConfig>) =>
      req<{ serverNowIso: string; maintenanceMode: boolean; maintenance: MaintenanceConfig; settings: SiteSettings }>(
        '/api/admin/maintenance/schedule',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    cancelMaintenance: () =>
      req<{ serverNowIso: string; maintenanceMode: boolean; maintenance: MaintenanceConfig; settings: SiteSettings }>(
        '/api/admin/maintenance/cancel',
        { method: 'POST', body: '{}' }
      ),
    disableMaintenance: () =>
      req<{ serverNowIso: string; maintenanceMode: boolean; maintenance: MaintenanceConfig; settings: SiteSettings }>(
        '/api/admin/maintenance/disable',
        { method: 'POST', body: '{}' }
      ),
    getAdminPublicPreview: () => req<PublicBootstrapData>('/api/admin/public-preview'),

    listUsers: () => req<UserRecord[]>('/api/admin/users'),
    saveUser: (u: UserRecord) => req<UserRecord>('/api/admin/users', { method: 'POST', body: JSON.stringify(u) }),

    listRedirects: () => req<RedirectRecord[]>('/api/admin/redirects'),
    saveRedirect: (r: RedirectRecord) => req<RedirectRecord>('/api/admin/redirects', { method: 'POST', body: JSON.stringify(r) }),
    deleteRedirect: (id: string) => req('/api/admin/redirects/' + id, { method: 'DELETE' }),

    adminSearch: (q: string) =>
      req<Array<{ id: string; type: string; title: string; subtitle: string; module: string }>>(`/api/admin/search?q=${encodeURIComponent(q)}`),
    listAudit: () => req<AuditLogRecord[]>('/api/admin/audit'),
    listBackups: () => req<BackupRecord[]>('/api/admin/backups'),
    exportBackup: (scope: 'database' | 'full' = 'database') => req<Record<string, unknown>>(`/api/admin/backup?scope=${scope}`),
    createBackup: (type: 'database' | 'full' = 'database', note?: string) =>
      req<{ record: BackupRecord; snapshot: Record<string, unknown> }>('/api/admin/backup', {
        method: 'POST',
        body: JSON.stringify({ type, note }),
      }),
    downloadSavedBackup: (id: string) => req<Record<string, unknown>>(`/api/admin/backups/${id}/download`),
    inspectBackup: (snapshot: Record<string, unknown>) =>
      req<BackupConflictSummary>('/api/admin/backup/inspect', { method: 'POST', body: JSON.stringify(snapshot) }),
    restoreBackup: (snapshot: Record<string, unknown>) =>
      req<{ ok: boolean; safetyBackupId?: string; summary?: BackupConflictSummary }>('/api/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify(snapshot),
      }),
    runScheduledPublish: () => req<{ articlesPublished: number; homePublished: boolean }>('/api/admin/cron/publish-due', { method: 'POST', body: '{}' }),

    // Phase 2: Article Revisions, Working Draft Autosave, Preview, Categories & Tags
    listArticleRevisions: (articleId: string) =>
      req<ArticleRevisionRecord[]>(`/api/admin/articles/${encodeURIComponent(articleId)}/revisions`),
    saveArticleRevision: (articleId: string, payload: Partial<ArticleRevisionRecord>) =>
      req<ArticleRevisionRecord>(`/api/admin/articles/${encodeURIComponent(articleId)}/revisions`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    autosaveArticle: (articleId: string, payload: Partial<ArticleRecord> & { manual?: boolean }) =>
      req<{ ok: boolean; revision: ArticleRevisionRecord; livePreserved: boolean }>(
        `/api/admin/articles/${encodeURIComponent(articleId)}/autosave`,
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    discardArticleWorkingDraft: (articleId: string) =>
      req<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(articleId)}/working-draft`, {
        method: 'DELETE',
      }),
    unpublishArticle: (articleId: string, note?: string) =>
      req<{ ok: boolean; article: ArticleRecord }>(`/api/admin/articles/${encodeURIComponent(articleId)}/unpublish`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true, note }),
      }),
    restoreArticleRevision: (articleId: string, revisionId: string, applyToLive = false) =>
      req<{ ok: boolean; article?: ArticleRecord; revision: ArticleRevisionRecord; livePreserved?: boolean }>(
        `/api/admin/articles/${encodeURIComponent(articleId)}/restore-revision`,
        { method: 'POST', body: JSON.stringify({ revisionId, applyToLive }) }
      ),
    getArticlePreview: (articleId: string, useWorking = true) =>
      req<{
        article: ArticleRecord;
        workingDraft: ArticleRevisionRecord | null;
        renderedHtml: string;
        headings: Array<{ id: string; level: number; text: string }>;
        stats: { words: number; characters: number; readingMinutes: number; readingTimeLabel: string };
      }>(`/api/admin/articles/${encodeURIComponent(articleId)}/preview?useWorking=${useWorking ? '1' : '0'}`),

    listCategories: () => req<CategoryRecord[]>('/api/admin/categories'),
    saveCategory: (c: Partial<CategoryRecord>) =>
      req<CategoryRecord>('/api/admin/categories', { method: 'POST', body: JSON.stringify(c) }),
    deleteCategory: (id: string, reassignTo = 'General') =>
      req<{ ok: boolean }>(`/api/admin/categories/${encodeURIComponent(id)}?reassignTo=${encodeURIComponent(reassignTo)}`, {
        method: 'DELETE',
      }),
    listTags: () => req<TagRecord[]>('/api/admin/tags'),
    saveTag: (t: Partial<TagRecord>) => req<TagRecord>('/api/admin/tags', { method: 'POST', body: JSON.stringify(t) }),
    deleteTag: (id: string) => req<{ ok: boolean }>(`/api/admin/tags/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    // Phase 2: Complete Template Editor
    fetchTemplateEditor: () =>
      req<{
        publishedDesign: TemplateDesignConfig;
        draftDesign: TemplateDesignConfig;
        history: TemplateRevisionEntry[];
        navigation: NavigationItem[];
        footerQuickLinks: FooterLinkItem[];
        footerInfoLinks: FooterLinkItem[];
        socialLinks: SocialLinkItem[];
        sidebarConfig: PageSidebarConfig;
        settings: SiteSettings;
      }>('/api/admin/template'),
    saveTemplateDraft: (payload: {
      draftDesign: TemplateDesignConfig;
      navigation?: NavigationItem[];
      footerQuickLinks?: FooterLinkItem[];
      footerInfoLinks?: FooterLinkItem[];
      socialLinks?: SocialLinkItem[];
      sidebarConfig?: PageSidebarConfig;
    }) =>
      req<{ ok: boolean; draftDesign: TemplateDesignConfig; settings: SiteSettings }>('/api/admin/template/draft', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    publishTemplate: (note?: string, draftDesign?: TemplateDesignConfig) =>
      req<{ ok: boolean; publishedDesign: TemplateDesignConfig; historyEntry: TemplateRevisionEntry; settings: SiteSettings }>(
        '/api/admin/template/publish',
        { method: 'POST', body: JSON.stringify({ note, draftDesign }) }
      ),
    restoreTemplateRevision: (revisionId: string) =>
      req<{ ok: boolean; draftDesign: TemplateDesignConfig }>('/api/admin/template/restore', {
        method: 'POST',
        body: JSON.stringify({ revisionId }),
      }),
    resetTemplateDraft: () =>
      req<{ ok: boolean; draftDesign: TemplateDesignConfig }>('/api/admin/template/reset', {
        method: 'POST',
        body: '{}',
      }),

    // Phase 2: Advertisement Manager
    fetchAdsBundle: () =>
      req<{
        adsConfig: AdvertisementSettings;
        adSlots: AdSlotRecord[];
        adItems: AdItemRecord[];
        campaigns: AdCampaignRecord[];
        adEvents: Array<{ id: string; slotKey: string; eventType: string; path: string; adId?: string; createdAt: string }>;
        adsTxt: string;
      }>('/api/admin/ads/bundle'),
    saveAdsConfig: (config: Partial<AdvertisementSettings>) =>
      req<{ ok: boolean; adsConfig: AdvertisementSettings; adsTxt: string }>('/api/admin/ads/config', {
        method: 'PUT',
        body: JSON.stringify(config),
      }),
    listAdItems: () => req<AdItemRecord[]>('/api/admin/ads/items'),
    saveAdItem: (item: Partial<AdItemRecord>) =>
      req<AdItemRecord>('/api/admin/ads/items', { method: 'POST', body: JSON.stringify(item) }),
    deleteAdItem: (id: string) =>
      req<{ ok: boolean }>(`/api/admin/ads/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    saveAdCampaign: (camp: Partial<AdCampaignRecord>) =>
      req<AdCampaignRecord>('/api/admin/ads/campaigns', { method: 'POST', body: JSON.stringify(camp) }),
    deleteAdCampaign: (id: string) =>
      req<{ ok: boolean }>(`/api/admin/ads/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    // Phase 2: Preferences, Profile, Security Summary
    fetchAdminPreferences: () => req<AdminUiPreferences>('/api/admin/preferences'),
    saveAdminPreferences: (prefs: AdminUiPreferences) =>
      req<AdminUiPreferences>('/api/admin/preferences', { method: 'PUT', body: JSON.stringify(prefs) }),
    fetchAdminProfile: () => req<UserProfileRecord>('/api/admin/profile'),
    saveAdminProfile: (patch: { name?: string; bio?: string; avatarUrl?: string; signature?: string; roleTitle?: string }) =>
      req<{ ok: boolean }>('/api/admin/profile', { method: 'PUT', body: JSON.stringify(patch) }),
    fetchSecuritySummary: () =>
      req<{
        runtime: string;
        cfAccessConfigured: boolean;
        cfAccessTeamDomain: string;
        turnstileConfigured: boolean;
        emailConfigured: boolean;
        r2Configured: boolean;
        activeUsers: number;
        totalUsers: number;
        recentSecurityEvents: AuditLogRecord[];
      }>('/api/admin/security'),

    // Phase 3: Communication Centre, Email Outbox, Templates, Notifications, Automations & Ticker
    fetchCommBundle: () =>
      req<{
        settings: import('../shared/communication').CommunicationSettings;
        providerStatus: import('../shared/communication').EmailProviderStatusInfo;
        messages: import('../shared/types').MessageRecord[];
        outbox: import('../shared/communication').EmailOutboxRecord[];
        templates: import('../shared/communication').EmailTemplateRecord[];
        rules: import('../shared/communication').AutomationRuleRecord[];
        folderCounts: Record<string, number>;
      }>('/api/admin/comm/bundle'),
    fetchMessageThread: (id: string) =>
      req<{ message: import('../shared/types').MessageRecord; thread: import('../shared/communication').EmailOutboxRecord[] }>(
        `/api/admin/messages/${encodeURIComponent(id)}`
      ),
    composeEmail: (payload: {
      action: 'draft' | 'schedule' | 'send';
      draftId?: string;
      fromEmail?: string;
      toEmail: string;
      ccEmails?: string;
      bccEmails?: string;
      subject: string;
      htmlBody: string;
      textBody?: string;
      scheduledAt?: string | null;
      confirmSend?: boolean;
    }) =>
      req<{ ok: boolean; error?: string; outbox?: import('../shared/communication').EmailOutboxRecord; isPreview?: boolean }>(
        '/api/admin/messages/compose',
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    replyToMessage: (
      id: string,
      payload: {
        action: 'draft' | 'schedule' | 'send';
        subject?: string;
        htmlBody: string;
        textBody?: string;
        fromEmail?: string;
        scheduledAt?: string | null;
        confirmSend?: boolean;
      }
    ) =>
      req<{ ok: boolean; error?: string; outbox?: import('../shared/communication').EmailOutboxRecord; isPreview?: boolean }>(
        `/api/admin/messages/${encodeURIComponent(id)}/reply`,
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    saveMessageNote: (id: string, note: string) =>
      req<import('../shared/types').MessageRecord>(`/api/admin/messages/${encodeURIComponent(id)}/note`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      }),
    bulkUpdateMessages: (ids: string[], action: 'read' | 'unread' | 'star' | 'archive' | 'spam' | 'trash' | 'restore' | 'delete') =>
      req<{ ok: boolean; count: number }>('/api/admin/messages/bulk', {
        method: 'PATCH',
        body: JSON.stringify({ ids, action }),
      }),
    deleteMessageRecord: (id: string) =>
      req<{ ok: boolean }>(`/api/admin/messages/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    fetchEmailStatus: () =>
      req<{ status: import('../shared/communication').EmailProviderStatusInfo; settings: import('../shared/communication').CommunicationSettings }>(
        '/api/admin/email/status'
      ),
    saveEmailSettings: (patch: Partial<import('../shared/communication').CommunicationSettings>) =>
      req<{ ok: boolean; settings: import('../shared/communication').CommunicationSettings; status: import('../shared/communication').EmailProviderStatusInfo }>(
        '/api/admin/email/settings',
        { method: 'PUT', body: JSON.stringify(patch) }
      ),
    processEmailOutbox: () =>
      req<{ processed: number; accepted: number; failed: number; blocked: number }>('/api/admin/email/outbox/process', {
        method: 'POST',
        body: '{}',
      }),
    retryEmailOutbox: (id: string) =>
      req<import('../shared/communication').EmailOutboxRecord>(`/api/admin/email/outbox/${encodeURIComponent(id)}/retry`, {
        method: 'POST',
        body: '{}',
      }),
    cancelEmailOutbox: (id: string) =>
      req<import('../shared/communication').EmailOutboxRecord>(`/api/admin/email/outbox/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: '{}',
      }),
    saveEmailTemplate: (key: string, tpl: Partial<import('../shared/communication').EmailTemplateRecord>) =>
      req<import('../shared/communication').EmailTemplateRecord>(`/api/admin/email/templates/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify(tpl),
      }),
    resetEmailTemplate: (key: string) =>
      req<import('../shared/communication').EmailTemplateRecord>(`/api/admin/email/templates/${encodeURIComponent(key)}/reset`, {
        method: 'POST',
        body: '{}',
      }),
    sendTestEmail: (templateKey: string, confirm: boolean) =>
      req<{
        ok: boolean;
        error?: string;
        isPreview?: boolean;
        emailStatus?: string;
        failureCode?: string | null;
        testedTemplate?: string;
        outbox?: import('../shared/communication').EmailOutboxRecord;
        providerStatus?: import('../shared/communication').EmailProviderStatusInfo;
      }>('/api/admin/email/test', { method: 'POST', body: JSON.stringify({ templateKey, confirm }) }),
    fetchNotifications: (opts?: { category?: string; unread?: boolean; search?: string }) => {
      const qs = new URLSearchParams();
      if (opts?.category) qs.set('category', opts.category);
      if (opts?.unread) qs.set('unread', '1');
      if (opts?.search) qs.set('search', opts.search);
      return req<{ items: import('../shared/communication').AdminNotificationRecord[]; unreadCount: number }>(
        `/api/admin/notifications${qs.toString() ? `?${qs.toString()}` : ''}`
      );
    },
    markNotificationRead: (id: string, read = true) =>
      req<{ ok: boolean }>(`/api/admin/notifications/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        body: JSON.stringify({ read }),
      }),
    markAllNotificationsRead: () =>
      req<{ ok: boolean; markedRead: number }>('/api/admin/notifications/read-all', { method: 'POST', body: '{}' }),
    bulkNotifications: (ids: string[], action: 'read' | 'unread' | 'archive' | 'unarchive' | 'delete') =>
      req<{ ok: boolean; count: number }>('/api/admin/notifications/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids, action }),
      }),
    deleteNotification: (id: string) =>
      req<{ ok: boolean }>(`/api/admin/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    fetchAutomations: () =>
      req<{
        rules: import('../shared/communication').AutomationRuleRecord[];
        history: import('../shared/communication').AutomationExecutionRecord[];
      }>('/api/admin/automations'),
    updateAutomationRule: (id: string, patch: { enabled?: boolean; delayMinutes?: number }) =>
      req<import('../shared/communication').AutomationRuleRecord>(`/api/admin/automations/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      }),
    reorderAnnouncements: (orderedIds: string[]) =>
      req<{ ok: boolean }>('/api/admin/announcements/reorder', {
        method: 'POST',
        body: JSON.stringify({ orderedIds }),
      }),
    saveTickerAndPopupConfig: (payload: {
      tickerConfig?: Partial<import('../shared/communication').TickerSettings>;
      popupConfig?: Partial<import('../shared/communication').PopupAnnouncementConfig>;
      showTicker?: boolean;
    }) =>
      req<{
        ok: boolean;
        tickerConfig: import('../shared/communication').TickerSettings;
        popupConfig: import('../shared/communication').PopupAnnouncementConfig;
      }>('/api/admin/announcements/ticker-config', { method: 'PUT', body: JSON.stringify(payload) }),
    listSubscribersExtended: () => req<import('../shared/types').SubscriberRecord[]>('/api/admin/newsletter/subscribers-extended'),
    getAnalyticsSummary: (params?: AnalyticsDateRangeQuery) => {
      const sp = new URLSearchParams();
      if (params?.range) sp.set('range', params.range);
      if (params?.start) sp.set('start', params.start);
      if (params?.end) sp.set('end', params.end);
      const qs = sp.toString();
      return req<{
        range: string;
        start?: string;
        end?: string;
        analytics: AdminOverviewData['analytics'];
        earnings: AdminOverviewData['earnings'];
      }>(`/api/admin/analytics${qs ? `?${qs}` : ''}`);
    },
    resendSubscriberConfirmation: (id: string) =>
      req<{
        ok: boolean;
        delivered?: boolean;
        isPreview?: boolean;
        emailStatus?: string;
        subscriberId?: string;
        status?: string;
        expiresAt?: string;
        note: string;
      }>(`/api/admin/newsletter/subscribers/${encodeURIComponent(id)}/resend-confirm`, {
        method: 'POST',
        body: '{}',
      }),

    scanDemoCleanup: () => req<import('../shared/demoCleanup').DemoScanResult>('/api/admin/demo-cleanup/scan'),
    executeDemoCleanup: (payload: {
      mode: 'archive' | 'permanent';
      items: Array<{ entityType: import('../shared/demoCleanup').DemoEntityType; id: string }>;
    }) =>
      req<{
        ok: boolean;
        mode: 'archive' | 'permanent';
        processedCount: number;
        safetyBackupId: string;
        scan: import('../shared/demoCleanup').DemoScanResult;
      }>('/api/admin/demo-cleanup/execute', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  };
}
