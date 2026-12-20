import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  GitCompare,
  GripVertical,
  History,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Moon,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Smartphone,
  Sun,
  Tablet,
  Trash2,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import { DEFAULT_HOME_BLOCKS } from '../../shared/defaults';
import {
  diffHomeDraftVsLive,
  duplicateHomeBlock,
  moveBlockRelative,
  resequenceBlockOrders,
} from '../../shared/homeLayout';
import type {
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeBlock,
  HomeLayoutDocument,
  MediaAssetRecord,
  SiteSettings,
  VideoRecord,
} from '../../shared/types';
import { createAdminClient } from '../api';
import type { AdminModuleKey } from '../components/AdminShell';
import { STLogoMark } from '../components/BrandMark';
import { HomeContentSettingsTab } from '../components/HomeContentSettingsTab';
import { HomeTemplatesImportTab } from '../components/HomeTemplatesImportTab';
import { useTheme } from '../theme';

type HomeManagerTab =
  | 'Visual Editor'
  | 'Section Manager'
  | 'Content Settings'
  | 'Design & Styling'
  | 'Responsive Settings'
  | 'Homepage Ads'
  | 'Homepage SEO'
  | 'Revision History'
  | 'Page Settings'
  | 'Templates & Import';

const HOME_TAB_SLUGS: Record<string, HomeManagerTab> = {
  visual: 'Visual Editor',
  sections: 'Section Manager',
  content: 'Content Settings',
  design: 'Design & Styling',
  responsive: 'Responsive Settings',
  ads: 'Homepage Ads',
  seo: 'Homepage SEO',
  history: 'Revision History',
  settings: 'Page Settings',
  templates: 'Templates & Import',
};

export function HomeManagerView({
  initialDraft,
  published,
  revisions,
  settings,
  announcements,
  articles,
  videos,
  albums,
  documents,
  adSlots,
  mediaAssets = [],
  client,
  activeTabSlug,
  onTabSlugChange,
  onNavigateModule,
  onRefreshAll,
  homepageViews,
  onSaveDraft,
  onPublish,
  onSchedule,
  onRollback,
  onReset,
}: {
  initialDraft: HomeLayoutDocument;
  published: HomeLayoutDocument;
  revisions: HomeLayoutDocument[];
  settings: SiteSettings;
  announcements: AnnouncementRecord[];
  articles: ArticleRecord[];
  videos: VideoRecord[];
  albums: GalleryAlbumRecord[];
  documents: DocumentRecord[];
  adSlots: AdSlotRecord[];
  mediaAssets?: MediaAssetRecord[];
  client?: ReturnType<typeof createAdminClient>;
  activeTabSlug?: string;
  onTabSlugChange?: (slug: string) => void;
  onNavigateModule?: (mod: AdminModuleKey, opts?: { fromHomeManager?: boolean }) => void;
  onRefreshAll?: () => Promise<void>;
  homepageViews?: number;
  onSaveDraft: (doc: HomeLayoutDocument) => Promise<HomeLayoutDocument>;
  onPublish: (note?: string) => Promise<HomeLayoutDocument>;
  onSchedule: (scheduledAt: string, doc: HomeLayoutDocument) => Promise<HomeLayoutDocument>;
  onRollback: (versionId: string) => Promise<HomeLayoutDocument>;
  onReset: () => Promise<HomeLayoutDocument>;
}) {
  const { resolved, toggleLightDark } = useTheme();
  const [draft, setDraft] = useState<HomeLayoutDocument>(initialDraft);
  const [historyStack, setHistoryStack] = useState<HomeLayoutDocument[]>([]);
  const [redoStack, setRedoStack] = useState<HomeLayoutDocument[]>([]);
  const [activeTab, setActiveTabState] = useState<HomeManagerTab>(
    (activeTabSlug && HOME_TAB_SLUGS[activeTabSlug]) || 'Visual Editor'
  );
  const setActiveTab = (next: HomeManagerTab) => {
    setActiveTabState(next);
    const slug = Object.entries(HOME_TAB_SLUGS).find(([, label]) => label === next)?.[0];
    if (slug) onTabSlugChange?.(slug);
  };
  useEffect(() => {
    if (activeTabSlug && HOME_TAB_SLUGS[activeTabSlug]) {
      setActiveTabState(HOME_TAB_SLUGS[activeTabSlug]);
    }
  }, [activeTabSlug]);
  const [selectedId, setSelectedId] = useState<string>('blk-hero');
  const [inspectorTab, setInspectorTab] = useState<'Content' | 'Layout' | 'Style' | 'Advanced'>('Content');
  const [lockLevel, setLockLevel] = useState<'content' | 'design' | 'advanced'>('content');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoomMode, setZoomMode] = useState<'fit' | 50 | 75 | 90 | 100>('fit');
  const [canvasWidth, setCanvasWidth] = useState<number>(640);
  const [iframeReady, setIframeReady] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedStyle, setCopiedStyle] = useState<HomeBlock['style'] | null>(null);
  const [scheduleInput, setScheduleInput] = useState('2026-12-20T09:00:00+05:45');
  const [publishNote, setPublishNote] = useState('Updated homepage layout & copy');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    setDraft(initialDraft);
  }, [initialDraft]);

  // Observe preview container width for exact Fit-to-screen zoom
  useEffect(() => {
    const el = canvasBoxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width;
      if (w && w > 100) setCanvasWidth(Math.floor(w - 24));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [treeCollapsed, fullscreen, activeTab]);

  // Sync draft, viewport, theme & selection into isolated iframe preview via postMessage
  useEffect(() => {
    const pushPreview = () => {
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: 'cms-home-draft-preview',
          layout: draft,
          viewportMode,
          selectedBlockId: selectedId,
          themeMode: resolved,
        },
        window.location.origin
      );
    };
    pushPreview();
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const d = ev.data as { type?: string; blockId?: string };
      if (d?.type === 'cms-home-draft-ready') {
        setIframeReady(true);
        pushPreview();
      } else if (d?.type === 'cms-home-draft-select' && d.blockId) {
        setSelectedId(d.blockId);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [draft, viewportMode, selectedId, resolved, iframeReady]);

  // Warn before closing with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Auto-save draft every 20s when dirty
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      onSaveDraft(draft)
        .then(() => {
          setDirty(false);
          setStatusMsg('Draft auto-saved');
        })
        .catch(() => {});
    }, 20_000);
    return () => clearTimeout(t);
  }, [dirty, draft, onSaveDraft]);

  const mutateDraft = (updater: (prev: HomeLayoutDocument) => HomeLayoutDocument) => {
    setHistoryStack((h) => [...h.slice(-19), draft]);
    setRedoStack([]);
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    const prev = historyStack[historyStack.length - 1];
    setRedoStack((r) => [...r, draft]);
    setHistoryStack((h) => h.slice(0, -1));
    setDraft(prev);
    setDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistoryStack((h) => [...h, draft]);
    setRedoStack((r) => r.slice(0, -1));
    setDraft(next);
    setDirty(true);
  };

  const selectedBlock = draft.blocks.find((b) => b.id === selectedId) || draft.blocks[0];

  const updateBlock = (id: string, patch: Partial<HomeBlock>) => {
    mutateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const updateBlockContent = (id: string, key: string, val: unknown) => {
    mutateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, content: { ...b.content, [key]: val } } : b)),
    }));
  };

  const updateBlockStyle = (id: string, stylePatch: Partial<HomeBlock['style']>) => {
    mutateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, style: { ...b.style, ...stylePatch } } : b)),
    }));
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    mutateDraft((prev) => ({
      ...prev,
      blocks: moveBlockRelative(prev.blocks, id, dir === -1 ? 'up' : 'down'),
    }));
  };

  const reorderDrop = (targetId: string) => {
    if (!dragBlockId || dragBlockId === targetId) return;
    const sorted = [...draft.blocks].sort((a, b) => a.order - b.order);
    const fromIdx = sorted.findIndex((b) => b.id === dragBlockId);
    const toIdx = sorted.findIndex((b) => b.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = sorted.splice(fromIdx, 1);
    sorted.splice(toIdx, 0, moved);
    mutateDraft((prev) => ({
      ...prev,
      blocks: resequenceBlockOrders(sorted),
    }));
    setDragBlockId(null);
  };

  const duplicateBlock = (blk: HomeBlock) => {
    let createdId = '';
    mutateDraft((prev) => {
      const prevIds = new Set(prev.blocks.map((b) => b.id));
      const nextBlocks = duplicateHomeBlock(prev.blocks, blk.id);
      const inserted = nextBlocks.find((b) => !prevIds.has(b.id) && b.type === blk.type);
      if (inserted) createdId = inserted.id;
      return { ...prev, blocks: nextBlocks };
    });
    if (createdId) setSelectedId(createdId);
    setStatusMsg(`Duplicated "${blk.label}" preserving native block type`);
  };

  const handleResetSingleBlock = (blockId: string) => {
    const cur = draft.blocks.find((b) => b.id === blockId);
    if (!cur) return;
    const def = DEFAULT_HOME_BLOCKS.find((b) => b.id === cur.id) || DEFAULT_HOME_BLOCKS.find((b) => b.type === cur.type);
    if (!def) {
      updateBlock(blockId, { style: {} });
      setStatusMsg(`Cleared custom styling on "${cur.label}"`);
      return;
    }
    const cloneDef: HomeBlock = JSON.parse(JSON.stringify(def));
    mutateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              label: cloneDef.label,
              visible: cloneDef.visible,
              visibleDesktop: cloneDef.visibleDesktop,
              visibleTablet: cloneDef.visibleTablet,
              visibleMobile: cloneDef.visibleMobile,
              content: cloneDef.content,
              layout: cloneDef.layout,
              style: cloneDef.style,
            }
          : b
      ),
    }));
    setStatusMsg(`Reset "${cur.label}" to original default configuration`);
  };

  const handleSave = async () => {
    const saved = await onSaveDraft({ ...draft, note: publishNote });
    setDraft(saved);
    setDirty(false);
    setStatusMsg('Draft saved securely');
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await onSaveDraft({ ...draft, note: publishNote });
      const pub = await onPublish(publishNote || 'Published from Home Manager');
      setDirty(false);
      setPublishModalOpen(false);
      setStatusMsg(`Published v${pub.versionNumber} live!`);
    } finally {
      setPublishing(false);
    }
  };

  const draftDiffItems = diffHomeDraftVsLive(draft, published);
  const changedDiffItems = draftDiffItems.filter((item) => item.change !== 'unchanged');

  const totalSections = draft.blocks.length;
  const activeSections = draft.blocks.filter((b) => b.visible).length;
  const hiddenSections = totalSections - activeSections;

  const tabs: HomeManagerTab[] = [
    'Visual Editor',
    'Section Manager',
    'Content Settings',
    'Design & Styling',
    'Responsive Settings',
    'Homepage Ads',
    'Homepage SEO',
    'Revision History',
    'Page Settings',
    'Templates & Import',
  ];

  const sortedBlocks = [...draft.blocks].sort((a, b) => a.order - b.order);

  return (
    <div className={`space-y-2.5 ${fullscreen ? 'fixed inset-0 z-50 bg-[#F4F7FB] dark:bg-[#021226] p-3 overflow-y-auto' : ''}`}>
      {/* Blue Mountain Home Manager Banner */}
      <section className="rounded-xl bg-gradient-to-r from-[#1A6AD7] via-[#0B54E6] to-[#0031FA] text-white px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <STLogoMark variant="circle" size={42} />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display font-bold text-lg">Home Manager</h1>
              <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold">
                {dirty ? 'Unsaved Draft' : `Published v${published.versionNumber}`}
              </span>
            </div>
            <div className="text-[11px] text-blue-100">
              Last edited by {draft.editorName} · Last published {published.publishedAt?.slice(0, 10) || 'Dec 15, 2026'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-xs font-semibold hover:bg-white/25"
          >
            View Homepage
          </a>
          <a
            href="/?previewHome=1"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-xs font-semibold hover:bg-white/25"
          >
            Preview Changes
          </a>
          <button
            type="button"
            onClick={() => setPublishModalOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-white text-[#155EEF] text-xs font-bold hover:bg-blue-50 shadow-sm"
          >
            Publish Changes
          </button>
        </div>
      </section>

      {/* 8 Compact Home Manager KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2">
        {[
          { label: 'Total Sections', val: totalSections },
          { label: 'Active', val: activeSections },
          { label: 'Hidden', val: hiddenSections },
          { label: 'Featured Content', val: articles.filter((a) => a.featured).length },
          { label: 'Ad Slots', val: adSlots.filter((a) => a.enabled).length },
          { label: 'Scheduled Changes', val: revisions.filter((r) => r.status === 'scheduled').length },
          {
            label: 'Homepage Views',
            val: (
              typeof homepageViews === 'number'
                ? homepageViews
                : articles.reduce((sum, a) => sum + (a.views || 0), 0)
            ).toLocaleString(),
          },
          { label: 'Pending Changes', val: dirty ? 1 : 0 },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-lg px-3 py-2">
            <div className="font-display font-bold text-base tabular-nums">{k.val}</div>
            <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">{k.label}</div>
          </div>
        ))}
      </section>

      {/* Tabs + Editor Toolbar */}
      <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-2 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveTab(t)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                activeTab === t ? 'bg-[#155EEF] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0A2547]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-1.5 flex-wrap text-xs">
          <button type="button" onClick={handleUndo} disabled={historyStack.length === 0} title="Undo" className="p-1.5 rounded border border-[#E2E8F0] dark:border-[#123661] disabled:opacity-40">
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo" className="p-1.5 rounded border border-[#E2E8F0] dark:border-[#123661] disabled:opacity-40">
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center border border-[#E2E8F0] dark:border-[#123661] rounded overflow-hidden">
            {(['desktop', 'tablet', 'mobile'] as const).map((v) => {
              const Icon = v === 'desktop' ? Monitor : v === 'tablet' ? Tablet : Smartphone;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setViewportMode(v)}
                  title={`Preview ${v}`}
                  className={`p-1.5 ${viewportMode === v ? 'bg-[#155EEF] text-white' : ''}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
          <select
            value={String(zoomMode)}
            onChange={(e) => {
              const val = e.target.value;
              setZoomMode(val === 'fit' ? 'fit' : (Number(val) as 50 | 75 | 90 | 100));
            }}
            aria-label="Preview zoom"
            className="px-2 py-1 rounded border border-[#E2E8F0] dark:border-[#123661] bg-transparent text-[11px]"
          >
            <option value="fit">Fit to Screen</option>
            <option value="50">50%</option>
            <option value="75">75%</option>
            <option value="90">90%</option>
            <option value="100">100%</option>
          </select>
          <button type="button" onClick={toggleLightDark} title="Toggle preview theme" className="p-1.5 rounded border border-[#E2E8F0] dark:border-[#123661]">
            {resolved === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button type="button" onClick={() => setFullscreen((v) => !v)} title="Fullscreen" className="p-1.5 rounded border border-[#E2E8F0] dark:border-[#123661]">
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            title="Compare Draft & Live"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E2E8F0] dark:border-[#123661] text-[11px] font-semibold whitespace-nowrap hover:border-[#155EEF]"
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>Compare{changedDiffItems.length > 0 ? ` (${changedDiffItems.length})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-900 dark:bg-[#0A294E] text-white text-[11px] font-semibold whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={() => setPublishModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#155EEF] text-white text-[11px] font-semibold whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Publish</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="font-bold">×</button>
        </div>
      )}

      {/* TAB 1: VISUAL EDITOR */}
      {activeTab === 'Visual Editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
          {/* Left Section Tree with Drag-and-Drop + Duplicate */}
          <aside className={`${treeCollapsed ? 'lg:col-span-1' : 'lg:col-span-3'} bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-2.5 space-y-2`}>
            <div className="flex items-center justify-between">
              {!treeCollapsed && <span className="font-display font-bold text-xs">Sections ({draft.blocks.length})</span>}
              <div className="flex items-center gap-1">
                {!treeCollapsed && (
                  <button
                    type="button"
                    onClick={() => setAddMenuOpen((v) => !v)}
                    className="p-1 rounded bg-blue-50 dark:bg-[#0A294E] text-[#155EEF] text-[10px] font-semibold inline-flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTreeCollapsed((v) => !v)}
                  className="text-[10px] px-1.5 py-0.5 rounded border border-[#E2E8F0] dark:border-[#123661]"
                >
                  {treeCollapsed ? '»' : '«'}
                </button>
              </div>
            </div>

            {addMenuOpen && !treeCollapsed && (
              <div className="p-2 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661] space-y-1 text-[11px]">
                <div className="font-semibold">Add Section Block</div>
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { label: 'Heading', kind: 'heading' },
                      { label: 'Paragraph', kind: 'paragraph' },
                      { label: 'Quote', kind: 'quote' },
                      { label: 'CTA Button', kind: 'button' },
                      { label: 'Callout', kind: 'callout' },
                      { label: 'Spacer', kind: 'spacer' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        const newBlk: HomeBlock = {
                          id: `blk-custom-${Date.now().toString(36)}`,
                          type: 'custom_section',
                          label: `Custom ${item.label}`,
                          order: draft.blocks.length + 1,
                          visible: true,
                          visibleDesktop: true,
                          visibleTablet: true,
                          visibleMobile: true,
                          locked: false,
                          content: {
                            elementKind: item.kind,
                            heading: item.kind === 'spacer' ? '' : `New ${item.label}`,
                            body:
                              item.kind === 'spacer'
                                ? ''
                                : 'Editable custom section content managed from Home Manager.',
                            buttonLabel: item.kind === 'button' ? 'Learn More' : '',
                            buttonHref: '/contact',
                            height: '32px',
                          },
                          layout: {},
                          style: {},
                          advanced: { scope: 'page' },
                        };
                        mutateDraft((prev) => ({ ...prev, blocks: resequenceBlockOrders([...prev.blocks, newBlk]) }));
                        setSelectedId(newBlk.id);
                        setAddMenuOpen(false);
                      }}
                      className="px-2 py-1 rounded bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] hover:border-[#155EEF] text-left"
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!treeCollapsed && (
              <div className="space-y-1 max-h-[680px] overflow-y-auto pr-0.5">
                {sortedBlocks.map((blk) => (
                  <div
                    key={blk.id}
                    draggable
                    onDragStart={() => setDragBlockId(blk.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => reorderDrop(blk.id)}
                    onClick={() => setSelectedId(blk.id)}
                    className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer ${
                      blk.parentId ? 'ml-3 border-l-2 border-[#CBD5E1] dark:border-[#183E6B]' : ''
                    } ${
                      selectedId === blk.id
                        ? 'bg-[#EFF6FF] dark:bg-[#0A2C56] text-[#155EEF] dark:text-[#38BDF8] font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-[#0A2547]'
                    } ${dragBlockId === blk.id ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <GripVertical className="w-3 h-3 text-slate-400 shrink-0 cursor-grab" />
                      <span className={`truncate ${!blk.visible ? 'opacity-45 line-through' : ''}`}>{blk.label}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => moveBlock(blk.id, -1)} aria-label="Move up" title="Move Up" className="p-0.5 hover:text-[#155EEF]">
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => moveBlock(blk.id, 1)} aria-label="Move down" title="Move Down" className="p-0.5 hover:text-[#155EEF]">
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button type="button" onClick={() => duplicateBlock(blk)} aria-label="Duplicate block" title="Duplicate Block" className="p-0.5 hover:text-[#155EEF]">
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateBlock(blk.id, { visible: !blk.visible })}
                        aria-label="Toggle visibility"
                        title="Toggle visibility"
                        className="p-0.5 hover:text-[#155EEF]"
                      >
                        {blk.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>

          {/* Central Live Viewport-Isolated Interactive Iframe Canvas */}
          {(() => {
            const targetWidth = viewportMode === 'mobile' ? 390 : viewportMode === 'tablet' ? 768 : 1440;
            const scale =
              zoomMode === 'fit'
                ? Math.max(0.32, Math.min(1, canvasWidth / targetWidth))
                : (zoomMode as number) / 100;
            const previewHeight = 820;
            return (
              <div
                ref={canvasBoxRef}
                className={`${treeCollapsed ? 'lg:col-span-8' : 'lg:col-span-6'} bg-[#E2E8F0]/60 dark:bg-[#010E1F] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3 overflow-auto max-h-[780px]`}
              >
                <div className="mb-2 flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400 px-1 gap-2 flex-wrap">
                  <span>
                    Viewport: <strong className="uppercase text-[#155EEF] dark:text-[#38BDF8]">{viewportMode}</strong> ({targetWidth}px · {Math.round(scale * 100)}%)
                  </span>
                  <div className="flex items-center gap-2">
                    <span>Click any block in preview or tree to inspect</span>
                    {zoomMode !== 'fit' && (
                      <button
                        type="button"
                        onClick={() => setZoomMode('fit')}
                        className="px-1.5 py-0.5 rounded bg-white dark:bg-[#041F3E] border border-[#CBD5E1] dark:border-[#183E6B] text-[10px] font-semibold text-[#155EEF]"
                      >
                        Reset Fit
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex justify-center overflow-x-auto">
                  <div
                    style={{
                      width: `${Math.round(targetWidth * scale)}px`,
                      height: `${Math.round(previewHeight * scale)}px`,
                    }}
                    className="relative shrink-0 overflow-hidden rounded-lg shadow-md border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#02162E]"
                  >
                    <iframe
                      ref={iframeRef}
                      src="/?iframePreview=1"
                      title="Responsive Homepage Draft Preview"
                      style={{
                        width: `${targetWidth}px`,
                        height: `${previewHeight}px`,
                        transform: `scale(${scale})`,
                        transformOrigin: 'top left',
                      }}
                      className="border-0 block bg-white dark:bg-[#02162E]"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Right Inspector */}
          <aside className="lg:col-span-3 bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between gap-1.5 border-b border-[#E2E8F0] dark:border-[#123661] pb-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[#155EEF] uppercase">
                  Scope: {selectedBlock?.advanced?.scope || 'page'}
                </div>
                <div className="font-display font-bold text-xs truncate">{selectedBlock?.label}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {selectedBlock && (
                  <button
                    type="button"
                    onClick={() => handleResetSingleBlock(selectedBlock.id)}
                    title="Reset this section to default"
                    className="p-1 rounded border border-[#E2E8F0] dark:border-[#123661] text-slate-500 hover:text-[#155EEF]"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
                <select
                  value={lockLevel}
                  onChange={(e) => setLockLevel(e.target.value as 'content' | 'design' | 'advanced')}
                  aria-label="Editing lock level"
                  className="text-[10px] px-1.5 py-1 rounded border border-[#E2E8F0] dark:border-[#123661] bg-transparent"
                >
                  <option value="content">Content Only</option>
                  <option value="design">Design Editing</option>
                  <option value="advanced">Advanced Layout</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1 bg-[#F1F5F9] dark:bg-[#0A2547] p-0.5 rounded-lg text-[10.5px]">
              {(['Content', 'Layout', 'Style', 'Advanced'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setInspectorTab(t)}
                  className={`py-1 rounded font-semibold ${inspectorTab === t ? 'bg-white dark:bg-[#041F3E] shadow-sm text-[#155EEF]' : ''}`}
                >
                  {t}
                </button>
              ))}
            </div>

            {selectedBlock && inspectorTab === 'Content' && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Block Label</label>
                  <input
                    type="text"
                    value={selectedBlock.label}
                    onChange={(e) => updateBlock(selectedBlock.id, { label: e.target.value })}
                    className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>

                {Object.entries(selectedBlock.content).map(([k, v]) => {
                  if (k === 'articleSlug' || k === 'featuredArticleSlug') {
                    return (
                      <div key={k}>
                        <label className="text-[10.5px] font-semibold text-slate-500">Featured Article</label>
                        <select
                          value={String(v || '')}
                          onChange={(e) => updateBlockContent(selectedBlock.id, k, e.target.value)}
                          className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] text-xs"
                        >
                          <option value="">Auto (Latest Featured Article)</option>
                          {articles.map((a) => (
                            <option key={a.id} value={a.slug}>{a.title}</option>
                          ))}
                        </select>
                      </div>
                    );
                  }
                  if (typeof v === 'number') {
                    return (
                      <div key={k}>
                        <label className="text-[10.5px] font-semibold text-slate-500 capitalize">{k.replace(/([A-Z])/g, ' $1')}</label>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={v}
                          onChange={(e) => updateBlockContent(selectedBlock.id, k, Math.max(1, Number(e.target.value) || 1))}
                          className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-xs"
                        />
                      </div>
                    );
                  }
                  if (typeof v === 'string') {
                    const isLong = v.length > 60 || k === 'body' || k === 'description' || k === 'bio';
                    return (
                      <div key={k}>
                        <label className="text-[10.5px] font-semibold text-slate-500 capitalize">{k.replace(/([A-Z])/g, ' $1')}</label>
                        {isLong ? (
                          <textarea
                            rows={3}
                            value={v}
                            onChange={(e) => updateBlockContent(selectedBlock.id, k, e.target.value)}
                            className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-xs"
                          />
                        ) : (
                          <input
                            type="text"
                            value={v}
                            onChange={(e) => updateBlockContent(selectedBlock.id, k, e.target.value)}
                            className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-xs"
                          />
                        )}
                      </div>
                    );
                  }
                  if (typeof v === 'boolean') {
                    return (
                      <label key={k} className="flex items-center justify-between py-1">
                        <span className="text-[11px] font-medium capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                        <input
                          type="checkbox"
                          checked={v}
                          onChange={(e) => updateBlockContent(selectedBlock.id, k, e.target.checked)}
                        />
                      </label>
                    );
                  }
                  return null;
                })}

                {['articles_feed', 'popular_videos', 'gallery_highlights', 'documents_resources'].includes(selectedBlock.type) &&
                  selectedBlock.content.maxItems === undefined && (
                    <div>
                      <label className="text-[10.5px] font-semibold text-slate-500">Item Limit (maxItems)</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        defaultValue={selectedBlock.type === 'popular_videos' ? 2 : selectedBlock.type === 'gallery_highlights' ? 4 : 3}
                        onChange={(e) => updateBlockContent(selectedBlock.id, 'maxItems', Math.max(1, Number(e.target.value) || 3))}
                        className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent text-xs"
                      />
                    </div>
                  )}
              </div>
            )}

            {selectedBlock && inspectorTab === 'Layout' && (
              <div className="space-y-2.5 text-xs">
                <div className="font-semibold text-[11px]">Device Visibility</div>
                {(
                  [
                    ['visibleDesktop', 'Show on Desktop'],
                    ['visibleTablet', 'Show on Tablet'],
                    ['visibleMobile', 'Show on Mobile'],
                  ] as const
                ).map(([field, lbl]) => (
                  <label key={field} className="flex items-center justify-between">
                    <span>{lbl}</span>
                    <input
                      type="checkbox"
                      disabled={lockLevel === 'content'}
                      checked={selectedBlock[field]}
                      onChange={(e) => updateBlock(selectedBlock.id, { [field]: e.target.checked })}
                    />
                  </label>
                ))}
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Padding Vertical (e.g. 16px)</label>
                  <input
                    type="text"
                    disabled={lockLevel === 'content'}
                    value={selectedBlock.layout.paddingY || ''}
                    onChange={(e) => updateBlock(selectedBlock.id, { layout: { ...selectedBlock.layout, paddingY: e.target.value } })}
                    placeholder="default"
                    className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                  />
                </div>
                {(['hero', 'about_me', 'featured_article', 'custom_section'].includes(selectedBlock.type)) && (
                  <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] space-y-2">
                    <div className="font-semibold text-[11px]">Responsive Image Crop &amp; Focal Point</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['focalPointDesktop', 'Desktop Crop'],
                          ['focalPointTablet', 'Tablet Crop'],
                          ['focalPointMobile', 'Mobile Crop'],
                        ] as const
                      ).map(([field, lbl]) => (
                        <div key={field}>
                          <label className="text-[10px] font-semibold text-slate-500">{lbl}</label>
                          <select
                            disabled={lockLevel === 'content'}
                            value={selectedBlock.style[field] || ''}
                            onChange={(e) => updateBlockStyle(selectedBlock.id, { [field]: e.target.value || undefined })}
                            className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] disabled:opacity-50"
                          >
                            <option value="">Default</option>
                            <option value="center top">Top / Face</option>
                            <option value="center center">Center</option>
                            <option value="center bottom">Bottom</option>
                            <option value="left center">Left Center</option>
                            <option value="right center">Right Center</option>
                          </select>
                        </div>
                      ))}
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500">Image Fit</label>
                        <select
                          disabled={lockLevel === 'content'}
                          value={selectedBlock.style.imageFit || 'cover'}
                          onChange={(e) => updateBlockStyle(selectedBlock.id, { imageFit: e.target.value as 'cover' | 'contain' })}
                          className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] disabled:opacity-50"
                        >
                          <option value="cover">Cover (Fill)</option>
                          <option value="contain">Contain (No Crop)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
                {lockLevel === 'content' && (
                  <p className="text-[10px] text-amber-600">Switch lock level to Design Editing or Advanced Layout to edit layout/styles.</p>
                )}
              </div>
            )}

            {selectedBlock && inspectorTab === 'Style' && (
              <div className="space-y-2.5 text-xs max-h-[540px] overflow-y-auto pr-0.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCopiedStyle(selectedBlock.style)}
                    className="flex-1 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[10.5px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </button>
                  <button
                    type="button"
                    disabled={!copiedStyle || lockLevel === 'content'}
                    onClick={() => copiedStyle && updateBlock(selectedBlock.id, { style: copiedStyle })}
                    className="flex-1 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[10.5px] font-semibold disabled:opacity-40"
                  >
                    Paste
                  </button>
                  <button
                    type="button"
                    disabled={lockLevel === 'content'}
                    onClick={() => updateBlock(selectedBlock.id, { style: {} })}
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[10.5px] disabled:opacity-40"
                    title="Reset Style"
                  >
                    Reset
                  </button>
                </div>

                {lockLevel === 'content' && (
                  <p className="text-[10px] text-amber-600">Select Design Editing above to unlock style tokens.</p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Light Background</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.backgroundColor || ''}
                      placeholder="#FFFFFF"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { backgroundColor: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Dark Background</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.darkBackgroundColor || ''}
                      placeholder="#041F3E"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { darkBackgroundColor: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Light Text Color</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.textColor || ''}
                      placeholder="#0F172A"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { textColor: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Dark Text Color</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.darkTextColor || ''}
                      placeholder="#F8FAFC"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { darkTextColor: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Accent Color</label>
                  <input
                    type="color"
                    disabled={lockLevel === 'content'}
                    value={selectedBlock.style.accentColor || '#0667FD'}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { accentColor: e.target.value })}
                    className="w-full h-8 mt-0.5 rounded border border-[#CBD5E1] disabled:opacity-50"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Font Size</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.fontSize || ''}
                      placeholder="14px"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { fontSize: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Text Align</label>
                    <select
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.textAlign || ''}
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { textAlign: (e.target.value || undefined) as 'left' | 'center' | 'right' | undefined })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D] disabled:opacity-50"
                    >
                      <option value="">Default</option>
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Border Radius</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.borderRadius || ''}
                      placeholder="12px"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { borderRadius: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Border Width</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.borderWidth || ''}
                      placeholder="1px"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { borderWidth: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Padding</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.padding || ''}
                      placeholder="16px"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { padding: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-500">Margin</label>
                    <input
                      type="text"
                      disabled={lockLevel === 'content'}
                      value={selectedBlock.style.margin || ''}
                      placeholder="0px"
                      onChange={(e) => updateBlockStyle(selectedBlock.id, { margin: e.target.value })}
                      className="w-full mt-0.5 px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>
            )}

            {selectedBlock && inspectorTab === 'Advanced' && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="text-[10.5px] font-semibold text-slate-500">Anchor ID</label>
                  <input
                    type="text"
                    disabled={lockLevel !== 'advanced'}
                    value={selectedBlock.advanced.anchorId || ''}
                    onChange={(e) =>
                      updateBlock(selectedBlock.id, { advanced: { ...selectedBlock.advanced, anchorId: e.target.value } })
                    }
                    className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => updateBlock(selectedBlock.id, { locked: !selectedBlock.locked })}
                    className="flex-1 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    {selectedBlock.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    <span>{selectedBlock.locked ? 'Unlock' : 'Lock'}</span>
                  </button>
                  {selectedBlock.type === 'custom_section' && (
                    <button
                      type="button"
                      onClick={() =>
                        mutateDraft((prev) => ({ ...prev, blocks: prev.blocks.filter((b) => b.id !== selectedBlock.id) }))
                      }
                      className="px-2.5 py-1.5 rounded bg-red-50 text-red-600 text-[11px] font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB 2: SECTION MANAGER */}
      {activeTab === 'Section Manager' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-display font-bold text-sm">All Homepage Sections</h2>
            <div className="flex items-center gap-2">
              {confirmReset ? (
                <div className="inline-flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await onReset();
                      setDraft(res);
                      setDirty(false);
                      setConfirmReset(false);
                      setStatusMsg('Layout reset to immutable original template (content preserved)');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                  >
                    Confirm Reset Default
                  </button>
                  <button type="button" onClick={() => setConfirmReset(false)} className="px-2.5 py-1.5 rounded-lg border text-xs">
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default Layout</span>
                </button>
              )}
            </div>
          </div>
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
            {sortedBlocks.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <span className="font-semibold">{b.label}</span>
                  <span className="ml-2 text-[10px] text-slate-400">#{b.order} · ({b.type})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => moveBlock(b.id, -1)} className="p-1 rounded border" title="Move Up">
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => moveBlock(b.id, 1)} className="p-1 rounded border" title="Move Down">
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button type="button" onClick={() => duplicateBlock(b)} className="px-2 py-1 rounded border text-[11px]" title="Duplicate">
                    Duplicate
                  </button>
                  <button type="button" onClick={() => updateBlock(b.id, { visible: !b.visible })} className="px-2 py-1 rounded border text-[11px]">
                    {b.visible ? 'Visible' : 'Hidden'}
                  </button>
                  <button type="button" onClick={() => handleResetSingleBlock(b.id)} className="px-2 py-1 rounded border text-[11px]" title="Reset this section">
                    Reset
                  </button>
                  <button type="button" onClick={() => { setSelectedId(b.id); setActiveTab('Visual Editor'); }} className="px-2.5 py-1 rounded bg-[#155EEF] text-white text-[11px] font-semibold">
                    Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CONTENT SETTINGS */}
      {activeTab === 'Content Settings' && (
        <HomeContentSettingsTab
          blocks={sortedBlocks}
          articles={articles}
          videos={videos}
          albums={albums}
          documents={documents}
          mediaAssets={mediaAssets}
          onUpdateBlockContent={updateBlockContent}
          onResetSection={handleResetSingleBlock}
          onSaveDraft={handleSave}
          onNavigateModule={onNavigateModule}
        />
      )}

      {/* TAB 4: DESIGN & STYLING */}
      {activeTab === 'Design & Styling' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm">Design & Block Style Overrides</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Adjust per-block colors (light & dark), typography, spacing, borders, and opacity</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedBlock?.id || ''}
                onChange={(e) => setSelectedId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#03162D]"
              >
                {sortedBlocks.map((b) => (
                  <option key={b.id} value={b.id}>{b.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => selectedBlock && updateBlock(selectedBlock.id, { style: {} })}
                className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold"
              >
                Reset Block Styles
              </button>
              <button type="button" onClick={handleSave} className="px-3 py-1.5 rounded-lg bg-[#155EEF] text-white font-semibold">
                Save Styles Draft
              </button>
            </div>
          </div>

          {selectedBlock && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              <div>
                <label className="font-semibold text-[11px]">Light Background Color</label>
                <input
                  value={selectedBlock.style.backgroundColor || ''}
                  onChange={(e) => updateBlockStyle(selectedBlock.id, { backgroundColor: e.target.value })}
                  placeholder="#FFFFFF"
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="font-semibold text-[11px]">Dark Background Color</label>
                <input
                  value={selectedBlock.style.darkBackgroundColor || ''}
                  onChange={(e) => updateBlockStyle(selectedBlock.id, { darkBackgroundColor: e.target.value })}
                  placeholder="#041F3E"
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="font-semibold text-[11px]">Light Text Color</label>
                <input
                  value={selectedBlock.style.textColor || ''}
                  onChange={(e) => updateBlockStyle(selectedBlock.id, { textColor: e.target.value })}
                  placeholder="#0F172A"
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="font-semibold text-[11px]">Dark Text Color</label>
                <input
                  value={selectedBlock.style.darkTextColor || ''}
                  onChange={(e) => updateBlockStyle(selectedBlock.id, { darkTextColor: e.target.value })}
                  placeholder="#F8FAFC"
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="font-semibold text-[11px]">Font Family</label>
                <input
                  value={selectedBlock.style.fontFamily || ''}
                  onChange={(e) => updateBlockStyle(selectedBlock.id, { fontFamily: e.target.value })}
                  placeholder="Plus Jakarta Sans, sans-serif"
                  className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                />
              </div>
              <div>
                <label className="font-semibold text-[11px]">Font Size & Weight</label>
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  <input
                    value={selectedBlock.style.fontSize || ''}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { fontSize: e.target.value })}
                    placeholder="14px"
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                  <input
                    value={selectedBlock.style.fontWeight || ''}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { fontWeight: e.target.value })}
                    placeholder="600"
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold text-[11px]">Border Radius & Border</label>
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  <input
                    value={selectedBlock.style.borderRadius || ''}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { borderRadius: e.target.value })}
                    placeholder="12px"
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                  <input
                    value={selectedBlock.style.borderColor || ''}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { borderColor: e.target.value, borderWidth: selectedBlock.style.borderWidth || '1px' })}
                    placeholder="#E2E8F0"
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold text-[11px]">Padding & Opacity</label>
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  <input
                    value={selectedBlock.style.padding || ''}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { padding: e.target.value })}
                    placeholder="16px"
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                  <input
                    value={selectedBlock.style.opacity || ''}
                    onChange={(e) => updateBlockStyle(selectedBlock.id, { opacity: e.target.value })}
                    placeholder="1"
                    className="px-2 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: RESPONSIVE SETTINGS */}
      {activeTab === 'Responsive Settings' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm">Responsive Visibility Matrix</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Control section visibility individually across Desktop, Tablet, and Mobile viewports</p>
            </div>
            <div className="flex items-center gap-2">
              {(['desktop', 'tablet', 'mobile'] as const).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => {
                    setViewportMode(vp);
                    setActiveTab('Visual Editor');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold capitalize hover:border-[#155EEF]"
                >
                  Preview {vp}
                </button>
              ))}
              <button type="button" onClick={handleSave} className="px-3 py-1.5 rounded-lg bg-[#155EEF] text-white font-semibold">
                Save Matrix
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-slate-400 border-b border-[#E2E8F0] dark:border-[#123661]">
                  <th className="py-2">Section</th>
                  <th className="py-2 text-center">Desktop</th>
                  <th className="py-2 text-center">Tablet</th>
                  <th className="py-2 text-center">Mobile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0F2F57]">
                {sortedBlocks.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 font-medium">{b.label}</td>
                    <td className="py-2 text-center">
                      <input type="checkbox" checked={b.visibleDesktop} onChange={(e) => updateBlock(b.id, { visibleDesktop: e.target.checked })} />
                    </td>
                    <td className="py-2 text-center">
                      <input type="checkbox" checked={b.visibleTablet} onChange={(e) => updateBlock(b.id, { visibleTablet: e.target.checked })} />
                    </td>
                    <td className="py-2 text-center">
                      <input type="checkbox" checked={b.visibleMobile} onChange={(e) => updateBlock(b.id, { visibleMobile: e.target.checked })} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: HOMEPAGE SEO */}
      {activeTab === 'Homepage SEO' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 max-w-2xl space-y-3 text-xs">
          <h2 className="font-display font-bold text-sm">Homepage SEO & OpenGraph</h2>
          <div>
            <label className="font-semibold">SEO Title</label>
            <input
              type="text"
              value={draft.seo.title}
              onChange={(e) => mutateDraft((p) => ({ ...p, seo: { ...p.seo, title: e.target.value } }))}
              className="w-full mt-1 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
            />
          </div>
          <div>
            <label className="font-semibold">Meta Description</label>
            <textarea
              rows={3}
              value={draft.seo.description}
              onChange={(e) => mutateDraft((p) => ({ ...p, seo: { ...p.seo, description: e.target.value } }))}
              className="w-full mt-1 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
            />
          </div>
          <div>
            <label className="font-semibold">Canonical URL</label>
            <input
              type="text"
              value={draft.seo.canonical}
              onChange={(e) => mutateDraft((p) => ({ ...p, seo: { ...p.seo, canonical: e.target.value } }))}
              className="w-full mt-1 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
            />
          </div>
          <button type="button" onClick={handleSave} className="px-4 py-2 rounded-lg bg-[#155EEF] text-white font-semibold">
            Save SEO Draft
          </button>
        </div>
      )}

      {/* TAB 7: REVISION HISTORY */}
      {activeTab === 'Revision History' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-sm flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#155EEF]" />
                <span>Revision History & Scheduled Publishing (Asia/Kathmandu)</span>
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSchedule(scheduleInput, draft);
                  setStatusMsg(`Scheduled homepage publication for ${scheduleInput}`);
                }}
                className="px-3 py-1.5 rounded-lg bg-purple-600 text-white font-semibold inline-flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Schedule</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-[#123661]">
            {revisions.map((rev) => (
              <div key={rev.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-bold">Version {rev.versionNumber}</span>
                  <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0A2547] text-[10px] font-semibold uppercase">
                    {rev.status}
                  </span>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {rev.editorName} · {rev.note || 'Saved revision'} · {rev.publishedAt || rev.scheduledAt || rev.createdAt}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const rolled = await onRollback(rev.id);
                    setDraft(rolled);
                    setStatusMsg(`Restored v${rev.versionNumber} into working draft`);
                    setActiveTab('Visual Editor');
                  }}
                  className="px-3 py-1.5 rounded border border-[#CBD5E1] dark:border-[#183E6B] font-semibold hover:border-[#155EEF]"
                >
                  Rollback as Draft
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 8: PAGE SETTINGS */}
      {activeTab === 'Page Settings' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 max-w-2xl space-y-4 text-xs">
          <h2 className="font-display font-bold text-sm">Homepage Workflow & Reset Controls</h2>
          <div>
            <label className="font-semibold">Draft / Publish Version Note</label>
            <input
              type="text"
              value={publishNote}
              onChange={(e) => setPublishNote(e.target.value)}
              placeholder="Describe layout or copy edits..."
              className="w-full mt-1 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
            />
          </div>
          <div>
            <label className="font-semibold">Scheduled Publication Time (ISO +05:45)</label>
            <div className="flex gap-2 mt-1">
              <input
                type="text"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent font-mono"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSchedule(scheduleInput, draft);
                  setStatusMsg(`Scheduled homepage publication for ${scheduleInput}`);
                }}
                className="px-3.5 py-2 rounded-lg bg-purple-600 text-white font-semibold"
              >
                Schedule Draft
              </button>
            </div>
          </div>
          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `homepage-layout-v${draft.versionNumber}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Export Layout JSON
            </button>

            {confirmReset ? (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onReset();
                    setDraft(res);
                    setDirty(false);
                    setConfirmReset(false);
                    setStatusMsg('Layout reset to original reference structure.');
                  }}
                  className="px-3 py-2 rounded-lg bg-red-600 text-white font-semibold"
                >
                  Confirm Full Template Reset
                </button>
                <button type="button" onClick={() => setConfirmReset(false)} className="px-3 py-2 rounded-lg border">
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 text-red-600 font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset to Original Template
              </button>
            )}
          </div>
        </div>
      )}
      {/* TAB: HOMEPAGE ADS */}
      {activeTab === 'Homepage Ads' && (
        <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm text-[#0F172A] dark:text-white">Homepage Advertisement Sections</h2>
              <p className="text-xs text-slate-500">Toggle Homepage ad blocks here or configure creatives & AdSense slots inside Advertisement Manager.</p>
            </div>
            {onNavigateModule && (
              <button
                type="button"
                onClick={() => onNavigateModule('ads', { fromHomeManager: true })}
                className="px-3 py-1.5 rounded-lg bg-[#155EEF] text-white text-xs font-semibold"
              >
                Open Advertisement Manager →
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            {draft.blocks
              .filter((b) => b.type === 'ad_header' || b.type === 'ad_content' || b.type === 'ad_footer')
              .map((blk) => (
                <div key={blk.id} className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2 text-xs">
                  <div className="font-bold">{blk.label}</div>
                  <div className="text-[11px] text-slate-500">Block Order #{blk.order} · {blk.visible ? 'Visible on Homepage' : 'Hidden'}</div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => updateBlock(blk.id, { visible: !blk.visible })}
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        blk.visible ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {blk.visible ? 'Visible' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(blk.id);
                        setActiveTab('Visual Editor');
                      }}
                      className="text-[#155EEF] font-semibold hover:underline"
                    >
                      Inspect in Visual Editor
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 9: TEMPLATES & IMPORT */}
      {activeTab === 'Templates & Import' && (
        <HomeTemplatesImportTab
          client={client}
          draft={draft}
          published={published}
          onApplyDraftLayout={(nextDoc) => {
            setDraft(nextDoc);
            setDirty(false);
          }}
          onNavigateModule={onNavigateModule}
          onRefreshAll={onRefreshAll}
          onStatusMessage={(msg) => setStatusMsg(msg)}
        />
      )}

      {/* COMPARE DRAFT & LIVE MODAL */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4" onClick={() => setCompareOpen(false)}>
          <div
            className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-[#041F3E] rounded-2xl border border-[#E2E8F0] dark:border-[#123661] shadow-2xl flex flex-col overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-sm">Compare Working Draft vs Published Live (v{published.versionNumber})</h3>
                <p className="text-[11px] text-slate-500">
                  {changedDiffItems.length === 0
                    ? 'Working draft matches the published live homepage.'
                    : `${changedDiffItems.length} section${changedDiffItems.length === 1 ? '' : 's'} differ from live website`}
                </p>
              </div>
              <button type="button" aria-label="Close compare modal" onClick={() => setCompareOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#123661]">
              {draftDiffItems.map((item) => (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{item.label}</div>
                    <div className="text-[11px] text-slate-500">
                      {item.details.length > 0 ? item.details.join(' · ') : 'Identical to live version'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                      item.change === 'added'
                        ? 'bg-emerald-100 text-emerald-700'
                        : item.change === 'removed'
                          ? 'bg-red-100 text-red-700'
                          : item.change === 'modified'
                            ? 'bg-blue-100 text-[#155EEF]'
                            : 'bg-slate-100 dark:bg-[#0A2547] text-slate-500'
                    }`}
                  >
                    {item.change}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PRE-PUBLISH CONFIRMATION SUMMARY MODAL */}
      {publishModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4" onClick={() => setPublishModalOpen(false)}>
          <div
            className="w-full max-w-lg bg-white dark:bg-[#041F3E] rounded-2xl border border-[#E2E8F0] dark:border-[#123661] shadow-2xl p-5 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base">Confirm Homepage Publish</h3>
                <p className="text-[11px] text-slate-500">
                  Review your changes before updating the live website (currently v{published.versionNumber}).
                </p>
              </div>
              <button type="button" aria-label="Close publish confirmation" onClick={() => setPublishModalOpen(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#0A2547]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                <div className="font-display font-bold text-sm">{activeSections} / {totalSections}</div>
                <div className="text-[10px] text-slate-500">Active Sections</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                <div className="font-display font-bold text-sm">{hiddenSections}</div>
                <div className="text-[10px] text-slate-500">Hidden Sections</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#02162E] border border-[#E2E8F0] dark:border-[#123661]">
                <div className="font-display font-bold text-sm">{changedDiffItems.length}</div>
                <div className="text-[10px] text-slate-500">Changed vs Live</div>
              </div>
            </div>

            {changedDiffItems.length > 0 && (
              <div className="max-h-36 overflow-y-auto p-3 rounded-xl bg-blue-50/70 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B] space-y-1">
                {changedDiffItems.map((c) => (
                  <div key={c.id} className="text-[11px]">
                    <strong>{c.label}:</strong> {c.details.join(', ')}
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="font-semibold text-[11px]">Version Release Note</label>
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] bg-transparent"
                placeholder="Describe this homepage update..."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#123661]">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#183E6B] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-bold disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{publishing ? 'Publishing...' : 'Confirm & Publish Live'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

