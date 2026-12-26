import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Languages,
  Layers,
  LayoutTemplate,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Palette,
  Redo2,
  Save,
  Settings,
  Smartphone,
  Sparkles,
  Tablet,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AdminModuleKey } from '../../shared/types';
import {
  DESIGNER_PAGES,
  moveArrayItem,
  pushHistory,
  redoHistory,
  undoHistory,
  type DesignerPageDefinition,
  type HistoryState,
} from '../../shared/cmsNav';
import { DEFAULT_V2_SITE_CONFIG, mergeV2SiteConfig } from '../../shared/v2Defaults';
import type { V2HomeSectionConfig, V2ImageFraming, V2SiteConfig } from '../../shared/v2Types';
import { createV2AdminClient } from '../v2Api';
import { VisualImageField } from './VisualImageField';
import { isWebsiteSectionTab, WebsiteSectionSplitEditor } from './WebsiteSectionSplitEditor';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_HELPER_CLS,
  CMS_INPUT_CLS,
  CMS_LABEL_CLS,
  CmsCard,
  CmsPageHeader,
} from '../components/admin/CmsUi';

type InspectorTab = 'content' | 'media' | 'appearance' | 'visibility';
type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
type MobileEditorPane = 'sections' | 'preview' | 'settings';

interface EditorSectionItem {
  id: string;
  label: string;
  kind: 'background' | 'header' | 'portrait' | 'content' | 'cta' | 'info' | 'home_section' | 'about_section';
  visible: boolean;
  homeSectionId?: string;
}

const BANNER_META: Record<string, { label: string; whereUsed: string; recommended: string; ratio: string }> = {
  homepageHero: { label: 'Main Hero / Articles Banner', whereUsed: 'Homepage hero backdrop and Articles header', recommended: '1920 × 1080 px', ratio: '16:9' },
  literatureBanner: { label: 'Nepali Literature Banner', whereUsed: 'Top banner of Nepali Literature page', recommended: '1920 × 640 px', ratio: '3:1' },
  travelBanner: { label: 'Travel Diaries Banner', whereUsed: 'Top banner of Travel Diaries page', recommended: '1920 × 640 px', ratio: '3:1' },
  photographyBanner: { label: 'Photography Banner', whereUsed: 'Top banner of Photography gallery', recommended: '1920 × 640 px', ratio: '3:1' },
  videosBanner: { label: 'Videos Banner', whereUsed: 'Top banner of Videos cinema page', recommended: '1920 × 640 px', ratio: '3:1' },
  resourcesBanner: { label: 'Learning Resources Banner', whereUsed: 'Top banner of Learning Resources page', recommended: '1920 × 640 px', ratio: '3:1' },
  downloadsBanner: { label: 'Download Centre Banner', whereUsed: 'Top banner of Download Centre page', recommended: '1920 × 640 px', ratio: '3:1' },
  socialBanner: { label: 'Social Wall Banner', whereUsed: 'Top banner of Social Wall page', recommended: '1920 × 640 px', ratio: '3:1' },
  contactBanner: { label: 'Contact & Guestbook Banner', whereUsed: 'Top banner of Contact page', recommended: '1920 × 640 px', ratio: '3:1' },
  lifeLatelyBanner: { label: 'Life Lately Banner', whereUsed: 'Top banner of Life Lately page', recommended: '1920 × 640 px', ratio: '3:1' },
};

function formatShortDate(iso?: string | null): string {
  if (!iso) return 'Not modified recently';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Saved';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getBannerImage(config: V2SiteConfig, page: DesignerPageDefinition): string {
  if (page.editorKind === 'welcome') return config.welcome.backgroundImage || config.assets.welcomeBackdrop;
  if (page.editorKind === 'about') return config.about.bannerImage;
  if (page.editorKind === 'home') return config.assets.homepageHero;
  if (page.bannerAssetKey) return config.assets[page.bannerAssetKey] || '';
  return config.assets.homepageHero;
}

function PageMiniaturePreview({ page, config }: { page: DesignerPageDefinition; config: V2SiteConfig }) {
  const banner = getBannerImage(config, page);
  const visible = config.pageVisibility?.[page.id] !== false;
  const accent = config.accentColor || '#FF7000';

  if (page.previewLayout === 'welcome') {
    return (
      <div className="relative h-36 rounded-xl overflow-hidden bg-[#081B32] border border-[#E4E7EC] dark:border-[#1E3552]">
        {banner && <img src={banner} alt={page.name} className="absolute inset-0 w-full h-full object-cover opacity-55" />}
        <div className="absolute inset-0 bg-gradient-to-r from-[#081B32]/90 via-[#081B32]/60 to-transparent" />
        <div className="relative h-full p-3.5 flex items-center justify-between gap-3">
          <div className="space-y-1.5 max-w-[65%]">
            <div className="w-10 h-1 rounded-full" style={{ backgroundColor: accent }} />
            <div className="h-3 w-28 rounded bg-white/90" />
            <div className="h-2 w-24 rounded bg-white/55" />
            <div className="h-4 w-16 rounded mt-2" style={{ backgroundColor: accent }} />
          </div>
          {config.welcome.portraitImage && (
            <img
              src={config.welcome.portraitImage}
              alt="Portrait"
              className="w-14 h-20 rounded-lg object-cover border border-white/30 shrink-0"
            />
          )}
        </div>
        {!visible && (
          <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-white text-[14px] font-semibold">
            Hidden
          </div>
        )}
      </div>
    );
  }

  if (page.previewLayout === 'home') {
    return (
      <div className="relative h-36 rounded-xl overflow-hidden bg-[#FCFBF9] border border-[#E4E7EC] dark:border-[#1E3552] flex flex-col">
        <div className="relative h-16 bg-[#081B32] overflow-hidden shrink-0">
          {banner && <img src={banner} alt={page.name} className="absolute inset-0 w-full h-full object-cover opacity-60" />}
          <div className="absolute inset-0 bg-[#081B32]/45 p-2.5 flex flex-col justify-end">
            <div className="h-2.5 w-24 rounded bg-white/95" />
            <div className="h-1.5 w-16 rounded mt-1" style={{ backgroundColor: accent }} />
          </div>
        </div>
        <div className="p-2.5 grid grid-cols-3 gap-1.5 flex-1">
          <div className="rounded bg-[#E4E7EC] h-full" />
          <div className="rounded bg-[#E4E7EC] h-full" />
          <div className="rounded bg-[#E4E7EC] h-full" />
        </div>
      </div>
    );
  }

  if (page.previewLayout === 'video') {
    return (
      <div className="relative h-36 rounded-xl overflow-hidden bg-[#061224] border border-[#E4E7EC] dark:border-[#1E3552] p-2.5 flex flex-col gap-2">
        <div className="relative flex-1 rounded-lg overflow-hidden bg-[#0E223D]">
          {banner && <img src={banner} alt={page.name} className="absolute inset-0 w-full h-full object-cover opacity-55" />}
          <div className="relative h-full flex items-center justify-center">
            <span className="w-8 h-8 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: accent }}>
              ▶
            </span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5 h-7">
          <div className="rounded bg-white/15" />
          <div className="rounded bg-white/15" />
          <div className="rounded bg-white/15" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-36 rounded-xl overflow-hidden bg-[#FCFBF9] border border-[#E4E7EC] dark:border-[#1E3552] flex flex-col">
      <div className="relative h-14 bg-[#081B32] overflow-hidden shrink-0">
        {banner && <img src={banner} alt={page.name} className="absolute inset-0 w-full h-full object-cover opacity-65" />}
        <div className="absolute inset-0 bg-[#081B32]/40 px-3 py-2 flex items-end justify-between">
          <div className="h-2.5 w-24 rounded bg-white/95" />
          <div className="w-6 h-1 rounded-full" style={{ backgroundColor: accent }} />
        </div>
      </div>
      <div className="p-2.5 flex-1">
        {page.previewLayout === 'about' || page.previewLayout === 'split' ? (
          <div className="grid grid-cols-12 gap-2 h-full">
            <div className="col-span-5 rounded-md bg-[#E4E7EC] overflow-hidden">
              {page.previewLayout === 'about' && config.about.profileImage && (
                <img src={config.about.profileImage} alt="About portrait" className="w-full h-full object-cover" />
              )}
            </div>
            <div className="col-span-7 flex flex-col gap-1.5 justify-center">
              <div className="h-2 w-full rounded bg-[#D0D5DD]" />
              <div className="h-2 w-4/5 rounded bg-[#E4E7EC]" />
              <div className="h-2 w-3/5 rounded bg-[#E4E7EC]" />
            </div>
          </div>
        ) : page.previewLayout === 'reader' ? (
          <div className="max-w-[80%] mx-auto space-y-1.5 pt-1">
            <div className="h-2.5 w-3/4 mx-auto rounded bg-[#CBD5E1]" />
            <div className="h-1.5 w-full rounded bg-[#E4E7EC]" />
            <div className="h-1.5 w-full rounded bg-[#E4E7EC]" />
            <div className="h-1.5 w-2/3 rounded bg-[#E4E7EC]" />
          </div>
        ) : (page.previewLayout as string) === 'split' ? (
          <div className="grid grid-cols-12 gap-2 h-full">
            <div className="col-span-7 rounded-md bg-[#DBEAFE] border border-[#BFDBFE] flex items-center justify-center">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: accent }} />
            </div>
            <div className="col-span-5 space-y-1.5">
              <div className="h-6 rounded bg-[#E4E7EC]" />
              <div className="h-6 rounded bg-[#E4E7EC]" />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 h-full">
            <div className="rounded bg-[#E4E7EC]" />
            <div className="rounded bg-[#E4E7EC]" />
            <div className="rounded bg-[#E4E7EC]" />
            <div className="rounded bg-[#E4E7EC]" />
          </div>
        )}
      </div>
      {!visible && (
        <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center text-white text-[14px] font-semibold">
          Hidden
        </div>
      )}
    </div>
  );
}

export function WebsiteDesignerPage({
  previewDemo,
  token,
  activeTab,
  onTabChange,
  onNavigateModule,
  onOpenPreview,
  onDataChanged,
}: {
  previewDemo: boolean;
  token?: string | null;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onNavigateModule: (mod: AdminModuleKey, opts?: { tab?: string }) => void;
  onOpenPreview: () => void;
  onDataChanged: () => Promise<void> | void;
}) {
  const api = useMemo(() => createV2AdminClient({ previewDemo, token }), [previewDemo, token]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [lastSavedSnapshot, setLastSavedSnapshot] = useState<string>('');
  const [history, setHistory] = useState<HistoryState<V2SiteConfig> | null>(null);
  const [liveSnapshot, setLiveSnapshot] = useState<V2SiteConfig | null>(null);

  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string>('header');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('content');
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
  const [zoom, setZoom] = useState<number>(100);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [mobilePane, setMobilePane] = useState<MobileEditorPane>('preview');
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => setBanner((b) => (b?.text === text ? null : b)), 4500);
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSiteConfig();
      const mergedDraft = mergeV2SiteConfig(res.draftConfig || res.liveConfig);
      const mergedLive = mergeV2SiteConfig(res.liveConfig);
      setHistory({ past: [], present: mergedDraft, future: [] });
      setLiveSnapshot(mergedLive);
      setLastSavedSnapshot(JSON.stringify(mergedDraft));
    } catch (err) {
      flash('err', (err as Error).message || 'Could not load website designer configuration.');
    } finally {
      setLoading(false);
    }
  }, [api, flash]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const draft = history?.present || null;
  const isDirty = Boolean(draft && JSON.stringify(draft) !== lastSavedSnapshot);

  // Warn before closing tab with unsaved design changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const updateDraft = useCallback((updater: (prev: V2SiteConfig) => V2SiteConfig) => {
    setHistory((prev) => {
      if (!prev) return prev;
      const next = updater(prev.present);
      return pushHistory(prev, next);
    });
  }, []);

  const selectedPage = useMemo(
    () => DESIGNER_PAGES.find((p) => p.id === selectedPageId) || null,
    [selectedPageId]
  );

  const sectionsForPage = useMemo((): EditorSectionItem[] => {
    if (!selectedPage || !draft) return [];
    if (selectedPage.editorKind === 'welcome') {
      return [
        { id: 'background', label: 'Background & Overlay', kind: 'background', visible: true },
        { id: 'header', label: 'Eyebrow, Headline & Quote', kind: 'header', visible: true },
        { id: 'portrait', label: 'Portrait & Signature', kind: 'portrait', visible: draft.welcome.showSignature },
        { id: 'cta', label: 'Enter Button & Language', kind: 'cta', visible: true },
        { id: 'info', label: 'Clock, Nepali Date & Weather', kind: 'info', visible: draft.welcome.showClock || draft.welcome.showBsDate || draft.welcome.showWeather },
      ];
    }
    if (selectedPage.editorKind === 'home') {
      const sorted = [...(draft.homeSections || [])].sort((a, b) => a.order - b.order);
      return sorted.map((s) => ({
        id: s.id,
        label: s.label,
        kind: 'home_section',
        visible: s.visible,
        homeSectionId: s.id,
      }));
    }
    if (selectedPage.editorKind === 'about') {
      return [
        { id: 'background', label: 'About Banner', kind: 'background', visible: true },
        { id: 'header', label: 'Heading & Biography', kind: 'header', visible: true },
        { id: 'portrait', label: 'Profile & Supporting Photos', kind: 'portrait', visible: true },
        { id: 'about_section', label: 'CV & Valley Strip', kind: 'about_section', visible: true },
      ];
    }
    return [
      { id: 'background', label: 'Page Header Banner', kind: 'background', visible: true },
      { id: 'header', label: 'Page Visibility & Identity', kind: 'header', visible: draft.pageVisibility?.[selectedPage.id] !== false },
    ];
  }, [selectedPage, draft]);

  const handleReorderHomeSection = (fromIdx: number, toIdx: number) => {
    if (!draft) return;
    const sorted = [...draft.homeSections].sort((a, b) => a.order - b.order);
    const reordered = moveArrayItem(sorted, fromIdx, toIdx).map((sec, idx) => ({
      ...sec,
      order: idx + 1,
    }));
    updateDraft((prev) => ({
      ...prev,
      homeSections: reordered,
      pageUpdatedAt: { ...(prev.pageUpdatedAt || {}), homepage: new Date().toISOString() },
    }));
  };

  const handleToggleSectionVisible = (sec: EditorSectionItem) => {
    if (!draft || !selectedPage) return;
    if (sec.kind === 'home_section' && sec.homeSectionId) {
      updateDraft((prev) => ({
        ...prev,
        homeSections: prev.homeSections.map((h) => (h.id === sec.homeSectionId ? { ...h, visible: !h.visible } : h)),
        pageUpdatedAt: { ...(prev.pageUpdatedAt || {}), homepage: new Date().toISOString() },
      }));
      return;
    }
    if (selectedPage.editorKind === 'welcome') {
      if (sec.id === 'portrait') {
        updateDraft((p) => ({ ...p, welcome: { ...p.welcome, showSignature: !p.welcome.showSignature } }));
      } else if (sec.id === 'info') {
        const nextShow = !(draft.welcome.showClock || draft.welcome.showBsDate || draft.welcome.showWeather);
        updateDraft((p) => ({
          ...p,
          welcome: { ...p.welcome, showClock: nextShow, showBsDate: nextShow, showWeather: nextShow },
        }));
      }
      return;
    }
    if (sec.id === 'header' && selectedPage.hasVisibilityToggle) {
      const currentlyVisible = draft.pageVisibility?.[selectedPage.id] !== false;
      updateDraft((p) => ({
        ...p,
        pageVisibility: { ...(p.pageVisibility || {}), [selectedPage.id]: !currentlyVisible },
      }));
    }
  };

  const handleToggleCardVisibility = async (page: DesignerPageDefinition) => {
    if (!draft) return;
    const currentlyVisible = draft.pageVisibility?.[page.id] !== false;
    const nextConfig: V2SiteConfig = {
      ...draft,
      pageVisibility: { ...(draft.pageVisibility || {}), [page.id]: !currentlyVisible },
      pageUpdatedAt: { ...(draft.pageUpdatedAt || {}), [page.id]: new Date().toISOString() },
    };
    setHistory((prev) => (prev ? pushHistory(prev, nextConfig) : prev));
    try {
      await api.saveSiteDraft(nextConfig, `Toggled visibility for ${page.name}`);
      setLastSavedSnapshot(JSON.stringify(nextConfig));
      flash('ok', `${page.name} is now ${!currentlyVisible ? 'visible' : 'hidden'} in draft. Click Publish when ready.`);
    } catch (err) {
      flash('err', (err as Error).message || 'Could not save visibility change.');
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const stamped: V2SiteConfig = selectedPage
        ? { ...draft, pageUpdatedAt: { ...(draft.pageUpdatedAt || {}), [selectedPage.id]: new Date().toISOString() } }
        : draft;
      await api.saveSiteDraft(stamped, selectedPage ? `Visual Designer draft: ${selectedPage.name}` : 'Website Designer draft');
      setHistory((prev) => (prev ? { ...prev, present: stamped } : prev));
      setLastSavedSnapshot(JSON.stringify(stamped));
      flash('ok', 'Draft saved. Your live website is unchanged until you publish.');
    } catch (err) {
      flash('err', (err as Error).message || 'Failed to save draft.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!draft) return;
    setPublishing(true);
    try {
      const stamped: V2SiteConfig = selectedPage
        ? { ...draft, pageUpdatedAt: { ...(draft.pageUpdatedAt || {}), [selectedPage.id]: new Date().toISOString() } }
        : draft;
      const res = await api.publishSiteConfig(stamped, selectedPage ? `Published ${selectedPage.name} design` : 'Published Website Designer updates');
      const mergedLive = mergeV2SiteConfig(res.liveConfig);
      setHistory({ past: [], present: mergedLive, future: [] });
      setLiveSnapshot(mergedLive);
      setLastSavedSnapshot(JSON.stringify(mergedLive));
      await onDataChanged();
      flash('ok', 'Published live to your website.');
    } catch (err) {
      flash('err', (err as Error).message || 'Failed to publish changes.');
    } finally {
      setPublishing(false);
    }
  };

  const updateFraming = (slotKey: string, next: V2ImageFraming) => {
    updateDraft((prev) => ({
      ...prev,
      imageFraming: { ...(prev.imageFraming || {}), [slotKey]: next },
    }));
  };

  if (loading || !draft) {
    return (
      <div className="p-12 text-center text-[15px] text-[#475467] dark:text-slate-300 flex flex-col items-center gap-3">
        <div className="w-7 h-7 border-2 border-[#FF7000] border-t-transparent rounded-full animate-spin" />
        <span>Loading Website Designer...</span>
      </div>
    );
  }

  // Dedicated 50/50 split editor for Website subpages (Header & Menu, Sidebars, Contact, Footer, Legal)
  if (!selectedPage && isWebsiteSectionTab(activeTab)) {
    return (
      <WebsiteSectionSplitEditor
        sectionTab={activeTab}
        draft={draft}
        isDirty={isDirty}
        canUndo={Boolean(history && history.past.length > 0)}
        canRedo={Boolean(history && history.future.length > 0)}
        saving={saving}
        publishing={publishing}
        banner={banner}
        api={api}
        flash={flash}
        onUndo={() => setHistory((h) => (h ? undoHistory(h) : h))}
        onRedo={() => setHistory((h) => (h ? redoHistory(h) : h))}
        onBackToOverview={() => onTabChange?.('overview')}
        onUpdateDraft={updateDraft}
        onSaveDraft={handleSaveDraft}
        onPublish={handlePublish}
        onOpenPreview={onOpenPreview}
        onNavigateModule={onNavigateModule}
      />
    );
  }

  // ==========================================================
  // FULL-SCREEN 3-PANEL VISUAL PAGE EDITOR
  // ==========================================================
  if (selectedPage) {
    const previewWidthClass =
      previewDevice === 'desktop'
        ? 'w-full max-w-[1040px]'
        : previewDevice === 'tablet'
          ? 'w-[768px] max-w-full'
          : 'w-[390px] max-w-full';

    const bannerKey = selectedPage.bannerAssetKey || 'homepageHero';
    const bannerMeta = BANNER_META[bannerKey] || BANNER_META.homepageHero;
    const isPageVisible = draft.pageVisibility?.[selectedPage.id] !== false;
    const sortedHomeSections: V2HomeSectionConfig[] = [...(draft.homeSections || [])].sort((a, b) => a.order - b.order);

    const activeRing = (secId: string) =>
      selectedSectionId === secId
        ? 'ring-2 ring-[#FF7000] ring-offset-2 ring-offset-white dark:ring-offset-[#0D223B]'
        : 'hover:ring-2 hover:ring-[#FF7000]/45';

    const selectSection = (secId: string, preferredTab?: InspectorTab) => {
      setSelectedSectionId(secId);
      if (preferredTab) setInspectorTab(preferredTab);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobilePane('settings');
    };

    const renderSectionTree = () => (
      <div className="flex flex-col h-full">
        <div className="px-3.5 py-2.5 border-b border-[#E5E9EE] dark:border-[#1E3552] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#FF7000]" />
            <h2 className="text-[14px] font-semibold text-[#1F2328] dark:text-white">Sections</h2>
          </div>
          {selectedPage.editorKind === 'home' && (
            <span className="text-[12px] text-[#59636E] dark:text-slate-400">Drag or reorder</span>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {sectionsForPage.map((sec, idx) => {
            const isSelected = selectedSectionId === sec.id;
            const canReorder = selectedPage.editorKind === 'home';
            return (
              <div
                key={sec.id}
                draggable={canReorder}
                onDragStart={() => canReorder && setDraggedIdx(idx)}
                onDragOver={(e) => canReorder && e.preventDefault()}
                onDrop={() => {
                  if (canReorder && draggedIdx !== null && draggedIdx !== idx) {
                    handleReorderHomeSection(draggedIdx, idx);
                  }
                  setDraggedIdx(null);
                }}
                className={`rounded-lg border px-2.5 py-2 flex items-center gap-1.5 transition-colors ${
                  isSelected
                    ? 'border-[#FF7000] bg-[#FFF4EB] dark:bg-[#FF7000]/15'
                    : 'border-[#D1D9E0]/80 dark:border-[#1E3552] bg-white dark:bg-[#0A203B] hover:border-[#FF7000]/60'
                }`}
              >
                {canReorder && (
                  <GripVertical className="w-3.5 h-3.5 text-[#6E7781] shrink-0 cursor-grab" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => selectSection(sec.id)}
                  className="flex-1 text-left min-w-0 py-0.5 cursor-pointer"
                >
                  <span className={`block text-[13px] font-medium truncate ${sec.visible ? 'text-[#1F2328] dark:text-white' : 'text-[#6E7781] line-through'}`}>
                    {sec.label}
                  </span>
                  <span className="block text-[12px] text-[#59636E] dark:text-slate-400">
                    {sec.visible ? 'Visible' : 'Hidden'}
                  </span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  {canReorder && (
                    <>
                      <button
                        type="button"
                        aria-label={`Move ${sec.label} up`}
                        disabled={idx === 0}
                        onClick={() => handleReorderHomeSection(idx, idx - 1)}
                        className="w-7 h-7 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-300 hover:border-[#FF7000] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${sec.label} down`}
                        disabled={idx === sectionsForPage.length - 1}
                        onClick={() => handleReorderHomeSection(idx, idx + 1)}
                        className="w-7 h-7 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-300 hover:border-[#FF7000] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {(canReorder || sec.id === 'portrait' || sec.id === 'info' || (sec.id === 'header' && selectedPage.hasVisibilityToggle)) && (
                    <button
                      type="button"
                      aria-label={sec.visible ? `Hide ${sec.label}` : `Show ${sec.label}`}
                      onClick={() => handleToggleSectionVisible(sec)}
                      className="w-7 h-7 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-300 hover:border-[#FF7000] cursor-pointer"
                    >
                      {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {selectedPage.openModule && (
          <div className="p-2.5 border-t border-[#E5E9EE] dark:border-[#1E3552]">
            <button
              type="button"
              onClick={() => onNavigateModule(selectedPage.openModule!)}
              className={`${CMS_BTN_SECONDARY} w-full`}
            >
              <span>Manage Page Items</span>
            </button>
          </div>
        )}
      </div>
    );

    const renderLiveCanvas = () => {
      const framing = draft.imageFraming?.[selectedPage.editorKind === 'welcome' ? 'welcomeBackground' : bannerKey];
      const objectPosition = `${framing?.focalX ?? 50}% ${framing?.focalY ?? 50}%`;
      const overlayOp = framing?.overlayOpacity ?? draft.welcome.overlayOpacity ?? 0.55;
      const overlayClr = framing?.overlayColor || draft.welcome.overlayColor || '#081B32';

      if (selectedPage.editorKind === 'welcome') {
        return (
          <div
            className={`relative w-full min-h-[540px] rounded-2xl overflow-hidden shadow-xl bg-[#081B32] text-white cursor-pointer transition-all ${activeRing('background')}`}
            onClick={() => selectSection('background', 'media')}
          >
            {draft.welcome.backgroundImage && (
              <img
                src={previewDevice === 'mobile' && draft.welcome.mobileBackgroundImage ? draft.welcome.mobileBackgroundImage : draft.welcome.backgroundImage}
                alt="Welcome background"
                className="absolute inset-0 w-full h-full object-cover"
                style={{
                  objectPosition,
                  transform: `scale(${framing?.zoom ?? 1})`,
                  filter: `brightness(${framing?.brightness ?? 100}%)`,
                }}
              />
            )}
            <div className="absolute inset-0" style={{ backgroundColor: overlayClr, opacity: overlayOp }} />
            <div
              className={`relative z-10 p-6 sm:p-10 min-h-[540px] flex ${
                previewDevice === 'mobile' ? 'flex-col justify-center gap-6' : 'flex-row items-center justify-between gap-8'
              }`}
            >
              <div
                className={`space-y-4 ${
                  draft.welcome.textPosition === 'center'
                    ? 'mx-auto text-center items-center flex flex-col'
                    : draft.welcome.textPosition === 'right'
                      ? 'ml-auto text-right items-end flex flex-col'
                      : 'text-left'
                } max-w-[560px]`}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectSection('header', 'content');
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && selectSection('header', 'content')}
                  className={`rounded-xl p-2 -m-2 transition-all ${activeRing('header')}`}
                  style={{ color: draft.welcome.textColor || '#FFFFFF' }}
                >
                  <p className="text-[14px] tracking-[0.18em] uppercase opacity-85 font-semibold">
                    {draft.welcome.eyebrow || 'WELCOME TO MY DIGITAL SPACE'}
                  </p>
                  <h2
                    className={`font-v2-serif font-bold mt-2 leading-tight ${
                      draft.welcome.textSize === 'large' ? 'text-[36px] sm:text-[44px]' : 'text-[28px] sm:text-[36px]'
                    }`}
                  >
                    {draft.welcome.headline || 'Salikram Timalsina'}
                  </h2>
                  <p className="text-[16px] opacity-90 mt-2">{draft.welcome.subtitle}</p>
                  {draft.welcome.quotation && (
                    <blockquote className="text-[15px] italic opacity-85 mt-3 border-l-2 border-[#FF7000] pl-3">
                      “{draft.welcome.quotation}”
                    </blockquote>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectSection('cta', 'appearance');
                    }}
                    className={`px-6 h-12 font-semibold text-[16px] transition-all ${
                      draft.welcome.buttonStyle === 'outline'
                        ? 'border-2 border-[#FF7000] text-white bg-transparent rounded-xl'
                        : draft.welcome.buttonStyle === 'pill'
                          ? 'bg-[#FF7000] text-white rounded-full'
                          : 'bg-[#FF7000] text-white rounded-xl'
                    } ${activeRing('cta')}`}
                  >
                    {draft.welcome.ctaLabel || 'Enter Website'}
                  </button>
                  {draft.welcome.showSkipOption && (
                    <span className="text-[14px] opacity-80 underline">Skip welcome</span>
                  )}
                </div>

                {(draft.welcome.showClock || draft.welcome.showBsDate || draft.welcome.showWeather) && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectSection('info', 'visibility');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && selectSection('info', 'visibility')}
                    className={`inline-flex flex-wrap items-center gap-3 text-[14px] bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl px-4 py-2 ${activeRing('info')}`}
                  >
                    {draft.welcome.showClock && (
                      <span>{draft.clockWeather.mode === 'fixed' ? (draft.clockWeather.fixedLocationLabel || 'Fixed Time') : 'Local Device Time'}</span>
                    )}
                    {draft.welcome.showBsDate && <span>· BS Calendar</span>}
                    {draft.welcome.showWeather && <span>· {draft.clockWeather.weatherCity || 'Local'} Weather</span>}
                  </div>
                )}
              </div>

              {(draft.welcome.portraitImage || draft.welcome.showSignature) && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectSection('portrait', 'media');
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && selectSection('portrait', 'media')}
                  className={`flex flex-col items-center gap-3 p-2 rounded-2xl shrink-0 ${activeRing('portrait')}`}
                >
                  {draft.welcome.portraitImage && (
                    <img
                      src={previewDevice === 'mobile' && draft.welcome.mobilePortraitImage ? draft.welcome.mobilePortraitImage : draft.welcome.portraitImage}
                      alt="Welcome portrait"
                      className={`${previewDevice === 'mobile' ? 'w-36 h-44' : 'w-52 h-64'} object-cover rounded-2xl border-2 border-white/30 shadow-2xl`}
                    />
                  )}
                  {draft.welcome.showSignature && draft.welcome.signatureImage && (
                    <img
                      src={draft.welcome.signatureImage}
                      alt="Signature"
                      className="h-10 object-contain opacity-95 invert brightness-200"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        );
      }

      if (selectedPage.editorKind === 'home') {
        return (
          <div className="w-full bg-[#FCFBF9] text-[#081B32] rounded-2xl overflow-hidden border border-[#E4E7EC] shadow-lg">
            {/* Brand Header Preview */}
            <div className="bg-white border-b border-[#E4E7EC] px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {draft.assets.logoLightUrl ? (
                  <img src={draft.assets.logoLightUrl} alt="Logo" className="h-8 object-contain" />
                ) : (
                  <span className="font-v2-serif font-bold text-[18px] text-[#081B32]">
                    {draft.siteDisplayName || 'Salikram Timalsina'}
                  </span>
                )}
              </div>
              <div className="hidden sm:flex items-center gap-4 text-[14px] text-[#475467]">
                <span>Home</span>
                <span>About</span>
                <span>Articles</span>
                <span>Literature</span>
                <span>Travel</span>
              </div>
            </div>

            {sortedHomeSections.map((sec) => {
              if (!sec.visible) {
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectSection(sec.id, 'visibility')}
                    className={`w-full px-6 py-3 border-b border-dashed border-[#D0D5DD] bg-[#F5F7FA] text-left text-[14px] text-[#667085] flex items-center justify-between ${activeRing(sec.id)}`}
                  >
                    <span>Hidden Section: {sec.label}</span>
                    <span className="font-semibold text-[#FF7000]">Click to edit</span>
                  </button>
                );
              }
              if (sec.key === 'hero') {
                return (
                  <div
                    key={sec.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => selectSection(sec.id, 'media')}
                    onKeyDown={(e) => e.key === 'Enter' && selectSection(sec.id, 'media')}
                    className={`relative min-h-[260px] bg-[#081B32] text-white overflow-hidden cursor-pointer ${activeRing(sec.id)}`}
                  >
                    {draft.assets.homepageHero && (
                      <img src={draft.assets.homepageHero} alt="Homepage hero" className="absolute inset-0 w-full h-full object-cover opacity-60" />
                    )}
                    <div className="relative p-8 sm:p-10 bg-gradient-to-r from-[#081B32]/85 via-[#081B32]/50 to-transparent min-h-[260px] flex flex-col justify-center gap-2">
                      <span className="w-10 h-1 rounded-full" style={{ backgroundColor: draft.accentColor || '#FF7000' }} />
                      <h2 className="font-v2-serif font-bold text-[32px] max-w-md leading-tight">
                        {draft.personalName || 'Salikram Timalsina'}
                      </h2>
                      <p className="text-[16px] text-white/85 max-w-md">
                        {draft.tagline || 'Educator, Writer, Traveller & Photographer from Nepal'}
                      </p>
                    </div>
                  </div>
                );
              }
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => selectSection(sec.id, 'visibility')}
                  className={`w-full text-left px-6 py-7 border-b border-[#E4E7EC] bg-white hover:bg-[#FFF9F5] transition-colors ${activeRing(sec.id)}`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-[2px]" style={{ backgroundColor: draft.accentColor || '#FF7000' }} />
                      <h3 className="font-v2-serif font-bold text-[20px] text-[#081B32]">{sec.label}</h3>
                    </div>
                    <span className="text-[14px] text-[#475467]">Click to inspect</span>
                  </div>
                  <div className={`grid gap-3 ${previewDevice === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'}`}>
                    <div className="h-20 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]" />
                    <div className="h-20 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]" />
                    <div className="h-20 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]" />
                  </div>
                </button>
              );
            })}
          </div>
        );
      }

      if (selectedPage.editorKind === 'about') {
        return (
          <div className="w-full bg-[#FCFBF9] text-[#081B32] rounded-2xl overflow-hidden border border-[#E4E7EC] shadow-lg">
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectSection('background', 'media')}
              onKeyDown={(e) => e.key === 'Enter' && selectSection('background', 'media')}
              className={`relative h-52 bg-[#081B32] text-white cursor-pointer ${activeRing('background')}`}
            >
              {draft.about.bannerImage && (
                <img src={draft.about.bannerImage} alt="About banner" className="absolute inset-0 w-full h-full object-cover opacity-65" />
              )}
              <div className="relative h-full bg-[#081B32]/45 p-8 flex flex-col justify-end">
                <p className="text-[14px] tracking-widest uppercase opacity-85">{draft.about.eyebrow}</p>
                <h2 className="font-v2-serif font-bold text-[30px]">{draft.about.heading}</h2>
              </div>
            </div>
            <div className={`p-8 grid gap-6 ${previewDevice === 'mobile' ? 'grid-cols-1' : 'grid-cols-12'}`}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => selectSection('portrait', 'media')}
                onKeyDown={(e) => e.key === 'Enter' && selectSection('portrait', 'media')}
                className={`col-span-5 rounded-2xl overflow-hidden bg-[#E4E7EC] min-h-[220px] cursor-pointer ${activeRing('portrait')}`}
              >
                {draft.about.profileImage && (
                  <img src={draft.about.profileImage} alt="Profile" className="w-full h-full object-cover" />
                )}
              </div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => selectSection('header', 'content')}
                onKeyDown={(e) => e.key === 'Enter' && selectSection('header', 'content')}
                className={`col-span-7 space-y-3 p-2 rounded-xl cursor-pointer ${activeRing('header')}`}
              >
                <h3 className="font-v2-serif font-bold text-[22px] text-[#081B32]">{draft.about.heading}</h3>
                <p className="text-[16px] leading-relaxed text-[#475467] whitespace-pre-line">{draft.about.bio}</p>
              </div>
            </div>
          </div>
        );
      }

      // Banner-based interior pages
      const currentBanner = getBannerImage(draft, selectedPage);
      return (
        <div className="w-full bg-[#FCFBF9] text-[#081B32] rounded-2xl overflow-hidden border border-[#E4E7EC] shadow-lg">
          <div
            role="button"
            tabIndex={0}
            onClick={() => selectSection('background', 'media')}
            onKeyDown={(e) => e.key === 'Enter' && selectSection('background', 'media')}
            className={`relative h-56 bg-[#081B32] text-white cursor-pointer ${activeRing('background')}`}
          >
            {currentBanner && (
              <img
                src={currentBanner}
                alt={selectedPage.name}
                className="absolute inset-0 w-full h-full object-cover opacity-70"
                style={{ objectPosition, filter: `brightness(${framing?.brightness ?? 100}%)` }}
              />
            )}
            <div className="absolute inset-0" style={{ backgroundColor: overlayClr, opacity: overlayOp * 0.8 }} />
            <div className="relative z-10 h-full p-8 flex flex-col justify-end">
              <span className="w-8 h-1 rounded-full mb-2" style={{ backgroundColor: draft.accentColor || '#FF7000' }} />
              <h2 className="font-v2-serif font-bold text-[32px]">{selectedPage.name}</h2>
              <p className="text-[15px] text-white/85 max-w-xl mt-1">{selectedPage.description}</p>
            </div>
          </div>
          <div
            role="button"
            tabIndex={0}
            onClick={() => selectSection('header', 'visibility')}
            onKeyDown={(e) => e.key === 'Enter' && selectSection('header', 'visibility')}
            className={`p-8 space-y-4 cursor-pointer ${activeRing('header')}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[16px] font-semibold text-[#101828]">Live Content Preview Area</span>
              <span className={`text-[14px] font-semibold ${isPageVisible ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                {isPageVisible ? 'Visible on website' : 'Hidden from website'}
              </span>
            </div>
            <div className={`grid gap-4 ${previewDevice === 'mobile' ? 'grid-cols-1' : 'grid-cols-3'}`}>
              <div className="h-32 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]" />
              <div className="h-32 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]" />
              <div className="h-32 rounded-xl bg-[#F2F4F7] border border-[#E4E7EC]" />
            </div>
            <p className="text-[14px] text-[#475467]">
              Banner images, visibility, and framing update here. Individual posts, photos, and resources are managed inside their content library.
            </p>
          </div>
        </div>
      );
    };

    const renderInspector = () => (
      <div className="flex flex-col h-full">
        <div className="px-3.5 py-2.5 border-b border-[#E5E9EE] dark:border-[#1E3552]">
          <p className="text-[12px] text-[#59636E] dark:text-slate-400">Editing</p>
          <h2 className="text-[15px] font-semibold text-[#1F2328] dark:text-white truncate">
            {sectionsForPage.find((s) => s.id === selectedSectionId)?.label || selectedPage.name}
          </h2>
        </div>

        {/* 4 Clean Inspector Tabs */}
        <div className="flex overflow-x-auto border-b border-[#E5E9EE] dark:border-[#1E3552] bg-[#F6F8FA] dark:bg-[#081B32] px-1.5 pt-1.5 gap-0.5">
          {(
            [
              ['content', 'Content'],
              ['media', 'Media'],
              ['appearance', 'Appearance'],
              ['visibility', 'Visibility'],
            ] as Array<[InspectorTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setInspectorTab(id)}
              className={`px-2.5 h-8 rounded-t-md text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                inspectorTab === id
                  ? 'bg-white dark:bg-[#0A203B] text-[#FF7000] border border-b-0 border-[#D1D9E0] dark:border-[#1E3552]'
                  : 'text-[#59636E] dark:text-slate-400 hover:text-[#1F2328]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {inspectorTab === 'content' && (
            <>
              {selectedPage.editorKind === 'welcome' ? (
                <div className="space-y-4">
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Eyebrow Text (English)</span>
                    <input
                      type="text"
                      value={draft.welcome.eyebrow}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, eyebrow: e.target.value } }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Headline (English)</span>
                    <input
                      type="text"
                      value={draft.welcome.headline}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, headline: e.target.value } }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Headline (नेपाली)</span>
                    <input
                      type="text"
                      value={draft.welcome.headlineNe}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, headlineNe: e.target.value } }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Subtitle</span>
                    <textarea
                      rows={3}
                      value={draft.welcome.subtitle}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, subtitle: e.target.value } }))}
                      className={`${CMS_INPUT_CLS} py-2 min-h-[80px]`}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Optional Quotation</span>
                    <input
                      type="text"
                      value={draft.welcome.quotation || ''}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, quotation: e.target.value } }))}
                      placeholder="Short inspiring line..."
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Enter Button Text</span>
                    <input
                      type="text"
                      value={draft.welcome.ctaLabel}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, ctaLabel: e.target.value } }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                </div>
              ) : selectedPage.editorKind === 'about' ? (
                <div className="space-y-4">
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Section Eyebrow</span>
                    <input
                      type="text"
                      value={draft.about.eyebrow}
                      onChange={(e) => updateDraft((p) => ({ ...p, about: { ...p.about, eyebrow: e.target.value } }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Page Heading</span>
                    <input
                      type="text"
                      value={draft.about.heading}
                      onChange={(e) => updateDraft((p) => ({ ...p, about: { ...p.about, heading: e.target.value } }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Biography (English)</span>
                    <textarea
                      rows={5}
                      value={draft.about.bio}
                      onChange={(e) => updateDraft((p) => ({ ...p, about: { ...p.about, bio: e.target.value } }))}
                      className={`${CMS_INPUT_CLS} py-2 min-h-[112px]`}
                    />
                  </label>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Display Name</span>
                    <input
                      type="text"
                      value={draft.siteDisplayName || ''}
                      onChange={(e) => updateDraft((p) => ({ ...p, siteDisplayName: e.target.value }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Tagline</span>
                    <input
                      type="text"
                      value={draft.tagline || ''}
                      onChange={(e) => updateDraft((p) => ({ ...p, tagline: e.target.value }))}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <p className={CMS_HELPER_CLS}>
                    To edit individual articles, literature, videos, photos, or resources on {selectedPage.name}, use the page content library button on the left panel.
                  </p>
                </div>
              )}
            </>
          )}

          {inspectorTab === 'media' && (
            <div className="space-y-5">
              {selectedPage.editorKind === 'welcome' ? (
                <>
                  <VisualImageField
                    label="Welcome Background Image"
                    whereUsed="Full-screen opening cover background on desktop"
                    value={draft.welcome.backgroundImage}
                    originalUrl={DEFAULT_V2_SITE_CONFIG.welcome.backgroundImage}
                    onChange={(url) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, backgroundImage: url } }))}
                    framing={draft.imageFraming?.welcomeBackground}
                    onFramingChange={(f) => updateFraming('welcomeBackground', f)}
                    recommendedDimensions="1920 × 1080 px"
                    aspectRatio="16:9"
                    folder="welcome"
                    previewSurface="dark"
                    api={api}
                    flash={flash}
                  />
                  <VisualImageField
                    label="Welcome Portrait Image"
                    whereUsed="Featured personal portrait on Welcome cover"
                    value={draft.welcome.portraitImage}
                    originalUrl={DEFAULT_V2_SITE_CONFIG.welcome.portraitImage}
                    onChange={(url) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, portraitImage: url } }))}
                    framing={draft.imageFraming?.welcomePortrait}
                    onFramingChange={(f) => updateFraming('welcomePortrait', f)}
                    recommendedDimensions="800 × 1000 px"
                    aspectRatio="4:5"
                    folder="personal"
                    previewSurface="dark"
                    api={api}
                    flash={flash}
                  />
                  <VisualImageField
                    label="Signature Image"
                    whereUsed="Shown beneath your portrait when enabled"
                    value={draft.welcome.signatureImage}
                    onChange={(url) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, signatureImage: url } }))}
                    recommendedDimensions="600 × 180 px (transparent PNG/SVG)"
                    aspectRatio="10:3"
                    folder="branding"
                    previewSurface="checker"
                    api={api}
                    flash={flash}
                  />
                </>
              ) : selectedPage.editorKind === 'about' ? (
                <>
                  <VisualImageField
                    label="About Page Banner"
                    whereUsed="Header background of About Me"
                    value={draft.about.bannerImage}
                    originalUrl={DEFAULT_V2_SITE_CONFIG.about.bannerImage}
                    onChange={(url) => updateDraft((p) => ({ ...p, about: { ...p.about, bannerImage: url } }))}
                    recommendedDimensions="1920 × 640 px"
                    aspectRatio="3:1"
                    folder="backgrounds"
                    previewSurface="dark"
                    api={api}
                    flash={flash}
                  />
                  <VisualImageField
                    label="About Profile Photo"
                    whereUsed="Main portrait on the About Me page"
                    value={draft.about.profileImage}
                    originalUrl={DEFAULT_V2_SITE_CONFIG.about.profileImage}
                    onChange={(url) => updateDraft((p) => ({ ...p, about: { ...p.about, profileImage: url } }))}
                    recommendedDimensions="900 × 1100 px"
                    aspectRatio="4:5"
                    folder="personal"
                    previewSurface="light"
                    api={api}
                    flash={flash}
                  />
                </>
              ) : (
                <VisualImageField
                  label={bannerMeta.label}
                  whereUsed={bannerMeta.whereUsed}
                  value={draft.assets[bannerKey] || ''}
                  originalUrl={DEFAULT_V2_SITE_CONFIG.assets[bannerKey]}
                  onChange={(url) =>
                    updateDraft((p) => ({
                      ...p,
                      assets: { ...p.assets, [bannerKey]: url },
                    }))
                  }
                  framing={draft.imageFraming?.[bannerKey]}
                  onFramingChange={(f) => updateFraming(bannerKey, f)}
                  recommendedDimensions={bannerMeta.recommended}
                  aspectRatio={bannerMeta.ratio}
                  folder="backgrounds"
                  previewSurface="dark"
                  api={api}
                  flash={flash}
                />
              )}
            </div>
          )}

          {inspectorTab === 'appearance' && (
            <div className="space-y-4">
              {selectedPage.editorKind === 'welcome' && (
                <>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Text Position</span>
                    <select
                      value={draft.welcome.textPosition || 'left'}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, welcome: { ...p.welcome, textPosition: e.target.value as 'left' | 'center' | 'right' } }))
                      }
                      className={CMS_INPUT_CLS}
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Button Style</span>
                    <select
                      value={draft.welcome.buttonStyle || 'solid'}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, welcome: { ...p.welcome, buttonStyle: e.target.value as 'solid' | 'outline' | 'pill' } }))
                      }
                      className={CMS_INPUT_CLS}
                    >
                      <option value="solid">Solid Rounded</option>
                      <option value="pill">Pill</option>
                      <option value="outline">Outline</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Overlay Darkness ({Math.round((draft.welcome.overlayOpacity ?? 0.55) * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      value={Math.round((draft.welcome.overlayOpacity ?? 0.55) * 100)}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, welcome: { ...p.welcome, overlayOpacity: Number(e.target.value) / 100 } }))
                      }
                      className="w-full accent-[#FF7000]"
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Text Colour</span>
                    <input
                      type="color"
                      value={draft.welcome.textColor || '#FFFFFF'}
                      onChange={(e) => updateDraft((p) => ({ ...p, welcome: { ...p.welcome, textColor: e.target.value } }))}
                      className="w-full h-9 rounded-lg border border-[#D1D9E0] cursor-pointer p-1 bg-white"
                    />
                  </label>
                </>
              )}
              <label className="block">
                <span className={CMS_LABEL_CLS}>Website Accent Colour</span>
                <input
                  type="color"
                  value={draft.accentColor || '#FF7000'}
                  onChange={(e) => updateDraft((p) => ({ ...p, accentColor: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-[#D1D9E0] cursor-pointer p-1 bg-white"
                />
              </label>
              <label className="block">
                <span className={CMS_LABEL_CLS}>Deep Navy Colour</span>
                <input
                  type="color"
                  value={draft.navyColor || '#081B32'}
                  onChange={(e) => updateDraft((p) => ({ ...p, navyColor: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-[#D1D9E0] cursor-pointer p-1 bg-white"
                />
              </label>
            </div>
          )}

          {inspectorTab === 'visibility' && (
            <div className="space-y-2.5">
              {selectedPage.hasVisibilityToggle && (
                <label className="flex items-center justify-between gap-2.5 p-2.5 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] cursor-pointer">
                  <div>
                    <span className="block text-[14px] font-medium text-[#1F2328] dark:text-white">Show {selectedPage.name}</span>
                    <span className="block text-[12px] text-[#59636E] dark:text-slate-400">Toggle page visibility on the live website</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPageVisible}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        pageVisibility: { ...(p.pageVisibility || {}), [selectedPage.id]: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[#FF7000]"
                  />
                </label>
              )}

              {selectedPage.editorKind === 'welcome' && (
                <div className="space-y-2">
                  {(
                    [
                      ['enabled', 'Enable Welcome Page'],
                      ['showSignature', 'Show Signature'],
                      ['showClock', 'Show Live Clock'],
                      ['showBsDate', 'Show Nepali (BS) Date'],
                      ['showWeather', 'Show Weather'],
                      ['showSkipOption', 'Show Skip Option'],
                      ['showSocials', 'Show Social Icons'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] cursor-pointer">
                      <span className="text-[13px] font-medium text-[#1F2328] dark:text-slate-200">{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(draft.welcome[key])}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, welcome: { ...p.welcome, [key]: e.target.checked } }))
                        }
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                    </label>
                  ))}
                </div>
              )}

              {selectedPage.editorKind === 'home' && (
                <div className="space-y-2">
                  <p className={CMS_HELPER_CLS}>Show or hide individual Homepage sections.</p>
                  {sortedHomeSections.map((sec) => (
                    <label key={sec.id} className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] cursor-pointer">
                      <span className="text-[13px] font-medium text-[#1F2328] dark:text-slate-200">{sec.label}</span>
                      <input
                        type="checkbox"
                        checked={sec.visible}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            homeSections: p.homeSections.map((h) => (h.id === sec.id ? { ...h, visible: e.target.checked } : h)),
                          }))
                        }
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    );

    return (
      <div className={`${fullscreen ? 'fixed inset-0 z-50 bg-[#F6F8FA] dark:bg-[#081B32]' : '-m-4 sm:-m-5 lg:-m-6 min-h-[calc(100vh-56px)] bg-[#F6F8FA] dark:bg-[#081B32]'} flex flex-col`}>
        {/* Sticky Top Toolbar */}
        <header className="sticky top-0 z-30 h-[56px] bg-white dark:bg-[#0A203B] border-b border-[#D1D9E0]/80 dark:border-[#1E3552] px-3 sm:px-4 flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedPageId(null)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] text-[13px] font-medium text-[#1F2328] dark:text-white hover:bg-[#F6F8FA] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="min-w-0 leading-tight">
              <div className="text-[14px] font-semibold text-[#1F2328] dark:text-white truncate">{selectedPage.name}</div>
              <div className={`text-[12px] font-medium ${isDirty ? 'text-[#9A6700]' : 'text-[#1A7F37]'}`}>
                {isDirty ? 'Unsaved changes' : 'All changes saved'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Undo"
              disabled={!history || history.past.length === 0}
              onClick={() => setHistory((h) => (h ? undoHistory(h) : h))}
              className="w-8 h-8 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-200 hover:bg-[#F6F8FA] disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Redo"
              disabled={!history || history.future.length === 0}
              onClick={() => setHistory((h) => (h ? redoHistory(h) : h))}
              className="w-8 h-8 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-200 hover:bg-[#F6F8FA] disabled:opacity-40 cursor-pointer"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button type="button" onClick={handleSaveDraft} disabled={saving} className={CMS_BTN_SECONDARY}>
              <Save className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save Draft'}</span>
            </button>
            <button type="button" onClick={onOpenPreview} className={`${CMS_BTN_SECONDARY} hidden md:inline-flex`}>
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
            <button type="button" onClick={handlePublish} disabled={publishing} className={CMS_BTN_PRIMARY}>
              <Check className="w-3.5 h-3.5" />
              <span>{publishing ? 'Publishing...' : 'Publish'}</span>
            </button>
          </div>
        </header>

        {banner && (
          <div
            className={`px-4 py-2 text-[13px] font-medium border-b ${
              banner.kind === 'ok'
                ? 'bg-[#DAFBE1]/60 border-[#ACEEBB] text-[#1A7F37]'
                : 'bg-[#FFEBE9]/70 border-[#FFCECB] text-[#CF222E]'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Mobile 3-Pane Switcher */}
        <div className="lg:hidden grid grid-cols-3 bg-white dark:bg-[#0A203B] border-b border-[#E5E9EE] dark:border-[#1E3552]">
          {(
            [
              ['sections', 'Sections'],
              ['preview', 'Preview'],
              ['settings', 'Settings'],
            ] as Array<[MobileEditorPane, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMobilePane(id)}
              className={`h-10 text-[13px] font-medium border-b-2 transition-colors cursor-pointer ${
                mobilePane === id
                  ? 'border-[#FF7000] text-[#FF7000]'
                  : 'border-transparent text-[#59636E] dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 3-Panel Desktop Workspace / Tabbed Mobile Workspace */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Panel: Section Tree */}
          <aside
            className={`${mobilePane === 'sections' ? 'flex w-full' : 'hidden'} lg:flex flex-col bg-white dark:bg-[#0A203B] border-r border-[#D1D9E0]/80 dark:border-[#1E3552] transition-all shrink-0 ${
              leftOpen ? 'lg:w-[244px]' : 'lg:w-[40px]'
            }`}
          >
            {leftOpen || mobilePane === 'sections' ? (
              <div className="relative flex-1 flex flex-col min-h-0">
                <button
                  type="button"
                  aria-label="Collapse sections panel"
                  onClick={() => setLeftOpen(false)}
                  className="hidden lg:flex absolute right-2 top-2 w-7 h-7 rounded-md hover:bg-[#F6F8FA] dark:hover:bg-white/10 items-center justify-center text-[#59636E] dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {renderSectionTree()}
              </div>
            ) : (
              <button
                type="button"
                aria-label="Expand sections panel"
                onClick={() => setLeftOpen(true)}
                className="w-full h-10 flex items-center justify-center text-[#59636E] dark:text-slate-300 hover:text-[#FF7000] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </aside>

          {/* Center Panel: Live Interactive Preview */}
          <main
            className={`${mobilePane === 'preview' ? 'flex' : 'hidden'} lg:flex flex-1 flex-col min-w-0 bg-[#EAEEF2] dark:bg-[#061526]`}
          >
            {/* Preview Controls */}
            <div className="px-3.5 py-2 bg-white/95 dark:bg-[#0A203B]/95 border-b border-[#E5E9EE] dark:border-[#1E3552] flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#081B32] p-0.5">
                {(
                  [
                    ['desktop', Monitor, 'Desktop'],
                    ['tablet', Tablet, 'Tablet'],
                    ['mobile', Smartphone, 'Mobile'],
                  ] as const
                ).map(([dev, Icon, label]) => (
                  <button
                    key={dev}
                    type="button"
                    aria-label={`${label} preview`}
                    onClick={() => setPreviewDevice(dev)}
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                      previewDevice === dev ? 'bg-[#FF7000] text-white' : 'text-[#59636E] dark:text-slate-300 hover:text-[#1F2328]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(70, z - 10))}
                  className="w-7 h-7 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#081B32] flex items-center justify-center text-[#59636E] dark:text-slate-200 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[12px] font-medium w-10 text-center tabular-nums text-[#59636E] dark:text-slate-200">{zoom}%</span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(120, z + 10))}
                  className="w-7 h-7 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#081B32] flex items-center justify-center text-[#59636E] dark:text-slate-200 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
                  onClick={() => setFullscreen((v) => !v)}
                  className="hidden sm:flex w-7 h-7 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#081B32] items-center justify-center text-[#59636E] dark:text-slate-200 cursor-pointer"
                >
                  {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <a
                  href={selectedPage.path}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[12px] font-medium text-[#1F2328] dark:text-slate-200 hover:bg-[#F6F8FA]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Open Page</span>
                </a>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
              <div
                className={`${previewWidthClass} transition-all origin-top`}
                style={zoom !== 100 ? { transform: `scale(${zoom / 100})` } : undefined}
              >
                {renderLiveCanvas()}
              </div>
            </div>
          </main>

          {/* Right Panel: Inspector */}
          <aside
            className={`${mobilePane === 'settings' ? 'flex w-full' : 'hidden'} lg:flex flex-col bg-white dark:bg-[#0A203B] border-l border-[#D1D9E0]/80 dark:border-[#1E3552] transition-all shrink-0 ${
              rightOpen ? 'lg:w-[336px]' : 'lg:w-[40px]'
            }`}
          >
            {rightOpen || mobilePane === 'settings' ? (
              <div className="relative flex-1 flex flex-col min-h-0">
                <button
                  type="button"
                  aria-label="Collapse inspector panel"
                  onClick={() => setRightOpen(false)}
                  className="hidden lg:flex absolute right-2 top-2 w-7 h-7 rounded-md hover:bg-[#F6F8FA] dark:hover:bg-white/10 items-center justify-center text-[#59636E] dark:text-slate-300 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {renderInspector()}
              </div>
            ) : (
              <button
                type="button"
                aria-label="Expand inspector panel"
                onClick={() => setRightOpen(true)}
                className="w-full h-10 flex items-center justify-center text-[#59636E] dark:text-slate-300 hover:text-[#FF7000] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </aside>
        </div>
      </div>
    );
  }

  // ==========================================================
  // 14-PAGE WEBSITE DESIGNER GALLERY + GLOBAL SETTINGS
  // ==========================================================
  return (
    <div className="space-y-5">
      <CmsPageHeader
        title="Website Designer"
        subtitle="Choose any page below to visually edit its layout, banners, text, and visibility — or adjust global site settings."
        actions={
          <>
            <button type="button" onClick={onOpenPreview} className={CMS_BTN_SECONDARY}>
              <Eye className="w-4 h-4" />
              <span>Preview Draft</span>
            </button>
            <button type="button" onClick={() => onNavigateModule('site-identity')} className={CMS_BTN_PRIMARY}>
              <Sparkles className="w-4 h-4" />
              <span>Site Identity &amp; Logos</span>
            </button>
          </>
        }
      />

      {banner && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-[13px] font-medium ${
            banner.kind === 'ok'
              ? 'bg-[#DAFBE1]/60 border-[#ACEEBB] text-[#1A7F37]'
              : 'bg-[#FFEBE9]/70 border-[#FFCECB] text-[#CF222E]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* 14-Page Preview Card Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">
            All Website Pages (14)
          </h2>
          <span className="text-[13px] text-[#59636E] dark:text-slate-400">
            Click <strong className="font-medium text-[#1F2328] dark:text-slate-200">Edit Design</strong> on any page to open the visual editor.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {DESIGNER_PAGES.map((page) => {
            const visible = draft.pageVisibility?.[page.id] !== false;
            return (
              <div
                key={page.id}
                className="rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1E3552] p-3 flex flex-col gap-2.5 hover:border-[#FF7000] transition-colors"
              >
                <PageMiniaturePreview page={page} config={draft} />

                <div className="space-y-0.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[#FF7000] tabular-nums">{page.number}</span>
                    <span className={`text-[12px] font-medium ${visible ? 'text-[#1A7F37]' : 'text-[#9A6700]'}`}>
                      {visible ? 'Visible' : 'Hidden'}
                    </span>
                  </div>
                  <h3 className="text-[16px] font-semibold text-[#1F2328] dark:text-white leading-snug">{page.name}</h3>
                  <p className="text-[12px] text-[#59636E] dark:text-slate-400">
                    Updated: {formatShortDate(draft.pageUpdatedAt?.[page.id])}
                  </p>
                </div>

                <div className="flex flex-nowrap items-center gap-1.5 pt-2.5 border-t border-[#E5E9EE] dark:border-[#1E3552]">
                  <button
                    type="button"
                    onClick={() => {
                      if (page.tab && isWebsiteSectionTab(page.tab)) {
                        onTabChange?.(page.tab);
                        return;
                      }
                      setSelectedPageId(page.id);
                      setSelectedSectionId(page.editorKind === 'home' ? draft.homeSections[0]?.id || 'hero' : 'background');
                      setInspectorTab('content');
                      setMobilePane('preview');
                    }}
                    className="inline-flex items-center justify-center flex-1 min-w-0 h-8 px-3 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <span>Edit Design</span>
                  </button>
                  <a
                    href={page.path}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Preview ${page.name}`}
                    className="w-8 h-8 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-200 hover:bg-[#F6F8FA] shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {page.hasVisibilityToggle && (
                    <button
                      type="button"
                      aria-label={visible ? `Hide ${page.name}` : `Show ${page.name}`}
                      onClick={() => handleToggleCardVisibility(page)}
                      className="w-8 h-8 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-200 hover:bg-[#F6F8FA] shrink-0 cursor-pointer"
                    >
                      {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Global Website Settings Section */}
      <CmsCard title="Website Sections & Global Styling" subtitle="Jump straight to any section editor or visual styling panel.">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Site Identity', desc: 'Logo, favicon, personal photos & signature', icon: ImageIcon, target: 'site-identity' as AdminModuleKey },
            { label: 'Welcome Screen', desc: 'Opening cover, clock & entrance motion', icon: Globe, target: 'welcome-page' as AdminModuleKey },
            { label: 'Homepage', desc: 'Manage 3-column front page sections', icon: Type, target: 'home-manager' as AdminModuleKey },
            { label: 'Header & Menu', desc: 'Edit the 6 top navigation items', icon: LayoutTemplate, target: 'website-designer' as AdminModuleKey, tab: 'header-menu' },
            { label: 'Left Sidebar', desc: 'Author box, Thought of the Day, Editor’s Picks', icon: Layers, target: 'website-designer' as AdminModuleKey, tab: 'left-sidebar' },
            { label: 'Right Sidebar', desc: 'Connect box & social embed feed', icon: Layers, target: 'website-designer' as AdminModuleKey, tab: 'right-sidebar' },
            { label: 'Footer', desc: 'Footer tagline, links & copyright year', icon: Layers, target: 'website-designer' as AdminModuleKey, tab: 'footer' },
            { label: 'Legal Pages', desc: 'Privacy Policy, Terms of Use & Disclaimer', icon: Layers, target: 'website-designer' as AdminModuleKey, tab: 'legal' },
            { label: 'Colours & Fonts', desc: 'Brand palette and typography choices', icon: Palette, target: 'template-editor' as AdminModuleKey, tab: 'colors' },
            { label: 'Languages', desc: 'English & Nepali interface labels', icon: Languages, target: 'languages' as AdminModuleKey },
            { label: 'Admin Login Design', desc: 'Customise sign-in screen appearance', icon: Lock, target: 'login-appearance' as AdminModuleKey },
            { label: 'Settings', desc: 'Email, security, backups & archive', icon: Settings, target: 'settings' as AdminModuleKey },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigateModule(item.target, item.tab ? { tab: item.tab } : undefined)}
              className="text-left rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] p-3 hover:border-[#FF7000] hover:bg-[#FFF9F5] dark:hover:bg-[#FF7000]/10 transition-colors flex flex-col gap-1.5 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-[#FFF4EB] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center">
                <item.icon className="w-4 h-4" />
              </div>
              <span className="text-[14px] font-semibold text-[#1F2328] dark:text-white">{item.label}</span>
              <span className="text-[12px] text-[#59636E] dark:text-slate-400">{item.desc}</span>
            </button>
          ))}
        </div>
      </CmsCard>
    </div>
  );
}
