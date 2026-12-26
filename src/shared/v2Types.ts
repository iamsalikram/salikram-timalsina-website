export type WebsiteVersionKey = 'v1' | 'v2';
export type WebsiteVersionStatus = 'active' | 'draft' | 'scheduled' | 'archived';

export interface V2WelcomeConfig {
  enabled: boolean;
  eyebrow: string;
  eyebrowNe: string;
  headline: string;
  headlineNe: string;
  subtitle: string;
  subtitleNe: string;
  ctaLabel: string;
  ctaLabelNe: string;
  backgroundImage: string;
  portraitImage: string;
  signatureImage: string;
  showSignature: boolean;
  showClock: boolean;
  showBsDate: boolean;
  showWeather: boolean;
  showSkipOption: boolean;
  showSocials: boolean;
  quotation?: string;
  quotationNe?: string;
  logoImage?: string;
  mobileBackgroundImage?: string;
  mobilePortraitImage?: string;
  textPosition?: 'left' | 'center' | 'right';
  textColor?: string;
  textSize?: 'standard' | 'large';
  imagePosition?: string;
  overlayColor?: string;
  overlayOpacity?: number;
  buttonStyle?: 'solid' | 'outline' | 'pill';
  showLanguageSelector?: boolean;
  animationEnabled?: boolean;
  animationStyle?: 'cinematic' | 'fade' | 'slide' | 'instant';
  transitionDurationMs?: number;
  backgroundZoom?: boolean;
  textFade?: boolean;
  homeReveal?: boolean;
  displayMode?: 'first_visit' | 'every_session' | 'disabled';
  showMainPortrait?: boolean;
  autoEntryEnabled?: boolean;
  autoEntrySeconds?: number;
  motionEnabled?: boolean;
  showPauseResume?: boolean;
  showProgressBar?: boolean;
}

export interface V2ClockWeatherConfig {
  mode: 'device' | 'fixed';
  fixedTimezone: string;
  fixedLocationLabel: string;
  showSeconds: boolean;
  hourFormat: '12' | '24';
  showBsCalendar: boolean;
  showGregorianDate: boolean;
  weatherEnabled: boolean;
  weatherCity: string;
  weatherLat: number;
  weatherLon: number;
  weatherUnit: 'C' | 'F';
}

export interface V2WorldClockItem {
  id: string;
  city: string;
  cityNe: string;
  timezone: string;
  enabled: boolean;
}

export interface V2HomeSectionConfig {
  id: string;
  key:
    | 'hero'
    | 'latest_publications'
    | 'literature_about'
    | 'travel_banner'
    | 'through_my_lens'
    | 'resources_newsletter';
  label: string;
  visible: boolean;
  order: number;
}

export interface V2JourneyMilestone {
  id: string;
  title: string;
  titleNe: string;
  period: string;
  subtitle: string;
  description: string;
  icon: 'education' | 'teaching' | 'writing' | 'photography' | 'travel' | 'award';
}

export interface V2AboutConfig {
  bannerImage: string;
  profileImage: string;
  secondaryImage1: string;
  secondaryImage2: string;
  valleyStripImage: string;
  eyebrow: string;
  heading: string;
  bio: string;
  bioNe: string;
  cvUrl: string;
  skills: string[];
  passions: Array<{ label: string; labelNe: string; icon: string }>;
  milestones: V2JourneyMilestone[];
}

export interface V2BrandAssetsConfig {
  welcomeBackdrop: string;
  homepageHero: string;
  travelBanner: string;
  literatureBanner: string;
  resourcesBanner: string;
  contactBanner: string;
  downloadsBanner: string;
  photographyBanner: string;
  videosBanner: string;
  socialBanner: string;
  lifeLatelyBanner: string;
  signatureSvgUrl: string;
  authorAvatar: string;
  valleyFooterStrip: string;
  logoLightUrl?: string;
  logoDarkUrl?: string;
  faviconUrl?: string;
  faviconIcoUrl?: string;
  primaryLogoUrl?: string;
  welcomeLogoUrl?: string;
  mobileLogoUrl?: string;
  footerLogoUrl?: string;
  adminLogoUrl?: string;
  emailLogoUrl?: string;
  homepagePortrait?: string;
  contactPhoto?: string;
  adminAvatar?: string;
  browserIconUrl?: string;
  appleTouchIconUrl?: string;
  appIconUrl?: string;
  newsletterBanner?: string;
  articlesFallbackUrl?: string;
  loginLogoUrl?: string;
  loginBackgroundDesktopUrl?: string;
  loginBackgroundMobileUrl?: string;
  socialShareImageUrl?: string;
  travelPanoramaUrl?: string;
  travelCliffPhotoUrl?: string;
  travelLakePhotoUrl?: string;
  cultureGalleryPhotoUrl?: string;
  mountainGalleryPhotoUrl?: string;
  personalSpacePhotoUrl?: string;
  aboutStepsPhotoUrl?: string;
  literaturePortraitUrl?: string;
}

export interface V2ImageFraming {
  focalX?: number;
  focalY?: number;
  zoom?: number;
  fit?: 'cover' | 'contain';
  overlayColor?: string;
  overlayOpacity?: number;
  brightness?: number;
  mobileUrl?: string;
  altText?: string;
  caption?: string;
  location?: string;
  hidden?: boolean;
  sourceState?: 'original' | 'custom' | 'hidden';
}

export interface V2LeftSidebarSection {
  id: string;
  key: 'about_author' | 'thought_of_the_day' | 'editors_picks' | 'photo_of_the_day' | 'currently_reading';
  label: string;
  labelNe?: string;
  visible: boolean;
  order: number;
}

export interface V2ThoughtItem {
  id: string;
  text: string;
  textNe?: string;
  author?: string;
  backgroundImage?: string;
  active?: boolean;
  enabled?: boolean;
}

export interface V2LeftSidebarConfig {
  enabled: boolean;
  sections: V2LeftSidebarSection[];
  aboutSummary?: string;
  aboutSummaryNe?: string;
  showSignature?: boolean;
  thoughtsMode?: 'daily' | 'manual' | 'daily_auto';
  activeThoughtId?: string;
  manualThoughtId?: string;
  thoughts: V2ThoughtItem[];
  editorsPicksIds: string[];
  editorsPicksSlugs?: string[];
  editorsPicksTitle?: string;
  photoOfTheDay: {
    imageUrl: string;
    caption: string;
    captionNe?: string;
    href?: string;
  };
  currentlyReading?: {
    title: string;
    author: string;
    coverUrl?: string;
    note?: string;
    visible: boolean;
  };
  showAuthorBox?: boolean;
  authorBioSummary?: string;
  authorBioSummaryNe?: string;
  showThoughtOfDay?: boolean;
  thoughtMode?: 'daily' | 'manual' | 'daily_auto';
  showEditorsPicks?: boolean;
  showPhotoOfDay?: boolean;
  photoOfDayUrl?: string;
  photoOfDayCaption?: string;
  photoOfDayCaptionNe?: string;
  showCurrentlyReading?: boolean;
  currentlyReadingTitle?: string;
  currentlyReadingAuthor?: string;
  currentlyReadingNote?: string;
}

export interface V2RightSidebarConfig {
  enabled: boolean;
  connectTitle?: string;
  connectTitleNe?: string;
  latestTitle?: string;
  latestTitleNe?: string;
  maxPosts?: number;
  featuredPostIds?: string[];
  showConnectBox?: boolean;
  feedTitle?: string;
  feedTitleNe?: string;
}

export interface V2HomeMainSectionConfig {
  id: string;
  key:
    | 'featured_story'
    | 'latest_articles'
    | 'literature'
    | 'travel_diaries'
    | 'through_my_lens'
    | 'latest_videos'
    | 'newsletter';
  label: string;
  labelNe?: string;
  visible: boolean;
  order: number;
}

export interface V2HeaderNavItem {
  id: string;
  label: string;
  labelNe: string;
  href: string;
  visible: boolean;
  order: number;
}

export interface V2SiteConfig {
  personalisationVersion?: string;
  welcome: V2WelcomeConfig;
  clockWeather: V2ClockWeatherConfig;
  worldClocks: V2WorldClockItem[];
  homeSections: V2HomeSectionConfig[];
  homeMainSections?: V2HomeMainSectionConfig[];
  leftSidebar?: V2LeftSidebarConfig;
  rightSidebar?: V2RightSidebarConfig;
  headerNav?: V2HeaderNavItem[];
  footerConfig?: {
    tagline?: string;
    taglineNe?: string;
    showEmail?: boolean;
    showSocials?: boolean;
    copyrightTemplate?: string;
    copyrightText?: string;
  };
  legalContent?: {
    privacyHtml?: string;
    termsHtml?: string;
    disclaimerHtml?: string;
    privacy?: { title: string; titleNe?: string; bodyHtml: string };
    terms?: { title: string; titleNe?: string; bodyHtml: string };
    disclaimer?: { title: string; titleNe?: string; bodyHtml: string };
  };
  contactPageConfig?: {
    intro?: string;
    introNe?: string;
    showGuestbook?: boolean;
    emailLabel?: string;
    officialEmail?: string;
  };
  about: V2AboutConfig;
  assets: V2BrandAssetsConfig;
  defaultLocale: 'en' | 'ne';
  enableNepaliNumerals: boolean;
  enableDarkModeToggle: boolean;
  publicContactEmail: string;
  siteDisplayName?: string;
  personalName?: string;
  personalNameNe?: string;
  professionalTitle?: string;
  tagline?: string;
  introduction?: string;
  websiteDescription?: string;
  publicLocation?: string;
  copyrightText?: string;
  accentColor?: string;
  navyColor?: string;
  headingFont?: string;
  bodyFont?: string;
  imageFraming?: Record<string, V2ImageFraming>;
  pageVisibility?: Record<string, boolean>;
  pageUpdatedAt?: Record<string, string>;
  emptyStates?: Partial<
    Record<
      | 'articles'
      | 'literature'
      | 'travel'
      | 'photography'
      | 'videos'
      | 'resources'
      | 'downloads'
      | 'social'
      | 'guestbook'
      | 'lifeLately',
      string
    >
  >;
}

export interface WebsiteVersionRecord {
  id: string;
  versionKey: WebsiteVersionKey;
  label: string;
  description: string;
  status: WebsiteVersionStatus;
  isActive: boolean;
  config: Partial<V2SiteConfig>;
  draftConfig: Partial<V2SiteConfig>;
  scheduledAt: string | null;
  publishedAt: string | null;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebsiteVersionRevisionRecord {
  id: string;
  versionKey: WebsiteVersionKey;
  revisionNumber: number;
  action: 'save_draft' | 'publish' | 'rollback' | 'schedule' | 'cancel_schedule' | 'backup';
  snapshot: Record<string, unknown>;
  actorEmail: string;
  note: string;
  createdAt: string;
}

export type LiteratureGenre =
  | 'कविता'
  | 'गजल'
  | 'मुक्तक'
  | 'कथा'
  | 'निबन्ध'
  | 'लघुकथा'
  | 'संस्मरण'
  | 'विचार'
  | 'उद्धरण';

export interface LiteratureWorkRecord {
  id: string;
  slug: string;
  title: string;
  titleNe: string;
  subtitle: string;
  genre: LiteratureGenre | string;
  language: 'ne' | 'en' | 'bilingual';
  excerpt: string;
  body: string;
  quoteHighlight: string;
  isPoetry: boolean;
  coverImage: string;
  authorName: string;
  readingTime: string;
  featured: boolean;
  status: 'published' | 'draft' | 'archived' | 'trashed';
  commentsEnabled: boolean;
  likesCount: number;
  views: number;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TravelItineraryDay {
  day: number;
  title: string;
  description: string;
  elevation?: string;
}

export interface TravelBudgetItem {
  label: string;
  amount: string;
  notes?: string;
}

export interface TravelDestinationRecord {
  id: string;
  slug: string;
  name: string;
  nameNe: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  coverImage: string;
  summary: string;
  storyHtml: string;
  duration: string;
  difficulty: string;
  altitude: string;
  bestSeason: string;
  estimatedBudget: string;
  distance: string;
  itinerary: TravelItineraryDay[];
  budget: TravelBudgetItem[];
  linkedGallerySlug: string;
  linkedVideoSlug: string;
  linkedArticleSlug: string;
  featured: boolean;
  status: 'published' | 'draft' | 'archived' | 'trashed';
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SocialPlatformKey = 'instagram' | 'youtube' | 'tiktok' | 'x' | 'facebook' | 'linkedin';

export interface SocialPostRecord {
  id: string;
  platform: SocialPlatformKey;
  handle: string;
  caption: string;
  postUrl: string;
  mediaUrl: string;
  embedHtml: string;
  postType: 'photo' | 'video' | 'quote' | 'link';
  postedAt: string | null;
  likesLabel: string;
  featured: boolean;
  status: 'published' | 'draft' | 'archived';
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface GuestbookEntryRecord {
  id: string;
  name: string;
  email?: string;
  location: string;
  avatarUrl: string;
  message: string;
  adminReply: string;
  status: 'pending' | 'approved' | 'rejected' | 'archived' | 'spam';
  createdAt: string;
  updatedAt: string;
}

export type LifeLatelyItemType =
  | 'quote'
  | 'reading'
  | 'listening'
  | 'memory'
  | 'place'
  | 'calendar_event'
  | 'saved_link';

export interface LifeLatelyItemRecord {
  id: string;
  itemType: LifeLatelyItemType;
  title: string;
  titleNe: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  mediaUrl: string;
  href: string;
  meta: Record<string, unknown>;
  progressPercent: number;
  displayDate: string;
  featured: boolean;
  status: 'published' | 'draft' | 'archived';
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface TranslationOverrideRecord {
  id: string;
  locale: 'en' | 'ne';
  translationKey: string;
  value: string;
  updatedBy: string;
  updatedAt: string;
}

export interface PublicWeatherResponse {
  available: boolean;
  city: string;
  tempC?: number;
  tempF?: number;
  condition?: string;
  icon?: 'sun' | 'cloud' | 'rain' | 'snow' | 'mist' | 'night';
  source?: string;
  updatedAt?: string;
}

export interface V2PublicBundle {
  activeVersion: WebsiteVersionKey;
  v2Status: WebsiteVersionStatus;
  config: V2SiteConfig;
  literature: LiteratureWorkRecord[];
  travel: TravelDestinationRecord[];
  socialPosts: SocialPostRecord[];
  guestbook: GuestbookEntryRecord[];
  lifeLately: LifeLatelyItemRecord[];
  translations: Record<'en' | 'ne', Record<string, string>>;
  isPreviewData?: boolean;
}
