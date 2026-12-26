import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  FileDiff,
  History,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Sun,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import { SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
import type {
  AdItemRecord,
  ArticleAdSettings,
  ArticleMeta,
  ArticleRecord,
  ArticleRevisionRecord,
  ArticleWorkflowStatus,
  CategoryRecord,
  SiteSettings,
  TagRecord,
} from '../../shared/types';
import {
  computeReadingStats,
  extractHeadingsAndInjectIds,
  sanitizeRichArticleHtml,
} from '../../shared/htmlSanitizer';
import type { createAdminClient } from '../api';
import { TiptapArticleEditor } from '../components/editor/TiptapArticleEditor';
import { MediaPickerModal } from '../components/admin/MediaPickerModal';
import {
  CMS_BTN_DANGER,
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsToastBanner,
  StatusText,
} from '../components/admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

function slugifyTitle(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0900-\u097f\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `article-${Date.now().toString(36)}`;
}

const DEFAULT_AD_SETTINGS: ArticleAdSettings = {
  mode: 'global',
  disableAllAds: false,
  disableAutoInArticleAds: false,
  disableSidebarAds: false,
  disableTopAds: false,
  disableBottomAds: false,
  maxAutoAdsOverride: null,
  allowManualPlacements: true,
};

function createBlankArticle(settings?: SiteSettings): ArticleRecord {
  const defaults = settings?.articleDefaults;
  return {
    id: `art-${Date.now().toString(36)}`,
    slug: '',
    title: '',
    subtitle: '',
    excerpt: '',
    bodyHtml: '<p></p>',
    quoteText: '',
    quoteAuthor: settings?.siteName || 'Salikram Timalsina',
    category: defaults?.defaultCategory || 'Civic Brief',
    tags: [],
    coverImage: SALIKRAM_ASSET_URLS.banners.articles,
    coverCrop: 'center',
    authorName: defaults?.defaultAuthorName || settings?.siteName || 'Salikram Timalsina',
    status: 'draft',
    workflowState: null,
    featured: false,
    readingTime: '1 min read',
    views: 0,
    commentsEnabled: defaults?.defaultCommentsEnabled ?? true,
    seoTitle: '',
    seoDescription: '',
    publishedAt: null,
    scheduledAt: null,
    meta: {
      showOnHomepage: true,
      showInLatestFeed: true,
      showAuthorBioBox: defaults?.defaultShowAuthorBio ?? true,
      showAuthorSignature: true,
      updatedDisplayMode: 'both',
      showCoverImage: true,
      showToc: defaults?.defaultShowToc ?? true,
      showProgressBar: defaults?.defaultShowProgressBar ?? true,
      showShareButtons: defaults?.defaultShowShareButtons ?? true,
      showRelatedArticles: true,
      adSettings: { ...DEFAULT_AD_SETTINGS },
      relatedArticleIds: [],
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function ArticleEditorPage({
  client,
  initialArticle,
  isNew,
  allArticles,
  categories,
  tags,
  adItems,
  settings,
  onCategoriesChange,
  onTagsChange,
  onSaved,
  onCancel,
}: {
  client: AdminClient;
  initialArticle: ArticleRecord | null;
  isNew: boolean;
  allArticles: ArticleRecord[];
  categories: CategoryRecord[];
  tags: TagRecord[];
  adItems: AdItemRecord[];
  settings?: SiteSettings;
  onCategoriesChange: (cats: CategoryRecord[]) => void;
  onTagsChange: (tags: TagRecord[]) => void;
  onSaved: (saved: ArticleRecord) => void;
  onCancel: () => void;
}) {
  const [liveBaseline, setLiveBaseline] = useState<ArticleRecord | null>(() =>
    initialArticle ? { ...initialArticle } : null
  );
  const [form, setForm] = useState<ArticleRecord>(() =>
    initialArticle ? { ...initialArticle } : createBlankArticle(settings)
  );
  const [persistedInDb, setPersistedInDb] = useState<boolean>(!isNew);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('Ready');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    status: true,
    taxonomy: true,
    cover: true,
    excerpt: false,
    author: false,
    seo: false,
    og: false,
    display: true,
    ads: true,
    related: false,
    comments: false,
    danger: false,
  });

  // Inline quick taxonomy creators
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [addingTag, setAddingTag] = useState(false);

  // Media picker for cover / OG image
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [ogPickerOpen, setOgPickerOpen] = useState(false);

  // Modals: Revision History, Private Preview, Compare Live, Schedule, Confirmation Dialogs, More Actions
  const [historyOpen, setHistoryOpen] = useState(false);
  const [revisions, setRevisions] = useState<ArticleRevisionRecord[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewDark, setPreviewDark] = useState(false);
  const [previewShowAds, setPreviewShowAds] = useState(true);
  const [workingDraftActive, setWorkingDraftActive] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleDateInput, setScheduleDateInput] = useState<string>(() => {
    const dt = initialArticle?.scheduledAt ? new Date(initialArticle.scheduledAt) : new Date(Date.now() + 3_600_000);
    return dt.toISOString().slice(0, 16);
  });
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<null | 'unpublish' | 'discard_working_draft' | 'archive' | 'trash'>(
    null
  );

  const [recoveryPrompt, setRecoveryPrompt] = useState<ArticleRecord | null>(null);
  const editorUndoRef = useRef<{ undo: () => void; redo: () => void } | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const recoveryKey = `cms_article_recovery_${form.id}`;

  const isLivePublished = persistedInDb && liveBaseline?.status === 'published';

  // Close More Actions dropdown on outside click
  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [moreMenuOpen]);

  // Load isolated working draft if published article has one, plus check localStorage recovery
  useEffect(() => {
    try {
      const raw = localStorage.getItem(recoveryKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { savedAt: number; draft: ArticleRecord };
        if (parsed?.draft && parsed.draft.bodyHtml !== form.bodyHtml && Date.now() - parsed.savedAt < 86_400_000 * 3) {
          setRecoveryPrompt(parsed.draft);
        }
      }
    } catch {
      // ignore localStorage issues
    }

    if (!isNew && initialArticle?.id && initialArticle.status === 'published') {
      client
        .getArticlePreview(initialArticle.id, true)
        .then((res) => {
          setLiveBaseline(res.article);
          if (res.workingDraft && res.workingDraft.kind === 'working_draft') {
            const wd = res.workingDraft;
            const fields = (wd.meta?.workingDraftFields || {}) as Partial<ArticleRecord>;
            setForm((prev) => ({
              ...prev,
              ...res.article,
              title: wd.title || res.article.title,
              subtitle: wd.subtitle ?? res.article.subtitle,
              slug: wd.slug || res.article.slug,
              excerpt: wd.excerpt ?? res.article.excerpt,
              bodyHtml: wd.bodyHtml || res.article.bodyHtml,
              category: fields.category ?? res.article.category,
              tags: Array.isArray(fields.tags) ? fields.tags : res.article.tags,
              coverImage: fields.coverImage ?? res.article.coverImage,
              coverCrop: fields.coverCrop ?? res.article.coverCrop,
              authorName: fields.authorName ?? res.article.authorName,
              quoteText: fields.quoteText ?? res.article.quoteText,
              quoteAuthor: fields.quoteAuthor ?? res.article.quoteAuthor,
              featured: fields.featured ?? res.article.featured,
              commentsEnabled: fields.commentsEnabled ?? res.article.commentsEnabled,
              seoTitle: fields.seoTitle ?? res.article.seoTitle,
              seoDescription: fields.seoDescription ?? res.article.seoDescription,
              scheduledAt: fields.scheduledAt ?? res.article.scheduledAt,
              meta: { ...(res.article.meta || {}), ...(wd.meta || {}) },
              status: res.article.status,
            }));
            setWorkingDraftActive(true);
          }
        })
        .catch(() => {});
    }
  }, [initialArticle?.id]);

  const updateForm = useCallback((updater: (prev: ArticleRecord) => ArticleRecord) => {
    setForm((prev) => {
      const next = updater(prev);
      setDirty(true);
      try {
        localStorage.setItem(`cms_article_recovery_${next.id}`, JSON.stringify({ savedAt: Date.now(), draft: next }));
      } catch {
        // ignore quota
      }
      return next;
    });
  }, []);

  const updateMeta = useCallback(
    (patch: Partial<ArticleMeta>) => {
      updateForm((prev) => ({
        ...prev,
        meta: { ...(prev.meta || {}), ...patch },
      }));
    },
    [updateForm]
  );

  const stats = useMemo(
    () => computeReadingStats(form.bodyHtml || '', form.meta?.manualReadingTime),
    [form.bodyHtml, form.meta?.manualReadingTime]
  );

  // Debounced autosave (writes strictly to isolated working_draft when live article is published!)
  const autoSaveIntervalMs = Math.max(8, settings?.articleDefaults?.autoSaveIntervalSeconds || 12) * 1000;
  useEffect(() => {
    if (!dirty || !persistedInDb || !form.title.trim()) return;
    const timer = setTimeout(async () => {
      try {
        setAutosaveStatus('Autosaving...');
        const res = await client.autosaveArticle(form.id, {
          title: form.title,
          subtitle: form.subtitle,
          slug: form.slug || slugifyTitle(form.title),
          excerpt: form.excerpt,
          bodyHtml: form.bodyHtml,
          category: form.category,
          tags: form.tags,
          coverImage: form.coverImage,
          coverCrop: form.coverCrop,
          authorName: form.authorName,
          quoteText: form.quoteText,
          quoteAuthor: form.quoteAuthor,
          featured: form.featured,
          commentsEnabled: form.commentsEnabled,
          seoTitle: form.seoTitle,
          seoDescription: form.seoDescription,
          scheduledAt: form.scheduledAt,
          workflowState: form.workflowState,
          meta: form.meta,
        });
        if (res.livePreserved) setWorkingDraftActive(true);
        setDirty(false);
        const nowStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        setAutosaveStatus(res.livePreserved ? `Working draft autosaved · ${nowStr}` : `Autosaved · ${nowStr}`);
      } catch {
        setAutosaveStatus('Autosave failed (saved locally)');
      }
    }, autoSaveIntervalMs);
    return () => clearTimeout(timer);
  }, [dirty, persistedInDb, form, autoSaveIntervalMs, client]);

  const effectiveWorkflowStatus: ArticleWorkflowStatus = isLivePublished
    ? 'published'
    : form.workflowState === 'pending_review'
      ? 'pending_review'
      : form.status;

  // Save Working Draft explicitly without disturbing live published article
  const saveWorkingDraft = async (): Promise<void> => {
    if (!form.title.trim()) {
      setToast({ type: 'err', text: 'Please enter an article title before saving.' });
      return;
    }
    if (!isLivePublished) {
      await persistArticle('draft');
      return;
    }
    setSaving(true);
    setToast(null);
    try {
      const cleanHtml = sanitizeRichArticleHtml(form.bodyHtml || '<p></p>');
      await client.autosaveArticle(form.id, {
        manual: true,
        title: form.title,
        subtitle: form.subtitle,
        slug: (form.slug || '').trim() || slugifyTitle(form.title),
        excerpt: form.excerpt,
        bodyHtml: cleanHtml,
        category: form.category,
        tags: form.tags,
        coverImage: form.coverImage,
        coverCrop: form.coverCrop,
        authorName: form.authorName,
        quoteText: form.quoteText,
        quoteAuthor: form.quoteAuthor,
        featured: form.featured,
        commentsEnabled: form.commentsEnabled,
        seoTitle: form.seoTitle,
        seoDescription: form.seoDescription,
        scheduledAt: form.scheduledAt,
        meta: form.meta,
      });
      setWorkingDraftActive(true);
      setDirty(false);
      const nowStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      setAutosaveStatus(`Working draft saved · ${nowStr}`);
      setToast({
        type: 'ok',
        text: 'Unpublished changes saved. Your live article remains unchanged.',
      });
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to save working draft.' });
    } finally {
      setSaving(false);
    }
  };

  const persistArticle = async (
    targetWorkflowStatus: ArticleWorkflowStatus,
    note?: string,
    opts?: { confirmUnpublish?: boolean; scheduledAtOverride?: string }
  ): Promise<void> => {
    if (!form.title.trim()) {
      setToast({ type: 'err', text: 'Please enter an article title before saving.' });
      return;
    }

    // Never allow silent downgrade of a live published article without explicit confirmation
    if (isLivePublished && (targetWorkflowStatus === 'draft' || targetWorkflowStatus === 'pending_review') && !opts?.confirmUnpublish) {
      await saveWorkingDraft();
      return;
    }

    const finalStatus: ArticleRecord['status'] =
      targetWorkflowStatus === 'pending_review' ? 'draft' : targetWorkflowStatus;
    const finalWorkflow: ArticleRecord['workflowState'] =
      targetWorkflowStatus === 'pending_review' ? 'pending_review' : null;
    const resolvedScheduledAt = opts?.scheduledAtOverride ?? form.scheduledAt;

    if (finalStatus === 'scheduled' && !resolvedScheduledAt) {
      setScheduleModalOpen(true);
      return;
    }

    setSaving(true);
    setToast(null);
    try {
      const cleanHtml = sanitizeRichArticleHtml(form.bodyHtml || '<p></p>');
      const computedStats = computeReadingStats(cleanHtml, form.meta?.manualReadingTime);
      const finalSlug = (form.slug || '').trim() || slugifyTitle(form.title);
      const cleanedMeta = { ...(form.meta || {}) };
      if (finalStatus === 'published' || opts?.confirmUnpublish) {
        delete cleanedMeta.workingDraftRevisionId;
        delete cleanedMeta.workingDraftFields;
      }

      const payload: ArticleRecord & { confirmUnpublish?: boolean; revisionNote?: string } = {
        ...form,
        slug: finalSlug,
        bodyHtml: cleanHtml,
        readingTime: computedStats.readingTimeLabel,
        status: finalStatus,
        workflowState: finalWorkflow,
        scheduledAt: resolvedScheduledAt,
        meta: cleanedMeta,
        publishedAt:
          finalStatus === 'published'
            ? form.publishedAt || liveBaseline?.publishedAt || new Date().toISOString()
            : form.publishedAt ?? liveBaseline?.publishedAt ?? null,
        updatedAt: new Date().toISOString(),
        confirmUnpublish: opts?.confirmUnpublish,
        revisionNote:
          note ||
          (finalStatus === 'published'
            ? isLivePublished
              ? 'Updated published live article'
              : 'Published live article'
            : `Saved as ${targetWorkflowStatus}`),
      };

      const saved = await client.saveArticle(payload);
      setLiveBaseline(saved);
      setForm(saved);
      setPersistedInDb(true);
      setDirty(false);
      setWorkingDraftActive(false);
      try {
        localStorage.removeItem(`cms_article_recovery_${saved.id}`);
      } catch {
        // ignore
      }
      setAutosaveStatus(
        finalStatus === 'published'
          ? 'Live version updated'
          : targetWorkflowStatus === 'pending_review'
            ? 'Submitted for editorial review'
            : targetWorkflowStatus === 'scheduled'
              ? 'Scheduled for publication'
              : `Saved (${finalStatus})`
      );
      setToast({
        type: 'ok',
        text:
          finalStatus === 'published'
            ? isLivePublished
              ? 'Live published article updated.'
              : 'Article published to live website.'
            : targetWorkflowStatus === 'pending_review'
              ? 'Article submitted to Pending Review.'
              : targetWorkflowStatus === 'scheduled'
                ? 'Article scheduled for automatic publication.'
                : 'Draft saved safely.',
      });
      onSaved(saved);
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to save article.' });
    } finally {
      setSaving(false);
    }
  };

  const executeConfirmedAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (!action) return;

    if (action === 'unpublish') {
      setSaving(true);
      try {
        const res = await client.unpublishArticle(form.id, 'Unpublished from Article Editor');
        setLiveBaseline(res.article);
        setForm(res.article);
        setWorkingDraftActive(false);
        setDirty(false);
        try {
          localStorage.removeItem(`cms_article_recovery_${res.article.id}`);
        } catch {
          // ignore
        }
        setAutosaveStatus('Unpublished to Draft');
        setToast({ type: 'ok', text: 'Article unpublished and moved to Drafts.' });
        onSaved(res.article);
      } catch (e) {
        setToast({ type: 'err', text: (e as Error).message || 'Failed to unpublish article.' });
      } finally {
        setSaving(false);
      }
      return;
    }

    if (action === 'discard_working_draft') {
      setSaving(true);
      try {
        await client.discardArticleWorkingDraft(form.id);
        if (liveBaseline) {
          setForm({ ...liveBaseline });
        }
        setWorkingDraftActive(false);
        setDirty(false);
        try {
          localStorage.removeItem(`cms_article_recovery_${form.id}`);
        } catch {
          // ignore
        }
        setAutosaveStatus('Live version restored in editor');
        setToast({ type: 'ok', text: 'Working draft discarded. Live published article remains intact.' });
      } catch (e) {
        setToast({ type: 'err', text: (e as Error).message || 'Failed to discard working draft.' });
      } finally {
        setSaving(false);
      }
      return;
    }

    if (action === 'archive') {
      await persistArticle('archived', 'Moved to Archive');
      return;
    }
    if (action === 'trash') {
      await persistArticle('trashed', 'Moved to Trash');
    }
  };

  const openRevisionHistory = async () => {
    setHistoryOpen(true);
    if (!persistedInDb) return;
    setLoadingRevisions(true);
    try {
      const list = await client.listArticleRevisions(form.id);
      setRevisions(list);
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Could not load revision history.' });
    } finally {
      setLoadingRevisions(false);
    }
  };

  const handleRestoreRevision = async (rev: ArticleRevisionRecord, applyToLive = false) => {
    try {
      const res = await client.restoreArticleRevision(form.id, rev.id, applyToLive);
      if (applyToLive && res.article) {
        setLiveBaseline(res.article);
        setForm(res.article);
        setWorkingDraftActive(false);
        setDirty(false);
        onSaved(res.article);
      } else {
        setForm((prev) => ({
          ...prev,
          title: res.revision.title || prev.title,
          subtitle: res.revision.subtitle ?? prev.subtitle,
          slug: res.revision.slug || prev.slug,
          excerpt: res.revision.excerpt ?? prev.excerpt,
          bodyHtml: res.revision.bodyHtml || prev.bodyHtml,
          meta: res.revision.meta || prev.meta,
          status: isLivePublished ? 'published' : prev.status,
        }));
        if (res.livePreserved || isLivePublished) {
          setWorkingDraftActive(true);
        }
        setDirty(false);
      }
      setHistoryOpen(false);
      setToast({
        type: 'ok',
        text: applyToLive
          ? 'Revision restored and applied live.'
          : isLivePublished
            ? 'Revision loaded into isolated working draft (live article unchanged).'
            : 'Revision loaded into editor canvas.',
      });
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Restore failed.' });
    }
  };

  const handleQuickAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    setAddingCategory(true);
    try {
      const created = await client.saveCategory({
        name: newCategoryName.trim(),
        slug: slugifyTitle(newCategoryName),
        enabled: true,
        showOnHomepage: true,
      });
      onCategoriesChange([...categories.filter((c) => c.id !== created.id), created]);
      updateForm((p) => ({ ...p, category: created.name }));
      setNewCategoryName('');
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setAddingCategory(false);
    }
  };

  const handleQuickAddTag = async () => {
    if (!newTagName.trim()) return;
    setAddingTag(true);
    try {
      const created = await client.saveTag({
        name: newTagName.trim(),
        slug: slugifyTitle(newTagName),
      });
      onTagsChange([...tags.filter((t) => t.id !== created.id), created]);
      updateForm((p) => ({
        ...p,
        tags: Array.from(new Set([...(p.tags || []), created.name])),
      }));
      setNewTagName('');
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setAddingTag(false);
    }
  };

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const adSettings = form.meta?.adSettings || DEFAULT_AD_SETTINGS;

  // Prepare live headings + preview HTML for Private Preview modal
  const previewProcessed = useMemo(
    () => extractHeadingsAndInjectIds(sanitizeRichArticleHtml(form.bodyHtml || '<p></p>')),
    [form.bodyHtml]
  );

  return (
    <div className="space-y-4">
      {/* Top Sticky Editor Header Bar */}
      <div className="sticky top-0 z-30 rounded-xl border border-[#E4E7EC] dark:border-[#123661] bg-white/95 dark:bg-[#041C3A]/95 backdrop-blur px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button type="button" onClick={onCancel} className={CMS_BTN_SECONDARY}>
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusText status={effectiveWorkflowStatus} />
              <span className="text-[#D0D5DD] dark:text-[#1E497A]">·</span>
              <span className="text-[12px] text-[#667085] dark:text-slate-400 truncate">
                {autosaveStatus}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={openRevisionHistory}
            title="Revision History"
            className={CMS_BTN_SECONDARY}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Revisions</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            title={isLivePublished ? 'Preview Changes' : 'Private Preview'}
            className={CMS_BTN_SECONDARY}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isLivePublished ? 'Preview Changes' : 'Preview'}</span>
          </button>

          {isLivePublished ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={saveWorkingDraft}
                className={CMS_BTN_SECONDARY}
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Working Draft</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistArticle('published', 'Updated live published article')}
                className={CMS_BTN_PRIMARY}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Update Published</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  persistArticle(
                    persistedInDb && effectiveWorkflowStatus === 'pending_review'
                      ? 'pending_review'
                      : persistedInDb && form.status === 'archived'
                        ? 'archived'
                        : 'draft'
                  )
                }
                className={CMS_BTN_SECONDARY}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{persistedInDb ? 'Save Changes' : 'Save Draft'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setScheduleModalOpen(true)}
                className={CMS_BTN_SECONDARY}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Schedule</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => persistArticle('published')}
                className={CMS_BTN_PRIMARY}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Publish</span>
              </button>
            </>
          )}

          {/* More Actions Dropdown */}
          <div className="relative" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="More article actions"
              className={CMS_BTN_SECONDARY}
            >
              <MoreHorizontal className="w-4 h-4" />
              <span className="hidden md:inline">More Actions</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {moreMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-xl py-1.5 z-50 text-xs">
                {isLivePublished ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setCompareOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#0A2547] flex items-center gap-2"
                    >
                      <FileDiff className="w-3.5 h-3.5 text-[#155EEF]" />
                      <span>Compare with Live Version</span>
                    </button>
                    <a
                      href={`/articles/${liveBaseline?.slug || form.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMoreMenuOpen(false)}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#0A2547] flex items-center gap-2"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#027A48]" />
                      <span>View Live Article</span>
                    </a>
                    <div className="my-1 border-t border-[#E4E7EC] dark:border-[#123661]" />
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setConfirmAction('unpublish');
                      }}
                      className="w-full px-3.5 py-2 text-left text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2 font-semibold"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Unpublish to Draft...</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setConfirmAction('archive');
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#0A2547] flex items-center gap-2"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive Article...</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        persistArticle('pending_review');
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#0A2547] flex items-center gap-2"
                    >
                      <Send className="w-3.5 h-3.5 text-[#155EEF]" />
                      <span>Submit for Review</span>
                    </button>
                    {persistedInDb && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setConfirmAction('archive');
                        }}
                        className="w-full px-3.5 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-[#0A2547] flex items-center gap-2"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive Article</span>
                      </button>
                    )}
                  </>
                )}
                {persistedInDb && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setConfirmAction('trash');
                    }}
                    className="w-full px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Move to Trash</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            title={focusMode ? 'Exit Distraction-Free Mode' : 'Distraction-Free Fullscreen Writing'}
            aria-label={focusMode ? 'Exit fullscreen writing mode' : 'Enter fullscreen writing mode'}
            className={CMS_BTN_SECONDARY}
          >
            {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden xl:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Hide Settings Sidebar' : 'Show Settings Sidebar'}
            aria-label={sidebarOpen ? 'Hide Settings Sidebar' : 'Show Settings Sidebar'}
            className={CMS_BTN_SECONDARY}
          >
            {sidebarOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      {workingDraftActive && isLivePublished && (
        <div
          data-testid="working-draft-banner"
          className="px-4 py-3 rounded-xl border border-[#155EEF]/35 bg-[#EFF4FF] dark:bg-[#0A2547] text-[12.5px] text-[#101828] dark:text-slate-100 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <div className="font-bold text-[#155EEF] dark:text-sky-300">
              Unpublished changes saved. Your live article remains unchanged.
            </div>
            <div className="text-[11.5px] text-[#475467] dark:text-slate-300">
              Readers continue seeing the published version at <code className="font-mono">/articles/{liveBaseline?.slug || form.slug}</code> until you click Publish Changes.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className={CMS_BTN_SECONDARY}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Changes</span>
            </button>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className={CMS_BTN_SECONDARY}
            >
              <FileDiff className="w-3.5 h-3.5" />
              <span>Compare with Live Version</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => persistArticle('published', 'Published working draft changes')}
              className={CMS_BTN_PRIMARY}
            >
              <Check className="w-3.5 h-3.5" />
              <span>Publish Changes</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmAction('discard_working_draft')}
              className={CMS_BTN_DANGER}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Discard Working Draft</span>
            </button>
          </div>
        </div>
      )}

      {recoveryPrompt && (
        <div className="px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-[12.5px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <span>Unsaved local browser edits found from an earlier session.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setForm(recoveryPrompt);
                setRecoveryPrompt(null);
                setDirty(true);
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-700 text-white text-xs font-semibold"
            >
              Restore Local Edits
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(recoveryKey);
                } catch {
                  // ignore
                }
                setRecoveryPrompt(null);
              }}
              className="px-2.5 py-1 rounded-lg border border-amber-400 text-xs font-semibold"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Workspace Grid: Centered Docs Canvas + Right Settings Sidebar */}
      <div className={`${focusMode ? 'fixed inset-0 z-50 bg-[#F5F7FA] dark:bg-[#081B32] overflow-y-auto p-6 sm:p-10' : ''} grid gap-5 items-start ${sidebarOpen && !focusMode ? 'lg:grid-cols-[minmax(0,1fr)_350px]' : 'grid-cols-1'}`}>
        {/* Main Editorial Writing Canvas */}
        <div className="space-y-4 min-w-0 max-w-4xl w-full mx-auto">
          {focusMode && (
            <div className="flex items-center justify-between gap-3 pb-2">
              <span className="text-[15px] font-semibold text-[#475467] dark:text-slate-300">
                Distraction-Free Mode · {stats.words.toLocaleString()} words · {stats.readingTimeLabel} · {autosaveStatus}
              </span>
              <button type="button" onClick={() => setFocusMode(false)} className={CMS_BTN_SECONDARY}>
                <Minimize2 className="w-4 h-4" />
                <span>Exit Focus Mode</span>
              </button>
            </div>
          )}
          <div className="rounded-2xl border border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#041C3A] p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#667085] dark:text-slate-400">
              <span>{form.category || 'Uncategorized'} · {stats.words.toLocaleString()} words · {stats.readingTimeLabel}</span>
              <span className="font-mono">/articles/{form.slug || slugifyTitle(form.title || 'untitled')}</span>
            </div>

            <input
              type="text"
              value={form.title}
              onChange={(e) => {
                const nextTitle = e.target.value;
                updateForm((p) => ({
                  ...p,
                  title: nextTitle,
                  slug: p.slug ? p.slug : isNew ? slugifyTitle(nextTitle) : p.slug,
                }));
              }}
              placeholder="Enter article headline (Nepali or English)..."
              className="w-full text-2xl sm:text-3xl font-display font-bold text-[#101828] dark:text-white bg-transparent border-0 border-b border-transparent focus:border-[#155EEF] pb-1.5 focus:outline-none placeholder:text-[#98A2B3]"
            />

            <input
              type="text"
              value={form.subtitle || ''}
              onChange={(e) => updateForm((p) => ({ ...p, subtitle: e.target.value }))}
              placeholder="Optional subtitle or standfirst deck..."
              className="w-full text-base text-[#475467] dark:text-slate-300 bg-transparent border-0 focus:outline-none placeholder:text-[#98A2B3]"
            />

            {form.coverImage && (
              <div className="relative rounded-xl overflow-hidden border border-[#E4E7EC] dark:border-[#123661] bg-slate-100 dark:bg-[#03152D] max-h-72">
                <img
                  src={form.coverImage}
                  alt={form.title || 'Cover preview'}
                  className="w-full h-56 object-cover"
                  style={{ objectPosition: form.coverCrop || 'center' }}
                  referrerPolicy="no-referrer"
                />
                <button
                  type="button"
                  onClick={() => setCoverPickerOpen(true)}
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-[#061B38]/90 text-white text-xs font-semibold hover:bg-[#155EEF] transition-colors inline-flex items-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Change Cover Image</span>
                </button>
              </div>
            )}
          </div>

          <div className="text-[18px] leading-relaxed">
            <TiptapArticleEditor
              value={form.bodyHtml}
              onChange={(html) => updateForm((p) => ({ ...p, bodyHtml: html }))}
              client={client}
              adItems={adItems}
              allowAdInsert
              onEditorReady={(api) => {
                editorUndoRef.current = api;
              }}
            />
          </div>
        </div>

        {/* 12-Section Right Document Settings Sidebar */}
        {sidebarOpen && !focusMode && (
          <aside className="rounded-2xl border border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#041C3A] divide-y divide-[#E4E7EC] dark:divide-[#123661] lg:sticky lg:top-16 max-h-[calc(100vh-5rem)] overflow-y-auto">
            {/* 1. Status & Visibility + Schedule */}
            <SidebarAccordion
              title="1. Status, Visibility & Schedule"
              open={openSections.status}
              onToggle={() => toggleSection('status')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Workflow Status</label>
                {isLivePublished ? (
                  <div className="p-2.5 rounded-lg bg-[#ECFDF3] dark:bg-emerald-950/30 border border-[#ABEFC6] dark:border-emerald-800 space-y-1 text-xs">
                    <div className="font-bold text-[#027A48] dark:text-emerald-300">Live Published</div>
                    <p className="text-[11px] text-[#475467] dark:text-slate-300 leading-relaxed">
                      Public status stays Published while you draft edits. Use <strong>More Actions → Unpublish</strong> if you want to take this article offline.
                    </p>
                  </div>
                ) : (
                  <select
                    value={effectiveWorkflowStatus}
                    onChange={(e) => {
                      const val = e.target.value as ArticleWorkflowStatus;
                      updateForm((p) => ({
                        ...p,
                        status: val === 'pending_review' ? 'draft' : val,
                        workflowState: val === 'pending_review' ? 'pending_review' : null,
                      }));
                    }}
                    className={CMS_INPUT_CLS}
                  >
                    <option value="draft">Draft</option>
                    <option value="pending_review">Pending Review</option>
                    <option value="scheduled">Scheduled (Asia/Kathmandu)</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                )}
              </div>

              {!isLivePublished && form.status === 'scheduled' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Publish Date & Time (NPT / ISO)</label>
                  <input
                    type="datetime-local"
                    value={(form.scheduledAt || '').slice(0, 16)}
                    onChange={(e) =>
                      updateForm((p) => ({
                        ...p,
                        scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                      }))
                    }
                    className={CMS_INPUT_CLS}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">URL Slug</label>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => updateForm((p) => ({ ...p, slug: slugifyTitle(e.target.value) }))}
                  placeholder="article-url-slug"
                  className={`${CMS_INPUT_CLS} font-mono text-xs`}
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => updateForm((p) => ({ ...p, featured: e.target.checked }))}
                />
                <span>Feature as lead highlight story</span>
              </label>
            </SidebarAccordion>

            {/* 2. Category & Tags */}
            <SidebarAccordion
              title="2. Category & Tags"
              open={openSections.taxonomy}
              onToggle={() => toggleSection('taxonomy')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Primary Category</label>
                <select
                  value={form.category}
                  onChange={(e) => updateForm((p) => ({ ...p, category: e.target.value }))}
                  className={CMS_INPUT_CLS}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {!categories.some((c) => c.name === form.category) && form.category && (
                    <option value={form.category}>{form.category}</option>
                  )}
                </select>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Add new category..."
                    className={`${CMS_INPUT_CLS} h-8 text-xs`}
                  />
                  <button
                    type="button"
                    disabled={addingCategory || !newCategoryName.trim()}
                    onClick={handleQuickAddCategory}
                    className="h-8 px-2.5 rounded-lg bg-[#155EEF] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Tags</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(form.tags || []).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => updateForm((p) => ({ ...p, tags: p.tags.filter((x) => x !== t) }))}
                      className="px-2 py-0.5 rounded-md bg-[#EFF4FF] dark:bg-[#0A2547] text-[#155EEF] dark:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span>{t}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAddTag();
                      }
                    }}
                    placeholder="Add tag & press +"
                    className={`${CMS_INPUT_CLS} h-8 text-xs`}
                  />
                  <button
                    type="button"
                    disabled={addingTag || !newTagName.trim()}
                    onClick={handleQuickAddTag}
                    className="h-8 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] text-xs font-semibold shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {tags
                      .filter((t) => !(form.tags || []).includes(t.name))
                      .slice(0, 8)
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            updateForm((p) => ({ ...p, tags: Array.from(new Set([...(p.tags || []), t.name])) }))
                          }
                          className="text-[11px] text-[#667085] dark:text-slate-400 hover:text-[#155EEF] underline-offset-2 hover:underline"
                        >
                          +{t.name}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </SidebarAccordion>

            {/* 3. Featured Image & Crop */}
            <SidebarAccordion
              title="3. Featured Cover Image"
              open={openSections.cover}
              onToggle={() => toggleSection('cover')}
            >
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setCoverPickerOpen(true)} className={`${CMS_BTN_SECONDARY} flex-1`}>
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Select / Upload Image</span>
                </button>
                {form.coverImage && (
                  <button
                    type="button"
                    onClick={() => updateForm((p) => ({ ...p, coverImage: '' }))}
                    className="h-9 px-2.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] text-xs text-[#B42318]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Focal Crop Position</label>
                <select
                  value={form.coverCrop || 'center'}
                  onChange={(e) => updateForm((p) => ({ ...p, coverCrop: e.target.value }))}
                  className={CMS_INPUT_CLS}
                >
                  <option value="center">Center</option>
                  <option value="top">Top (Portraits)</option>
                  <option value="bottom">Bottom</option>
                </select>
              </div>
            </SidebarAccordion>

            {/* 4. Excerpt & Highlight Quote */}
            <SidebarAccordion
              title="4. Excerpt & Editorial Quote"
              open={openSections.excerpt}
              onToggle={() => toggleSection('excerpt')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Summary Excerpt</label>
                <textarea
                  rows={3}
                  value={form.excerpt}
                  onChange={(e) => updateForm((p) => ({ ...p, excerpt: e.target.value }))}
                  placeholder="Concise summary for article cards & search..."
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Featured Pull Quote (Optional)</label>
                <textarea
                  rows={2}
                  value={form.quoteText || ''}
                  onChange={(e) => updateForm((p) => ({ ...p, quoteText: e.target.value }))}
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Quote Attribution</label>
                <input
                  type="text"
                  value={form.quoteAuthor || ''}
                  onChange={(e) => updateForm((p) => ({ ...p, quoteAuthor: e.target.value }))}
                  className={CMS_INPUT_CLS}
                />
              </div>
            </SidebarAccordion>

            {/* 5. Author & Attribution */}
            <SidebarAccordion
              title="5. Author & Attribution"
              open={openSections.author}
              onToggle={() => toggleSection('author')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Byline Author Name</label>
                <input
                  type="text"
                  value={form.authorName}
                  onChange={(e) => updateForm((p) => ({ ...p, authorName: e.target.value }))}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Custom Author Signature Line</label>
                <input
                  type="text"
                  value={form.meta?.authorSignatureText || ''}
                  onChange={(e) => updateMeta({ authorSignatureText: e.target.value })}
                  placeholder={settings?.templateDesign?.identity?.authorSignatureText || 'Salikram Timalsina'}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.meta?.showAuthorBioBox !== false}
                  onChange={(e) => updateMeta({ showAuthorBioBox: e.target.checked })}
                />
                <span>Show Author Bio Card below article</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.meta?.showAuthorSignature !== false}
                  onChange={(e) => updateMeta({ showAuthorSignature: e.target.checked })}
                />
                <span>Show Author Signature Block</span>
              </label>
            </SidebarAccordion>

            {/* 6. SEO & Canonical */}
            <SidebarAccordion
              title="6. SEO & Search Snippet"
              open={openSections.seo}
              onToggle={() => toggleSection('seo')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">SEO Meta Title</label>
                <input
                  type="text"
                  value={form.seoTitle || ''}
                  onChange={(e) => updateForm((p) => ({ ...p, seoTitle: e.target.value }))}
                  placeholder={form.title}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SEO Meta Description</label>
                <textarea
                  rows={2}
                  value={form.seoDescription || ''}
                  onChange={(e) => updateForm((p) => ({ ...p, seoDescription: e.target.value }))}
                  placeholder={form.excerpt}
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Canonical URL (Optional)</label>
                <input
                  type="url"
                  value={form.meta?.canonicalUrl || ''}
                  onChange={(e) => updateMeta({ canonicalUrl: e.target.value })}
                  placeholder={`https://salikramtimalsina.com.np/articles/${form.slug}`}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661] text-[11px] space-y-0.5">
                <div className="text-[#155EEF] font-semibold truncate">{form.seoTitle || form.title || 'Article Headline'}</div>
                <div className="text-[#027A48] truncate">salikramtimalsina.com.np/articles/{form.slug || 'slug'}</div>
                <div className="text-[#667085] dark:text-slate-400 line-clamp-2">{form.seoDescription || form.excerpt || 'Search snippet description preview.'}</div>
              </div>
            </SidebarAccordion>

            {/* 7. Open Graph */}
            <SidebarAccordion
              title="7. Open Graph Social Card"
              open={openSections.og}
              onToggle={() => toggleSection('og')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">OG Title Override</label>
                <input
                  type="text"
                  value={form.meta?.ogTitle || ''}
                  onChange={(e) => updateMeta({ ogTitle: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">OG Description Override</label>
                <textarea
                  rows={2}
                  value={form.meta?.ogDescription || ''}
                  onChange={(e) => updateMeta({ ogDescription: e.target.value })}
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <button type="button" onClick={() => setOgPickerOpen(true)} className={`${CMS_BTN_SECONDARY} w-full`}>
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{form.meta?.ogImage ? 'Change OG Share Image' : 'Choose Custom OG Image'}</span>
              </button>
            </SidebarAccordion>

            {/* 8. Display & Reading Options */}
            <SidebarAccordion
              title="8. Reading & Display Controls"
              open={openSections.display}
              onToggle={() => toggleSection('display')}
            >
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={form.meta?.showCoverImage !== false} onChange={(e) => updateMeta({ showCoverImage: e.target.checked })} />
                <span>Display Featured Cover Image</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={form.meta?.showToc !== false} onChange={(e) => updateMeta({ showToc: e.target.checked })} />
                <span>Show Table of Contents</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={form.meta?.showProgressBar !== false} onChange={(e) => updateMeta({ showProgressBar: e.target.checked })} />
                <span>Show Scroll Reading Progress Bar</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={form.meta?.showShareButtons !== false} onChange={(e) => updateMeta({ showShareButtons: e.target.checked })} />
                <span>Show Share & Print Actions</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={form.meta?.showRelatedArticles !== false} onChange={(e) => updateMeta({ showRelatedArticles: e.target.checked })} />
                <span>Show Related Articles Section</span>
              </label>
              <div>
                <label className="block text-xs font-semibold mb-1">Dates Display</label>
                <select
                  value={form.meta?.updatedDisplayMode || 'both'}
                  onChange={(e) => updateMeta({ updatedDisplayMode: e.target.value as 'auto' | 'published_only' | 'both' })}
                  className={CMS_INPUT_CLS}
                >
                  <option value="both">Published & Updated Dates</option>
                  <option value="published_only">Published Date Only</option>
                  <option value="auto">Auto (Updated when modified)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Manual Reading Time Override</label>
                <input
                  type="text"
                  value={form.meta?.manualReadingTime || ''}
                  onChange={(e) => updateMeta({ manualReadingTime: e.target.value })}
                  placeholder={`Auto: ${stats.readingTimeLabel}`}
                  className={CMS_INPUT_CLS}
                />
              </div>
            </SidebarAccordion>

            {/* 9. Per-Article Advertisement Controls */}
            <SidebarAccordion
              title="9. Advertisement Controls"
              open={openSections.ads}
              onToggle={() => toggleSection('ads')}
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Article Ad Mode</label>
                <select
                  value={adSettings.mode}
                  onChange={(e) => {
                    const mode = e.target.value as ArticleAdSettings['mode'];
                    updateMeta({
                      adSettings: {
                        ...adSettings,
                        mode,
                        disableAllAds: mode === 'disabled',
                      },
                    });
                  }}
                  className={CMS_INPUT_CLS}
                >
                  <option value="global">Follow Global Ads Manager</option>
                  <option value="custom">Custom Article Rules</option>
                  <option value="disabled">Disable All Ads on This Article</option>
                </select>
              </div>
              {adSettings.mode !== 'disabled' && (
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={adSettings.disableAutoInArticleAds}
                      onChange={(e) => updateMeta({ adSettings: { ...adSettings, disableAutoInArticleAds: e.target.checked } })}
                    />
                    <span>Disable automatic in-article ads</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={adSettings.disableTopAds}
                      onChange={(e) => updateMeta({ adSettings: { ...adSettings, disableTopAds: e.target.checked } })}
                    />
                    <span>Disable top header/title ads</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={adSettings.disableSidebarAds}
                      onChange={(e) => updateMeta({ adSettings: { ...adSettings, disableSidebarAds: e.target.checked } })}
                    />
                    <span>Disable sidebar ads</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={adSettings.disableBottomAds}
                      onChange={(e) => updateMeta({ adSettings: { ...adSettings, disableBottomAds: e.target.checked } })}
                    />
                    <span>Disable bottom / after-author ads</span>
                  </label>
                  <div>
                    <label className="block text-[11px] font-semibold mt-1 mb-0.5">Max Auto In-Article Ads Override</label>
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={adSettings.maxAutoAdsOverride ?? ''}
                      onChange={(e) =>
                        updateMeta({
                          adSettings: {
                            ...adSettings,
                            maxAutoAdsOverride: e.target.value === '' ? null : Number(e.target.value),
                          },
                        })
                      }
                      placeholder="Global default"
                      className={`${CMS_INPUT_CLS} h-8 text-xs`}
                    />
                  </div>
                </div>
              )}
            </SidebarAccordion>

            {/* 10. Related Articles Picker */}
            <SidebarAccordion
              title="10. Related Articles"
              open={openSections.related}
              onToggle={() => toggleSection('related')}
            >
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {allArticles
                  .filter((a) => a.id !== form.id && a.status === 'published')
                  .slice(0, 12)
                  .map((a) => {
                    const checked = (form.meta?.relatedArticleIds || []).includes(a.id);
                    return (
                      <label key={a.id} className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const curr = form.meta?.relatedArticleIds || [];
                            updateMeta({
                              relatedArticleIds: e.target.checked
                                ? [...curr, a.id]
                                : curr.filter((x) => x !== a.id),
                            });
                          }}
                        />
                        <span className="truncate">{a.title}</span>
                      </label>
                    );
                  })}
              </div>
            </SidebarAccordion>

            {/* 11. Homepage & Feed Placement */}
            <SidebarAccordion
              title="11. Homepage & Feed Visibility"
              open={openSections.comments}
              onToggle={() => toggleSection('comments')}
            >
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.meta?.showOnHomepage !== false}
                  onChange={(e) => updateMeta({ showOnHomepage: e.target.checked })}
                />
                <span>Eligible for Homepage Latest Articles</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.meta?.showInLatestFeed !== false}
                  onChange={(e) => updateMeta({ showInLatestFeed: e.target.checked })}
                />
                <span>Include in Articles Archive Feed</span>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={form.commentsEnabled}
                  onChange={(e) => updateForm((p) => ({ ...p, commentsEnabled: e.target.checked }))}
                />
                <span>Allow public comments on this article</span>
              </label>
            </SidebarAccordion>

            {/* 12. Danger Zone */}
            <SidebarAccordion
              title="12. Archive & Trash"
              open={openSections.danger}
              onToggle={() => toggleSection('danger')}
            >
              <div className="flex flex-col gap-2">
                {isLivePublished && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmAction('unpublish')}
                    className={CMS_BTN_SECONDARY}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Unpublish to Draft</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmAction('archive')}
                  className={CMS_BTN_SECONDARY}
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Article</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmAction('trash')}
                  className={CMS_BTN_DANGER}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Move to Trash</span>
                </button>
              </div>
            </SidebarAccordion>
          </aside>
        )}
      </div>

      {/* Media Pickers */}
      <MediaPickerModal
        open={coverPickerOpen}
        title="Select Article Cover Image"
        folder="articles"
        client={client}
        onClose={() => setCoverPickerOpen(false)}
        onSelect={(asset) => updateForm((p) => ({ ...p, coverImage: asset.url }))}
      />

      <MediaPickerModal
        open={ogPickerOpen}
        title="Select Open Graph Share Image"
        folder="seo"
        client={client}
        onClose={() => setOgPickerOpen(false)}
        onSelect={(asset) => updateMeta({ ogImage: asset.url })}
      />

      {/* Revision History Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65">
          <div className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#155EEF]" />
                <h3 className="font-display font-bold text-sm text-[#101828] dark:text-white">
                  Article Revision History
                </h3>
              </div>
              <button type="button" onClick={() => setHistoryOpen(false)} className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {!persistedInDb ? (
                <p className="text-xs text-slate-500">Save this article once to begin tracking revisions.</p>
              ) : loadingRevisions ? (
                <p className="text-xs text-slate-500">Loading revisions...</p>
              ) : revisions.length === 0 ? (
                <p className="text-xs text-slate-500">No saved revisions yet.</p>
              ) : (
                revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03152D] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[12.5px] font-bold text-[#101828] dark:text-white">
                        v{rev.revisionNumber} · {rev.kind.replace('_', ' ').toUpperCase()}
                      </div>
                      <div className="text-[11.5px] text-[#667085] dark:text-slate-400">
                        {rev.editorName} · {new Date(rev.createdAt).toLocaleString()} {rev.note ? `· ${rev.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRestoreRevision(rev, false)}
                        className={CMS_BTN_SECONDARY}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Load into Editor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRestoreRevision(rev, true)}
                        className={CMS_BTN_PRIMARY}
                      >
                        <span>Restore Live</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Private Responsive Preview Modal (No External Ad Scripts Executed) */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/75">
          <div className="bg-[#061B38] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Eye className="w-4 h-4 text-sky-400" />
              <span>Private Article Preview ({effectiveWorkflowStatus})</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#03152D] p-0.5 border border-white/10">
                {(['desktop', 'tablet', 'mobile'] as const).map((vp) => {
                  const Icon = vp === 'desktop' ? Monitor : vp === 'tablet' ? Tablet : Smartphone;
                  return (
                    <button
                      key={vp}
                      type="button"
                      onClick={() => setPreviewViewport(vp)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${
                        previewViewport === vp ? 'bg-[#155EEF] text-white' : 'text-slate-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="capitalize">{vp}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setPreviewDark((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-[#03152D] border border-white/10 text-xs font-semibold inline-flex items-center gap-1"
              >
                {previewDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{previewDark ? 'Light' : 'Dark'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewShowAds((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-[#03152D] border border-white/10 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Ad Sim: {previewShowAds ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="px-3 py-1 rounded-lg bg-white text-[#061B38] text-xs font-bold"
              >
                Close Preview
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center">
            <div
              className={`w-full rounded-2xl shadow-2xl overflow-hidden transition-all border ${
                previewDark ? 'bg-[#03152D] text-slate-100 border-[#123661]' : 'bg-white text-[#101828] border-[#E4E7EC]'
              } ${
                previewViewport === 'mobile'
                  ? 'max-w-[390px]'
                  : previewViewport === 'tablet'
                    ? 'max-w-[780px]'
                    : 'max-w-4xl'
              }`}
            >
              <div className="p-6 sm:p-10 space-y-5">
                <div className="text-xs font-semibold text-[#155EEF]">
                  {form.category} · {stats.readingTimeLabel} · {form.authorName}
                </div>
                <h1 className="font-display font-bold text-2xl sm:text-4xl leading-tight">
                  {form.title || 'Untitled Article Preview'}
                </h1>
                {form.subtitle && (
                  <p className={`text-base sm:text-lg ${previewDark ? 'text-slate-300' : 'text-[#475467]'}`}>
                    {form.subtitle}
                  </p>
                )}
                {form.coverImage && form.meta?.showCoverImage !== false && (
                  <img
                    src={form.coverImage}
                    alt={form.title}
                    className="w-full max-h-80 object-cover rounded-xl"
                    referrerPolicy="no-referrer"
                  />
                )}
                {form.meta?.showToc !== false && previewProcessed.headings.length > 0 && (
                  <div className={`p-4 rounded-xl border ${previewDark ? 'bg-[#041C3A] border-[#123661]' : 'bg-[#F8FAFC] border-[#E4E7EC]'}`}>
                    <div className="text-xs font-bold uppercase tracking-wider mb-2">Table of Contents</div>
                    <ul className="space-y-1 text-xs">
                      {previewProcessed.headings.map((h) => (
                        <li key={h.id} style={{ paddingLeft: `${(h.level - 2) * 12}px` }}>
                          {h.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {previewShowAds && adSettings.mode !== 'disabled' && (
                  <div className="p-3 rounded-xl border border-dashed border-[#98A2B3] text-center text-[11px] font-semibold text-[#667085]">
                    Simulated Advertisement Slot (No AdSense script loaded inside CMS preview)
                  </div>
                )}
                <div
                  className={`cms-article-prose ${previewDark ? 'dark' : ''}`}
                  dangerouslySetInnerHTML={{ __html: previewProcessed.html }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Schedule Publication Modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#155EEF]" />
                <h3 className="font-display font-bold text-sm text-[#101828] dark:text-white">
                  Schedule Publication (Asia/Kathmandu)
                </h3>
              </div>
              <button type="button" onClick={() => setScheduleModalOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block font-semibold">Publish Date & Time</label>
              <input
                type="datetime-local"
                value={scheduleDateInput}
                onChange={(e) => setScheduleDateInput(e.target.value)}
                className={CMS_INPUT_CLS}
              />
              <p className="text-[11px] text-[#667085] dark:text-slate-400">
                Scheduled articles remain private until the target time is reached and are automatically published by Cloudflare Workers Cron.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setScheduleModalOpen(false)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                disabled={!scheduleDateInput || saving}
                onClick={async () => {
                  const iso = new Date(scheduleDateInput).toISOString();
                  setScheduleModalOpen(false);
                  updateForm((p) => ({ ...p, scheduledAt: iso }));
                  await persistArticle('scheduled', `Scheduled for ${iso}`, { scheduledAtOverride: iso });
                }}
                className={CMS_BTN_PRIMARY}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Confirm Schedule</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compare Working Draft vs Live Published Version Modal */}
      {compareOpen && liveBaseline && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="w-full max-w-5xl max-h-[88vh] rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileDiff className="w-4 h-4 text-[#155EEF]" />
                <h3 className="font-display font-bold text-sm text-[#101828] dark:text-white">
                  Compare Working Draft vs Live Published Version
                </h3>
              </div>
              <button type="button" aria-label="Close comparison" onClick={() => setCompareOpen(false)} className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-[#ABEFC6] dark:border-emerald-800 bg-[#F6FEF9] dark:bg-emerald-950/20 p-4 space-y-3">
                <div className="font-bold uppercase tracking-wider text-[11px] text-[#027A48] dark:text-emerald-300">
                  Live Published Version (Currently Public)
                </div>
                <div>
                  <div className="text-[11px] text-[#667085]">Title</div>
                  <div className="font-display font-bold text-sm">{liveBaseline.title}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#667085]">Slug & Category</div>
                  <div className="font-mono text-[11.5px]">/{liveBaseline.slug} · {liveBaseline.category}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#667085]">Excerpt</div>
                  <p className="text-[#475467] dark:text-slate-300">{liveBaseline.excerpt || '—'}</p>
                </div>
                <div>
                  <div className="text-[11px] text-[#667085] mb-1">Body Content</div>
                  <div
                    className="cms-article-prose text-xs max-h-80 overflow-y-auto p-3 rounded-lg bg-white dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]"
                    dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(liveBaseline.bodyHtml || '') }}
                  />
                </div>
              </div>
              <div className="rounded-xl border border-[#B2DDFF] dark:border-sky-800 bg-[#F5FAFF] dark:bg-[#03152D] p-4 space-y-3">
                <div className="font-bold uppercase tracking-wider text-[11px] text-[#155EEF] dark:text-sky-300">
                  Working Draft (Unpublished Edits)
                </div>
                <div>
                  <div className="text-[11px] text-[#667085]">Title</div>
                  <div className="font-display font-bold text-sm">{form.title}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#667085]">Slug & Category</div>
                  <div className="font-mono text-[11.5px]">/{form.slug} · {form.category}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#667085]">Excerpt</div>
                  <p className="text-[#475467] dark:text-slate-300">{form.excerpt || '—'}</p>
                </div>
                <div>
                  <div className="text-[11px] text-[#667085] mb-1">Body Content</div>
                  <div
                    className="cms-article-prose text-xs max-h-80 overflow-y-auto p-3 rounded-lg bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661]"
                    dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(form.bodyHtml || '') }}
                  />
                </div>
              </div>
            </div>
            <div className="px-4 py-3 border-t border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCompareOpen(false);
                  setConfirmAction('discard_working_draft');
                }}
                className={CMS_BTN_DANGER}
              >
                Discard Working Draft
              </button>
              <button
                type="button"
                onClick={async () => {
                  setCompareOpen(false);
                  await persistArticle('published', 'Published working draft changes after live comparison');
                }}
                className={CMS_BTN_PRIMARY}
              >
                Publish Changes Live
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Unpublish / Discard Working Draft / Archive / Trash */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-bold text-sm text-[#101828] dark:text-white">
                  {confirmAction === 'unpublish'
                    ? 'Confirm Unpublish Article'
                    : confirmAction === 'discard_working_draft'
                      ? 'Discard Working Draft?'
                      : confirmAction === 'archive'
                        ? 'Archive This Article?'
                        : 'Move Article to Trash?'}
                </h3>
                <p className="text-xs text-[#475467] dark:text-slate-300 leading-relaxed">
                  {confirmAction === 'unpublish'
                    ? 'Unpublishing immediately removes this article from the public website (/articles and homepage) and moves it back to Draft status. Your article content is preserved.'
                    : confirmAction === 'discard_working_draft'
                      ? 'All unpublished edits in this working draft will be permanently discarded. Your currently live published article will remain unchanged.'
                      : confirmAction === 'archive'
                        ? 'Archiving removes this article from public listings while keeping it stored in your Archived folder.'
                        : 'Moving this article to Trash removes it from public listings. You can restore it later from the Trash tab.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setConfirmAction(null)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={executeConfirmedAction}
                className={confirmAction === 'discard_working_draft' || confirmAction === 'trash' ? CMS_BTN_DANGER : CMS_BTN_PRIMARY}
              >
                {confirmAction === 'unpublish'
                  ? 'Confirm Unpublish'
                  : confirmAction === 'discard_working_draft'
                    ? 'Discard Working Draft'
                    : confirmAction === 'archive'
                      ? 'Confirm Archive'
                      : 'Move to Trash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarAccordion({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 py-3 flex items-center justify-between text-left text-[12.5px] font-bold text-[#101828] dark:text-white hover:bg-[#F8FAFC] dark:hover:bg-[#0A2547]"
      >
        <span>{title}</span>
        <span className="text-xs text-[#667085]">{open ? '−' : '+'}</span>
      </button>
      {open && <div className="px-4 pb-4 space-y-2.5">{children}</div>}
    </div>
  );
}

export default ArticleEditorPage;
