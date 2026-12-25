import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  SALIKRAM_MISSING_OPTIONAL_FILES,
  getExpectedManifestPaths,
  isEmptyOrPlaceholderAssetUrl,
  normalizeSalikramRelativePath,
  parseAndValidateManifestJson,
  resolveManifestTarget,
  type ManifestJsonValidationResult,
} from '../../shared/salikramManifest';
import type { V2SiteConfig } from '../../shared/v2Types';
import type { createV2AdminClient } from '../v2Api';

type V2AdminClient = ReturnType<typeof createV2AdminClient>;

interface QueuedManifestFile {
  id: string;
  file: File;
  relativePath: string;
  previewUrl: string;
  isVideo: boolean;
  kind: 'brand' | 'photo' | 'film' | 'film_poster';
  label: string;
  recommendedSize: string;
  collection: string;
  isMaster?: boolean;
  currentSlotUrl: string;
  isPlaceholderTarget: boolean;
  selected: boolean;
  forceOverwrite: boolean;
  alt: string;
  caption: string;
  location: string;
  focalX: number;
  focalY: number;
  status: 'ready' | 'uploading' | 'imported' | 'deduplicated' | 'error';
  error?: string;
  uploadedUrl?: string;
  uploadedMediaId?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function getCurrentUrlForRelativePath(config: V2SiteConfig | null, relativePath: string): string {
  if (!config) return '';
  const target = resolveManifestTarget(relativePath);
  if (!target) return '';
  if (target.kind === 'brand') {
    const first = target.entries[0];
    if (!first) return '';
    if (first.slotKey === 'loginLogo') return String(config.assets.loginLogoUrl || '');
    if (first.slotKey === 'appIcon') return String(config.assets.appIconUrl || '');
    return String(config.assets[first.slotKey] || '');
  }
  if (target.kind === 'photo') {
    const p = target.entry;
    if (p.destinationSection === 'welcome_desktop') return config.welcome.backgroundImage || '';
    if (p.destinationSection === 'welcome_mobile') return config.welcome.mobileBackgroundImage || '';
    if (p.destinationSection === 'welcome_portrait') return config.welcome.portraitImage || '';
    if (p.destinationSection === 'about_main') return config.about.profileImage || '';
    if (p.destinationSection === 'about_journey') return config.about.secondaryImage1 || '';
    if (p.destinationSection === 'about_interests') return config.about.secondaryImage2 || '';
    if (p.destinationSection === 'about_banner') return config.about.bannerImage || '';
    if (p.destinationSection === 'login_desktop') return config.assets.loginBackgroundDesktopUrl || '';
    if (p.destinationSection === 'login_mobile') return config.assets.loginBackgroundMobileUrl || '';
    if (p.destinationSection === 'newsletter') return config.assets.newsletterBanner || '';
    if (p.destinationSection === 'articles_fallback') return config.assets.articlesFallbackUrl || '';
    if (p.destinationAssetKey) return String(config.assets[p.destinationAssetKey] || '');
  }
  return '';
}

function getFramingKeyForRelativePath(relativePath: string): string | null {
  const target = resolveManifestTarget(relativePath);
  if (!target || target.kind !== 'photo') return null;
  const p = target.entry;
  if (p.destinationSection === 'welcome_desktop') return 'welcomeBackdrop';
  if (p.destinationSection === 'welcome_mobile') return 'welcomeMobileBackdrop';
  if (p.destinationSection === 'welcome_portrait') return 'welcomePortrait';
  if (p.destinationSection === 'about_main') return 'aboutProfile';
  if (p.destinationSection === 'about_journey') return 'aboutJourney';
  if (p.destinationSection === 'about_interests') return 'aboutInterests';
  if (p.destinationSection === 'about_banner') return 'aboutBanner';
  if (p.destinationSection === 'login_desktop') return 'loginBackgroundDesktop';
  if (p.destinationSection === 'login_mobile') return 'loginBackgroundMobile';
  if (p.destinationSection === 'newsletter') return 'newsletterBanner';
  if (p.destinationSection === 'articles_fallback') return 'articlesFallback';
  if (p.destinationAssetKey) return p.destinationAssetKey;
  return null;
}

export function SalikramAssetImporter({
  v2Client,
  defaultExpanded = false,
  onCompleted,
}: {
  v2Client?: V2AdminClient;
  defaultExpanded?: boolean;
  onCompleted?: () => Promise<void> | void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [draftConfig, setDraftConfig] = useState<V2SiteConfig | null>(null);
  const [items, setItems] = useState<QueuedManifestFile[]>([]);
  const [unmatchedPaths, setUnmatchedPaths] = useState<string[]>([]);
  const [allowOverwriteExisting, setAllowOverwriteExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [manifestReport, setManifestReport] = useState<ManifestJsonValidationResult | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [suppliedPack, setSuppliedPack] = useState<{
    available: boolean;
    manifestFile: string | null;
    manifestValid: boolean;
    brandCount: number;
    photoCount: number;
    filmCount: number;
    posterCount: number;
    masterCount: number;
    totalMatched: number;
    missingOptional: Array<{ relativePath: string; reason: string }>;
    items: Array<{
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
    }>;
  } | null>(null);
  const [lastUndoState, setLastUndoState] = useState<{
    previousSnapshot: V2SiteConfig;
    createdVideoIds: string[];
    createdAlbumIds?: string[];
    createdTravelIds?: string[];
    createdLifeLatelyIds?: string[];
    createdArticleIds?: string[];
    createdLiteratureIds?: string[];
    previousVideoSnapshots: Array<Record<string, unknown>>;
    previousLoginAppearance: Record<string, unknown> | null;
  } | null>(null);
  const [summary, setSummary] = useState<{
    type: 'ok' | 'err';
    text: string;
    counts?: {
      imported: number;
      assigned: number;
      alreadyExisting: number;
      preservedExisting: number;
      unassignedOptional: number;
      failed: number;
    };
  } | null>(null);

  const previewUrlsRef = useRef<string[]>([]);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setExpanded(defaultExpanded);
  }, [defaultExpanded]);

  useEffect(() => {
    if (!v2Client || !expanded) return;
    v2Client
      .getSiteConfig()
      .then((res) => setDraftConfig(res.draftConfig))
      .catch(() => {});
    if (import.meta.env.DEV) {
      v2Client
        .getSuppliedAssetsStatus()
        .then((res) => setSuppliedPack(res))
        .catch(() => setSuppliedPack(null));
    }
  }, [v2Client, expanded]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      previewUrlsRef.current = [];
    };
  }, []);

  const expectedPaths = useMemo(() => getExpectedManifestPaths(), []);

  const missingManifestPaths = useMemo(() => {
    if (items.length === 0) return [];
    const present = new Set(items.map((i) => i.relativePath));
    return expectedPaths.filter((p) => !present.has(p.toLowerCase()));
  }, [expectedPaths, items]);

  const missingOptionalFiles = useMemo(() => {
    const present = new Set(items.map((i) => i.relativePath.toLowerCase()));
    return SALIKRAM_MISSING_OPTIONAL_FILES.filter((f) => !present.has(f.relativePath.toLowerCase()));
  }, [items]);

  const selectedCount = items.filter((i) => i.selected && !i.isMaster).length;

  const handleFolderSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    previewUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    previewUrlsRef.current = [];

    // Read & validate manifest.json if included in the selected folder
    let parsedManifest: ManifestJsonValidationResult | null = null;
    const manifestFile = fileList.find((f) => {
      const rel = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).toLowerCase();
      return rel === 'manifest.json' || rel.endsWith('/manifest.json');
    });
    if (manifestFile) {
      try {
        const text = await manifestFile.text();
        parsedManifest = parseAndValidateManifestJson(text);
      } catch {
        parsedManifest = {
          ok: false,
          brandCount: 0,
          photoCount: 0,
          filmCount: 0,
          portraitSource: null,
          errors: ['Could not read manifest.json from selected folder.'],
          warnings: [],
          overridesByPath: {},
        };
      }
    }
    setManifestReport(parsedManifest);

    const nextItems: QueuedManifestFile[] = [];
    const rejected: string[] = [];
    const seen = new Set<string>();

    for (const file of fileList) {
      const rawRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const norm = normalizeSalikramRelativePath(rawRel);
      if (!norm) {
        if (!/manifest\.json$|readme|welcome\.html$|\.ds_store$/i.test(rawRel)) {
          rejected.push(rawRel);
        }
        continue;
      }
      if (seen.has(norm)) continue;
      const target = resolveManifestTarget(norm);
      if (!target) {
        rejected.push(rawRel);
        continue;
      }
      seen.add(norm);
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      const currentSlotUrl = getCurrentUrlForRelativePath(draftConfig, norm);
      const isPlaceholderTarget = isEmptyOrPlaceholderAssetUrl(currentSlotUrl);
      const isMaster = target.kind === 'brand' && Boolean(target.isMaster);
      const manifestOverride = parsedManifest?.overridesByPath[norm];
      const framingKey = getFramingKeyForRelativePath(norm);
      const savedFraming = framingKey ? draftConfig?.imageFraming?.[framingKey] : undefined;

      nextItems.push({
        id: norm,
        file,
        relativePath: norm,
        previewUrl,
        isVideo: target.kind === 'film',
        kind: target.kind,
        label: target.label,
        recommendedSize: target.recommendedSize,
        collection: target.collection,
        isMaster,
        currentSlotUrl,
        isPlaceholderTarget,
        selected: !isMaster,
        forceOverwrite: false,
        alt: savedFraming?.altText ?? manifestOverride?.alt ?? target.alt,
        caption: savedFraming?.caption ?? manifestOverride?.caption ?? (target.kind === 'photo' ? target.entry.caption || '' : ''),
        location: savedFraming?.location ?? manifestOverride?.location ?? (target.kind === 'photo' ? target.entry.location || '' : ''),
        focalX: savedFraming?.focalX ?? 50,
        focalY: savedFraming?.focalY ?? 50,
        status: 'ready',
      });
    }

    nextItems.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    setItems(nextItems);
    setUnmatchedPaths(rejected.slice(0, 12));
    setSummary(null);
  };

  const toggleAll = (checked: boolean) => {
    setItems((prev) => prev.map((it) => (it.isMaster ? it : { ...it, selected: checked })));
  };

  const updateItem = (id: string, patch: Partial<QueuedManifestFile>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const uploadOne = async (item: QueuedManifestFile): Promise<{ url: string; mediaId: string; deduplicated: boolean } | null> => {
    if (!v2Client) return null;
    if (item.uploadedUrl && item.uploadedMediaId) {
      return { url: item.uploadedUrl, mediaId: item.uploadedMediaId, deduplicated: true };
    }
    updateItem(item.id, { status: 'uploading', error: undefined });
    try {
      const base64Data = await readFileAsDataUrl(item.file);
      const mimeType =
        item.file.type ||
        (item.relativePath.endsWith('.webp')
          ? 'image/webp'
          : item.relativePath.endsWith('.png')
            ? 'image/png'
            : item.relativePath.endsWith('.mp4')
              ? 'video/mp4'
              : item.relativePath.endsWith('.ico')
                ? 'image/x-icon'
                : 'image/jpeg');
      const res = await v2Client.bulkImportSalikramFile({
        relativePath: item.relativePath,
        fileName: item.file.name,
        mimeType,
        base64Data,
        altText: item.alt,
        caption: item.caption || undefined,
        location: item.location || undefined,
      });
      updateItem(item.id, {
        status: res.deduplicated ? 'deduplicated' : 'imported',
        uploadedUrl: res.asset.url,
        uploadedMediaId: res.asset.id,
        error: undefined,
      });
      return { url: res.asset.url, mediaId: res.asset.id, deduplicated: res.deduplicated };
    } catch (err) {
      updateItem(item.id, {
        status: 'error',
        error: (err as Error).message || 'Upload failed',
      });
      return null;
    }
  };

  const handleImportAndStage = async () => {
    if (!v2Client) {
      setSummary({ type: 'err', text: 'Authenticated owner API client is unavailable.' });
      return;
    }
    const queue = items.filter((i) => i.selected && !i.isMaster);
    if (queue.length === 0) {
      setSummary({ type: 'err', text: 'Select at least one recognized manifest file to import.' });
      return;
    }
    setBusy(true);
    setSummary(null);
    setProgress({ done: 0, total: queue.length, label: 'Uploading and validating assets...' });
    const assignments: Array<{
      relativePath: string;
      mediaUrl: string;
      mediaId?: string;
      forceOverwrite?: boolean;
      metadata?: { alt?: string; caption?: string; location?: string; focalX?: number; focalY?: number };
    }> = [];
    let failedCount = 0;
    let importedCount = 0;
    let alreadyExistingCount = 0;

    for (let idx = 0; idx < queue.length; idx += 1) {
      const item = queue[idx];
      setProgress({ done: idx, total: queue.length, label: `Importing ${item.label} (${idx + 1}/${queue.length})...` });
      const uploaded = await uploadOne(item);
      if (!uploaded) {
        failedCount += 1;
        continue;
      }
      if (uploaded.deduplicated) {
        alreadyExistingCount += 1;
      } else {
        importedCount += 1;
      }
      assignments.push({
        relativePath: item.relativePath,
        mediaUrl: uploaded.url,
        mediaId: uploaded.mediaId,
        forceOverwrite: item.forceOverwrite || undefined,
        metadata: {
          alt: item.alt,
          caption: item.caption || undefined,
          location: item.location || undefined,
          focalX: item.focalX,
          focalY: item.focalY,
        },
      });
    }
    setProgress({ done: queue.length, total: queue.length, label: 'Staging draft assignments...' });

    if (assignments.length === 0) {
      setBusy(false);
      setProgress(null);
      setSummary({
        type: 'err',
        text: `All ${failedCount} selected upload(s) failed. Check each error below and retry.`,
        counts: {
          imported: 0,
          assigned: 0,
          alreadyExisting: 0,
          preservedExisting: 0,
          unassignedOptional: items.filter((i) => i.isMaster).length,
          failed: failedCount,
        },
      });
      return;
    }

    try {
      const stageRes = await v2Client.stageSalikramManifestDraft({
        assignments,
        allowOverwriteExisting,
        applyLoginAppearance: false,
      });
      setLastUndoState({
        previousSnapshot: stageRes.previousSnapshot,
        createdVideoIds: stageRes.createdVideoIds || [],
        createdAlbumIds: stageRes.createdAlbumIds || [],
        createdTravelIds: stageRes.createdTravelIds || [],
        createdLifeLatelyIds: stageRes.createdLifeLatelyIds || [],
        createdArticleIds: stageRes.createdArticleIds || [],
        createdLiteratureIds: stageRes.createdLiteratureIds || [],
        previousVideoSnapshots: stageRes.previousVideoSnapshots || [],
        previousLoginAppearance: stageRes.previousLoginAppearance || null,
      });
      setDraftConfig(stageRes.draftConfig);
      await onCompleted?.();
      const masterCount = items.filter((i) => i.isMaster).length;
      const counts = {
        imported: importedCount,
        assigned: stageRes.appliedSlots.length + (stageRes.createdVideoIds?.length || 0),
        alreadyExisting: alreadyExistingCount,
        preservedExisting: stageRes.skippedSlots.length + (stageRes.skippedVideos?.length || 0),
        unassignedOptional: (stageRes.unassignedOptional?.length || 0) + masterCount,
        failed: failedCount,
      };
      const stagedLoginSlot = stageRes.appliedSlots.some((s) =>
        s.slot.includes('loginLogo') || s.slot.includes('loginBackground')
      );
      setSummary({
        type: failedCount > 0 ? 'err' : 'ok',
        text:
          failedCount > 0
            ? `Draft staging finished with ${failedCount} upload error(s). Nothing was published.`
            : stagedLoginSlot
              ? 'All selected media staged safely as drafts. Open Preview to review website slots, or go to Admin Login Appearance to apply the staged login portrait and backgrounds.'
              : 'All selected media staged safely as drafts. Open Preview to review before publishing.',
        counts,
      });
    } catch (err) {
      setSummary({
        type: 'err',
        text: (err as Error).message || 'Could not stage draft assignments.',
      });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const handleImportMyWebsiteAssets = async () => {
    if (!v2Client) {
      setSummary({ type: 'err', text: 'Authenticated owner API client is unavailable.' });
      return;
    }
    // If local supplied hashed assets are available (development preview), import & stage them directly in one click.
    if (import.meta.env.DEV && suppliedPack?.available) {
      setBusy(true);
      setSummary(null);
      setProgress({ done: 0, total: suppliedPack.totalMatched, label: 'Validating and staging supplied website assets...' });
      try {
        const res = await v2Client.importSuppliedAssets({
          allowOverwriteExisting,
          applyIdentityPreset: true,
        });
        setProgress({ done: suppliedPack.totalMatched, total: suppliedPack.totalMatched, label: 'Completed draft staging.' });
        setLastUndoState({
          previousSnapshot: res.previousSnapshot,
          createdVideoIds: res.createdVideoIds || [],
          createdAlbumIds: res.createdAlbumIds || [],
          createdTravelIds: res.createdTravelIds || [],
          createdLifeLatelyIds: res.createdLifeLatelyIds || [],
          createdArticleIds: res.createdArticleIds || [],
          createdLiteratureIds: res.createdLiteratureIds || [],
          previousVideoSnapshots: res.previousVideoSnapshots || [],
          previousLoginAppearance: res.previousLoginAppearance || null,
        });
        setDraftConfig(res.draftConfig);
        await v2Client.getSuppliedAssetsStatus().then(setSuppliedPack).catch(() => {});
        await onCompleted?.();
        setSummary({
          type: res.failedCount > 0 ? 'err' : 'ok',
          text:
            res.failedCount > 0
              ? `Imported supplied assets with ${res.failedCount} error(s). Nothing was published automatically.`
              : 'All supplied portraits, Kalinchok & Mustang photographs, and draft films are staged safely. Review Preview before publishing, or apply login assets inside Admin Login Appearance.',
          counts: {
            imported: res.importedCount,
            assigned: res.assignedCount,
            alreadyExisting: res.alreadyExistingCount,
            preservedExisting: res.preservedCount,
            unassignedOptional: res.unassignedOptionalCount,
            failed: res.failedCount,
          },
        });
      } catch (err) {
        setSummary({ type: 'err', text: (err as Error).message || 'Could not import supplied assets.' });
      } finally {
        setBusy(false);
        setProgress(null);
      }
      return;
    }

    // Production Worker path: let the owner select their extracted salikram/ folder once for R2 + D1 staging.
    folderInputRef.current?.click();
  };

  const handleUndo = async () => {
    if (!v2Client || !lastUndoState) return;
    setBusy(true);
    try {
      const res = await v2Client.undoSalikramManifestStage(lastUndoState);
      setDraftConfig(res.draftConfig);
      setLastUndoState(null);
      await onCompleted?.();
      const deletedVideos = res.deletedDraftVideoIds?.length || 0;
      setSummary({
        type: 'ok',
        text: `Reverted last staged draft assignments${deletedVideos ? ` and removed ${deletedVideos} draft video(s)` : ''}. Published website and existing videos were untouched.`,
      });
    } catch (err) {
      setSummary({ type: 'err', text: (err as Error).message || 'Undo failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E4E7EC] dark:border-[#1E3552] bg-white dark:bg-[#0D223B] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F9FAFB] dark:hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#081B32] text-white flex items-center justify-center shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[16px] font-bold text-[#101828] dark:text-white truncate">
              Asset Pack Bulk Importer (Owner Only)
            </div>
            <div className="text-[14px] text-[#475467] dark:text-slate-400">
              Import the extracted <code className="text-[13px]">salikram/</code> folder by relative path — staged strictly as drafts
            </div>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-5 h-5 text-[#667085] shrink-0" /> : <ChevronDown className="w-5 h-5 text-[#667085] shrink-0" />}
      </button>

      {expanded && (
        <div className="px-5 pb-5 pt-2 border-t border-[#E4E7EC] dark:border-[#1E3552] space-y-4">
          <div className="rounded-xl bg-[#F4F6F9] dark:bg-[#081B32] border border-[#E4E7EC] dark:border-[#1E3552] p-3.5 text-[14px] text-[#344054] dark:text-slate-300 flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#FF7000] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-[#101828] dark:text-white">
                Safe Draft-Only Import
              </p>
              <p>
                Binary originals stay outside Git and production builds. Each uploaded file is validated on the server (magic bytes, size limit, safe relative path, SHA-256 deduplication). Assignments only fill empty or placeholder slots unless you explicitly tick overwrite, and nothing goes live until you publish.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={folderInputRef}
              type="file"
              multiple
              {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
              className="hidden"
              onChange={handleFolderSelect}
            />
            <button
              type="button"
              onClick={handleImportMyWebsiteAssets}
              disabled={busy}
              className="h-11 px-5 rounded-xl bg-[#FF7000] hover:bg-[#E06200] text-white text-[15px] font-semibold inline-flex items-center gap-2 disabled:opacity-50 shadow-sm"
            >
              {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {busy ? 'Importing...' : 'Apply Complete Personalisation'}
            </button>

            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              disabled={busy}
              className="h-11 px-4 rounded-xl bg-[#081B32] hover:bg-[#102A4A] text-white text-[15px] font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <FolderOpen className="w-4 h-4" />
              Select salikram Folder
            </button>

            {items.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => toggleAll(true)}
                  disabled={busy}
                  className="h-11 px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#1E3552] text-[14px] font-semibold text-[#344054] dark:text-slate-200 hover:border-[#FF7000]"
                >
                  Select All ({items.filter((i) => !i.isMaster).length})
                </button>
                <button
                  type="button"
                  onClick={() => toggleAll(false)}
                  disabled={busy}
                  className="h-11 px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#1E3552] text-[14px] font-semibold text-[#344054] dark:text-slate-200 hover:border-[#FF7000]"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={handleImportAndStage}
                  disabled={busy || selectedCount === 0}
                  className="h-11 px-4 rounded-xl border border-[#FF7000] text-[#FF7000] hover:bg-[#FF7000] hover:text-white text-[15px] font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {busy ? 'Importing...' : `Import & Stage Selected (${selectedCount})`}
                </button>
              </>
            )}

            {lastUndoState && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={busy}
                className="h-11 px-4 rounded-xl border border-amber-400 text-amber-800 dark:text-amber-200 text-[14px] font-semibold inline-flex items-center gap-2 hover:bg-amber-50 dark:hover:bg-amber-950/30"
              >
                <RotateCcw className="w-4 h-4" />
                Undo Last Stage
              </button>
            )}
          </div>

          {progress && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-[13px] text-[#344054] dark:text-slate-300">
                <span>{progress.label}</span>
                <span className="tabular-nums font-semibold">
                  {progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EAECF0] dark:bg-[#1E3552] overflow-hidden">
                <div
                  className="h-full bg-[#FF7000] transition-all duration-200"
                  style={{ width: `${progress.total > 0 ? Math.min(100, (progress.done / progress.total) * 100) : 0}%` }}
                />
              </div>
            </div>
          )}

          {import.meta.env.DEV && suppliedPack?.available && items.length === 0 && (
            <div className="rounded-xl border border-[#E4E7EC] dark:border-[#1E3552] bg-[#F9FAFB] dark:bg-[#081B32]/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                <span className="font-semibold text-[#101828] dark:text-white">
                  Supplied Development Pack Detected ({suppliedPack.totalMatched} matched files)
                </span>
                <span className="text-[#475467] dark:text-slate-300">
                  {suppliedPack.brandCount} brand · {suppliedPack.photoCount} photos · {suppliedPack.filmCount} films · {suppliedPack.posterCount} posters · {suppliedPack.masterCount} master
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[240px] overflow-y-auto pt-1">
                {suppliedPack.items.filter((i) => !i.isMaster).slice(0, 18).map((item) => (
                  <div
                    key={item.relativePath}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-white dark:bg-[#0D223B] border border-[#EAECF0] dark:border-[#1E3552]"
                  >
                    <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F2F4F7] dark:bg-[#081B32] shrink-0">
                      {item.kind === 'film' ? (
                        <video src={`/assets/aistudio/${item.fileName}`} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                      ) : (
                        <img
                          src={`/assets/aistudio/${item.fileName}`}
                          alt={item.alt}
                          className={`w-full h-full ${item.kind === 'brand' ? 'object-cover object-top rounded-full' : 'object-cover'}`}
                        />
                      )}
                    </div>
                    <div className="min-w-0 text-[12px]">
                      <div className="font-semibold text-[#101828] dark:text-white truncate">{item.label}</div>
                      <div className="text-[#667085] dark:text-slate-400 truncate">
                        {item.relativePath}{item.alreadyImported ? ' · Imported' : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <label className="inline-flex items-center gap-2.5 text-[14px] text-[#344054] dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allowOverwriteExisting}
              onChange={(e) => setAllowOverwriteExisting(e.target.checked)}
              className="w-4 h-4 accent-[#FF7000] rounded"
            />
            Replace all existing website visual assignments with my supplied assets.
          </label>

          {manifestReport && (
            <div
              className={`rounded-xl p-3.5 text-[13px] border ${
                manifestReport.ok
                  ? 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/30 dark:border-sky-800 dark:text-sky-200'
                  : 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800 dark:text-red-200'
              }`}
            >
              {manifestReport.ok ? (
                <span>
                  Validated <strong>manifest.json</strong> ({manifestReport.brandCount} brand, {manifestReport.photoCount} photo, {manifestReport.filmCount} film entries
                  {manifestReport.portraitSource ? `, recrop master: ${manifestReport.portraitSource}` : ''}).
                </span>
              ) : (
                <span>
                  <strong>manifest.json validation error:</strong> {manifestReport.errors.join(' ')}
                </span>
              )}
              {manifestReport.warnings.length > 0 && (
                <div className="mt-1 opacity-90">Warnings: {manifestReport.warnings.join(' ')}</div>
              )}
            </div>
          )}

          {summary && (
            <div
              className={`rounded-xl p-3.5 text-[14px] border space-y-2.5 ${
                summary.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-800 dark:text-red-200'
              }`}
            >
              <p className="font-semibold">{summary.text}</p>
              {summary.counts && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[13px]">
                  {[
                    ['Successfully imported', summary.counts.imported],
                    ['Successfully assigned', summary.counts.assigned],
                    ['Already existing', summary.counts.alreadyExisting],
                    ['Preserved existing content', summary.counts.preservedExisting],
                    ['Unassigned optional media', summary.counts.unassignedOptional],
                    ['Failed imports', summary.counts.failed],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="rounded-lg bg-white/70 dark:bg-[#081B32]/50 px-2.5 py-2 border border-black/5 dark:border-white/10">
                      <div className="text-[18px] font-bold leading-tight">{val}</div>
                      <div className="text-[12px] opacity-85 leading-snug">{label}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {missingManifestPaths.length > 0 && (
            <div className="rounded-xl p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[14px] text-amber-950 dark:text-amber-100 space-y-1">
              <div className="font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Not found in selected folder ({missingManifestPaths.length} expected file{missingManifestPaths.length === 1 ? '' : 's'}):
              </div>
              <p className="text-[13px] opacity-90 break-words">{missingManifestPaths.join(', ')}</p>
            </div>
          )}

          {missingOptionalFiles.length > 0 && (
            <div className="text-[13px] text-[#667085] dark:text-slate-400">
              Optional missing files noted in manifest:{' '}
              {missingOptionalFiles.map((f) => `${f.relativePath} (${f.reason})`).join('; ')}
            </div>
          )}

          {unmatchedPaths.length > 0 && (
            <div className="text-[13px] text-[#667085] dark:text-slate-400">
              Ignored non-manifest files: {unmatchedPaths.join(', ')}
            </div>
          )}

          {items.length > 0 && (
            <div className="divide-y divide-[#E4E7EC] dark:divide-[#1E3552] border border-[#E4E7EC] dark:border-[#1E3552] rounded-xl overflow-hidden max-h-[540px] overflow-y-auto">
              {items.map((item) => (
                <div key={item.id} className="p-3.5 bg-white dark:bg-[#0D223B] space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        disabled={item.isMaster || busy}
                        onChange={(e) => updateItem(item.id, { selected: e.target.checked })}
                        aria-label={`Select ${item.relativePath}`}
                        className="w-4 h-4 accent-[#FF7000] shrink-0"
                      />
                      <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#F2F4F7] dark:bg-[#081B32] border border-[#E4E7EC] dark:border-[#1E3552] shrink-0">
                        {item.isVideo ? (
                          <video src={item.previewUrl} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                        ) : (
                          <img src={item.previewUrl} alt={item.alt} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-bold text-[#101828] dark:text-white truncate">
                          {item.label}
                        </div>
                        <div className="text-[13px] text-[#475467] dark:text-slate-400 truncate">
                          {item.relativePath} · {item.recommendedSize} · {Math.max(1, Math.round(item.file.size / 1024))} KB
                        </div>
                        <div className="text-[12px] text-[#667085] dark:text-slate-400 truncate">
                          {item.isMaster
                            ? 'Master recrop file only — never assigned automatically'
                            : item.isPlaceholderTarget
                              ? 'Destination: Empty or placeholder slot (safe to stage)'
                              : `Destination currently custom: ${item.currentSlotUrl}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pl-7 sm:pl-0">
                      {!item.isMaster && (
                        <button
                          type="button"
                          onClick={() => setEditingId(editingId === item.id ? null : item.id)}
                          className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#1E3552] text-[13px] font-semibold text-[#344054] dark:text-slate-200 hover:border-[#FF7000]"
                        >
                          {editingId === item.id ? 'Done' : 'Edit Details'}
                        </button>
                      )}
                      {item.status === 'imported' && (
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Check className="w-4 h-4" /> Imported
                        </span>
                      )}
                      {item.status === 'deduplicated' && (
                        <span className="text-[13px] font-semibold text-sky-700 dark:text-sky-300">Reused (duplicate)</span>
                      )}
                      {item.status === 'uploading' && (
                        <span className="text-[13px] font-semibold text-[#FF7000]">Uploading…</span>
                      )}
                      {item.status === 'error' && (
                        <button
                          type="button"
                          onClick={() => uploadOne(item)}
                          disabled={busy}
                          className="h-9 px-3 rounded-lg bg-red-600 text-white text-[13px] font-semibold hover:bg-red-700"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  </div>

                  {item.error && (
                    <div className="text-[13px] text-red-700 dark:text-red-300 pl-7">{item.error}</div>
                  )}

                  {editingId === item.id && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#E4E7EC] dark:border-[#1E3552]">
                      <label className="block space-y-1">
                        <span className="text-[12px] font-semibold text-[#475467] dark:text-slate-400">Alt text</span>
                        <input
                          value={item.alt}
                          onChange={(e) => updateItem(item.id, { alt: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[13px]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[12px] font-semibold text-[#475467] dark:text-slate-400">Caption</span>
                        <input
                          value={item.caption}
                          onChange={(e) => updateItem(item.id, { caption: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[13px]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[12px] font-semibold text-[#475467] dark:text-slate-400">Location</span>
                        <input
                          value={item.location}
                          onChange={(e) => updateItem(item.id, { location: e.target.value })}
                          className="w-full h-9 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[13px]"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-[12px] font-semibold text-[#475467] dark:text-slate-400">Focus X %</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={item.focalX}
                            onChange={(e) => updateItem(item.id, { focalX: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                            className="w-full h-9 px-2 rounded-lg border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[13px]"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[12px] font-semibold text-[#475467] dark:text-slate-400">Focus Y %</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={item.focalY}
                            onChange={(e) => updateItem(item.id, { focalY: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                            className="w-full h-9 px-2 rounded-lg border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[13px]"
                          />
                        </label>
                      </div>
                      {!item.isPlaceholderTarget && (
                        <label className="sm:col-span-2 lg:col-span-4 inline-flex items-center gap-2 text-[13px] text-[#344054] dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={item.forceOverwrite}
                            onChange={(e) => updateItem(item.id, { forceOverwrite: e.target.checked })}
                            className="w-4 h-4 accent-[#FF7000]"
                          />
                          Overwrite existing custom draft slot for this file
                        </label>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
