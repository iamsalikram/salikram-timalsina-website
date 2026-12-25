import type { MediaAssetRecord } from '../shared/types';
import type {
  GuestbookEntryRecord,
  LifeLatelyItemRecord,
  LiteratureWorkRecord,
  PublicWeatherResponse,
  SocialPostRecord,
  TranslationOverrideRecord,
  TravelDestinationRecord,
  V2PublicBundle,
  V2SiteConfig,
  WebsiteVersionRevisionRecord,
} from '../shared/v2Types';

export async function fetchV2PublicBundle(): Promise<V2PublicBundle> {
  const res = await fetch('/api/public/v2/bundle');
  if (!res.ok) throw new Error('Failed to load site data');
  return res.json();
}

export async function fetchSitePreviewBundle(opts?: {
  previewDemo?: boolean;
  token?: string | null;
}): Promise<V2PublicBundle> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (opts?.previewDemo && import.meta.env.DEV) headers['x-preview-demo'] = '1';
  if (opts?.token) headers['Authorization'] = `Bearer ${opts.token}`;
  const res = await fetch('/api/admin/site/preview-bundle', {
    cache: 'no-store',
    credentials: 'same-origin',
    headers,
  });
  if (!res.ok) {
    const err = new Error(res.status === 401 || res.status === 403 ? 'Authentication required to view draft preview.' : 'Failed to load draft preview.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export async function fetchPublicWeather(params?: {
  lat?: number;
  lon?: number;
  city?: string;
}): Promise<PublicWeatherResponse> {
  const qs = new URLSearchParams();
  if (params?.lat !== undefined) qs.set('lat', String(params.lat));
  if (params?.lon !== undefined) qs.set('lon', String(params.lon));
  if (params?.city) qs.set('city', params.city);
  const res = await fetch(`/api/public/weather${qs.toString() ? `?${qs.toString()}` : ''}`);
  if (!res.ok) return { available: false, city: params?.city || '' };
  return res.json();
}

export async function likeLiteratureWork(slug: string): Promise<{ ok: boolean; likesCount: number }> {
  const res = await fetch(`/api/public/literature/${encodeURIComponent(slug)}/like`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to like work');
  return res.json();
}

export async function submitGuestbookEntry(payload: {
  name: string;
  email?: string;
  location?: string;
  message: string;
  turnstileToken?: string;
}): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/public/guestbook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Failed to submit note');
  return data as { ok: boolean; message: string };
}

export function createV2AdminClient(opts: { previewDemo: boolean; token?: string | null }) {
  async function req<T>(url: string, init?: RequestInit): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (opts.previewDemo && import.meta.env.DEV) headers['x-preview-demo'] = '1';
    if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;
    const res = await fetch(url, { ...init, credentials: 'same-origin', headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
    return data as T;
  }

  return {
    getSiteConfig: () =>
      req<{ siteName: string; version: string; liveConfig: V2SiteConfig; draftConfig: V2SiteConfig; revisions: WebsiteVersionRevisionRecord[] }>('/api/admin/site/config'),
    saveSiteDraft: (config: Partial<V2SiteConfig>, note?: string, scope?: 'identity') =>
      req<{ ok: boolean; draftConfig: V2SiteConfig }>('/api/admin/site/draft', {
        method: 'PUT',
        body: JSON.stringify({ config, note, ...(scope ? { scope } : {}) }),
      }),
    publishSiteConfig: (config?: Partial<V2SiteConfig>, note?: string, scope?: 'identity') =>
      req<{ ok: boolean; liveConfig: V2SiteConfig; draftConfig: V2SiteConfig; publishedAt: string }>('/api/admin/site/publish', {
        method: 'POST',
        body: JSON.stringify({ config, note, ...(scope ? { scope } : {}) }),
      }),
    listMedia: () => req<MediaAssetRecord[]>('/api/admin/media'),
    uploadMedia: (payload: { fileName: string; mimeType: string; base64Data: string; folder?: string; altText?: string }) =>
      req<{ id: string; url: string; fileName: string }>('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    bulkImportSalikramFile: (payload: {
      relativePath: string;
      fileName: string;
      mimeType: string;
      base64Data: string;
      altText?: string;
      caption?: string;
      location?: string;
    }) =>
      req<{
        asset: MediaAssetRecord;
        deduplicated: boolean;
        sha256: string;
        relativePath: string;
      }>('/api/admin/media/bulk-import', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    stageSalikramManifestDraft: (payload: {
      assignments: Array<{
        relativePath: string;
        mediaUrl: string;
        mediaId?: string;
        forceOverwrite?: boolean;
        metadata?: {
          alt?: string;
          caption?: string;
          location?: string;
          focalX?: number;
          focalY?: number;
        };
      }>;
      allowOverwriteExisting?: boolean;
      applyLoginAppearance?: boolean;
    }) =>
      req<{
        ok: boolean;
        appliedSlots: Array<{ slot: string; relativePath: string; previousUrl: string; nextUrl: string }>;
        skippedSlots: Array<{ slot: string; relativePath: string; reason: string }>;
        unassignedOptional: Array<{ slot: string; relativePath: string; reason: string }>;
        filmDrafts: Array<{ id: number; title: string; sourceUrl: string; thumbnailUrl: string; duration: string; orientation: 'landscape' | 'vertical' }>;
        createdVideoIds: string[];
        createdAlbumIds?: string[];
        createdTravelIds?: string[];
        createdLifeLatelyIds?: string[];
        createdArticleIds?: string[];
        createdLiteratureIds?: string[];
        previousVideoSnapshots: Array<Record<string, unknown>>;
        skippedVideos: Array<{ slug: string; title: string; reason: string }>;
        previousSnapshot: V2SiteConfig;
        previousLoginAppearance: Record<string, unknown> | null;
        draftConfig: V2SiteConfig;
      }>('/api/admin/media/manifest-stage', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    undoSalikramManifestStage: (payload: {
      previousSnapshot: V2SiteConfig;
      createdVideoIds?: string[];
      createdAlbumIds?: string[];
      createdTravelIds?: string[];
      createdLifeLatelyIds?: string[];
      createdArticleIds?: string[];
      createdLiteratureIds?: string[];
      previousVideoSnapshots?: Array<Record<string, unknown>>;
      previousLoginAppearance?: Record<string, unknown> | null;
    }) =>
      req<{
        ok: boolean;
        draftConfig: V2SiteConfig;
        deletedDraftVideoIds?: string[];
        restoredVideoIds?: string[];
        restoredLoginAppearance?: boolean;
      }>('/api/admin/media/manifest-undo', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    getSuppliedAssetsStatus: () =>
      req<{
        available: boolean;
        manifestFile: string | null;
        manifestValid: boolean;
        brandCount: number;
        photoCount: number;
        filmCount: number;
        posterCount: number;
        masterCount: number;
        totalMatched: number;
        missingOptional: Array<{ relativePath: string; reason: string }>;
        items: Array<{
          fileName: string;
          relativePath: string;
          sizeBytes: number;
          kind: 'brand' | 'photo' | 'film' | 'film_poster';
          label: string;
          collection: string;
          isMaster?: boolean;
          alt: string;
          caption?: string;
          location?: string;
          alreadyImported: boolean;
        }>;
      }>('/api/admin/dev/supplied-assets-status'),

    importSuppliedAssets: (payload?: { allowOverwriteExisting?: boolean; applyIdentityPreset?: boolean }) =>
      req<{
        ok: boolean;
        backupPath: string | null;
        importedCount: number;
        alreadyExistingCount: number;
        assignedCount: number;
        preservedCount: number;
        unassignedOptionalCount: number;
        failedCount: number;
        appliedSlots: Array<{ slot: string; relativePath: string; previousUrl: string; nextUrl: string }>;
        skippedSlots: Array<{ slot: string; relativePath: string; reason: string }>;
        unassignedOptional: Array<{ slot: string; relativePath: string; reason: string }>;
        createdVideoIds: string[];
        createdAlbumIds?: string[];
        createdTravelIds?: string[];
        createdLifeLatelyIds?: string[];
        createdArticleIds?: string[];
        createdLiteratureIds?: string[];
        previousVideoSnapshots: Array<Record<string, unknown>>;
        previousSnapshot: V2SiteConfig;
        previousLoginAppearance: Record<string, unknown> | null;
        draftConfig: V2SiteConfig;
      }>('/api/admin/dev/import-supplied-assets', {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      }),

    listLiterature: () => req<LiteratureWorkRecord[]>('/api/admin/literature'),
    saveLiterature: (item: Partial<LiteratureWorkRecord>) =>
      req<LiteratureWorkRecord>('/api/admin/literature', { method: 'POST', body: JSON.stringify(item) }),
    deleteLiterature: (id: string) => req<{ ok: boolean }>(`/api/admin/literature/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listTravel: () => req<TravelDestinationRecord[]>('/api/admin/travel'),
    saveTravel: (item: Partial<TravelDestinationRecord>) =>
      req<TravelDestinationRecord>('/api/admin/travel', { method: 'POST', body: JSON.stringify(item) }),
    deleteTravel: (id: string) => req<{ ok: boolean }>(`/api/admin/travel/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listSocialPosts: () => req<SocialPostRecord[]>('/api/admin/social-posts'),
    saveSocialPost: (item: Partial<SocialPostRecord>) =>
      req<SocialPostRecord>('/api/admin/social-posts', { method: 'POST', body: JSON.stringify(item) }),
    deleteSocialPost: (id: string) => req<{ ok: boolean }>(`/api/admin/social-posts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listGuestbook: () => req<GuestbookEntryRecord[]>('/api/admin/guestbook'),
    updateGuestbook: (id: string, patch: { status?: GuestbookEntryRecord['status']; adminReply?: string }) =>
      req<GuestbookEntryRecord>(`/api/admin/guestbook/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    deleteGuestbook: (id: string) => req<{ ok: boolean }>(`/api/admin/guestbook/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listLifeLately: () => req<LifeLatelyItemRecord[]>('/api/admin/life-lately'),
    saveLifeLately: (item: Partial<LifeLatelyItemRecord>) =>
      req<LifeLatelyItemRecord>('/api/admin/life-lately', { method: 'POST', body: JSON.stringify(item) }),
    deleteLifeLately: (id: string) => req<{ ok: boolean }>(`/api/admin/life-lately/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listTranslations: () => req<TranslationOverrideRecord[]>('/api/admin/translations'),
    saveTranslation: (locale: 'en' | 'ne', key: string, value: string) =>
      req<{ ok: boolean }>('/api/admin/translations', { method: 'PUT', body: JSON.stringify({ locale, key, value }) }),
  };
}
