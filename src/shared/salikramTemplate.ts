import {
  DEFAULT_SALIKRAM_BRAND_ASSETS,
  SALIKRAM_ASSET_URLS,
  SALIKRAM_TEMPLATE_ASSET_VERSION,
  isLegacyTemplateAssetUrl,
} from './salikramTemplateAssets';
import type { AdminLoginAppearance } from './adminAuth';
import type { SocialLinkItem } from './types';
import type { V2BrandAssetsConfig, V2SiteConfig } from './v2Types';

/**
 * Official Salikram Timalsina — Digital Space Template V1.0.0 Identity
 */
export const SALIKRAM_TEMPLATE_IDENTITY = {
  version: SALIKRAM_TEMPLATE_ASSET_VERSION,
  siteName: 'Salikram Timalsina',
  displayName: 'Salikram Timalsina — Digital Space',
  personalName: 'Salikram Timalsina',
  personalNameNe: 'सालिकराम तिमल्सिना',
  professionalTitle: 'Educator, Writer & Photographer',
  tagline: 'Words I write. Places I explore. Moments I capture.',
  taglineNe: 'म लेख्ने शब्दहरू। म घुम्ने ठाउँहरू। म कैद गर्ने क्षणहरू।',
  introduction: 'Educator, writer, photographer and lifelong learner from Nepal.',
  introductionNe: 'नेपालबाट एक शिक्षक, लेखक, फोटोग्राफर र आजीवन शिक्षार्थी।',
  websiteDescription:
    'Salikram Timalsina — Digital Space. Essays, Nepali literature, travel stories, photography, videos and learning resources from Nepal.',
  websiteUrl: 'https://salikramtimalsina.com.np',
  adminUrl: 'https://admin.salikramtimalsina.com.np',
  officialEmail: 'info@salikramtimalsina.com.np',
  automatedEmail: 'website@salikramtimalsina.com.np',
  location: 'Kathmandu, Nepal',
  languages: ['en', 'ne'] as const,
  primaryColor: '#081B32',
  accentColor: '#FF7000',
  headingFont: 'Lora',
  bodyFont: 'Plus Jakarta Sans',
} as const;

export const DEFAULT_SALIKRAM_V2_CONFIG: V2SiteConfig = {
  personalisationVersion: `salikram-template-${SALIKRAM_TEMPLATE_IDENTITY.version}`,
  welcome: {
    enabled: true,
    eyebrow: "NAMASTE, I'M",
    eyebrowNe: 'नमस्ते, म हुँ',
    headline: SALIKRAM_TEMPLATE_IDENTITY.personalName,
    headlineNe: SALIKRAM_TEMPLATE_IDENTITY.personalNameNe,
    subtitle: SALIKRAM_TEMPLATE_IDENTITY.tagline,
    subtitleNe: SALIKRAM_TEMPLATE_IDENTITY.taglineNe,
    ctaLabel: 'Enter Website',
    ctaLabelNe: 'वेबसाइट प्रवेश गर्नुहोस्',
    backgroundImage: SALIKRAM_ASSET_URLS.welcome.desktop,
    mobileBackgroundImage: SALIKRAM_ASSET_URLS.welcome.mobile,
    portraitImage: SALIKRAM_ASSET_URLS.welcome.portrait,
    mobilePortraitImage: SALIKRAM_ASSET_URLS.welcome.portrait,
    logoImage: SALIKRAM_ASSET_URLS.branding.logoPortrait,
    showMainPortrait: true,
    signatureImage: '',
    showSignature: false,
    showClock: true,
    showBsDate: true,
    showWeather: false,
    showSkipOption: true,
    showSocials: true,
    showLanguageSelector: true,
    autoEntryEnabled: true,
    autoEntrySeconds: 3,
    motionEnabled: true,
    showPauseResume: true,
    showProgressBar: true,
    transitionDurationMs: 900,
    animationEnabled: true,
    animationStyle: 'cinematic',
  },
  clockWeather: {
    mode: 'device',
    fixedTimezone: 'Asia/Kathmandu',
    fixedLocationLabel: '',
    showSeconds: true,
    hourFormat: '12',
    showBsCalendar: true,
    showGregorianDate: true,
    weatherEnabled: false,
    weatherCity: '',
    weatherLat: 27.7172,
    weatherLon: 85.324,
    weatherUnit: 'C',
  },
  worldClocks: [
    { id: 'wc-ktm', city: 'Kathmandu', cityNe: 'काठमाडौँ', timezone: 'Asia/Kathmandu', enabled: true },
    { id: 'wc-lon', city: 'London', cityNe: 'लन्डन', timezone: 'Europe/London', enabled: true },
    { id: 'wc-nyc', city: 'New York', cityNe: 'न्युयोर्क', timezone: 'America/New_York', enabled: true },
  ],
  homeSections: [
    { id: 'hs-hero', key: 'hero', label: 'Hero Introduction', visible: true, order: 1 },
    { id: 'hs-posts', key: 'latest_publications', label: 'Latest Publications', visible: true, order: 2 },
    { id: 'hs-lit-about', key: 'literature_about', label: 'Literature & About Me', visible: true, order: 3 },
    { id: 'hs-travel', key: 'travel_banner', label: 'Travel Diaries', visible: true, order: 4 },
    { id: 'hs-lens', key: 'through_my_lens', label: 'Through My Lens', visible: true, order: 5 },
    { id: 'hs-res-news', key: 'resources_newsletter', label: 'Learning Resources & Newsletter', visible: true, order: 6 },
  ],
  about: {
    bannerImage: SALIKRAM_ASSET_URLS.banners.about,
    profileImage: SALIKRAM_ASSET_URLS.about.main,
    secondaryImage1: SALIKRAM_ASSET_URLS.about.journey,
    secondaryImage2: SALIKRAM_ASSET_URLS.about.interests,
    valleyStripImage: SALIKRAM_ASSET_URLS.footer.landscape,
    eyebrow: 'ABOUT ME',
    heading: 'Who I Am',
    bio: "I'm an educator, writer and photographer from Nepal. I write about people, places, learning and the everyday moments that make life meaningful. Through this digital space, I share essays, Nepali literature, travel photographs and learning resources.",
    bioNe: 'म नेपालबाट एक शिक्षक, लेखक र फोटोग्राफर हुँ। म मानिस, स्थान, सिकाइ र जीवनलाई अर्थपूर्ण बनाउने दैनिक अनुभवहरूका बारेमा लेख्छु। यस डिजिटल स्थानमार्फत म आफ्ना निबन्ध, साहित्य, यात्रा तस्बिर र सिकाइ सामग्रीहरू साझा गर्दछु।',
    cvUrl: '',
    skills: ['Teaching', 'Writing', 'Photography', 'Travel'],
    passions: [
      { label: 'Mountains', labelNe: 'हिमाल', icon: 'mountain' },
      { label: 'Reading', labelNe: 'पठन', icon: 'book' },
      { label: 'Travel', labelNe: 'यात्रा', icon: 'compass' },
      { label: 'People & Culture', labelNe: 'संस्कृति', icon: 'users' },
      { label: 'Photography', labelNe: 'फोटोग्राफी', icon: 'camera' },
    ],
    milestones: [
      {
        id: 'ms-journey',
        title: 'My Journey',
        titleNe: 'मेरो यात्रा',
        period: 'Ongoing',
        subtitle: 'Learning through observation and curiosity.',
        description: 'Every place and conversation adds perspective to how I teach, write and photograph.',
        icon: 'travel',
      },
      {
        id: 'ms-education',
        title: 'Education',
        titleNe: 'शिक्षा',
        period: 'Lifelong',
        subtitle: 'A foundation built on reading and questioning.',
        description: 'Editable section — share your academic story directly from the CMS whenever you are ready.',
        icon: 'education',
      },
      {
        id: 'ms-teaching',
        title: 'Teaching',
        titleNe: 'शिक्षण',
        period: 'Ongoing',
        subtitle: 'Sharing knowledge with curiosity and care.',
        description: 'Working with learners helps me stay grounded and continue discovering new ways to explain ideas clearly.',
        icon: 'teaching',
      },
      {
        id: 'ms-writing',
        title: 'Writing',
        titleNe: 'लेखन',
        period: 'Ongoing',
        subtitle: 'Turning observations into words.',
        description: 'Essays, reflections, Nepali literary notes and travel writing gathered in one calm space.',
        icon: 'writing',
      },
      {
        id: 'ms-photography',
        title: 'Photography',
        titleNe: 'फोटोग्राफी',
        period: 'Ongoing',
        subtitle: 'Seeing light, ridges and everyday life.',
        description: 'Photographs from Kalinchok, the road to Mustang, and quiet hills across Nepal.',
        icon: 'photography',
      },
      {
        id: 'ms-philosophy',
        title: 'Personal Philosophy',
        titleNe: 'व्यक्तिगत दृष्टिकोण',
        period: 'Guiding Note',
        subtitle: SALIKRAM_TEMPLATE_IDENTITY.tagline,
        description: 'Keep things honest, thoughtful and rooted in curiosity.',
        icon: 'award',
      },
    ],
  },
  assets: { ...DEFAULT_SALIKRAM_BRAND_ASSETS },
  defaultLocale: 'en',
  enableNepaliNumerals: true,
  enableDarkModeToggle: true,
  publicContactEmail: SALIKRAM_TEMPLATE_IDENTITY.officialEmail,
  siteDisplayName: SALIKRAM_TEMPLATE_IDENTITY.displayName,
  personalName: SALIKRAM_TEMPLATE_IDENTITY.personalName,
  personalNameNe: SALIKRAM_TEMPLATE_IDENTITY.personalNameNe,
  professionalTitle: SALIKRAM_TEMPLATE_IDENTITY.professionalTitle,
  tagline: SALIKRAM_TEMPLATE_IDENTITY.tagline,
  introduction: SALIKRAM_TEMPLATE_IDENTITY.introduction,
  websiteDescription: SALIKRAM_TEMPLATE_IDENTITY.websiteDescription,
  publicLocation: SALIKRAM_TEMPLATE_IDENTITY.location,
  copyrightText: '© {year} Salikram Timalsina. All rights reserved.',
  accentColor: SALIKRAM_TEMPLATE_IDENTITY.accentColor,
  navyColor: SALIKRAM_TEMPLATE_IDENTITY.primaryColor,
  headingFont: SALIKRAM_TEMPLATE_IDENTITY.headingFont,
  bodyFont: SALIKRAM_TEMPLATE_IDENTITY.bodyFont,
  imageFraming: {},
  pageVisibility: {},
  pageUpdatedAt: {},
  emptyStates: {
    articles: 'No articles published yet.',
    literature: 'No literary works published yet.',
    travel: 'No travel stories published yet.',
    photography: 'New photographs will appear here soon.',
    videos: 'No videos published yet.',
    resources: 'Learning resources are being prepared.',
    downloads: 'No downloadable files published yet.',
    social: 'Social profiles will appear here once configured.',
    guestbook: 'No guestbook notes yet.',
    lifeLately: 'No recent updates posted yet.',
  },
};

export const DEFAULT_SALIKRAM_ADMIN_LOGIN_APPEARANCE: AdminLoginAppearance = {
  logoUrl: SALIKRAM_ASSET_URLS.branding.logoAdmin,
  desktopBackgroundUrl: SALIKRAM_ASSET_URLS.admin.loginDesktop,
  mobileBackgroundUrl: SALIKRAM_ASSET_URLS.admin.loginMobile,
  backgroundFocalPoint: '50% 42%',
  overlayOpacity: 0.56,
  displayName: SALIKRAM_TEMPLATE_IDENTITY.personalName,
  displayNameNe: SALIKRAM_TEMPLATE_IDENTITY.personalNameNe,
  welcomeHeading: 'Welcome back, Salikram',
  welcomeHeadingNe: 'पुनः स्वागत छ, सालिकराम',
  subtitle: 'Sign in to manage your digital space.',
  subtitleNe: 'आफ्नो डिजिटल स्थान व्यवस्थापन गर्न साइन इन गर्नुहोस्।',
  quote: SALIKRAM_TEMPLATE_IDENTITY.tagline,
  quoteNe: SALIKRAM_TEMPLATE_IDENTITY.taglineNe,
  signatureUrl: '',
  accentColor: SALIKRAM_TEMPLATE_IDENTITY.accentColor,
  showLanguageSelector: true,
  showClockDate: true,
  showBackground: true,
  showReturnLink: true,
};

const GENERIC_SOCIAL_ROOTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'instagram.com',
  'www.instagram.com',
  'youtube.com',
  'www.youtube.com',
  'tiktok.com',
  'www.tiktok.com',
  'linkedin.com',
  'www.linkedin.com',
  'twitter.com',
  'www.twitter.com',
  'x.com',
  'www.x.com',
]);

/**
 * Detects generic placeholder social platform roots (e.g. "https://facebook.com")
 * so visitors are never redirected to an unconfigured platform homepage.
 */
export function isGenericSocialUrl(url?: string | null): boolean {
  const raw = String(url || '').trim();
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (GENERIC_SOCIAL_ROOTS.has(host) && (!cleanPath || cleanPath === '')) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function getConfiguredVisibleSocialLinks(links?: SocialLinkItem[] | null): SocialLinkItem[] {
  return (links || []).filter((l) => l && l.visible && !isGenericSocialUrl(l.url));
}

const OBSOLETE_DISPLAY_STRINGS = new Set([
  'himalayan template',
  'st template',
  'salikram timalsina | official website',
  'salikram timalsina — official website',
]);

/**
 * Safely normalizes legacy template placeholders & old dev asset URLs on read
 * so existing custom CMS replacements and explicit hidden flags are NEVER lost.
 */
export function normalizeLegacyConfigValue(
  rawUrl: string | undefined | null,
  defaultUrl: string,
  hiddenFlag?: boolean
): string {
  if (hiddenFlag) return '';
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return defaultUrl;
  if (isLegacyTemplateAssetUrl(trimmed)) return defaultUrl;
  return trimmed;
}

export function migrateLegacyConfigToTemplateV1(raw?: Partial<V2SiteConfig> | null): V2SiteConfig {
  const d = DEFAULT_SALIKRAM_V2_CONFIG;
  if (!raw || typeof raw !== 'object') return d;

  const framing = { ...(raw.imageFraming || {}) };
  const isHidden = (key: string) => framing[key]?.hidden === true || framing[key]?.sourceState === 'hidden';

  const nextAssets: V2BrandAssetsConfig = { ...d.assets };
  const rawAssets = (raw.assets || {}) as Record<string, string | undefined>;
  for (const key of Object.keys(d.assets) as Array<keyof V2BrandAssetsConfig>) {
    nextAssets[key] = normalizeLegacyConfigValue(rawAssets[key], String(d.assets[key] || ''), isHidden(key));
  }

  const rawDisplay = String(raw.siteDisplayName || '').trim();
  const safeDisplayName =
    rawDisplay && !OBSOLETE_DISPLAY_STRINGS.has(rawDisplay.toLowerCase())
      ? rawDisplay
      : d.siteDisplayName;

  const rawWelcome = raw.welcome || ({} as Partial<V2SiteConfig['welcome']>);
  const rawAbout = raw.about || ({} as Partial<V2SiteConfig['about']>);

  return {
    ...d,
    ...raw,
    personalisationVersion: raw.personalisationVersion || d.personalisationVersion,
    siteDisplayName: safeDisplayName,
    personalName: raw.personalName?.trim() || d.personalName,
    personalNameNe: raw.personalNameNe?.trim() || d.personalNameNe,
    professionalTitle: raw.professionalTitle?.trim() || d.professionalTitle,
    tagline: raw.tagline?.trim() || d.tagline,
    introduction: raw.introduction?.trim() || d.introduction,
    websiteDescription: raw.websiteDescription?.trim() || d.websiteDescription,
    publicContactEmail: raw.publicContactEmail?.trim() || d.publicContactEmail,
    publicLocation: raw.publicLocation?.trim() || d.publicLocation,
    copyrightText: raw.copyrightText?.trim() || d.copyrightText,
    accentColor: raw.accentColor || d.accentColor,
    navyColor: raw.navyColor || d.navyColor,
    welcome: {
      ...d.welcome,
      ...rawWelcome,
      backgroundImage: normalizeLegacyConfigValue(rawWelcome.backgroundImage, d.welcome.backgroundImage, isHidden('welcomeBackdrop')),
      mobileBackgroundImage: normalizeLegacyConfigValue(rawWelcome.mobileBackgroundImage, d.welcome.mobileBackgroundImage || '', isHidden('welcomeMobileBackdrop')),
      portraitImage: normalizeLegacyConfigValue(rawWelcome.portraitImage, d.welcome.portraitImage, isHidden('welcomePortrait')),
      mobilePortraitImage: normalizeLegacyConfigValue(rawWelcome.mobilePortraitImage, d.welcome.mobilePortraitImage || '', isHidden('welcomePortrait')),
      logoImage: normalizeLegacyConfigValue(rawWelcome.logoImage, d.welcome.logoImage || '', isHidden('welcomeLogoUrl')),
    },
    clockWeather: {
      ...d.clockWeather,
      ...(raw.clockWeather || {}),
    },
    worldClocks:
      Array.isArray(raw.worldClocks) && raw.worldClocks.length > 0 ? raw.worldClocks : d.worldClocks,
    homeSections:
      Array.isArray(raw.homeSections) && raw.homeSections.length > 0 ? raw.homeSections : d.homeSections,
    about: {
      ...d.about,
      ...rawAbout,
      bannerImage: normalizeLegacyConfigValue(rawAbout.bannerImage, d.about.bannerImage, isHidden('aboutBanner')),
      profileImage: normalizeLegacyConfigValue(rawAbout.profileImage, d.about.profileImage, isHidden('aboutProfile')),
      secondaryImage1: normalizeLegacyConfigValue(rawAbout.secondaryImage1, d.about.secondaryImage1, isHidden('aboutJourney')),
      secondaryImage2: normalizeLegacyConfigValue(rawAbout.secondaryImage2, d.about.secondaryImage2, isHidden('aboutInterests')),
      valleyStripImage: normalizeLegacyConfigValue(rawAbout.valleyStripImage, d.about.valleyStripImage, isHidden('valleyFooterStrip')),
      skills:
        Array.isArray(rawAbout.skills) && rawAbout.skills.length > 0 ? rawAbout.skills : d.about.skills,
      passions:
        Array.isArray(rawAbout.passions) && rawAbout.passions.length > 0 ? rawAbout.passions : d.about.passions,
      milestones:
        Array.isArray(rawAbout.milestones) && rawAbout.milestones.length > 0 ? rawAbout.milestones : d.about.milestones,
    },
    assets: nextAssets,
    imageFraming: framing,
    pageVisibility: { ...(raw.pageVisibility || {}) },
    pageUpdatedAt: { ...(raw.pageUpdatedAt || {}) },
    emptyStates: {
      ...d.emptyStates,
      ...(raw.emptyStates || {}),
    },
  };
}
