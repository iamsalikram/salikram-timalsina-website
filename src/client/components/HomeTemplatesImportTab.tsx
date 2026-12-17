import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  GitCompare,
  History,
  Info,
  Layers,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Tablet,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  ALL_IMPORT_SECTION_KEYS,
  DEFAULT_MISSING_CONTENT_KEYS,
  HOME_IMPORT_OPTIONS,
  ORIGINAL_TEMPLATE_ID,
  ORIGINAL_TEMPLATE_META,
  type HomeImportExecuteResult,
  type HomeImportHistoryEntry,
  type HomeImportMode,
  type HomeTemplateMeta,
  type ImportComparisonReport,
  type ImportSectionKey,
} from '../../shared/homeImport';
import type { HomeLayoutDocument } from '../../shared/types';
import { createAdminClient, type PublicBootstrapData } from '../api';
import { useTheme } from '../theme';
import type { AdminModuleKey } from './AdminShell';
import { STLogoMark } from './BrandMark';
import { HomePageRenderer } from './HomeSections';

type AdminClient = ReturnType<typeof createAdminClient>;

const MODE_OPTIONS: Array<{
  id: HomeImportMode;
  title: string;
  badge?: string;
  description: string;
}> = [
  {
    id: 'missing_only',
    title: 'Import Missing Website Content Only',
    badge: 'Recommended',
    description:
      'Safely creates missing articles, videos, gallery albums/photos, documents, pages, ticker items, ad slots, and blank identity fields without overwriting customized live content.',
  },
  {
    id: 'draft_only',
    title: 'Import as Draft Only',
    description:
      'Stages the template homepage layout and missing records as drafts without altering the live public website until you explicitly publish.',
  },
  {
    id: 'replace_layout',
    title: 'Replace Homepage Layout & Restore Brand Identity Only',
    description:
      'Restores the original 18-section homepage layout, paired rows, column proportions, colors, typography, and brand identity while keeping existing articles, videos, gallery, and documents untouched.',
  },
  {
    id: 'restore_original',
    title: 'Full Original Restore (Keep User & Operational Records Safe)',
    description:
      'Restores original layout, brand identity, and template items while strictly preserving administrator accounts, messages, subscribers, comments, audit logs, and integration keys.',
  },
];

const GROUP_LABELS: Record<'identity' | 'layout' | 'collections', string> = {
  identity: 'Website Identity & Visuals',
  layout: 'Homepage Layout & Design',
  collections: 'Content Collections',
};

const LAYOUT_IDENTITY_KEYS: ImportSectionKey[] = HOME_IMPORT_OPTIONS.filter(
  (o) => o.group === 'identity' || o.group === 'layout' || o.key === 'collection.categories'
).map((o) => o.key);

export function HomeTemplatesImportTab({
  client,
  draft,
  published,
  onApplyDraftLayout,
  onNavigateModule,
  onRefreshAll,
  onStatusMessage,
}: {
  client?: AdminClient;
  draft: HomeLayoutDocument;
  published: HomeLayoutDocument;
  onApplyDraftLayout: (doc: HomeLayoutDocument) => void;
  onNavigateModule?: (mod: AdminModuleKey, opts?: { fromHomeManager?: boolean }) => void;
  onRefreshAll?: () => Promise<void>;
  onStatusMessage: (msg: string) => void;
}) {
  const { resolved, toggleLightDark } = useTheme();
  const [templateMeta, setTemplateMeta] = useState<HomeTemplateMeta>(ORIGINAL_TEMPLATE_META);
  const [importMode, setImportMode] = useState<HomeImportMode>('missing_only');
  const [selectedKeys, setSelectedKeys] = useState<ImportSectionKey[]>(DEFAULT_MISSING_CONTENT_KEYS);
  const [comparison, setComparison] = useState<ImportComparisonReport | null>(null);
  const [history, setHistory] = useState<HomeImportHistoryEntry[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [runningImport, setRunningImport] = useState(false);
  const [publishingImport, setPublishingImport] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<HomeImportExecuteResult | null>(null);
  const [confirmExecute, setConfirmExecute] = useState<'draft' | 'apply' | null>(null);
  const [confirmRollbackId, setConfirmRollbackId] = useState<string | null>(null);
  const [importNote, setImportNote] = useState('Restore missing homepage content from Original AI Studio Website');

  // Full interactive live template preview modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PublicBootstrapData | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  const loadComparisonAndHistory = useCallback(async () => {
    if (!client) return;
    setLoadingPreview(true);
    setErrorMsg(null);
    try {
      const [tplRes, cmpRes, histRes] = await Promise.all([
        client.getHomeTemplates(),
        client.previewHomeImport({
          templateId: ORIGINAL_TEMPLATE_ID,
          mode: importMode,
          selectedKeys,
        }),
        client.listHomeImportHistory(),
      ]);
      if (tplRes.templates[0]) setTemplateMeta(tplRes.templates[0]);
      setComparison(cmpRes);
      setHistory(histRes.history || []);
    } catch (e) {
      setErrorMsg((e as Error).message || 'Unable to load template comparison');
    } finally {
      setLoadingPreview(false);
    }
  }, [client, importMode, selectedKeys]);

  useEffect(() => {
    loadComparisonAndHistory().catch(() => {});
  }, [loadComparisonAndHistory]);

  const handleOpenTemplatePreview = async () => {
    if (!client) return;
    setPreviewOpen(true);
    if (previewData) return;
    setPreviewLoading(true);
    try {
      const data = await client.getOriginalTemplatePreview();
      setPreviewData(data);
    } catch (e) {
      setErrorMsg((e as Error).message || 'Failed to load interactive template preview');
      setPreviewOpen(false);
    } finally {
      setPreviewLoading(false);
    }
  };

  const toggleKey = (key: ImportSectionKey) => {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleModeChange = (nextMode: HomeImportMode) => {
    setImportMode(nextMode);
    if (nextMode === 'replace_layout') {
      setSelectedKeys(LAYOUT_IDENTITY_KEYS);
    } else if (nextMode === 'restore_original') {
      setSelectedKeys(ALL_IMPORT_SECTION_KEYS);
    } else if (nextMode === 'missing_only') {
      setSelectedKeys(DEFAULT_MISSING_CONTENT_KEYS);
    }
  };

  const handleExecuteImport = async (draftOnlyOverride: boolean) => {
    if (!client || selectedKeys.length === 0) return;
    setRunningImport(true);
    setErrorMsg(null);
    try {
      const res = await client.executeHomeImport({
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: draftOnlyOverride ? 'draft_only' : importMode,
        selectedKeys,
        importAsDraftOnly: draftOnlyOverride || importMode === 'draft_only',
        note: importNote,
      });
      setLastResult(res);
      setConfirmExecute(null);
      onApplyDraftLayout(res.draftLayout);
      if (onRefreshAll) await onRefreshAll();
      await loadComparisonAndHistory();
      const totalCreated = Object.values(res.createdCounts).reduce((a, b) => a + b, 0);
      const totalUpdated = Object.values(res.updatedCounts).reduce((a, b) => a + b, 0);
      onStatusMessage(
        `${draftOnlyOverride || importMode === 'draft_only' ? 'Staged draft import' : 'Imported selected content'}: ${totalCreated} created, ${totalUpdated} updated. Safety backup ${res.safetyBackupId} created.`
      );
    } catch (e) {
      setErrorMsg((e as Error).message || 'Import execution failed');
    } finally {
      setRunningImport(false);
    }
  };

  const stagedEntry = useMemo(
    () => history.find((h) => h.status === 'staged_draft' || h.status === 'applied'),
    [history]
  );

  const handlePublishImported = async () => {
    if (!client) return;
    setPublishingImport(true);
    setErrorMsg(null);
    try {
      const res = await client.publishImportedHome({
        importId: stagedEntry?.id,
        note: importNote || 'Published imported Original AI Studio Website content',
      });
      onApplyDraftLayout(res.publishedLayout);
      if (onRefreshAll) await onRefreshAll();
      await loadComparisonAndHistory();
      onStatusMessage(
        `Published imported homepage v${res.publishedLayout.versionNumber} live (${res.promotedCount} staged draft item${res.promotedCount === 1 ? '' : 's'} promoted).`
      );
    } catch (e) {
      setErrorMsg((e as Error).message || 'Failed to publish imported content');
    } finally {
      setPublishingImport(false);
    }
  };

  const handleRollbackImport = async (importId: string) => {
    if (!client) return;
    setRollingBackId(importId);
    setErrorMsg(null);
    try {
      const res = await client.rollbackHomeImport(importId);
      setConfirmRollbackId(null);
      onApplyDraftLayout(res.draftLayout);
      if (onRefreshAll) await onRefreshAll();
      await loadComparisonAndHistory();
      onStatusMessage('Pre-import backup restored cleanly and newly imported records removed.');
    } catch (e) {
      setErrorMsg((e as Error).message || 'Rollback failed');
    } finally {
      setRollingBackId(null);
    }
  };

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const totalNewSelected = useMemo(
    () =>
      (comparison?.rows || [])
        .filter((r) => r.selected)
        .reduce((sum, r) => sum + r.newCount, 0),
    [comparison]
  );

  if (!client) {
    return (
      <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-6 text-xs text-slate-600 dark:text-slate-300">
        Templates & Import requires an authenticated Administration Console API client.
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold">×</button>
        </div>
      )}

      {lastResult && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Import completed ({lastResult.importEntry.status === 'staged_draft' ? 'Staged as Draft' : 'Applied to Draft & Missing Collections'})
              </span>
            </div>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
              Safety Backup: {lastResult.safetyBackupId}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            {Object.entries(lastResult.createdCounts)
              .filter(([, count]) => count > 0)
              .map(([k, count]) => (
                <span key={`c-${k}`} className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                  +{count} {k}
                </span>
              ))}
            {Object.entries(lastResult.updatedCounts)
              .filter(([, count]) => count > 0)
              .map(([k, count]) => (
                <span key={`u-${k}`} className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200">
                  Updated {count} {k}
                </span>
              ))}
            {Object.entries(lastResult.skippedCounts)
              .filter(([, count]) => count > 0)
              .map(([k, count]) => (
                <span key={`s-${k}`} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0A2547] text-slate-600 dark:text-slate-300">
                  Preserved {count} existing {k}
                </span>
              ))}
          </div>
        </div>
      )}

      {/* 1. Template Card: Original AI Studio Website */}
      <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row gap-5 items-start">
          <div className="w-full lg:w-72 rounded-xl overflow-hidden border border-[#DDE7F3] dark:border-[#183E6B] bg-[#EFF6FD] dark:bg-[#031B38] shrink-0">
            <div className="px-3 py-2 bg-white dark:bg-[#03162D] border-b border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <STLogoMark variant={resolved === 'dark' ? 'white' : 'navy'} size={22} />
                <span className="font-display font-bold text-[11px]">Salikram Timalsina</span>
              </div>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-[#0A2547] text-[#155EEF] dark:text-[#38BDF8]">
                v{templateMeta.version}
              </span>
            </div>
            <div className="p-3 flex items-center gap-3">
              <div className="flex-1 space-y-1 min-w-0">
                <div className="font-display font-extrabold text-sm leading-tight">Original AI Studio Website</div>
                <div className="text-[10.5px] italic text-[#0667FD] dark:text-[#38BDF8]">
                  &ldquo;Success is a series of small wins.&rdquo;
                </div>
              </div>
              <img
                src={templateMeta.previewHeroImage}
                alt="Original AI Studio Website Hero Visual"
                className="w-20 h-20 rounded-lg object-cover object-top border border-white/60 shrink-0"
              />
            </div>
          </div>

          <div className="flex-1 space-y-3 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#155EEF] dark:text-[#38BDF8]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Immutable Starter Template</span>
                </div>
                <h2 className="font-display font-bold text-base mt-0.5">{templateMeta.name}</h2>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
                  {templateMeta.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenTemplatePreview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-semibold"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadComparisonAndHistory()}
                  disabled={loadingPreview}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold hover:border-[#155EEF]"
                >
                  <GitCompare className={`w-3.5 h-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
                  <span>Compare With Live Website</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                { label: 'Sections', val: templateMeta.counts.sections },
                { label: 'Articles', val: templateMeta.counts.articles },
                { label: 'Videos', val: templateMeta.counts.videos },
                { label: 'Albums / Photos', val: `${templateMeta.counts.albums} / ${templateMeta.counts.photos}` },
                { label: 'Documents', val: templateMeta.counts.documents },
                { label: 'Pages / Ads', val: `${templateMeta.counts.pages} / ${templateMeta.counts.adSlots}` },
              ].map((m) => (
                <div key={m.label} className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                  <div className="font-display font-bold text-sm tabular-nums">{m.val}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">{m.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Security & Data Isolation Notice */}
        <div className="p-3 rounded-lg bg-blue-50/80 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B] flex items-start gap-2.5 text-[11.5px]">
          <ShieldCheck className="w-4 h-4 text-[#155EEF] dark:text-[#38BDF8] shrink-0 mt-0.5" />
          <div className="text-slate-700 dark:text-slate-200">
            <strong>Production Safety Guarantee:</strong> User accounts, Cloudflare Access settings, integration keys, messages, comments, subscribers, and audit logs are strictly excluded. All imported statistical counters (views, downloads, impressions, clicks) initialize to <strong>0</strong>, and a pre-import backup is saved automatically before any change.
          </div>
        </div>
      </section>

      {/* 2. Import Mode & Selective Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-5 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-3">
          <div>
            <h3 className="font-display font-bold text-sm">1. Choose Import Mode</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Defaults to non-destructive import of missing content only.
            </p>
          </div>
          <div className="space-y-2">
            {MODE_OPTIONS.map((m) => (
              <label
                key={m.id}
                className={`block p-3 rounded-xl border cursor-pointer transition-colors ${
                  importMode === m.id
                    ? 'border-[#155EEF] bg-blue-50/60 dark:bg-[#07264D]'
                    : 'border-[#E2E8F0] dark:border-[#123661] hover:border-[#94A3B8]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="home-import-mode"
                    checked={importMode === m.id}
                    onChange={() => handleModeChange(m.id)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-xs">{m.title}</span>
                      {m.badge && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                          {m.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{m.description}</p>
                  </div>
                </div>
              </label>
            ))}
          </div>

          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] space-y-2">
            <label className="block font-semibold text-[11px]">Import Log Note</label>
            <input
              type="text"
              value={importNote}
              onChange={(e) => setImportNote(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
              placeholder="Optional note recorded in Import History..."
            />
          </div>
        </section>

        <section className="xl:col-span-7 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm">2. Select Content & Design Sections ({selectedKeys.length} / {ALL_IMPORT_SECTION_KEYS.length})</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Choose exact identity fields, layout layers, or public collections to import.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedKeys(DEFAULT_MISSING_CONTENT_KEYS)}
                className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[11px] font-semibold hover:border-[#155EEF]"
              >
                Recommended Preset
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys(LAYOUT_IDENTITY_KEYS)}
                className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[11px] font-semibold hover:border-[#155EEF]"
              >
                Layout & Identity
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys(ALL_IMPORT_SECTION_KEYS)}
                className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[11px] font-semibold hover:border-[#155EEF]"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys([])}
                className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[11px] font-semibold text-slate-500"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['identity', 'layout', 'collections'] as const).map((group) => {
              const items = HOME_IMPORT_OPTIONS.filter((o) => o.group === group);
              const allInGroup = items.every((i) => selectedSet.has(i.key));
              return (
                <div key={group} className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E2E8F0] dark:border-[#123661]">
                    <span className="font-display font-bold text-[11.5px] text-[#155EEF] dark:text-[#38BDF8]">
                      {GROUP_LABELS[group]}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const groupKeys = items.map((i) => i.key);
                        setSelectedKeys((prev) =>
                          allInGroup
                            ? prev.filter((k) => !groupKeys.includes(k))
                            : Array.from(new Set([...prev, ...groupKeys]))
                        );
                      }}
                      className="text-[10px] font-semibold underline"
                    >
                      {allInGroup ? 'Uncheck' : 'Check all'}
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {items.map((opt) => (
                      <label key={opt.key} className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedSet.has(opt.key)}
                          onChange={() => toggleKey(opt.key)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[11.5px] leading-tight">{opt.label}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">{opt.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 3. Side-by-Side Comparison & Validation Findings */}
      {comparison && (
        <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm">3. Compare With Live Website & Validation Report</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Live site ({comparison.liveSummary.siteName}, Published v{published.versionNumber}, Draft v{draft.versionNumber}, {comparison.liveSummary.totalLiveRecords} records) vs Original Template ({comparison.templateSummary.totalTemplateRecords} records)
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadComparisonAndHistory()}
              disabled={loadingPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] text-[11px] font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
              <span>Refresh Comparison</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-[#E2E8F0] dark:border-[#123661] rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-[#02162E] text-left text-[11px] text-slate-500 border-b border-[#E2E8F0] dark:border-[#123661]">
                  <th className="py-2 px-3">Section / Collection</th>
                  <th className="py-2 px-2 text-center">Live</th>
                  <th className="py-2 px-2 text-center">Template</th>
                  <th className="py-2 px-2 text-center">New</th>
                  <th className="py-2 px-2 text-center">Matching</th>
                  <th className="py-2 px-2 text-center">Conflicts</th>
                  <th className="py-2 px-3">Planned Action</th>
                  <th className="py-2 px-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0F2F57]">
                {comparison.rows.map((row) => (
                  <tr key={row.key} className={!row.selected ? 'opacity-55' : ''}>
                    <td className="py-2 px-3 font-semibold">{row.label}</td>
                    <td className="py-2 px-2 text-center tabular-nums">{row.liveCount}</td>
                    <td className="py-2 px-2 text-center tabular-nums">{row.templateCount}</td>
                    <td className="py-2 px-2 text-center tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {row.newCount > 0 ? `+${row.newCount}` : '0'}
                    </td>
                    <td className="py-2 px-2 text-center tabular-nums">{row.matchingCount}</td>
                    <td className="py-2 px-2 text-center tabular-nums">
                      {row.conflictingCount > 0 ? (
                        <span className="text-amber-600 font-bold">{row.conflictingCount}</span>
                      ) : (
                        0
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                          row.plannedAction === 'Create Missing'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : row.plannedAction === 'Stage as Draft'
                              ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                              : row.plannedAction === 'Update Selected' || row.plannedAction === 'Merge Safe'
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-[#155EEF] dark:text-[#38BDF8]'
                                : 'bg-slate-100 dark:bg-[#0A2547] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {row.plannedAction}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-[11px] text-slate-500 dark:text-slate-400">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Validation Findings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Starter Files & Sample Video Warnings ({comparison.validation.warnings.length})</span>
                </div>
                {onNavigateModule && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onNavigateModule('documents', { fromHomeManager: true })}
                      className="px-2 py-0.5 rounded bg-white dark:bg-[#041F3E] border border-amber-300 text-[10.5px] font-semibold"
                    >
                      Documents →
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('videos', { fromHomeManager: true })}
                      className="px-2 py-0.5 rounded bg-white dark:bg-[#041F3E] border border-amber-300 text-[10.5px] font-semibold"
                    >
                      Videos →
                    </button>
                  </div>
                )}
              </div>
              <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-[11px] text-amber-900 dark:text-amber-200">
                {comparison.validation.warnings.map((w) => (
                  <li key={w.id} className="leading-snug">
                    <strong>{w.title}:</strong> {w.detail}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#02162E] space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-[#155EEF] dark:text-[#38BDF8]">
                <Info className="w-4 h-4" />
                <span>Validation Status ({comparison.validation.errors.length} Errors)</span>
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                {comparison.validation.notices.map((n) => (
                  <li key={n.id}>
                    <strong>{n.title}:</strong> {n.detail}
                  </li>
                ))}
                {comparison.validation.errors.map((err) => (
                  <li key={err.id} className="text-red-600 font-semibold">
                    {err.title}: {err.detail}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 4. Execution Action Bar with Explicit Owner Confirmation */}
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11.5px] text-slate-600 dark:text-slate-300">
              Ready: <strong>{selectedKeys.length}</strong> section groups selected ({totalNewSelected} new item{totalNewSelected === 1 ? '' : 's'} detected vs live site).
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {confirmExecute ? (
                <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-blue-50 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B]">
                  <span className="font-semibold text-[11.5px]">
                    {confirmExecute === 'draft'
                      ? 'Confirm staging selected items as Draft (live site stays unchanged)?'
                      : `Confirm importing ${selectedKeys.length} groups in "${importMode}" mode (safety backup auto-created)?`}
                  </span>
                  <button
                    type="button"
                    disabled={runningImport || selectedKeys.length === 0}
                    onClick={() => handleExecuteImport(confirmExecute === 'draft')}
                    className="px-3 py-1.5 rounded-lg bg-[#155EEF] text-white font-bold disabled:opacity-50"
                  >
                    {runningImport ? 'Importing...' : 'Confirm Import'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmExecute(null)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={selectedKeys.length === 0 || runningImport}
                    onClick={() => setConfirmExecute('draft')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold hover:border-[#155EEF] disabled:opacity-45"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Import as Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedKeys.length === 0 || runningImport}
                    onClick={() => setConfirmExecute('apply')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-[#0A294E] hover:bg-slate-800 text-white font-semibold disabled:opacity-45"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Import Selected Content</span>
                  </button>
                  <button
                    type="button"
                    disabled={publishingImport || (!stagedEntry && draft.blocks.length === 0)}
                    onClick={handlePublishImported}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-bold disabled:opacity-45"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{publishingImport ? 'Publishing...' : 'Publish Imported Content'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 5. Import History & One-Click Rollback */}
      <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#155EEF]" />
            <span>Import History & Rollback</span>
          </h3>
          <span className="text-[11px] text-slate-500">{history.length} recorded run{history.length === 1 ? '' : 's'}</span>
        </div>

        {history.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#183E6B] text-center text-slate-500 dark:text-slate-400">
            No template imports have been executed yet. Any future import creates a pre-import backup listed here for one-click rollback.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
            {history.map((entry) => {
              const createdSum = Object.values(entry.createdCounts || {}).reduce((a, b) => a + b, 0);
              const updatedSum = Object.values(entry.updatedCounts || {}).reduce((a, b) => a + b, 0);
              return (
                <div key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{entry.templateName}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-[#0A2547] text-[#155EEF] dark:text-[#38BDF8] text-[10px] font-bold uppercase">
                        {entry.mode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          entry.status === 'published'
                            ? 'bg-emerald-100 text-emerald-700'
                            : entry.status === 'rolled_back'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-purple-100 text-purple-700'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.importedAt} · by {entry.importedByEmail} · +{createdSum} created, {updatedSum} updated · Backup: <span className="font-mono">{entry.safetyBackupId}</span>
                    </div>
                    {entry.note && <div className="text-[11px] text-slate-600 dark:text-slate-300">{entry.note}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {entry.status !== 'rolled_back' && (
                      confirmRollbackId === entry.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={rollingBackId === entry.id}
                            onClick={() => handleRollbackImport(entry.id)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                          >
                            {rollingBackId === entry.id ? 'Restoring...' : 'Confirm Rollback'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRollbackId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRollbackId(entry.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 text-red-600 font-semibold hover:bg-red-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Rollback</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Live Template Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex flex-col">
          <div className="bg-[#01132C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/15">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#38BDF8]" />
              <span className="font-display font-bold text-xs sm:text-sm">
                Interactive Preview — {templateMeta.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center border border-white/20 rounded-lg overflow-hidden">
                {(['desktop', 'tablet', 'mobile'] as const).map((vp) => {
                  const Icon = vp === 'desktop' ? Monitor : vp === 'tablet' ? Tablet : Smartphone;
                  return (
                    <button
                      key={vp}
                      type="button"
                      onClick={() => setPreviewViewport(vp)}
                      aria-label={`Preview template ${vp}`}
                      className={`px-2 py-1 text-[11px] inline-flex items-center gap-1 ${
                        previewViewport === vp ? 'bg-[#155EEF] text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline capitalize">{vp}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={toggleLightDark}
                className="p-1.5 rounded-lg border border-white/20 text-slate-200 hover:text-white"
                title="Toggle Light / Dark"
              >
                {resolved === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-white text-[#01132C] text-xs font-bold"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close Preview</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-900/90 p-3 sm:p-6 flex justify-center">
            {previewLoading || !previewData ? (
              <div className="flex flex-col items-center justify-center text-white gap-2 py-20">
                <div className="w-6 h-6 border-2 border-[#38BDF8] border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">Rendering live Original AI Studio Website preview...</span>
              </div>
            ) : (
              <div
                style={{
                  width: previewViewport === 'mobile' ? '390px' : previewViewport === 'tablet' ? '768px' : '100%',
                  maxWidth: previewViewport === 'desktop' ? '1380px' : undefined,
                }}
                className="rounded-xl overflow-hidden border border-white/15 shadow-2xl bg-[#F8FAFC] dark:bg-[#02162E] h-fit"
              >
                <HomePageRenderer
                  layout={previewData.homeLayout}
                  settings={previewData.settings}
                  announcements={previewData.announcements}
                  articles={previewData.articles}
                  videos={previewData.videos}
                  albums={previewData.albums}
                  documents={previewData.documents}
                  adSlots={previewData.adSlots}
                  editorMode={true}
                  viewportMode={previewViewport}
                  previewEnabled={false}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
