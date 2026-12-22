export type ContentStatus = 'published' | 'draft' | 'scheduled' | 'archived' | 'trashed';
export type ArticleWorkflowStatus = ContentStatus | 'pending_review';
export type ThemeChoice = 'site-default' | 'system' | 'light' | 'dark';

export type AdminModuleKey =
  | 'overview'
  | 'home-manager'
  | 'articles'
  | 'pages'
  | 'videos'
  | 'gallery'
  | 'documents'
  | 'media'
  | 'comments'
  | 'template-editor'
  | 'announcements'
  | 'analytics'
  | 'ads'
  | 'seo'
  | 'messages'
  | 'newsletter'
  | 'users'
  | 'integrations'
  | 'maintenance'
  | 'backup'
  | 'security'
  | 'activity-logs'
  | 'settings'
  | 'profile'
  | 'welcome-page'
  | 'site-identity'
  | 'about-manager'
  | 'literature'
  | 'travel'
  | 'social-wall'
  | 'guestbook'
  | 'life-lately'
  | 'languages'
  | 'website-designer'
  | 'login-appearance'
  | 'account'
  | 'help';

export interface AdminUiPreferences {
  sidebarCollapsed: boolean;
  expandedGroups: string[];
  dashboardWidgets: {
    id: string;
    label: string;
    visible: boolean;
    order: number;
  }[];
  dashboardDensity: 'comfortable' | 'compact';
  editorAutoSaveSeconds?: number;
  checklistDismissed?: boolean;
  checklistManualDone?: string[];
  adminMode?: 'simple' | 'advanced';
  adminLocale?: 'en' | 'ne';
  tourCompleted?: boolean;
  keepMultipleGroupsOpen?: boolean;
}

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
    focalPointDesktop?: string;
    focalPointTablet?: string;
    focalPointMobile?: string;
    imageFit?: 'cover' | 'contain';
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

export interface ArticleAdSettings {
  mode: 'global' | 'custom' | 'disabled';
  disableAllAds: boolean;
  disableAutoInArticleAds: boolean;
  disableSidebarAds: boolean;
  disableTopAds: boolean;
  disableBottomAds: boolean;
  maxAutoAdsOverride?: number | null;
  allowManualPlacements: boolean;
}

export interface ArticleMeta {
  secondaryCategories?: string[];
  featuredUntil?: string | null;
  pinnedOrder?: number;
  showOnHomepage?: boolean;
  showInLatestFeed?: boolean;
  authorId?: string;
  authorBio?: string;
  authorAvatar?: string;
  showAuthorBioBox?: boolean;
  showAuthorSignature?: boolean;
  authorSignatureText?: string;
  updatedDisplayMode?: 'auto' | 'published_only' | 'both';
  manualReadingTime?: string;
  showCoverImage?: boolean;
  showToc?: boolean;
  showProgressBar?: boolean;
  showShareButtons?: boolean;
  showRelatedArticles?: boolean;
  canonicalUrl?: string;
  robots?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  relatedArticleIds?: string[];
  adSettings?: ArticleAdSettings;
  workingDraftRevisionId?: string | null;
  workingDraftFields?: Record<string, unknown> | null;
  pendingReviewSubmittedAt?: string | null;
  pendingReviewSubmittedBy?: string | null;
  pendingScheduledApproval?: boolean;
  homeImportJobId?: string;
}

export interface ArticleRecord {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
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
  workflowState?: 'pending_review' | null;
  featured: boolean;
  readingTime: string;
  views: number;
  commentsEnabled: boolean;
  seoTitle?: string;
  seoDescription?: string;
  publishedAt: string | null;
  scheduledAt?: string | null;
  meta?: ArticleMeta;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleRevisionRecord {
  id: string;
  articleId: string;
  revisionNumber: number;
  kind: 'autosave' | 'working_draft' | 'manual' | 'published' | 'restore';
  title: string;
  subtitle?: string;
  slug: string;
  excerpt: string;
  bodyHtml: string;
  meta?: ArticleMeta;
  editorEmail?: string;
  editorName: string;
  note?: string;
  createdAt: string;
}

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon?: string;
  color?: string;
  tint?: string;
  parentId?: string | null;
  thumbnailUrl?: string;
  sortOrder: number;
  enabled: boolean;
  showOnHomepage: boolean;
  seoTitle?: string;
  seoDescription?: string;
  articleCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  color?: string;
  articleCount?: number;
  createdAt: string;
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

export interface EducationalFileItem {
  id: string;
  title: string;
  language?: string;
  fileType: 'PDF' | 'DOCX' | 'PPTX' | 'XLSX' | 'ZIP';
  fileSize: string;
  fileName: string;
  fileUrl: string;
  allowPreview: boolean;
  allowDownload: boolean;
  downloads?: number;
  order: number;
  visible: boolean;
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
  educationLevel?: string;
  grade?: string;
  subject?: string;
  unit?: string;
  chapter?: string;
  topic?: string;
  academicYear?: string;
  resourceType?: string;
  language?: string;
  files?: EducationalFileItem[];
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
  referenceNumber?: string | null;
  folder?: 'inbox' | 'unread' | 'starred' | 'replied' | 'sent' | 'drafts' | 'scheduled' | 'archived' | 'spam' | 'trash';
  starred?: boolean;
  readAt?: string | null;
  repliedAt?: string | null;
  internalNotes?: string | null;
  adminEmailStatus?: string | null;
  autoReplyStatus?: string | null;
  idempotencyKey?: string | null;
  conversationId?: string | null;
  source?: 'contact_form' | 'inbound_email' | 'manual';
  updatedAt?: string | null;
  createdAt: string;
}

export interface SubscriberRecord {
  id: string;
  email: string;
  name?: string;
  groupName: string;
  status: 'verified' | 'pending' | 'unsubscribed' | 'suppressed';
  consentAt: string;
  source?: string;
  confirmationToken?: string | null;
  unsubscribeToken?: string | null;
  confirmedAt?: string | null;
  unsubscribedAt?: string | null;
  consentHistory?: Array<{ event: string; at: string; source?: string; expiresAt?: string }>;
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
  kind?: 'manual' | 'article' | 'video' | 'gallery' | 'document' | 'notice' | 'maintenance' | 'alert' | 'custom';
  description?: string | null;
  icon?: string | null;
  textColor?: string | null;
  bgColor?: string | null;
  openNewTab?: boolean;
  placement?: 'ticker' | 'banner_above_header' | 'banner_below_header' | 'banner_below_ticker' | 'banner_above_footer' | 'popup';
  deviceTargets?: string[];
  pageTargets?: string[];
  sourceEntityType?: string | null;
  sourceEntityId?: string | null;
  autoGenerated?: boolean;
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

export type AdPlacementPageGroup =
  | 'homepage'
  | 'articles_listing'
  | 'article_detail'
  | 'videos'
  | 'gallery'
  | 'documents'
  | 'search';

export interface AdPlacementConfig {
  key: string;
  name: string;
  pageGroup: AdPlacementPageGroup;
  description: string;
  recommendedSize: string;
  enabled: boolean;
  mode: 'inherit' | 'ad_item' | 'adsense' | 'placeholder' | 'disabled';
  assignedAdId?: string;
  adsenseSlotId?: string;
  desktop: boolean;
  tablet: boolean;
  mobile: boolean;
  showLabel: boolean;
  labelText: string;
  alignment: 'left' | 'center' | 'right';
  maxWidth?: string;
  marginY?: string;
  backgroundColor?: string;
  borderRadius?: string;
}

export interface AdItemRecord {
  id: string;
  name: string;
  advertiserName: string;
  campaignId?: string | null;
  adType: 'custom_banner' | 'sponsored' | 'house_promo' | 'adsense' | 'native';
  slotKey: string;
  placements: string[];
  imageUrl?: string;
  altText?: string;
  title?: string;
  bodyText?: string;
  ctaLabel?: string;
  linkUrl?: string;
  openNewTab: boolean;
  sponsoredRel: boolean;
  width?: number | null;
  height?: number | null;
  responsive: boolean;
  alignment: 'left' | 'center' | 'right';
  bgColor?: string;
  borderRadius?: string;
  marginY?: string;
  padding?: string;
  startDate?: string | null;
  endDate?: string | null;
  deviceTargets: ('desktop' | 'tablet' | 'mobile')[];
  pageTargets: string[];
  categoryTargets: string[];
  adsenseSlotId?: string;
  adsenseFormat?: 'auto' | 'horizontal' | 'vertical' | 'rectangle';
  priority: number;
  weight: number;
  status: 'active' | 'paused' | 'scheduled' | 'expired';
  impressions: number;
  clicks: number;
  manualRevenueNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdCampaignRecord {
  id: string;
  name: string;
  advertiser: string;
  status: 'active' | 'paused' | 'scheduled' | 'completed';
  startDate?: string | null;
  endDate?: string | null;
  notes: string;
  manualSponsorshipAmount: number;
  currency: string;
  contactDetails?: string;
  paymentStatus?: 'paid' | 'pending' | 'partial' | 'unpaid';
  paymentDate?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutomaticInArticleAdSettings {
  enabled: boolean;
  firstAfterParagraph: number;
  repeatEveryParagraphs: number;
  maxAdsPerArticle: number;
  minWordCount: number;
  minParagraphSpacing: number;
  skipManualAdSections: boolean;
  avoidHeadingsMediaTables: boolean;
  defaultAdId?: string;
  excludedCategories: string[];
  excludedTags: string[];
  excludedSlugs: string[];
}

export interface AdvertisementSettings {
  masterEnabled: boolean;
  pageSwitches: {
    homepage: boolean;
    articlesListing: boolean;
    articleDetail: boolean;
    videos: boolean;
    gallery: boolean;
    documents: boolean;
    search: boolean;
  };
  deviceSwitches: {
    desktop: boolean;
    tablet: boolean;
    mobile: boolean;
  };
  showSponsoredLabels: boolean;
  defaultLabelText: string;
  showDemoPlaceholders: boolean;
  collapseEmptyContainers: boolean;
  autoInArticle: AutomaticInArticleAdSettings;
  adsense: {
    enabled: boolean;
    publisherId: string;
    autoAdsEnabled: boolean;
    adsTxtCustomLines: string;
    disableInAdminAndPreview: boolean;
  };
  placements: Record<string, AdPlacementConfig>;
}

export interface TemplateDesignConfig {
  version: number;
  updatedAt: string;
  updatedBy: string;
  identity: {
    siteName: string;
    personalName?: string;
    shortName?: string;
    initials?: string;
    tagline: string;
    personalQuotation?: string;
    shortIntro?: string;
    optionalPhone?: string;
    logoUrl: string;
    darkLogoUrl: string;
    mobileLogoUrl?: string;
    faviconUrl: string;
    socialPreviewImage: string;
    authorPhotoUrl: string;
    authorRoleTitle: string;
    authorSignatureText: string;
  };
  header: {
    sticky: boolean;
    heightPx: number;
    layoutStyle: 'brand-left-nav-center' | 'brand-left-nav-right' | 'centered';
    showLogo: boolean;
    showTagline: boolean;
    showSearch: boolean;
    showThemeToggle: boolean;
    showTicker: boolean;
    tickerPosition: 'above_header' | 'below_header';
    ctaLabel: string;
    ctaHref: string;
    ctaVisible: boolean;
    backgroundColor: string;
    darkBackgroundColor: string;
    borderBottom: boolean;
    mobileMenuStyle: 'drawer' | 'dropdown';
  };
  footer: {
    columns: 3 | 4;
    showBrandColumn: boolean;
    showQuickLinks: boolean;
    showInfoLinks: boolean;
    showSocialIcons: boolean;
    showNewsletterBox: boolean;
    quickLinksHeading: string;
    infoLinksHeading: string;
    copyrightText: string;
    autoCopyrightYear?: boolean;
    creditText: string;
    backgroundColor: string;
    darkBackgroundColor: string;
    textColor: string;
  };
  typography: {
    headingFont: string;
    bodyFont: string;
    nepaliFont: string;
    monoFont: string;
    h1Size: string;
    h2Size: string;
    h3Size: string;
    bodySize: string;
    articleBodySize: string;
    lineHeight: string;
    letterSpacing: string;
    paragraphSpacing: string;
  };
  colors: {
    primaryBlue: string;
    deepNavy: string;
    accentSky: string;
    pageBackground: string;
    cardSurface: string;
    borderColor: string;
    primaryText: string;
    secondaryText: string;
    linkColor: string;
    buttonBg: string;
    buttonText: string;
    darkPageBg: string;
    darkSurface: string;
    darkText: string;
    darkBorder: string;
  };
  layout: {
    containerWidthPx: number;
    articleReadingWidthPx: number;
    sectionGapPx: number;
    cardRadiusPx: number;
    cardPaddingPx: number;
    shadowDepth: 'none' | 'subtle' | 'elevated';
    gridColumns: 2 | 3;
  };
  buttons: {
    buttonRadiusPx: number;
    buttonStyle: 'solid' | 'outline' | 'soft';
    badgeRadiusPx: number;
    imageCropDefault: 'cover' | 'contain';
  };
  darkMode: {
    enabled: boolean;
    defaultMode: 'light' | 'dark' | 'system';
    respectSystemPreference: boolean;
    allowVisitorToggle: boolean;
  };
  customCss: {
    enabled: boolean;
    cssText: string;
  };
}

export interface TemplateRevisionEntry {
  id: string;
  version: number;
  note: string;
  editorName: string;
  createdAt: string;
  config: TemplateDesignConfig;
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
  scope?: 'full' | 'partial';
  partialPaths?: string[];
  templateStyle?: 'minimal' | 'professional' | 'mountain' | 'dark' | 'custom';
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
  templateDesign?: TemplateDesignConfig;
  templateDraft?: TemplateDesignConfig;
  templateHistory?: TemplateRevisionEntry[];
  adsConfig?: AdvertisementSettings;
  articleDefaults?: {
    defaultAuthorName: string;
    defaultCategory: string;
    defaultCommentsEnabled: boolean;
    defaultShowToc: boolean;
    defaultShowProgressBar: boolean;
    defaultShowAuthorBio: boolean;
    defaultShowShareButtons: boolean;
    autoSaveIntervalSeconds: number;
  };
  communication?: import('./communication').CommunicationSettings;
  tickerConfig?: import('./communication').TickerSettings;
  popupConfig?: import('./communication').PopupAnnouncementConfig;
  seoConfig?: {
    defaultTitleSuffix?: string;
    defaultDescription?: string;
    defaultOgImage?: string;
    googleVerificationCode?: string;
    bingVerificationCode?: string;
    twitterHandle?: string;
    enableJsonLd?: boolean;
    noindexPaths?: string[];
  };
  analyticsConfig?: {
    ga4Enabled?: boolean;
    ga4MeasurementId?: string;
    cfWebAnalyticsEnabled?: boolean;
    cfAnalyticsToken?: string;
    respectDoNotTrack?: boolean;
    requireConsentBanner?: boolean;
    consentBannerText?: string;
  };
  backupConfig?: {
    autoScheduleFrequency?: 'manual' | 'daily' | 'weekly';
    retentionCount?: number;
    retentionDays?: number;
  };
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
  campaignName?: string | null;
  subject: string;
  previewText?: string | null;
  headerImage?: string | null;
  groupName: string;
  bodyHtml: string;
  plainText?: string | null;
  featuredContent?: Array<{ type: 'article' | 'video' | 'document'; title: string; href: string; excerpt?: string }>;
  status: 'draft' | 'scheduled' | 'sent';
  scheduledAt?: string | null;
  providerName?: string | null;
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

export interface UserProfileRecord {
  email: string;
  name: string;
  role: UserRecord['role'];
  bio?: string;
  avatarUrl?: string;
  signature?: string;
  roleTitle?: string;
  preferredTheme?: 'light' | 'dark' | 'system';
  density?: 'comfortable' | 'compact';
  mfaEnabled: boolean;
  lastLoginAt: string | null;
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

export interface ContentSummaryRow {
  module: string;
  moduleKey?: AdminModuleKey;
  total: number;
  published: number;
  draft: number;
  scheduled?: number;
  pendingReview?: number;
  archived?: number;
  disabled?: number;
  trashed?: number;
  homepageEligible?: number;
  homepageRendered?: number;
  publiclyAvailable?: number;
  diagnosticStatus?: 'ok' | 'empty' | 'unpublished' | 'hidden' | 'excluded_homepage';
  diagnosticNote?: string;
}

export type AnalyticsRangePreset =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'this_year'
  | 'custom';

export interface AnalyticsDateRangeQuery {
  range?: AnalyticsRangePreset;
  start?: string;
  end?: string;
}

export interface AdminOverviewData {
  isDemoMode: boolean;
  kpis: {
    totalArticles: number;
    publishedArticles: number;
    draftArticles: number;
    scheduledArticles: number;
    pendingReviewArticles: number;
    totalPages: number;
    totalVideos: number;
    galleryAlbums: number;
    galleryPhotos: number;
    documents: number;
    mediaAssets: number;
    commentsTotal: number;
    pendingComments: number;
    unreadMessages: number;
    subscribersCount: number;
    activeAdsCount: number;
    enabledAdPlacements: number;
    totalAdPlacements: number;
    totalImpressions: number;
    totalClicks: number;
  };
  contentSummary: ContentSummaryRow[];
  analytics: {
    totalVisitors: string;
    uniqueVisitors: string;
    pageViews: string;
    avgEngagement: string;
    rangeLabel?: string;
    interactionCounts?: {
      videoPlays: number;
      galleryOpens: number;
      documentDownloads: number;
    };
    trafficSeries: Record<'daily' | 'weekly' | 'monthly', { label: string; current: number; previous: number }[]>;
    sources: { name: string; percent: number; color: string }[];
    devices: { name: string; percent: number; color: string }[];
    topPages: { path: string; views: number; delta: string }[];
  };
  earnings: {
    monetizationActive: boolean;
    adsenseConfigured: boolean;
    estimatedEarnings: string;
    todayEarnings: string;
    monthlyEarnings: string;
    impressions: string;
    clicks: string;
    ctr: string;
    rpm: string;
    revenueSeries: { date: string; value: number }[];
  };
  storageBytes: number;
  mediaCount: number;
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
