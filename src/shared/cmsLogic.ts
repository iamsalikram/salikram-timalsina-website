import type {
  AdSlotRecord,
  AdminOverviewData,
  AnalyticsDateRangeQuery,
  ArticleRecord,
  AuditLogRecord,
  BackupRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  MessageRecord,
  NewsletterCampaignRecord,
  PageRecord,
  RedirectRecord,
  SiteSettings,
  SubscriberRecord,
  UserRecord,
  VideoRecord,
  AnnouncementRecord,
  CommentRecord,
} from './types';

export interface AnalyticsEventRow {
  id: string;
  eventType: string;
  path: string;
  entityType?: string | null;
  entitySlug?: string | null;
  visitorHash: string;
  referrerSource: string;
  deviceType: string;
  durationSeconds: number;
  createdAt: string;
}

export interface AdEventRow {
  id: string;
  slotKey: string;
  eventType: 'impression' | 'click';
  path: string;
  deviceType: string;
  createdAt: string;
}

export interface BackupSnapshotPayload {
  formatVersion: '2.0';
  app: 'salikram-timalsina-cms';
  exportedAt: string;
  timezone: 'Asia/Kathmandu';
  scope: 'database' | 'full';
  checksumSha256?: string;
  counts?: Record<string, number>;
  mediaManifest?: { id: string; url: string; fileName: string; mimeType: string; sizeBytes: number }[];
  settings?: SiteSettings;
  homeLayout?: HomeLayoutDocument;
  homeDraftLayout?: HomeLayoutDocument;
  homeRevisions?: HomeLayoutDocument[];
  articles?: ArticleRecord[];
  pages?: PageRecord[];
  videos?: VideoRecord[];
  galleryAlbums?: GalleryAlbumRecord[];
  documents?: DocumentRecordStub[];
  mediaAssets?: MediaAssetRecord[];
  announcements?: AnnouncementRecord[];
  adSlots?: AdSlotRecord[];
  redirects?: RedirectRecord[];
  comments?: CommentRecord[];
  messages?: MessageRecord[];
  subscribers?: SubscriberRecord[];
  newsletterCampaigns?: NewsletterCampaignRecord[];
  users?: UserRecord[]; // Never includes passwordHash
  auditLogs?: AuditLogRecord[];
}

interface DocumentRecordStub {
  id: string;
  slug: string;
  title: string;
  [key: string]: unknown;
}

export async function computeSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function stripSecretsFromUsers(users: UserRecord[]): UserRecord[] {
  return users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    permissions: u.permissions,
    mfaEnabled: u.mfaEnabled,
    status: u.status,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  }));
}

export interface BackupConflictSummary {
  valid: boolean;
  errors: string[];
  formatVersion: string;
  exportedAt: string;
  scope: string;
  checksumMatched: boolean | null;
  sectionCounts: Record<string, number>;
  conflicts: {
    section: string;
    existingMatchingIds: number;
    newItems: number;
  }[];
}

export async function validateAndInspectBackup(
  snapshot: Record<string, unknown>,
  existingSets: {
    articles: Set<string>;
    pages: Set<string>;
    videos: Set<string>;
    albums: Set<string>;
    documents: Set<string>;
    announcements: Set<string>;
    redirects: Set<string>;
  }
): Promise<BackupConflictSummary> {
  const errors: string[] = [];
  if (!snapshot || typeof snapshot !== 'object') {
    errors.push('Backup payload must be a JSON object.');
  }

  const formatVersion = String(snapshot?.formatVersion || '1.0');
  const exportedAt = String(snapshot?.exportedAt || '');
  const scope = String(snapshot?.scope || 'database');

  const hasAnyCmsSection = Boolean(
    snapshot?.settings ||
      snapshot?.homeLayout ||
      Array.isArray(snapshot?.articles) ||
      Array.isArray(snapshot?.pages) ||
      Array.isArray(snapshot?.videos) ||
      Array.isArray(snapshot?.documents)
  );
  if (!hasAnyCmsSection) {
    errors.push('Snapshot contains no recognizable CMS tables (settings, homeLayout, articles, pages, etc.).');
  }

  let checksumMatched: boolean | null = null;
  if (typeof snapshot?.checksumSha256 === 'string' && snapshot.checksumSha256.length === 64) {
    const clone = { ...snapshot };
    delete clone.checksumSha256;
    const computed = await computeSha256Hex(JSON.stringify(clone));
    checksumMatched = computed === snapshot.checksumSha256;
    if (!checksumMatched) {
      errors.push('Backup SHA-256 checksum mismatch: file may have been modified or corrupted.');
    }
  }

  const countMatches = (arr: unknown, existing: Set<string>, section: string) => {
    const list = Array.isArray(arr) ? (arr as Array<{ id?: string }>) : [];
    let matching = 0;
    let fresh = 0;
    for (const item of list) {
      if (item?.id && existing.has(item.id)) matching += 1;
      else fresh += 1;
    }
    return { section, existingMatchingIds: matching, newItems: fresh };
  };

  const sectionCounts: Record<string, number> = {
    articles: Array.isArray(snapshot?.articles) ? snapshot.articles.length : 0,
    pages: Array.isArray(snapshot?.pages) ? snapshot.pages.length : 0,
    videos: Array.isArray(snapshot?.videos) ? snapshot.videos.length : 0,
    galleryAlbums: Array.isArray(snapshot?.galleryAlbums) ? snapshot.galleryAlbums.length : 0,
    documents: Array.isArray(snapshot?.documents) ? snapshot.documents.length : 0,
    mediaAssets: Array.isArray(snapshot?.mediaAssets) ? snapshot.mediaAssets.length : 0,
    announcements: Array.isArray(snapshot?.announcements) ? snapshot.announcements.length : 0,
    comments: Array.isArray(snapshot?.comments) ? snapshot.comments.length : 0,
    messages: Array.isArray(snapshot?.messages) ? snapshot.messages.length : 0,
    subscribers: Array.isArray(snapshot?.subscribers) ? snapshot.subscribers.length : 0,
    newsletterCampaigns: Array.isArray(snapshot?.newsletterCampaigns) ? snapshot.newsletterCampaigns.length : 0,
    redirects: Array.isArray(snapshot?.redirects) ? snapshot.redirects.length : 0,
  };

  const conflicts = [
    countMatches(snapshot?.articles, existingSets.articles, 'Articles'),
    countMatches(snapshot?.pages, existingSets.pages, 'Pages'),
    countMatches(snapshot?.videos, existingSets.videos, 'Videos'),
    countMatches(snapshot?.galleryAlbums, existingSets.albums, 'Gallery Albums'),
    countMatches(snapshot?.documents, existingSets.documents, 'Documents'),
    countMatches(snapshot?.announcements, existingSets.announcements, 'Announcements'),
    countMatches(snapshot?.redirects, existingSets.redirects, 'Redirects'),
  ];

  return {
    valid: errors.length === 0,
    errors,
    formatVersion,
    exportedAt,
    scope,
    checksumMatched,
    sectionCounts,
    conflicts,
  };
}

export function formatNumberCompact(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

export function formatDurationCompact(avgSeconds: number): string {
  if (!Number.isFinite(avgSeconds) || avgSeconds <= 0) return '0m 00s';
  const mins = Math.floor(avgSeconds / 60);
  const secs = Math.floor(avgSeconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

const KATHMANDU_OFFSET_MS = 345 * 60 * 1000;

function toKathmanduYmd(ms: number): string {
  return new Date(ms + KATHMANDU_OFFSET_MS).toISOString().slice(0, 10);
}

function kathmanduDayStartMs(ymd: string): number {
  return Date.parse(`${ymd}T00:00:00+05:45`);
}

function kathmanduDayEndMs(ymd: string): number {
  return Date.parse(`${ymd}T23:59:59.999+05:45`);
}

export function resolveKathmanduDateRange(
  query?: AnalyticsDateRangeQuery,
  nowMs: number = Date.now()
): { startMs: number; endMs: number; label: string; startYmd: string; endYmd: string } {
  const todayYmd = toKathmanduYmd(nowMs);
  const preset = query?.range || '30d';
  const oneDayMs = 86_400_000;

  if (preset === 'today') {
    return {
      startMs: kathmanduDayStartMs(todayYmd),
      endMs: kathmanduDayEndMs(todayYmd),
      label: `Today (${todayYmd} NPT)`,
      startYmd: todayYmd,
      endYmd: todayYmd,
    };
  }
  if (preset === 'yesterday') {
    const ymd = toKathmanduYmd(nowMs - oneDayMs);
    return {
      startMs: kathmanduDayStartMs(ymd),
      endMs: kathmanduDayEndMs(ymd),
      label: `Yesterday (${ymd} NPT)`,
      startYmd: ymd,
      endYmd: ymd,
    };
  }
  if (preset === '7d') {
    const startYmd = toKathmanduYmd(nowMs - 6 * oneDayMs);
    return {
      startMs: kathmanduDayStartMs(startYmd),
      endMs: kathmanduDayEndMs(todayYmd),
      label: `Last 7 Days (${startYmd} to ${todayYmd} NPT)`,
      startYmd,
      endYmd: todayYmd,
    };
  }
  if (preset === 'this_month') {
    const startYmd = `${todayYmd.slice(0, 8)}01`;
    return {
      startMs: kathmanduDayStartMs(startYmd),
      endMs: kathmanduDayEndMs(todayYmd),
      label: `This Month (${startYmd} to ${todayYmd} NPT)`,
      startYmd,
      endYmd: todayYmd,
    };
  }
  if (preset === 'this_year') {
    const startYmd = `${todayYmd.slice(0, 4)}-01-01`;
    return {
      startMs: kathmanduDayStartMs(startYmd),
      endMs: kathmanduDayEndMs(todayYmd),
      label: `This Year (${startYmd} to ${todayYmd} NPT)`,
      startYmd,
      endYmd: todayYmd,
    };
  }
  if (preset === 'custom' && query?.start && query?.end) {
    const s = /^\d{4}-\d{2}-\d{2}$/.test(query.start) ? query.start : todayYmd;
    const e = /^\d{4}-\d{2}-\d{2}$/.test(query.end) ? query.end : todayYmd;
    const startYmd = s <= e ? s : e;
    const endYmd = s <= e ? e : s;
    return {
      startMs: kathmanduDayStartMs(startYmd),
      endMs: kathmanduDayEndMs(endYmd),
      label: `${startYmd} to ${endYmd} (Asia/Kathmandu)`,
      startYmd,
      endYmd,
    };
  }

  const startYmd = toKathmanduYmd(nowMs - 29 * oneDayMs);
  return {
    startMs: kathmanduDayStartMs(startYmd),
    endMs: kathmanduDayEndMs(todayYmd),
    label: `Last 30 Days (${startYmd} to ${todayYmd} NPT)`,
    startYmd,
    endYmd: todayYmd,
  };
}

export function aggregateRealAnalytics(
  events: AnalyticsEventRow[],
  adSlots: AdSlotRecord[],
  articles: ArticleRecord[],
  adEvents: AdEventRow[] = [],
  nowMs: number = Date.now(),
  rangeQuery?: AnalyticsDateRangeQuery
): {
  analytics: AdminOverviewData['analytics'];
  earnings: AdminOverviewData['earnings'];
} {
  const activeRange = rangeQuery?.range ? resolveKathmanduDateRange(rangeQuery, nowMs) : null;
  const scopedEvents = activeRange
    ? events.filter((e) => {
        const t = Date.parse(e.createdAt);
        return !Number.isNaN(t) && t >= activeRange.startMs && t <= activeRange.endMs;
      })
    : events;
  const scopedAdEvents = activeRange
    ? adEvents.filter((ae) => {
        const t = Date.parse(ae.createdAt);
        return !Number.isNaN(t) && t >= activeRange.startMs && t <= activeRange.endMs;
      })
    : adEvents;

  const pageViewEvents = scopedEvents.filter((e) => !e.eventType || e.eventType === 'pageview');
  const videoPlays = scopedEvents.filter((e) => e.eventType === 'video_play').length;
  const galleryOpens = scopedEvents.filter((e) => e.eventType === 'gallery_open').length;
  const documentDownloads = scopedEvents.filter((e) => e.eventType === 'document_download').length;

  const pageViewsCount = pageViewEvents.length;
  const uniqueHashes = new Set(pageViewEvents.map((e) => e.visitorHash).filter(Boolean));
  const uniqueCount = uniqueHashes.size;

  const avgDur =
    pageViewEvents.length > 0
      ? pageViewEvents.reduce((acc, e) => acc + (Number.isFinite(e.durationSeconds) ? Math.max(0, e.durationSeconds) : 0), 0) /
        pageViewEvents.length
      : 0;

  // Source breakdown
  const sourceCounts = new Map<string, number>();
  for (const e of pageViewEvents) {
    const src = e.referrerSource || 'Direct';
    sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
  }
  const sourcePalette: Record<string, string> = {
    'Organic Search': '#2563EB',
    'Social Media': '#8B5CF6',
    Direct: '#10B981',
    Referral: '#F59E0B',
  };
  const totalForPct = Math.max(1, pageViewsCount);
  const sources = ['Organic Search', 'Social Media', 'Direct', 'Referral'].map((name) => ({
    name,
    percent: pageViewsCount > 0 ? Number((((sourceCounts.get(name) || 0) / totalForPct) * 100).toFixed(1)) : 0,
    color: sourcePalette[name] || '#2563EB',
  }));

  // Device breakdown
  const deviceCounts = new Map<string, number>();
  for (const e of pageViewEvents) {
    const dev = e.deviceType || 'Desktop';
    deviceCounts.set(dev, (deviceCounts.get(dev) || 0) + 1);
  }
  const devPalette: Record<string, string> = {
    Desktop: '#2563EB',
    Mobile: '#8B5CF6',
    Tablet: '#10B981',
  };
  const devices = ['Desktop', 'Mobile', 'Tablet'].map((name) => ({
    name,
    percent: pageViewsCount > 0 ? Number((((deviceCounts.get(name) || 0) / totalForPct) * 100).toFixed(1)) : 0,
    color: devPalette[name] || '#2563EB',
  }));

  // Time series for daily (last 6 four-hour Kathmandu buckets), weekly (last 7 Kathmandu days), monthly (4 weeks)
  const dailyBuckets = [
    { label: '00:00', current: 0, previous: 0 },
    { label: '04:00', current: 0, previous: 0 },
    { label: '08:00', current: 0, previous: 0 },
    { label: '12:00', current: 0, previous: 0 },
    { label: '16:00', current: 0, previous: 0 },
    { label: '20:00', current: 0, previous: 0 },
  ];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyBuckets = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(nowMs + KATHMANDU_OFFSET_MS - (6 - i) * 86_400_000);
    return { label: dayNames[d.getUTCDay()], current: 0, previous: 0 };
  });
  const monthlyBuckets = [
    { label: 'W1', current: 0, previous: 0 },
    { label: 'W2', current: 0, previous: 0 },
    { label: 'W3', current: 0, previous: 0 },
    { label: 'W4', current: 0, previous: 0 },
  ];

  const oneDayMs = 86_400_000;
  for (const ev of pageViewEvents) {
    const t = Date.parse(ev.createdAt);
    if (Number.isNaN(t)) continue;
    const ageMs = nowMs - t;
    const nptHour = new Date(t + KATHMANDU_OFFSET_MS).getUTCHours();
    if (ageMs >= 0 && ageMs < oneDayMs) {
      const idx = Math.min(5, Math.floor(nptHour / 4));
      dailyBuckets[idx].current += 1;
    } else if (ageMs >= oneDayMs && ageMs < 2 * oneDayMs) {
      const idx = Math.min(5, Math.floor(nptHour / 4));
      dailyBuckets[idx].previous += 1;
    }

    const ageDays = Math.floor(ageMs / oneDayMs);
    if (ageDays >= 0 && ageDays < 7) {
      weeklyBuckets[6 - ageDays].current += 1;
    } else if (ageDays >= 7 && ageDays < 14) {
      weeklyBuckets[13 - ageDays].previous += 1;
    }

    if (ageDays >= 0 && ageDays < 28) {
      const weekIdx = Math.min(3, Math.floor((27 - ageDays) / 7));
      monthlyBuckets[weekIdx].current += 1;
    } else if (ageDays >= 28 && ageDays < 56) {
      const weekIdx = Math.min(3, Math.floor((55 - ageDays) / 7));
      monthlyBuckets[weekIdx].previous += 1;
    }
  }

  // Top pages strictly from recorded telemetry paths within scope (never synthetic when filtered)
  const pathMap = new Map<string, number>();
  for (const e of pageViewEvents) {
    pathMap.set(e.path, (pathMap.get(e.path) || 0) + 1);
  }
  const topPagesFromEvents = Array.from(pathMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([p, views]) => ({ path: p === '/' ? '/ (Homepage)' : p, views, delta: 'Live' }));

  const fallbackTop = activeRange
    ? []
    : [...articles]
        .filter((a) => a.status === 'published' && a.views > 0)
        .sort((a, b) => b.views - a.views)
        .slice(0, 3)
        .map((a) => ({ path: `/articles/${a.slug}`, views: a.views, delta: 'Views' }));

  // Ad telemetry (real recorded impressions & clicks only, never fabricated revenue!)
  const totalImpressions = activeRange
    ? scopedAdEvents.filter((ae) => ae.eventType === 'impression').length
    : adSlots.reduce((acc, s) => acc + (s.impressions || 0), 0);
  const totalClicks = activeRange
    ? scopedAdEvents.filter((ae) => ae.eventType === 'click').length
    : adSlots.reduce((acc, s) => acc + (s.clicks || 0), 0);
  const ctr = totalImpressions > 0 ? `${((totalClicks / totalImpressions) * 100).toFixed(2)}%` : '0.00%';

  const revenueSeries = Array.from({ length: 7 }, (_, idx) => {
    const dayStart = nowMs - (6 - idx) * oneDayMs;
    const dLabel = new Date(dayStart).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Kathmandu' });
    const dayCount = scopedAdEvents.filter((ae) => {
      const t = Date.parse(ae.createdAt);
      return !Number.isNaN(t) && Math.floor((nowMs - t) / oneDayMs) === 6 - idx;
    }).length;
    return { date: dLabel, value: dayCount };
  });

  const hasExternalAdProvider = adSlots.some((s) => s.enabled && s.mode === 'provider' && Boolean(s.provider));

  return {
    analytics: {
      totalVisitors: formatNumberCompact(pageViewsCount),
      uniqueVisitors: formatNumberCompact(uniqueCount),
      pageViews: formatNumberCompact(pageViewsCount),
      avgEngagement: formatDurationCompact(avgDur),
      rangeLabel: activeRange?.label || 'All Recorded Events (Asia/Kathmandu)',
      interactionCounts: {
        videoPlays,
        galleryOpens,
        documentDownloads,
      },
      trafficSeries: {
        daily: dailyBuckets,
        weekly: weeklyBuckets,
        monthly: monthlyBuckets,
      },
      sources,
      devices,
      topPages: topPagesFromEvents.length > 0 ? topPagesFromEvents : fallbackTop,
    },
    earnings: {
      monetizationActive: hasExternalAdProvider,
      adsenseConfigured: false,
      estimatedEarnings: '$0.00',
      todayEarnings: '$0.00',
      monthlyEarnings: '$0.00',
      impressions: formatNumberCompact(totalImpressions),
      clicks: formatNumberCompact(totalClicks),
      ctr,
      rpm: '$0.00',
      revenueSeries,
    },
  };
}

export type BackupRecordRow = BackupRecord;
export type NewsletterCampaignRow = NewsletterCampaignRecord;

export function buildContentSummaryRows(input: {
  articles: ArticleRecord[];
  pages: PageRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  documents: Array<DocumentRecord | DocumentRecordStub>;
  announcements: AnnouncementRecord[];
  comments: CommentRecord[];
  messages: MessageRecord[];
  subscribers: SubscriberRecord[];
  adItems?: import('./types').AdItemRecord[];
  adSlots?: AdSlotRecord[];
}): import('./types').ContentSummaryRow[] {
  const { articles, pages, videos, albums, documents, announcements, comments, messages, subscribers, adItems = [], adSlots = [] } = input;
  const artPublished = articles.filter((a) => a.status === 'published');
  const artDraft = articles.filter((a) => a.status === 'draft' && a.workflowState !== 'pending_review');
  const artPending = articles.filter((a) => a.workflowState === 'pending_review');
  const artScheduled = articles.filter((a) => a.status === 'scheduled');
  const artArchived = articles.filter((a) => a.status === 'archived');
  const artTrashed = articles.filter((a) => a.status === 'trashed');

  const homepageEligibleArticles = artPublished.filter((a) => a.meta?.showOnHomepage !== false);
  const homepageRenderedArticles = homepageEligibleArticles.slice(0, 6);

  const diagnose = (
    total: number,
    published: number,
    homepageEligible?: number,
    kindLabel = 'records'
  ): { status: import('./types').ContentSummaryRow['diagnosticStatus']; note: string } => {
    if (total === 0) return { status: 'empty', note: 'No records available' };
    if (published === 0) return { status: 'unpublished', note: 'Available but unpublished' };
    if (typeof homepageEligible === 'number' && homepageEligible === 0 && published > 0) {
      return { status: 'excluded_homepage', note: 'Excluded from homepage config' };
    }
    return { status: 'ok', note: `${published} publicly available ${kindLabel}` };
  };

  const artDiag = diagnose(articles.length, artPublished.length, homepageEligibleArticles.length, 'articles');
  const pagesPub = pages.filter((p) => p.status === 'published').length;
  const pageDiag = diagnose(pages.length, pagesPub, undefined, 'pages');
  const vidPub = videos.filter((v) => v.status === 'published').length;
  const vidDiag = diagnose(videos.length, vidPub, vidPub, 'videos');
  const albPub = albums.filter((al) => al.status === 'published').length;
  const albDiag = diagnose(albums.length, albPub, albPub, 'albums');
  const docPub = documents.filter((d) => d.status === 'published').length;
  const docDiag = diagnose(documents.length, docPub, docPub, 'documents');
  const annActive = announcements.filter((an) => an.active).length;
  const annDisabled = announcements.filter((an) => !an.active).length;
  const annDiag =
    announcements.length === 0
      ? { status: 'empty' as const, note: 'No records available' }
      : annActive === 0
        ? { status: 'hidden' as const, note: 'Hidden via settings (inactive)' }
        : { status: 'ok' as const, note: `${annActive} active ticker items` };
  const cmtApproved = comments.filter((c) => c.status === 'approved').length;
  const cmtDiag = diagnose(comments.length, cmtApproved, undefined, 'approved comments');
  const msgReplied = messages.filter((m) => m.status === 'replied').length;
  const msgUnread = messages.filter((m) => m.status === 'unread').length;
  const msgArchived = messages.filter((m) => m.status === 'archived').length;
  const msgDiag =
    messages.length === 0
      ? { status: 'empty' as const, note: 'No records available' }
      : { status: 'ok' as const, note: `${msgUnread} unread · ${msgReplied} replied` };
  const subVerified = subscribers.filter((s) => s.status === 'verified').length;
  const subUnsub = subscribers.filter((s) => s.status === 'unsubscribed').length;
  const subDiag =
    subscribers.length === 0
      ? { status: 'empty' as const, note: 'No records available' }
      : subVerified === 0
        ? { status: 'hidden' as const, note: 'No verified subscribers' }
        : { status: 'ok' as const, note: `${subVerified} verified subscribers` };

  const adTotal = adItems.length > 0 ? adItems.length : adSlots.length;
  const adActive = adItems.length > 0 ? adItems.filter((ad) => ad.status === 'active').length : adSlots.filter((s) => s.enabled).length;
  const adPausedOrDisabled =
    adItems.length > 0 ? adItems.filter((ad) => ad.status === 'paused' || ad.status === 'expired').length : adSlots.filter((s) => !s.enabled).length;
  const adScheduled = adItems.filter((ad) => ad.status === 'scheduled').length;
  const adDiag =
    adTotal === 0
      ? { status: 'empty' as const, note: 'No records available' }
      : adActive === 0
        ? { status: 'hidden' as const, note: 'Paused or hidden via settings' }
        : { status: 'ok' as const, note: `${adActive} active creatives/slots` };

  return [
    {
      module: 'Articles',
      moduleKey: 'articles',
      total: articles.length,
      published: artPublished.length,
      draft: artDraft.length,
      scheduled: artScheduled.length,
      pendingReview: artPending.length,
      archived: artArchived.length,
      trashed: artTrashed.length,
      homepageEligible: homepageEligibleArticles.length,
      homepageRendered: homepageRenderedArticles.length,
      publiclyAvailable: artPublished.length,
      diagnosticStatus: artDiag.status,
      diagnosticNote: artDiag.note,
    },
    {
      module: 'Pages',
      moduleKey: 'pages',
      total: pages.length,
      published: pagesPub,
      draft: pages.filter((p) => p.status === 'draft').length,
      trashed: pages.filter((p) => p.status === 'trashed').length,
      publiclyAvailable: pagesPub,
      diagnosticStatus: pageDiag.status,
      diagnosticNote: pageDiag.note,
    },
    {
      module: 'Videos',
      moduleKey: 'videos',
      total: videos.length,
      published: vidPub,
      draft: videos.filter((v) => v.status === 'draft').length,
      trashed: videos.filter((v) => v.status === 'trashed').length,
      homepageEligible: vidPub,
      homepageRendered: Math.min(4, vidPub),
      publiclyAvailable: vidPub,
      diagnosticStatus: vidDiag.status,
      diagnosticNote: vidDiag.note,
    },
    {
      module: 'Gallery Albums',
      moduleKey: 'gallery',
      total: albums.length,
      published: albPub,
      draft: albums.filter((al) => al.status === 'draft').length,
      trashed: albums.filter((al) => al.status === 'trashed').length,
      homepageEligible: albPub,
      homepageRendered: Math.min(4, albPub),
      publiclyAvailable: albPub,
      diagnosticStatus: albDiag.status,
      diagnosticNote: albDiag.note,
    },
    {
      module: 'Documents',
      moduleKey: 'documents',
      total: documents.length,
      published: docPub,
      draft: documents.filter((d) => d.status === 'draft').length,
      trashed: documents.filter((d) => d.status === 'trashed').length,
      homepageEligible: docPub,
      homepageRendered: Math.min(4, docPub),
      publiclyAvailable: docPub,
      diagnosticStatus: docDiag.status,
      diagnosticNote: docDiag.note,
    },
    {
      module: 'Announcements',
      moduleKey: 'announcements',
      total: announcements.length,
      published: annActive,
      draft: 0,
      disabled: annDisabled,
      publiclyAvailable: annActive,
      diagnosticStatus: annDiag.status,
      diagnosticNote: annDiag.note,
    },
    {
      module: 'Comments',
      moduleKey: 'comments',
      total: comments.length,
      published: cmtApproved,
      draft: comments.filter((c) => c.status === 'pending').length,
      trashed: comments.filter((c) => c.status === 'trashed' || c.status === 'spam').length,
      publiclyAvailable: cmtApproved,
      diagnosticStatus: cmtDiag.status,
      diagnosticNote: cmtDiag.note,
    },
    {
      module: 'Messages',
      moduleKey: 'messages',
      total: messages.length,
      published: msgReplied,
      draft: msgUnread,
      archived: msgArchived,
      publiclyAvailable: 0,
      diagnosticStatus: msgDiag.status,
      diagnosticNote: msgDiag.note,
    },
    {
      module: 'Newsletter Subscribers',
      moduleKey: 'newsletter',
      total: subscribers.length,
      published: subVerified,
      draft: subscribers.filter((s) => s.status === 'pending').length,
      disabled: subUnsub,
      publiclyAvailable: 0,
      diagnosticStatus: subDiag.status,
      diagnosticNote: subDiag.note,
    },
    {
      module: 'Advertisements',
      moduleKey: 'ads',
      total: adTotal,
      published: adActive,
      draft: adItems.filter((ad) => ad.status === 'paused').length,
      scheduled: adScheduled,
      disabled: adPausedOrDisabled,
      publiclyAvailable: adActive,
      diagnosticStatus: adDiag.status,
      diagnosticNote: adDiag.note,
    },
  ];
}

