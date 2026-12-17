import {
  ALL_IMPORT_SECTION_KEYS,
  buildImportComparisonReport,
  buildOriginalTemplatePreviewBootstrap,
  computeRecordContentHash,
  DEFAULT_MISSING_CONTENT_KEYS,
  getOriginalWebsiteTemplateBundle,
  getPlannedImportStages,
  HOME_IMPORT_STAGE_DEFINITIONS,
  jobToHistoryEntry,
  mergeSelectiveHomeLayout,
  mergeSelectiveSiteSettings,
  ORIGINAL_TEMPLATE_ID,
  ORIGINAL_TEMPLATE_META,
  validateOriginalTemplate,
  type HomeImportEntityType,
  type HomeImportExecuteRequest,
  type HomeImportExecuteResult,
  type HomeImportHistoryEntry,
  type HomeImportItemRecord,
  type HomeImportJob,
  type HomeImportMode,
  type HomeImportRollbackStepResponse,
  type HomeImportStageKey,
  type HomeImportStepResponse,
  type ImportComparisonReport,
  type ImportSectionKey,
  type LiveCmsSnapshotForComparison,
  type RollbackConflictResolution,
  type RollbackFieldDiff,
  type RollbackInspectionItem,
  type RollbackInspectionReport,
  type TemplateValidationReport,
} from '../shared/homeImport';
import type {
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  PageRecord,
  SiteSettings,
  UserRecord,
  VideoRecord,
} from '../shared/types';
import type { CmsRepository } from './db/repository';

export interface ValidateTemplateOptions {
  existingAssetChecker?: (assetPath: string) => boolean;
  existingR2Checker?: (assetPath: string) => boolean;
  existingR2Urls?: Set<string>;
}

const STAGE_LABEL_MAP = new Map<HomeImportStageKey, string>(
  HOME_IMPORT_STAGE_DEFINITIONS.map((d) => [d.key, d.label])
);

const ROLLBACK_ENTITY_ORDER: HomeImportEntityType[] = [
  'gallery_photos',
  'gallery_albums',
  'articles',
  'pages',
  'videos',
  'documents',
  'announcements',
  'ad_slots',
  'media',
  'settings',
  'home_published',
  'home_draft',
];

function getStageLabel(stage: HomeImportStageKey): string {
  return STAGE_LABEL_MAP.get(stage) || stage;
}

function normalizeRecordForHash(entityType: HomeImportEntityType, record: unknown): unknown {
  if (!record || typeof record !== 'object') return record;
  if (entityType === 'gallery_albums') {
    const rec = record as GalleryAlbumRecord;
    const { photos: _p, photoCount: _c, ...rest } = rec;
    return rest;
  }
  return record;
}

function makeItemId(jobId: string, entityType: HomeImportEntityType, entityId: string): string {
  const safeEntity = entityId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `hii-${jobId}-${entityType}-${safeEntity}`;
}

function formatDisplayDateKathmandu(date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Kathmandu',
  });
}

function validateAndNormalizeSelectedKeys(rawKeys?: ImportSectionKey[]): ImportSectionKey[] {
  const validKeySet = new Set<ImportSectionKey>(ALL_IMPORT_SECTION_KEYS);
  return Array.isArray(rawKeys)
    ? Array.from(new Set(rawKeys.filter((k): k is ImportSectionKey => validKeySet.has(k))))
    : [];
}

function getRecordLabel(entityType: HomeImportEntityType, rec: unknown, fallbackId: string): string {
  if (!rec || typeof rec !== 'object') return `${entityType}:${fallbackId}`;
  const r = rec as Record<string, unknown>;
  if (entityType === 'settings') return `Website Identity (${String(r.siteName || 'site_settings')})`;
  if (entityType === 'home_draft') return `Homepage Draft (v${String(r.versionNumber || '?')})`;
  if (entityType === 'home_published') return `Published Homepage (v${String(r.versionNumber || '?')})`;
  return String(r.title || r.text || r.name || r.fileName || r.slotKey || fallbackId);
}

function computeFieldDiffs(
  entityType: HomeImportEntityType,
  preImport: Record<string, unknown> | null,
  imported: Record<string, unknown> | null,
  current: Record<string, unknown> | null
): RollbackFieldDiff[] {
  const fieldsByType: Record<HomeImportEntityType, string[]> = {
    settings: ['siteName', 'tagline', 'bio', 'primaryColor', 'accentColor'],
    home_draft: ['versionNumber', 'note'],
    home_published: ['id', 'versionNumber', 'note'],
    articles: ['title', 'slug', 'status', 'category', 'excerpt', 'scheduledAt'],
    pages: ['title', 'slug', 'status', 'template'],
    videos: ['title', 'slug', 'status', 'sourceUrl', 'category'],
    gallery_albums: ['title', 'slug', 'status', 'category', 'coverImage'],
    gallery_photos: ['title', 'albumId', 'imageUrl', 'sortOrder'],
    documents: ['title', 'slug', 'status', 'fileName', 'fileUrl'],
    announcements: ['label', 'text', 'active', 'priority'],
    media: ['fileName', 'url', 'folder'],
    ad_slots: ['name', 'enabled', 'mode', 'customImageUrl'],
  };

  const formatVal = (v: unknown): string => {
    if (v === undefined || v === null) return '—';
    if (typeof v === 'object') return JSON.stringify(v).slice(0, 80);
    return String(v).slice(0, 100);
  };

  const diffs: RollbackFieldDiff[] = [];
  for (const field of fieldsByType[entityType] || ['id']) {
    const impVal = imported?.[field];
    const curVal = current?.[field];
    if (JSON.stringify(impVal) !== JSON.stringify(curVal)) {
      diffs.push({
        field,
        preImportValue: preImport ? formatVal(preImport[field]) : '(Did not exist)',
        importedValue: formatVal(impVal),
        currentValue: formatVal(curVal),
      });
    }
  }

  if (entityType === 'home_draft' || entityType === 'home_published') {
    const impBlocks = Array.isArray(imported?.blocks) ? (imported.blocks as unknown[]).length : 0;
    const curBlocks = Array.isArray(current?.blocks) ? (current.blocks as unknown[]).length : 0;
    if (impBlocks !== curBlocks) {
      diffs.push({
        field: 'blocks',
        preImportValue: Array.isArray(preImport?.blocks) ? `${(preImport.blocks as unknown[]).length} blocks` : '—',
        importedValue: `${impBlocks} blocks`,
        currentValue: `${curBlocks} blocks`,
      });
    }
  }

  if (diffs.length === 0 && current && imported) {
    diffs.push({
      field: 'content',
      preImportValue: preImport ? 'Pre-import snapshot' : '(Did not exist)',
      importedValue: 'Imported record',
      currentValue: 'Modified manually after import',
    });
  }
  return diffs;
}

export function listAvailableHomeTemplates() {
  return [ORIGINAL_TEMPLATE_META];
}

export async function getOriginalTemplateLivePreview(repo: CmsRepository) {
  const settings = await repo.getSiteSettings();
  return buildOriginalTemplatePreviewBootstrap(settings);
}

export async function getLiveSnapshotForImport(repo: CmsRepository): Promise<LiveCmsSnapshotForComparison> {
  const [
    settings,
    draftLayout,
    publishedLayout,
    articles,
    videos,
    albums,
    documents,
    pages,
    announcements,
    mediaAssets,
    adSlots,
  ] = await Promise.all([
    repo.getSiteSettings(),
    repo.getDraftHomeLayout(),
    repo.getPublishedHomeLayout(),
    repo.listArticles(),
    repo.listVideos(true),
    repo.listGalleryAlbums(true),
    repo.listDocuments(true),
    repo.listPages(true),
    repo.listAnnouncements(false),
    repo.listMedia(),
    repo.listAdSlots(),
  ]);

  return {
    settings,
    draftLayout,
    publishedLayout,
    articles,
    videos,
    albums,
    documents,
    pages,
    announcements,
    mediaAssets,
    adSlots,
  };
}

export async function validateHomeTemplate(
  repo: CmsRepository,
  templateId = ORIGINAL_TEMPLATE_ID,
  opts?: ValidateTemplateOptions | ((assetPath: string) => boolean)
): Promise<TemplateValidationReport> {
  if (templateId !== ORIGINAL_TEMPLATE_ID) {
    throw new Error(`Unknown template: ${templateId}`);
  }
  const normalizedOpts: ValidateTemplateOptions =
    typeof opts === 'function' ? { existingAssetChecker: opts } : opts || {};
  const media = await repo.listMedia();
  return validateOriginalTemplate({
    existingAssetChecker: normalizedOpts.existingAssetChecker,
    existingR2Checker: normalizedOpts.existingR2Checker,
    existingR2Urls: normalizedOpts.existingR2Urls,
    existingMediaUrls: new Set(media.map((m) => m.url)),
  });
}

export async function previewHomeTemplateImport(
  repo: CmsRepository,
  params: {
    templateId?: string;
    mode?: HomeImportMode;
    selectedKeys?: ImportSectionKey[];
    existingAssetChecker?: (assetPath: string) => boolean;
    existingR2Checker?: (assetPath: string) => boolean;
    existingR2Urls?: Set<string>;
  }
): Promise<ImportComparisonReport> {
  const templateId = params.templateId || ORIGINAL_TEMPLATE_ID;
  if (templateId !== ORIGINAL_TEMPLATE_ID) {
    throw new Error(`Unknown template: ${templateId}`);
  }
  const mode: HomeImportMode = params.mode || 'missing_only';
  const validKeySet = new Set<ImportSectionKey>(ALL_IMPORT_SECTION_KEYS);
  const selectedKeys = Array.isArray(params.selectedKeys)
    ? params.selectedKeys.filter((k): k is ImportSectionKey => validKeySet.has(k))
    : DEFAULT_MISSING_CONTENT_KEYS;

  const live = await getLiveSnapshotForImport(repo);
  return buildImportComparisonReport(live, selectedKeys, mode, {
    existingAssetChecker: params.existingAssetChecker,
    existingR2Checker: params.existingR2Checker,
    existingR2Urls: params.existingR2Urls,
  });
}

export async function startHomeTemplateImport(
  repo: CmsRepository,
  req: HomeImportExecuteRequest,
  actor: Pick<UserRecord, 'email' | 'name'>
): Promise<{
  ok: boolean;
  job: HomeImportJob;
  importEntry: HomeImportHistoryEntry;
  progressPercent: number;
}> {
  const templateId = req.templateId || ORIGINAL_TEMPLATE_ID;
  if (templateId !== ORIGINAL_TEMPLATE_ID) {
    throw new Error(`Unknown template: ${templateId}`);
  }

  const selectedKeys = validateAndNormalizeSelectedKeys(req.selectedKeys);
  if (selectedKeys.length === 0) {
    throw new Error('Select at least one homepage section or content collection to import.');
  }

  const requestedMode: HomeImportMode = req.importAsDraftOnly
    ? 'draft_only'
    : req.mode || 'missing_only';
  const isDraftMode = requestedMode === 'draft_only';
  const stages = getPlannedImportStages(selectedKeys);
  const nowIso = new Date().toISOString();

  const job: HomeImportJob = {
    id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    templateId: ORIGINAL_TEMPLATE_ID,
    templateName: ORIGINAL_TEMPLATE_META.name,
    mode: requestedMode,
    selectedKeys,
    status: 'running',
    currentStage: stages[1] || 'validating',
    stages,
    completedStages: ['preparing'],
    safetyBackupId: null,
    draftOnly: isDraftMode,
    note: req.note || `Imported ${selectedKeys.length} selected group(s) (${requestedMode})`,
    importedByEmail: actor.email,
    importedByName: actor.name,
    createdCounts: {},
    updatedCounts: {},
    skippedCounts: {},
    createdIds: {},
    warnings: [],
    validation: null,
    errorMessage: null,
    publishedAt: null,
    rolledBackAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await repo.createHomeImportJob(job);
  await repo.appendAuditLog({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorName: actor.name,
    action: 'home.template.import.started',
    entityType: 'home_layout',
    entityId: job.id,
    summary: `Started staged import of "${ORIGINAL_TEMPLATE_META.name}" (${requestedMode})`,
    iconType: 'home',
    createdAt: 'Just now',
  });

  const progressPercent = Math.round((job.completedStages.length / Math.max(1, job.stages.length)) * 100);
  return {
    ok: true,
    job,
    importEntry: jobToHistoryEntry(job),
    progressPercent,
  };
}

export async function stepHomeTemplateImport(
  repo: CmsRepository,
  jobId: string,
  actor: Pick<UserRecord, 'email' | 'name'>,
  opts?: ValidateTemplateOptions
): Promise<HomeImportStepResponse> {
  const existingJob = await repo.getHomeImportJob(jobId);
  if (!existingJob) {
    throw new Error('Import job not found.');
  }

  if (['applied', 'staged_draft', 'published', 'cancelled', 'rolled_back'].includes(existingJob.status)) {
    return {
      ok: true,
      done: true,
      stageExecuted: existingJob.currentStage,
      stageLabel: getStageLabel(existingJob.currentStage),
      progressPercent: 100,
      job: existingJob,
      importEntry: jobToHistoryEntry(existingJob),
    };
  }

  const job: HomeImportJob = {
    ...existingJob,
    status: 'running',
    errorMessage: null,
    completedStages: [...existingJob.completedStages],
    createdCounts: { ...existingJob.createdCounts },
    updatedCounts: { ...existingJob.updatedCounts },
    skippedCounts: { ...existingJob.skippedCounts },
    createdIds: { ...existingJob.createdIds },
    warnings: [...existingJob.warnings],
  };

  const completedSet = new Set<HomeImportStageKey>(job.completedStages);
  const nextStage = job.stages.find((s) => !completedSet.has(s)) || 'completed';
  job.currentStage = nextStage;

  const isDraftMode = job.draftOnly || job.mode === 'draft_only';
  const overwriteExisting = job.mode === 'restore_original';
  const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: false });
  const nowIso = new Date().toISOString();

  const bump = (bucket: Record<string, number>, key: string, amount = 1) => {
    bucket[key] = (bucket[key] || 0) + amount;
  };
  const trackCreated = (key: string, id: string) => {
    if (!job.createdIds[key]) job.createdIds[key] = [];
    if (!job.createdIds[key].includes(id)) job.createdIds[key].push(id);
  };

  let draftLayoutOut: HomeLayoutDocument | undefined;
  let settingsOut: SiteSettings | undefined;

  try {
    if (nextStage === 'validating') {
      const validation = await validateHomeTemplate(repo, job.templateId, opts);
      job.validation = validation;
      const warnTexts = validation.warnings.map((w) => `${w.title}: ${w.detail}`);
      job.warnings = Array.from(new Set([...job.warnings, ...warnTexts]));
    } else if (nextStage === 'creating_backup') {
      const { record } = await repo.createPersistedBackup(
        actor.email,
        'pre-restore',
        `Pre-import safety snapshot (${job.templateName}, ${job.mode}, job ${job.id})`
      );
      job.safetyBackupId = record.id;
    } else if (nextStage === 'importing_settings') {
      const [liveSettings, liveDraft, liveMedia] = await Promise.all([
        repo.getSiteSettings(),
        repo.getDraftHomeLayout(),
        repo.listMedia(),
      ]);
      const items: HomeImportItemRecord[] = [];
      const sel = new Set(job.selectedKeys);

      // Stage settings change in ledger; apply live settings ONLY at finalizing_homepage (non-draft) or publish (draft)
      const mergedSettings = mergeSelectiveSiteSettings(liveSettings, bundle.settings, job.selectedKeys, job.mode);
      if (mergedSettings.changed) {
        const cleanBefore = JSON.parse(JSON.stringify(liveSettings)) as SiteSettings;
        const cleanAfter = JSON.parse(JSON.stringify(mergedSettings.nextSettings)) as SiteSettings;
        items.push({
          id: makeItemId(job.id, 'settings', 'site_settings'),
          jobId: job.id,
          entityType: 'settings',
          entityId: 'site_settings',
          operation: 'updated',
          intendedStatus: 'apply_on_finalize',
          beforeJson: JSON.stringify(cleanBefore),
          afterJson: JSON.stringify(cleanAfter),
          beforeHash: computeRecordContentHash(cleanBefore),
          afterHash: computeRecordContentHash(cleanAfter),
          rolledBack: false,
          createdAt: nowIso,
        });
        bump(job.updatedCounts, 'settings');
      }

      const touchesHomeDraft = job.selectedKeys.some(
        (k) =>
          k.startsWith('layout.') ||
          k === 'collection.categories' ||
          k === 'identity.siteName' ||
          k === 'identity.tagline' ||
          k === 'identity.bio' ||
          k === 'identity.logo' ||
          k === 'identity.heroPortrait' ||
          k === 'identity.heroBackground' ||
          k === 'identity.aboutMe'
      );
      if (touchesHomeDraft) {
        const mergedDraft = mergeSelectiveHomeLayout(
          liveDraft,
          bundle.homeLayout,
          job.selectedKeys,
          job.mode,
          actor.name
        );
        const savedDraft = await repo.saveDraftHomeLayout(mergedDraft);
        draftLayoutOut = savedDraft;
        bump(job.updatedCounts, 'homeDraftBlocks');
        items.push({
          id: makeItemId(job.id, 'home_draft', 'home-draft-current'),
          jobId: job.id,
          entityType: 'home_draft',
          entityId: 'home-draft-current',
          operation: 'updated',
          intendedStatus: 'draft',
          beforeJson: JSON.stringify(liveDraft),
          afterJson: JSON.stringify(savedDraft),
          beforeHash: computeRecordContentHash(liveDraft),
          afterHash: computeRecordContentHash(savedDraft),
          rolledBack: false,
          createdAt: nowIso,
        });
      }

      if (sel.has('collection.media')) {
        const byId = new Map(liveMedia.map((m) => [m.id, m]));
        const byUrl = new Map(liveMedia.map((m) => [m.url, m]));
        const toUpsert: MediaAssetRecord[] = [];
        for (const tpl of bundle.mediaAssets) {
          const existing = byId.get(tpl.id) || byUrl.get(tpl.url);
          if (existing) {
            if (overwriteExisting) {
              const nextRec: MediaAssetRecord = { ...tpl, id: existing.id };
              toUpsert.push(nextRec);
              bump(job.updatedCounts, 'media');
              items.push({
                id: makeItemId(job.id, 'media', nextRec.id),
                jobId: job.id,
                entityType: 'media',
                entityId: nextRec.id,
                operation: 'updated',
                beforeJson: JSON.stringify(existing),
                afterJson: JSON.stringify(nextRec),
                beforeHash: computeRecordContentHash(existing),
                afterHash: computeRecordContentHash(nextRec),
                rolledBack: false,
                createdAt: nowIso,
              });
            } else {
              bump(job.skippedCounts, 'media');
            }
          } else {
            const nextRec: MediaAssetRecord = { ...tpl };
            toUpsert.push(nextRec);
            bump(job.createdCounts, 'media');
            trackCreated('media', nextRec.id);
            items.push({
              id: makeItemId(job.id, 'media', nextRec.id),
              jobId: job.id,
              entityType: 'media',
              entityId: nextRec.id,
              operation: 'created',
              beforeJson: null,
              afterJson: JSON.stringify(nextRec),
              beforeHash: null,
              afterHash: computeRecordContentHash(nextRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          }
        }
        await repo.upsertMediaBatch(toUpsert);
      }

      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_articles') {
      const liveArticles = await repo.listArticles();
      const byId = new Map(liveArticles.map((a) => [a.id, a]));
      const bySlug = new Map(liveArticles.map((a) => [a.slug.toLowerCase(), a]));
      const toUpsert: ArticleRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.articles) {
        const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            // Preserve live statistics and keep non-public until finalize if currently non-public
            const stagedRec: ArticleRecord = {
              ...tpl,
              id: existing.id,
              views: existing.views ?? 0,
              status: 'draft',
              scheduledAt: null,
              updatedAt: nowIso,
            };
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'articles');
            items.push({
              id: makeItemId(job.id, 'articles', existing.id),
              jobId: job.id,
              entityType: 'articles',
              entityId: existing.id,
              operation: 'updated',
              intendedStatus: tpl.status,
              intendedScheduledAt: tpl.scheduledAt ?? null,
              intendedPublishedAt: tpl.publishedAt ?? null,
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(stagedRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(stagedRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'articles');
          }
        } else {
          // Stage newly imported records strictly as draft with views reset to 0
          const stagedRec: ArticleRecord = {
            ...tpl,
            status: 'draft',
            views: 0,
            scheduledAt: null,
            publishedAt: null,
            updatedAt: nowIso,
          };
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'articles');
          trackCreated('articles', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'articles', stagedRec.id),
            jobId: job.id,
            entityType: 'articles',
            entityId: stagedRec.id,
            operation: 'created',
            intendedStatus: tpl.status,
            intendedScheduledAt: tpl.scheduledAt ?? null,
            intendedPublishedAt: tpl.publishedAt ?? null,
            beforeJson: null,
            afterJson: JSON.stringify(stagedRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(stagedRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertArticlesBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_pages') {
      const livePages = await repo.listPages(true);
      const byId = new Map(livePages.map((p) => [p.id, p]));
      const bySlug = new Map(livePages.map((p) => [p.slug.toLowerCase(), p]));
      const toUpsert: PageRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.pages) {
        const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            const stagedRec: PageRecord = { ...tpl, id: existing.id, status: 'draft', updatedAt: nowIso };
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'pages');
            items.push({
              id: makeItemId(job.id, 'pages', existing.id),
              jobId: job.id,
              entityType: 'pages',
              entityId: existing.id,
              operation: 'updated',
              intendedStatus: tpl.status,
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(stagedRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(stagedRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'pages');
          }
        } else {
          const stagedRec: PageRecord = { ...tpl, status: 'draft', updatedAt: nowIso };
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'pages');
          trackCreated('pages', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'pages', stagedRec.id),
            jobId: job.id,
            entityType: 'pages',
            entityId: stagedRec.id,
            operation: 'created',
            intendedStatus: tpl.status,
            beforeJson: null,
            afterJson: JSON.stringify(stagedRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(stagedRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertPagesBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_videos') {
      const liveVideos = await repo.listVideos(true);
      const byId = new Map(liveVideos.map((v) => [v.id, v]));
      const bySlug = new Map(liveVideos.map((v) => [v.slug.toLowerCase(), v]));
      const toUpsert: VideoRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.videos) {
        const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            const stagedRec: VideoRecord = { ...tpl, id: existing.id, views: existing.views ?? 0, status: 'draft' };
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'videos');
            items.push({
              id: makeItemId(job.id, 'videos', existing.id),
              jobId: job.id,
              entityType: 'videos',
              entityId: existing.id,
              operation: 'updated',
              intendedStatus: tpl.status,
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(stagedRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(stagedRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'videos');
          }
        } else {
          const stagedRec: VideoRecord = { ...tpl, views: 0, status: 'draft' };
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'videos');
          trackCreated('videos', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'videos', stagedRec.id),
            jobId: job.id,
            entityType: 'videos',
            entityId: stagedRec.id,
            operation: 'created',
            intendedStatus: tpl.status,
            beforeJson: null,
            afterJson: JSON.stringify(stagedRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(stagedRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertVideosBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_gallery_albums') {
      const liveAlbums = await repo.listGalleryAlbums(true);
      const byId = new Map(liveAlbums.map((a) => [a.id, a]));
      const bySlug = new Map(liveAlbums.map((a) => [a.slug.toLowerCase(), a]));
      const toUpsert: GalleryAlbumRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.albums) {
        const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            const normExisting = normalizeRecordForHash('gallery_albums', existing);
            const stagedRec: GalleryAlbumRecord = { ...tpl, id: existing.id, status: 'draft', photos: undefined, photoCount: undefined };
            const normAfter = normalizeRecordForHash('gallery_albums', stagedRec);
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'galleryAlbums');
            items.push({
              id: makeItemId(job.id, 'gallery_albums', existing.id),
              jobId: job.id,
              entityType: 'gallery_albums',
              entityId: existing.id,
              operation: 'updated',
              intendedStatus: tpl.status,
              beforeJson: JSON.stringify(normExisting),
              afterJson: JSON.stringify(normAfter),
              beforeHash: computeRecordContentHash(normExisting),
              afterHash: computeRecordContentHash(normAfter),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'galleryAlbums');
          }
        } else {
          const stagedRec: GalleryAlbumRecord = { ...tpl, status: 'draft', photos: [], photoCount: 0 };
          const normAfter = normalizeRecordForHash('gallery_albums', stagedRec);
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'galleryAlbums');
          trackCreated('galleryAlbums', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'gallery_albums', stagedRec.id),
            jobId: job.id,
            entityType: 'gallery_albums',
            entityId: stagedRec.id,
            operation: 'created',
            intendedStatus: tpl.status,
            beforeJson: null,
            afterJson: JSON.stringify(normAfter),
            beforeHash: null,
            afterHash: computeRecordContentHash(normAfter),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertGalleryAlbumsBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_photographs') {
      const liveAlbums = await repo.listGalleryAlbums(true);
      const livePhotos = liveAlbums.flatMap((a) => a.photos || []);
      const byId = new Map(livePhotos.map((p) => [p.id, p]));
      const byComposite = new Set(livePhotos.map((p) => `${p.albumId}::${p.imageUrl}`));

      const effectiveAlbumIdMap = new Map<string, string>();
      const liveById = new Map(liveAlbums.map((a) => [a.id, a.id]));
      const liveBySlug = new Map(liveAlbums.map((a) => [a.slug.toLowerCase(), a.id]));
      for (const tplAlb of bundle.albums) {
        const matched = liveById.get(tplAlb.id) || liveBySlug.get(tplAlb.slug.toLowerCase());
        if (matched) effectiveAlbumIdMap.set(tplAlb.id, matched);
      }

      const toUpsert: GalleryPhotoRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.photos) {
        const targetAlbumId = effectiveAlbumIdMap.get(tpl.albumId);
        if (!targetAlbumId) {
          bump(job.skippedCounts, 'galleryPhotos');
          job.warnings.push(`Skipped gallery photo "${tpl.title}" because parent album "${tpl.albumId}" is missing.`);
          continue;
        }
        const existing = byId.get(tpl.id);
        if (existing || byComposite.has(`${targetAlbumId}::${tpl.imageUrl}`)) {
          if (overwriteExisting && existing) {
            const nextRec: GalleryPhotoRecord = { ...tpl, id: existing.id, albumId: existing.albumId };
            toUpsert.push(nextRec);
            bump(job.updatedCounts, 'galleryPhotos');
            items.push({
              id: makeItemId(job.id, 'gallery_photos', existing.id),
              jobId: job.id,
              entityType: 'gallery_photos',
              entityId: existing.id,
              operation: 'updated',
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(nextRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(nextRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'galleryPhotos');
          }
        } else {
          const nextRec: GalleryPhotoRecord = { ...tpl, albumId: targetAlbumId };
          toUpsert.push(nextRec);
          bump(job.createdCounts, 'galleryPhotos');
          trackCreated('galleryPhotos', nextRec.id);
          items.push({
            id: makeItemId(job.id, 'gallery_photos', nextRec.id),
            jobId: job.id,
            entityType: 'gallery_photos',
            entityId: nextRec.id,
            operation: 'created',
            beforeJson: null,
            afterJson: JSON.stringify(nextRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(nextRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertGalleryPhotosBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_documents') {
      const liveDocs = await repo.listDocuments(true);
      const byId = new Map(liveDocs.map((d) => [d.id, d]));
      const bySlug = new Map(liveDocs.map((d) => [d.slug.toLowerCase(), d]));
      const toUpsert: DocumentRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.documents) {
        const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            const stagedRec: DocumentRecord = { ...tpl, id: existing.id, downloads: existing.downloads ?? 0, status: 'draft' };
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'documents');
            items.push({
              id: makeItemId(job.id, 'documents', existing.id),
              jobId: job.id,
              entityType: 'documents',
              entityId: existing.id,
              operation: 'updated',
              intendedStatus: tpl.status,
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(stagedRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(stagedRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'documents');
          }
        } else {
          const stagedRec: DocumentRecord = { ...tpl, downloads: 0, status: 'draft' };
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'documents');
          trackCreated('documents', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'documents', stagedRec.id),
            jobId: job.id,
            entityType: 'documents',
            entityId: stagedRec.id,
            operation: 'created',
            intendedStatus: tpl.status,
            beforeJson: null,
            afterJson: JSON.stringify(stagedRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(stagedRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertDocumentsBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_announcements') {
      const liveAnns = await repo.listAnnouncements(false);
      const byId = new Map(liveAnns.map((an) => [an.id, an]));
      const bySig = new Map(liveAnns.map((an) => [`${an.label}:${an.text}`.toLowerCase(), an]));
      const toUpsert: AnnouncementRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.announcements) {
        const existing = byId.get(tpl.id) || bySig.get(`${tpl.label}:${tpl.text}`.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            const stagedRec: AnnouncementRecord = { ...tpl, id: existing.id, active: false };
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'announcements');
            items.push({
              id: makeItemId(job.id, 'announcements', existing.id),
              jobId: job.id,
              entityType: 'announcements',
              entityId: existing.id,
              operation: 'updated',
              intendedActive: tpl.active,
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(stagedRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(stagedRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'announcements');
          }
        } else {
          const stagedRec: AnnouncementRecord = { ...tpl, active: false };
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'announcements');
          trackCreated('announcements', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'announcements', stagedRec.id),
            jobId: job.id,
            entityType: 'announcements',
            entityId: stagedRec.id,
            operation: 'created',
            intendedActive: tpl.active,
            beforeJson: null,
            afterJson: JSON.stringify(stagedRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(stagedRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertAnnouncementsBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'importing_ad_slots') {
      const liveAds = await repo.listAdSlots();
      const byId = new Map(liveAds.map((ad) => [ad.id, ad]));
      const byKey = new Map(liveAds.map((ad) => [ad.slotKey.toLowerCase(), ad]));
      const toUpsert: AdSlotRecord[] = [];
      const items: HomeImportItemRecord[] = [];

      for (const tpl of bundle.adSlots) {
        const existing = byId.get(tpl.id) || byKey.get(tpl.slotKey.toLowerCase());
        if (existing) {
          if (overwriteExisting) {
            const stagedRec: AdSlotRecord = {
              ...tpl,
              id: existing.id,
              enabled: false,
              alignment: tpl.alignment || 'center',
              impressions: existing.impressions ?? 0,
              clicks: existing.clicks ?? 0,
            };
            toUpsert.push(stagedRec);
            bump(job.updatedCounts, 'adSlots');
            items.push({
              id: makeItemId(job.id, 'ad_slots', existing.id),
              jobId: job.id,
              entityType: 'ad_slots',
              entityId: existing.id,
              operation: 'updated',
              intendedEnabled: tpl.enabled,
              beforeJson: JSON.stringify(existing),
              afterJson: JSON.stringify(stagedRec),
              beforeHash: computeRecordContentHash(existing),
              afterHash: computeRecordContentHash(stagedRec),
              rolledBack: false,
              createdAt: nowIso,
            });
          } else {
            bump(job.skippedCounts, 'adSlots');
          }
        } else {
          const stagedRec: AdSlotRecord = {
            ...tpl,
            enabled: false,
            alignment: tpl.alignment || 'center',
            impressions: 0,
            clicks: 0,
          };
          toUpsert.push(stagedRec);
          bump(job.createdCounts, 'adSlots');
          trackCreated('adSlots', stagedRec.id);
          items.push({
            id: makeItemId(job.id, 'ad_slots', stagedRec.id),
            jobId: job.id,
            entityType: 'ad_slots',
            entityId: stagedRec.id,
            operation: 'created',
            intendedEnabled: tpl.enabled,
            beforeJson: null,
            afterJson: JSON.stringify(stagedRec),
            beforeHash: null,
            afterHash: computeRecordContentHash(stagedRec),
            rolledBack: false,
            createdAt: nowIso,
          });
        }
      }

      await repo.upsertAdSlotsBatch(toUpsert);
      await repo.upsertHomeImportItemsBatch(items);
    } else if (nextStage === 'finalizing_homepage') {
      if (!isDraftMode) {
        const items = await repo.listHomeImportItems(job.id, { onlyPendingRollback: true });
        const settingsItem = items.find((i) => i.entityType === 'settings');
        let promotedSettingsItem: HomeImportItemRecord | null = null;
        if (settingsItem) {
          const parsedNext = JSON.parse(settingsItem.afterJson) as SiteSettings;
          settingsOut = await repo.updateSiteSettings(parsedNext);
          promotedSettingsItem = {
            ...settingsItem,
            intendedStatus: 'applied',
            afterJson: JSON.stringify(settingsOut),
            afterHash: computeRecordContentHash(settingsOut),
          };
        }

        const displayDate = formatDisplayDateKathmandu();
        const articlePublishes: Array<{ id: string; publishedAt: string }> = [];
        const articleSchedules: Array<{ id: string; scheduledAt: string; publishedAt?: string | null }> = [];
        const videoIds: string[] = [];
        const albumIds: string[] = [];
        const documentIds: string[] = [];
        const pageIds: string[] = [];
        const announcementActivateIds: string[] = [];
        const adSlotEnableIds: string[] = [];
        const updatedLedgerItems: HomeImportItemRecord[] = promotedSettingsItem ? [promotedSettingsItem] : [];

        for (const it of items) {
          if (it.entityType === 'articles') {
            if (it.intendedStatus === 'published') {
              const parsed = JSON.parse(it.afterJson) as ArticleRecord;
              const effectivePublishedAt = it.intendedPublishedAt || parsed.publishedAt || displayDate;
              articlePublishes.push({ id: it.entityId, publishedAt: effectivePublishedAt });
              const promoted = { ...parsed, status: 'published' as const, publishedAt: effectivePublishedAt };
              updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
            } else if (it.intendedStatus === 'scheduled' && it.intendedScheduledAt) {
              articleSchedules.push({
                id: it.entityId,
                scheduledAt: it.intendedScheduledAt,
                publishedAt: it.intendedPublishedAt ?? null,
              });
              const parsed = JSON.parse(it.afterJson) as ArticleRecord;
              const scheduled = {
                ...parsed,
                status: 'scheduled' as const,
                scheduledAt: it.intendedScheduledAt,
                publishedAt: it.intendedPublishedAt ?? null,
              };
              updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(scheduled), afterHash: computeRecordContentHash(scheduled) });
            }
          } else if (it.entityType === 'videos' && it.intendedStatus === 'published') {
            videoIds.push(it.entityId);
            const parsed = JSON.parse(it.afterJson) as VideoRecord;
            const promoted = { ...parsed, status: 'published' as const };
            updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
          } else if (it.entityType === 'gallery_albums' && it.intendedStatus === 'published') {
            albumIds.push(it.entityId);
            const parsed = JSON.parse(it.afterJson) as GalleryAlbumRecord;
            const promoted = normalizeRecordForHash('gallery_albums', { ...parsed, status: 'published' as const });
            updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
          } else if (it.entityType === 'documents' && it.intendedStatus === 'published') {
            documentIds.push(it.entityId);
            const parsed = JSON.parse(it.afterJson) as DocumentRecord;
            const promoted = { ...parsed, status: 'published' as const };
            updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
          } else if (it.entityType === 'pages' && it.intendedStatus === 'published') {
            pageIds.push(it.entityId);
            const parsed = JSON.parse(it.afterJson) as PageRecord;
            const promoted = { ...parsed, status: 'published' as const };
            updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
          } else if (it.entityType === 'announcements' && it.intendedActive === true) {
            announcementActivateIds.push(it.entityId);
            const parsed = JSON.parse(it.afterJson) as AnnouncementRecord;
            const promoted = { ...parsed, active: true };
            updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
          } else if (it.entityType === 'ad_slots' && it.intendedEnabled === true) {
            adSlotEnableIds.push(it.entityId);
            const parsed = JSON.parse(it.afterJson) as AdSlotRecord;
            const promoted = { ...parsed, enabled: true };
            updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
          }
        }

        await repo.promoteImportedItemsBatch({
          articlePublishes,
          articlePublishDisplayDate: displayDate,
          articleSchedules,
          videoIds,
          albumIds,
          documentIds,
          pageIds,
          announcementActivateIds,
          adSlotEnableIds,
        });
        await repo.upsertHomeImportItemsBatch(updatedLedgerItems);
      }
    } else if (nextStage === 'completed') {
      job.status = isDraftMode ? 'staged_draft' : 'applied';
      await repo.appendAuditLog({
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        actorEmail: actor.email,
        actorName: actor.name,
        action: 'home.template.import',
        entityType: 'home_layout',
        entityId: job.id,
        summary: `Imported "${ORIGINAL_TEMPLATE_META.name}" (${job.mode}) · safety backup ${job.safetyBackupId || 'none'}`,
        iconType: 'home',
        createdAt: 'Just now',
      });
    }

    if (!completedSet.has(nextStage)) {
      job.completedStages.push(nextStage);
      completedSet.add(nextStage);
    }

    const followingStage = job.stages.find((s) => !completedSet.has(s));
    const done = !followingStage;
    job.currentStage = followingStage || 'completed';
    if (done && job.status === 'running') {
      job.status = isDraftMode ? 'staged_draft' : 'applied';
    }

    const savedJob = await repo.updateHomeImportJob(job);
    const progressPercent = Math.round((savedJob.completedStages.length / Math.max(1, savedJob.stages.length)) * 100);

    if (done && !draftLayoutOut) {
      draftLayoutOut = await repo.getDraftHomeLayout();
    }
    if (done && !settingsOut) {
      settingsOut = await repo.getSiteSettings();
    }

    return {
      ok: true,
      done,
      stageExecuted: nextStage,
      stageLabel: getStageLabel(nextStage),
      progressPercent: done ? 100 : progressPercent,
      job: savedJob,
      importEntry: jobToHistoryEntry(savedJob),
      draftLayout: draftLayoutOut,
      settings: settingsOut,
    };
  } catch (err) {
    const failedJob: HomeImportJob = {
      ...job,
      status: 'failed',
      errorMessage: (err as Error).message || 'Stage execution failed',
    };
    await repo.updateHomeImportJob(failedJob);
    throw err;
  }
}

export async function cancelHomeTemplateImportStep(
  repo: CmsRepository,
  jobId: string,
  actor: Pick<UserRecord, 'email' | 'name'>
): Promise<{
  ok: boolean;
  done: boolean;
  remainingItems: number;
  job: HomeImportJob;
  importEntry: HomeImportHistoryEntry;
}> {
  const existingJob = await repo.getHomeImportJob(jobId);
  if (!existingJob) {
    throw new Error('Import job not found.');
  }
  const job: HomeImportJob = {
    ...existingJob,
    status: 'cancelled',
    errorMessage: 'Cancelled by owner; staged partial changes reverted.',
  };

  const pendingItems = await repo.listHomeImportItems(jobId, { onlyPendingRollback: true });
  if (pendingItems.length === 0) {
    const saved = await repo.updateHomeImportJob(job);
    return { ok: true, done: true, remainingItems: 0, job: saved, importEntry: jobToHistoryEntry(saved) };
  }

  // Undo at most 3 entity types per request in dependency-safe order
  const rollbackResult = await processBoundedRollbackChunk(repo, job, pendingItems, {}, 3);
  if (rollbackResult.remainingItems === 0) {
    await repo.appendAuditLog({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      actorEmail: actor.email,
      actorName: actor.name,
      action: 'home.template.import.cancelled',
      entityType: 'home_layout',
      entityId: job.id,
      summary: `Cancelled import ${job.id} and reverted staged partial changes`,
      iconType: 'home',
      createdAt: 'Just now',
    });
  }

  const saved = await repo.updateHomeImportJob({
    ...job,
    status: 'cancelled',
  });
  return {
    ok: true,
    done: rollbackResult.remainingItems === 0,
    remainingItems: rollbackResult.remainingItems,
    job: saved,
    importEntry: jobToHistoryEntry(saved),
  };
}

export async function executeHomeTemplateImport(
  repo: CmsRepository,
  req: HomeImportExecuteRequest,
  actor: Pick<UserRecord, 'email' | 'name'>,
  opts?: ValidateTemplateOptions | ((assetPath: string) => boolean)
): Promise<HomeImportExecuteResult> {
  const normalizedOpts: ValidateTemplateOptions | undefined =
    typeof opts === 'function' ? { existingAssetChecker: opts } : opts;
  const started = await startHomeTemplateImport(repo, req, actor);
  let lastStep: HomeImportStepResponse | null = null;
  let guard = 0;
  while (guard < 20) {
    guard += 1;
    lastStep = await stepHomeTemplateImport(repo, started.job.id, actor, normalizedOpts);
    if (lastStep.done) break;
  }
  const finalJob = lastStep?.job || started.job;
  const draftLayout = lastStep?.draftLayout || (await repo.getDraftHomeLayout());
  const settings = lastStep?.settings || (await repo.getSiteSettings());
  return {
    ok: true,
    importEntry: jobToHistoryEntry(finalJob),
    draftLayout,
    settings,
    createdCounts: finalJob.createdCounts,
    updatedCounts: finalJob.updatedCounts,
    skippedCounts: finalJob.skippedCounts,
    warnings: finalJob.warnings,
    safetyBackupId: finalJob.safetyBackupId || '',
  };
}

export async function publishImportedHomeAndContent(
  repo: CmsRepository,
  params: { importId?: string; note?: string; approveScheduledIds?: string[] },
  actor: Pick<UserRecord, 'email' | 'name'>
) {
  let job: HomeImportJob | null = null;
  if (params.importId) {
    job = await repo.getHomeImportJob(params.importId);
  } else {
    const jobs = await repo.listHomeImportJobs(12);
    job = jobs.find((j) => ['staged_draft', 'applied', 'published'].includes(j.status)) || null;
  }

  const [currentSettings, priorPublishedLayout] = await Promise.all([
    repo.getSiteSettings(),
    repo.getPublishedHomeLayout(),
  ]);

  let nextSettings = currentSettings;
  let promotedCount = 0;
  const approveScheduledSet = new Set(params.approveScheduledIds || []);
  const displayDate = formatDisplayDateKathmandu();

  if (job) {
    const items = await repo.listHomeImportItems(job.id, { onlyPendingRollback: true });

    // Apply staged settings change if draftOnly import had deferred site_settings
    const settingsItem = items.find((i) => i.entityType === 'settings');
    let promotedSettingsItem: HomeImportItemRecord | null = null;
    if (settingsItem && settingsItem.intendedStatus === 'apply_on_finalize') {
      const parsedNext = JSON.parse(settingsItem.afterJson) as SiteSettings;
      nextSettings = await repo.updateSiteSettings(parsedNext);
      promotedSettingsItem = {
        ...settingsItem,
        intendedStatus: 'applied',
        afterJson: JSON.stringify(nextSettings),
        afterHash: computeRecordContentHash(nextSettings),
      };
    }

    const articlePublishes: Array<{ id: string; publishedAt: string }> = [];
    const articleSchedules: Array<{ id: string; scheduledAt: string; publishedAt?: string | null }> = [];
    const approvedScheduledArticleIds: string[] = [];
    const videoIds: string[] = [];
    const albumIds: string[] = [];
    const documentIds: string[] = [];
    const pageIds: string[] = [];
    const announcementActivateIds: string[] = [];
    const adSlotEnableIds: string[] = [];
    const updatedLedgerItems: HomeImportItemRecord[] = promotedSettingsItem ? [promotedSettingsItem] : [];

    for (const it of items) {
      if (it.entityType === 'articles') {
        if (it.intendedStatus === 'published' || approveScheduledSet.has(it.entityId)) {
          if (it.intendedStatus === 'scheduled' && approveScheduledSet.has(it.entityId)) {
            approvedScheduledArticleIds.push(it.entityId);
          }
          const parsed = JSON.parse(it.afterJson) as ArticleRecord;
          const effectivePublishedAt = it.intendedPublishedAt || parsed.publishedAt || displayDate;
          articlePublishes.push({ id: it.entityId, publishedAt: effectivePublishedAt });
          const promoted: ArticleRecord = {
            ...parsed,
            status: 'published',
            scheduledAt: null,
            publishedAt: effectivePublishedAt,
          };
          updatedLedgerItems.push({
            ...it,
            intendedStatus: approveScheduledSet.has(it.entityId) ? 'scheduled_approved' : it.intendedStatus,
            afterJson: JSON.stringify(promoted),
            afterHash: computeRecordContentHash(promoted),
          });
        } else if (it.intendedStatus === 'scheduled' && it.intendedScheduledAt) {
          // Restore scheduled status with future scheduledAt intact — never auto-publish without owner approval
          articleSchedules.push({
            id: it.entityId,
            scheduledAt: it.intendedScheduledAt,
            publishedAt: it.intendedPublishedAt ?? null,
          });
          const parsed = JSON.parse(it.afterJson) as ArticleRecord;
          const scheduled: ArticleRecord = {
            ...parsed,
            status: 'scheduled',
            scheduledAt: it.intendedScheduledAt,
            publishedAt: it.intendedPublishedAt ?? null,
          };
          updatedLedgerItems.push({
            ...it,
            afterJson: JSON.stringify(scheduled),
            afterHash: computeRecordContentHash(scheduled),
          });
        }
        // Notice: items with intendedStatus === 'draft' are deliberately NOT published
      } else if (it.entityType === 'videos' && it.intendedStatus === 'published') {
        videoIds.push(it.entityId);
        const parsed = JSON.parse(it.afterJson) as VideoRecord;
        const promoted = { ...parsed, status: 'published' as const };
        updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
      } else if (it.entityType === 'gallery_albums' && it.intendedStatus === 'published') {
        albumIds.push(it.entityId);
        const parsed = JSON.parse(it.afterJson) as GalleryAlbumRecord;
        const promoted = normalizeRecordForHash('gallery_albums', { ...parsed, status: 'published' as const });
        updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
      } else if (it.entityType === 'documents' && it.intendedStatus === 'published') {
        documentIds.push(it.entityId);
        const parsed = JSON.parse(it.afterJson) as DocumentRecord;
        const promoted = { ...parsed, status: 'published' as const };
        updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
      } else if (it.entityType === 'pages' && it.intendedStatus === 'published') {
        pageIds.push(it.entityId);
        const parsed = JSON.parse(it.afterJson) as PageRecord;
        const promoted = { ...parsed, status: 'published' as const };
        updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
      } else if (it.entityType === 'announcements' && it.intendedActive === true) {
        announcementActivateIds.push(it.entityId);
        const parsed = JSON.parse(it.afterJson) as AnnouncementRecord;
        const promoted = { ...parsed, active: true };
        updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
      } else if (it.entityType === 'ad_slots' && it.intendedEnabled === true) {
        adSlotEnableIds.push(it.entityId);
        const parsed = JSON.parse(it.afterJson) as AdSlotRecord;
        const promoted = { ...parsed, enabled: true };
        updatedLedgerItems.push({ ...it, afterJson: JSON.stringify(promoted), afterHash: computeRecordContentHash(promoted) });
      }
    }

    promotedCount = await repo.promoteImportedItemsBatch({
      articlePublishes,
      articlePublishDisplayDate: displayDate,
      articleSchedules,
      videoIds,
      albumIds,
      documentIds,
      pageIds,
      announcementActivateIds,
      adSlotEnableIds,
    });

    if (approvedScheduledArticleIds.length > 0) {
      await repo.clearPendingScheduledApprovalFlag(approvedScheduledArticleIds);
    }

    const publishedLayout = await repo.publishHomeLayout(
      'home-draft-current',
      actor.name,
      params.note || 'Published imported homepage layout'
    );

    const nowIso = new Date().toISOString();
    const existingDraftItem = items.find((i) => i.entityType === 'home_draft');
    if (existingDraftItem) {
      const latestDraftAfterPub = await repo.getDraftHomeLayout();
      updatedLedgerItems.push({
        ...existingDraftItem,
        afterJson: JSON.stringify(latestDraftAfterPub),
        afterHash: computeRecordContentHash(latestDraftAfterPub),
      });
    }
    updatedLedgerItems.push({
      id: makeItemId(job.id, 'home_published', 'home-published-current'),
      jobId: job.id,
      entityType: 'home_published',
      entityId: 'home-published-current',
      operation: 'updated',
      intendedStatus: 'published',
      beforeJson: JSON.stringify(priorPublishedLayout),
      afterJson: JSON.stringify(publishedLayout),
      beforeHash: computeRecordContentHash(priorPublishedLayout),
      afterHash: computeRecordContentHash(publishedLayout),
      rolledBack: false,
      createdAt: nowIso,
    });

    await repo.upsertHomeImportItemsBatch(updatedLedgerItems);

    const savedJob = await repo.updateHomeImportJob({
      ...job,
      status: 'published',
      publishedAt: nowIso,
    });

    await repo.appendAuditLog({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      actorEmail: actor.email,
      actorName: actor.name,
      action: 'home.template.publish',
      entityType: 'home_layout',
      entityId: publishedLayout.id,
      summary: `Published imported homepage v${publishedLayout.versionNumber} (${promotedCount} staged item(s) updated)`,
      iconType: 'home',
      createdAt: 'Just now',
    });

    return {
      ok: true,
      publishedLayout,
      settings: nextSettings,
      promotedCount,
      importEntry: jobToHistoryEntry(savedJob),
    };
  }

  // Fallback if no import job exists yet (publishes current homepage draft)
  const publishedLayout = await repo.publishHomeLayout(
    'home-draft-current',
    actor.name,
    params.note || 'Published homepage layout'
  );
  await repo.appendAuditLog({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorName: actor.name,
    action: 'home.template.publish',
    entityType: 'home_layout',
    entityId: publishedLayout.id,
    summary: `Published homepage v${publishedLayout.versionNumber}`,
    iconType: 'home',
    createdAt: 'Just now',
  });
  return {
    ok: true,
    publishedLayout,
    settings: nextSettings,
    promotedCount: 0,
    importEntry: null,
  };
}

export async function approveScheduledSampleContent(
  repo: CmsRepository,
  params: { articleIds: string[]; publishNow?: boolean },
  actor: Pick<UserRecord, 'email' | 'name'>
): Promise<{ ok: boolean; approvedCount: number }> {
  const ids = Array.isArray(params.articleIds) ? params.articleIds.filter(Boolean) : [];
  if (!ids.length) throw new Error('Select at least one scheduled article to approve.');

  await repo.clearPendingScheduledApprovalFlag(ids);
  if (params.publishNow) {
    const articlesById = await repo.getRecordsByIds('articles', ids);
    const displayDate = formatDisplayDateKathmandu();
    const toPublish: ArticleRecord[] = [];
    for (const id of ids) {
      const rec = articlesById[id] as ArticleRecord | undefined;
      if (rec) {
        toPublish.push({
          ...rec,
          status: 'published',
          scheduledAt: null,
          publishedAt: rec.publishedAt || displayDate,
        });
      }
    }
    await repo.upsertArticlesBatch(toPublish);
  }

  await repo.appendAuditLog({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorName: actor.name,
    action: 'home.template.approve_scheduled',
    entityType: 'articles',
    summary: `Approved ${ids.length} imported scheduled article(s)${params.publishNow ? ' and published now' : ''}`,
    iconType: 'article',
    createdAt: 'Just now',
  });

  return { ok: true, approvedCount: ids.length };
}

export async function inspectHomeImportRollback(
  repo: CmsRepository,
  jobId: string
): Promise<RollbackInspectionReport> {
  const job = await repo.getHomeImportJob(jobId);
  if (!job) {
    throw new Error('Import job not found.');
  }
  const items = await repo.listHomeImportItems(jobId, { onlyPendingRollback: true });

  // Group items by entityType and fetch current live records in 1 query per present entityType
  const byType = new Map<HomeImportEntityType, HomeImportItemRecord[]>();
  for (const it of items) {
    const list = byType.get(it.entityType) || [];
    list.push(it);
    byType.set(it.entityType, list);
  }

  const currentByType = new Map<HomeImportEntityType, Record<string, unknown>>();
  await Promise.all(
    Array.from(byType.entries()).map(async ([entityType, list]) => {
      const recs = await repo.getRecordsByIds(
        entityType,
        list.map((i) => i.entityId)
      );
      currentByType.set(entityType, recs);
    })
  );

  const reportItems: RollbackInspectionItem[] = [];
  let willDeleteCount = 0;
  let willRestoreCount = 0;
  let conflictCount = 0;
  let alreadyMissingCount = 0;

  for (const it of items) {
    const recs = currentByType.get(it.entityType) || {};
    const currentRaw = recs[it.entityId];
    const existsCurrently = Boolean(currentRaw);
    const parsedPre = it.beforeJson ? (JSON.parse(it.beforeJson) as Record<string, unknown>) : null;
    const parsedImported = JSON.parse(it.afterJson) as Record<string, unknown>;
    const normalizedCurrent = existsCurrently ? normalizeRecordForHash(it.entityType, currentRaw) : null;
    const currentHash = normalizedCurrent ? computeRecordContentHash(normalizedCurrent) : null;

    let hasConflict = false;
    let conflictReason: string | undefined;
    let changedFields: RollbackFieldDiff[] = [];

    if (!existsCurrently) {
      alreadyMissingCount += 1;
    } else if (currentHash && currentHash !== it.afterHash) {
      hasConflict = true;
      conflictCount += 1;
      conflictReason = 'Record was edited manually after this import.';
      changedFields = computeFieldDiffs(
        it.entityType,
        parsedPre,
        parsedImported,
        normalizedCurrent as Record<string, unknown>
      );
    } else if (it.operation === 'created') {
      willDeleteCount += 1;
    } else {
      willRestoreCount += 1;
    }

    const recommendedAction: RollbackInspectionItem['recommendedAction'] = !existsCurrently
      ? 'already_removed'
      : hasConflict
        ? 'preserve_manual'
        : it.operation === 'created'
          ? 'delete_created'
          : 'restore_previous';

    reportItems.push({
      itemId: it.id,
      entityType: it.entityType,
      entityId: it.entityId,
      label: getRecordLabel(it.entityType, currentRaw || parsedImported, it.entityId),
      operation: it.operation,
      existsCurrently,
      hasConflict,
      conflictReason,
      recommendedAction,
      changedFields,
    });
  }

  return {
    jobId: job.id,
    templateName: job.templateName,
    importedAt: job.createdAt,
    status: job.status,
    safetyBackupId: job.safetyBackupId,
    canRollbackCleanly: conflictCount === 0,
    summary: {
      totalTrackedItems: items.length,
      willDeleteCount,
      willRestoreCount,
      conflictCount,
      alreadyMissingCount,
    },
    items: reportItems,
  };
}

async function processBoundedRollbackChunk(
  repo: CmsRepository,
  job: HomeImportJob,
  pendingItems: HomeImportItemRecord[],
  conflictResolutions: Record<string, RollbackConflictResolution>,
  maxEntityTypesPerStep = 3
): Promise<{
  deletedCount: number;
  restoredCount: number;
  preservedManualCount: number;
  remainingItems: number;
  processedTypes: HomeImportEntityType[];
}> {
  const byType = new Map<HomeImportEntityType, HomeImportItemRecord[]>();
  for (const it of pendingItems) {
    const arr = byType.get(it.entityType) || [];
    arr.push(it);
    byType.set(it.entityType, arr);
  }

  const orderedPresentTypes = ROLLBACK_ENTITY_ORDER.filter((t) => byType.has(t));
  const targetTypes = orderedPresentTypes.slice(0, maxEntityTypesPerStep);

  let deletedCount = 0;
  let restoredCount = 0;
  let preservedManualCount = 0;
  const processedItemIds: string[] = [];

  for (const entityType of targetTypes) {
    const items = byType.get(entityType) || [];
    const currentById = await repo.getRecordsByIds(
      entityType,
      items.map((i) => i.entityId)
    );

    const deleteIds: string[] = [];
    const restoreRecords: unknown[] = [];

    for (const it of items) {
      processedItemIds.push(it.id);
      const currentRaw = currentById[it.entityId];
      if (!currentRaw) {
        continue;
      }

      const normalizedCurrent = normalizeRecordForHash(entityType, currentRaw);
      const currentHash = computeRecordContentHash(normalizedCurrent);
      const hasConflict = currentHash !== it.afterHash;
      const resolution =
        conflictResolutions[it.id] ||
        conflictResolutions[`${it.entityType}:${it.entityId}`] ||
        conflictResolutions[it.entityId] ||
        'preserve_manual';

      if (hasConflict && resolution !== 'restore_pre_import') {
        preservedManualCount += 1;
        continue;
      }

      if (it.operation === 'created') {
        deleteIds.push(it.entityId);
        deletedCount += 1;
      } else if (it.beforeJson) {
        restoreRecords.push(JSON.parse(it.beforeJson));
        restoredCount += 1;
      }
    }

    if (deleteIds.length > 0) {
      await repo.deleteRecordsByIds(entityType, deleteIds);
    }

    if (restoreRecords.length > 0) {
      if (entityType === 'settings') {
        await repo.updateSiteSettings(restoreRecords[0] as SiteSettings);
      } else if (entityType === 'home_draft') {
        const prevDraft = restoreRecords[0] as HomeLayoutDocument;
        await repo.saveDraftHomeLayout({ ...prevDraft, id: 'home-draft-current', status: 'draft' });
      } else if (entityType === 'home_published') {
        const prevPublished = restoreRecords[0] as HomeLayoutDocument;
        await repo.saveDraftHomeLayout({ ...prevPublished, id: 'home-draft-current', status: 'draft' });
        await repo.publishHomeLayout('home-draft-current', job.importedByName || 'Owner', `Rolled back import ${job.id}`);
      } else if (entityType === 'articles') {
        await repo.upsertArticlesBatch(restoreRecords as ArticleRecord[]);
      } else if (entityType === 'pages') {
        await repo.upsertPagesBatch(restoreRecords as PageRecord[]);
      } else if (entityType === 'videos') {
        await repo.upsertVideosBatch(restoreRecords as VideoRecord[]);
      } else if (entityType === 'gallery_albums') {
        await repo.upsertGalleryAlbumsBatch(restoreRecords as GalleryAlbumRecord[]);
      } else if (entityType === 'gallery_photos') {
        await repo.upsertGalleryPhotosBatch(restoreRecords as GalleryPhotoRecord[]);
      } else if (entityType === 'documents') {
        await repo.upsertDocumentsBatch(restoreRecords as DocumentRecord[]);
      } else if (entityType === 'announcements') {
        await repo.upsertAnnouncementsBatch(restoreRecords as AnnouncementRecord[]);
      } else if (entityType === 'media') {
        await repo.upsertMediaBatch(restoreRecords as MediaAssetRecord[]);
      } else if (entityType === 'ad_slots') {
        await repo.upsertAdSlotsBatch(restoreRecords as AdSlotRecord[]);
      }
    }
  }

  await repo.markHomeImportItemsRolledBack(processedItemIds);
  const remainingItems = Math.max(0, pendingItems.length - processedItemIds.length);
  return {
    deletedCount,
    restoredCount,
    preservedManualCount,
    remainingItems,
    processedTypes: targetTypes,
  };
}

export async function stepHomeImportRollback(
  repo: CmsRepository,
  params: {
    jobId: string;
    conflictResolutions?: Record<string, RollbackConflictResolution>;
  },
  actor: Pick<UserRecord, 'email' | 'name'>
): Promise<HomeImportRollbackStepResponse> {
  const job = await repo.getHomeImportJob(params.jobId);
  if (!job) {
    throw new Error('Import history entry not found.');
  }
  if (job.status === 'rolled_back') {
    throw new Error('This import has already been rolled back.');
  }

  const pendingItems = await repo.listHomeImportItems(job.id, { onlyPendingRollback: true });
  if (pendingItems.length === 0) {
    const nowIso = new Date().toISOString();
    const saved = await repo.updateHomeImportJob({
      ...job,
      status: 'rolled_back',
      rolledBackAt: nowIso,
    });
    const [draftLayout, publishedLayout, settings] = await Promise.all([
      repo.getDraftHomeLayout(),
      repo.getPublishedHomeLayout(),
      repo.getSiteSettings(),
    ]);
    return {
      ok: true,
      done: true,
      stageLabel: 'Rollback completed',
      remainingItems: 0,
      deletedCount: 0,
      restoredCount: 0,
      preservedManualCount: 0,
      importEntry: jobToHistoryEntry(saved),
      draftLayout,
      publishedLayout,
      settings,
    };
  }

  const chunkResult = await processBoundedRollbackChunk(
    repo,
    job,
    pendingItems,
    params.conflictResolutions || {},
    3
  );

  const done = chunkResult.remainingItems === 0;
  const nowIso = new Date().toISOString();
  const saved = await repo.updateHomeImportJob({
    ...job,
    status: done ? 'rolled_back' : 'rolling_back',
    rolledBackAt: done ? nowIso : job.rolledBackAt,
  });

  if (done) {
    await repo.appendAuditLog({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      actorEmail: actor.email,
      actorName: actor.name,
      action: 'home.template.rollback',
      entityType: 'home_layout',
      entityId: job.id,
      summary: `Rolled back import ${job.id} cleanly (safety backup ${job.safetyBackupId || 'preserved'} intact)`,
      iconType: 'home',
      createdAt: 'Just now',
    });
    const [draftLayout, publishedLayout, settings] = await Promise.all([
      repo.getDraftHomeLayout(),
      repo.getPublishedHomeLayout(),
      repo.getSiteSettings(),
    ]);
    return {
      ok: true,
      done: true,
      stageLabel: 'Rollback completed',
      remainingItems: 0,
      deletedCount: chunkResult.deletedCount,
      restoredCount: chunkResult.restoredCount,
      preservedManualCount: chunkResult.preservedManualCount,
      importEntry: jobToHistoryEntry(saved),
      draftLayout,
      publishedLayout,
      settings,
    };
  }

  return {
    ok: true,
    done: false,
    stageLabel: `Reverting ${chunkResult.processedTypes.join(', ')}`,
    remainingItems: chunkResult.remainingItems,
    deletedCount: chunkResult.deletedCount,
    restoredCount: chunkResult.restoredCount,
    preservedManualCount: chunkResult.preservedManualCount,
    importEntry: jobToHistoryEntry(saved),
  };
}

export async function rollbackHomeTemplateImport(
  repo: CmsRepository,
  importId: string,
  actor: Pick<UserRecord, 'email' | 'name'>,
  conflictResolutions?: Record<string, RollbackConflictResolution>
) {
  let guard = 0;
  let totalDeleted = 0;
  let totalRestored = 0;
  let totalPreserved = 0;
  let lastRes: HomeImportRollbackStepResponse | null = null;
  while (guard < 15) {
    guard += 1;
    lastRes = await stepHomeImportRollback(
      repo,
      { jobId: importId, conflictResolutions },
      actor
    );
    totalDeleted += lastRes.deletedCount;
    totalRestored += lastRes.restoredCount;
    totalPreserved += lastRes.preservedManualCount;
    if (lastRes.done) break;
  }
  if (!lastRes) {
    throw new Error('Import rollback failed to execute.');
  }
  return {
    ...lastRes,
    deletedCount: totalDeleted,
    restoredCount: totalRestored,
    preservedManualCount: totalPreserved,
  };
}
