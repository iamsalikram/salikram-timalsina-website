import type {
  AdSlotRecord,
  AdminOverviewData,
  AnalyticsDateRangeQuery,
  AnnouncementRecord,
  ArticleRecord,
  AuditLogRecord,
  BackupRecord,
  CommentRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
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
} from '../../shared/types';
import type { BackupConflictSummary } from '../../shared/cmsLogic';

export interface AnalyticsTrackInput {
  eventType?: string;
  path: string;
  entityType?: string;
  entitySlug?: string;
  visitorHash: string;
  referrerSource: string;
  deviceType: string;
  durationSeconds?: number;
}

export interface CmsRepository {
  // Public queries (published only)
  getPublishedHomeLayout(): Promise<HomeLayoutDocument>;
  getDraftHomeLayout(): Promise<HomeLayoutDocument>;
  listHomeRevisions(): Promise<HomeLayoutDocument[]>;
  saveDraftHomeLayout(layout: HomeLayoutDocument): Promise<HomeLayoutDocument>;
  publishHomeLayout(layoutId: string, editorName: string, note?: string): Promise<HomeLayoutDocument>;
  scheduleHomeLayout(layout: HomeLayoutDocument, scheduledAt: string): Promise<HomeLayoutDocument>;
  rollbackHomeLayout(versionId: string, editorName: string): Promise<HomeLayoutDocument>;

  getSiteSettings(): Promise<SiteSettings>;
  updateSiteSettings(settings: SiteSettings): Promise<SiteSettings>;

  listArticles(opts?: { status?: string; category?: string; search?: string }): Promise<ArticleRecord[]>;
  getArticleBySlug(slug: string, includeUnpublished?: boolean): Promise<ArticleRecord | null>;
  upsertArticle(article: ArticleRecord): Promise<ArticleRecord>;
  deleteArticle(id: string): Promise<void>;
  incrementArticleViews(slug: string): Promise<void>;

  listPages(includeDrafts?: boolean): Promise<PageRecord[]>;
  getPageBySlug(slug: string, includeDrafts?: boolean): Promise<PageRecord | null>;
  upsertPage(page: PageRecord): Promise<PageRecord>;
  deletePage(id: string): Promise<void>;

  listVideos(includeDrafts?: boolean): Promise<VideoRecord[]>;
  getVideoBySlug(slug: string, includeDrafts?: boolean): Promise<VideoRecord | null>;
  upsertVideo(video: VideoRecord): Promise<VideoRecord>;
  deleteVideo(id: string): Promise<void>;

  listGalleryAlbums(includeDrafts?: boolean): Promise<GalleryAlbumRecord[]>;
  getGalleryAlbumBySlug(slug: string, includeDrafts?: boolean): Promise<GalleryAlbumRecord | null>;
  upsertGalleryAlbum(album: GalleryAlbumRecord): Promise<GalleryAlbumRecord>;
  deleteGalleryAlbum(id: string): Promise<void>;
  upsertGalleryPhoto(photo: GalleryPhotoRecord): Promise<GalleryPhotoRecord>;
  deleteGalleryPhoto(id: string): Promise<void>;

  listDocuments(includeDrafts?: boolean): Promise<DocumentRecord[]>;
  getDocumentBySlug(slug: string, includeDrafts?: boolean): Promise<DocumentRecord | null>;
  upsertDocument(doc: DocumentRecord): Promise<DocumentRecord>;
  deleteDocument(id: string): Promise<void>;
  incrementDocumentDownloads(slug: string, fileId?: string): Promise<void>;

  listMedia(): Promise<MediaAssetRecord[]>;
  upsertMedia(asset: MediaAssetRecord): Promise<MediaAssetRecord>;
  deleteMedia(id: string): Promise<void>;
  findMediaUsage(url: string): Promise<{ entityType: string; id: string; title: string }[]>;

  listComments(targetSlug?: string, onlyApproved?: boolean): Promise<CommentRecord[]>;
  createComment(comment: CommentRecord): Promise<CommentRecord>;
  updateComment(id: string, patch: Partial<CommentRecord>): Promise<CommentRecord | null>;
  deleteComment(id: string): Promise<void>;

  listMessages(): Promise<MessageRecord[]>;
  createMessage(msg: MessageRecord): Promise<MessageRecord>;
  updateMessage(id: string, patch: Partial<MessageRecord>): Promise<MessageRecord | null>;
  deleteMessage(id: string): Promise<void>;

  listSubscribers(): Promise<SubscriberRecord[]>;
  subscribeNewsletter(email: string, name?: string, groupName?: string): Promise<{ status: 'created' | 'duplicate'; subscriber: SubscriberRecord }>;
  unsubscribeNewsletter(email: string): Promise<boolean>;
  updateSubscriber(id: string, patch: Partial<SubscriberRecord>): Promise<void>;
  deleteSubscriber(id: string): Promise<void>;
  listNewsletterCampaigns(): Promise<NewsletterCampaignRecord[]>;
  upsertNewsletterCampaign(campaign: NewsletterCampaignRecord): Promise<NewsletterCampaignRecord>;
  deleteNewsletterCampaign(id: string): Promise<void>;

  listAnnouncements(onlyActive?: boolean): Promise<AnnouncementRecord[]>;
  upsertAnnouncement(ann: AnnouncementRecord): Promise<AnnouncementRecord>;
  deleteAnnouncement(id: string): Promise<void>;

  listAdSlots(): Promise<AdSlotRecord[]>;
  upsertAdSlot(slot: AdSlotRecord): Promise<AdSlotRecord>;
  recordAdEvent(slotKey: string, eventType: 'impression' | 'click', path: string, deviceType: string): Promise<void>;

  recordAnalyticsEvent(input: AnalyticsTrackInput): Promise<void>;
  getAnalyticsSummary(range?: AnalyticsDateRangeQuery): Promise<{
    analytics: AdminOverviewData['analytics'];
    earnings: AdminOverviewData['earnings'];
  }>;

  listUsers(): Promise<UserRecord[]>;
  getUserByEmail(email: string): Promise<(UserRecord & { passwordHash?: string | null }) | null>;
  upsertUser(user: UserRecord & { passwordHash?: string | null }): Promise<UserRecord>;
  hasAnyAdminPassword(): Promise<boolean>;

  listRedirects(): Promise<RedirectRecord[]>;
  upsertRedirect(r: RedirectRecord): Promise<RedirectRecord>;
  deleteRedirect(id: string): Promise<void>;

  listAuditLogs(limit?: number): Promise<AuditLogRecord[]>;
  appendAuditLog(log: AuditLogRecord): Promise<void>;

  publishDueScheduledItems(nowIso: string): Promise<{ articlesPublished: number; homePublished: boolean }>;
  bulkArticlesAction(ids: string[], action: 'published' | 'draft' | 'archived' | 'trashed' | 'delete'): Promise<number>;
  searchAdminRecords(q: string): Promise<Array<{ id: string; type: string; title: string; subtitle: string; module: string }>>;

  exportBackupSnapshot(scope?: 'database' | 'full'): Promise<Record<string, unknown>>;
  listBackups(): Promise<BackupRecord[]>;
  createPersistedBackup(
    createdBy: string,
    backupType: 'database' | 'full' | 'pre-restore',
    note?: string
  ): Promise<{ record: BackupRecord; snapshot: Record<string, unknown> }>;
  getPersistedBackupSnapshot(id: string): Promise<Record<string, unknown> | null>;
  previewBackupConflicts(snapshot: Record<string, unknown>): Promise<BackupConflictSummary>;
  restoreBackupSnapshot(snapshot: Record<string, unknown>, actorEmail?: string): Promise<{ safetyBackupId: string; summary: BackupConflictSummary }>;

  getHomeImportHistory(): Promise<import('../../shared/homeImport').HomeImportHistoryEntry[]>;
  saveHomeImportHistory(entries: import('../../shared/homeImport').HomeImportHistoryEntry[]): Promise<void>;

  // Staged Home Import Jobs, Ledger & Bounded Batch Operations (Cloudflare D1 Free Plan <= 50 queries/req)
  createHomeImportJob(job: import('../../shared/homeImport').HomeImportJob): Promise<import('../../shared/homeImport').HomeImportJob>;
  getHomeImportJob(id: string): Promise<import('../../shared/homeImport').HomeImportJob | null>;
  listHomeImportJobs(limit?: number): Promise<import('../../shared/homeImport').HomeImportJob[]>;
  updateHomeImportJob(job: import('../../shared/homeImport').HomeImportJob): Promise<import('../../shared/homeImport').HomeImportJob>;

  upsertHomeImportItemsBatch(items: import('../../shared/homeImport').HomeImportItemRecord[]): Promise<void>;
  listHomeImportItems(
    jobId: string,
    opts?: {
      onlyPendingRollback?: boolean;
      entityTypes?: import('../../shared/homeImport').HomeImportEntityType[];
    }
  ): Promise<import('../../shared/homeImport').HomeImportItemRecord[]>;
  markHomeImportItemsRolledBack(itemIds: string[]): Promise<void>;
  clearPendingScheduledApprovalFlag(articleIds: string[]): Promise<void>;

  listGalleryPhotos(): Promise<GalleryPhotoRecord[]>;
  upsertArticlesBatch(articles: ArticleRecord[]): Promise<void>;
  upsertPagesBatch(pages: PageRecord[]): Promise<void>;
  upsertVideosBatch(videos: VideoRecord[]): Promise<void>;
  upsertGalleryAlbumsBatch(albums: GalleryAlbumRecord[]): Promise<void>;
  upsertGalleryPhotosBatch(photos: GalleryPhotoRecord[]): Promise<void>;
  upsertDocumentsBatch(docs: DocumentRecord[]): Promise<void>;
  upsertAnnouncementsBatch(announcements: AnnouncementRecord[]): Promise<void>;
  upsertMediaBatch(media: MediaAssetRecord[]): Promise<void>;
  upsertAdSlotsBatch(adSlots: AdSlotRecord[]): Promise<void>;

  promoteImportedItemsBatch(params: {
    articlePublishIds?: string[];
    articlePublishes?: Array<{ id: string; publishedAt: string }>;
    articlePublishDisplayDate: string;
    articleSchedules: Array<{ id: string; scheduledAt: string; publishedAt?: string | null }>;
    videoIds: string[];
    albumIds: string[];
    documentIds: string[];
    pageIds: string[];
    announcementActivateIds: string[];
    adSlotEnableIds: string[];
  }): Promise<number>;

  getRecordsByIds(
    entityType: import('../../shared/homeImport').HomeImportEntityType,
    ids: string[]
  ): Promise<Record<string, unknown>>;

  deleteRecordsByIds(
    entityType: import('../../shared/homeImport').HomeImportEntityType,
    ids: string[]
  ): Promise<void>;

  // Phase 2: Article Revisions, Categories, Tags, Advertisement Items & Campaigns, Telemetry, Preferences
  listArticleRevisions(articleId: string, limit?: number): Promise<import('../../shared/types').ArticleRevisionRecord[]>;
  getArticleRevisionById(revisionId: string): Promise<import('../../shared/types').ArticleRevisionRecord | null>;
  saveArticleRevision(revision: import('../../shared/types').ArticleRevisionRecord): Promise<import('../../shared/types').ArticleRevisionRecord>;
  deleteWorkingDraftRevision(articleId: string): Promise<void>;

  listCategories(): Promise<import('../../shared/types').CategoryRecord[]>;
  upsertCategory(category: import('../../shared/types').CategoryRecord): Promise<import('../../shared/types').CategoryRecord>;
  deleteCategory(id: string, reassignToName?: string): Promise<void>;

  listTags(): Promise<import('../../shared/types').TagRecord[]>;
  upsertTag(tag: import('../../shared/types').TagRecord): Promise<import('../../shared/types').TagRecord>;
  deleteTag(id: string): Promise<void>;

  listAdItems(): Promise<import('../../shared/types').AdItemRecord[]>;
  upsertAdItem(item: import('../../shared/types').AdItemRecord): Promise<import('../../shared/types').AdItemRecord>;
  deleteAdItem(id: string): Promise<void>;
  recordAdItemEvent(adId: string, eventType: 'impression' | 'click'): Promise<void>;

  listAdCampaigns(): Promise<import('../../shared/types').AdCampaignRecord[]>;
  upsertAdCampaign(campaign: import('../../shared/types').AdCampaignRecord): Promise<import('../../shared/types').AdCampaignRecord>;
  deleteAdCampaign(id: string): Promise<void>;

  listAdEvents(limit?: number): Promise<import('../../shared/cmsLogic').AdEventRow[]>;
  listAnalyticsEvents(limit?: number): Promise<import('../../shared/cmsLogic').AnalyticsEventRow[]>;

  getAdminPreferences(userEmail: string): Promise<import('../../shared/types').AdminUiPreferences>;
  saveAdminPreferences(userEmail: string, prefs: import('../../shared/types').AdminUiPreferences): Promise<import('../../shared/types').AdminUiPreferences>;
}

