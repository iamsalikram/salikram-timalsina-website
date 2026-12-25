// Canonical Salikram asset pack manifest mapping, path-safety validation,
// binary magic-byte checks, and draft staging / undo helpers.
// Note: Binary originals are NOT bundled into production builds or committed to Git.
// Keep existing production-safe assets until approved replacements are imported via the CMS.

import type { V2BrandAssetsConfig, V2SiteConfig } from './v2Types';

export interface SalikramBrandEntry {
  slotKey:
    | keyof V2BrandAssetsConfig
    | 'loginLogo'
    | 'appIcon';
  label: string;
  relativePath: string;
  url: string;
  recommendedSize: string;
  targetDescription: string;
}

export interface SalikramPhotoEntry {
  id: number;
  slot: string;
  relativePath: string;
  url: string;
  alt: string;
  size: string;
  location?: string;
  caption?: string;
  collection: string;
  destinationAssetKey?: keyof V2BrandAssetsConfig;
  destinationSection?:
    | 'welcome_desktop'
    | 'welcome_mobile'
    | 'welcome_portrait'
    | 'about_main'
    | 'about_journey'
    | 'about_interests'
    | 'about_banner'
    | 'login_desktop'
    | 'login_mobile'
    | 'newsletter'
    | 'editorial_optional'
    | 'articles_fallback';
  isOptionalEditorial?: boolean;
}

export interface SalikramFilmEntry {
  id: number;
  title: string;
  relativePath: string;
  url: string;
  posterRelativePath: string;
  posterUrl: string;
  seconds: number;
  muted: boolean;
  orientation: 'landscape' | 'vertical';
  collection: 'videos';
}

export interface SalikramManifestMetadataOverride {
  alt?: string;
  caption?: string;
  location?: string;
  focalX?: number;
  focalY?: number;
}

export const SALIKRAM_PORTRAIT_SOURCE_MASTER = {
  relativePath: 'brand/portrait-source.webp',
  url: '/salikram/brand/portrait-source.webp',
  note: 'Master portrait for recropping only. Never assign directly as a public logo or page slot.',
} as const;

export const SALIKRAM_MISSING_OPTIONAL_FILES = [
  {
    relativePath: 'brand/favicon.ico',
    reason: 'Optional legacy .ico fallback for older browsers (PNG favicon.png is mapped).',
  },
] as const;

export const SALIKRAM_OPTIONAL_BRAND_ENTRIES: readonly SalikramBrandEntry[] = [
  {
    slotKey: 'faviconIcoUrl',
    label: 'Legacy Favicon (.ico)',
    relativePath: 'brand/favicon.ico',
    url: '/salikram/brand/favicon.ico',
    recommendedSize: 'Multi-size ICO',
    targetDescription: 'Optional legacy .ico fallback for older browsers',
  },
] as const;

export const SALIKRAM_BRAND_MANIFEST: readonly SalikramBrandEntry[] = [
  { slotKey: 'primaryLogoUrl', label: 'Primary Brand Portrait', relativePath: 'brand/portrait.png', url: '/salikram/brand/portrait.png', recommendedSize: '512×512 PNG', targetDescription: 'Default circular portrait logo inherited sitewide' },
  { slotKey: 'logoLightUrl', label: 'Header Portrait (Light)', relativePath: 'brand/portrait.png', url: '/salikram/brand/portrait.png', recommendedSize: '512×512 PNG', targetDescription: 'Header circular mark (42px desktop)' },
  { slotKey: 'logoDarkUrl', label: 'Header Portrait (Dark)', relativePath: 'brand/portrait.png', url: '/salikram/brand/portrait.png', recommendedSize: '512×512 PNG', targetDescription: 'Header circular mark in dark theme' },
  { slotKey: 'welcomeLogoUrl', label: 'Welcome Portrait Logo', relativePath: 'brand/portrait.png', url: '/salikram/brand/portrait.png', recommendedSize: '512×512 PNG', targetDescription: 'Welcome screen circular mark (52px)' },
  { slotKey: 'footerLogoUrl', label: 'Footer Portrait Logo', relativePath: 'brand/portrait.png', url: '/salikram/brand/portrait.png', recommendedSize: '512×512 PNG', targetDescription: 'Footer circular brand mark' },
  { slotKey: 'mobileLogoUrl', label: 'Mobile Portrait Logo', relativePath: 'brand/mobile.png', url: '/salikram/brand/mobile.png', recommendedSize: '192×192 PNG', targetDescription: 'Mobile header circular mark (36px)' },
  { slotKey: 'adminLogoUrl', label: 'CMS Sidebar Portrait', relativePath: 'brand/admin.png', url: '/salikram/brand/admin.png', recommendedSize: '192×192 PNG', targetDescription: 'CMS sidebar brand mark (32px)' },
  { slotKey: 'adminAvatar', label: 'Admin Profile Avatar', relativePath: 'brand/admin.png', url: '/salikram/brand/admin.png', recommendedSize: '192×192 PNG', targetDescription: 'CMS top-bar owner avatar' },
  { slotKey: 'loginLogo', label: 'Admin Login Portrait', relativePath: 'brand/admin.png', url: '/salikram/brand/admin.png', recommendedSize: '192×192 PNG', targetDescription: 'Native owner sign-in page mark' },
  { slotKey: 'authorAvatar', label: 'Author Byline Avatar', relativePath: 'brand/author.png', url: '/salikram/brand/author.png', recommendedSize: '256×256 PNG', targetDescription: 'Article author portrait' },
  { slotKey: 'emailLogoUrl', label: 'Email Brand Portrait', relativePath: 'brand/email.png', url: '/salikram/brand/email.png', recommendedSize: '132×132 PNG', targetDescription: 'Public HTTPS transactional email logo (44×44)' },
  { slotKey: 'faviconUrl', label: 'Favicon', relativePath: 'brand/favicon.png', url: '/salikram/brand/favicon.png', recommendedSize: '64×64 PNG', targetDescription: 'Browser tab icon' },
  { slotKey: 'browserIconUrl', label: 'Browser Icon', relativePath: 'brand/browser.png', url: '/salikram/brand/browser.png', recommendedSize: '192×192 PNG', targetDescription: 'High-resolution browser icon' },
  { slotKey: 'appleTouchIconUrl', label: 'Apple Touch Icon', relativePath: 'brand/apple.png', url: '/salikram/brand/apple.png', recommendedSize: '180×180 PNG', targetDescription: 'iOS home screen icon' },
  { slotKey: 'appIcon', label: 'App Icon', relativePath: 'brand/app.png', url: '/salikram/brand/app.png', recommendedSize: '512×512 PNG', targetDescription: 'Web app manifest / launcher icon' },
] as const;

export const SALIKRAM_PHOTO_MANIFEST: readonly SalikramPhotoEntry[] = [
  { id: 33, slot: 'Welcome desktop', relativePath: 'photos/welcome-ridges.webp', url: '/salikram/photos/welcome-ridges.webp', alt: 'Layered blue ridges and a glowing horizon during the school visit to Kalinchok', size: '1600x900', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'welcome', destinationAssetKey: 'welcomeBackdrop', destinationSection: 'welcome_desktop' },
  { id: 31, slot: 'Welcome mobile', relativePath: 'photos/welcome-overlook.webp', url: '/salikram/photos/welcome-overlook.webp', alt: 'A figure looks across a sunlit ridge', size: '900x1600', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'welcome', destinationSection: 'welcome_mobile' },
  { id: 54, slot: 'Welcome optional portrait', relativePath: 'photos/grey-coat.webp', url: '/salikram/photos/grey-coat.webp', alt: 'Salikram Timalsina wearing a grey coat against misty hills', size: '960x1200', collection: 'welcome', destinationSection: 'welcome_portrait', isOptionalEditorial: true },
  { id: 82, slot: 'Home hero', relativePath: 'photos/snowy-valley.webp', url: '/salikram/photos/snowy-valley.webp', alt: 'Sunlight over a snow-covered valley', size: '1920x1080', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020', collection: 'backgrounds', destinationAssetKey: 'homepageHero' },
  { id: 45, slot: 'About main', relativePath: 'photos/garden-bench.webp', url: '/salikram/photos/garden-bench.webp', alt: 'Seated on an orange bench among trees', size: '1440x1080', collection: 'personal', destinationSection: 'about_main' },
  { id: 127, slot: 'Home portrait', relativePath: 'photos/navy-portrait.webp', url: '/salikram/photos/navy-portrait.webp', alt: 'A thoughtful portrait in navy', size: '900x1100', collection: 'personal', destinationAssetKey: 'homepagePortrait' },
  { id: 49, slot: 'Contact portrait', relativePath: 'photos/garden-smile.webp', url: '/salikram/photos/garden-smile.webp', alt: 'Smiling beneath leafy branches', size: '800x1000', collection: 'personal', destinationAssetKey: 'contactPhoto' },
  { id: 76, slot: 'About journey', relativePath: 'photos/nepal-flag.webp', url: '/salikram/photos/nepal-flag.webp', alt: 'Holding Nepal’s flag against snowy peaks', size: '1440x810', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020', collection: 'personal', destinationSection: 'about_journey' },
  { id: 14, slot: 'About interests', relativePath: 'photos/football.webp', url: '/salikram/photos/football.webp', alt: 'Balancing a football on the court', size: '750x1000', collection: 'personal', destinationSection: 'about_interests' },
  { id: 32, slot: 'Literature', relativePath: 'photos/last-light.webp', url: '/salikram/photos/last-light.webp', alt: 'A thin line of gold over the valley', size: '1600x534', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'literature', destinationAssetKey: 'literatureBanner' },
  { id: 119, slot: 'Travel', relativePath: 'photos/mountain-trail.webp', url: '/salikram/photos/mountain-trail.webp', alt: 'A ridge beneath a distant mountain range', size: '1920x640', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'travel', destinationAssetKey: 'travelBanner' },
  { id: 11, slot: 'Photography', relativePath: 'photos/blue-peaks.webp', url: '/salikram/photos/blue-peaks.webp', alt: 'Clouds drifting past a snow-covered peak', size: '1920x640', collection: 'photography', destinationAssetKey: 'photographyBanner' },
  { id: 136, slot: 'Videos', relativePath: 'photos/cloud-sea.webp', url: '/salikram/photos/cloud-sea.webp', alt: 'A blanket of clouds between hills', size: '1920x640', collection: 'videos', destinationAssetKey: 'videosBanner' },
  { id: 129, slot: 'Learning resources', relativePath: 'photos/hillside.webp', url: '/salikram/photos/hillside.webp', alt: 'Hillside houses below rising clouds', size: '1920x640', collection: 'education', destinationAssetKey: 'resourcesBanner' },
  { id: 101, slot: 'Downloads', relativePath: 'photos/quiet-valley.webp', url: '/salikram/photos/quiet-valley.webp', alt: 'Treetops above a pale mist', size: '1920x640', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'documents', destinationAssetKey: 'downloadsBanner' },
  { id: 24, slot: 'Social wall', relativePath: 'photos/city-sky.webp', url: '/salikram/photos/city-sky.webp', alt: 'A city under a wide patterned sky', size: '1920x640', collection: 'backgrounds', destinationAssetKey: 'socialBanner' },
  { id: 134, slot: 'Life lately', relativePath: 'photos/green-ridges.webp', url: '/salikram/photos/green-ridges.webp', alt: 'Sunshine across green ridges', size: '1920x640', collection: 'personal', destinationAssetKey: 'lifeLatelyBanner' },
  { id: 116, slot: 'Contact banner', relativePath: 'photos/bell.webp', url: '/salikram/photos/bell.webp', alt: 'A hanging bell with mountains beyond', size: '1920x640', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'backgrounds', destinationAssetKey: 'contactBanner' },
  { id: 89, slot: 'About banner', relativePath: 'photos/low-clouds.webp', url: '/salikram/photos/low-clouds.webp', alt: 'Clouds floating over a green valley', size: '1920x640', collection: 'backgrounds', destinationSection: 'about_banner' },
  { id: 96, slot: 'Articles fallback', relativePath: 'photos/temple.webp', url: '/salikram/photos/temple.webp', alt: 'A temple against a blue sky', size: '1600x900', caption: 'Temple', collection: 'articles', destinationAssetKey: 'articlesFallbackUrl', destinationSection: 'articles_fallback' },
  { id: 120, slot: 'Footer', relativePath: 'photos/ridge-path.webp', url: '/salikram/photos/ridge-path.webp', alt: 'A path along the crest of a ridge', size: '1920x420', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'backgrounds', destinationAssetKey: 'valleyFooterStrip' },
  { id: 73, slot: 'Admin background', relativePath: 'photos/snow-shadow.webp', url: '/salikram/photos/snow-shadow.webp', alt: 'A mountain valley in shadow', size: '1920x1080', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020', collection: 'branding', destinationAssetKey: 'loginBackgroundDesktopUrl', destinationSection: 'login_desktop' },
  { id: 167, slot: 'Admin mobile', relativePath: 'photos/tree-sky.webp', url: '/salikram/photos/tree-sky.webp', alt: 'Dark trees framing snowy peaks', size: '900x1600', collection: 'branding', destinationAssetKey: 'loginBackgroundMobileUrl', destinationSection: 'login_mobile' },
  { id: 135, slot: 'Newsletter', relativePath: 'photos/misty-village.webp', url: '/salikram/photos/misty-village.webp', alt: 'Mist rolling across a hillside settlement', size: '1920x640', collection: 'email', destinationAssetKey: 'newsletterBanner', destinationSection: 'newsletter' },
  { id: 158, slot: 'Travel feature', relativePath: 'photos/paddle.webp', url: '/salikram/photos/paddle.webp', alt: 'Paddling on a lake', size: '640x480', caption: 'Lake', collection: 'travel', destinationAssetKey: 'travelLakePhotoUrl', destinationSection: 'editorial_optional' },
  { id: 30, slot: 'Travel gallery', relativePath: 'photos/cliff-walk.webp', url: '/salikram/photos/cliff-walk.webp', alt: 'Late light on a rocky slope', size: '900x1200', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'travel', destinationAssetKey: 'travelCliffPhotoUrl', destinationSection: 'editorial_optional' },
  { id: 118, slot: 'Culture gallery', relativePath: 'photos/bronze-bell.webp', url: '/salikram/photos/bronze-bell.webp', alt: 'A bell suspended against distant hills', size: '1440x810', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'photography', destinationAssetKey: 'cultureGalleryPhotoUrl', destinationSection: 'editorial_optional' },
  { id: 72, slot: 'Landscape gallery', relativePath: 'photos/snow-line.webp', url: '/salikram/photos/snow-line.webp', alt: 'Snow and clouds above a wooded valley', size: '1440x960', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020', collection: 'photography', destinationAssetKey: 'mountainGalleryPhotoUrl', destinationSection: 'editorial_optional' },
  { id: 86, slot: 'Personal space', relativePath: 'photos/puppy.webp', url: '/salikram/photos/puppy.webp', alt: 'A puppy held against the blue sky', size: '800x1000', collection: 'personal', destinationAssetKey: 'personalSpacePhotoUrl', destinationSection: 'editorial_optional' },
  { id: 23, slot: 'Personal gallery', relativePath: 'photos/steps.webp', url: '/salikram/photos/steps.webp', alt: 'Steps up a grassy slope beneath scattered clouds', size: '900x1200', collection: 'personal', destinationAssetKey: 'aboutStepsPhotoUrl', destinationSection: 'editorial_optional' },
  { id: 144, slot: 'Literature portrait', relativePath: 'photos/winter-chair.webp', url: '/salikram/photos/winter-chair.webp', alt: 'A seated portrait in a patterned sweater', size: '900x1200', collection: 'literature', destinationAssetKey: 'literaturePortraitUrl', destinationSection: 'editorial_optional' },
  { id: 171, slot: 'Travel strip', relativePath: 'photos/panorama.webp', url: '/salikram/photos/panorama.webp', alt: 'Warm light sweeping over a rocky ridge', size: '1269x276', collection: 'travel', destinationAssetKey: 'travelPanoramaUrl', destinationSection: 'editorial_optional' },
  { id: 33, slot: 'Social sharing', relativePath: 'photos/share.webp', url: '/salikram/photos/share.webp', alt: 'Layered blue ridges and a glowing horizon during the school visit to Kalinchok', size: '1200x630', location: 'Kalinchok', caption: 'School visit to Kalinchok, 17–18 January 2026', collection: 'branding', destinationAssetKey: 'socialShareImageUrl' },
] as const;

export const SALIKRAM_FILM_MANIFEST: readonly SalikramFilmEntry[] = [
  { id: 163, title: 'Mist between ridges', relativePath: 'films/valley-mist.mp4', url: '/salikram/films/valley-mist.mp4', posterRelativePath: 'films/valley-mist.webp', posterUrl: '/salikram/films/valley-mist.webp', seconds: 12, muted: true, orientation: 'landscape', collection: 'videos' },
  { id: 164, title: 'A trail into the clouds', relativePath: 'films/cloud-trail.mp4', url: '/salikram/films/cloud-trail.mp4', posterRelativePath: 'films/cloud-trail.webp', posterUrl: '/salikram/films/cloud-trail.webp', seconds: 12, muted: true, orientation: 'vertical', collection: 'videos' },
  { id: 165, title: 'Houses on a green hillside', relativePath: 'films/hillside-homes.mp4', url: '/salikram/films/hillside-homes.mp4', posterRelativePath: 'films/hillside-homes.webp', posterUrl: '/salikram/films/hillside-homes.webp', seconds: 12, muted: true, orientation: 'landscape', collection: 'videos' },
  { id: 166, title: 'Above the clouds', relativePath: 'films/above-the-clouds.mp4', url: '/salikram/films/above-the-clouds.mp4', posterRelativePath: 'films/above-the-clouds.webp', posterUrl: '/salikram/films/above-the-clouds.webp', seconds: 12, muted: true, orientation: 'landscape', collection: 'videos' },
] as const;

const KNOWN_PLACEHOLDER_PATTERNS = [
  '/assets/extracted/',
  '/assets/v2/',
  '/salikram/',
];

export function isEmptyOrPlaceholderAssetUrl(url?: string | null): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return true;
  return KNOWN_PLACEHOLDER_PATTERNS.some((prefix) => trimmed.startsWith(prefix));
}

/**
 * Normalizes a relative path supplied by the folder picker / importer and rejects
 * path traversal, absolute paths, drive letters, null bytes, and suspicious characters.
 */
export function normalizeSalikramRelativePath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  if (rawPath.includes('\0')) return null;
  let cleaned = rawPath.replace(/\\/g, '/').trim();
  if (!cleaned || cleaned.length > 260) return null;
  if (cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned)) return null;

  const segments = cleaned.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || !/^[a-zA-Z0-9._-]+$/.test(seg)) {
      return null;
    }
  }

  // Strip optional leading folder name such as "salikram/" or "public/salikram/"
  if (segments.length >= 3 && segments[0].toLowerCase() === 'public' && segments[1].toLowerCase() === 'salikram') {
    cleaned = segments.slice(2).join('/');
  } else if (segments.length >= 2 && segments[0].toLowerCase() === 'salikram') {
    cleaned = segments.slice(1).join('/');
  } else {
    cleaned = segments.join('/');
  }

  // Only allow safe manifest directories
  if (!/^(brand|photos|films)\/[a-zA-Z0-9._-]+\.(png|webp|jpg|jpeg|ico|mp4)$/i.test(cleaned)) {
    return null;
  }
  return cleaned.toLowerCase();
}

export function resolveManifestTarget(relativePath: string):
  | { kind: 'brand'; fileName: string; collection: string; label: string; alt: string; recommendedSize: string; entries: SalikramBrandEntry[]; isMaster?: boolean }
  | { kind: 'photo'; fileName: string; collection: string; label: string; alt: string; recommendedSize: string; entry: SalikramPhotoEntry }
  | { kind: 'film'; fileName: string; collection: string; label: string; alt: string; recommendedSize: string; entry: SalikramFilmEntry }
  | { kind: 'film_poster'; fileName: string; collection: string; label: string; alt: string; recommendedSize: string; entry: SalikramFilmEntry }
  | null {
  const norm = normalizeSalikramRelativePath(relativePath);
  if (!norm) return null;
  const fileName = norm.split('/').pop() || norm;

  if (norm === SALIKRAM_PORTRAIT_SOURCE_MASTER.relativePath) {
    return {
      kind: 'brand',
      fileName,
      collection: 'branding',
      label: 'Portrait Source Master (Recrop Only)',
      alt: 'Salikram Timalsina master portrait',
      recommendedSize: 'Master source',
      entries: [],
      isMaster: true,
    };
  }

  const brandMatches = SALIKRAM_BRAND_MANIFEST.filter((b) => b.relativePath.toLowerCase() === norm);
  if (brandMatches.length > 0) {
    return {
      kind: 'brand',
      fileName,
      collection: 'branding',
      label: brandMatches.map((b) => b.label).join(' · '),
      alt: 'Salikram Timalsina',
      recommendedSize: brandMatches[0].recommendedSize,
      entries: brandMatches,
    };
  }

  const optionalBrandMatches = SALIKRAM_OPTIONAL_BRAND_ENTRIES.filter((b) => b.relativePath.toLowerCase() === norm);
  if (optionalBrandMatches.length > 0) {
    return {
      kind: 'brand',
      fileName,
      collection: 'branding',
      label: optionalBrandMatches.map((b) => b.label).join(' · '),
      alt: 'Salikram Timalsina',
      recommendedSize: optionalBrandMatches[0].recommendedSize,
      entries: optionalBrandMatches,
    };
  }

  const photo = SALIKRAM_PHOTO_MANIFEST.find((p) => p.relativePath.toLowerCase() === norm);
  if (photo) {
    return {
      kind: 'photo',
      fileName,
      collection: photo.collection,
      label: photo.slot,
      alt: photo.alt,
      recommendedSize: photo.size,
      entry: photo,
    };
  }

  const film = SALIKRAM_FILM_MANIFEST.find((f) => f.relativePath.toLowerCase() === norm);
  if (film) {
    return {
      kind: 'film',
      fileName,
      collection: 'videos',
      label: `${film.title} (${film.orientation})`,
      alt: film.title,
      recommendedSize: `${film.seconds}s MP4`,
      entry: film,
    };
  }

  const poster = SALIKRAM_FILM_MANIFEST.find((f) => f.posterRelativePath.toLowerCase() === norm);
  if (poster) {
    return {
      kind: 'film_poster',
      fileName,
      collection: 'videos',
      label: `${poster.title} (Poster)`,
      alt: poster.title,
      recommendedSize: poster.orientation === 'vertical' ? 'Vertical poster' : 'Landscape poster',
      entry: poster,
    };
  }

  return null;
}

export const ALLOWED_BULK_IMPORT_MIMES = [
  'image/png',
  'image/webp',
  'image/jpeg',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'video/mp4',
] as const;

export function detectMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (!bytes || bytes.length < 4) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF87a / GIF89a
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // ICO: 00 00 01 00
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return 'image/x-icon';
  }
  // MP4: ....ftyp
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return 'video/mp4';
  }
  // PDF: %PDF-
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return 'application/pdf';
  }
  return null;
}

export function validateMediaFileSignature(bytes: Uint8Array, claimedMimeType: string, fileName: string): {
  ok: boolean;
  detectedMime?: string;
  error?: string;
} {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const detected = detectMimeFromMagicBytes(bytes);
  if (!detected) {
    return { ok: false, error: 'File content signature could not be verified as a supported media format.' };
  }
  const normalizedClaim = (claimedMimeType || '').toLowerCase();
  const compatible =
    detected === normalizedClaim ||
    (detected === 'image/x-icon' && (normalizedClaim === 'image/vnd.microsoft.icon' || ext === 'ico')) ||
    (detected === 'image/jpeg' && (ext === 'jpg' || ext === 'jpeg')) ||
    (detected === 'image/png' && ext === 'png') ||
    (detected === 'image/webp' && ext === 'webp') ||
    (detected === 'image/gif' && ext === 'gif') ||
    (detected === 'video/mp4' && ext === 'mp4') ||
    (detected === 'application/pdf' && ext === 'pdf');

  if (!compatible) {
    return { ok: false, error: `File signature (${detected}) does not match declared file type (${ext || claimedMimeType}).` };
  }
  return { ok: true, detectedMime: detected };
}

export function getExpectedManifestPaths(): string[] {
  const unique = new Set<string>();
  for (const b of SALIKRAM_BRAND_MANIFEST) unique.add(b.relativePath);
  for (const p of SALIKRAM_PHOTO_MANIFEST) unique.add(p.relativePath);
  for (const f of SALIKRAM_FILM_MANIFEST) {
    unique.add(f.relativePath);
    unique.add(f.posterRelativePath);
  }
  unique.add(SALIKRAM_PORTRAIT_SOURCE_MASTER.relativePath);
  return Array.from(unique);
}

export interface ManifestJsonValidationResult {
  ok: boolean;
  brandCount: number;
  photoCount: number;
  filmCount: number;
  portraitSource: string | null;
  errors: string[];
  warnings: string[];
  overridesByPath: Record<string, SalikramManifestMetadataOverride>;
}

/**
 * Parses and validates a user-supplied `salikram/manifest.json` file against safe
 * path rules and expected manifest structure without trusting arbitrary paths.
 */
export function parseAndValidateManifestJson(raw: unknown): ManifestJsonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const overridesByPath: Record<string, SalikramManifestMetadataOverride> = {};

  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        brandCount: 0,
        photoCount: 0,
        filmCount: 0,
        portraitSource: null,
        errors: ['manifest.json is not valid JSON.'],
        warnings: [],
        overridesByPath: {},
      };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {
      ok: false,
      brandCount: 0,
      photoCount: 0,
      filmCount: 0,
      portraitSource: null,
      errors: ['manifest.json root must be an object.'],
      warnings: [],
      overridesByPath: {},
    };
  }

  const root = obj as Record<string, unknown>;
  let brandCount = 0;
  let photoCount = 0;
  let filmCount = 0;
  let portraitSource: string | null = null;

  if (root.brand && typeof root.brand === 'object' && !Array.isArray(root.brand)) {
    for (const [k, v] of Object.entries(root.brand as Record<string, unknown>)) {
      if (typeof v !== 'string') {
        warnings.push(`brand.${k} is not a string path.`);
        continue;
      }
      const norm = normalizeSalikramRelativePath(v.replace(/^\/salikram\//i, 'salikram/'));
      if (!norm) {
        errors.push(`Invalid brand path for "${k}": ${v}`);
      } else {
        brandCount += 1;
      }
    }
  } else {
    warnings.push('manifest.json is missing a "brand" object.');
  }

  if (Array.isArray(root.photos)) {
    for (const entry of root.photos) {
      if (!entry || typeof entry !== 'object') {
        warnings.push('Skipped non-object entry in photos[].');
        continue;
      }
      const p = entry as Record<string, unknown>;
      const rawUrl = typeof p.url === 'string' ? p.url : typeof p.relativePath === 'string' ? p.relativePath : '';
      const norm = normalizeSalikramRelativePath(rawUrl.replace(/^\/salikram\//i, 'salikram/'));
      if (!norm) {
        errors.push(`Invalid photo path in manifest.json: ${rawUrl || '(empty)'}`);
        continue;
      }
      photoCount += 1;
      const meta: SalikramManifestMetadataOverride = {};
      if (typeof p.alt === 'string' && p.alt.trim()) meta.alt = p.alt.trim();
      if (typeof p.caption === 'string' && p.caption.trim()) meta.caption = p.caption.trim();
      if (typeof p.location === 'string' && p.location.trim()) meta.location = p.location.trim();
      if (Object.keys(meta).length > 0) overridesByPath[norm] = meta;
    }
  } else {
    warnings.push('manifest.json is missing a "photos" array.');
  }

  if (Array.isArray(root.films)) {
    for (const entry of root.films) {
      if (!entry || typeof entry !== 'object') {
        warnings.push('Skipped non-object entry in films[].');
        continue;
      }
      const f = entry as Record<string, unknown>;
      const rawUrl = typeof f.url === 'string' ? f.url : '';
      const norm = normalizeSalikramRelativePath(rawUrl.replace(/^\/salikram\//i, 'salikram/'));
      if (!norm) {
        errors.push(`Invalid film path in manifest.json: ${rawUrl || '(empty)'}`);
        continue;
      }
      filmCount += 1;
      if (typeof f.poster === 'string' && f.poster.trim()) {
        const posterNorm = normalizeSalikramRelativePath(f.poster.replace(/^\/salikram\//i, 'salikram/'));
        if (!posterNorm) warnings.push(`Invalid poster path for film ${norm}: ${f.poster}`);
      }
    }
  } else {
    warnings.push('manifest.json is missing a "films" array.');
  }

  if (typeof root.portraitSource === 'string' && root.portraitSource.trim()) {
    const norm = normalizeSalikramRelativePath(root.portraitSource.replace(/^\/salikram\//i, 'salikram/'));
    if (!norm) {
      errors.push(`Invalid portraitSource path: ${root.portraitSource}`);
    } else {
      portraitSource = norm;
    }
  }

  return {
    ok: errors.length === 0,
    brandCount,
    photoCount,
    filmCount,
    portraitSource,
    errors,
    warnings,
    overridesByPath,
  };
}

export interface StagedAssetAssignment {
  relativePath: string;
  mediaUrl: string;
  mediaId?: string;
  forceOverwrite?: boolean;
  metadata?: SalikramManifestMetadataOverride;
}

export interface ManifestDraftStageResult {
  nextDraft: V2SiteConfig;
  previousSnapshot: V2SiteConfig;
  appliedSlots: Array<{ slot: string; relativePath: string; previousUrl: string; nextUrl: string }>;
  skippedSlots: Array<{ slot: string; relativePath: string; reason: string }>;
  unassignedOptional: Array<{ slot: string; relativePath: string; reason: string }>;
  loginAppearancePatch: {
    logoUrl?: string;
    desktopBackgroundUrl?: string;
    mobileBackgroundUrl?: string;
  };
  filmDrafts: Array<{
    id: number;
    title: string;
    sourceUrl: string;
    thumbnailUrl: string;
    duration: string;
    orientation: 'landscape' | 'vertical';
  }>;
}

/**
 * Stages imported Salikram asset assignments strictly onto a DRAFT V2SiteConfig.
 * - Never publishes automatically.
 * - Only fills empty or known placeholder slots unless `forceOverwrite` is true.
 * - Preserves a deep clone of `previousSnapshot` so the owner can undo cleanly.
 * - Separates preserved existing custom assets from unassigned optional media.
 */
export function buildDraftPatchFromManifestAssignments(
  currentDraft: V2SiteConfig,
  assignments: StagedAssetAssignment[],
  options?: { allowOverwriteExisting?: boolean }
): ManifestDraftStageResult {
  const previousSnapshot: V2SiteConfig = JSON.parse(JSON.stringify(currentDraft));
  const nextDraft: V2SiteConfig = JSON.parse(JSON.stringify(currentDraft));
  nextDraft.imageFraming = nextDraft.imageFraming || {};

  const appliedSlots: ManifestDraftStageResult['appliedSlots'] = [];
  const skippedSlots: ManifestDraftStageResult['skippedSlots'] = [];
  const unassignedOptional: ManifestDraftStageResult['unassignedOptional'] = [];
  const loginAppearancePatch: ManifestDraftStageResult['loginAppearancePatch'] = {};
  const urlByRelative = new Map<string, string>();

  const shouldApply = (currentVal: string | undefined, force?: boolean) =>
    Boolean(force || options?.allowOverwriteExisting || isEmptyOrPlaceholderAssetUrl(currentVal));

  for (const item of assignments) {
    const norm = normalizeSalikramRelativePath(item.relativePath);
    if (!norm || !item.mediaUrl) continue;
    urlByRelative.set(norm, item.mediaUrl);
    const target = resolveManifestTarget(norm);
    if (!target) {
      skippedSlots.push({ slot: norm, relativePath: norm, reason: 'Unrecognized manifest path' });
      continue;
    }

    if (target.kind === 'brand') {
      if (target.isMaster) {
        unassignedOptional.push({
          slot: 'portrait-source',
          relativePath: norm,
          reason: 'Master recrop file only (not auto-assigned)',
        });
        continue;
      }
      for (const entry of target.entries) {
        const assetKey: keyof V2BrandAssetsConfig =
          entry.slotKey === 'loginLogo'
            ? 'loginLogoUrl'
            : entry.slotKey === 'appIcon'
              ? 'appIconUrl'
              : entry.slotKey;
        const prevVal = String(nextDraft.assets[assetKey] || '');
        if (!shouldApply(prevVal, item.forceOverwrite)) {
          skippedSlots.push({ slot: assetKey, relativePath: norm, reason: 'Existing custom asset preserved' });
          continue;
        }
        nextDraft.assets[assetKey] = item.mediaUrl;
        if (entry.slotKey === 'loginLogo') {
          loginAppearancePatch.logoUrl = item.mediaUrl;
        }
        appliedSlots.push({ slot: assetKey, relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
      }
    } else if (target.kind === 'photo') {
      const p = target.entry;
      const applyMeta = (key: string) => {
        const alt = item.metadata?.alt ?? p.alt;
        const caption = item.metadata?.caption ?? p.caption;
        const location = item.metadata?.location ?? p.location;
        nextDraft.imageFraming![key] = {
          ...(nextDraft.imageFraming![key] || {}),
          ...(alt ? { altText: alt } : {}),
          ...(caption ? { caption } : {}),
          ...(location ? { location } : {}),
          ...(item.metadata?.focalX !== undefined ? { focalX: item.metadata.focalX } : {}),
          ...(item.metadata?.focalY !== undefined ? { focalY: item.metadata.focalY } : {}),
        } as V2SiteConfig['imageFraming'] extends Record<string, infer V> | undefined ? V : never;
      };

      if (p.destinationSection === 'welcome_desktop') {
        const prevVal = nextDraft.welcome.backgroundImage;
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.welcome.backgroundImage = item.mediaUrl;
          nextDraft.assets.welcomeBackdrop = item.mediaUrl;
          applyMeta('welcomeBackdrop');
          appliedSlots.push({ slot: 'welcome.backgroundImage', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'welcome.backgroundImage', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'welcome_mobile') {
        const prevVal = nextDraft.welcome.mobileBackgroundImage || '';
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.welcome.mobileBackgroundImage = item.mediaUrl;
          applyMeta('welcomeMobileBackdrop');
          appliedSlots.push({ slot: 'welcome.mobileBackgroundImage', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'welcome.mobileBackgroundImage', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'welcome_portrait') {
        const prevVal = nextDraft.welcome.portraitImage;
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.welcome.portraitImage = item.mediaUrl;
          // Show natural welcome portrait when explicitly overwriting/personalising, preserve explicit setting otherwise
          nextDraft.welcome.showMainPortrait = options?.allowOverwriteExisting
            ? true
            : nextDraft.welcome.showMainPortrait === true;
          applyMeta('welcomePortrait');
          appliedSlots.push({ slot: 'welcome.portraitImage', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'welcome.portraitImage', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'about_main') {
        const prevVal = nextDraft.about.profileImage;
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.about.profileImage = item.mediaUrl;
          applyMeta('aboutProfile');
          appliedSlots.push({ slot: 'about.profileImage', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'about.profileImage', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'about_journey') {
        const prevVal = nextDraft.about.secondaryImage1;
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.about.secondaryImage1 = item.mediaUrl;
          applyMeta('aboutJourney');
          appliedSlots.push({ slot: 'about.secondaryImage1', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'about.secondaryImage1', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'about_interests') {
        const prevVal = nextDraft.about.secondaryImage2;
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.about.secondaryImage2 = item.mediaUrl;
          applyMeta('aboutInterests');
          appliedSlots.push({ slot: 'about.secondaryImage2', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'about.secondaryImage2', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'about_banner') {
        const prevVal = nextDraft.about.bannerImage;
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.about.bannerImage = item.mediaUrl;
          applyMeta('aboutBanner');
          appliedSlots.push({ slot: 'about.bannerImage', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'about.bannerImage', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'login_desktop') {
        const prevVal = String(nextDraft.assets.loginBackgroundDesktopUrl || '');
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.assets.loginBackgroundDesktopUrl = item.mediaUrl;
          loginAppearancePatch.desktopBackgroundUrl = item.mediaUrl;
          applyMeta('loginBackgroundDesktop');
          appliedSlots.push({ slot: 'assets.loginBackgroundDesktopUrl', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'assets.loginBackgroundDesktopUrl', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'login_mobile') {
        const prevVal = String(nextDraft.assets.loginBackgroundMobileUrl || '');
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.assets.loginBackgroundMobileUrl = item.mediaUrl;
          loginAppearancePatch.mobileBackgroundUrl = item.mediaUrl;
          applyMeta('loginBackgroundMobile');
          appliedSlots.push({ slot: 'assets.loginBackgroundMobileUrl', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'assets.loginBackgroundMobileUrl', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'newsletter') {
        const prevVal = String(nextDraft.assets.newsletterBanner || '');
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.assets.newsletterBanner = item.mediaUrl;
          applyMeta('newsletterBanner');
          appliedSlots.push({ slot: 'assets.newsletterBanner', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'assets.newsletterBanner', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationSection === 'articles_fallback') {
        const prevVal = String(nextDraft.assets.articlesFallbackUrl || '');
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.assets.articlesFallbackUrl = item.mediaUrl;
          applyMeta('articlesFallback');
          appliedSlots.push({ slot: 'assets.articlesFallbackUrl', relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: 'assets.articlesFallbackUrl', relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else if (p.destinationAssetKey) {
        const prevVal = String(nextDraft.assets[p.destinationAssetKey] || '');
        if (shouldApply(prevVal, item.forceOverwrite)) {
          nextDraft.assets[p.destinationAssetKey] = item.mediaUrl;
          applyMeta(p.destinationAssetKey);
          appliedSlots.push({ slot: `assets.${p.destinationAssetKey}`, relativePath: norm, previousUrl: prevVal, nextUrl: item.mediaUrl });
        } else {
          skippedSlots.push({ slot: `assets.${p.destinationAssetKey}`, relativePath: norm, reason: 'Existing custom image preserved' });
        }
      } else {
        unassignedOptional.push({
          slot: p.slot,
          relativePath: norm,
          reason: 'Optional editorial media stored in library (not auto-assigned)',
        });
      }
    }
  }

  const filmDrafts: ManifestDraftStageResult['filmDrafts'] = [];
  for (const film of SALIKRAM_FILM_MANIFEST) {
    const mp4Url = urlByRelative.get(film.relativePath.toLowerCase());
    if (!mp4Url) continue;
    const posterUrl = urlByRelative.get(film.posterRelativePath.toLowerCase()) || '';
    filmDrafts.push({
      id: film.id,
      title: film.title,
      sourceUrl: mp4Url,
      thumbnailUrl: posterUrl,
      duration: `0:${String(film.seconds).padStart(2, '0')}`,
      orientation: film.orientation,
    });
  }

  return {
    nextDraft,
    previousSnapshot,
    appliedSlots,
    skippedSlots,
    unassignedOptional,
    loginAppearancePatch,
    filmDrafts,
  };
}

export const PERSONAL_SITE_IDENTITY_PRESET = {
  personalName: 'Salikram Timalsina',
  personalNameNe: 'सालिकराम तिमल्सिना',
  siteDisplayName: 'Salikram Timalsina — Digital Space',
  tagline: 'Words I write. Places I explore. Moments I capture.',
  introduction: 'Educator, writer, photographer and lifelong learner from Nepal.',
  professionalTitle: 'Educator, Writer & Photographer',
  publicContactEmail: 'info@salikramtimalsina.com.np',
  publicLocation: 'Kathmandu, Nepal',
  defaultLocale: 'en' as const,
  enableNepaliNumerals: true,
};

/**
 * Deterministically maps a hashed development attachment filename inside
 * `public/assets/aistudio/` (e.g. `portrait_b0832c2c.png`,
 * `welcome-ridges_a1700641.webp`, `valley-mist_c21bbea3.mp4`) back to its
 * canonical manifest relative path (`brand/portrait.png`,
 * `photos/welcome-ridges.webp`, `films/valley-mist.mp4`).
 * Design reference screenshots and unrecognized files strictly return null.
 */
export function matchSuppliedHashedFilenameToManifestPath(fileName: string): string | null {
  if (typeof fileName !== 'string') return null;
  const trimmed = fileName.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('\0')) {
    return null;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('sample_') || /^\d{2}-/.test(lower) || lower.startsWith('manifest')) {
    return null;
  }

  const m = trimmed.match(/^([a-z0-9._-]+)_[0-9a-f]{8}(\.(?:png|webp|jpg|jpeg|ico|mp4))$/i);
  const baseName = (m ? `${m[1]}${m[2]}` : trimmed).toLowerCase();

  for (const rel of getExpectedManifestPaths()) {
    if ((rel.split('/').pop() || '').toLowerCase() === baseName) {
      return rel.toLowerCase();
    }
  }
  for (const opt of SALIKRAM_OPTIONAL_BRAND_ENTRIES) {
    if ((opt.relativePath.split('/').pop() || '').toLowerCase() === baseName) {
      return opt.relativePath.toLowerCase();
    }
  }
  return null;
}

