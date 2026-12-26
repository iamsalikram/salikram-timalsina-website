import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Camera,
  Check,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  LayoutTemplate,
  Mail,
  MessageSquareHeart,
  Monitor,
  Plus,
  Quote,
  Redo2,
  RotateCcw,
  Save,
  Share2,
  Smartphone,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { AdminModuleKey } from '../../shared/types';
import { DEFAULT_V2_SITE_CONFIG } from '../../shared/v2Defaults';
import type { V2SiteConfig } from '../../shared/v2Types';
import { VisualImageField, type VisualImageApi } from './VisualImageField';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_HELPER_CLS,
  CMS_INPUT_CLS,
  CMS_LABEL_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
} from '../components/admin/CmsUi';

export type WebsiteSectionTab =
  | 'header-menu'
  | 'left-sidebar'
  | 'right-sidebar'
  | 'contact'
  | 'footer'
  | 'legal';

export function isWebsiteSectionTab(tab?: string | null): tab is WebsiteSectionTab {
  return (
    tab === 'header-menu' ||
    tab === 'left-sidebar' ||
    tab === 'right-sidebar' ||
    tab === 'contact' ||
    tab === 'footer' ||
    tab === 'legal'
  );
}

const TAB_TITLES: Record<WebsiteSectionTab, { title: string; subtitle: string; previewPath: string }> = {
  'header-menu': {
    title: 'Header & Menu',
    subtitle: 'Manage the 6 clean navigation links, order, and bilingual labels across the sticky header.',
    previewPath: '/',
  },
  'left-sidebar': {
    title: 'Left Sidebar — Personal Corner',
    subtitle: 'Curate the Author Box, Thought of the Day, Editor’s Picks, Photo of the Day, and Currently Reading.',
    previewPath: '/',
  },
  'right-sidebar': {
    title: 'Right Sidebar — Social Media',
    subtitle: 'Control Connect With Me and the embedded social media posts shown beside your articles.',
    previewPath: '/',
  },
  contact: {
    title: 'Contact Page',
    subtitle: 'Edit Contact page banner, intro copy, official email display, and Guestbook visibility.',
    previewPath: '/contact',
  },
  footer: {
    title: 'Footer',
    subtitle: 'Update footer tagline, email/social link visibility, and auto-updating copyright.',
    previewPath: '/',
  },
  legal: {
    title: 'Legal Pages',
    subtitle: 'Edit Privacy Policy, Terms of Use, and Disclaimer content in English & Nepali.',
    previewPath: '/privacy-policy',
  },
};

export function WebsiteSectionSplitEditor({
  sectionTab,
  draft,
  isDirty,
  canUndo,
  canRedo,
  saving,
  publishing,
  banner,
  api,
  flash,
  onUndo,
  onRedo,
  onBackToOverview,
  onUpdateDraft,
  onSaveDraft,
  onPublish,
  onOpenPreview,
  onNavigateModule,
}: {
  sectionTab: WebsiteSectionTab;
  draft: V2SiteConfig;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saving: boolean;
  publishing: boolean;
  banner: { kind: 'ok' | 'err'; text: string } | null;
  api: VisualImageApi;
  flash: (kind: 'ok' | 'err', text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onBackToOverview: () => void;
  onUpdateDraft: (updater: (prev: V2SiteConfig) => V2SiteConfig) => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  onOpenPreview: () => void;
  onNavigateModule: (mod: AdminModuleKey, opts?: { tab?: string }) => void;
}) {
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [legalSubTab, setLegalSubTab] = useState<'privacy' | 'terms' | 'disclaimer'>('privacy');
  const [newThoughtText, setNewThoughtText] = useState('');
  const [newThoughtTextNe, setNewThoughtTextNe] = useState('');
  const [newThoughtAuthor, setNewThoughtAuthor] = useState('Salikram Timalsina');

  const meta = TAB_TITLES[sectionTab];
  const headerNav = draft.headerNav || DEFAULT_V2_SITE_CONFIG.headerNav || [];
  const left = draft.leftSidebar || DEFAULT_V2_SITE_CONFIG.leftSidebar!;
  const right = draft.rightSidebar || DEFAULT_V2_SITE_CONFIG.rightSidebar!;
  const footer = draft.footerConfig || DEFAULT_V2_SITE_CONFIG.footerConfig!;
  const contact = draft.contactPageConfig || DEFAULT_V2_SITE_CONFIG.contactPageConfig!;
  const legal = draft.legalContent || DEFAULT_V2_SITE_CONFIG.legalContent!;
  const yearNow = new Date().getFullYear();

  const updateLeft = (patch: Partial<NonNullable<V2SiteConfig['leftSidebar']>>) =>
    onUpdateDraft((p) => ({
      ...p,
      leftSidebar: { ...(p.leftSidebar || DEFAULT_V2_SITE_CONFIG.leftSidebar!), ...patch },
    }));

  const updateRight = (patch: Partial<NonNullable<V2SiteConfig['rightSidebar']>>) =>
    onUpdateDraft((p) => ({
      ...p,
      rightSidebar: { ...(p.rightSidebar || DEFAULT_V2_SITE_CONFIG.rightSidebar!), ...patch },
    }));

  const updateFooter = (patch: Partial<NonNullable<V2SiteConfig['footerConfig']>>) =>
    onUpdateDraft((p) => ({
      ...p,
      footerConfig: { ...(p.footerConfig || DEFAULT_V2_SITE_CONFIG.footerConfig!), ...patch },
    }));

  const updateContact = (patch: Partial<NonNullable<V2SiteConfig['contactPageConfig']>>) =>
    onUpdateDraft((p) => ({
      ...p,
      contactPageConfig: { ...(p.contactPageConfig || DEFAULT_V2_SITE_CONFIG.contactPageConfig!), ...patch },
    }));

  const moveNavItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= headerNav.length) return;
    const copy = [...headerNav];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onUpdateDraft((p) => ({ ...p, headerNav: copy }));
  };

  const renderLivePreviewPane = () => {
    if (sectionTab === 'header-menu') {
      return (
        <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] overflow-hidden shadow-sm">
          <div className="px-4 py-3 border-b border-[#E5E9EE] dark:border-[#1E3552] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src={draft.assets.logoLightUrl || '/assets/salikram/branding/logo-portrait.png'}
                alt={draft.siteDisplayName}
                className="w-8 h-8 rounded-full object-cover border border-[#D1D9E0]"
              />
              <span className="font-v2-serif font-bold text-[15px] text-[#081B32] dark:text-white">
                {draft.siteDisplayName || 'Salikram Timalsina'}
              </span>
            </div>
            <nav className="flex flex-wrap items-center gap-1.5 text-[12px]">
              {headerNav
                .filter((item) => item.visible !== false)
                .map((item, idx) => (
                  <span
                    key={item.id}
                    className={`px-2 py-1 rounded font-medium ${
                      idx === 0
                        ? 'text-[#FF7000] bg-[#FFF4EB]'
                        : 'text-[#334155] dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </span>
                ))}
            </nav>
          </div>
          <div className="p-5 bg-[#FAF8F5] dark:bg-[#061526] text-[12px] text-[#59636E] dark:text-slate-400">
            Single compact sticky bar · Search, English | नेपाली, and Light/Dark switch sit cleanly on the right.
          </div>
        </div>
      );
    }

    if (sectionTab === 'left-sidebar') {
      const enabledThoughts = (left.thoughts || []).filter((t) => t.enabled);
      const previewThought = enabledThoughts[0];
      return (
        <div className="max-w-sm mx-auto space-y-3">
          {left.showAuthorBox && (
            <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] p-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={draft.about.profileImage || '/assets/salikram/portraits/portrait-formal.webp'}
                  alt={draft.personalName}
                  className="w-11 h-11 rounded-full object-cover border border-[#FF7000]/40"
                />
                <div>
                  <p className="font-v2-serif font-bold text-[14px] text-[#081B32] dark:text-white">
                    {draft.personalName || 'Salikram Timalsina'}
                  </p>
                  <p className="text-[11px] text-[#FF7000] font-medium">About the Author</p>
                </div>
              </div>
              <p className="text-[12.5px] leading-relaxed text-[#475467] dark:text-slate-300">
                {left.authorBioSummary}
              </p>
              {left.showSignature && draft.welcome.signatureImage && (
                <img src={draft.welcome.signatureImage} alt="Signature" className="h-7 object-contain dark:invert" />
              )}
            </div>
          )}

          {left.showThoughtOfDay && previewThought && (
            <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-[#FFF9F4] dark:bg-[#0A203B] p-4 space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#FF7000]">
                Thought of the Day
              </p>
              <p className="font-v2-serif italic text-[14px] text-[#081B32] dark:text-white">
                &ldquo;{previewThought.text}&rdquo;
              </p>
              {previewThought.author && (
                <p className="text-[11px] text-[#59636E] dark:text-slate-400">— {previewThought.author}</p>
              )}
            </div>
          )}

          {left.showEditorsPicks && (
            <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] p-4 space-y-2">
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#FF7000]">
                {left.editorsPicksTitle || "Editor's Picks"}
              </p>
              <div className="space-y-1 text-[12.5px] text-[#334155] dark:text-slate-200">
                {(left.editorsPicksSlugs || []).slice(0, 3).map((slug) => (
                  <div key={slug} className="truncate py-1 border-b border-[#E5E9EE] dark:border-[#1E3552] last:border-0">
                    • {slug}
                  </div>
                ))}
              </div>
            </div>
          )}

          {left.showPhotoOfDay && left.photoOfDayUrl && (
            <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] overflow-hidden">
              <img src={left.photoOfDayUrl} alt={left.photoOfDayCaption} className="w-full h-36 object-cover" />
              <div className="p-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF7000]">
                  Photo of the Day
                </p>
                <p className="text-[12.5px] text-[#475467] dark:text-slate-300 mt-0.5">{left.photoOfDayCaption}</p>
              </div>
            </div>
          )}

          {left.showCurrentlyReading && left.currentlyReadingTitle && (
            <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] p-4">
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#FF7000]">Currently Reading</p>
              <p className="text-[13.5px] font-semibold text-[#081B32] dark:text-white mt-1">{left.currentlyReadingTitle}</p>
              {left.currentlyReadingAuthor && (
                <p className="text-[12px] text-[#59636E] dark:text-slate-400">by {left.currentlyReadingAuthor}</p>
              )}
            </div>
          )}
        </div>
      );
    }

    if (sectionTab === 'right-sidebar') {
      return (
        <div className="max-w-sm mx-auto space-y-3">
          {right.showConnectBox && (
            <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] p-4 space-y-2">
              <p className="font-v2-serif font-bold text-[15px] text-[#081B32] dark:text-white">
                {right.connectTitle || 'Connect With Me'}
              </p>
              <p className="text-[12px] text-[#59636E] dark:text-slate-400">
                Displays your active official email and configured social profile links.
              </p>
            </div>
          )}
          <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-v2-serif font-bold text-[15px] text-[#081B32] dark:text-white">
                {right.feedTitle || 'Latest From My Socials'}
              </p>
              <span className="text-[11px] font-medium text-[#FF7000]">Max {right.maxPosts || 4} posts</span>
            </div>
            <p className="text-[12px] text-[#59636E] dark:text-slate-400">
              Embedded posts from YouTube, Instagram, Facebook, TikTok, X, or LinkedIn appear in this column.
            </p>
          </div>
        </div>
      );
    }

    if (sectionTab === 'contact') {
      return (
        <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] overflow-hidden">
          <div className="relative h-28 bg-[#081B32] text-white p-4 flex flex-col justify-end">
            {draft.assets.contactBanner && (
              <img src={draft.assets.contactBanner} alt="Contact Banner" className="absolute inset-0 w-full h-full object-cover opacity-55" />
            )}
            <div className="relative z-10">
              <h4 className="font-v2-serif font-bold text-[20px]">Contact Salikram</h4>
              <p className="text-[12px] text-white/85 truncate">{contact.intro}</p>
            </div>
          </div>
          <div className="p-4 space-y-2 text-[12.5px] text-[#475467] dark:text-slate-300">
            <p>
              <strong className="text-[#081B32] dark:text-white">Email:</strong>{' '}
              {contact.officialEmail || 'info@salikramtimalsina.com.np'}
            </p>
            <p>
              <strong className="text-[#081B32] dark:text-white">Guestbook:</strong>{' '}
              {draft.pageVisibility?.guestbook !== false ? 'Visible below contact form' : 'Hidden'}
            </p>
          </div>
        </div>
      );
    }

    if (sectionTab === 'footer') {
      return (
        <div className="rounded-xl bg-[#081B32] text-white p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[12px]">
            <div className="space-y-1.5">
              <p className="font-v2-serif font-bold text-[15px]">{draft.siteDisplayName || 'Salikram Timalsina'}</p>
              <p className="text-slate-300 text-[11.5px]">{footer.tagline}</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#FF9C4D] uppercase text-[10.5px]">Information</p>
              <p className="text-slate-300">About Me · Contact · Privacy Policy · Disclaimer · Terms of Use · Sitemap · RSS Feed</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#FF9C4D] uppercase text-[10.5px]">Connect</p>
              {footer.showEmail && <p className="text-slate-300">{contact.officialEmail || 'info@salikramtimalsina.com.np'}</p>}
              {footer.showSocials && <p className="text-slate-400">Official social profile links</p>}
            </div>
          </div>
          <div className="pt-3 border-t border-white/10 text-[11.5px] text-slate-300">
            {(footer.copyrightText || '© {year} Salikram Timalsina. All Rights Reserved.').replace('{year}', String(yearNow))}
          </div>
        </div>
      );
    }

    // Legal preview
    const activeLegal =
      (legalSubTab === 'privacy' ? legal.privacy : legalSubTab === 'terms' ? legal.terms : legal.disclaimer) || {
        title: 'Legal Notice',
        bodyHtml: '<p>Content coming soon.</p>',
      };
    return (
      <div className="rounded-xl border border-[#D1D9E0] dark:border-[#1E3552] bg-white dark:bg-[#0A203B] p-5 space-y-3">
        <span className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#FF7000]">
          {legalSubTab === 'privacy' ? '/privacy-policy' : legalSubTab === 'terms' ? '/terms-of-service' : '/disclaimer'}
        </span>
        <h4 className="font-v2-serif font-bold text-[20px] text-[#081B32] dark:text-white">
          {activeLegal.title}
        </h4>
        <div
          className="text-[13px] leading-relaxed text-[#475467] dark:text-slate-300 prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: activeLegal.bodyHtml || '<p>Enter legal text on the left.</p>' }}
        />
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1E3552] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToOverview}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] text-[13px] font-medium text-[#1F2328] dark:text-white hover:bg-[#F6F8FA] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Pages</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-[20px] font-semibold text-[#1F2328] dark:text-white truncate">{meta.title}</h1>
            <p className="text-[12.5px] text-[#59636E] dark:text-slate-400 truncate">{meta.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={onUndo}
            className="w-8 h-8 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-200 hover:bg-[#F6F8FA] disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={onRedo}
            className="w-8 h-8 rounded-lg border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center text-[#59636E] dark:text-slate-200 hover:bg-[#F6F8FA] disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobilePreviewOpen((v) => !v)}
            className={`${CMS_BTN_SECONDARY} lg:hidden`}
          >
            <Eye className="w-4 h-4" />
            <span>{mobilePreviewOpen ? 'Hide Preview' : 'Preview'}</span>
          </button>
          <button type="button" onClick={onSaveDraft} disabled={saving} className={CMS_BTN_SECONDARY}>
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button type="button" onClick={onOpenPreview} className={`${CMS_BTN_SECONDARY} hidden sm:inline-flex`}>
            <Monitor className="w-3.5 h-3.5" />
            <span>Full Preview</span>
          </button>
          <button type="button" onClick={onPublish} disabled={publishing} className={CMS_BTN_PRIMARY}>
            <Check className="w-3.5 h-3.5" />
            <span>{publishing ? 'Publishing...' : 'Publish'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-2.5 rounded-lg text-[13px] font-medium border ${
            banner.kind === 'ok'
              ? 'bg-[#DAFBE1]/60 border-[#ACEEBB] text-[#1A7F37]'
              : 'bg-[#FFEBE9]/70 border-[#FFCECB] text-[#CF222E]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* 50/50 Split Desktop Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Editor Controls (50% = 6 cols) */}
        <div className="lg:col-span-6 space-y-4">
          {sectionTab === 'header-menu' && (
            <CmsCard
              title="Top Navigation Links (Max 6)"
              subtitle="Keep the main bar calm and clutter-free."
              actions={
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDraft((p) => ({
                      ...p,
                      headerNav: [...(DEFAULT_V2_SITE_CONFIG.headerNav || [])],
                    }))
                  }
                  className={CMS_BTN_SECONDARY}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset 6 Defaults</span>
                </button>
              }
            >
              <div className="space-y-2.5">
                {headerNav.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[#FF7000]">
                        Link {idx + 1} · {item.href}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveNavItem(idx, -1)}
                          className="w-7 h-7 rounded border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === headerNav.length - 1}
                          onClick={() => moveNavItem(idx, 1)}
                          className="w-7 h-7 rounded border border-[#D1D9E0] dark:border-[#1E3552] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <label className="inline-flex items-center gap-1.5 text-[12px] ml-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.visible !== false}
                            onChange={(e) => {
                              const next = [...headerNav];
                              next[idx] = { ...item, visible: e.target.checked };
                              onUpdateDraft((p) => ({ ...p, headerNav: next }));
                            }}
                            className="w-4 h-4 accent-[#FF7000]"
                          />
                          <span>Show</span>
                        </label>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        aria-label="English label"
                        placeholder="English Label"
                        value={item.label}
                        onChange={(e) => {
                          const next = [...headerNav];
                          next[idx] = { ...item, label: e.target.value };
                          onUpdateDraft((p) => ({ ...p, headerNav: next }));
                        }}
                        className={CMS_INPUT_CLS}
                      />
                      <input
                        aria-label="Nepali label"
                        placeholder="नेपाली Label"
                        value={item.labelNe || ''}
                        onChange={(e) => {
                          const next = [...headerNav];
                          next[idx] = { ...item, labelNe: e.target.value };
                          onUpdateDraft((p) => ({ ...p, headerNav: next }));
                        }}
                        className={CMS_INPUT_CLS}
                      />
                      <input
                        aria-label="Route path"
                        placeholder="/route"
                        value={item.href}
                        onChange={(e) => {
                          const next = [...headerNav];
                          next[idx] = { ...item, href: e.target.value };
                          onUpdateDraft((p) => ({ ...p, headerNav: next }));
                        }}
                        className={CMS_INPUT_CLS}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CmsCard>
          )}

          {sectionTab === 'left-sidebar' && (
            <>
              <CmsCard title="About the Author Box" subtitle="Shown at the top of the Left Personal Corner.">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={left.showAuthorBox}
                        onChange={(e) => updateLeft({ showAuthorBox: e.target.checked })}
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                      <span>Show Author Box</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={left.showSignature}
                        onChange={(e) => updateLeft({ showSignature: e.target.checked })}
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                      <span>Show Personal Signature</span>
                    </label>
                  </div>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Short Bio Summary (English)</span>
                    <textarea
                      rows={3}
                      className={CMS_TEXTAREA_CLS}
                      value={left.authorBioSummary}
                      onChange={(e) => updateLeft({ authorBioSummary: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Short Bio Summary (नेपाली)</span>
                    <textarea
                      rows={2}
                      className={CMS_TEXTAREA_CLS}
                      value={left.authorBioSummaryNe || ''}
                      onChange={(e) => updateLeft({ authorBioSummaryNe: e.target.value })}
                    />
                  </label>
                </div>
              </CmsCard>

              <CmsCard
                title="Thought of the Day"
                subtitle="Automatically rotates daily from your list or pins a chosen thought."
                actions={
                  <label className="inline-flex items-center gap-1.5 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={left.showThoughtOfDay}
                      onChange={(e) => updateLeft({ showThoughtOfDay: e.target.checked })}
                      className="w-4 h-4 accent-[#FF7000]"
                    />
                    <span>Show Widget</span>
                  </label>
                }
              >
                <div className="space-y-3">
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Rotation Mode</span>
                    <select
                      value={left.thoughtMode}
                      onChange={(e) => updateLeft({ thoughtMode: e.target.value as 'daily_auto' | 'manual' })}
                      className={CMS_INPUT_CLS}
                    >
                      <option value="daily_auto">Rotate Automatically Every Day</option>
                      <option value="manual">Pin Selected Thought Manually</option>
                    </select>
                  </label>

                  <div className="space-y-2">
                    {(left.thoughts || []).map((t, idx) => (
                      <div
                        key={t.id}
                        className="rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={t.enabled}
                              onChange={(e) => {
                                const next = [...(left.thoughts || [])];
                                next[idx] = { ...t, enabled: e.target.checked };
                                updateLeft({ thoughts: next });
                              }}
                              className="w-4 h-4 accent-[#FF7000]"
                            />
                            <span>{left.thoughtMode === 'manual' && idx === 0 ? 'Active Pinned' : 'Included'}</span>
                          </label>
                          <div className="flex items-center gap-1">
                            {left.thoughtMode === 'manual' && (
                              <button
                                type="button"
                                onClick={() => updateLeft({ manualThoughtId: t.id })}
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                                  left.manualThoughtId === t.id
                                    ? 'bg-[#FF7000] text-white'
                                    : 'border border-[#D1D9E0] dark:border-[#1E3552]'
                                }`}
                              >
                                {left.manualThoughtId === t.id ? 'Pinned' : 'Pin'}
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Remove thought"
                              onClick={() =>
                                updateLeft({ thoughts: (left.thoughts || []).filter((x) => x.id !== t.id) })
                              }
                              className="text-red-500 p-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <input
                          value={t.text}
                          onChange={(e) => {
                            const next = [...(left.thoughts || [])];
                            next[idx] = { ...t, text: e.target.value };
                            updateLeft({ thoughts: next });
                          }}
                          placeholder="English quote"
                          className={CMS_INPUT_CLS}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            value={t.textNe || ''}
                            onChange={(e) => {
                              const next = [...(left.thoughts || [])];
                              next[idx] = { ...t, textNe: e.target.value };
                              updateLeft({ thoughts: next });
                            }}
                            placeholder="नेपाली quote"
                            className={CMS_INPUT_CLS}
                          />
                          <input
                            value={t.author || ''}
                            onChange={(e) => {
                              const next = [...(left.thoughts || [])];
                              next[idx] = { ...t, author: e.target.value };
                              updateLeft({ thoughts: next });
                            }}
                            placeholder="Author"
                            className={CMS_INPUT_CLS}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg bg-[#F6F8FA] dark:bg-[#08192E] p-3 space-y-2 border border-dashed border-[#D1D9E0] dark:border-[#1E3552]">
                    <span className="text-[12px] font-semibold flex items-center gap-1.5">
                      <Quote className="w-3.5 h-3.5 text-[#FF7000]" />
                      Add New Thought
                    </span>
                    <input
                      value={newThoughtText}
                      onChange={(e) => setNewThoughtText(e.target.value)}
                      placeholder="Quote text (English)..."
                      className={CMS_INPUT_CLS}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={newThoughtTextNe}
                        onChange={(e) => setNewThoughtTextNe(e.target.value)}
                        placeholder="नेपाली अनुवाद (optional)..."
                        className={CMS_INPUT_CLS}
                      />
                      <input
                        value={newThoughtAuthor}
                        onChange={(e) => setNewThoughtAuthor(e.target.value)}
                        placeholder="Author"
                        className={CMS_INPUT_CLS}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newThoughtText.trim()) return;
                        updateLeft({
                          thoughts: [
                            ...(left.thoughts || []),
                            {
                              id: `thought-${Date.now().toString(36)}`,
                              text: newThoughtText.trim(),
                              textNe: newThoughtTextNe.trim(),
                              author: newThoughtAuthor.trim() || 'Salikram Timalsina',
                              enabled: true,
                            },
                          ],
                        });
                        setNewThoughtText('');
                        setNewThoughtTextNe('');
                      }}
                      className={CMS_BTN_SECONDARY}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Thought</span>
                    </button>
                  </div>
                </div>
              </CmsCard>

              <CmsCard
                title="Editor’s Picks, Photo of the Day & Currently Reading"
                subtitle="Configure the remaining Personal Corner cards."
              >
                <div className="space-y-4">
                  <div className="space-y-2 pb-3 border-b border-[#E5E9EE] dark:border-[#1E3552]">
                    <label className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={left.showEditorsPicks}
                        onChange={(e) => updateLeft({ showEditorsPicks: e.target.checked })}
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                      <span>Show Editor’s Picks (up to 3 featured article slugs)</span>
                    </label>
                    <input
                      value={(left.editorsPicksSlugs || []).join(', ')}
                      onChange={(e) =>
                        updateLeft({
                          editorsPicksSlugs: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 3),
                        })
                      }
                      placeholder="article-slug-1, article-slug-2, article-slug-3"
                      className={CMS_INPUT_CLS}
                    />
                  </div>

                  <div className="space-y-2.5 pb-3 border-b border-[#E5E9EE] dark:border-[#1E3552]">
                    <label className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={left.showPhotoOfDay}
                        onChange={(e) => updateLeft({ showPhotoOfDay: e.target.checked })}
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                      <span>Show Photo of the Day</span>
                    </label>
                    <VisualImageField
                      label="Photo of the Day"
                      whereUsed="Featured photograph inside Left Sidebar"
                      value={left.photoOfDayUrl || ''}
                      originalUrl={DEFAULT_V2_SITE_CONFIG.leftSidebar?.photoOfDayUrl}
                      onChange={(url) => updateLeft({ photoOfDayUrl: url })}
                      recommendedDimensions="800 × 600 px"
                      aspectRatio="4:3"
                      folder="photography"
                      api={api}
                      flash={flash}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={left.photoOfDayCaption || ''}
                        onChange={(e) => updateLeft({ photoOfDayCaption: e.target.value })}
                        placeholder="Photo caption (English)"
                        className={CMS_INPUT_CLS}
                      />
                      <input
                        value={left.photoOfDayCaptionNe || ''}
                        onChange={(e) => updateLeft({ photoOfDayCaptionNe: e.target.value })}
                        placeholder="Photo caption (नेपाली)"
                        className={CMS_INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(left.currentlyReading?.visible)}
                        onChange={(e) => updateLeft({ currentlyReading: { title: left.currentlyReading?.title || '', author: left.currentlyReading?.author || '', note: left.currentlyReading?.note || '', visible: e.target.checked } })}
                        className="w-4 h-4 accent-[#FF7000]"
                      />
                      <span>Show Currently Reading Box (optional)</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={left.currentlyReading?.title || ''}
                        onChange={(e) => updateLeft({ currentlyReading: { ...(left.currentlyReading || { title: '', author: '', visible: true }), title: e.target.value } })}
                        placeholder="Book title"
                        className={CMS_INPUT_CLS}
                      />
                      <input
                        value={left.currentlyReading?.author || ''}
                        onChange={(e) => updateLeft({ currentlyReading: { ...(left.currentlyReading || { title: '', author: '', visible: true }), author: e.target.value } })}
                        placeholder="Author"
                        className={CMS_INPUT_CLS}
                      />
                    </div>
                    <input
                      value={left.currentlyReading?.note || ''}
                      onChange={(e) => updateLeft({ currentlyReading: { ...(left.currentlyReading || { title: '', author: '', visible: true }), note: e.target.value } })}
                      placeholder="Short personal note about the book"
                      className={CMS_INPUT_CLS}
                    />
                  </div>
                </div>
              </CmsCard>
            </>
          )}

          {sectionTab === 'right-sidebar' && (
            <CmsCard
              title="Social Media Sidebar Settings"
              subtitle="Control headings, visibility, and how many embedded posts appear in the Right Sidebar."
            >
              <div className="space-y-3.5">
                <label className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={right.enabled}
                    onChange={(e) => updateRight({ enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#FF7000]"
                  />
                  <span>Enable Right Sidebar &amp; Embedded Social Feeds</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Connect Heading (EN)</span>
                    <input
                      value={right.connectTitle || ''}
                      onChange={(e) => updateRight({ connectTitle: e.target.value })}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Connect Heading (NE)</span>
                    <input
                      value={right.connectTitleNe || ''}
                      onChange={(e) => updateRight({ connectTitleNe: e.target.value })}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Social Feed Heading (EN)</span>
                    <input
                      value={right.latestTitle || ''}
                      onChange={(e) => updateRight({ latestTitle: e.target.value })}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                  <label className="block">
                    <span className={CMS_LABEL_CLS}>Social Feed Heading (NE)</span>
                    <input
                      value={right.latestTitleNe || ''}
                      onChange={(e) => updateRight({ latestTitleNe: e.target.value })}
                      className={CMS_INPUT_CLS}
                    />
                  </label>
                </div>

                <label className="block">
                  <span className={CMS_LABEL_CLS}>Max Posts Displayed in Sidebar ({right.maxPosts || 4})</span>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    value={right.maxPosts || 4}
                    onChange={(e) => updateRight({ maxPosts: Number(e.target.value) })}
                    className="w-full accent-[#FF7000]"
                  />
                </label>

                <div className="pt-2 border-t border-[#E5E9EE] dark:border-[#1E3552] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateModule('social-wall')}
                    className={CMS_BTN_PRIMARY}
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Manage Social Accounts &amp; Embedded Posts →</span>
                  </button>
                </div>
              </div>
            </CmsCard>
          )}

          {sectionTab === 'contact' && (
            <CmsCard title="Contact &amp; Guestbook Page" subtitle="Configure your public Contact page copy, banner, and Guestbook.">
              <div className="space-y-4">
                <VisualImageField
                  label="Contact Banner Photo"
                  whereUsed="Header background on /contact"
                  value={draft.assets.contactBanner || ''}
                  originalUrl={DEFAULT_V2_SITE_CONFIG.assets.contactBanner}
                  onChange={(url) =>
                    onUpdateDraft((p) => ({ ...p, assets: { ...p.assets, contactBanner: url } }))
                  }
                  recommendedDimensions="1920 × 640 px"
                  aspectRatio="3:1"
                  folder="backgrounds"
                  previewSurface="dark"
                  api={api}
                  flash={flash}
                />
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Public Contact Email Displayed</span>
                  <input
                    value={draft.publicContactEmail || ''}
                    onChange={(e) => onUpdateDraft((p) => ({ ...p, publicContactEmail: e.target.value }))}
                    className={CMS_INPUT_CLS}
                  />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Intro Text (English)</span>
                  <textarea
                    rows={3}
                    value={contact.intro || ''}
                    onChange={(e) => updateContact({ intro: e.target.value })}
                    className={CMS_TEXTAREA_CLS}
                  />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Intro Text (नेपाली)</span>
                  <textarea
                    rows={2}
                    value={contact.introNe || ''}
                    onChange={(e) => updateContact({ introNe: e.target.value })}
                    className={CMS_TEXTAREA_CLS}
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E9EE] dark:border-[#1E3552]">
                  <label className="inline-flex items-center gap-2 text-[13px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.pageVisibility?.guestbook !== false}
                      onChange={(e) =>
                        onUpdateDraft((p) => ({
                          ...p,
                          pageVisibility: { ...(p.pageVisibility || {}), guestbook: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-[#FF7000]"
                    />
                    <span>Show Public Guestbook on Contact Page</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => onNavigateModule('messages', { tab: 'guestbook' })}
                    className={CMS_BTN_SECONDARY}
                  >
                    <MessageSquareHeart className="w-4 h-4" />
                    <span>Moderate Guestbook →</span>
                  </button>
                </div>
              </div>
            </CmsCard>
          )}

          {sectionTab === 'footer' && (
            <CmsCard title="Footer Settings" subtitle="Customize your public website footer copy, visibility toggles, and dynamic copyright.">
              <div className="space-y-3.5">
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Footer Tagline (English)</span>
                  <input
                    value={footer.tagline || ''}
                    onChange={(e) => updateFooter({ tagline: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Footer Tagline (नेपाली)</span>
                  <input
                    value={footer.taglineNe || ''}
                    onChange={(e) => updateFooter({ taglineNe: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Copyright Template (use {'{year}'} for current year)</span>
                  <input
                    value={footer.copyrightTemplate || '© {year} Salikram Timalsina. All Rights Reserved.'}
                    onChange={(e) => updateFooter({ copyrightTemplate: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </label>
                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={footer.showEmail !== false}
                      onChange={(e) => updateFooter({ showEmail: e.target.checked })}
                      className="w-4 h-4 accent-[#FF7000]"
                    />
                    <span>Show Official Email</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-[13px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={footer.showSocials !== false}
                      onChange={(e) => updateFooter({ showSocials: e.target.checked })}
                      className="w-4 h-4 accent-[#FF7000]"
                    />
                    <span>Show Social Links</span>
                  </label>
                </div>
                <p className={CMS_HELPER_CLS}>
                  Information links include About Me, Contact, Privacy Policy, Disclaimer, Terms of Use, Sitemap, and RSS Feed.
                </p>
              </div>
            </CmsCard>
          )}

          {sectionTab === 'legal' && (
            <CmsCard title="Legal Pages Content" subtitle="Keep Privacy Policy, Terms of Use, and Disclaimer clear and accurate.">
              <div className="space-y-3.5">
                <div className="flex flex-wrap gap-1.5 border-b border-[#E5E9EE] dark:border-[#1E3552] pb-2">
                  {(
                    [
                      ['privacy', 'Privacy Policy'],
                      ['terms', 'Terms of Use'],
                      ['disclaimer', 'Disclaimer'],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLegalSubTab(id)}
                      className={`px-3 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer ${
                        legalSubTab === id
                          ? 'bg-[#FF7000] text-white'
                          : 'bg-[#F6F8FA] dark:bg-[#08192E] text-[#59636E] dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {(['privacy', 'terms', 'disclaimer'] as const).map((key) => {
                  if (legalSubTab !== key) return null;
                  const htmlKey = key === 'privacy' ? 'privacyHtml' : key === 'terms' ? 'termsHtml' : 'disclaimerHtml';
                  const htmlValue = legal[htmlKey] || '';
                  return (
                    <div key={key} className="space-y-3">
                      <label className="block">
                        <span className={CMS_LABEL_CLS}>HTML Content ({key.toUpperCase()})</span>
                        <textarea
                          rows={12}
                          value={htmlValue}
                          onChange={(e) =>
                            onUpdateDraft((p) => ({
                              ...p,
                              legalContent: {
                                ...(p.legalContent || DEFAULT_V2_SITE_CONFIG.legalContent!),
                                [htmlKey]: e.target.value,
                              },
                            }))
                          }
                          className={CMS_TEXTAREA_CLS}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </CmsCard>
          )}
        </div>

        {/* Right Live Preview Pane (50% = 6 cols on Desktop, collapsible on Mobile) */}
        <div className={`${mobilePreviewOpen ? 'block' : 'hidden'} lg:block lg:col-span-6 lg:sticky lg:top-20 space-y-3`}>
          <div className="rounded-xl bg-[#F6F8FA] dark:bg-[#08192E] border border-[#D1D9E0]/80 dark:border-[#1E3552] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1F2328] dark:text-white">
                <Eye className="w-4 h-4 text-[#FF7000]" />
                <span>Live Preview</span>
              </div>
              <a
                href={meta.previewPath}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#C24900] dark:text-[#FF9C4D] hover:underline"
              >
                <span>Open Public Route</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            {renderLivePreviewPane()}
          </div>
        </div>
      </div>
    </div>
  );
}
