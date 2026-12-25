// Development-only loader for supplied hashed assets inside public/assets/aistudio/.
// Never imported by Cloudflare Worker (workerApp.ts) or frontend bundles.
// Copies validated binaries into data/preview-uploads/ without modifying originals.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MediaAssetRecord } from '../shared/types';
import {
  PERSONAL_SITE_IDENTITY_PRESET,
  SALIKRAM_MISSING_OPTIONAL_FILES,
  buildDraftPatchFromManifestAssignments,
  getExpectedManifestPaths,
  matchSuppliedHashedFilenameToManifestPath,
  parseAndValidateManifestJson,
  resolveManifestTarget,
  validateMediaFileSignature,
  type StagedAssetAssignment,
} from '../shared/salikramManifest';
import { AdminAuthRepository } from './db/adminAuthRepo';
import { createSqliteSqlDb } from './db/communicationRepo';
import type { SqliteCmsRepository } from './db/sqliteRepo';
import { V2Repository } from './db/v2Repo';
import { confinePath } from './security';

export interface SuppliedAssetScanItem {
  fileName: string;
  relativePath: string;
  sizeBytes: number;
  kind: 'brand' | 'photo' | 'film' | 'film_poster';
  label: string;
  collection: string;
  isMaster?: boolean;
  alt: string;
  caption?: string;
  location?: string;
  alreadyImported: boolean;
}

export interface SuppliedAssetScanResult {
  available: boolean;
  sourceDir: string;
  manifestFile: string | null;
  manifestValid: boolean;
  manifestErrors: string[];
  brandCount: number;
  photoCount: number;
  filmCount: number;
  posterCount: number;
  masterCount: number;
  totalMatched: number;
  missingRequired: string[];
  missingOptional: Array<{ relativePath: string; reason: string }>;
  ignoredCount: number;
  items: SuppliedAssetScanItem[];
}

const DEFAULT_SOURCE_DIR = () => path.resolve(process.cwd(), 'public/assets/aistudio');

function findManifestFile(dir: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir);
  const found = entries.find((name) => /^manifest(?:_[0-9a-f]{8})?\.json$/i.test(name));
  return found ? path.join(dir, found) : null;
}

function guessMimeFromExt(relativePath: string): string {
  const ext = path.extname(relativePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.ico') return 'image/x-icon';
  if (ext === '.mp4') return 'video/mp4';
  return 'application/octet-stream';
}

export async function scanSuppliedAssetsPack(
  repo?: SqliteCmsRepository,
  sourceDir = DEFAULT_SOURCE_DIR()
): Promise<SuppliedAssetScanResult> {
  if (!fs.existsSync(sourceDir)) {
    return {
      available: false,
      sourceDir: path.relative(process.cwd(), sourceDir),
      manifestFile: null,
      manifestValid: false,
      manifestErrors: ['Supplied assets folder not found.'],
      brandCount: 0,
      photoCount: 0,
      filmCount: 0,
      posterCount: 0,
      masterCount: 0,
      totalMatched: 0,
      missingRequired: [],
      missingOptional: [...SALIKRAM_MISSING_OPTIONAL_FILES],
      ignoredCount: 0,
      items: [],
    };
  }

  const manifestFilePath = findManifestFile(sourceDir);
  let manifestValid = false;
  let manifestErrors: string[] = [];
  let overridesByPath: Record<string, { alt?: string; caption?: string; location?: string }> = {};

  if (manifestFilePath) {
    const rawManifest = fs.readFileSync(manifestFilePath, 'utf8');
    const report = parseAndValidateManifestJson(rawManifest);
    manifestValid = report.ok;
    manifestErrors = report.errors;
    overridesByPath = report.overridesByPath;
  }

  const existingMedia = repo ? await repo.listMedia() : [];
  const existingNames = new Set(existingMedia.map((m) => m.fileName.toLowerCase()));

  const dirFiles = fs.readdirSync(sourceDir);
  const items: SuppliedAssetScanItem[] = [];
  const presentPaths = new Set<string>();
  let ignoredCount = 0;

  for (const fileName of dirFiles) {
    const relPath = matchSuppliedHashedFilenameToManifestPath(fileName);
    if (!relPath) {
      ignoredCount += 1;
      continue;
    }
    const target = resolveManifestTarget(relPath);
    if (!target) {
      ignoredCount += 1;
      continue;
    }
    const fullPath = confinePath(sourceDir, fileName);
    if (!fullPath || !fs.existsSync(fullPath)) continue;
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) continue;

    presentPaths.add(relPath.toLowerCase());
    const override = overridesByPath[relPath.toLowerCase()];
    const targetBase = target.fileName.toLowerCase();
    const alreadyImported = Array.from(existingNames).some(
      (n) => n.startsWith('sk-') && n.endsWith(`-${targetBase}`)
    );

    items.push({
      fileName,
      relativePath: relPath,
      sizeBytes: stat.size,
      kind: target.kind,
      label: target.label,
      collection: target.collection,
      isMaster: target.kind === 'brand' && Boolean(target.isMaster),
      alt: override?.alt ?? target.alt,
      caption: override?.caption ?? (target.kind === 'photo' ? target.entry.caption : undefined),
      location: override?.location ?? (target.kind === 'photo' ? target.entry.location : undefined),
      alreadyImported,
    });
  }

  items.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  const missingRequired = getExpectedManifestPaths().filter(
    (p) => !presentPaths.has(p.toLowerCase())
  );
  const missingOptional = SALIKRAM_MISSING_OPTIONAL_FILES.filter(
    (o) => !presentPaths.has(o.relativePath.toLowerCase())
  );

  return {
    available: items.length > 0,
    sourceDir: path.relative(process.cwd(), sourceDir),
    manifestFile: manifestFilePath ? path.basename(manifestFilePath) : null,
    manifestValid,
    manifestErrors,
    brandCount: items.filter((i) => i.kind === 'brand' && !i.isMaster).length,
    photoCount: items.filter((i) => i.kind === 'photo').length,
    filmCount: items.filter((i) => i.kind === 'film').length,
    posterCount: items.filter((i) => i.kind === 'film_poster').length,
    masterCount: items.filter((i) => i.isMaster).length,
    totalMatched: items.length,
    missingRequired,
    missingOptional,
    ignoredCount,
    items,
  };
}

export async function importAndStageSuppliedAssets(params: {
  repo: SqliteCmsRepository;
  uploadsDir: string;
  dbFilePath?: string;
  sourceDir?: string;
  actorEmail?: string;
  allowOverwriteExisting?: boolean;
  applyIdentityPreset?: boolean;
  applyToLiveDevPreview?: boolean;
}) {
  const sourceDir = params.sourceDir || DEFAULT_SOURCE_DIR();
  const actorEmail = params.actorEmail || 'iamsalikram2057@gmail.com';
  const scan = await scanSuppliedAssetsPack(params.repo, sourceDir);

  if (!scan.available) {
    throw new Error('No supplied assets were found in public/assets/aistudio/.');
  }

  fs.mkdirSync(params.uploadsDir, { recursive: true });

  // Consistent backup before applying live dev preview updates
  let backupPath: string | null = null;
  if (params.dbFilePath && fs.existsSync(params.dbFilePath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const parsed = path.parse(path.resolve(params.dbFilePath));
    backupPath = path.join(parsed.dir, `${parsed.name}.backup-${stamp}${parsed.ext || '.db'}`);
    try {
      const escaped = backupPath.replace(/'/g, "''");
      params.repo.getRawDb().exec(`VACUUM INTO '${escaped}';`);
    } catch {
      fs.copyFileSync(params.dbFilePath, backupPath);
    }
  }

  const existingAll = await params.repo.listMedia();
  const assignments: StagedAssetAssignment[] = [];
  const uploadedAssets: Array<{
    relativePath: string;
    fileName: string;
    url: string;
    mediaId: string;
    deduplicated: boolean;
    label: string;
    kind: string;
    location?: string;
    caption?: string;
  }> = [];
  const failed: Array<{ relativePath: string; error: string }> = [];

  let importedCount = 0;
  let alreadyExistingCount = 0;

  for (const item of scan.items) {
    const fullPath = confinePath(sourceDir, item.fileName);
    if (!fullPath || !fs.existsSync(fullPath)) {
      failed.push({ relativePath: item.relativePath, error: 'Source file not found.' });
      continue;
    }

    const buffer = fs.readFileSync(fullPath);
    const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const target = resolveManifestTarget(item.relativePath);
    if (!target) {
      failed.push({ relativePath: item.relativePath, error: 'Unrecognized manifest path.' });
      continue;
    }

    const claimedMime = guessMimeFromExt(item.relativePath);
    const sigCheck = validateMediaFileSignature(bytes, claimedMime, target.fileName);
    if (!sigCheck.ok || !sigCheck.detectedMime) {
      failed.push({ relativePath: item.relativePath, error: sigCheck.error || 'Signature check failed.' });
      continue;
    }

    const maxBytes = sigCheck.detectedMime === 'video/mp4' ? 12_000_000 : 4_500_000;
    if (buffer.length > maxBytes) {
      failed.push({ relativePath: item.relativePath, error: 'File exceeds size limit.' });
      continue;
    }

    const hashHex = crypto.createHash('sha256').update(buffer).digest('hex');
    const shortHash = hashHex.slice(0, 16);
    const dedupeId = `sk-${shortHash}`;
    const safeFileName = `sk-${shortHash}-${target.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const dest = confinePath(params.uploadsDir, safeFileName);
    if (!dest) {
      failed.push({ relativePath: item.relativePath, error: 'Invalid upload destination path.' });
      continue;
    }

    // Ensure binary exists inside isolated preview-uploads folder even if DB record was already present
    if (!fs.existsSync(dest)) {
      fs.writeFileSync(dest, buffer);
    }

    const existing = existingAll.find(
      (m) => m.id === dedupeId || m.fileName === safeFileName || m.fileName.startsWith(`sk-${shortHash}-`)
    );

    const baseCaption = item.caption;
    const resolvedLocation = item.location;
    const resolvedCaption =
      baseCaption && resolvedLocation && !baseCaption.toLowerCase().includes(resolvedLocation.toLowerCase())
        ? `${baseCaption} (${resolvedLocation})`
        : baseCaption || resolvedLocation;

    let assetRecord: MediaAssetRecord;
    let deduplicated = false;
    if (existing) {
      assetRecord = existing;
      deduplicated = true;
      alreadyExistingCount += 1;
    } else {
      const safeFolder = target.collection.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
      assetRecord = {
        id: dedupeId,
        folder: safeFolder,
        fileName: safeFileName,
        mimeType: sigCheck.detectedMime,
        sizeBytes: buffer.length,
        url: `/uploads/${safeFileName}`,
        altText: item.alt,
        caption: resolvedCaption,
        createdAt: new Date().toISOString(),
      };
      await params.repo.upsertMedia(assetRecord);
      existingAll.push(assetRecord);
      importedCount += 1;
    }

    uploadedAssets.push({
      relativePath: item.relativePath,
      fileName: item.fileName,
      url: assetRecord.url,
      mediaId: assetRecord.id,
      deduplicated,
      label: item.label,
      kind: item.kind,
      location: item.location,
      caption: item.caption,
    });

    assignments.push({
      relativePath: item.relativePath,
      mediaUrl: assetRecord.url,
      mediaId: assetRecord.id,
      metadata: {
        alt: item.alt,
        caption: item.caption,
        location: item.location,
      },
    });
  }

  const sqlDb = createSqliteSqlDb(params.repo.getRawDb());
  const v2Repo = new V2Repository(sqlDb);
  const currentDraft = await v2Repo.getV2DraftConfig();

  const staged = buildDraftPatchFromManifestAssignments(currentDraft, assignments, {
    allowOverwriteExisting: params.allowOverwriteExisting !== false,
  });

  // Ensure About valley strip matches the supplied Kalinchok ridge path footer strip
  if (staged.nextDraft.assets.valleyFooterStrip) {
    staged.nextDraft.about.valleyStripImage = staged.nextDraft.assets.valleyFooterStrip;
  }

  // Keep welcome portrait hidden by default so circular portrait logo is not duplicated
  staged.nextDraft.welcome.showMainPortrait = false;
  // Preserve 3-second cinematic welcome animation, device-local clock, language switch, and skip option
  staged.nextDraft.welcome.enabled = true;
  staged.nextDraft.welcome.autoEntryEnabled = true;
  staged.nextDraft.welcome.autoEntrySeconds = 3;
  staged.nextDraft.welcome.showClock = true;
  staged.nextDraft.welcome.showBsDate = true;
  staged.nextDraft.welcome.showSkipOption = true;
  staged.nextDraft.welcome.showProgressBar = true;
  staged.nextDraft.welcome.showPauseResume = true;
  staged.nextDraft.clockWeather.mode = 'device';

  // Apply editable Site Identity values requested by owner
  if (params.applyIdentityPreset !== false) {
    Object.assign(staged.nextDraft, PERSONAL_SITE_IDENTITY_PRESET);
  }

  const savedDraft = await v2Repo.saveV2DraftConfig(
    staged.nextDraft,
    actorEmail,
    `Imported & staged ${staged.appliedSlots.length} supplied Salikram asset slot(s) as draft`
  );

  // Stage all 4 supplied films with their posters as draft videos (never overwriting published videos)
  const existingVideos = await params.repo.listVideos(true);
  const createdVideoIds: string[] = [];
  const previousVideoSnapshots: Array<typeof existingVideos[number]> = [];
  const skippedVideos: Array<{ slug: string; title: string; reason: string }> = [];

  for (const film of staged.filmDrafts) {
    const slug = `salikram-${film.id}`;
    const match = existingVideos.find((v) => v.slug === slug || v.sourceUrl === film.sourceUrl);
    if (match) {
      if (match.status === 'published') {
        skippedVideos.push({ slug, title: match.title, reason: 'Existing published video preserved' });
        continue;
      }
      const nextThumb = film.thumbnailUrl || match.thumbnailUrl;
      if (nextThumb !== match.thumbnailUrl || film.duration !== match.duration || film.sourceUrl !== match.sourceUrl) {
        previousVideoSnapshots.push(match);
        await params.repo.upsertVideo({
          ...match,
          sourceUrl: film.sourceUrl,
          thumbnailUrl: nextThumb,
          duration: film.duration,
        });
      } else {
        skippedVideos.push({ slug, title: match.title, reason: 'Existing draft video preserved' });
      }
      continue;
    }

    const newVideo = {
      id: `vid-sk-${film.id}`,
      slug,
      title: film.title,
      description: `${film.title} (${film.orientation})`,
      category: 'Field Films',
      duration: film.duration,
      thumbnailUrl: film.thumbnailUrl || '',
      sourceType: 'mp4' as const,
      sourceUrl: film.sourceUrl,
      views: 0,
      status: 'draft' as const,
      sortOrder: film.id,
      publishedAt: '',
      createdAt: new Date().toISOString(),
    };
    await params.repo.upsertVideo(newVideo);
    createdVideoIds.push(newVideo.id);
  }

  let previousLoginAppearance: Record<string, unknown> | null = null;
  if (params.applyToLiveDevPreview) {
    // Only for the local SQLite preview file so visiting "/" directly displays the owner's actual photos & portrait.
    // Never runs against production Cloudflare D1.
    await v2Repo.publishSiteConfig(
      staged.nextDraft,
      actorEmail,
      'Applied personalised preview assets & Site Identity to local dev preview DB'
    );

    const currentSettings = await params.repo.getSiteSettings();
    await params.repo.updateSiteSettings({
      ...currentSettings,
      siteName: PERSONAL_SITE_IDENTITY_PRESET.siteDisplayName,
      tagline: PERSONAL_SITE_IDENTITY_PRESET.tagline,
      bio: PERSONAL_SITE_IDENTITY_PRESET.introduction,
      location: PERSONAL_SITE_IDENTITY_PRESET.publicLocation,
      contactEmail: PERSONAL_SITE_IDENTITY_PRESET.publicContactEmail,
    });

    if (Object.keys(staged.loginAppearancePatch).length > 0) {
      const authRepo = new AdminAuthRepository(sqlDb);
      const currentAppearance = (await authRepo.getLoginAppearance()).appearance;
      previousLoginAppearance = { ...currentAppearance };
      await authRepo.saveLoginAppearance(
        {
          ...currentAppearance,
          ...staged.loginAppearancePatch,
          displayName: PERSONAL_SITE_IDENTITY_PRESET.personalName,
          displayNameNe: PERSONAL_SITE_IDENTITY_PRESET.personalNameNe,
          quote: PERSONAL_SITE_IDENTITY_PRESET.tagline,
        },
        actorEmail
      );
    }
  }

  return {
    ok: true,
    backupPath: backupPath ? path.relative(process.cwd(), backupPath) : null,
    importedCount,
    alreadyExistingCount,
    assignedCount: staged.appliedSlots.length + createdVideoIds.length,
    preservedCount: staged.skippedSlots.length + skippedVideos.length,
    unassignedOptionalCount: staged.unassignedOptional.length,
    failedCount: failed.length,
    failed,
    appliedSlots: staged.appliedSlots,
    skippedSlots: staged.skippedSlots,
    unassignedOptional: staged.unassignedOptional,
    filmDrafts: staged.filmDrafts,
    createdVideoIds,
    previousVideoSnapshots,
    skippedVideos,
    previousSnapshot: staged.previousSnapshot,
    previousLoginAppearance,
    uploadedAssets,
    missingOptional: scan.missingOptional,
    draftConfig: savedDraft,
  };
}
