import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  Film,
  GitCompare,
  History,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  Monitor,
  Moon,
  Play,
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
  HOME_IMPORT_STAGE_DEFINITIONS,
  ORIGINAL_TEMPLATE_ID,
  ORIGINAL_TEMPLATE_META,
  type HomeImportExecuteResult,
  type HomeImportHistoryEntry,
  type HomeImportJob,
  type HomeImportMode,
  type HomeTemplateMeta,
  type ImportComparisonReport,
  type ImportSectionKey,
  type RollbackConflictResolution,
  type RollbackInspectionReport,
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
  const [cancellingImport, setCancellingImport] = useState(false);
  const [activeJob, setActiveJob] = useState<HomeImportJob | null>(null);
  const [jobProgressPercent, setJobProgressPercent] = useState(0);
  const [activeStageLabel, setActiveStageLabel] = useState<string>('');
  const [publishingImport, setPublishingImport] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [approveScheduledSample, setApproveScheduledSample] = useState(false);
  const [showMediaMatrix, setShowMediaMatrix] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<HomeImportExecuteResult | null>(null);
  const [confirmExecute, setConfirmExecute] = useState<'draft' | 'apply' | null>(null);
  const [importNote, setImportNote] = useState('Restore missing homepage content from Original AI Studio Website');

  // Non-destructive per-import rollback inspection modal state
  const [inspectingRollbackId, setInspectingRollbackId] = useState<string | null>(null);
  const [rollbackInspection, setRollbackInspection] = useState<RollbackInspectionReport | null>(null);
  const [conflictResolutions, setConflictResolutions] = useState<Record<string, RollbackConflictResolution>>({});
  const [runningRollback, setRunningRollback] = useState(false);
  const [rollbackProgressText, setRollbackProgressText] = useState<string | null>(null);

  // Full interactive live template preview modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PublicBootstrapData | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  const cancelRequestedRef = useRef(false);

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
      const list = histRes.history || [];
      setHistory(list);

      const resumable = list.find((h) => h.status === 'running' || h.status === 'failed');
      if (resumable && (!activeJob || activeJob.id === resumable.id)) {
        const jobRes = await client.getHomeImportJob(resumable.id).catch(() => null);
        if (jobRes?.job) {
          setActiveJob(jobRes.job);
          setJobProgressPercent(
            Math.round((jobRes.job.completedStages.length / Math.max(1, jobRes.job.stages.length)) * 100)
          );
        }
      }
    } catch (e) {
      setErrorMsg((e as Error).message || 'Unable to load template comparison');
    } finally {
      setLoadingPreview(false);
    }
  }, [client, importMode, selectedKeys, activeJob?.id]);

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

  const driveImportStages = async (initialJob: HomeImportJob, isDraftMode: boolean) => {
    if (!client) return;
    setRunningImport(true);
    cancelRequestedRef.current = false;
    setActiveJob(initialJob);
    setConfirmExecute(null);
    let current = initialJob;

    try {
      let guard = 0;
      while (guard < 25) {
        guard += 1;
        if (cancelRequestedRef.current) {
          break;
        }
        const nextStage = current.stages.find((s) => !current.completedStages.includes(s));
        if (!nextStage) break;
        const def = HOME_IMPORT_STAGE_DEFINITIONS.find((d) => d.key === nextStage);
        setActiveStageLabel(def?.label || nextStage);

        const stepRes = await client.stepHomeImport(current.id);
        current = stepRes.job;
        setActiveJob(stepRes.job);
        setJobProgressPercent(stepRes.progressPercent);
        setActiveStageLabel(stepRes.stageLabel);

        if (stepRes.done) {
          const resultObj: HomeImportExecuteResult = {
            ok: true,
            importEntry: stepRes.importEntry,
            draftLayout: stepRes.draftLayout || draft,
            settings: stepRes.settings || ({} as any),
            createdCounts: stepRes.job.createdCounts,
            updatedCounts: stepRes.job.updatedCounts,
            skippedCounts: stepRes.job.skippedCounts,
            warnings: stepRes.job.warnings,
            safetyBackupId: stepRes.job.safetyBackupId || '',
          };
          setLastResult(resultObj);
          if (stepRes.draftLayout) onApplyDraftLayout(stepRes.draftLayout);
          if (onRefreshAll) await onRefreshAll();
          await loadComparisonAndHistory();
          const totalCreated = Object.values(stepRes.job.createdCounts).reduce((a, b) => a + b, 0);
          const totalUpdated = Object.values(stepRes.job.updatedCounts).reduce((a, b) => a + b, 0);
          onStatusMessage(
            `${isDraftMode ? 'Staged draft import' : 'Imported selected content'}: ${totalCreated} created, ${totalUpdated} updated. Safety backup ${stepRes.job.safetyBackupId || 'saved'}.`
          );
          break;
        }
      }
    } catch (e) {
      setErrorMsg((e as Error).message || 'Import stage interrupted. Use Retry or Resume below to continue.');
      const refreshed = await client.getHomeImportJob(current.id).catch(() => null);
      if (refreshed?.job) setActiveJob(refreshed.job);
      await loadComparisonAndHistory().catch(() => {});
    } finally {
      setRunningImport(false);
    }
  };

  const handleExecuteImport = async (draftOnlyOverride: boolean) => {
    if (!client || selectedKeys.length === 0) return;
    setRunningImport(true);
    setErrorMsg(null);
    const effectiveMode: HomeImportMode = draftOnlyOverride ? 'draft_only' : importMode;
    try {
      const startRes = await client.startHomeImport({
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: effectiveMode,
        selectedKeys,
        importAsDraftOnly: draftOnlyOverride || importMode === 'draft_only',
        note: importNote,
      });
      setJobProgressPercent(startRes.progressPercent);
      await driveImportStages(startRes.job, Boolean(startRes.job.draftOnly));
    } catch (e) {
      setErrorMsg((e as Error).message || 'Unable to start staged import');
      setRunningImport(false);
    }
  };

  const handleResumeJob = async (jobOrId: HomeImportJob | string) => {
    if (!client) return;
    setErrorMsg(null);
    try {
      const job =
        typeof jobOrId === 'string' ? (await client.getHomeImportJob(jobOrId)).job : jobOrId;
      await driveImportStages(job, job.draftOnly);
    } catch (e) {
      setErrorMsg((e as Error).message || 'Unable to resume import job');
    }
  };

  const handleCancelJob = async (jobId: string) => {
    if (!client) return;
    cancelRequestedRef.current = true;
    setCancellingImport(true);
    setErrorMsg(null);
    setActiveStageLabel('Cancelling & reverting partial staged records...');
    try {
      let guard = 0;
      let lastRes: Awaited<ReturnType<AdminClient['cancelHomeImport']>> | null = null;
      while (guard < 12) {
        guard += 1;
        lastRes = await client.cancelHomeImport(jobId);
        setActiveJob(lastRes.job);
        if (lastRes.done) break;
      }
      if (onRefreshAll) await onRefreshAll();
      await loadComparisonAndHistory();
      onStatusMessage(`Cancelled import ${jobId} and reverted any partially staged changes.`);
    } catch (e) {
      setErrorMsg((e as Error).message || 'Failed to cancel import job cleanly');
    } finally {
      setCancellingImport(false);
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
        approveScheduledIds: approveScheduledSample ? ['art-9'] : undefined,
      });
      setConfirmPublishOpen(false);
      setApproveScheduledSample(false);
      onApplyDraftLayout(res.publishedLayout);
      if (onRefreshAll) await onRefreshAll();
      await loadComparisonAndHistory();
      onStatusMessage(
        `Published imported homepage v${res.publishedLayout.versionNumber} live (${res.promotedCount} staged item${res.promotedCount === 1 ? '' : 's'} promoted; drafts kept draft).`
      );
    } catch (e) {
      setErrorMsg((e as Error).message || 'Failed to publish imported content');
    } finally {
      setPublishingImport(false);
    }
  };

  const handleOpenRollbackInspect = async (importId: string) => {
    if (!client) return;
    setInspectingRollbackId(importId);
    setErrorMsg(null);
    try {
      const report = await client.inspectHomeImportRollback(importId);
      const defaults: Record<string, RollbackConflictResolution> = {};
      for (const item of report.items) {
        if (item.hasConflict) {
          defaults[item.itemId] = 'preserve_manual';
        }
      }
      setConflictResolutions(defaults);
      setRollbackInspection(report);
    } catch (e) {
      setErrorMsg((e as Error).message || 'Failed to inspect import rollback changes');
    } finally {
      setInspectingRollbackId(null);
    }
  };

  const handleConfirmStepRollback = async () => {
    if (!client || !rollbackInspection) return;
    setRunningRollback(true);
    setErrorMsg(null);
    let totalDeleted = 0;
    let totalRestored = 0;
    let totalPreserved = 0;
    try {
      let guard = 0;
      let lastRes: Awaited<ReturnType<AdminClient['stepHomeImportRollback']>> | null = null;
      while (guard < 15) {
        guard += 1;
        lastRes = await client.stepHomeImportRollback({
          jobId: rollbackInspection.jobId,
          conflictResolutions,
        });
        totalDeleted += lastRes.deletedCount;
        totalRestored += lastRes.restoredCount;
        totalPreserved += lastRes.preservedManualCount;
        setRollbackProgressText(
          `${lastRes.stageLabel} (${lastRes.remainingItems} remaining)...`
        );
        if (lastRes.done) break;
      }
      if (lastRes?.draftLayout) {
        onApplyDraftLayout(lastRes.draftLayout);
      }
      setRollbackInspection(null);
      setRollbackProgressText(null);
      if (onRefreshAll) await onRefreshAll();
      await loadComparisonAndHistory();
      onStatusMessage(
        `Import rollback complete: ${totalDeleted} deleted, ${totalRestored} restored, ${totalPreserved} manual edit(s) preserved. Safety backup preserved.`
      );
    } catch (e) {
      setErrorMsg((e as Error).message || 'Rollback failed');
    } finally {
      setRunningRollback(false);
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

      {/* Resumable Multi-Stage Progress & Checkpoint Panel */}
      {activeJob && ['running', 'failed', 'cancelled'].includes(activeJob.status) && (
        <section
          data-testid="staged-import-progress"
          className={`p-4 rounded-xl border space-y-3 ${
            activeJob.status === 'failed'
              ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-800'
              : activeJob.status === 'cancelled'
                ? 'bg-slate-50 dark:bg-[#031B38] border-slate-300 dark:border-[#183E6B]'
                : 'bg-blue-50/80 dark:bg-[#07264D] border-blue-200 dark:border-[#183E6B]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              {runningImport || cancellingImport ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#155EEF]" />
              ) : activeJob.status === 'failed' ? (
                <AlertTriangle className="w-4 h-4 text-red-600" />
              ) : (
                <History className="w-4 h-4 text-[#155EEF]" />
              )}
              <span>
                {cancellingImport
                  ? 'Cancelling import & reverting staged items...'
                  : activeJob.status === 'failed'
                    ? 'Import Interrupted — Ready to Retry or Cancel'
                    : activeJob.status === 'cancelled'
                      ? 'Import Cancelled'
                      : `Staged Import in Progress (${jobProgressPercent}%)`}
              </span>
              <span className="font-mono text-[10.5px] opacity-75">{activeJob.id}</span>
            </div>

            <div className="flex items-center gap-2">
              {!runningImport && !cancellingImport && (activeJob.status === 'failed' || activeJob.status === 'running') && (
                <>
                  <button
                    type="button"
                    onClick={() => handleResumeJob(activeJob)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#155EEF] text-white font-semibold"
                  >
                    <Play className="w-3 h-3" />
                    <span>{activeJob.status === 'failed' ? 'Retry Failed Stage' : 'Resume Import'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCancelJob(activeJob.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 text-red-700 dark:text-red-300 font-semibold"
                  >
                    <X className="w-3 h-3" />
                    <span>Cancel &amp; Revert</span>
                  </button>
                </>
              )}
              {runningImport && !cancellingImport && (
                <button
                  type="button"
                  onClick={() => {
                    cancelRequestedRef.current = true;
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 text-red-600 font-semibold"
                >
                  Pause / Cancel
                </button>
              )}
              {!runningImport && activeJob.status === 'cancelled' && (
                <button
                  type="button"
                  onClick={() => setActiveJob(null)}
                  className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B]"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-white/80 dark:bg-[#02162E] overflow-hidden border border-blue-200/70 dark:border-[#123661]">
            <div
              className="h-full bg-[#155EEF] transition-all duration-300"
              style={{ width: `${Math.max(4, jobProgressPercent)}%` }}
            />
          </div>

          {activeStageLabel && (
            <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
              Current step: <strong>{activeStageLabel}</strong>
              {activeJob.safetyBackupId ? ` · Safety backup: ${activeJob.safetyBackupId}` : ''}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
            {activeJob.stages.map((stageKey) => {
              const def = HOME_IMPORT_STAGE_DEFINITIONS.find((d) => d.key === stageKey);
              const done = activeJob.completedStages.includes(stageKey);
              const current = !done && activeJob.currentStage === stageKey;
              return (
                <div
                  key={stageKey}
                  className={`px-2 py-1.5 rounded-lg border text-[10.5px] flex items-center gap-1.5 ${
                    done
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold'
                      : current
                        ? 'bg-white dark:bg-[#041F3E] border-[#155EEF] text-[#155EEF] dark:text-[#38BDF8] font-bold'
                        : 'bg-white/50 dark:bg-[#02162E]/60 border-[#E2E8F0] dark:border-[#123661] text-slate-500'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : current && runningImport ? (
                    <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-current opacity-40 shrink-0" />
                  )}
                  <span className="truncate">{def?.label || stageKey}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {lastResult && activeJob?.status !== 'running' && activeJob?.status !== 'failed' && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Import completed ({lastResult.importEntry.status === 'staged_draft' ? 'Staged as Draft' : 'Applied to Draft & Selected Collections'})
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
            <strong>Production Safety Guarantee:</strong> Executes cleanly inside Cloudflare D1 query limits via resumable checkpoints. User accounts, Cloudflare Access settings, integration keys, messages, comments, subscribers, and audit logs are excluded. Counters start at <strong>0</strong>, draft/scheduled statuses stay preserved, and partial stages remain non-public until finalized.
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
              <h3 className="font-display font-bold text-sm">3. Compare With Live Website &amp; Validation Report</h3>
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

          {/* Media, Documents & External Video Verification Breakdown */}
          <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#02162E] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#155EEF]" />
                  <span>Template Media &amp; R2 Storage Verification</span>
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 text-[10.5px] font-semibold">
                  {comparison.validation.assetsSummary.r2VerifiedCount} Verified in R2
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-[#155EEF] dark:text-[#38BDF8] text-[10.5px] font-semibold">
                  {comparison.validation.assetsSummary.staticOnlyCount} Static Bundle Only
                </span>
                {comparison.validation.assetsSummary.missingCount > 0 && (
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[10.5px] font-bold">
                    {comparison.validation.assetsSummary.missingCount} Missing
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowMediaMatrix((v) => !v)}
                className="text-[11px] font-semibold text-[#155EEF] dark:text-[#38BDF8] underline"
              >
                {showMediaMatrix ? 'Hide Asset Details' : 'Inspect Asset Storage & Formats'}
              </button>
            </div>

            {showMediaMatrix && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#123661]">
                <div className="space-y-1.5">
                  <div className="font-bold text-[11px] flex items-center gap-1 text-slate-700 dark:text-slate-200">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Images ({comparison.validation.assetsSummary.mediaAssets.length})</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                    {comparison.validation.assetsSummary.mediaAssets.map((m) => (
                      <div key={m.url} className="flex items-center justify-between gap-2 text-[10.5px] py-0.5">
                        <span className="truncate font-mono">{m.fileName}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="px-1.5 py-0.2 rounded bg-slate-200 dark:bg-[#0A2547] text-[9.5px] font-bold">{m.format}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold ${
                              m.storageStatus === 'r2_verified'
                                ? 'bg-emerald-100 text-emerald-700'
                                : m.storageStatus === 'static_bundle_only'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {m.storageStatus === 'r2_verified' ? 'R2' : m.storageStatus === 'static_bundle_only' ? 'Static' : 'Missing'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-bold text-[11px] flex items-center gap-1 text-slate-700 dark:text-slate-200">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Starter Documents ({comparison.validation.assetsSummary.documentFiles.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {comparison.validation.assetsSummary.documentFiles.map((d) => (
                      <div key={d.id} className="text-[10.5px] p-1.5 rounded bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{d.fileName}</div>
                          <div className="text-[9.5px] text-amber-600 dark:text-amber-300">Starter Sample File</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="px-1.5 py-0.2 rounded bg-slate-200 dark:bg-[#0A2547] text-[9.5px] font-bold">{d.fileType}</span>
                          <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold ${d.existsInR2 ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                            {d.existsInR2 ? 'R2' : d.existsOnDisk ? 'Static' : 'Missing'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-bold text-[11px] flex items-center gap-1 text-slate-700 dark:text-slate-200">
                    <Film className="w-3.5 h-3.5" />
                    <span>Videos ({comparison.validation.assetsSummary.externalSampleVideos.length})</span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {comparison.validation.assetsSummary.externalSampleVideos.map((v) => (
                      <div key={v.id} className="text-[10.5px] p-1.5 rounded bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{v.title}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold shrink-0 ${
                            v.isSampleExternalUrl ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {v.isSampleExternalUrl ? 'Demo Embed' : 'Valid'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Validation Findings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Starter Files &amp; Sample Video Warnings ({comparison.validation.warnings.length})</span>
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
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#123661] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11.5px] text-slate-600 dark:text-slate-300">
                Ready: <strong>{selectedKeys.length}</strong> section groups selected ({totalNewSelected} new item{totalNewSelected === 1 ? '' : 's'} detected vs live site).
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {confirmExecute ? (
                  <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-blue-50 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B]">
                    <span className="font-semibold text-[11.5px]">
                      {confirmExecute === 'draft'
                        ? 'Confirm staging selected items as Draft (live site stays unchanged)?'
                        : `Confirm staged import of ${selectedKeys.length} groups in "${importMode}" mode?`}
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
                      disabled={publishingImport || runningImport || (!stagedEntry && draft.blocks.length === 0)}
                      onClick={() => setConfirmPublishOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-bold disabled:opacity-45"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{publishingImport ? 'Publishing...' : 'Publish Imported Content'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {confirmPublishOpen && (
              <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B] space-y-2.5">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Publish Imported Homepage &amp; Approved Items
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Original publication states are strictly preserved: <strong>7 published articles</strong> go live, <strong>1 draft article remains draft</strong>, <strong>1 scheduled article stays scheduled</strong> (never auto-published by cron until approved), inactive ticker updates stay inactive, and disabled ad placements remain disabled.
                </p>
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={approveScheduledSample}
                    onChange={(e) => setApproveScheduledSample(e.target.checked)}
                  />
                  <span>Also explicitly approve &amp; publish the sample scheduled article (art-9) now</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={publishingImport}
                    onClick={handlePublishImported}
                    className="px-3.5 py-1.5 rounded-lg bg-[#155EEF] text-white font-bold disabled:opacity-50"
                  >
                    {publishingImport ? 'Publishing...' : 'Confirm Publish Live'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPublishOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. Import History & Non-Destructive Rollback */}
      <section className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
            <History className="w-4 h-4 text-[#155EEF]" />
            <span>Import History &amp; Per-Import Rollback</span>
          </h3>
          <span className="text-[11px] text-slate-500">{history.length} recorded run{history.length === 1 ? '' : 's'}</span>
        </div>

        {history.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#183E6B] text-center text-slate-500 dark:text-slate-400">
            No template imports have been executed yet. Each import tracks its exact item ledger and pre-import safety backup here.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
            {history.map((entry) => {
              const createdSum = Object.values(entry.createdCounts || {}).reduce((a, b) => a + b, 0);
              const updatedSum = Object.values(entry.updatedCounts || {}).reduce((a, b) => a + b, 0);
              const isResumable = entry.status === 'running' || entry.status === 'failed';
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
                            : entry.status === 'rolled_back' || entry.status === 'cancelled'
                              ? 'bg-slate-200 text-slate-700'
                              : entry.status === 'failed'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-purple-100 text-purple-700'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.importedAt} · by {entry.importedByEmail} · +{createdSum} created, {updatedSum} updated · Backup: <span className="font-mono">{entry.safetyBackupId || 'pending'}</span>
                    </div>
                    {entry.note && <div className="text-[11px] text-slate-600 dark:text-slate-300">{entry.note}</div>}
                    {entry.errorMessage && <div className="text-[11px] text-red-600">{entry.errorMessage}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isResumable && (
                      <button
                        type="button"
                        onClick={() => handleResumeJob(entry.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#155EEF] text-white font-semibold"
                      >
                        <Play className="w-3 h-3" />
                        <span>Resume</span>
                      </button>
                    )}
                    {!['rolled_back', 'cancelled'].includes(entry.status) && (
                      <button
                        type="button"
                        disabled={inspectingRollbackId === entry.id}
                        onClick={() => handleOpenRollbackInspect(entry.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 text-red-600 font-semibold hover:bg-red-50 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{inspectingRollbackId === entry.id ? 'Checking...' : 'Rollback'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Non-Destructive Per-Import Rollback Inspection & Conflict Modal */}
      {rollbackInspection && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-red-600" />
                <span className="font-display font-bold text-sm">Inspect Import Rollback ({rollbackInspection.jobId})</span>
              </div>
              <button
                type="button"
                disabled={runningRollback}
                onClick={() => setRollbackInspection(null)}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B] text-[11.5px]">
                <strong>Non-Destructive Selective Rollback:</strong> Only items touched by this specific import will be reverted. Unrelated CMS records stay intact, and your full safety backup (<span className="font-mono">{rollbackInspection.safetyBackupId || 'N/A'}</span>) remains preserved in Backups.
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661]">
                  <div className="font-display font-bold text-sm text-red-600">{rollbackInspection.summary.willDeleteCount}</div>
                  <div className="text-[10.5px] text-slate-500">Created items to remove</div>
                </div>
                <div className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661]">
                  <div className="font-display font-bold text-sm text-[#155EEF]">{rollbackInspection.summary.willRestoreCount}</div>
                  <div className="text-[10.5px] text-slate-500">Updated items to restore</div>
                </div>
                <div className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661]">
                  <div className="font-display font-bold text-sm text-amber-600">{rollbackInspection.summary.conflictCount}</div>
                  <div className="text-[10.5px] text-slate-500">Manually edited conflicts</div>
                </div>
                <div className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661]">
                  <div className="font-display font-bold text-sm text-slate-500">{rollbackInspection.summary.alreadyMissingCount}</div>
                  <div className="text-[10.5px] text-slate-500">Already removed</div>
                </div>
              </div>

              {rollbackInspection.summary.conflictCount > 0 && (
                <div className="space-y-2">
                  <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Post-Import Manual Edits Detected ({rollbackInspection.summary.conflictCount})</span>
                  </div>
                  <div className="space-y-2.5">
                    {rollbackInspection.items
                      .filter((it) => it.hasConflict)
                      .map((item) => (
                        <div key={item.itemId} className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold">{item.label}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[#02162E] border border-[#CBD5E1] dark:border-[#183E6B]">
                              {item.entityType} · {item.entityId}
                            </span>
                          </div>
                          {item.changedFields.length > 0 && (
                            <div className="space-y-1 text-[10.5px] bg-white/80 dark:bg-[#02162E] p-2 rounded-lg border border-amber-200/70 dark:border-[#123661]">
                              {item.changedFields.slice(0, 4).map((diff) => (
                                <div key={diff.field}>
                                  <strong>{diff.field}:</strong> imported &ldquo;{diff.importedValue}&rdquo; → current &ldquo;{diff.currentValue}&rdquo;
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-4 pt-1">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-emerald-700 dark:text-emerald-300">
                              <input
                                type="radio"
                                name={`conflict-${item.itemId}`}
                                checked={(conflictResolutions[item.itemId] || 'preserve_manual') === 'preserve_manual'}
                                onChange={() =>
                                  setConflictResolutions((prev) => ({ ...prev, [item.itemId]: 'preserve_manual' }))
                                }
                              />
                              <span>Preserve my manual edit (Recommended)</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-red-700 dark:text-red-300">
                              <input
                                type="radio"
                                name={`conflict-${item.itemId}`}
                                checked={conflictResolutions[item.itemId] === 'restore_pre_import'}
                                onChange={() =>
                                  setConflictResolutions((prev) => ({ ...prev, [item.itemId]: 'restore_pre_import' }))
                                }
                              />
                              <span>Overwrite with pre-import state</span>
                            </label>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {rollbackProgressText && (
                <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-[#07264D] text-[#155EEF] dark:text-[#38BDF8] font-semibold flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{rollbackProgressText}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-[#123661] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={runningRollback}
                onClick={() => setRollbackInspection(null)}
                className="px-3.5 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={runningRollback}
                onClick={handleConfirmStepRollback}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{runningRollback ? 'Rolling Back...' : 'Confirm Selective Rollback'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
