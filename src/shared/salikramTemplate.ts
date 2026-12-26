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
    { id: 'hs-res-news', key: 'resources_newsletter', label: 'Newsletter', visible: true, order: 6 },
  ],
  homeMainSections: [
    { id: 'hms-featured', key: 'featured_story', label: 'Featured Story', labelNe: 'विशेष सामग्री', visible: true, order: 1 },
    { id: 'hms-articles', key: 'latest_articles', label: 'Latest Articles', labelNe: 'ताजा लेखहरू', visible: true, order: 2 },
    { id: 'hms-literature', key: 'literature', label: 'Literature', labelNe: 'साहित्य', visible: true, order: 3 },
    { id: 'hms-travel', key: 'travel_diaries', label: 'Travel Diaries', labelNe: 'यात्रा डायरी', visible: true, order: 4 },
    { id: 'hms-lens', key: 'through_my_lens', label: 'Through My Lens', labelNe: 'मेरो लेन्सबाट', visible: true, order: 5 },
    { id: 'hms-videos', key: 'latest_videos', label: 'Latest Videos', labelNe: 'पछिल्ला भिडियोहरू', visible: true, order: 6 },
    { id: 'hms-newsletter', key: 'newsletter', label: 'Newsletter', labelNe: 'पत्रिका सदस्यता', visible: true, order: 7 },
  ],
  leftSidebar: {
    enabled: true,
    sections: [
      { id: 'ls-about', key: 'about_author', label: 'About the Author', labelNe: 'लेखकको परिचय', visible: true, order: 1 },
      { id: 'ls-thought', key: 'thought_of_the_day', label: 'Thought of the Day', labelNe: 'आजको विचार', visible: true, order: 2 },
      { id: 'ls-picks', key: 'editors_picks', label: "Editor's Picks", labelNe: 'सम्पादकको रोजाइ', visible: true, order: 3 },
      { id: 'ls-photo', key: 'photo_of_the_day', label: 'Photo of the Day', labelNe: 'आजको तस्बिर', visible: true, order: 4 },
      { id: 'ls-reading', key: 'currently_reading', label: 'Currently Reading', labelNe: 'हाल पढिरहेको', visible: true, order: 5 },
    ],
    aboutSummary: "I'm an educator, writer and photographer from Nepal sharing essays, Nepali literature, travel stories and quiet everyday frames.",
    aboutSummaryNe: 'म नेपालबाट एक शिक्षक, लेखक र फोटोग्राफर हुँ। यहाँ म निबन्ध, नेपाली साहित्य, यात्रा अनुभव र तस्बिरहरू साझा गर्दछु।',
    showSignature: false,
    thoughtsMode: 'daily',
    activeThoughtId: 'th-1',
    thoughts: [
      {
        id: 'th-1',
        text: 'Words give shape to passing days; photographs keep the light alive long after we walk down the ridge.',
        textNe: 'शब्दले बित्दै गरेका दिनलाई आकार दिन्छन्, र तस्बिरले उकालो झरिसकेपछि पनि उज्यालो जोगाइराख्छन्।',
        author: 'Salikram Timalsina',
        active: true,
      },
      {
        id: 'th-2',
        text: 'Curiosity begins the moment we slow down enough to notice the ordinary.',
        textNe: 'साधारण कुराहरूमा ध्यान दिन थालेकै क्षणबाट जिज्ञासाको सुरुवात हुन्छ।',
        author: 'Salikram Timalsina',
        active: true,
      },
      {
        id: 'th-3',
        text: 'Every classroom, trail and poem asks the same quiet question: what did we truly pay attention to today?',
        textNe: 'हरेक कक्षा, गोरेटो र कविताले एउटै प्रश्न सोध्छ — आज हामीले साँच्चिकै केमा ध्यान दियौँ?',
        author: 'Salikram Timalsina',
        active: true,
      },
    ],
    editorsPicksIds: [],
    photoOfTheDay: {
      imageUrl: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
      caption: 'Morning light along the high trail — Kalinchok.',
      captionNe: 'कालिन्चोकको उच्च गोरेटोमा बिहानीको उज्यालो।',
      href: '/gallery',
    },
    currentlyReading: {
      title: '',
      author: '',
      coverUrl: '',
      note: '',
      visible: false,
    },
  },
  rightSidebar: {
    enabled: true,
    connectTitle: 'Connect With Me',
    connectTitleNe: 'मसँग जोडिनुहोस्',
    latestTitle: 'Latest From My Socials',
    latestTitleNe: 'सामाजिक सञ्जालबाट',
    maxPosts: 4,
    featuredPostIds: [],
  },
  headerNav: [
    { id: 'nav-home', label: 'Home', labelNe: 'गृहपृष्ठ', href: '/', visible: true, order: 1 },
    { id: 'nav-articles', label: 'Articles', labelNe: 'लेखहरू', href: '/articles', visible: true, order: 2 },
    { id: 'nav-literature', label: 'Literature', labelNe: 'साहित्य', href: '/literature', visible: true, order: 3 },
    { id: 'nav-travel', label: 'Travel', labelNe: 'यात्रा', href: '/travel', visible: true, order: 4 },
    { id: 'nav-photos', label: 'Photos', labelNe: 'तस्बिरहरू', href: '/gallery', visible: true, order: 5 },
    { id: 'nav-videos', label: 'Videos', labelNe: 'भिडियोहरू', href: '/videos', visible: true, order: 6 },
  ],
  footerConfig: {
    tagline: SALIKRAM_TEMPLATE_IDENTITY.tagline,
    taglineNe: SALIKRAM_TEMPLATE_IDENTITY.taglineNe,
    showEmail: true,
    showSocials: true,
    copyrightTemplate: '© {year} Salikram Timalsina. All Rights Reserved.',
  },
  legalContent: {
    privacyHtml: '',
    termsHtml: '',
    disclaimerHtml: '',
  },
  contactPageConfig: {
    intro: 'Have a thought about an article, collaboration idea, or question? Send a message directly below.',
    introNe: 'कुनै लेख, सहकार्य वा प्रश्नका लागि तलको फारममार्फत सिधै सन्देश पठाउनुहोस्।',
    showGuestbook: true,
    emailLabel: 'Official Email',
  },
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
  copyrightText: '© {year} Salikram Timalsina. All Rights Reserved.',
  accentColor: SALIKRAM_TEMPLATE_IDENTITY.accentColor,
  navyColor: SALIKRAM_TEMPLATE_IDENTITY.primaryColor,
  headingFont: SALIKRAM_TEMPLATE_IDENTITY.headingFont,
  bodyFont: SALIKRAM_TEMPLATE_IDENTITY.bodyFont,
  imageFraming: {},
  pageVisibility: {
    welcome: true,
    about: true,
    articles: true,
    literature: true,
    travel: true,
    photography: true,
    videos: true,
    contact: true,
    resources: false,
    downloads: false,
    social: false,
    'life-lately': false,
  },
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
    homeMainSections:
      Array.isArray(raw.homeMainSections) && raw.homeMainSections.length > 0
        ? raw.homeMainSections
        : d.homeMainSections,
    leftSidebar: {
      ...d.leftSidebar!,
      ...(raw.leftSidebar || {}),
      sections:
        Array.isArray(raw.leftSidebar?.sections) && raw.leftSidebar!.sections.length > 0
          ? raw.leftSidebar!.sections
          : d.leftSidebar!.sections,
      thoughts:
        Array.isArray(raw.leftSidebar?.thoughts) && raw.leftSidebar!.thoughts.length > 0
          ? raw.leftSidebar!.thoughts
          : d.leftSidebar!.thoughts,
      editorsPicksIds: Array.isArray(raw.leftSidebar?.editorsPicksIds)
        ? raw.leftSidebar!.editorsPicksIds
        : d.leftSidebar!.editorsPicksIds,
      photoOfTheDay: {
        ...d.leftSidebar!.photoOfTheDay,
        ...(raw.leftSidebar?.photoOfTheDay || {}),
      },
      currentlyReading: {
        ...d.leftSidebar!.currentlyReading!,
        ...(raw.leftSidebar?.currentlyReading || {}),
      },
    },
    rightSidebar: {
      ...d.rightSidebar!,
      ...(raw.rightSidebar || {}),
    },
    headerNav:
      Array.isArray(raw.headerNav) && raw.headerNav.length > 0 ? raw.headerNav : d.headerNav,
    footerConfig: {
      ...d.footerConfig,
      ...(raw.footerConfig || {}),
    },
    legalContent: {
      ...d.legalContent,
      ...(raw.legalContent || {}),
    },
    contactPageConfig: {
      ...d.contactPageConfig,
      ...(raw.contactPageConfig || {}),
    },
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
    pageVisibility: {
      ...d.pageVisibility,
      ...(raw.pageVisibility || {}),
    },
    pageUpdatedAt: { ...(raw.pageUpdatedAt || {}) },
    emptyStates: {
      ...d.emptyStates,
      ...(raw.emptyStates || {}),
    },
  };
}
