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
}

export interface V2SiteConfig {
  welcome: V2WelcomeConfig;
  clockWeather: V2ClockWeatherConfig;
  worldClocks: V2WorldClockItem[];
  homeSections: V2HomeSectionConfig[];
  about: V2AboutConfig;
  assets: V2BrandAssetsConfig;
  defaultLocale: 'en' | 'ne';
  enableNepaliNumerals: boolean;
  enableDarkModeToggle: boolean;
  publicContactEmail: string;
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
