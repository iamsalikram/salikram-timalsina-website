export type ContentStatus = 'published' | 'draft' | 'scheduled' | 'archived' | 'trashed';
export type ThemeChoice = 'site-default' | 'system' | 'light' | 'dark';

export interface HomeBlock {
  id: string;
  type:
    | 'header'
    | 'ticker'
    | 'hero'
    | 'ad_header'
    | 'categories'
    | 'paired_row_1'
    | 'paired_row_2'
    | 'paired_row_3'
    | 'ad_content'
    | 'newsletter'
    | 'ad_footer'
    | 'footer'
    | 'featured_article'
    | 'about_me'
    | 'articles_feed'
    | 'popular_videos'
    | 'gallery_highlights'
    | 'documents_resources'
    | 'custom_section';
  label: string;
  order: number;
  visible: boolean;
  visibleDesktop: boolean;
  visibleTablet: boolean;
  visibleMobile: boolean;
  locked: boolean;
  scheduledAt?: string | null;
  parentId?: string | null;
  content: Record<string, unknown>;
  layout: {
    columns?: number;
    gap?: string;
    paddingY?: string;
    maxWidth?: string;
    alignment?: 'left' | 'center' | 'right';
    [key: string]: unknown;
  };
  style: {
    backgroundColor?: string;
    darkBackgroundColor?: string;
    textColor?: string;
    darkTextColor?: string;
    accentColor?: string;
    gradient?: string;
    opacity?: string;
    fontFamily?: string;
    fontSize?: string;
    fontWeight?: string;
    lineHeight?: string;
    letterSpacing?: string;
    textAlign?: 'left' | 'center' | 'right';
    borderRadius?: string;
    borderWidth?: string;
    borderColor?: string;
    shadow?: string;
    padding?: string;
    margin?: string;
    width?: string;
    height?: string;
    focalPoint?: string;
    [key: string]: unknown;
  };
  advanced: {
    anchorId?: string;
    scope?: 'page' | 'global' | 'linked';
    motion?: 'default' | 'reduced';
    customClass?: string;
  };
}

export interface HomeLayoutDocument {
  id: string;
  versionNumber: number;
  status: 'published' | 'draft' | 'archived' | 'scheduled';
  editorName: string;
  note?: string;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  blocks: HomeBlock[];
  seo: {
    title: string;
    description: string;
    canonical: string;
    robots: string;
    ogImage: string;
  };
}

export interface ArticleRecord {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  bodyHtml: string;
  quoteText?: string;
  quoteAuthor?: string;
  category: string;
  tags: string[];
  coverImage: string;
  coverCrop: string;
  authorName: string;
  status: ContentStatus;
  featured: boolean;
  readingTime: string;
  views: number;
  commentsEnabled: boolean;
  seoTitle?: string;
  seoDescription?: string;
  publishedAt: string | null;
  scheduledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PageRecord {
  id: string;
  slug: string;
  title: string;
  template: 'about' | 'contact' | 'privacy' | 'terms' | 'custom';
  status: 'published' | 'draft' | 'trashed';
  content: Record<string, unknown>;
  seoTitle?: string;
  seoDescription?: string;
  showInSitemap: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface VideoRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  duration: string;
  thumbnailUrl: string;
  sourceType: 'youtube' | 'mp4' | 'stream';
  sourceUrl: string;
  views: number;
  status: 'published' | 'draft' | 'trashed';
  sortOrder: number;
  publishedAt: string;
  createdAt: string;
}

export interface GalleryPhotoRecord {
  id: string;
  albumId: string;
  title: string;
  caption?: string;
  altText: string;
  imageUrl: string;
  cropMode: string;
  sortOrder: number;
  createdAt: string;
}

export interface GalleryAlbumRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  coverImage: string;
  status: 'published' | 'draft' | 'trashed';
  publishedAt: string;
  createdAt: string;
  photos?: GalleryPhotoRecord[];
  photoCount?: number;
}

export interface DocumentRecord {
  id: string;
  slug: string;
  title: string;
  fileName: string;
  fileType: 'PDF' | 'DOCX' | 'PPTX' | 'XLSX' | 'ZIP';
  fileSize: string;
  fileUrl: string;
  description: string;
  category: string;
  downloads: number;
  allowPreview: boolean;
  allowDownload: boolean;
  version: string;
  status: 'published' | 'draft' | 'trashed';
  publishedAt: string;
  createdAt: string;
}

export interface MediaAssetRecord {
  id: string;
  folder: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  altText?: string;
  caption?: string;
  width?: number;
  height?: number;
  createdAt: string;
}

export interface CommentRecord {
  id: string;
  targetType: string;
  targetSlug: string;
  targetTitle: string;
  authorName: string;
  authorEmail?: string;
  content: string;
  replyText?: string;
  status: 'pending' | 'approved' | 'spam' | 'trashed';
  createdAt: string;
}

export interface MessageRecord {
  id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  category: string;
  body: string;
  status: 'unread' | 'read' | 'replied' | 'archived' | 'spam';
  deliveryStatus: string;
  replyBody?: string;
  createdAt: string;
}

export interface SubscriberRecord {
  id: string;
  email: string;
  name?: string;
  groupName: string;
  status: 'verified' | 'pending' | 'unsubscribed' | 'suppressed';
  consentAt: string;
  createdAt: string;
}

export interface AnnouncementRecord {
  id: string;
  text: string;
  label: string;
  href: string;
  pinned: boolean;
  priority: number;
  active: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt: string;
}

export interface AdSlotRecord {
  id: string;
  slotKey: string;
  name: string;
  recommendedSize: string;
  enabled: boolean;
  mode: 'placeholder' | 'custom' | 'provider' | 'adsense' | 'disabled';
  provider?: string;
  adsenseSlotId?: string;
  customImageUrl?: string;
  customLinkUrl?: string;
  customLabel?: string;
  startDate?: string | null;
  expiryDate?: string | null;
  alignment?: 'left' | 'center' | 'right';
  backgroundColor?: string;
  spacingY?: string;
  impressions: number;
  clicks: number;
  devices: string[];
  updatedAt: string;
}

export type SidebarWidgetKey =
  | 'search'
  | 'about_me'
  | 'toc'
  | 'categories'
  | 'trending_articles'
  | 'recent_articles'
  | 'most_viewed_articles'
  | 'related_articles'
  | 'popular_videos'
  | 'latest_videos'
  | 'latest_documents'
  | 'popular_downloads'
  | 'gallery_highlights'
  | 'ad_sidebar'
  | 'newsletter'
  | 'social_links'
  | 'popular_tags'
  | 'monthly_archives'
  | 'latest_updates'
  | 'custom_text';

export interface SidebarWidgetItem {
  id: SidebarWidgetKey;
  label: string;
  enabled: boolean;
  limit?: number;
  customTitle?: string;
  customText?: string;
}

export type SidebarTemplateKey =
  | 'articles'
  | 'articleDetail'
  | 'videos'
  | 'videoDetail'
  | 'gallery'
  | 'galleryAlbum'
  | 'documents'
  | 'documentDetail'
  | 'about'
  | 'contact'
  | 'search'
  | 'privacy'
  | 'terms'
  | 'sitemap'
  | 'custom';

export interface SidebarPageSettings {
  enabled: boolean;
  placement: 'left' | 'right';
  sticky: boolean;
  mobileBehavior: 'bottom' | 'top' | 'hidden';
  widgets: SidebarWidgetItem[];
}

export interface PageSidebarConfig {
  articles: SidebarWidgetItem[];
  articleDetail: SidebarWidgetItem[];
  videos: SidebarWidgetItem[];
  videoDetail: SidebarWidgetItem[];
  documents: SidebarWidgetItem[];
  templates?: Partial<Record<SidebarTemplateKey, SidebarPageSettings>>;
}

export interface NavigationChildItem {
  id: string;
  label: string;
  href: string;
  openInNewTab?: boolean;
  order?: number;
  visible?: boolean;
}

export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  order: number;
  visible: boolean;
  openInNewTab?: boolean;
  children?: NavigationChildItem[];
}

export interface CategoryTileItem {
  id: string;
  name: string;
  subtitle: string;
  icon?: string;
  color?: string;
  tint?: string;
  href: string;
}

export interface SocialLinkItem {
  id: string;
  platform: 'facebook' | 'instagram' | 'youtube' | 'tiktok' | 'linkedin' | 'x';
  label: string;
  url: string;
  color: string;
  visible: boolean;
  order: number;
}

export type MaintenanceStatus =
  | 'Online'
  | 'Maintenance Scheduled'
  | 'Maintenance Active'
  | 'Maintenance Completed'
  | 'Maintenance Cancelled';

export interface MaintenanceHistoryEntry {
  id: string;
  action: string;
  status: MaintenanceStatus;
  actor: string;
  startsAt: string | null;
  endsAt: string | null;
  timestamp: string;
  note?: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  mode: 'off' | 'immediate' | 'scheduled';
  status: MaintenanceStatus;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  startsAtIso: string | null;
  endsAtIso: string | null;
  autoRestore: boolean;
  heading: string;
  description: string;
  customLogoUrl: string;
  backgroundColor: string;
  backgroundImageUrl: string;
  showCountdown: boolean;
  expectedReturnText: string;
  contactEmail: string;
  showSocialLinks: boolean;
  lastCompletedAt?: string | null;
  history: MaintenanceHistoryEntry[];
}

export interface FooterLinkItem {
  id: string;
  label: string;
  href: string;
  openInNewTab?: boolean;
  order?: number;
  visible?: boolean;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  bio: string;
  domain: string;
  contactEmail: string;
  automatedEmail?: string;
  location: string;
  timezone: string;
  dateFormat: string;
  defaultTheme: 'light' | 'dark' | 'system';
  maintenanceMode: boolean;
  maintenance?: MaintenanceConfig;
  demoAdPlaceholders: boolean;
  showTicker: boolean;
  tickerSpeedSeconds: number;
  primaryColor: string;
  accentColor: string;
  footerCopyright: string;
  footerCredit?: string;
  footerQuickLinks?: FooterLinkItem[];
  footerInfoLinks?: FooterLinkItem[];
  navigation: NavigationItem[];
  socialLinks: SocialLinkItem[];
  contactFaqs: { id: string; question: string; answer: string }[];
  sidebarConfig?: PageSidebarConfig;
  integrations: {
    id: string;
    name: string;
    provider: string;
    status: 'connected' | 'configured' | 'unconfigured';
    maskedId: string;
    description: string;
  }[];
}

export interface NewsletterCampaignRecord {
  id: string;
  subject: string;
  groupName: string;
  bodyHtml: string;
  status: 'draft' | 'sent';
  recipientCount: number;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BackupRecord {
  id: string;
  backupType: 'database' | 'full' | 'pre-restore';
  scope: string;
  sizeBytes: number;
  sha256: string;
  createdBy: string;
  note?: string;
  createdAt: string;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'administrator' | 'editor' | 'custom';
  permissions: string[];
  mfaEnabled: boolean;
  status: 'active' | 'revoked';
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  iconType: string;
  createdAt: string;
}

export interface RedirectRecord {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  active: boolean;
  createdAt: string;
}

export interface CalendarScheduleEvent {
  id: string;
  title: string;
  subtitle: string;
  dateIso: string;
  kind: 'article' | 'home' | 'announcement' | 'maintenance';
}

export interface AdminOverviewData {
  isDemoMode: boolean;
  kpis: {
    totalArticles: number;
    publishedArticles: number;
    draftArticles: number;
    scheduledArticles: number;
    totalPages: number;
    totalVideos: number;
    galleryPhotos: number;
    documents: number;
  };
  analytics: {
    totalVisitors: string;
    uniqueVisitors: string;
    pageViews: string;
    avgEngagement: string;
    trafficSeries: Record<'daily' | 'weekly' | 'monthly', { label: string; current: number; previous: number }[]>;
    sources: { name: string; percent: number; color: string }[];
    devices: { name: string; percent: number; color: string }[];
    topPages: { path: string; views: number; delta: string }[];
  };
  earnings: {
    monetizationActive: boolean;
    estimatedEarnings: string;
    todayEarnings: string;
    monthlyEarnings: string;
    impressions: string;
    clicks: string;
    ctr: string;
    rpm: string;
    revenueSeries: { date: string; value: number }[];
  };
  storageBytes?: number;
  mediaCount?: number;
  latestBackupAt?: string | null;
  lastUpdatedAt?: string;
  pendingUpdatesCount?: number;
  calendarEvents?: CalendarScheduleEvent[];
  recentArticles: ArticleRecord[];
  recentComments: CommentRecord[];
  recentMessages: MessageRecord[];
  auditLogs: AuditLogRecord[];
  adSlots: AdSlotRecord[];
}
