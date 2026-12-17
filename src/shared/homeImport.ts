import {
  DEFAULT_HOME_BLOCKS,
  DEFAULT_HOME_LAYOUT,
  DEFAULT_SITE_SETTINGS,
  SEED_AD_SLOTS,
  SEED_ALBUMS,
  SEED_ANNOUNCEMENTS,
  SEED_ARTICLES,
  SEED_DOCUMENTS,
  SEED_MEDIA,
  SEED_PAGES,
  SEED_PHOTOS,
  SEED_VIDEOS,
} from './defaults';
import { getDefaultMaintenanceConfig } from './maintenance';
import type {
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  CategoryTileItem,
  DocumentRecord,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeBlock,
  HomeLayoutDocument,
  MediaAssetRecord,
  PageRecord,
  SiteSettings,
  VideoRecord,
} from './types';

export type ImportSectionKey =
  // Website Identity
  | 'identity.siteName'
  | 'identity.tagline'
  | 'identity.bio'
  | 'identity.logo'
  | 'identity.heroPortrait'
  | 'identity.heroBackground'
  | 'identity.aboutMe'
  // Homepage Layout & Design
  | 'layout.sectionStructure'
  | 'layout.sectionOrder'
  | 'layout.pairedRows'
  | 'layout.columnProportions'
  | 'layout.backgrounds'
  | 'layout.typography'
  | 'layout.colors'
  | 'layout.responsivePreferences'
  | 'layout.buttons'
  | 'layout.sectionVisibility'
  // Content Collections
  | 'collection.articles'
  | 'collection.categories'
  | 'collection.videos'
  | 'collection.galleryAlbums'
  | 'collection.galleryPhotos'
  | 'collection.documents'
  | 'collection.pages'
  | 'collection.announcements'
  | 'collection.media'
  | 'collection.adSlots';

export type HomeImportMode =
  | 'missing_only'
  | 'draft_only'
  | 'replace_layout'
  | 'restore_original';

export interface ImportOptionGroupItem {
  key: ImportSectionKey;
  label: string;
  description: string;
  group: 'identity' | 'layout' | 'collections';
}

export const HOME_IMPORT_OPTIONS: ImportOptionGroupItem[] = [
  // Identity
  { key: 'identity.siteName', label: 'Site Name', description: 'Salikram Timalsina', group: 'identity' },
  { key: 'identity.tagline', label: 'Tagline / Quote', description: 'Success is a series of small wins.', group: 'identity' },
  { key: 'identity.bio', label: 'Bio / Description', description: 'Personal introduction copy', group: 'identity' },
  { key: 'identity.logo', label: 'ST Logo Mark & Brand Title', description: 'Header & Footer logo mark settings', group: 'identity' },
  { key: 'identity.heroPortrait', label: 'Hero Portrait Image', description: '/assets/extracted/hero_right_scene.png', group: 'identity' },
  { key: 'identity.heroBackground', label: 'Hero Background & Waves', description: 'Mountain SVG waves & backdrop', group: 'identity' },
  { key: 'identity.aboutMe', label: 'About Me Card & Portrait', description: '/assets/extracted/about_portrait.png & bio', group: 'identity' },

  // Layout
  { key: 'layout.sectionStructure', label: 'Homepage Section Structure', description: 'All 18 modular sections & rows', group: 'layout' },
  { key: 'layout.sectionOrder', label: 'Section Order', description: 'Original section sequence (#1–#18)', group: 'layout' },
  { key: 'layout.pairedRows', label: 'Paired Two-Column Rows', description: 'Featured+About, Articles+Videos, Gallery+Docs', group: 'layout' },
  { key: 'layout.columnProportions', label: 'Column Proportions', description: '56% / 44% desktop column ratios', group: 'layout' },
  { key: 'layout.backgrounds', label: 'Section Backgrounds', description: 'Original light & dark card backgrounds', group: 'layout' },
  { key: 'layout.typography', label: 'Typography Settings', description: 'Original font families, sizes & weights', group: 'layout' },
  { key: 'layout.colors', label: 'Brand Colors & Theme Accents', description: 'Primary #0667FD & Accent #38BDF8', group: 'layout' },
  { key: 'layout.responsivePreferences', label: 'Responsive Device Visibility', description: 'Desktop / Tablet / Mobile flags', group: 'layout' },
  { key: 'layout.buttons', label: 'Buttons & CTA Labels', description: 'Hero, About Me, Gallery & Newsletter buttons', group: 'layout' },
  { key: 'layout.sectionVisibility', label: 'Section Visibility Flags', description: 'Active/visible state across homepage blocks', group: 'layout' },

  // Content Collections
  { key: 'collection.articles', label: 'Articles', description: '9 curated articles (counters reset to 0)', group: 'collections' },
  { key: 'collection.categories', label: 'Categories', description: '6 category explorer tiles', group: 'collections' },
  { key: 'collection.videos', label: 'Videos', description: '4 videos with sample embeds flagged for review', group: 'collections' },
  { key: 'collection.galleryAlbums', label: 'Gallery Albums', description: '3 curated photography albums', group: 'collections' },
  { key: 'collection.galleryPhotos', label: 'Gallery Photos', description: '9 Himalayan & nature photographs', group: 'collections' },
  { key: 'collection.documents', label: 'Documents & Resources', description: '3 starter downloadable files (.pdf/.docx/.pptx)', group: 'collections' },
  { key: 'collection.pages', label: 'Supporting Pages', description: 'About, Contact, Privacy Policy, Terms', group: 'collections' },
  { key: 'collection.announcements', label: 'Latest Updates Ticker Items', description: '3 ticker announcements', group: 'collections' },
  { key: 'collection.media', label: 'Media Library Assets', description: 'Registers extracted site images without duplicates', group: 'collections' },
  { key: 'collection.adSlots', label: 'Advertisement Slots', description: '7 neutral ad slot definitions (0 impressions)', group: 'collections' },
];

export const ALL_IMPORT_SECTION_KEYS: ImportSectionKey[] = HOME_IMPORT_OPTIONS.map((o) => o.key);

export const DEFAULT_MISSING_CONTENT_KEYS: ImportSectionKey[] = [
  'identity.siteName',
  'identity.tagline',
  'identity.bio',
  'identity.heroPortrait',
  'identity.aboutMe',
  'collection.articles',
  'collection.categories',
  'collection.videos',
  'collection.galleryAlbums',
  'collection.galleryPhotos',
  'collection.documents',
  'collection.pages',
  'collection.announcements',
  'collection.media',
  'collection.adSlots',
];

export interface HomeTemplateMeta {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  version: string;
  updatedAt: string;
  previewHeroImage: string;
  counts: {
    sections: number;
    articles: number;
    categories: number;
    videos: number;
    albums: number;
    photos: number;
    documents: number;
    pages: number;
    announcements: number;
    media: number;
    adSlots: number;
  };
}

export interface TemplateValidationIssue {
  id: string;
  severity: 'info' | 'warning' | 'error';
  category: 'layout' | 'media' | 'documents' | 'videos' | 'content' | 'security';
  title: string;
  detail: string;
  targetModule?: string;
}

export type MediaStorageStatus = 'r2_verified' | 'static_bundle_only' | 'missing';

export interface MediaAssetValidationItem {
  url: string;
  fileName: string;
  format: string;
  formatValid: boolean;
  existsInStaticAssets: boolean;
  existsInR2: boolean;
  storageStatus: MediaStorageStatus;
  registeredInMediaLibrary: boolean;
}

export interface VideoValidationItem {
  id: string;
  title: string;
  sourceType: string;
  sourceUrl: string;
  thumbnailUrl: string;
  thumbnailValid: boolean;
  sourceUrlValid: boolean;
  isSampleExternalUrl: boolean;
  requiresOwnerReview: boolean;
}

export interface TemplateValidationReport {
  templateId: string;
  valid: boolean;
  checkedAt: string;
  errors: TemplateValidationIssue[];
  warnings: TemplateValidationIssue[];
  notices: TemplateValidationIssue[];
  assetsSummary: {
    totalExtractedAssets: number;
    registeredInSeedMedia: number;
    missingMediaRegistrations: string[];
    r2VerifiedCount: number;
    staticOnlyCount: number;
    missingCount: number;
    mediaAssets: MediaAssetValidationItem[];
    documentFiles: Array<{
      id: string;
      fileName: string;
      fileType: string;
      fileUrl: string;
      formatValid: boolean;
      existsOnDisk: boolean;
      existsInR2: boolean;
      storageStatus: MediaStorageStatus;
      isSampleStarterFile: boolean;
      requiresOwnerReplacement: boolean;
    }>;
    externalSampleVideos: VideoValidationItem[];
  };
}

export interface CollectionComparisonRow {
  key: ImportSectionKey;
  label: string;
  group: 'identity' | 'layout' | 'collections';
  liveCount: number;
  templateCount: number;
  newCount: number;
  matchingCount: number;
  conflictingCount: number;
  selected: boolean;
  plannedAction: 'Create Missing' | 'Update Selected' | 'Stage as Draft' | 'Merge Safe' | 'Preserve Live' | 'No Changes Needed';
  notes: string;
}

export interface ImportComparisonReport {
  templateId: string;
  mode: HomeImportMode;
  generatedAt: string;
  liveSummary: {
    publishedVersion: number;
    draftVersion: number;
    siteName: string;
    totalLiveBlocks: number;
    totalLiveRecords: number;
  };
  templateSummary: {
    totalTemplateBlocks: number;
    totalTemplateRecords: number;
  };
  rows: CollectionComparisonRow[];
  validation: TemplateValidationReport;
  missingMediaAssets: MediaAssetRecord[];
  safetyNotes: string[];
}

export interface HomeImportExecuteRequest {
  templateId: string;
  mode: HomeImportMode;
  selectedKeys: ImportSectionKey[];
  importAsDraftOnly?: boolean;
  note?: string;
}

export type HomeImportStageKey =
  | 'preparing'
  | 'validating'
  | 'creating_backup'
  | 'importing_settings'
  | 'importing_articles'
  | 'importing_pages'
  | 'importing_videos'
  | 'importing_gallery_albums'
  | 'importing_photographs'
  | 'importing_documents'
  | 'importing_announcements'
  | 'importing_ad_slots'
  | 'finalizing_homepage'
  | 'completed';

export const HOME_IMPORT_STAGE_DEFINITIONS: Array<{
  key: HomeImportStageKey;
  label: string;
}> = [
  { key: 'preparing', label: 'Preparing import' },
  { key: 'validating', label: 'Validating records' },
  { key: 'creating_backup', label: 'Creating safety backup' },
  { key: 'importing_settings', label: 'Importing website settings' },
  { key: 'importing_articles', label: 'Importing articles' },
  { key: 'importing_pages', label: 'Importing pages' },
  { key: 'importing_videos', label: 'Importing videos' },
  { key: 'importing_gallery_albums', label: 'Importing gallery albums' },
  { key: 'importing_photographs', label: 'Importing photographs' },
  { key: 'importing_documents', label: 'Importing documents' },
  { key: 'importing_announcements', label: 'Importing announcements' },
  { key: 'importing_ad_slots', label: 'Importing advertisement placements' },
  { key: 'finalizing_homepage', label: 'Finalizing homepage' },
  { key: 'completed', label: 'Import completed' },
];

export type HomeImportEntityType =
  | 'settings'
  | 'home_draft'
  | 'home_published'
  | 'media'
  | 'articles'
  | 'pages'
  | 'videos'
  | 'gallery_albums'
  | 'gallery_photos'
  | 'documents'
  | 'announcements'
  | 'ad_slots';

export type HomeImportJobStatus =
  | 'preparing'
  | 'running'
  | 'staged_draft'
  | 'applied'
  | 'published'
  | 'failed'
  | 'cancelled'
  | 'rolling_back'
  | 'rolled_back'
  | 'partial_warning';

export interface HomeImportJob {
  id: string;
  templateId: string;
  templateName: string;
  mode: HomeImportMode;
  selectedKeys: ImportSectionKey[];
  status: HomeImportJobStatus;
  currentStage: HomeImportStageKey;
  stages: HomeImportStageKey[];
  completedStages: HomeImportStageKey[];
  safetyBackupId: string | null;
  draftOnly: boolean;
  note?: string;
  importedByEmail: string;
  importedByName: string;
  createdCounts: Record<string, number>;
  updatedCounts: Record<string, number>;
  skippedCounts: Record<string, number>;
  createdIds: Record<string, string[]>;
  warnings: string[];
  validation?: TemplateValidationReport | null;
  errorMessage?: string | null;
  publishedAt?: string | null;
  rolledBackAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HomeImportItemRecord {
  id: string;
  jobId: string;
  entityType: HomeImportEntityType;
  entityId: string;
  operation: 'created' | 'updated';
  intendedStatus?: string | null;
  intendedActive?: boolean | null;
  intendedEnabled?: boolean | null;
  intendedScheduledAt?: string | null;
  intendedPublishedAt?: string | null;
  beforeJson?: string | null;
  afterJson: string;
  beforeHash?: string | null;
  afterHash: string;
  rolledBack: boolean;
  createdAt: string;
}

export type RollbackConflictResolution = 'preserve_manual' | 'restore_pre_import';

export interface RollbackFieldDiff {
  field: string;
  preImportValue: string;
  importedValue: string;
  currentValue: string;
}

export interface RollbackInspectionItem {
  itemId: string;
  entityType: HomeImportEntityType;
  entityId: string;
  label: string;
  operation: 'created' | 'updated';
  existsCurrently: boolean;
  hasConflict: boolean;
  conflictReason?: string;
  recommendedAction: 'delete_created' | 'restore_previous' | 'preserve_manual' | 'already_removed';
  changedFields: RollbackFieldDiff[];
}

export interface RollbackInspectionReport {
  jobId: string;
  templateName: string;
  importedAt: string;
  status: HomeImportJobStatus;
  safetyBackupId: string | null;
  canRollbackCleanly: boolean;
  summary: {
    totalTrackedItems: number;
    willDeleteCount: number;
    willRestoreCount: number;
    conflictCount: number;
    alreadyMissingCount: number;
  };
  items: RollbackInspectionItem[];
  queriesExecuted?: number;
}

export interface HomeImportStepResponse {
  ok: boolean;
  done: boolean;
  stageExecuted: HomeImportStageKey;
  stageLabel: string;
  progressPercent: number;
  job: HomeImportJob;
  importEntry: HomeImportHistoryEntry;
  draftLayout?: HomeLayoutDocument;
  settings?: SiteSettings;
  queriesExecuted?: number;
}

export interface HomeImportRollbackStepResponse {
  ok: boolean;
  done: boolean;
  stageLabel: string;
  remainingItems: number;
  deletedCount: number;
  restoredCount: number;
  preservedManualCount: number;
  importEntry: HomeImportHistoryEntry;
  draftLayout?: HomeLayoutDocument;
  publishedLayout?: HomeLayoutDocument;
  settings?: SiteSettings;
  queriesExecuted?: number;
}

export interface HomeImportHistoryEntry {
  id: string;
  templateId: string;
  templateName: string;
  mode: HomeImportMode;
  selectedKeys: ImportSectionKey[];
  status: HomeImportJobStatus;
  currentStage?: HomeImportStageKey;
  completedStages?: HomeImportStageKey[];
  stages?: HomeImportStageKey[];
  safetyBackupId: string;
  importedByEmail: string;
  importedByName: string;
  importedAt: string;
  publishedAt?: string | null;
  rolledBackAt?: string | null;
  createdCounts: Record<string, number>;
  updatedCounts: Record<string, number>;
  skippedCounts: Record<string, number>;
  createdIds?: Record<string, string[]>;
  warnings: string[];
  errorMessage?: string | null;
  note?: string;
}

export interface HomeImportExecuteResult {
  ok: boolean;
  importEntry: HomeImportHistoryEntry;
  draftLayout: HomeLayoutDocument;
  settings: SiteSettings;
  createdCounts: Record<string, number>;
  updatedCounts: Record<string, number>;
  skippedCounts: Record<string, number>;
  warnings: string[];
  safetyBackupId: string;
  queriesExecuted?: number;
}

export const ORIGINAL_TEMPLATE_ID = 'original-ai-studio-website';

export const SUPPLEMENTAL_EXTRACTED_MEDIA: MediaAssetRecord[] = [
  {
    id: 'med-8',
    folder: 'articles',
    fileName: 'article_thumb_1.png',
    mimeType: 'image/png',
    sizeBytes: 18432,
    url: '/assets/extracted/article_thumb_1.png',
    altText: 'Sunlit forest trail in morning mist',
    width: 320,
    height: 192,
    createdAt: '2026-12-15T10:00:00+05:45',
  },
  {
    id: 'med-9',
    folder: 'articles',
    fileName: 'article_thumb_2.png',
    mimeType: 'image/png',
    sizeBytes: 16896,
    url: '/assets/extracted/article_thumb_2.png',
    altText: 'Calm productivity workspace notebook and tea',
    width: 320,
    height: 192,
    createdAt: '2026-12-15T10:00:00+05:45',
  },
  {
    id: 'med-10',
    folder: 'articles',
    fileName: 'article_thumb_3.png',
    mimeType: 'image/png',
    sizeBytes: 19200,
    url: '/assets/extracted/article_thumb_3.png',
    altText: 'Himalayan mountain trail scenic valley overlook',
    width: 320,
    height: 192,
    createdAt: '2026-12-15T10:00:00+05:45',
  },
  {
    id: 'med-11',
    folder: 'branding',
    fileName: 'st_badge_navy.png',
    mimeType: 'image/png',
    sizeBytes: 4096,
    url: '/assets/extracted/st_badge_navy.png',
    altText: 'Salikram Timalsina ST monogram badge',
    width: 128,
    height: 128,
    createdAt: '2026-12-15T10:00:00+05:45',
  },
];

export const ORIGINAL_TEMPLATE_META: HomeTemplateMeta = {
  id: ORIGINAL_TEMPLATE_ID,
  name: 'Original AI Studio Website',
  subtitle: 'Clean personal editorial magazine & CMS layout built for Salikram Timalsina',
  description:
    'Restores the complete initial AI Studio homepage structure, identity copy, Himalaya hero visual, category explorer, paired sections, and sanitized public content collections with zero operational/private data.',
  version: '1.0.0',
  updatedAt: '2026-12-16',
  previewHeroImage: '/assets/extracted/hero_right_scene.png',
  counts: {
    sections: DEFAULT_HOME_BLOCKS.length,
    articles: SEED_ARTICLES.length,
    categories:
      ((DEFAULT_HOME_BLOCKS.find((b) => b.type === 'categories')?.content?.items as CategoryTileItem[] | undefined)
        ?.length) || 6,
    videos: SEED_VIDEOS.length,
    albums: SEED_ALBUMS.length,
    photos: SEED_PHOTOS.length,
    documents: SEED_DOCUMENTS.length,
    pages: SEED_PAGES.length,
    announcements: SEED_ANNOUNCEMENTS.length,
    media: SEED_MEDIA.length + SUPPLEMENTAL_EXTRACTED_MEDIA.length,
    adSlots: SEED_AD_SLOTS.length,
  },
};

export interface SanitizedOriginalTemplateBundle {
  settings: SiteSettings;
  homeLayout: HomeLayoutDocument;
  articles: ArticleRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  photos: GalleryPhotoRecord[];
  documents: DocumentRecord[];
  pages: PageRecord[];
  announcements: AnnouncementRecord[];
  mediaAssets: MediaAssetRecord[];
  adSlots: AdSlotRecord[];
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

/**
 * Returns the curated, sanitized "Original AI Studio Website" payload.
 * - Strictly excludes SEED_USERS, SEED_MESSAGES, SEED_SUBSCRIBERS, SEED_COMMENTS, SEED_AUDIT_LOGS,
 *   DEMO_ADMIN_OVERVIEW, integration secrets, and fake historical traffic stats.
 * - Resets all imported content statistical counters (`views`, `downloads`, `impressions`, `clicks`) to 0.
 */
export function getOriginalWebsiteTemplateBundle(options?: { draftStatus?: boolean }): SanitizedOriginalTemplateBundle {
  const asDraft = Boolean(options?.draftStatus);

  const sanitizedSettings: SiteSettings = {
    ...deepClone(DEFAULT_SITE_SETTINGS),
    maintenanceMode: false,
    maintenance: getDefaultMaintenanceConfig(DEFAULT_SITE_SETTINGS.contactEmail),
    integrations: deepClone(DEFAULT_SITE_SETTINGS.integrations),
  };

  const sanitizedLayout: HomeLayoutDocument = {
    ...deepClone(DEFAULT_HOME_LAYOUT),
    id: 'home-draft-current',
    status: 'draft',
    note: 'Original AI Studio Website template',
  };

  const articles: ArticleRecord[] = SEED_ARTICLES.map((a) => ({
    ...deepClone(a),
    views: 0,
    status: asDraft ? 'draft' : a.status,
  }));

  const videos: VideoRecord[] = SEED_VIDEOS.map((v) => ({
    ...deepClone(v),
    views: 0,
    status: asDraft ? 'draft' : v.status,
  }));

  const albums: GalleryAlbumRecord[] = SEED_ALBUMS.map((al) => ({
    ...deepClone(al),
    status: asDraft ? 'draft' : al.status,
    photos: SEED_PHOTOS.filter((p) => p.albumId === al.id).map((p) => deepClone(p)),
  }));

  const photos: GalleryPhotoRecord[] = SEED_PHOTOS.map((p) => deepClone(p));

  const documents: DocumentRecord[] = SEED_DOCUMENTS.map((d) => ({
    ...deepClone(d),
    downloads: 0,
    status: asDraft ? 'draft' : d.status,
  }));

  const pages: PageRecord[] = SEED_PAGES.map((p) => ({
    ...deepClone(p),
    status: asDraft ? 'draft' : p.status,
  }));

  const announcements: AnnouncementRecord[] = SEED_ANNOUNCEMENTS.map((an) => ({
    ...deepClone(an),
    active: asDraft ? false : an.active,
  }));

  const mediaMap = new Map<string, MediaAssetRecord>();
  for (const m of [...SEED_MEDIA, ...SUPPLEMENTAL_EXTRACTED_MEDIA]) {
    if (!mediaMap.has(m.url)) {
      mediaMap.set(m.url, deepClone(m));
    }
  }
  const mediaAssets = Array.from(mediaMap.values());

  const adSlots: AdSlotRecord[] = SEED_AD_SLOTS.map((ad) => ({
    ...deepClone(ad),
    impressions: 0,
    clicks: 0,
  }));

  return {
    settings: sanitizedSettings,
    homeLayout: sanitizedLayout,
    articles,
    videos,
    albums,
    photos,
    documents,
    pages,
    announcements,
    mediaAssets,
    adSlots,
  };
}

export function buildOriginalTemplatePreviewBootstrap(liveSettings?: SiteSettings) {
  const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: false });
  return {
    previewEnabled: false,
    serverNowIso: new Date().toISOString(),
    turnstileSiteKey: null,
    homeLayout: { ...bundle.homeLayout, status: 'published' as const },
    settings: {
      ...bundle.settings,
      domain: liveSettings?.domain || bundle.settings.domain,
      contactEmail: liveSettings?.contactEmail || bundle.settings.contactEmail,
      integrations: [],
    },
    announcements: bundle.announcements.filter((a) => a.active),
    articles: bundle.articles.filter((a) => a.status === 'published'),
    videos: bundle.videos.filter((v) => v.status === 'published'),
    albums: bundle.albums.filter((al) => al.status === 'published'),
    documents: bundle.documents.filter((d) => d.status === 'published'),
    adSlots: bundle.adSlots.filter((ad) => ad.enabled),
    pages: bundle.pages
      .filter((p) => p.status === 'published')
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        template: p.template,
        showInSitemap: p.showInSitemap,
      })),
  };
}

export function isSampleYouTubeUrl(url: string): boolean {
  return /aqz-KE-bpKQ|LXb3EKWsInQ/i.test(url || '');
}

const IMAGE_FORMAT_RE = /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i;
const DOC_FORMAT_MAP: Record<string, RegExp> = {
  PDF: /\.pdf(\?.*)?$/i,
  DOCX: /\.docx(\?.*)?$/i,
  PPTX: /\.pptx(\?.*)?$/i,
  XLSX: /\.xlsx(\?.*)?$/i,
};

function getFileExtensionLabel(urlOrName: string): string {
  const clean = (urlOrName || '').split('?')[0].split('#')[0];
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx + 1).toUpperCase() : 'UNKNOWN';
}

export function isValidHttpOrAssetUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('/')) return !url.startsWith('//');
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function stableSerializeForHash(val: unknown): string {
  if (val === null || val === undefined) return 'null';
  if (typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map((v) => stableSerializeForHash(v)).join(',')}]`;
  const rec = val as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => k !== 'updatedAt' && rec[k] !== undefined && rec[k] !== null)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerializeForHash(rec[k])}`).join(',')}}`;
}

/**
 * Deterministic canonical hash used for detecting post-import manual edits in rollback conflict inspection.
 * Synchronous so it runs cleanly in both Worker and SQLite environments with zero extra queries.
 */
export function computeRecordContentHash(record: unknown): string {
  const raw = stableSerializeForHash(record);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (code + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function jobToHistoryEntry(job: HomeImportJob): HomeImportHistoryEntry {
  return {
    id: job.id,
    templateId: job.templateId,
    templateName: job.templateName,
    mode: job.mode,
    selectedKeys: job.selectedKeys,
    status: job.status,
    currentStage: job.currentStage,
    completedStages: job.completedStages,
    stages: job.stages,
    safetyBackupId: job.safetyBackupId || '',
    importedByEmail: job.importedByEmail,
    importedByName: job.importedByName,
    importedAt: job.createdAt,
    publishedAt: job.publishedAt ?? null,
    rolledBackAt: job.rolledBackAt ?? null,
    createdCounts: job.createdCounts,
    updatedCounts: job.updatedCounts,
    skippedCounts: job.skippedCounts,
    createdIds: job.createdIds,
    warnings: job.warnings,
    errorMessage: job.errorMessage ?? null,
    note: job.note,
  };
}

export function getPlannedImportStages(selectedKeys: ImportSectionKey[]): HomeImportStageKey[] {
  const sel = new Set(selectedKeys);
  const stages: HomeImportStageKey[] = ['preparing', 'validating', 'creating_backup'];
  const touchesSettingsOrHome = selectedKeys.some(
    (k) => k.startsWith('identity.') || k.startsWith('layout.') || k === 'collection.categories' || k === 'collection.media'
  );
  if (touchesSettingsOrHome) stages.push('importing_settings');
  if (sel.has('collection.articles')) stages.push('importing_articles');
  if (sel.has('collection.pages')) stages.push('importing_pages');
  if (sel.has('collection.videos')) stages.push('importing_videos');
  if (sel.has('collection.galleryAlbums')) stages.push('importing_gallery_albums');
  if (sel.has('collection.galleryPhotos')) stages.push('importing_photographs');
  if (sel.has('collection.documents')) stages.push('importing_documents');
  if (sel.has('collection.announcements')) stages.push('importing_announcements');
  if (sel.has('collection.adSlots')) stages.push('importing_ad_slots');
  stages.push('finalizing_homepage', 'completed');
  return stages;
}

export function validateOriginalTemplate(opts?: {
  existingAssetChecker?: (assetPath: string) => boolean;
  existingR2Checker?: (assetPath: string) => boolean;
  existingMediaUrls?: Set<string>;
  existingR2Urls?: Set<string>;
}): TemplateValidationReport {
  const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: false });
  const errors: TemplateValidationIssue[] = [];
  const warnings: TemplateValidationIssue[] = [];
  const notices: TemplateValidationIssue[] = [];

  const checkStatic = (p: string): boolean => (opts?.existingAssetChecker ? opts.existingAssetChecker(p) : true);
  const checkR2 = (p: string): boolean => {
    if (opts?.existingR2Checker) return opts.existingR2Checker(p);
    if (opts?.existingR2Urls) return opts.existingR2Urls.has(p);
    return false;
  };

  // 1. Validate Home Block integrity
  const blockIds = new Set<string>();
  for (const b of bundle.homeLayout.blocks) {
    if (!b.id || blockIds.has(b.id)) {
      errors.push({
        id: `val-blk-${b.id || 'missing'}`,
        severity: 'error',
        category: 'layout',
        title: 'Invalid homepage block identifier',
        detail: `Duplicate or missing block ID: ${b.id}`,
      });
    }
    blockIds.add(b.id);
    if (b.parentId && !bundle.homeLayout.blocks.some((p) => p.id === b.parentId)) {
      errors.push({
        id: `val-parent-${b.id}`,
        severity: 'error',
        category: 'layout',
        title: 'Orphaned paired child block',
        detail: `Block "${b.label}" references missing parent "${b.parentId}".`,
      });
    }
  }

  // 2. Check all referenced image/thumbnail URLs & formats across blocks, articles, videos, albums, photos, media
  const referencedImageUrls = new Set<string>();
  for (const b of bundle.homeLayout.blocks) {
    for (const k of ['portraitImage', 'backgroundImage', 'imageOverride']) {
      const val = b.content?.[k];
      if (typeof val === 'string' && val.trim()) referencedImageUrls.add(val.trim());
    }
  }
  for (const a of bundle.articles) {
    if (a.coverImage) referencedImageUrls.add(a.coverImage);
  }
  for (const v of bundle.videos) {
    if (v.thumbnailUrl) referencedImageUrls.add(v.thumbnailUrl);
  }
  for (const al of bundle.albums) {
    if (al.coverImage) referencedImageUrls.add(al.coverImage);
  }
  for (const ph of bundle.photos) {
    if (ph.imageUrl) referencedImageUrls.add(ph.imageUrl);
  }

  const missingMediaRegistrations: string[] = [];
  const existingMedia = opts?.existingMediaUrls || new Set<string>();
  const mediaAssets: MediaAssetValidationItem[] = [];
  let r2VerifiedCount = 0;
  let staticOnlyCount = 0;
  let missingCount = 0;

  for (const url of referencedImageUrls) {
    const isLocalPath = url.startsWith('/');
    const format = getFileExtensionLabel(url);
    const formatValid = IMAGE_FORMAT_RE.test(url) && isValidHttpOrAssetUrl(url);
    const existsInStaticAssets = isLocalPath ? checkStatic(url) : false;
    const existsInR2 = checkR2(url);
    const storageStatus: MediaStorageStatus = existsInR2
      ? 'r2_verified'
      : existsInStaticAssets
        ? 'static_bundle_only'
        : 'missing';

    if (storageStatus === 'r2_verified') r2VerifiedCount += 1;
    else if (storageStatus === 'static_bundle_only') staticOnlyCount += 1;
    else missingCount += 1;

    mediaAssets.push({
      url,
      fileName: url.split('/').pop() || url,
      format,
      formatValid,
      existsInStaticAssets,
      existsInR2,
      storageStatus,
      registeredInMediaLibrary: existingMedia.has(url),
    });

    if (!formatValid) {
      errors.push({
        id: `val-img-format-${url}`,
        severity: 'error',
        category: 'media',
        title: `Invalid image format or URL: ${url}`,
        detail: `Asset "${url}" does not match supported image extensions (.png, .jpg, .jpeg, .webp, .gif, .svg).`,
        targetModule: 'media',
      });
    }
    if (storageStatus === 'missing') {
      errors.push({
        id: `val-asset-${url}`,
        severity: 'error',
        category: 'media',
        title: 'Missing image asset',
        detail: `Referenced asset "${url}" was not found in static website assets or R2 storage.`,
        targetModule: 'media',
      });
    }
    if (!existingMedia.has(url)) {
      missingMediaRegistrations.push(url);
    }
  }

  if (staticOnlyCount > 0 && r2VerifiedCount === 0) {
    notices.push({
      id: 'val-media-r2-status',
      severity: 'info',
      category: 'media',
      title: `Media storage check: ${staticOnlyCount} static bundle asset(s), 0 verified in R2`,
      detail:
        'Template image references resolve from the bundled static website directory (/assets/extracted/*) and are NOT stored in Cloudflare R2 unless explicitly uploaded to MEDIA_BUCKET.',
      targetModule: 'media',
    });
  } else if (r2VerifiedCount > 0 && staticOnlyCount > 0) {
    notices.push({
      id: 'val-media-r2-mixed',
      severity: 'info',
      category: 'media',
      title: `Media storage check: ${r2VerifiedCount} verified in R2, ${staticOnlyCount} static bundle only`,
      detail:
        'Only objects verified via Cloudflare R2 bucket lookup are reported as stored in R2; remaining assets serve from static bundle.',
      targetModule: 'media',
    });
  }

  // 3. Validate Document files (.pdf, .docx, .pptx)
  const documentFiles = bundle.documents.map((doc) => {
    const isLocalPath = doc.fileUrl.startsWith('/');
    const expectedFormatRegex = DOC_FORMAT_MAP[doc.fileType.toUpperCase()];
    const formatValid = isValidHttpOrAssetUrl(doc.fileUrl) && (expectedFormatRegex ? expectedFormatRegex.test(doc.fileUrl) : true);
    const existsOnDisk = isLocalPath ? checkStatic(doc.fileUrl) : false;
    const existsInR2 = checkR2(doc.fileUrl);
    const storageStatus: MediaStorageStatus = existsInR2
      ? 'r2_verified'
      : existsOnDisk
        ? 'static_bundle_only'
        : 'missing';

    if (!formatValid) {
      errors.push({
        id: `val-doc-fmt-${doc.id}`,
        severity: 'error',
        category: 'documents',
        title: `Document format mismatch: ${doc.fileName}`,
        detail: `Declared fileType ${doc.fileType} does not match ${doc.fileUrl}.`,
        targetModule: 'documents',
      });
    }
    if (storageStatus === 'missing') {
      errors.push({
        id: `val-doc-missing-${doc.id}`,
        severity: 'error',
        category: 'documents',
        title: `Missing document binary: ${doc.fileName}`,
        detail: `File ${doc.fileUrl} was not found in static assets or R2 storage.`,
        targetModule: 'documents',
      });
    } else {
      warnings.push({
        id: `val-doc-sample-${doc.id}`,
        severity: 'warning',
        category: 'documents',
        title: `Starter sample document: ${doc.fileName}`,
        detail: `${doc.fileName} (${doc.fileType}) is a starter sample file (${existsInR2 ? 'R2 verified' : 'static bundle only — not uploaded to R2'}). Replace or approve in Documents module before publishing.`,
        targetModule: 'documents',
      });
    }
    return {
      id: doc.id,
      fileName: doc.fileName,
      fileType: doc.fileType,
      fileUrl: doc.fileUrl,
      formatValid,
      existsOnDisk,
      existsInR2,
      storageStatus,
      isSampleStarterFile: true,
      requiresOwnerReplacement: true,
    };
  });

  // 4. Validate Videos, thumbnails, external source formats & flag sample external YouTube URLs
  const externalSampleVideos: VideoValidationItem[] = bundle.videos.map((v) => {
    const thumbValid =
      isValidHttpOrAssetUrl(v.thumbnailUrl) &&
      IMAGE_FORMAT_RE.test(v.thumbnailUrl) &&
      (!v.thumbnailUrl.startsWith('/') || checkStatic(v.thumbnailUrl) || checkR2(v.thumbnailUrl));
    const sourceUrlValid = isValidHttpOrAssetUrl(v.sourceUrl);
    const isSample = isSampleYouTubeUrl(v.sourceUrl);

    if (!sourceUrlValid) {
      errors.push({
        id: `val-vid-url-${v.id}`,
        severity: 'error',
        category: 'videos',
        title: `Invalid video source URL: ${v.title}`,
        detail: `Video "${v.title}" has an invalid external URL: ${v.sourceUrl}`,
        targetModule: 'videos',
      });
    }
    if (!thumbValid) {
      errors.push({
        id: `val-vid-thumb-${v.id}`,
        severity: 'error',
        category: 'videos',
        title: `Invalid or missing video thumbnail: ${v.title}`,
        detail: `Video "${v.title}" thumbnail "${v.thumbnailUrl}" could not be validated.`,
        targetModule: 'videos',
      });
    }
    if (isSample) {
      warnings.push({
        id: `val-vid-sample-${v.id}`,
        severity: 'warning',
        category: 'videos',
        title: `Demonstration external video: ${v.title}`,
        detail: `Uses sample YouTube embed (${v.sourceUrl}). Replace with your own video URL or explicitly approve in Videos module.`,
        targetModule: 'videos',
      });
    }
    return {
      id: v.id,
      title: v.title,
      sourceType: v.sourceType,
      sourceUrl: v.sourceUrl,
      thumbnailUrl: v.thumbnailUrl,
      thumbnailValid: thumbValid,
      sourceUrlValid,
      isSampleExternalUrl: isSample,
      requiresOwnerReview: isSample,
    };
  });

  // 5. Original status breakdown + security isolation notices
  const pubArtCount = bundle.articles.filter((a) => a.status === 'published').length;
  const draftArtCount = bundle.articles.filter((a) => a.status === 'draft').length;
  const schedArtCount = bundle.articles.filter((a) => a.status === 'scheduled').length;

  notices.push({
    id: 'val-sec-clean',
    severity: 'info',
    category: 'security',
    title: 'Private & synthetic operational data strictly excluded',
    detail:
      'Administrator accounts, contact messages, newsletter subscribers, sample comments, audit logs, fake analytics, and secret keys are never included. All view/download/ad counters import initialized to 0.',
  });

  notices.push({
    id: 'val-sample-content',
    severity: 'info',
    category: 'content',
    title: 'Original publication statuses preserved during import & publish',
    detail: `${bundle.articles.length} template articles (${pubArtCount} published, ${draftArtCount} draft, ${schedArtCount} scheduled — scheduled requires owner approval), ${bundle.albums.length} albums (${bundle.photos.length} photos), ${bundle.pages.length} pages, and ${bundle.announcements.length} ticker updates.`,
  });

  return {
    templateId: ORIGINAL_TEMPLATE_ID,
    valid: errors.length === 0,
    checkedAt: new Date().toISOString(),
    errors,
    warnings,
    notices,
    assetsSummary: {
      totalExtractedAssets: referencedImageUrls.size,
      registeredInSeedMedia: bundle.mediaAssets.length,
      missingMediaRegistrations,
      r2VerifiedCount,
      staticOnlyCount,
      missingCount,
      mediaAssets,
      documentFiles,
      externalSampleVideos,
    },
  };
}

export interface LiveCmsSnapshotForComparison {
  settings: SiteSettings;
  draftLayout: HomeLayoutDocument;
  publishedLayout: HomeLayoutDocument;
  articles: ArticleRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  documents: DocumentRecord[];
  pages: PageRecord[];
  announcements: AnnouncementRecord[];
  mediaAssets: MediaAssetRecord[];
  adSlots: AdSlotRecord[];
}

export function buildImportComparisonReport(
  live: LiveCmsSnapshotForComparison,
  selectedKeys: ImportSectionKey[],
  mode: HomeImportMode,
  opts?: {
    existingAssetChecker?: (assetPath: string) => boolean;
    existingR2Checker?: (assetPath: string) => boolean;
    existingR2Urls?: Set<string>;
  }
): ImportComparisonReport {
  const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: mode === 'draft_only' });
  const selectedSet = new Set<ImportSectionKey>(selectedKeys);
  const existingMediaUrls = new Set(live.mediaAssets.map((m) => m.url));
  const validation = validateOriginalTemplate({
    existingAssetChecker: opts?.existingAssetChecker,
    existingR2Checker: opts?.existingR2Checker,
    existingMediaUrls,
    existingR2Urls: opts?.existingR2Urls,
  });

  const liveCatBlock = live.draftLayout.blocks.find((b) => b.type === 'categories');
  const tplCatBlock = bundle.homeLayout.blocks.find((b) => b.type === 'categories');
  const liveCats = Array.isArray(liveCatBlock?.content?.items) ? (liveCatBlock.content.items as CategoryTileItem[]) : [];
  const tplCats = Array.isArray(tplCatBlock?.content?.items) ? (tplCatBlock.content.items as CategoryTileItem[]) : [];
  const livePhotos = live.albums.flatMap((al) => al.photos || []);

  const countDiff = <T extends { id: string }>(
    liveItems: T[],
    tplItems: T[],
    altKeyFn?: (item: T) => string
  ) => {
    const liveIds = new Set(liveItems.map((x) => x.id));
    const liveAltKeys = new Set(altKeyFn ? liveItems.map(altKeyFn) : []);
    let newCount = 0;
    let conflictingCount = 0;
    let matchingCount = 0;
    for (const item of tplItems) {
      const idMatch = liveIds.has(item.id);
      const altMatch = altKeyFn ? liveAltKeys.has(altKeyFn(item)) : false;
      if (!idMatch && !altMatch) {
        newCount += 1;
      } else if (idMatch) {
        matchingCount += 1;
      } else {
        conflictingCount += 1;
      }
    }
    return { newCount, matchingCount, conflictingCount };
  };

  const getPlannedAction = (
    key: ImportSectionKey,
    newCount: number,
    conflictingCount: number,
    matchingCount: number
  ): CollectionComparisonRow['plannedAction'] => {
    if (!selectedSet.has(key)) return 'Preserve Live';
    if (mode === 'draft_only') return 'Stage as Draft';
    if (mode === 'missing_only') {
      return newCount > 0 ? 'Create Missing' : key.startsWith('layout.') || key.startsWith('identity.') ? 'Merge Safe' : 'No Changes Needed';
    }
    if (mode === 'replace_layout') {
      if (key.startsWith('layout.') || key.startsWith('identity.') || key === 'collection.categories') {
        return 'Update Selected';
      }
      return newCount > 0 ? 'Create Missing' : 'Preserve Live';
    }
    return conflictingCount > 0 || matchingCount > 0 ? 'Update Selected' : 'Create Missing';
  };

  const artDiff = countDiff(live.articles, bundle.articles, (a) => a.slug);
  const vidDiff = countDiff(live.videos, bundle.videos, (v) => v.slug);
  const albDiff = countDiff(live.albums, bundle.albums, (al) => al.slug);
  const phDiff = countDiff(livePhotos, bundle.photos);
  const docDiff = countDiff(live.documents, bundle.documents, (d) => d.slug);
  const pgDiff = countDiff(live.pages, bundle.pages, (p) => p.slug);
  const annDiff = countDiff(live.announcements, bundle.announcements, (an) => `${an.label}:${an.text}`);
  const medDiff = countDiff(live.mediaAssets, bundle.mediaAssets, (m) => m.url);
  const adDiff = countDiff(live.adSlots, bundle.adSlots, (ad) => ad.slotKey);
  const catDiff = countDiff(liveCats, tplCats, (c) => c.name.toLowerCase());

  const liveHero = live.draftLayout.blocks.find((b) => b.type === 'hero');
  const liveAbout = live.draftLayout.blocks.find((b) => b.type === 'about_me');

  const rows: CollectionComparisonRow[] = [
    {
      key: 'identity.siteName',
      label: 'Website Identity & Brand Settings',
      group: 'identity',
      liveCount: live.settings.siteName ? 1 : 0,
      templateCount: 1,
      newCount: live.settings.siteName ? 0 : 1,
      matchingCount: live.settings.siteName === bundle.settings.siteName ? 1 : 0,
      conflictingCount: live.settings.siteName && live.settings.siteName !== bundle.settings.siteName ? 1 : 0,
      selected: selectedSet.has('identity.siteName') || selectedSet.has('identity.tagline') || selectedSet.has('identity.bio'),
      plannedAction: getPlannedAction('identity.siteName', live.settings.siteName ? 0 : 1, live.settings.siteName !== bundle.settings.siteName ? 1 : 0, 1),
      notes: `Live: "${live.settings.siteName}" → Template: "${bundle.settings.siteName}"`,
    },
    {
      key: 'identity.heroPortrait',
      label: 'Hero Visual & About Me Portrait',
      group: 'identity',
      liveCount: (liveHero?.content?.portraitImage ? 1 : 0) + (liveAbout?.content?.portraitImage ? 1 : 0),
      templateCount: 2,
      newCount: (liveHero?.content?.portraitImage ? 0 : 1) + (liveAbout?.content?.portraitImage ? 0 : 1),
      matchingCount:
        (liveHero?.content?.portraitImage === '/assets/extracted/hero_right_scene.png' ? 1 : 0) +
        (liveAbout?.content?.portraitImage === '/assets/extracted/about_portrait.png' ? 1 : 0),
      conflictingCount: 0,
      selected: selectedSet.has('identity.heroPortrait') || selectedSet.has('identity.aboutMe'),
      plannedAction: getPlannedAction('identity.heroPortrait', 0, 0, 2),
      notes: 'Uses /assets/extracted/hero_right_scene.png and about_portrait.png',
    },
    {
      key: 'layout.sectionStructure',
      label: 'Homepage Sections & Paired Layout',
      group: 'layout',
      liveCount: live.draftLayout.blocks.length,
      templateCount: bundle.homeLayout.blocks.length,
      newCount: bundle.homeLayout.blocks.filter((tb) => !live.draftLayout.blocks.some((lb) => lb.id === tb.id || lb.type === tb.type)).length,
      matchingCount: bundle.homeLayout.blocks.filter((tb) => live.draftLayout.blocks.some((lb) => lb.id === tb.id)).length,
      conflictingCount: 0,
      selected: selectedSet.has('layout.sectionStructure') || selectedSet.has('layout.sectionOrder'),
      plannedAction: getPlannedAction(
        'layout.sectionStructure',
        bundle.homeLayout.blocks.filter((tb) => !live.draftLayout.blocks.some((lb) => lb.id === tb.id)).length,
        0,
        live.draftLayout.blocks.length
      ),
      notes: `Draft has ${live.draftLayout.blocks.length} blocks; template defines ${bundle.homeLayout.blocks.length} ordered blocks`,
    },
    {
      key: 'collection.categories',
      label: 'Category Explorer Tiles',
      group: 'collections',
      liveCount: liveCats.length,
      templateCount: tplCats.length,
      ...catDiff,
      selected: selectedSet.has('collection.categories'),
      plannedAction: getPlannedAction('collection.categories', catDiff.newCount, catDiff.conflictingCount, catDiff.matchingCount),
      notes: '6 homepage topic cards (Lifestyle, Productivity, Travel, Technology, Photography, General)',
    },
    {
      key: 'collection.articles',
      label: 'Articles',
      group: 'collections',
      liveCount: live.articles.length,
      templateCount: bundle.articles.length,
      ...artDiff,
      selected: selectedSet.has('collection.articles'),
      plannedAction: getPlannedAction('collection.articles', artDiff.newCount, artDiff.conflictingCount, artDiff.matchingCount),
      notes: '9 starter articles (counters reset to 0 views)',
    },
    {
      key: 'collection.videos',
      label: 'Videos',
      group: 'collections',
      liveCount: live.videos.length,
      templateCount: bundle.videos.length,
      ...vidDiff,
      selected: selectedSet.has('collection.videos'),
      plannedAction: getPlannedAction('collection.videos', vidDiff.newCount, vidDiff.conflictingCount, vidDiff.matchingCount),
      notes: '4 starter videos (sample YouTube URLs flagged for owner review)',
    },
    {
      key: 'collection.galleryAlbums',
      label: 'Gallery Albums',
      group: 'collections',
      liveCount: live.albums.length,
      templateCount: bundle.albums.length,
      ...albDiff,
      selected: selectedSet.has('collection.galleryAlbums'),
      plannedAction: getPlannedAction('collection.galleryAlbums', albDiff.newCount, albDiff.conflictingCount, albDiff.matchingCount),
      notes: '3 curated albums preserving parent-child photo integrity',
    },
    {
      key: 'collection.galleryPhotos',
      label: 'Gallery Photos',
      group: 'collections',
      liveCount: livePhotos.length,
      templateCount: bundle.photos.length,
      ...phDiff,
      selected: selectedSet.has('collection.galleryPhotos'),
      plannedAction: getPlannedAction('collection.galleryPhotos', phDiff.newCount, phDiff.conflictingCount, phDiff.matchingCount),
      notes: '9 Himalayan & nature photographs',
    },
    {
      key: 'collection.documents',
      label: 'Documents & Resources',
      group: 'collections',
      liveCount: live.documents.length,
      templateCount: bundle.documents.length,
      ...docDiff,
      selected: selectedSet.has('collection.documents'),
      plannedAction: getPlannedAction('collection.documents', docDiff.newCount, docDiff.conflictingCount, docDiff.matchingCount),
      notes: '3 starter downloadable resources (flagged as sample starter files)',
    },
    {
      key: 'collection.pages',
      label: 'Supporting Pages (About, Contact, Legal)',
      group: 'collections',
      liveCount: live.pages.length,
      templateCount: bundle.pages.length,
      ...pgDiff,
      selected: selectedSet.has('collection.pages'),
      plannedAction: getPlannedAction('collection.pages', pgDiff.newCount, pgDiff.conflictingCount, pgDiff.matchingCount),
      notes: 'About Me, Contact, Privacy Policy, Terms of Service',
    },
    {
      key: 'collection.announcements',
      label: 'Latest Updates Ticker Announcements',
      group: 'collections',
      liveCount: live.announcements.length,
      templateCount: bundle.announcements.length,
      ...annDiff,
      selected: selectedSet.has('collection.announcements'),
      plannedAction: getPlannedAction('collection.announcements', annDiff.newCount, annDiff.conflictingCount, annDiff.matchingCount),
      notes: '3 homepage ticker highlights',
    },
    {
      key: 'collection.media',
      label: 'Media Library Assets',
      group: 'collections',
      liveCount: live.mediaAssets.length,
      templateCount: bundle.mediaAssets.length,
      ...medDiff,
      selected: selectedSet.has('collection.media'),
      plannedAction: getPlannedAction('collection.media', medDiff.newCount, medDiff.conflictingCount, medDiff.matchingCount),
      notes: 'Registers extracted /assets/extracted/* images without duplicates',
    },
    {
      key: 'collection.adSlots',
      label: 'Ad Slot Definitions',
      group: 'collections',
      liveCount: live.adSlots.length,
      templateCount: bundle.adSlots.length,
      ...adDiff,
      selected: selectedSet.has('collection.adSlots'),
      plannedAction: getPlannedAction('collection.adSlots', adDiff.newCount, adDiff.conflictingCount, adDiff.matchingCount),
      notes: '7 ad slot definitions (0 impressions & 0 clicks)',
    },
  ];

  const missingMediaAssets = bundle.mediaAssets.filter((m) => !existingMediaUrls.has(m.url));
  const totalLiveRecords =
    live.articles.length +
    live.videos.length +
    live.albums.length +
    livePhotos.length +
    live.documents.length +
    live.pages.length +
    live.announcements.length +
    live.mediaAssets.length +
    live.adSlots.length;
  const totalTemplateRecords =
    bundle.articles.length +
    bundle.videos.length +
    bundle.albums.length +
    bundle.photos.length +
    bundle.documents.length +
    bundle.pages.length +
    bundle.announcements.length +
    bundle.mediaAssets.length +
    bundle.adSlots.length;

  return {
    templateId: ORIGINAL_TEMPLATE_ID,
    mode,
    generatedAt: new Date().toISOString(),
    liveSummary: {
      publishedVersion: live.publishedLayout.versionNumber,
      draftVersion: live.draftLayout.versionNumber,
      siteName: live.settings.siteName,
      totalLiveBlocks: live.draftLayout.blocks.length,
      totalLiveRecords,
    },
    templateSummary: {
      totalTemplateBlocks: bundle.homeLayout.blocks.length,
      totalTemplateRecords,
    },
    rows,
    validation,
    missingMediaAssets,
    safetyNotes: [
      'A pre-import safety backup is automatically created in Revision / Import History before writing changes.',
      'User accounts, Cloudflare Access rules, integration settings, comments, messages, and subscribers are never touched.',
      'Imported content views, downloads, and ad impressions always initialize at 0.',
      'The live public homepage stays unchanged until you explicitly publish the updated Homepage draft.',
    ],
  };
}

/**
 * Applies selective Website Identity updates onto SiteSettings according to selected ImportSectionKeys and mode.
 */
export function mergeSelectiveSiteSettings(
  current: SiteSettings,
  templateSettings: SiteSettings,
  selectedKeys: ImportSectionKey[],
  mode: HomeImportMode
): { nextSettings: SiteSettings; changed: boolean } {
  const sel = new Set(selectedKeys);
  const overwrite = mode === 'restore_original' || mode === 'replace_layout';
  let next = deepClone(current);
  let changed = false;

  if (sel.has('identity.siteName') && (overwrite || !next.siteName?.trim())) {
    if (next.siteName !== templateSettings.siteName) {
      next.siteName = templateSettings.siteName;
      changed = true;
    }
  }
  if (sel.has('identity.tagline') && (overwrite || !next.tagline?.trim())) {
    if (next.tagline !== templateSettings.tagline) {
      next.tagline = templateSettings.tagline;
      changed = true;
    }
  }
  if (sel.has('identity.bio') && (overwrite || !next.bio?.trim())) {
    if (next.bio !== templateSettings.bio) {
      next.bio = templateSettings.bio;
      changed = true;
    }
  }
  if (sel.has('layout.colors')) {
    if (overwrite || !next.primaryColor) {
      next.primaryColor = templateSettings.primaryColor;
      changed = true;
    }
    if (overwrite || !next.accentColor) {
      next.accentColor = templateSettings.accentColor;
      changed = true;
    }
  }
  if (sel.has('identity.logo')) {
    if (overwrite || !next.navigation?.length) {
      next.navigation = deepClone(templateSettings.navigation);
      changed = true;
    }
    if (overwrite || !next.footerQuickLinks?.length) {
      next.footerQuickLinks = deepClone(templateSettings.footerQuickLinks);
      changed = true;
    }
    if (overwrite || !next.footerInfoLinks?.length) {
      next.footerInfoLinks = deepClone(templateSettings.footerInfoLinks);
      changed = true;
    }
  }

  return { nextSettings: next, changed };
}

/**
 * Applies selective Homepage Layout, Typography, Color, Order, Paired Rows, and Identity block updates.
 */
export function mergeSelectiveHomeLayout(
  currentDraft: HomeLayoutDocument,
  templateLayout: HomeLayoutDocument,
  selectedKeys: ImportSectionKey[],
  mode: HomeImportMode,
  editorName: string
): HomeLayoutDocument {
  const sel = new Set(selectedKeys);
  const overwrite = mode === 'restore_original' || mode === 'replace_layout';

  // Start with either full template structure (if structure selected + overwrite, or if current draft has 0 blocks)
  const shouldReplaceAllBlocks =
    (sel.has('layout.sectionStructure') && overwrite) || currentDraft.blocks.length === 0;

  let nextBlocks: HomeBlock[] = shouldReplaceAllBlocks
    ? deepClone(templateLayout.blocks)
    : deepClone(currentDraft.blocks);

  const tplMap = new Map<string, HomeBlock>(templateLayout.blocks.map((b) => [b.id, b]));
  const tplByType = new Map<HomeBlock['type'], HomeBlock>(templateLayout.blocks.map((b) => [b.type, b]));

  // Add missing template blocks if sectionStructure is selected in missing_only / draft_only mode
  if (sel.has('layout.sectionStructure') && !shouldReplaceAllBlocks) {
    const existingIds = new Set(nextBlocks.map((b) => b.id));
    for (const tb of templateLayout.blocks) {
      if (!existingIds.has(tb.id)) {
        nextBlocks.push(deepClone(tb));
      }
    }
  }

  nextBlocks = nextBlocks.map((blk) => {
    const tpl = tplMap.get(blk.id) || tplByType.get(blk.type);
    if (!tpl) return blk;
    const out = deepClone(blk);

    if (sel.has('layout.sectionOrder')) {
      out.order = tpl.order;
    }
    if (sel.has('layout.pairedRows')) {
      out.parentId = tpl.parentId;
    }
    if (sel.has('layout.columnProportions') && ['paired_row_1', 'paired_row_2', 'paired_row_3'].includes(out.type)) {
      out.content = {
        ...out.content,
        leftRatio: tpl.content.leftRatio,
        rightRatio: tpl.content.rightRatio,
      };
      out.layout = { ...out.layout, ...tpl.layout };
    }
    if (sel.has('layout.backgrounds')) {
      out.style = {
        ...out.style,
        backgroundColor: tpl.style.backgroundColor,
        darkBackgroundColor: tpl.style.darkBackgroundColor,
        gradient: tpl.style.gradient,
      };
    }
    if (sel.has('layout.typography')) {
      out.style = {
        ...out.style,
        fontFamily: tpl.style.fontFamily,
        fontSize: tpl.style.fontSize,
        fontWeight: tpl.style.fontWeight,
        lineHeight: tpl.style.lineHeight,
        letterSpacing: tpl.style.letterSpacing,
        textAlign: tpl.style.textAlign,
      };
    }
    if (sel.has('layout.colors')) {
      out.style = {
        ...out.style,
        textColor: tpl.style.textColor,
        darkTextColor: tpl.style.darkTextColor,
        accentColor: tpl.style.accentColor,
        borderColor: tpl.style.borderColor,
      };
    }
    if (sel.has('layout.responsivePreferences')) {
      out.visibleDesktop = tpl.visibleDesktop;
      out.visibleTablet = tpl.visibleTablet;
      out.visibleMobile = tpl.visibleMobile;
    }
    if (sel.has('layout.sectionVisibility')) {
      out.visible = tpl.visible;
    }
    if (sel.has('layout.buttons')) {
      for (const k of ['primaryCtaLabel', 'primaryCtaHref', 'secondaryCtaLabel', 'secondaryCtaHref', 'ctaLabel', 'ctaHref', 'buttonLabel', 'viewAllHref']) {
        if (tpl.content[k] !== undefined && (overwrite || !out.content[k])) {
          out.content[k] = tpl.content[k];
        }
      }
    }

    // Website Identity fields mapped inside specific blocks
    if (out.type === 'header' && sel.has('identity.logo')) {
      if (overwrite || !out.content.brandTitle) out.content.brandTitle = tpl.content.brandTitle;
      if (overwrite || !out.content.tagline) out.content.tagline = tpl.content.tagline;
    }
    if (out.type === 'hero') {
      if (sel.has('identity.siteName')) {
        if (overwrite || !out.content.firstName) out.content.firstName = tpl.content.firstName;
        if (overwrite || !out.content.lastName) out.content.lastName = tpl.content.lastName;
      }
      if (sel.has('identity.tagline') && (overwrite || !out.content.quote)) {
        out.content.quote = tpl.content.quote;
      }
      if (sel.has('identity.bio') && (overwrite || !out.content.description)) {
        out.content.description = tpl.content.description;
      }
      if (sel.has('identity.heroPortrait') && (overwrite || !out.content.portraitImage)) {
        out.content.portraitImage = tpl.content.portraitImage;
        out.content.portraitAlt = tpl.content.portraitAlt;
      }
      if (sel.has('identity.heroBackground')) {
        if (overwrite || !out.content.backgroundImage) out.content.backgroundImage = tpl.content.backgroundImage;
        if (overwrite || out.content.showWaves === undefined) out.content.showWaves = tpl.content.showWaves;
      }
    }
    if (out.type === 'about_me' && sel.has('identity.aboutMe')) {
      if (overwrite || !out.content.portraitImage) out.content.portraitImage = tpl.content.portraitImage;
      if (overwrite || !out.content.bio) out.content.bio = tpl.content.bio;
      if (overwrite || !out.content.heading) out.content.heading = tpl.content.heading;
    }
    if (out.type === 'categories' && sel.has('collection.categories')) {
      const curItems = Array.isArray(out.content.items) ? (out.content.items as CategoryTileItem[]) : [];
      const tplItems = Array.isArray(tpl.content.items) ? (tpl.content.items as CategoryTileItem[]) : [];
      if (overwrite || curItems.length === 0) {
        out.content.items = deepClone(tplItems);
      } else {
        const curIds = new Set(curItems.map((c) => c.id));
        const curNames = new Set(curItems.map((c) => c.name.toLowerCase()));
        out.content.items = [
          ...curItems,
          ...tplItems.filter((c) => !curIds.has(c.id) && !curNames.has(c.name.toLowerCase())).map((c) => deepClone(c)),
        ];
      }
    }

    return out;
  });

  nextBlocks.sort((a, b) => a.order - b.order);
  nextBlocks = nextBlocks.map((b, i) => ({ ...b, order: i + 1 }));

  return {
    ...currentDraft,
    id: 'home-draft-current',
    status: 'draft',
    editorName,
    note: `Imported from Original AI Studio Website (${mode})`,
    blocks: nextBlocks,
    seo:
      overwrite || !currentDraft.seo?.title
        ? deepClone(templateLayout.seo)
        : currentDraft.seo,
  };
}
