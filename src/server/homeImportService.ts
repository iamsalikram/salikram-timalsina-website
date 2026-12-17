import {
  ALL_IMPORT_SECTION_KEYS,
  buildImportComparisonReport,
  buildOriginalTemplatePreviewBootstrap,
  DEFAULT_MISSING_CONTENT_KEYS,
  getOriginalWebsiteTemplateBundle,
  mergeSelectiveHomeLayout,
  mergeSelectiveSiteSettings,
  ORIGINAL_TEMPLATE_ID,
  ORIGINAL_TEMPLATE_META,
  validateOriginalTemplate,
  type HomeImportExecuteRequest,
  type HomeImportExecuteResult,
  type HomeImportHistoryEntry,
  type HomeImportMode,
  type HomeTemplateMeta,
  type ImportComparisonReport,
  type ImportSectionKey,
  type LiveCmsSnapshotForComparison,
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

export function listAvailableHomeTemplates(): HomeTemplateMeta[] {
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
  existingAssetChecker?: (assetPath: string) => boolean
): Promise<TemplateValidationReport> {
  if (templateId !== ORIGINAL_TEMPLATE_ID) {
    throw new Error(`Unknown template: ${templateId}`);
  }
  const media = await repo.listMedia();
  return validateOriginalTemplate({
    existingAssetChecker,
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
  });
}

export async function executeHomeTemplateImport(
  repo: CmsRepository,
  req: HomeImportExecuteRequest,
  actor: Pick<UserRecord, 'email' | 'name'>,
  existingAssetChecker?: (assetPath: string) => boolean
): Promise<HomeImportExecuteResult> {
  const templateId = req.templateId || ORIGINAL_TEMPLATE_ID;
  if (templateId !== ORIGINAL_TEMPLATE_ID) {
    throw new Error(`Unknown template: ${templateId}`);
  }

  const validKeySet = new Set<ImportSectionKey>(ALL_IMPORT_SECTION_KEYS);
  const selectedKeys = Array.isArray(req.selectedKeys)
    ? Array.from(new Set(req.selectedKeys.filter((k): k is ImportSectionKey => validKeySet.has(k))))
    : [];
  if (selectedKeys.length === 0) {
    throw new Error('Select at least one homepage section or content collection to import.');
  }

  const requestedMode: HomeImportMode = req.importAsDraftOnly
    ? 'draft_only'
    : req.mode || 'missing_only';
  const sel = new Set<ImportSectionKey>(selectedKeys);
  const overwriteExisting = requestedMode === 'restore_original';
  const isDraftMode = requestedMode === 'draft_only';

  // 1. Pre-import safety backup BEFORE touching live CMS tables
  const { record: safetyBackup } = await repo.createPersistedBackup(
    actor.email,
    'pre-restore',
    `Pre-import safety snapshot (${ORIGINAL_TEMPLATE_META.name}, ${requestedMode})`
  );

  // 2. Load current live state & sanitized template bundle
  const live = await getLiveSnapshotForImport(repo);
  const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: isDraftMode });
  const validation = validateOriginalTemplate({
    existingAssetChecker,
    existingMediaUrls: new Set(live.mediaAssets.map((m) => m.url)),
  });

  const warnings: string[] = validation.warnings.map((w) => `${w.title}: ${w.detail}`);
  const createdCounts: Record<string, number> = {};
  const updatedCounts: Record<string, number> = {};
  const skippedCounts: Record<string, number> = {};
  const createdIds: Record<string, string[]> = {};

  const bump = (bucket: Record<string, number>, key: string) => {
    bucket[key] = (bucket[key] || 0) + 1;
  };
  const trackCreated = (key: string, id: string) => {
    if (!createdIds[key]) createdIds[key] = [];
    createdIds[key].push(id);
  };

  // 3. Apply SiteSettings (Identity / Colors) ONLY when not in draft_only mode
  let nextSettings: SiteSettings = live.settings;
  if (!isDraftMode) {
    const mergedSettings = mergeSelectiveSiteSettings(live.settings, bundle.settings, selectedKeys, requestedMode);
    if (mergedSettings.changed) {
      nextSettings = await repo.updateSiteSettings(mergedSettings.nextSettings);
      bump(updatedCounts, 'settings');
    }
  }

  // 4. Apply Homepage Layout Draft (blocks, styles, responsive flags, identity blocks, categories)
  const touchesHomeDraft = selectedKeys.some(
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
  let nextDraftLayout: HomeLayoutDocument = live.draftLayout;
  if (touchesHomeDraft) {
    const mergedDraft = mergeSelectiveHomeLayout(
      live.draftLayout,
      bundle.homeLayout,
      selectedKeys,
      requestedMode,
      actor.name
    );
    nextDraftLayout = await repo.saveDraftHomeLayout(mergedDraft);
    bump(updatedCounts, 'homeDraftBlocks');
  }

  // 5. Selective Content Collections (all counters initialized to 0, unique checks enforced)

  // Articles
  if (sel.has('collection.articles')) {
    const byId = new Map(live.articles.map((a) => [a.id, a]));
    const bySlug = new Map(live.articles.map((a) => [a.slug.toLowerCase(), a]));
    for (const tpl of bundle.articles) {
      const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertArticle({
            ...tpl,
            id: existing.id,
            views: existing.views ?? 0,
          });
          bump(updatedCounts, 'articles');
        } else {
          bump(skippedCounts, 'articles');
        }
      } else {
        const record: ArticleRecord = { ...tpl, views: 0 };
        await repo.upsertArticle(record);
        bump(createdCounts, 'articles');
        trackCreated('articles', record.id);
      }
    }
  }

  // Videos
  if (sel.has('collection.videos')) {
    const byId = new Map(live.videos.map((v) => [v.id, v]));
    const bySlug = new Map(live.videos.map((v) => [v.slug.toLowerCase(), v]));
    for (const tpl of bundle.videos) {
      const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertVideo({
            ...tpl,
            id: existing.id,
            views: existing.views ?? 0,
          });
          bump(updatedCounts, 'videos');
        } else {
          bump(skippedCounts, 'videos');
        }
      } else {
        const record: VideoRecord = { ...tpl, views: 0 };
        await repo.upsertVideo(record);
        bump(createdCounts, 'videos');
        trackCreated('videos', record.id);
      }
    }
  }

  // Gallery Albums (must run before photos so FK constraints hold)
  const effectiveAlbumIdMap = new Map<string, string>();
  const bundleAlbumSlugById = new Map(bundle.albums.map((a) => [a.id, a.slug.toLowerCase()]));
  for (const liveAlb of live.albums) {
    effectiveAlbumIdMap.set(liveAlb.id, liveAlb.id);
  }
  if (sel.has('collection.galleryAlbums')) {
    const byId = new Map(live.albums.map((a) => [a.id, a]));
    const bySlug = new Map(live.albums.map((a) => [a.slug.toLowerCase(), a]));
    for (const tpl of bundle.albums) {
      const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
      if (existing) {
        effectiveAlbumIdMap.set(tpl.id, existing.id);
        if (overwriteExisting) {
          await repo.upsertGalleryAlbum({
            ...tpl,
            id: existing.id,
          });
          bump(updatedCounts, 'galleryAlbums');
        } else {
          bump(skippedCounts, 'galleryAlbums');
        }
      } else {
        const record: GalleryAlbumRecord = { ...tpl, photos: [], photoCount: 0 };
        await repo.upsertGalleryAlbum(record);
        effectiveAlbumIdMap.set(tpl.id, record.id);
        bump(createdCounts, 'galleryAlbums');
        trackCreated('galleryAlbums', record.id);
      }
    }
  } else {
    // Even if albums weren't selected, map template album IDs to any matching live album by slug
    const liveBySlug = new Map(live.albums.map((a) => [a.slug.toLowerCase(), a.id]));
    for (const [tplId, slug] of bundleAlbumSlugById.entries()) {
      const liveId = liveBySlug.get(slug);
      if (liveId) effectiveAlbumIdMap.set(tplId, liveId);
    }
  }

  // Gallery Photos
  if (sel.has('collection.galleryPhotos')) {
    const livePhotos = live.albums.flatMap((a) => a.photos || []);
    const byId = new Map(livePhotos.map((p) => [p.id, p]));
    const byComposite = new Set(livePhotos.map((p) => `${p.albumId}::${p.imageUrl}`));
    for (const tpl of bundle.photos) {
      const targetAlbumId = effectiveAlbumIdMap.get(tpl.albumId);
      if (!targetAlbumId) {
        bump(skippedCounts, 'galleryPhotos');
        warnings.push(
          `Skipped gallery photo "${tpl.title}" because parent album "${bundleAlbumSlugById.get(tpl.albumId) || tpl.albumId}" is not present.`
        );
        continue;
      }
      const existing = byId.get(tpl.id);
      if (existing || byComposite.has(`${targetAlbumId}::${tpl.imageUrl}`)) {
        if (overwriteExisting && existing) {
          await repo.upsertGalleryPhoto({ ...tpl, id: existing.id, albumId: existing.albumId });
          bump(updatedCounts, 'galleryPhotos');
        } else {
          bump(skippedCounts, 'galleryPhotos');
        }
      } else {
        const record: GalleryPhotoRecord = { ...tpl, albumId: targetAlbumId };
        await repo.upsertGalleryPhoto(record);
        bump(createdCounts, 'galleryPhotos');
        trackCreated('galleryPhotos', record.id);
      }
    }
  }

  // Documents
  if (sel.has('collection.documents')) {
    const byId = new Map(live.documents.map((d) => [d.id, d]));
    const bySlug = new Map(live.documents.map((d) => [d.slug.toLowerCase(), d]));
    for (const tpl of bundle.documents) {
      const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertDocument({
            ...tpl,
            id: existing.id,
            downloads: existing.downloads ?? 0,
          });
          bump(updatedCounts, 'documents');
        } else {
          bump(skippedCounts, 'documents');
        }
      } else {
        const record: DocumentRecord = { ...tpl, downloads: 0 };
        await repo.upsertDocument(record);
        bump(createdCounts, 'documents');
        trackCreated('documents', record.id);
      }
    }
  }

  // Supporting Pages
  if (sel.has('collection.pages')) {
    const byId = new Map(live.pages.map((p) => [p.id, p]));
    const bySlug = new Map(live.pages.map((p) => [p.slug.toLowerCase(), p]));
    for (const tpl of bundle.pages) {
      const existing = byId.get(tpl.id) || bySlug.get(tpl.slug.toLowerCase());
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertPage({ ...tpl, id: existing.id });
          bump(updatedCounts, 'pages');
        } else {
          bump(skippedCounts, 'pages');
        }
      } else {
        const record: PageRecord = { ...tpl };
        await repo.upsertPage(record);
        bump(createdCounts, 'pages');
        trackCreated('pages', record.id);
      }
    }
  }

  // Ticker Announcements
  if (sel.has('collection.announcements')) {
    const byId = new Map(live.announcements.map((an) => [an.id, an]));
    const bySig = new Map(live.announcements.map((an) => [`${an.label}:${an.text}`.toLowerCase(), an]));
    for (const tpl of bundle.announcements) {
      const existing = byId.get(tpl.id) || bySig.get(`${tpl.label}:${tpl.text}`.toLowerCase());
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertAnnouncement({ ...tpl, id: existing.id });
          bump(updatedCounts, 'announcements');
        } else {
          bump(skippedCounts, 'announcements');
        }
      } else {
        const record: AnnouncementRecord = { ...tpl };
        await repo.upsertAnnouncement(record);
        bump(createdCounts, 'announcements');
        trackCreated('announcements', record.id);
      }
    }
  }

  // Media Library Assets (deduplicated strictly by URL and ID)
  if (sel.has('collection.media')) {
    const byId = new Map(live.mediaAssets.map((m) => [m.id, m]));
    const byUrl = new Map(live.mediaAssets.map((m) => [m.url, m]));
    for (const tpl of bundle.mediaAssets) {
      const existing = byId.get(tpl.id) || byUrl.get(tpl.url);
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertMedia({ ...tpl, id: existing.id });
          bump(updatedCounts, 'media');
        } else {
          bump(skippedCounts, 'media');
        }
      } else {
        const record: MediaAssetRecord = { ...tpl };
        await repo.upsertMedia(record);
        bump(createdCounts, 'media');
        trackCreated('media', record.id);
      }
    }
  }

  // Ad Slots (0 impressions & 0 clicks)
  if (sel.has('collection.adSlots')) {
    const byId = new Map(live.adSlots.map((ad) => [ad.id, ad]));
    const byKey = new Map(live.adSlots.map((ad) => [ad.slotKey.toLowerCase(), ad]));
    for (const tpl of bundle.adSlots) {
      const existing = byId.get(tpl.id) || byKey.get(tpl.slotKey.toLowerCase());
      if (existing) {
        if (overwriteExisting) {
          await repo.upsertAdSlot({
            ...tpl,
            id: existing.id,
            impressions: existing.impressions ?? 0,
            clicks: existing.clicks ?? 0,
          });
          bump(updatedCounts, 'adSlots');
        } else {
          bump(skippedCounts, 'adSlots');
        }
      } else {
        const record: AdSlotRecord = {
          ...tpl,
          enabled: isDraftMode ? false : tpl.enabled,
          impressions: 0,
          clicks: 0,
        };
        await repo.upsertAdSlot(record);
        bump(createdCounts, 'adSlots');
        trackCreated('adSlots', record.id);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const entry: HomeImportHistoryEntry = {
    id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    templateId: ORIGINAL_TEMPLATE_ID,
    templateName: ORIGINAL_TEMPLATE_META.name,
    mode: requestedMode,
    selectedKeys,
    status: isDraftMode ? 'staged_draft' : 'applied',
    safetyBackupId: safetyBackup.id,
    importedByEmail: actor.email,
    importedByName: actor.name,
    importedAt: nowIso,
    publishedAt: null,
    rolledBackAt: null,
    createdCounts,
    updatedCounts,
    skippedCounts,
    createdIds,
    warnings,
    note: req.note || `Imported ${selectedKeys.length} selected group(s) (${requestedMode})`,
  };

  const prevHistory = await repo.getHomeImportHistory();
  await repo.saveHomeImportHistory([entry, ...prevHistory]);

  await repo.appendAuditLog({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorName: actor.name,
    action: 'home.template.import',
    entityType: 'home_layout',
    entityId: entry.id,
    summary: `Imported "${ORIGINAL_TEMPLATE_META.name}" (${requestedMode}) · safety backup ${safetyBackup.id}`,
    iconType: 'home',
    createdAt: 'Just now',
  });

  return {
    ok: true,
    importEntry: entry,
    draftLayout: nextDraftLayout,
    settings: nextSettings,
    createdCounts,
    updatedCounts,
    skippedCounts,
    warnings,
    safetyBackupId: safetyBackup.id,
  };
}

export async function publishImportedHomeAndContent(
  repo: CmsRepository,
  params: { importId?: string; note?: string },
  actor: Pick<UserRecord, 'email' | 'name'>
) {
  const history = await repo.getHomeImportHistory();
  const targetIdx = params.importId
    ? history.findIndex((h) => h.id === params.importId)
    : history.findIndex((h) => h.status !== 'rolled_back');
  const entry = targetIdx >= 0 ? history[targetIdx] : undefined;

  let settings = await repo.getSiteSettings();
  let promotedCount = 0;

  // If this import was staged as Draft, promote its staged items + identity settings on publish
  if (entry && entry.status === 'staged_draft') {
    const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: false });
    const mergedSettings = mergeSelectiveSiteSettings(
      settings,
      bundle.settings,
      entry.selectedKeys,
      entry.mode === 'draft_only' ? 'missing_only' : entry.mode
    );
    if (mergedSettings.changed) {
      settings = await repo.updateSiteSettings(mergedSettings.nextSettings);
    }

    const created = entry.createdIds || {};
    if (created.articles?.length) {
      const idSet = new Set(created.articles);
      for (const a of await repo.listArticles({ status: 'draft' })) {
        if (idSet.has(a.id)) {
          await repo.upsertArticle({ ...a, status: 'published', publishedAt: a.publishedAt || 'Dec 16, 2026' });
          promotedCount += 1;
        }
      }
    }
    if (created.videos?.length) {
      const idSet = new Set(created.videos);
      for (const v of await repo.listVideos(true)) {
        if (idSet.has(v.id) && v.status === 'draft') {
          await repo.upsertVideo({ ...v, status: 'published' });
          promotedCount += 1;
        }
      }
    }
    if (created.galleryAlbums?.length) {
      const idSet = new Set(created.galleryAlbums);
      for (const al of await repo.listGalleryAlbums(true)) {
        if (idSet.has(al.id) && al.status === 'draft') {
          await repo.upsertGalleryAlbum({ ...al, status: 'published' });
          promotedCount += 1;
        }
      }
    }
    if (created.documents?.length) {
      const idSet = new Set(created.documents);
      for (const d of await repo.listDocuments(true)) {
        if (idSet.has(d.id) && d.status === 'draft') {
          await repo.upsertDocument({ ...d, status: 'published' });
          promotedCount += 1;
        }
      }
    }
    if (created.pages?.length) {
      const idSet = new Set(created.pages);
      for (const p of await repo.listPages(true)) {
        if (idSet.has(p.id) && p.status === 'draft') {
          await repo.upsertPage({ ...p, status: 'published' });
          promotedCount += 1;
        }
      }
    }
    if (created.announcements?.length) {
      const idSet = new Set(created.announcements);
      for (const an of await repo.listAnnouncements(false)) {
        if (idSet.has(an.id) && !an.active) {
          await repo.upsertAnnouncement({ ...an, active: true });
          promotedCount += 1;
        }
      }
    }
  }

  const publishedLayout = await repo.publishHomeLayout(
    'home-draft-current',
    actor.name,
    params.note || 'Published imported homepage layout'
  );

  const nowIso = new Date().toISOString();
  if (entry) {
    history[targetIdx] = {
      ...entry,
      status: 'published',
      publishedAt: nowIso,
    };
    await repo.saveHomeImportHistory(history);
  }

  await repo.appendAuditLog({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorName: actor.name,
    action: 'home.template.publish',
    entityType: 'home_layout',
    entityId: publishedLayout.id,
    summary: `Published imported homepage v${publishedLayout.versionNumber} (${promotedCount} staged item(s) published)`,
    iconType: 'home',
    createdAt: 'Just now',
  });

  return {
    ok: true,
    publishedLayout,
    settings,
    promotedCount,
    importEntry: entry ? history[targetIdx] : null,
  };
}

export async function rollbackHomeTemplateImport(
  repo: CmsRepository,
  importId: string,
  actor: Pick<UserRecord, 'email' | 'name'>
) {
  const history = await repo.getHomeImportHistory();
  const idx = history.findIndex((h) => h.id === importId);
  if (idx < 0) throw new Error('Import history entry not found.');
  const entry = history[idx];
  if (entry.status === 'rolled_back') {
    throw new Error('This import has already been rolled back.');
  }

  const snapshot = await repo.getPersistedBackupSnapshot(entry.safetyBackupId);
  if (!snapshot) {
    throw new Error('Safety backup snapshot for this import could not be found.');
  }

  // Restore settings, pre-existing records, and safety snapshot
  await repo.restoreBackupSnapshot(snapshot, actor.email);

  // Remove records newly created by this import that were not in the pre-import snapshot
  const snapIds = (key: string): Set<string> => {
    const arr = snapshot[key];
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.map((x) => String((x as { id?: string }).id || '')).filter(Boolean));
  };

  const created = entry.createdIds || {};
  if (created.galleryPhotos?.length) {
    const snapAlbums = Array.isArray(snapshot.galleryAlbums) ? (snapshot.galleryAlbums as GalleryAlbumRecord[]) : [];
    const snapPhotoIds = new Set(snapAlbums.flatMap((a) => (a.photos || []).map((p) => p.id)));
    for (const id of created.galleryPhotos) {
      if (!snapPhotoIds.has(id)) await repo.deleteGalleryPhoto(id);
    }
  }
  if (created.galleryAlbums?.length) {
    const keep = snapIds('galleryAlbums');
    for (const id of created.galleryAlbums) {
      if (!keep.has(id)) await repo.deleteGalleryAlbum(id);
    }
  }
  if (created.articles?.length) {
    const keep = snapIds('articles');
    for (const id of created.articles) {
      if (!keep.has(id)) await repo.deleteArticle(id);
    }
  }
  if (created.videos?.length) {
    const keep = snapIds('videos');
    for (const id of created.videos) {
      if (!keep.has(id)) await repo.deleteVideo(id);
    }
  }
  if (created.documents?.length) {
    const keep = snapIds('documents');
    for (const id of created.documents) {
      if (!keep.has(id)) await repo.deleteDocument(id);
    }
  }
  if (created.pages?.length) {
    const keep = snapIds('pages');
    for (const id of created.pages) {
      if (!keep.has(id)) await repo.deletePage(id);
    }
  }
  if (created.announcements?.length) {
    const keep = snapIds('announcements');
    for (const id of created.announcements) {
      if (!keep.has(id)) await repo.deleteAnnouncement(id);
    }
  }
  if (created.media?.length) {
    const keep = snapIds('mediaAssets');
    for (const id of created.media) {
      if (!keep.has(id)) await repo.deleteMedia(id);
    }
  }
  if (created.adSlots?.length) {
    const keep = snapIds('adSlots');
    const currentAds = await repo.listAdSlots();
    for (const ad of currentAds) {
      if (created.adSlots.includes(ad.id) && !keep.has(ad.id)) {
        await repo.upsertAdSlot({ ...ad, enabled: false });
      }
    }
  }

  // If this import had already been published, restore the prior published home layout too
  const snapPublished = snapshot.homeLayout as HomeLayoutDocument | undefined;
  const snapDraft = snapshot.homeDraftLayout as HomeLayoutDocument | undefined;
  if (entry.status === 'published' && snapPublished && Array.isArray(snapPublished.blocks)) {
    await repo.saveDraftHomeLayout({ ...snapPublished, id: 'home-draft-current', status: 'draft', editorName: actor.name });
    await repo.publishHomeLayout('home-draft-current', actor.name, `Rollback from import ${entry.id}`);
  }
  if (snapDraft && Array.isArray(snapDraft.blocks)) {
    await repo.saveDraftHomeLayout({ ...snapDraft, id: 'home-draft-current', status: 'draft', editorName: actor.name });
  }

  const nowIso = new Date().toISOString();
  history[idx] = {
    ...entry,
    status: 'rolled_back',
    rolledBackAt: nowIso,
  };
  await repo.saveHomeImportHistory(history);

  await repo.appendAuditLog({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    actorEmail: actor.email,
    actorName: actor.name,
    action: 'home.template.rollback',
    entityType: 'home_layout',
    entityId: entry.id,
    summary: `Rolled back template import ${entry.id} using safety backup ${entry.safetyBackupId}`,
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
    importEntry: history[idx],
    draftLayout,
    publishedLayout,
    settings,
  };
}
