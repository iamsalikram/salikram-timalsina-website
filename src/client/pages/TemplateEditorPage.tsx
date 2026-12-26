import React, { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  History,
  Image as ImageIcon,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Sun,
  Tablet,
  Trash2,
} from 'lucide-react';
import type {
  FooterLinkItem,
  NavigationItem,
  PageSidebarConfig,
  SidebarTemplateKey,
  SidebarWidgetItem,
  SidebarWidgetKey,
  SiteSettings,
  SocialLinkItem,
  TemplateDesignConfig,
  TemplateRevisionEntry,
} from '../../shared/types';
import { SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
import { getDefaultTemplateDesign } from '../../shared/templateDefaults';
import type { createAdminClient } from '../api';
import { MediaPickerModal } from '../components/admin/MediaPickerModal';
import {
  CMS_BTN_DANGER,
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
  CmsPageHeader,
  CmsToastBanner,
  ModuleTabs,
} from '../components/admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

const TEMPLATE_TABS = [
  { id: 'overview', label: 'Template Overview' },
  { id: 'identity', label: 'Site Identity' },
  { id: 'header', label: 'Header' },
  { id: 'navigation', label: 'Navigation Menu' },
  { id: 'footer', label: 'Footer' },
  { id: 'typography', label: 'Typography' },
  { id: 'colors', label: 'Colors & Theme' },
  { id: 'layout', label: 'Layout & Spacing' },
  { id: 'page-templates', label: 'Page Templates' },
  { id: 'sidebars', label: 'Sidebars' },
  { id: 'buttons', label: 'Buttons & Media' },
  { id: 'social', label: 'Social Links' },
  { id: 'responsive', label: 'Responsive' },
  { id: 'dark-mode', label: 'Dark Mode' },
  { id: 'custom-css', label: 'Custom CSS' },
  { id: 'history', label: 'Version History' },
] as const;

const SIDEBAR_TEMPLATES: Array<{ key: SidebarTemplateKey; label: string }> = [
  { key: 'articles', label: 'Articles Listing (/articles)' },
  { key: 'articleDetail', label: 'Individual Article (/articles/:slug)' },
  { key: 'videos', label: 'Videos Archive (/videos)' },
  { key: 'videoDetail', label: 'Video Detail' },
  { key: 'gallery', label: 'Photo Gallery (/gallery)' },
  { key: 'documents', label: 'Documents & Resources (/documents)' },
  { key: 'about', label: 'About Page (/about)' },
  { key: 'contact', label: 'Contact Page (/contact)' },
  { key: 'search', label: 'Search Results (/search)' },
  { key: 'privacy', label: 'Legal / Privacy / Terms' },
];

const ALL_SIDEBAR_WIDGETS: Array<{ id: SidebarWidgetKey; label: string }> = [
  { id: 'search', label: 'Search Box' },
  { id: 'about_me', label: 'About Salikram Box' },
  { id: 'toc', label: 'Table of Contents (Article)' },
  { id: 'categories', label: 'Categories Directory' },
  { id: 'trending_articles', label: 'Trending Articles' },
  { id: 'recent_articles', label: 'Latest Articles' },
  { id: 'most_viewed_articles', label: 'Most Viewed Articles' },
  { id: 'related_articles', label: 'Related Articles' },
  { id: 'popular_videos', label: 'Popular Videos' },
  { id: 'latest_documents', label: 'Latest Documents' },
  { id: 'ad_sidebar', label: 'Sidebar Advertisement Slot' },
  { id: 'newsletter', label: 'Newsletter Subscribe Card' },
  { id: 'social_links', label: 'Follow / Social Links' },
  { id: 'popular_tags', label: 'Popular Tags' },
  { id: 'custom_text', label: 'Custom Editorial Notice' },
];

export function TemplateEditorPage({
  client,
  activeTab,
  onTabChange,
}: {
  client: AdminClient;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}) {
  const tab = TEMPLATE_TABS.some((t) => t.id === activeTab) ? (activeTab as string) : 'overview';
  const setTab = (next: string) => onTabChange?.(next);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [publishedDesign, setPublishedDesign] = useState<TemplateDesignConfig>(() => getDefaultTemplateDesign());
  const [draftDesign, setDraftDesign] = useState<TemplateDesignConfig>(() => getDefaultTemplateDesign());
  const [history, setHistory] = useState<TemplateRevisionEntry[]>([]);
  const [navigation, setNavigation] = useState<NavigationItem[]>([]);
  const [footerQuickLinks, setFooterQuickLinks] = useState<FooterLinkItem[]>([]);
  const [footerInfoLinks, setFooterInfoLinks] = useState<FooterLinkItem[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>([]);
  const [sidebarConfig, setSidebarConfig] = useState<PageSidebarConfig>({
    articles: [],
    articleDetail: [],
    videos: [],
    videoDetail: [],
    documents: [],
    templates: {},
  });

  const [selectedSidebarTpl, setSelectedSidebarTpl] = useState<SidebarTemplateKey>('articleDetail');
  const [publishNote, setPublishNote] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewDark, setPreviewDark] = useState(false);

  const [mediaTarget, setMediaTarget] = useState<null | keyof TemplateDesignConfig['identity']>(null);

  const loadTemplate = async () => {
    setLoading(true);
    try {
      const data = await client.fetchTemplateEditor();
      setPublishedDesign(data.publishedDesign);
      setDraftDesign(data.draftDesign);
      setHistory(data.history || []);
      setNavigation(data.navigation || []);
      setFooterQuickLinks(data.footerQuickLinks || []);
      setFooterInfoLinks(data.footerInfoLinks || []);
      setSocialLinks(data.socialLinks || []);
      setSidebarConfig(data.sidebarConfig);
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to load Template Editor.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplate().catch(() => {});
  }, []);

  const handleSaveDraft = async () => {
    setBusy(true);
    setToast(null);
    try {
      await client.saveTemplateDraft({
        draftDesign,
        navigation,
        footerQuickLinks,
        footerInfoLinks,
        socialLinks,
        sidebarConfig,
      });
      setToast({ type: 'ok', text: 'Template draft saved cleanly.' });
      await loadTemplate();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    setBusy(true);
    setToast(null);
    try {
      await client.saveTemplateDraft({
        draftDesign,
        navigation,
        footerQuickLinks,
        footerInfoLinks,
        socialLinks,
        sidebarConfig,
      });
      await client.publishTemplate(publishNote || 'Template update published from Template Editor', draftDesign);
      setPublishNote('');
      setToast({ type: 'ok', text: 'Template design published to the live website!' });
      await loadTemplate();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const updateSection = <K extends keyof TemplateDesignConfig>(
    section: K,
    patch: Partial<TemplateDesignConfig[K]>
  ) => {
    setDraftDesign((prev) => ({
      ...prev,
      [section]: { ...(prev[section] as object), ...(patch as object) },
    }));
  };

  const activeSidebarSettings =
    sidebarConfig.templates?.[selectedSidebarTpl] || {
      enabled: true,
      placement: 'right' as const,
      sticky: true,
      mobileBehavior: 'bottom' as const,
      widgets:
        (sidebarConfig as unknown as Record<string, SidebarWidgetItem[]>)[selectedSidebarTpl] ||
        sidebarConfig.articleDetail ||
        [],
    };

  const updateSelectedSidebar = (patch: Partial<typeof activeSidebarSettings>) => {
    setSidebarConfig((prev) => {
      const nextTemplates = {
        ...(prev.templates || {}),
        [selectedSidebarTpl]: {
          ...activeSidebarSettings,
          ...patch,
        },
      };
      const updated = { ...prev, templates: nextTemplates };
      if (
        selectedSidebarTpl === 'articles' ||
        selectedSidebarTpl === 'articleDetail' ||
        selectedSidebarTpl === 'videos' ||
        selectedSidebarTpl === 'videoDetail' ||
        selectedSidebarTpl === 'documents'
      ) {
        if (patch.widgets) {
          updated[selectedSidebarTpl] = patch.widgets;
        }
      }
      return updated;
    });
  };

  if (loading) {
    return (
      <div className="p-10 text-center text-xs text-slate-500">Loading Complete Template Editor...</div>
    );
  }

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Complete Template Editor"
        subtitle="Control global site identity, header, navigation, footer, typography, colors, page layouts, sidebars, dark mode, and version history."
        meta={
          <span>
            Live v{publishedDesign.version} · Draft v{draftDesign.version} · {navigation.length} nav links
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setPreviewOpen(true)} className={CMS_BTN_SECONDARY}>
              <Eye className="w-3.5 h-3.5" />
              <span>Live Preview</span>
            </button>
            <button type="button" disabled={busy} onClick={handleSaveDraft} className={CMS_BTN_SECONDARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button type="button" disabled={busy} onClick={handlePublish} className={CMS_BTN_PRIMARY}>
              <Check className="w-3.5 h-3.5" />
              <span>Publish Template Live</span>
            </button>
          </div>
        }
      />

      <ModuleTabs
        activeTab={tab}
        onChange={setTab}
        tabs={TEMPLATE_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          count: t.id === 'history' ? history.length : undefined,
        }))}
      />

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      {/* 1. Overview */}
      {tab === 'overview' && (
        <div className="grid md:grid-cols-3 gap-4">
          <CmsCard title="Active Live Design">
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#667085] dark:text-slate-400">Published Version</dt>
                <dd className="font-bold">v{publishedDesign.version}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#667085] dark:text-slate-400">Primary Brand Blue</dt>
                <dd className="font-mono flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded" style={{ backgroundColor: draftDesign.colors.primaryBlue }} />
                  {draftDesign.colors.primaryBlue}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#667085] dark:text-slate-400">Container Width</dt>
                <dd className="font-semibold">{draftDesign.layout.containerWidthPx}px</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#667085] dark:text-slate-400">Default Theme</dt>
                <dd className="font-semibold capitalize">{draftDesign.darkMode.defaultMode}</dd>
              </div>
            </dl>
          </CmsCard>

          <CmsCard title="Publish & Draft Controls">
            <div className="space-y-3">
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="Release note for version history..."
                className={CMS_INPUT_CLS}
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={handlePublish} className={CMS_BTN_PRIMARY}>
                  Publish Draft Live
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await client.resetTemplateDraft();
                    setDraftDesign(res.draftDesign);
                    setToast({ type: 'ok', text: 'Draft reset to published design.' });
                  }}
                  className={CMS_BTN_SECONDARY}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Discard Draft Changes</span>
                </button>
              </div>
            </div>
          </CmsCard>

          <CmsCard title="Quick Jump">
            <div className="grid grid-cols-2 gap-2 text-xs">
              {['identity', 'header', 'navigation', 'footer', 'typography', 'colors', 'sidebars', 'dark-mode'].map((target) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => setTab(target)}
                  className="px-3 py-2 rounded-lg border border-[#E4E7EC] dark:border-[#123661] hover:border-[#155EEF] text-left font-semibold capitalize"
                >
                  {target.replace('-', ' ')}
                </button>
              ))}
            </div>
          </CmsCard>
        </div>
      )}

      {/* 2. Site Identity */}
      {tab === 'identity' && (
        <CmsCard title="Site Identity, Brand Logos & Author Signature">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Website Name</label>
              <input
                type="text"
                value={draftDesign.identity.siteName}
                onChange={(e) => updateSection('identity', { siteName: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Personal Full Name</label>
              <input
                type="text"
                value={draftDesign.identity.personalName || ''}
                onChange={(e) => updateSection('identity', { personalName: e.target.value })}
                placeholder="Salikram Timalsina"
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mobile Short Name</label>
              <input
                type="text"
                value={draftDesign.identity.shortName || ''}
                onChange={(e) => updateSection('identity', { shortName: e.target.value })}
                placeholder="Short label shown on small screens (optional)"
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Monogram Initials (Fallback Mark)</label>
              <input
                type="text"
                maxLength={4}
                value={draftDesign.identity.initials || 'ST'}
                onChange={(e) => updateSection('identity', { initials: e.target.value.toUpperCase() })}
                placeholder="ST"
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Brand Tagline</label>
              <input
                type="text"
                value={draftDesign.identity.tagline}
                onChange={(e) => updateSection('identity', { tagline: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Personal Quotation</label>
              <input
                type="text"
                value={draftDesign.identity.personalQuotation || ''}
                onChange={(e) => updateSection('identity', { personalQuotation: e.target.value })}
                placeholder="Displayed in header/footer/emails when set"
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Author Role / Subtitle</label>
              <input
                type="text"
                value={draftDesign.identity.authorRoleTitle}
                onChange={(e) => updateSection('identity', { authorRoleTitle: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Author Signature Line</label>
              <input
                type="text"
                value={draftDesign.identity.authorSignatureText}
                onChange={(e) => updateSection('identity', { authorSignatureText: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Optional Public Phone</label>
              <input
                type="text"
                value={draftDesign.identity.optionalPhone || ''}
                onChange={(e) => updateSection('identity', { optionalPhone: e.target.value })}
                placeholder="Leave blank to keep hidden"
                className={CMS_INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Short Personal Introduction (Footer & Author Box)</label>
              <textarea
                rows={2}
                value={draftDesign.identity.shortIntro || ''}
                onChange={(e) => updateSection('identity', { shortIntro: e.target.value })}
                placeholder="Concise bio shown in footer and author profiles..."
                className={CMS_TEXTAREA_CLS}
              />
            </div>
            {(
              [
                ['logoUrl', 'Header Logo (Light)'],
                ['darkLogoUrl', 'Header Logo (Dark Mode)'],
                ['mobileLogoUrl', 'Mobile Compact Logo (Optional)'],
                ['faviconUrl', 'Favicon / Browser Icon'],
                ['authorPhotoUrl', 'Author Avatar Photo'],
                ['socialPreviewImage', 'Default Social Share Image'],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={draftDesign.identity[field] || SALIKRAM_ASSET_URLS.branding.logoPortrait}
                    alt={label}
                    className="w-11 h-11 rounded-lg object-cover bg-slate-100 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{label}</div>
                    <div className="text-[11px] text-[#667085] truncate">{draftDesign.identity[field] || 'Not set (default)'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {draftDesign.identity[field] && (
                    <button
                      type="button"
                      onClick={() => updateSection('identity', { [field]: '' })}
                      className="px-2 py-1 text-[11px] rounded border border-[#E4E7EC] dark:border-[#123661] text-[#667085] hover:text-[#B42318]"
                      title="Clear custom image"
                    >
                      Clear
                    </button>
                  )}
                  <button type="button" onClick={() => setMediaTarget(field)} className={CMS_BTN_SECONDARY}>
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Select</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </CmsCard>
      )}

      {/* 3. Header */}
      {tab === 'header' && (
        <CmsCard title="Header Architecture & Top Bar">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Header Layout Style</label>
              <select
                value={draftDesign.header.layoutStyle}
                onChange={(e) =>
                  updateSection('header', {
                    layoutStyle: e.target.value as TemplateDesignConfig['header']['layoutStyle'],
                  })
                }
                className={CMS_INPUT_CLS}
              >
                <option value="brand-left-nav-center">Brand Left · Centered Nav · Actions Right</option>
                <option value="brand-left-nav-right">Brand Left · Right-Aligned Nav</option>
                <option value="centered">Centered Editorial Masthead</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Header Height (px)</label>
              <input
                type="number"
                min={52}
                max={104}
                value={draftDesign.header.heightPx}
                onChange={(e) => updateSection('header', { heightPx: Number(e.target.value) })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Breaking Ticker Position</label>
              <select
                value={draftDesign.header.tickerPosition}
                onChange={(e) =>
                  updateSection('header', {
                    tickerPosition: e.target.value as 'above_header' | 'below_header',
                  })
                }
                className={CMS_INPUT_CLS}
              >
                <option value="below_header">Below Header</option>
                <option value="above_header">Above Header</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Header CTA Label</label>
              <input
                type="text"
                value={draftDesign.header.ctaLabel}
                onChange={(e) => updateSection('header', { ctaLabel: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Header CTA Link</label>
              <input
                type="text"
                value={draftDesign.header.ctaHref}
                onChange={(e) => updateSection('header', { ctaHref: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Header Background (Light)</label>
              <input
                type="color"
                value={draftDesign.header.backgroundColor}
                onChange={(e) => updateSection('header', { backgroundColor: e.target.value })}
                className="h-9 w-full rounded-lg border border-[#D0D5DD]"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-4 pt-2 text-xs">
              {(
                [
                  ['sticky', 'Sticky Header on Scroll'],
                  ['showLogo', 'Show Site Logo'],
                  ['showTagline', 'Show Tagline'],
                  ['showSearch', 'Show Header Search Button'],
                  ['showThemeToggle', 'Show Light/Dark Toggle'],
                  ['showTicker', 'Show Announcement Ticker'],
                  ['ctaVisible', 'Show Primary CTA Button'],
                  ['borderBottom', 'Subtle Bottom Border'],
                ] as const
              ).map(([k, lbl]) => (
                <label key={k} className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(draftDesign.header[k])}
                    onChange={(e) => updateSection('header', { [k]: e.target.checked })}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </div>
        </CmsCard>
      )}

      {/* 4. Navigation Menu */}
      {tab === 'navigation' && (
        <CmsCard
          title="Primary Website Navigation Menu"
          actions={
            <button
              type="button"
              onClick={() =>
                setNavigation((prev) => [
                  ...prev,
                  {
                    id: `nav-${Date.now()}`,
                    label: 'New Link',
                    href: '/articles',
                    order: prev.length + 1,
                    visible: true,
                    openInNewTab: false,
                  },
                ])
              }
              className={CMS_BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Menu Item</span>
            </button>
          }
        >
          <div className="space-y-2.5">
            {navigation.map((item, idx) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] grid sm:grid-cols-[1fr_1fr_90px_auto_auto] gap-2.5 items-center"
              >
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) =>
                    setNavigation((prev) => prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                  }
                  placeholder="Label"
                  className={CMS_INPUT_CLS}
                />
                <input
                  type="text"
                  value={item.href}
                  onChange={(e) =>
                    setNavigation((prev) => prev.map((x, i) => (i === idx ? { ...x, href: e.target.value } : x)))
                  }
                  placeholder="/path or https://..."
                  className={CMS_INPUT_CLS}
                />
                <input
                  type="number"
                  value={item.order}
                  onChange={(e) =>
                    setNavigation((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, order: Number(e.target.value) } : x))
                    )
                  }
                  className={CMS_INPUT_CLS}
                />
                <label className="inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={item.visible}
                    onChange={(e) =>
                      setNavigation((prev) => prev.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x)))
                    }
                  />
                  <span>Visible</span>
                </label>
                <button
                  type="button"
                  onClick={() => setNavigation((prev) => prev.filter((_, i) => i !== idx))}
                  className={CMS_BTN_DANGER}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </CmsCard>
      )}

      {/* 5. Footer */}
      {tab === 'footer' && (
        <div className="space-y-4">
          <CmsCard title="Footer Structure & Copy">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Footer Columns</label>
                <select
                  value={draftDesign.footer.columns}
                  onChange={(e) => updateSection('footer', { columns: Number(e.target.value) as 3 | 4 })}
                  className={CMS_INPUT_CLS}
                >
                  <option value={3}>3 Columns</option>
                  <option value={4}>4 Columns (Default)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Copyright Notice (supports {'{year}'})</label>
                <input
                  type="text"
                  value={draftDesign.footer.copyrightText}
                  onChange={(e) => updateSection('footer', { copyrightText: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
                <label className="inline-flex items-center gap-2 mt-1.5 text-[11px] text-[#667085] dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={draftDesign.footer.autoCopyrightYear !== false}
                    onChange={(e) => updateSection('footer', { autoCopyrightYear: e.target.checked })}
                  />
                  <span>Automatically update {'{year}'} / copyright year</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Quick Links Heading</label>
                <input
                  type="text"
                  value={draftDesign.footer.quickLinksHeading}
                  onChange={(e) => updateSection('footer', { quickLinksHeading: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Information Links Heading</label>
                <input
                  type="text"
                  value={draftDesign.footer.infoLinksHeading}
                  onChange={(e) => updateSection('footer', { infoLinksHeading: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Credit / Location Line</label>
                <input
                  type="text"
                  value={draftDesign.footer.creditText}
                  onChange={(e) => updateSection('footer', { creditText: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Footer Background Color</label>
                <input
                  type="color"
                  value={draftDesign.footer.backgroundColor}
                  onChange={(e) => updateSection('footer', { backgroundColor: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#D0D5DD]"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 text-xs pt-1">
                {(
                  [
                    ['showBrandColumn', 'Show Brand Column'],
                    ['showQuickLinks', 'Show Quick Links'],
                    ['showInfoLinks', 'Show Information Links'],
                    ['showSocialIcons', 'Show Social Links'],
                    ['showNewsletterBox', 'Show Mini Newsletter Signup'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(draftDesign.footer[k])}
                      onChange={(e) => updateSection('footer', { [k]: e.target.checked })}
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>
          </CmsCard>

          <div className="grid md:grid-cols-2 gap-4">
            <CmsCard
              title="Footer Quick Links"
              actions={
                <button
                  type="button"
                  onClick={() =>
                    setFooterQuickLinks((p) => [
                      ...p,
                      { id: `fql-${Date.now()}`, label: 'Articles', href: '/articles', visible: true },
                    ])
                  }
                  className={CMS_BTN_SECONDARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Link</span>
                </button>
              }
            >
              <div className="space-y-2">
                {footerQuickLinks.map((lnk, idx) => (
                  <div key={lnk.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={lnk.label}
                      onChange={(e) =>
                        setFooterQuickLinks((p) => p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                      }
                      className={CMS_INPUT_CLS}
                    />
                    <input
                      type="text"
                      value={lnk.href}
                      onChange={(e) =>
                        setFooterQuickLinks((p) => p.map((x, i) => (i === idx ? { ...x, href: e.target.value } : x)))
                      }
                      className={CMS_INPUT_CLS}
                    />
                    <button
                      type="button"
                      onClick={() => setFooterQuickLinks((p) => p.filter((_, i) => i !== idx))}
                      className="text-[#B42318] p-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </CmsCard>

            <CmsCard
              title="Footer Information Links"
              actions={
                <button
                  type="button"
                  onClick={() =>
                    setFooterInfoLinks((p) => [
                      ...p,
                      { id: `fil-${Date.now()}`, label: 'Privacy Policy', href: '/privacy-policy', visible: true },
                    ])
                  }
                  className={CMS_BTN_SECONDARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Link</span>
                </button>
              }
            >
              <div className="space-y-2">
                {footerInfoLinks.map((lnk, idx) => (
                  <div key={lnk.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={lnk.label}
                      onChange={(e) =>
                        setFooterInfoLinks((p) => p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                      }
                      className={CMS_INPUT_CLS}
                    />
                    <input
                      type="text"
                      value={lnk.href}
                      onChange={(e) =>
                        setFooterInfoLinks((p) => p.map((x, i) => (i === idx ? { ...x, href: e.target.value } : x)))
                      }
                      className={CMS_INPUT_CLS}
                    />
                    <button
                      type="button"
                      onClick={() => setFooterInfoLinks((p) => p.filter((_, i) => i !== idx))}
                      className="text-[#B42318] p-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </CmsCard>
          </div>
        </div>
      )}

      {/* 6. Typography */}
      {tab === 'typography' && (
        <CmsCard title="Typography & Multilingual Nepali / English Scale">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                ['headingFont', 'Heading Font Family'],
                ['bodyFont', 'Body Font Family'],
                ['nepaliFont', 'Nepali / Devanagari Font'],
                ['h1Size', 'Article H1 Size'],
                ['h2Size', 'Section H2 Size'],
                ['bodySize', 'Site Body Base Size'],
                ['articleBodySize', 'Article Reading Font Size'],
                ['lineHeight', 'Reading Line Height'],
                ['paragraphSpacing', 'Paragraph Spacing'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs font-semibold mb-1">{label}</label>
                <input
                  type="text"
                  value={draftDesign.typography[field]}
                  onChange={(e) => updateSection('typography', { [field]: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
            ))}
          </div>
        </CmsCard>
      )}

      {/* 7. Colors & Theme */}
      {tab === 'colors' && (
        <CmsCard title="Color Palette (Light & Dark Surfaces)">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {(
              [
                ['primaryBlue', 'Primary Brand Blue'],
                ['deepNavy', 'Deep Navy'],
                ['accentSky', 'Accent Sky'],
                ['pageBackground', 'Light Page Background'],
                ['cardSurface', 'Light Card Surface'],
                ['borderColor', 'Light Border Color'],
                ['primaryText', 'Primary Text'],
                ['secondaryText', 'Secondary Text'],
                ['linkColor', 'Hyperlink Color'],
                ['buttonBg', 'Primary Button Background'],
                ['buttonText', 'Primary Button Text'],
                ['darkPageBg', 'Dark Mode Page BG'],
                ['darkSurface', 'Dark Mode Card Surface'],
                ['darkText', 'Dark Mode Text'],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="p-2.5 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-1.5">
                <label className="block text-[11.5px] font-semibold">{label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draftDesign.colors[field]}
                    onChange={(e) => updateSection('colors', { [field]: e.target.value })}
                    className="w-10 h-8 rounded border border-[#D0D5DD]"
                  />
                  <input
                    type="text"
                    value={draftDesign.colors[field]}
                    onChange={(e) => updateSection('colors', { [field]: e.target.value })}
                    className={`${CMS_INPUT_CLS} h-8 font-mono text-xs`}
                  />
                </div>
              </div>
            ))}
          </div>
        </CmsCard>
      )}

      {/* 8. Layout & Spacing */}
      {tab === 'layout' && (
        <CmsCard title="Global Container & Grid Spacing">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Max Site Width (px)</label>
              <input
                type="number"
                value={draftDesign.layout.containerWidthPx}
                onChange={(e) => updateSection('layout', { containerWidthPx: Number(e.target.value) })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Article Reading Column Width (px)</label>
              <input
                type="number"
                value={draftDesign.layout.articleReadingWidthPx}
                onChange={(e) => updateSection('layout', { articleReadingWidthPx: Number(e.target.value) })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Card Border Radius (px)</label>
              <input
                type="number"
                value={draftDesign.layout.cardRadiusPx}
                onChange={(e) => updateSection('layout', { cardRadiusPx: Number(e.target.value) })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Section Gap (px)</label>
              <input
                type="number"
                value={draftDesign.layout.sectionGapPx}
                onChange={(e) => updateSection('layout', { sectionGapPx: Number(e.target.value) })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Shadow Depth</label>
              <select
                value={draftDesign.layout.shadowDepth}
                onChange={(e) =>
                  updateSection('layout', { shadowDepth: e.target.value as 'none' | 'subtle' | 'elevated' })
                }
                className={CMS_INPUT_CLS}
              >
                <option value="none">Flat (None)</option>
                <option value="subtle">Subtle Editorial</option>
                <option value="elevated">Elevated Cards</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Archive Grid Columns</label>
              <select
                value={draftDesign.layout.gridColumns}
                onChange={(e) => updateSection('layout', { gridColumns: Number(e.target.value) as 2 | 3 })}
                className={CMS_INPUT_CLS}
              >
                <option value={2}>2 Columns</option>
                <option value={3}>3 Columns</option>
              </select>
            </div>
          </div>
        </CmsCard>
      )}

      {/* 9. Page Templates */}
      {tab === 'page-templates' && (
        <CmsCard title="Public Page Template Matrix">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SIDEBAR_TEMPLATES.map((tpl) => {
              const cfg = sidebarConfig.templates?.[tpl.key];
              return (
                <div
                  key={tpl.key}
                  className="p-3.5 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-2"
                >
                  <div className="font-display font-bold text-xs text-[#101828] dark:text-white">{tpl.label}</div>
                  <div className="text-[11px] text-[#667085] dark:text-slate-400">
                    Sidebar: {cfg?.enabled === false ? 'Full Width (Hidden)' : `${cfg?.placement || 'right'} (${cfg?.sticky !== false ? 'Sticky' : 'Static'})`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSidebarTpl(tpl.key);
                      setTab('sidebars');
                    }}
                    className="text-xs font-semibold text-[#155EEF] hover:underline"
                  >
                    Configure Sidebar & Widgets →
                  </button>
                </div>
              );
            })}
          </div>
        </CmsCard>
      )}

      {/* 10. Sidebars */}
      {tab === 'sidebars' && (
        <CmsCard title="Page Sidebar Layout & Widget Controls">
          <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-4">
            <div className="space-y-1.5 border-r border-[#E4E7EC] dark:border-[#123661] pr-3">
              {SIDEBAR_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => setSelectedSidebarTpl(tpl.key)}
                  className={`w-full px-3 py-2 rounded-lg text-left text-xs font-semibold ${
                    selectedSidebarTpl === tpl.key
                      ? 'bg-[#155EEF] text-white'
                      : 'hover:bg-[#F2F4F7] dark:hover:bg-[#0A2547]'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              <div className="grid sm:grid-cols-4 gap-3 text-xs">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={activeSidebarSettings.enabled}
                    onChange={(e) => updateSelectedSidebar({ enabled: e.target.checked })}
                  />
                  <span>Enable Sidebar</span>
                </label>
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={activeSidebarSettings.sticky}
                    onChange={(e) => updateSelectedSidebar({ sticky: e.target.checked })}
                  />
                  <span>Sticky on Scroll</span>
                </label>
                <select
                  value={activeSidebarSettings.placement}
                  onChange={(e) => updateSelectedSidebar({ placement: e.target.value as 'left' | 'right' })}
                  className={CMS_INPUT_CLS}
                >
                  <option value="right">Right Sidebar</option>
                  <option value="left">Left Sidebar</option>
                </select>
                <select
                  value={activeSidebarSettings.mobileBehavior}
                  onChange={(e) =>
                    updateSelectedSidebar({ mobileBehavior: e.target.value as 'bottom' | 'top' | 'hidden' })
                  }
                  className={CMS_INPUT_CLS}
                >
                  <option value="bottom">Mobile: Below Content</option>
                  <option value="top">Mobile: Above Content</option>
                  <option value="hidden">Mobile: Hidden</option>
                </select>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold">Sidebar Widgets</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {ALL_SIDEBAR_WIDGETS.map((w) => {
                    const existing = activeSidebarSettings.widgets.find((item) => item.id === w.id);
                    const enabled = Boolean(existing?.enabled);
                    return (
                      <label
                        key={w.id}
                        className="p-2.5 rounded-lg border border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between text-xs cursor-pointer"
                      >
                        <span className="font-medium">{w.label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const next = activeSidebarSettings.widgets.some((x) => x.id === w.id)
                              ? activeSidebarSettings.widgets.map((x) =>
                                  x.id === w.id ? { ...x, enabled: e.target.checked } : x
                                )
                              : [...activeSidebarSettings.widgets, { id: w.id, label: w.label, enabled: e.target.checked }];
                            updateSelectedSidebar({ widgets: next });
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </CmsCard>
      )}

      {/* 11. Buttons & Media */}
      {tab === 'buttons' && (
        <CmsCard title="Buttons, Badges & Image Defaults">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Button Style</label>
              <select
                value={draftDesign.buttons.buttonStyle}
                onChange={(e) =>
                  updateSection('buttons', { buttonStyle: e.target.value as 'solid' | 'outline' | 'soft' })
                }
                className={CMS_INPUT_CLS}
              >
                <option value="solid">Solid Filled</option>
                <option value="outline">Crisp Outline</option>
                <option value="soft">Soft Tinted</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Button Radius (px)</label>
              <input
                type="number"
                value={draftDesign.buttons.buttonRadiusPx}
                onChange={(e) => updateSection('buttons', { buttonRadiusPx: Number(e.target.value) })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Image Crop</label>
              <select
                value={draftDesign.buttons.imageCropDefault}
                onChange={(e) => updateSection('buttons', { imageCropDefault: e.target.value as 'cover' | 'contain' })}
                className={CMS_INPUT_CLS}
              >
                <option value="cover">Cover (Edge-to-Edge)</option>
                <option value="contain">Contain (Full Frame)</option>
              </select>
            </div>
          </div>
        </CmsCard>
      )}

      {/* 12. Social Links */}
      {tab === 'social' && (
        <CmsCard
          title="Official Social Media Profiles"
          actions={
            <button
              type="button"
              onClick={() =>
                setSocialLinks((p) => [
                  ...p,
                  {
                    id: `soc-${Date.now()}`,
                    platform: 'youtube',
                    label: 'YouTube',
                    url: 'https://youtube.com',
                    color: '#DC2626',
                    visible: true,
                    order: p.length + 1,
                  },
                ])
              }
              className={CMS_BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Profile</span>
            </button>
          }
        >
          <div className="space-y-2.5">
            {socialLinks.map((soc, idx) => (
              <div
                key={soc.id}
                className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] grid sm:grid-cols-[130px_140px_1fr_auto_auto] gap-2.5 items-center"
              >
                <select
                  value={soc.platform}
                  onChange={(e) =>
                    setSocialLinks((p) =>
                      p.map((x, i) => (i === idx ? { ...x, platform: e.target.value as SocialLinkItem['platform'] } : x))
                    )
                  }
                  className={CMS_INPUT_CLS}
                >
                  <option value="facebook">Facebook</option>
                  <option value="instagram">Instagram</option>
                  <option value="youtube">YouTube</option>
                  <option value="tiktok">TikTok</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="x">X / Twitter</option>
                </select>
                <input
                  type="text"
                  value={soc.label}
                  onChange={(e) =>
                    setSocialLinks((p) => p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                  }
                  className={CMS_INPUT_CLS}
                />
                <input
                  type="url"
                  value={soc.url}
                  onChange={(e) =>
                    setSocialLinks((p) => p.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)))
                  }
                  className={CMS_INPUT_CLS}
                />
                <label className="inline-flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={soc.visible}
                    onChange={(e) =>
                      setSocialLinks((p) => p.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x)))
                    }
                  />
                  <span>Show</span>
                </label>
                <button
                  type="button"
                  onClick={() => setSocialLinks((p) => p.filter((_, i) => i !== idx))}
                  className={CMS_BTN_DANGER}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </CmsCard>
      )}

      {/* 13. Responsive */}
      {tab === 'responsive' && (
        <CmsCard title="Responsive Navigation & Mobile Experience">
          <div className="grid sm:grid-cols-2 gap-4 max-w-2xl">
            <div>
              <label className="block text-xs font-semibold mb-1">Mobile Menu Presentation</label>
              <select
                value={draftDesign.header.mobileMenuStyle}
                onChange={(e) => updateSection('header', { mobileMenuStyle: e.target.value as 'drawer' | 'dropdown' })}
                className={CMS_INPUT_CLS}
              >
                <option value="drawer">Slide Drawer (Recommended)</option>
                <option value="dropdown">Full-Width Dropdown</option>
              </select>
            </div>
            <div className="flex items-end">
              <button type="button" onClick={() => { setPreviewViewport('mobile'); setPreviewOpen(true); }} className={CMS_BTN_PRIMARY}>
                <Smartphone className="w-4 h-4" />
                <span>Inspect 390px Mobile Preview</span>
              </button>
            </div>
          </div>
        </CmsCard>
      )}

      {/* 14. Dark Mode */}
      {tab === 'dark-mode' && (
        <CmsCard title="Dark Mode Preferences">
          <div className="space-y-3 max-w-xl text-xs">
            <div>
              <label className="block font-semibold mb-1">Default Visitor Mode</label>
              <select
                value={draftDesign.darkMode.defaultMode}
                onChange={(e) =>
                  updateSection('darkMode', { defaultMode: e.target.value as 'light' | 'dark' | 'system' })
                }
                className={CMS_INPUT_CLS}
              >
                <option value="light">Light Mode Default</option>
                <option value="dark">Dark Mode Default</option>
                <option value="system">Follow Visitor System Preference</option>
              </select>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draftDesign.darkMode.enabled}
                onChange={(e) => updateSection('darkMode', { enabled: e.target.checked })}
              />
              <span>Enable Dark Theme Stylesheet</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draftDesign.darkMode.allowVisitorToggle}
                onChange={(e) => updateSection('darkMode', { allowVisitorToggle: e.target.checked })}
              />
              <span>Allow visitors to switch theme in site header</span>
            </label>
          </div>
        </CmsCard>
      )}

      {/* 15. Custom CSS */}
      {tab === 'custom-css' && (
        <CmsCard title="Scoped Custom CSS Overrides (Public Website Only)">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={draftDesign.customCss.enabled}
                onChange={(e) => updateSection('customCss', { enabled: e.target.checked })}
              />
              <span>Enable Custom Public CSS</span>
            </label>
            <textarea
              rows={10}
              value={draftDesign.customCss.cssText}
              onChange={(e) => updateSection('customCss', { cssText: e.target.value })}
              placeholder="/* Optional custom public CSS rules */"
              className={`${CMS_TEXTAREA_CLS} font-mono text-xs`}
            />
          </div>
        </CmsCard>
      )}

      {/* 16. Version History */}
      {tab === 'history' && (
        <CmsCard title="Template Revision History">
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">No published template revisions recorded yet. Click Publish Template Live to snapshot your design.</p>
          ) : (
            <div className="space-y-2.5">
              {history.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold">v{rev.version} · {rev.note || 'Published Snapshot'}</div>
                    <div className="text-[11px] text-[#667085]">
                      {rev.editorName} · {new Date(rev.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await client.restoreTemplateRevision(rev.id);
                      setDraftDesign(res.draftDesign);
                      setToast({ type: 'ok', text: `Loaded v${rev.version} into Template Draft.` });
                    }}
                    className={CMS_BTN_SECONDARY}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Load into Draft</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </CmsCard>
      )}

      {/* Media Picker for Identity Images */}
      <MediaPickerModal
        open={Boolean(mediaTarget)}
        title="Select Brand Media Asset"
        folder="branding"
        client={client}
        onClose={() => setMediaTarget(null)}
        onSelect={(asset) => {
          if (mediaTarget) updateSection('identity', { [mediaTarget]: asset.url });
        }}
      />

      {/* Responsive Live Template Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex flex-col">
          <div className="bg-[#061B38] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
            <span className="text-xs font-semibold">Template Draft Preview ({previewViewport})</span>
            <div className="flex items-center gap-2">
              {(['desktop', 'tablet', 'mobile'] as const).map((vp) => {
                const Icon = vp === 'desktop' ? Monitor : vp === 'tablet' ? Tablet : Smartphone;
                return (
                  <button
                    key={vp}
                    type="button"
                    onClick={() => setPreviewViewport(vp)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold inline-flex items-center gap-1 ${
                      previewViewport === vp ? 'bg-[#155EEF] text-white' : 'bg-[#03152D] text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="capitalize">{vp}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setPreviewDark((v) => !v)}
                className="px-2.5 py-1 rounded bg-[#03152D] text-xs font-semibold inline-flex items-center gap-1"
              >
                {previewDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{previewDark ? 'Light' : 'Dark'}</span>
              </button>
              <button type="button" onClick={() => setPreviewOpen(false)} className="px-3 py-1 rounded bg-white text-[#061B38] text-xs font-bold">
                Close
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 flex justify-center">
            <div
              className={`w-full rounded-2xl overflow-hidden border shadow-2xl transition-all ${
                previewViewport === 'mobile' ? 'max-w-[390px]' : previewViewport === 'tablet' ? 'max-w-[780px]' : 'max-w-5xl'
              }`}
              style={{
                backgroundColor: previewDark ? draftDesign.colors.darkPageBg : draftDesign.colors.pageBackground,
                color: previewDark ? draftDesign.colors.darkText : draftDesign.colors.primaryText,
                borderColor: previewDark ? draftDesign.colors.darkBorder : draftDesign.colors.borderColor,
              }}
            >
              {/* Simulated Header */}
              <div
                className="px-6 flex items-center justify-between border-b"
                style={{
                  height: `${draftDesign.header.heightPx}px`,
                  backgroundColor: previewDark
                    ? draftDesign.header.darkBackgroundColor
                    : draftDesign.header.backgroundColor,
                  borderColor: previewDark ? draftDesign.colors.darkBorder : draftDesign.colors.borderColor,
                }}
              >
                <div className="flex items-center gap-2.5">
                  {draftDesign.header.showLogo && (
                    <img
                      src={previewDark ? draftDesign.identity.darkLogoUrl : draftDesign.identity.logoUrl}
                      alt="Logo"
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  )}
                  <div>
                    <div className="font-display font-bold text-sm">{draftDesign.identity.siteName}</div>
                    {draftDesign.header.showTagline && (
                      <div className="text-[10.5px] opacity-70">{draftDesign.identity.tagline}</div>
                    )}
                  </div>
                </div>
                <div className="hidden md:flex items-center gap-4 text-xs font-semibold">
                  {navigation.filter((n) => n.visible).slice(0, 6).map((n) => (
                    <span key={n.id}>{n.label}</span>
                  ))}
                </div>
                {draftDesign.header.ctaVisible && (
                  <span
                    className="px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: draftDesign.colors.buttonBg,
                      color: draftDesign.colors.buttonText,
                      borderRadius: `${draftDesign.buttons.buttonRadiusPx}px`,
                    }}
                  >
                    {draftDesign.header.ctaLabel}
                  </span>
                )}
              </div>

              {/* Simulated Sample Card Grid */}
              <div className="p-8 space-y-6">
                <div
                  className="p-6 border"
                  style={{
                    backgroundColor: previewDark ? draftDesign.colors.darkSurface : draftDesign.colors.cardSurface,
                    borderColor: previewDark ? draftDesign.colors.darkBorder : draftDesign.colors.borderColor,
                    borderRadius: `${draftDesign.layout.cardRadiusPx}px`,
                  }}
                >
                  <h2 className="font-display font-bold mb-2" style={{ fontSize: draftDesign.typography.h2Size }}>
                    Typography & Surface Preview
                  </h2>
                  <p style={{ fontSize: draftDesign.typography.bodySize, lineHeight: draftDesign.typography.lineHeight }}>
                    नमस्ते! Welcome to {draftDesign.identity.siteName}. Your selected colors, fonts, card radii, and button styles update immediately here before publishing live.
                  </p>
                </div>
              </div>

              {/* Simulated Footer */}
              <div
                className="px-6 py-6 text-xs"
                style={{
                  backgroundColor: previewDark
                    ? draftDesign.footer.darkBackgroundColor
                    : draftDesign.footer.backgroundColor,
                  color: draftDesign.footer.textColor,
                }}
              >
                <div className="flex flex-wrap justify-between gap-4">
                  <span>{draftDesign.footer.copyrightText}</span>
                  <span>{draftDesign.footer.creditText}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default TemplateEditorPage;
