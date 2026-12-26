import type { V2BrandAssetsConfig, V2ImageFraming } from './v2Types';

export const SALIKRAM_TEMPLATE_ASSET_VERSION = '1.0.0';
export const SALIKRAM_ASSETS_BASE = '/assets/salikram';

export type AssetOverrideState = 'original' | 'custom' | 'hidden';

/**
 * Single canonical URL registry for every permanent built-in media asset
 * served from `public/assets/salikram/` (included in Git and `dist/assets/salikram/`).
 * Zero duplicate copies, zero AI Studio hashes at runtime.
 */
export const SALIKRAM_ASSET_URLS = {
  branding: {
    logoPortrait: '/assets/salikram/branding/logo-portrait.png',
    logoMobile: '/assets/salikram/branding/logo-mobile.png',
    logoAdmin: '/assets/salikram/branding/logo-admin.png',
    authorAvatar: '/assets/salikram/branding/author-avatar.png',
    logoEmail: '/assets/salikram/branding/logo-email.png',
    faviconPng: '/assets/salikram/branding/favicon.png',
    browserIcon: '/assets/salikram/branding/browser-icon.png',
    appleTouchIcon: '/assets/salikram/branding/apple-touch-icon.png',
    appIcon: '/assets/salikram/branding/app-icon.png',
  },
  welcome: {
    desktop: '/assets/salikram/welcome/welcome-desktop.webp',
    mobile: '/assets/salikram/welcome/welcome-mobile.webp',
    portrait: '/assets/salikram/welcome/welcome-portrait.webp',
  },
  homepage: {
    hero: '/assets/salikram/homepage/homepage-hero.webp',
    portrait: '/assets/salikram/homepage/homepage-portrait.webp',
    travelFeature: '/assets/salikram/banners/travel.webp',
    newsletter: '/assets/salikram/homepage/homepage-newsletter.webp',
  },
  about: {
    main: '/assets/salikram/about/about-main.webp',
    journey: '/assets/salikram/about/about-journey.webp',
    interests: '/assets/salikram/about/about-interests.webp',
    contact: '/assets/salikram/about/about-contact.webp',
  },
  banners: {
    about: '/assets/salikram/banners/about.webp',
    articles: '/assets/salikram/banners/articles.webp',
    literature: '/assets/salikram/banners/literature.webp',
    travel: '/assets/salikram/banners/travel.webp',
    photography: '/assets/salikram/banners/photography.webp',
    videos: '/assets/salikram/banners/videos.webp',
    education: '/assets/salikram/banners/education.webp',
    downloads: '/assets/salikram/banners/downloads.webp',
    socialWall: '/assets/salikram/banners/social-wall.webp',
    personalSpace: '/assets/salikram/banners/personal-space.webp',
    contact: '/assets/salikram/banners/contact.webp',
  },
  travel: {
    kalinchokCliffWalk: '/assets/salikram/travel/kalinchok/cliff-walk.webp',
    kalinchokBronzeBell: '/assets/salikram/travel/kalinchok/bronze-bell.webp',
    mustangSnowLine: '/assets/salikram/travel/mustang/snow-line.webp',
    panorama: '/assets/salikram/travel/landscapes/panorama.webp',
    lake: '/assets/salikram/travel/landscapes/lake.webp',
  },
  photography: {
    puppy: '/assets/salikram/photography/personal/puppy.webp',
    winterChair: '/assets/salikram/photography/personal/winter-chair.webp',
    steps: '/assets/salikram/photography/nature/steps.webp',
  },
  admin: {
    loginDesktop: '/assets/salikram/admin/login-desktop.webp',
    loginMobile: '/assets/salikram/admin/login-mobile.webp',
  },
  footer: {
    landscape: '/assets/salikram/footer/landscape.webp',
  },
  social: {
    share: '/assets/salikram/social/social-share.webp',
  },
  videos: {
    valleyMist: '/assets/salikram/videos/valley-mist.mp4',
    cloudTrail: '/assets/salikram/videos/cloud-trail.mp4',
    hillsideHomes: '/assets/salikram/videos/hillside-homes.mp4',
    aboveTheClouds: '/assets/salikram/videos/above-the-clouds.mp4',
  },
  posters: {
    valleyMist: '/assets/salikram/posters/valley-mist.webp',
    cloudTrail: '/assets/salikram/posters/cloud-trail.webp',
    hillsideHomes: '/assets/salikram/posters/hillside-homes.webp',
    aboveTheClouds: '/assets/salikram/posters/above-the-clouds.webp',
  },
} as const;

export const LEGACY_ASSET_PATTERNS = [
  '/assets/extracted/',
  '/assets/v2/',
  '/src/assets/images/',
  '/assets/aistudio/',
  '/uploads/sk-',
  '/salikram/',
] as const;

/**
 * Identifies obsolete template placeholder or development-only hashed asset URLs
 * that must never override the permanent official Salikram Template V1.0.0 assets.
 */
export function isLegacyTemplateAssetUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const normalized = url.trim().toLowerCase();
  if (!normalized) return false;
  return LEGACY_ASSET_PATTERNS.some((prefix) => normalized.includes(prefix));
}

export interface ResolvedTemplateAsset {
  url: string;
  originalUrl: string;
  state: AssetOverrideState;
  isHidden: boolean;
}

/**
 * Resolves a visual slot using strict three-state priority:
 * 1. Explicit Hidden flag -> empty URL, state = 'hidden'
 * 2. Explicit CMS Custom Replacement (non-legacy, non-empty, distinct from original) -> state = 'custom'
 * 3. Permanent Official Template Asset -> state = 'original'
 */
export function resolveTemplateAsset(
  originalUrl: string,
  configuredUrl?: string | null,
  framing?: V2ImageFraming | null,
  brandedFallbackUrl = ''
): ResolvedTemplateAsset {
  if (framing?.hidden === true || framing?.sourceState === 'hidden') {
    return { url: '', originalUrl, state: 'hidden', isHidden: true };
  }
  const raw = typeof configuredUrl === 'string' ? configuredUrl.trim() : '';
  if (raw && !isLegacyTemplateAssetUrl(raw) && raw !== originalUrl) {
    return { url: raw, originalUrl, state: 'custom', isHidden: false };
  }
  const resolved = originalUrl || brandedFallbackUrl;
  return { url: resolved, originalUrl, state: 'original', isHidden: false };
}

export function getTemplateAssetState(
  originalUrl: string,
  configuredUrl?: string | null,
  framing?: V2ImageFraming | null
): AssetOverrideState {
  return resolveTemplateAsset(originalUrl, configuredUrl, framing).state;
}

export interface TemplatePhotoMeta {
  id: number;
  url: string;
  slot: string;
  alt: string;
  size: string;
  collection: 'kalinchok' | 'mustang' | 'mountains' | 'landscapes' | 'culture' | 'personal' | 'nature';
  location?: string;
  caption: string;
}

export const SALIKRAM_TEMPLATE_PHOTO_MANIFEST: readonly TemplatePhotoMeta[] = [
  { id: 33, url: SALIKRAM_ASSET_URLS.welcome.desktop, slot: 'Welcome Desktop', alt: 'Layered blue ridges and a glowing horizon during the school visit to Kalinchok', size: '1600x900', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 31, url: SALIKRAM_ASSET_URLS.welcome.mobile, slot: 'Welcome Mobile', alt: 'A figure looks across a sunlit ridge', size: '900x1600', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 54, url: SALIKRAM_ASSET_URLS.welcome.portrait, slot: 'Welcome Portrait', alt: 'Salikram Timalsina wearing a grey coat against misty hills', size: '960x1200', collection: 'personal', caption: 'Personal portrait in the hills' },
  { id: 82, url: SALIKRAM_ASSET_URLS.homepage.hero, slot: 'Homepage Hero', alt: 'Sunlight over a snow-covered valley', size: '1920x1080', collection: 'mustang', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020' },
  { id: 127, url: SALIKRAM_ASSET_URLS.homepage.portrait, slot: 'Homepage Portrait', alt: 'Salikram Timalsina portrait in navy', size: '900x1100', collection: 'personal', caption: 'Portrait' },
  { id: 135, url: SALIKRAM_ASSET_URLS.homepage.newsletter, slot: 'Newsletter Banner', alt: 'Mist rolling across a hillside settlement', size: '1920x640', collection: 'nature', caption: 'Clouds' },
  { id: 45, url: SALIKRAM_ASSET_URLS.about.main, slot: 'About Main', alt: 'Seated on an orange bench among trees', size: '1440x1080', collection: 'personal', caption: 'Quiet garden moment' },
  { id: 76, url: SALIKRAM_ASSET_URLS.about.journey, slot: 'About Journey', alt: 'Holding Nepal’s flag against snowy peaks', size: '1440x810', collection: 'mustang', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020' },
  { id: 14, url: SALIKRAM_ASSET_URLS.about.interests, slot: 'About Interests', alt: 'Balancing a football on the court', size: '750x1000', collection: 'personal', caption: 'Everyday moment' },
  { id: 49, url: SALIKRAM_ASSET_URLS.about.contact, slot: 'Contact Portrait', alt: 'Smiling beneath leafy branches', size: '800x1000', collection: 'personal', caption: 'Portrait' },
  { id: 89, url: SALIKRAM_ASSET_URLS.banners.about, slot: 'About Banner', alt: 'Clouds floating over a green valley', size: '1920x640', collection: 'landscapes', caption: 'Clouds' },
  { id: 96, url: SALIKRAM_ASSET_URLS.banners.articles, slot: 'Articles Banner', alt: 'A temple against a blue sky', size: '1600x900', collection: 'culture', caption: 'Temple' },
  { id: 32, url: SALIKRAM_ASSET_URLS.banners.literature, slot: 'Literature Banner', alt: 'A thin line of gold over the valley', size: '1600x534', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 119, url: SALIKRAM_ASSET_URLS.banners.travel, slot: 'Travel Banner & Feature', alt: 'A ridge beneath a distant mountain range', size: '1920x640', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 11, url: SALIKRAM_ASSET_URLS.banners.photography, slot: 'Photography Banner', alt: 'Clouds drifting past a snow-covered peak', size: '1920x640', collection: 'mountains', caption: 'Mountain' },
  { id: 136, url: SALIKRAM_ASSET_URLS.banners.videos, slot: 'Videos Banner', alt: 'A blanket of clouds between hills', size: '1920x640', collection: 'mountains', caption: 'Clouds' },
  { id: 129, url: SALIKRAM_ASSET_URLS.banners.education, slot: 'Learning Resources Banner', alt: 'Hillside houses below rising clouds', size: '1920x640', collection: 'landscapes', caption: 'Landscape' },
  { id: 101, url: SALIKRAM_ASSET_URLS.banners.downloads, slot: 'Downloads Banner', alt: 'Treetops above a pale mist', size: '1920x640', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 24, url: SALIKRAM_ASSET_URLS.banners.socialWall, slot: 'Social Wall Banner', alt: 'A city under a wide patterned sky', size: '1920x640', collection: 'landscapes', caption: 'Landscape' },
  { id: 134, url: SALIKRAM_ASSET_URLS.banners.personalSpace, slot: 'Personal Space Banner', alt: 'Sunshine across green ridges', size: '1920x640', collection: 'nature', caption: 'Landscape' },
  { id: 116, url: SALIKRAM_ASSET_URLS.banners.contact, slot: 'Contact Banner', alt: 'A hanging bell with mountains beyond', size: '1920x640', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 30, url: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk, slot: 'Travel Gallery — Cliff Walk', alt: 'Late light on a rocky slope', size: '900x1200', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 118, url: SALIKRAM_ASSET_URLS.travel.kalinchokBronzeBell, slot: 'Culture Gallery — Bronze Bell', alt: 'A bell suspended against distant hills', size: '1440x810', collection: 'culture', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 72, url: SALIKRAM_ASSET_URLS.travel.mustangSnowLine, slot: 'Mustang Gallery — Snow Line', alt: 'Snow and clouds above a wooded valley', size: '1440x960', collection: 'mustang', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020' },
  { id: 171, url: SALIKRAM_ASSET_URLS.travel.panorama, slot: 'Travel Panorama Strip', alt: 'Warm light sweeping over a rocky ridge', size: '1269x276', collection: 'landscapes', caption: 'Mountain' },
  { id: 158, url: SALIKRAM_ASSET_URLS.travel.lake, slot: 'Travel Feature — Lake', alt: 'Paddling on a lake', size: '640x480', collection: 'nature', caption: 'Lake' },
  { id: 86, url: SALIKRAM_ASSET_URLS.photography.puppy, slot: 'Personal Space Moment', alt: 'A puppy held against the blue sky', size: '800x1000', collection: 'personal', caption: 'Nature' },
  { id: 144, url: SALIKRAM_ASSET_URLS.photography.winterChair, slot: 'Literature Portrait', alt: 'A seated portrait in a patterned sweater', size: '900x1200', collection: 'personal', caption: 'Personal portrait' },
  { id: 23, url: SALIKRAM_ASSET_URLS.photography.steps, slot: 'Nature Gallery — Steps', alt: 'Steps up a grassy slope beneath scattered clouds', size: '900x1200', collection: 'nature', caption: 'Nature' },
  { id: 73, url: SALIKRAM_ASSET_URLS.admin.loginDesktop, slot: 'Admin Login Desktop', alt: 'A mountain valley in shadow', size: '1920x1080', collection: 'mustang', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020' },
  { id: 167, url: SALIKRAM_ASSET_URLS.admin.loginMobile, slot: 'Admin Login Mobile', alt: 'Dark trees framing snowy peaks', size: '900x1600', collection: 'mountains', caption: 'Mountain' },
  { id: 120, url: SALIKRAM_ASSET_URLS.footer.landscape, slot: 'Footer Strip', alt: 'A path along the crest of a ridge', size: '1920x420', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
  { id: 330, url: SALIKRAM_ASSET_URLS.social.share, slot: 'Social Sharing OG Image', alt: 'Layered blue ridges and a glowing horizon during the school visit to Kalinchok', size: '1200x630', collection: 'kalinchok', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026' },
] as const;

export interface TemplateVideoMeta {
  id: number;
  slug: string;
  title: string;
  description: string;
  category: string;
  url: string;
  posterUrl: string;
  seconds: number;
  duration: string;
  orientation: 'landscape' | 'portrait';
}

export const SALIKRAM_TEMPLATE_VIDEO_MANIFEST: readonly TemplateVideoMeta[] = [
  {
    id: 163,
    slug: 'mist-between-ridges',
    title: 'Mist between ridges',
    description: 'Low clouds drifting quietly between Himalayan ridges.',
    category: 'Landscapes',
    url: SALIKRAM_ASSET_URLS.videos.valleyMist,
    posterUrl: SALIKRAM_ASSET_URLS.posters.valleyMist,
    seconds: 12,
    duration: '0:12',
    orientation: 'landscape',
  },
  {
    id: 164,
    slug: 'a-trail-into-the-clouds',
    title: 'A trail into the clouds',
    description: 'A quiet vertical glimpse along a ridge trail framed by shifting clouds.',
    category: 'Nature',
    url: SALIKRAM_ASSET_URLS.videos.cloudTrail,
    posterUrl: SALIKRAM_ASSET_URLS.posters.cloudTrail,
    seconds: 12,
    duration: '0:12',
    orientation: 'portrait',
  },
  {
    id: 165,
    slug: 'houses-on-a-green-hillside',
    title: 'Houses on a green hillside',
    description: 'Monsoon mist gliding across hillside homes.',
    category: 'Landscapes',
    url: SALIKRAM_ASSET_URLS.videos.hillsideHomes,
    posterUrl: SALIKRAM_ASSET_URLS.posters.hillsideHomes,
    seconds: 12,
    duration: '0:12',
    orientation: 'landscape',
  },
  {
    id: 166,
    slug: 'above-the-clouds',
    title: 'Above the clouds',
    description: 'Sunlight spilling across a sea of valley clouds and distant mountain ranges.',
    category: 'Mountains',
    url: SALIKRAM_ASSET_URLS.videos.aboveTheClouds,
    posterUrl: SALIKRAM_ASSET_URLS.posters.aboveTheClouds,
    seconds: 12,
    duration: '0:12',
    orientation: 'landscape',
  },
] as const;

/**
 * Default V2 brand assets object mapping every editable asset key directly
 * to its permanent canonical production path under `/assets/salikram/`.
 */
export const DEFAULT_SALIKRAM_BRAND_ASSETS: V2BrandAssetsConfig = {
  welcomeBackdrop: SALIKRAM_ASSET_URLS.welcome.desktop,
  homepageHero: SALIKRAM_ASSET_URLS.homepage.hero,
  travelBanner: SALIKRAM_ASSET_URLS.banners.travel,
  literatureBanner: SALIKRAM_ASSET_URLS.banners.literature,
  resourcesBanner: SALIKRAM_ASSET_URLS.banners.education,
  contactBanner: SALIKRAM_ASSET_URLS.banners.contact,
  downloadsBanner: SALIKRAM_ASSET_URLS.banners.downloads,
  photographyBanner: SALIKRAM_ASSET_URLS.banners.photography,
  videosBanner: SALIKRAM_ASSET_URLS.banners.videos,
  socialBanner: SALIKRAM_ASSET_URLS.banners.socialWall,
  lifeLatelyBanner: SALIKRAM_ASSET_URLS.banners.personalSpace,
  signatureSvgUrl: '',
  authorAvatar: SALIKRAM_ASSET_URLS.branding.authorAvatar,
  valleyFooterStrip: SALIKRAM_ASSET_URLS.footer.landscape,
  logoLightUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
  logoDarkUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
  faviconUrl: SALIKRAM_ASSET_URLS.branding.faviconPng,
  faviconIcoUrl: SALIKRAM_ASSET_URLS.branding.faviconPng,
  primaryLogoUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
  welcomeLogoUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
  mobileLogoUrl: SALIKRAM_ASSET_URLS.branding.logoMobile,
  footerLogoUrl: SALIKRAM_ASSET_URLS.branding.logoPortrait,
  adminLogoUrl: SALIKRAM_ASSET_URLS.branding.logoAdmin,
  emailLogoUrl: SALIKRAM_ASSET_URLS.branding.logoEmail,
  homepagePortrait: SALIKRAM_ASSET_URLS.homepage.portrait,
  contactPhoto: SALIKRAM_ASSET_URLS.about.contact,
  adminAvatar: SALIKRAM_ASSET_URLS.branding.logoAdmin,
  browserIconUrl: SALIKRAM_ASSET_URLS.branding.browserIcon,
  appleTouchIconUrl: SALIKRAM_ASSET_URLS.branding.appleTouchIcon,
  appIconUrl: SALIKRAM_ASSET_URLS.branding.appIcon,
  newsletterBanner: SALIKRAM_ASSET_URLS.homepage.newsletter,
  articlesFallbackUrl: SALIKRAM_ASSET_URLS.banners.articles,
  loginLogoUrl: SALIKRAM_ASSET_URLS.branding.logoAdmin,
  loginBackgroundDesktopUrl: SALIKRAM_ASSET_URLS.admin.loginDesktop,
  loginBackgroundMobileUrl: SALIKRAM_ASSET_URLS.admin.loginMobile,
  socialShareImageUrl: SALIKRAM_ASSET_URLS.social.share,
  travelPanoramaUrl: SALIKRAM_ASSET_URLS.travel.panorama,
  travelCliffPhotoUrl: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
  travelLakePhotoUrl: SALIKRAM_ASSET_URLS.travel.lake,
  cultureGalleryPhotoUrl: SALIKRAM_ASSET_URLS.travel.kalinchokBronzeBell,
  mountainGalleryPhotoUrl: SALIKRAM_ASSET_URLS.travel.mustangSnowLine,
  personalSpacePhotoUrl: SALIKRAM_ASSET_URLS.photography.puppy,
  aboutStepsPhotoUrl: SALIKRAM_ASSET_URLS.photography.steps,
  literaturePortraitUrl: SALIKRAM_ASSET_URLS.photography.winterChair,
};

export const ALL_PERMANENT_TEMPLATE_ASSET_URLS: readonly string[] = Array.from(
  new Set([
    ...Object.values(SALIKRAM_ASSET_URLS.branding),
    ...Object.values(SALIKRAM_ASSET_URLS.welcome),
    ...Object.values(SALIKRAM_ASSET_URLS.homepage),
    ...Object.values(SALIKRAM_ASSET_URLS.about),
    ...Object.values(SALIKRAM_ASSET_URLS.banners),
    ...Object.values(SALIKRAM_ASSET_URLS.travel),
    ...Object.values(SALIKRAM_ASSET_URLS.photography),
    ...Object.values(SALIKRAM_ASSET_URLS.admin),
    ...Object.values(SALIKRAM_ASSET_URLS.footer),
    ...Object.values(SALIKRAM_ASSET_URLS.social),
    ...Object.values(SALIKRAM_ASSET_URLS.videos),
    ...Object.values(SALIKRAM_ASSET_URLS.posters),
  ])
);

/**
 * Protects permanent built-in template media files from deletion in the CMS & API.
 */
export function isProtectedBuiltInMedia(url?: string | null): boolean {
  const clean = String(url || '').trim().toLowerCase();
  if (!clean) return false;
  return clean.startsWith('/assets/salikram/') || ALL_PERMANENT_TEMPLATE_ASSET_URLS.some((u) => u.toLowerCase() === clean);
}

