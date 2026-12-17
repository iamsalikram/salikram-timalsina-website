import type {
  AdSlotRecord,
  AdminOverviewData,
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
  incrementDocumentDownloads(slug: string): Promise<void>;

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

  listSubscribers(): Promise<SubscriberRecord[]>;
  subscribeNewsletter(email: string, name?: string, groupName?: string): Promise<{ status: 'created' | 'duplicate'; subscriber: SubscriberRecord }>;
  unsubscribeNewsletter(email: string): Promise<boolean>;
  updateSubscriber(id: string, patch: Partial<SubscriberRecord>): Promise<void>;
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
  getAnalyticsSummary(): Promise<{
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
}
