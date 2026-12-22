import type { V2SiteConfig } from './v2Types';

export const V2_ASSETS = {
  himalayanSunset: '/assets/v2/himalayan_sunset.jpg',
  mustangBanner: '/assets/v2/mustang_banner.jpg',
  boudhanathSunset: '/assets/v2/boudhanath_sunset.jpg',
  literatureWatercolor: '/assets/v2/literature_watercolor.jpg',
  studyDesk: '/assets/v2/study_desk.jpg',
  aboutPortrait: '/assets/extracted/about_portrait.png',
  adminAvatar: '/assets/extracted/admin_avatar.png',
  heroScene: '/assets/extracted/hero_right_scene.png',
  featuredArticle: '/assets/extracted/featured_article.png',
  article1: '/assets/extracted/article_thumb_1.png',
  article2: '/assets/extracted/article_thumb_2.png',
  article3: '/assets/extracted/article_thumb_3.png',
  gallery1: '/assets/extracted/gallery_1.png',
  gallery2: '/assets/extracted/gallery_2.png',
  gallery3: '/assets/extracted/gallery_3.png',
  gallery4: '/assets/extracted/gallery_4.png',
} as const;

export const DEFAULT_V2_SITE_CONFIG: V2SiteConfig = {
  welcome: {
    enabled: true,
    eyebrow: "NAMASTE, I'M",
    eyebrowNe: 'नमस्ते, म हुँ',
    headline: 'Salikram Timalsina',
    headlineNe: 'सालिकराम तिमल्सिना',
    subtitle: 'Educator, writer, photographer & lifelong learner from Nepal.',
    subtitleNe: 'शिक्षक, लेखक, फोटोग्राफर र आजीवन विद्यार्थी — नेपालबाट।',
    ctaLabel: 'Enter Website',
    ctaLabelNe: 'वेबसाइट प्रवेश गर्नुहोस्',
    backgroundImage: V2_ASSETS.himalayanSunset,
    portraitImage: V2_ASSETS.aboutPortrait,
    signatureImage: '',
    showSignature: true,
    showClock: true,
    showBsDate: true,
    showWeather: true,
    showSkipOption: true,
    showSocials: true,
  },
  clockWeather: {
    mode: 'device',
    fixedTimezone: 'Asia/Kathmandu',
    fixedLocationLabel: 'Kathmandu',
    showSeconds: true,
    hourFormat: '12',
    showBsCalendar: true,
    showGregorianDate: true,
    weatherEnabled: true,
    weatherCity: 'Kathmandu',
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
    { id: 'hs-hero', key: 'hero', label: 'Welcome / Hero Section', visible: true, order: 1 },
    { id: 'hs-posts', key: 'latest_publications', label: 'Latest Publications', visible: true, order: 2 },
    { id: 'hs-lit-about', key: 'literature_about', label: 'Literature & About Me', visible: true, order: 3 },
    { id: 'hs-travel', key: 'travel_banner', label: 'Travel Diaries Banner', visible: true, order: 4 },
    { id: 'hs-lens', key: 'through_my_lens', label: 'Through My Lens', visible: true, order: 5 },
    { id: 'hs-res-news', key: 'resources_newsletter', label: 'Learning Resources & Newsletter', visible: true, order: 6 },
  ],
  about: {
    bannerImage: V2_ASSETS.himalayanSunset,
    profileImage: V2_ASSETS.aboutPortrait,
    secondaryImage1: V2_ASSETS.gallery1,
    secondaryImage2: V2_ASSETS.gallery3,
    valleyStripImage: V2_ASSETS.mustangBanner,
    eyebrow: 'ABOUT ME',
    heading: 'Who I Am',
    bio: "I'm an educator, writer and photographer from Nepal. I write about people, places, learning and the everyday moments that make life meaningful. Through this personal magazine, I share essays, stories, travel experiences and photographs from my journeys.",
    bioNe: 'म नेपालबाट एक शिक्षक, लेखक र फोटोग्राफर हुँ। म मानिस, स्थान, सिकाइ र जीवनलाई अर्थपूर्ण बनाउने दैनिक अनुभवहरूका बारेमा लेख्छु। यस व्यक्तिगत डिजिटल पत्रिकामार्फत म आफ्ना निबन्ध, साहित्य, यात्रा अनुभव र तस्बिरहरू साझा गर्दछु।',
    cvUrl: '',
    skills: ['Writing', 'Photography', 'Teaching', 'Travel & Fieldwork'],
    passions: [
      { label: 'Mountains', labelNe: 'हिमाल', icon: 'mountain' },
      { label: 'Reading', labelNe: 'पठन', icon: 'book' },
      { label: 'Travel', labelNe: 'यात्रा', icon: 'compass' },
      { label: 'People & Culture', labelNe: 'संस्कृति', icon: 'users' },
      { label: 'Visual Storytelling', labelNe: 'दृश्य कथा', icon: 'camera' },
    ],
    milestones: [
      {
        id: 'ms-1',
        title: 'Education',
        titleNe: 'शिक्षा',
        period: 'Early years',
        subtitle: 'A foundation for a curious mind.',
        description: 'A period of focused learning that shaped my love for reading, thinking and exploring the world around me.',
        icon: 'education',
      },
      {
        id: 'ms-2',
        title: 'Teaching',
        titleNe: 'शिक्षण',
        period: 'Later years',
        subtitle: 'Sharing what I learn.',
        description: 'Teaching gave me the joy of working with young minds, exchanging ideas and continuing to learn every day.',
        icon: 'teaching',
      },
      {
        id: 'ms-3',
        title: 'Writing',
        titleNe: 'लेखन',
        period: 'Along the way',
        subtitle: 'Turning observations into stories.',
        description: 'I write essays, reflections and travel pieces about people, culture and the lessons I find on the road.',
        icon: 'writing',
      },
      {
        id: 'ms-4',
        title: 'Photography',
        titleNe: 'फोटोग्राफी',
        period: 'Always',
        subtitle: 'Seeing, waiting and capturing.',
        description: 'Photography helps me slow down, notice the details and preserve the beauty of people, places and everyday life.',
        icon: 'photography',
      },
    ],
  },
  assets: {
    welcomeBackdrop: V2_ASSETS.himalayanSunset,
    homepageHero: V2_ASSETS.himalayanSunset,
    travelBanner: V2_ASSETS.mustangBanner,
    literatureBanner: V2_ASSETS.literatureWatercolor,
    resourcesBanner: V2_ASSETS.studyDesk,
    contactBanner: V2_ASSETS.boudhanathSunset,
    downloadsBanner: V2_ASSETS.himalayanSunset,
    photographyBanner: V2_ASSETS.mustangBanner,
    videosBanner: V2_ASSETS.himalayanSunset,
    socialBanner: V2_ASSETS.boudhanathSunset,
    lifeLatelyBanner: V2_ASSETS.mustangBanner,
    signatureSvgUrl: '',
    authorAvatar: V2_ASSETS.adminAvatar,
    valleyFooterStrip: V2_ASSETS.mustangBanner,
    logoLightUrl: '',
    logoDarkUrl: '',
    faviconUrl: '',
    primaryLogoUrl: '',
    welcomeLogoUrl: '',
    mobileLogoUrl: '',
    footerLogoUrl: '',
    adminLogoUrl: '',
    emailLogoUrl: '',
    homepagePortrait: V2_ASSETS.aboutPortrait,
    contactPhoto: V2_ASSETS.boudhanathSunset,
    adminAvatar: V2_ASSETS.adminAvatar,
    browserIconUrl: '',
    appleTouchIconUrl: '',
    socialShareImageUrl: '',
  },
  defaultLocale: 'en',
  enableNepaliNumerals: true,
  enableDarkModeToggle: true,
  publicContactEmail: 'info@salikramtimalsina.com.np',
  siteDisplayName: 'Salikram Timalsina — Digital Space',
  personalName: 'Salikram Timalsina',
  personalNameNe: 'सालिकराम तिमल्सिना',
  professionalTitle: 'Educator, Writer & Photographer',
  tagline: 'Success is a series of small wins.',
  introduction: 'Educator, writer, photographer & lifelong learner from Nepal.',
  websiteDescription: 'Personal digital magazine featuring essays, Nepali literature, travel diaries, photography, and learning resources from Nepal.',
  publicLocation: 'Kathmandu, Nepal',
  copyrightText: '© {year} Salikram Timalsina. All rights reserved.',
  accentColor: '#FF7000',
  navyColor: '#081B32',
  headingFont: 'Lora',
  bodyFont: 'Plus Jakarta Sans',
  imageFraming: {},
  pageVisibility: {},
  pageUpdatedAt: {},
};

export function mergeV2SiteConfig(raw?: Partial<V2SiteConfig> | null): V2SiteConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_V2_SITE_CONFIG;
  return {
    ...DEFAULT_V2_SITE_CONFIG,
    ...raw,
    welcome: {
      ...DEFAULT_V2_SITE_CONFIG.welcome,
      ...(raw.welcome || {}),
    },
    clockWeather: {
      ...DEFAULT_V2_SITE_CONFIG.clockWeather,
      ...(raw.clockWeather || {}),
    },
    worldClocks:
      Array.isArray(raw.worldClocks) && raw.worldClocks.length > 0
        ? raw.worldClocks
        : DEFAULT_V2_SITE_CONFIG.worldClocks,
    homeSections:
      Array.isArray(raw.homeSections) && raw.homeSections.length > 0
        ? raw.homeSections
        : DEFAULT_V2_SITE_CONFIG.homeSections,
    about: {
      ...DEFAULT_V2_SITE_CONFIG.about,
      ...(raw.about || {}),
      skills:
        Array.isArray(raw.about?.skills) && raw.about.skills.length > 0
          ? raw.about.skills
          : DEFAULT_V2_SITE_CONFIG.about.skills,
      passions:
        Array.isArray(raw.about?.passions) && raw.about.passions.length > 0
          ? raw.about.passions
          : DEFAULT_V2_SITE_CONFIG.about.passions,
      milestones:
        Array.isArray(raw.about?.milestones) && raw.about.milestones.length > 0
          ? raw.about.milestones
          : DEFAULT_V2_SITE_CONFIG.about.milestones,
    },
    assets: {
      ...DEFAULT_V2_SITE_CONFIG.assets,
      ...(raw.assets || {}),
    },
    imageFraming: {
      ...(DEFAULT_V2_SITE_CONFIG.imageFraming || {}),
      ...(raw.imageFraming || {}),
    },
    pageVisibility: {
      ...(DEFAULT_V2_SITE_CONFIG.pageVisibility || {}),
      ...(raw.pageVisibility || {}),
    },
    pageUpdatedAt: {
      ...(DEFAULT_V2_SITE_CONFIG.pageUpdatedAt || {}),
      ...(raw.pageUpdatedAt || {}),
    },
    publicContactEmail: raw.publicContactEmail || DEFAULT_V2_SITE_CONFIG.publicContactEmail,
  };
}
