import { DEFAULT_V2_SITE_CONFIG } from './v2Defaults';
import type { SiteSettings } from './types';
import type { V2BrandAssetsConfig, V2SiteConfig } from './v2Types';

export const SITE_IDENTITY_SCALAR_KEYS = [
  'siteDisplayName',
  'personalName',
  'personalNameNe',
  'professionalTitle',
  'tagline',
  'introduction',
  'websiteDescription',
  'publicContactEmail',
  'publicLocation',
  'copyrightText',
  'defaultLocale',
  'enableNepaliNumerals',
  'enableDarkModeToggle',
] as const;

export type SiteIdentityScalarKey = (typeof SITE_IDENTITY_SCALAR_KEYS)[number];

export const SITE_IDENTITY_ASSET_KEYS = [
  'primaryLogoUrl',
  'logoLightUrl',
  'logoDarkUrl',
  'welcomeLogoUrl',
  'mobileLogoUrl',
  'footerLogoUrl',
  'adminLogoUrl',
  'emailLogoUrl',
  'homepagePortrait',
  'authorAvatar',
  'contactPhoto',
  'adminAvatar',
  'welcomeBackdrop',
  'homepageHero',
  'signatureSvgUrl',
  'faviconUrl',
  'browserIconUrl',
  'appleTouchIconUrl',
  'appIconUrl',
  'loginLogoUrl',
  'loginBackgroundDesktopUrl',
  'loginBackgroundMobileUrl',
  'articlesFallbackUrl',
  'valleyFooterStrip',
  'socialShareImageUrl',
  'travelPanoramaUrl',
  'travelCliffPhotoUrl',
  'travelLakePhotoUrl',
  'cultureGalleryPhotoUrl',
  'mountainGalleryPhotoUrl',
  'personalSpacePhotoUrl',
  'aboutStepsPhotoUrl',
  'literaturePortraitUrl',
] as const satisfies ReadonlyArray<keyof V2BrandAssetsConfig>;

export type SiteIdentityAssetKey = (typeof SITE_IDENTITY_ASSET_KEYS)[number];

export const SITE_IDENTITY_BANNER_KEYS = [
  'literatureBanner',
  'travelBanner',
  'photographyBanner',
  'videosBanner',
  'resourcesBanner',
  'downloadsBanner',
  'socialBanner',
  'lifeLatelyBanner',
  'contactBanner',
  'newsletterBanner',
] as const satisfies ReadonlyArray<keyof V2BrandAssetsConfig>;

export type SiteIdentityBannerKey = (typeof SITE_IDENTITY_BANNER_KEYS)[number];

export interface ResolvedSiteIdentity {
  siteDisplayName: string;
  personalName: string;
  personalNameNe: string;
  displayPersonalName: string;
  firstName: string;
  professionalTitle: string;
  tagline: string;
  introduction: string;
  websiteDescription: string;
  publicContactEmail: string;
  publicLocation: string;
  copyrightText: string;
  welcomeHeadline: string;
  welcomeHeadlineNe: string;
  welcomeSubtitle: string;
  welcomeSubtitleNe: string;
  welcomeBackdropUrl: string;
  welcomeDesktopBackdropUrl: string;
  welcomeMobileBackdropUrl: string;
  welcomePortraitUrl: string;
  welcomeMobilePortraitUrl: string;
  showMainPortrait: boolean;
  welcomeLogoUrl: string;
  headerLogoLightUrl: string;
  headerLogoDarkUrl: string;
  mobileLogoUrl: string;
  footerLogoUrl: string;
  adminLogoUrl: string;
  emailLogoUrl: string;
  homepagePortraitUrl: string;
  authorAvatarUrl: string;
  contactPhotoUrl: string;
  adminAvatarUrl: string;
  signatureUrl: string;
  faviconUrl: string;
  browserIconUrl: string;
  appleTouchIconUrl: string;
  appIconUrl: string;
  newsletterBannerUrl: string;
  articlesFallbackUrl: string;
  valleyFooterStripUrl: string;
  socialShareImageUrl: string;
  travelPanoramaUrl: string;
  travelCliffPhotoUrl: string;
  travelLakePhotoUrl: string;
  cultureGalleryPhotoUrl: string;
  mountainGalleryPhotoUrl: string;
  personalSpacePhotoUrl: string;
  aboutStepsPhotoUrl: string;
  literaturePortraitUrl: string;
}

const IDENTITY_ASSET_SET = new Set<string>(SITE_IDENTITY_ASSET_KEYS);
const IDENTITY_BANNER_SET = new Set<string>(SITE_IDENTITY_BANNER_KEYS);

export function formatCopyrightText(
  raw: string | undefined | null,
  personalName: string,
  year: number = new Date().getFullYear()
): string {
  const yearStr = String(year);
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return `© ${yearStr} ${personalName}. All rights reserved.`;
  }
  if (/\{year\}/i.test(trimmed)) {
    return trimmed.replace(/\{year\}/gi, yearStr);
  }
  return trimmed;
}

export function resolveSiteIdentity(
  v2Config: V2SiteConfig,
  settings?: Partial<SiteSettings> | null,
  locale: 'en' | 'ne' = 'en',
  year: number = new Date().getFullYear()
): ResolvedSiteIdentity {
  const defaults = DEFAULT_V2_SITE_CONFIG;
  const assets = v2Config.assets || defaults.assets;
  const welcome = v2Config.welcome || defaults.welcome;
  const about = v2Config.about || defaults.about;

  const personalName =
    String(v2Config.personalName || '').trim() ||
    String(settings?.templateDesign?.identity?.personalName || '').trim() ||
    String(defaults.personalName || 'Salikram Timalsina');

  const personalNameNe =
    String(v2Config.personalNameNe || '').trim() ||
    String(defaults.personalNameNe || 'सालिकराम तिमल्सिना');

  const displayPersonalName = locale === 'ne' ? personalNameNe || personalName : personalName || personalNameNe;
  const firstName = (displayPersonalName.split(/\s+/)[0] || displayPersonalName).trim();

  const siteDisplayName =
    String(v2Config.siteDisplayName || '').trim() ||
    String(settings?.siteName || '').trim() ||
    String(defaults.siteDisplayName || `${personalName} — Digital Space`);

  const professionalTitle =
    String(v2Config.professionalTitle || '').trim() ||
    String(defaults.professionalTitle || 'Educator, Writer & Photographer');

  const tagline =
    String(v2Config.tagline || '').trim() ||
    String(settings?.tagline || '').trim() ||
    String(defaults.tagline || 'Words I write. Places I explore. Moments I capture.');

  const introduction =
    String(v2Config.introduction || '').trim() ||
    String(settings?.templateDesign?.identity?.shortIntro || '').trim() ||
    String(defaults.introduction || 'Educator, writer, photographer & lifelong learner from Nepal.');

  const websiteDescription =
    String(v2Config.websiteDescription || '').trim() ||
    String(settings?.seoConfig?.defaultDescription || '').trim() ||
    String(settings?.bio || '').trim() ||
    String(defaults.websiteDescription || introduction);

  const publicContactEmail =
    String(v2Config.publicContactEmail || '').trim() ||
    String(settings?.contactEmail || '').trim() ||
    String(defaults.publicContactEmail || 'info@salikramtimalsina.com.np');

  const publicLocation =
    String(v2Config.publicLocation || '').trim() ||
    String(settings?.location || '').trim() ||
    String(defaults.publicLocation || 'Kathmandu, Nepal');

  const rawCopyright =
    String(v2Config.copyrightText || '').trim() ||
    String(settings?.footerCopyright || '').trim() ||
    String(defaults.copyrightText || '© {year} Salikram Timalsina. All rights reserved.');

  const copyrightText = formatCopyrightText(rawCopyright, personalName, year);

  // Welcome fields fall back to Site Identity when still at stock defaults,
  // while preserving explicit customizations made inside Welcome Page Manager.
  const welcomeHeadline =
    welcome.headline && welcome.headline !== defaults.welcome.headline
      ? welcome.headline
      : personalName;
  const welcomeHeadlineNe =
    welcome.headlineNe && welcome.headlineNe !== defaults.welcome.headlineNe
      ? welcome.headlineNe
      : personalNameNe;
  const welcomeSubtitle =
    welcome.subtitle && welcome.subtitle !== defaults.welcome.subtitle
      ? welcome.subtitle
      : introduction;
  const welcomeSubtitleNe = welcome.subtitleNe || defaults.welcome.subtitleNe;

  const welcomeBackdropUrl =
    welcome.backgroundImage && welcome.backgroundImage !== defaults.welcome.backgroundImage
      ? welcome.backgroundImage
      : String(assets.welcomeBackdrop || welcome.backgroundImage || defaults.welcome.backgroundImage);
  const welcomeDesktopBackdropUrl = welcomeBackdropUrl;
  const welcomeMobileBackdropUrl = String(welcome.mobileBackgroundImage || '').trim() || welcomeDesktopBackdropUrl;
  const welcomePortraitUrl = String(welcome.portraitImage || '').trim();
  const welcomeMobilePortraitUrl = String(welcome.mobilePortraitImage || '').trim() || welcomePortraitUrl;
  const showMainPortrait = welcome.showMainPortrait === true;

  const primaryLogo = String(assets.primaryLogoUrl || '').trim();
  const headerLogoLightUrl = String(assets.logoLightUrl || '').trim() || primaryLogo;
  const headerLogoDarkUrl = String(assets.logoDarkUrl || '').trim() || headerLogoLightUrl;
  const mobileLogoUrl = String(assets.mobileLogoUrl || '').trim();
  const welcomeLogoUrl =
    String(welcome.logoImage || '').trim() ||
    String(assets.welcomeLogoUrl || '').trim() ||
    headerLogoDarkUrl;
  const footerLogoUrl =
    String(assets.footerLogoUrl || '').trim() ||
    headerLogoDarkUrl;
  const adminLogoUrl =
    String(assets.adminLogoUrl || '').trim() ||
    headerLogoDarkUrl;
  const emailLogoUrl =
    String(assets.emailLogoUrl || '').trim() ||
    headerLogoLightUrl;

  const homepagePortraitUrl =
    assets.homepagePortrait && assets.homepagePortrait !== defaults.assets.homepagePortrait
      ? assets.homepagePortrait
      : String(about.profileImage || assets.homepagePortrait || defaults.about.profileImage);

  const authorAvatarUrl =
    assets.authorAvatar && assets.authorAvatar !== defaults.assets.authorAvatar
      ? assets.authorAvatar
      : String(about.profileImage || assets.authorAvatar || defaults.assets.authorAvatar);

  const contactPhotoUrl =
    assets.contactPhoto && assets.contactPhoto !== defaults.assets.contactPhoto
      ? assets.contactPhoto
      : String(about.profileImage || assets.contactPhoto || defaults.assets.contactPhoto);

  const adminAvatarUrl = String(assets.adminAvatar || defaults.assets.adminAvatar || '').trim();
  const signatureUrl = String(assets.signatureSvgUrl || '').trim();

  const browserIconUrl = String(assets.browserIconUrl || '').trim();
  const faviconUrl = String(assets.faviconUrl || '').trim() || browserIconUrl;
  const appleTouchIconUrl = String(assets.appleTouchIconUrl || '').trim();
  const appIconUrl = String(assets.appIconUrl || '').trim() || browserIconUrl;
  const newsletterBannerUrl = String(assets.newsletterBanner || '').trim();
  const articlesFallbackUrl = String(assets.articlesFallbackUrl || '').trim();
  const valleyFooterStripUrl = String(assets.valleyFooterStrip || defaults.assets.valleyFooterStrip || '').trim();
  const socialShareImageUrl = String(assets.socialShareImageUrl || '').trim();
  const travelPanoramaUrl = String(assets.travelPanoramaUrl || '').trim();
  const travelCliffPhotoUrl = String(assets.travelCliffPhotoUrl || '').trim();
  const travelLakePhotoUrl = String(assets.travelLakePhotoUrl || '').trim();
  const cultureGalleryPhotoUrl = String(assets.cultureGalleryPhotoUrl || '').trim();
  const mountainGalleryPhotoUrl = String(assets.mountainGalleryPhotoUrl || '').trim();
  const personalSpacePhotoUrl = String(assets.personalSpacePhotoUrl || '').trim();
  const aboutStepsPhotoUrl = String(assets.aboutStepsPhotoUrl || '').trim();
  const literaturePortraitUrl = String(assets.literaturePortraitUrl || '').trim();

  return {
    siteDisplayName,
    personalName,
    personalNameNe,
    displayPersonalName,
    firstName,
    professionalTitle,
    tagline,
    introduction,
    websiteDescription,
    publicContactEmail,
    publicLocation,
    copyrightText,
    welcomeHeadline,
    welcomeHeadlineNe,
    welcomeSubtitle,
    welcomeSubtitleNe,
    welcomeBackdropUrl,
    welcomeDesktopBackdropUrl,
    welcomeMobileBackdropUrl,
    welcomePortraitUrl,
    welcomeMobilePortraitUrl,
    showMainPortrait,
    welcomeLogoUrl,
    headerLogoLightUrl,
    headerLogoDarkUrl,
    mobileLogoUrl,
    footerLogoUrl,
    adminLogoUrl,
    emailLogoUrl,
    homepagePortraitUrl,
    authorAvatarUrl,
    contactPhotoUrl,
    adminAvatarUrl,
    signatureUrl,
    faviconUrl,
    browserIconUrl,
    appleTouchIconUrl,
    appIconUrl,
    newsletterBannerUrl,
    articlesFallbackUrl,
    valleyFooterStripUrl,
    socialShareImageUrl,
    travelPanoramaUrl,
    travelCliffPhotoUrl,
    travelLakePhotoUrl,
    cultureGalleryPhotoUrl,
    mountainGalleryPhotoUrl,
    personalSpacePhotoUrl,
    aboutStepsPhotoUrl,
    literaturePortraitUrl,
  };
}

/**
 * Extracts only the fields owned by Site Identity so saving or publishing
 * Site Identity never overwrites or publishes unrelated draft changes
 * (e.g., Welcome Page, About Me, Homepage Sections, Clock/Weather, etc.).
 */
export function extractSiteIdentityPatch(
  cfg: Partial<V2SiteConfig>,
  options?: { touchedBannerKeys?: string[] }
): Partial<V2SiteConfig> {
  const patch: Partial<V2SiteConfig> = {};
  for (const key of SITE_IDENTITY_SCALAR_KEYS) {
    if (key in cfg && cfg[key] !== undefined) {
      (patch as Record<string, unknown>)[key] = cfg[key];
    }
  }
  if (cfg.assets && typeof cfg.assets === 'object') {
    const nextAssets: Partial<V2BrandAssetsConfig> = {};
    for (const key of SITE_IDENTITY_ASSET_KEYS) {
      if (key in cfg.assets && cfg.assets[key] !== undefined) {
        nextAssets[key] = cfg.assets[key];
      }
    }
    for (const rawKey of options?.touchedBannerKeys || []) {
      if (IDENTITY_BANNER_SET.has(rawKey) && rawKey in cfg.assets) {
        const bannerKey = rawKey as SiteIdentityBannerKey;
        if (cfg.assets[bannerKey] !== undefined) {
          nextAssets[bannerKey] = cfg.assets[bannerKey];
        }
      }
    }
    if (Object.keys(nextAssets).length > 0) {
      patch.assets = nextAssets as V2BrandAssetsConfig;
    }
  }
  return patch;
}

/**
 * Safely applies only allowlisted Site Identity keys and identity asset slots
 * (plus any explicitly provided page banner keys) onto a base config,
 * leaving every unrelated field untouched.
 */
export function applySiteIdentityPatch(
  base: V2SiteConfig,
  patch?: Partial<V2SiteConfig> | null
): V2SiteConfig {
  if (!patch || typeof patch !== 'object') return base;
  const next: V2SiteConfig = {
    ...base,
    assets: { ...base.assets },
  };
  for (const key of SITE_IDENTITY_SCALAR_KEYS) {
    if (key in patch && patch[key] !== undefined) {
      (next as unknown as Record<string, unknown>)[key] = patch[key];
    }
  }
  if (patch.assets && typeof patch.assets === 'object') {
    for (const [key, value] of Object.entries(patch.assets)) {
      if (value === undefined) continue;
      if (IDENTITY_ASSET_SET.has(key) || IDENTITY_BANNER_SET.has(key)) {
        (next.assets as unknown as Record<string, unknown>)[key] = value;
      }
    }
  }
  return next;
}
