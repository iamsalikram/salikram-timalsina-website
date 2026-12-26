import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Compass,
  Eye,
  FolderOpen,
  Globe,
  Languages,
  MessageSquare,
  Plus,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { AdminModuleKey, MediaAssetRecord, SiteSettings } from '../../../shared/types';
import { V2_BASE_DICT } from '../../../shared/v2I18nDict';
import { DEFAULT_V2_SITE_CONFIG, mergeV2SiteConfig } from '../../../shared/v2Defaults';
import { extractSiteIdentityPatch } from '../../../shared/v2Identity';
import { parseSocialPostUrl } from '../../../shared/socialEmbeds';
import type {
  GuestbookEntryRecord,
  LifeLatelyItemRecord,
  LifeLatelyItemType,
  LiteratureWorkRecord,
  SocialPlatformKey,
  SocialPostRecord,
  TranslationOverrideRecord,
  TravelDestinationRecord,
  V2JourneyMilestone,
  V2SiteConfig,
  WebsiteVersionRevisionRecord,
} from '../../../shared/v2Types';
import type { createAdminClient } from '../../api';
import { createV2AdminClient } from '../../v2Api';
import { V2SocialEmbedPostCard } from '../components/V2SocialEmbeds';
import { VisualImageField } from '../../admin/VisualImageField';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_HELPER_CLS,
  CMS_INPUT_CLS,
  CMS_LABEL_CLS,
  ModuleTabs,
} from '../../components/admin/CmsUi';

const INPUT_CLS = CMS_INPUT_CLS;
const BTN_PRIMARY = CMS_BTN_PRIMARY;
const BTN_SECONDARY = CMS_BTN_SECONDARY;
const CARD_CLS =
  'rounded-xl bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1E3552] p-4';

type V2Api = ReturnType<typeof createV2AdminClient>;
type FlashFn = (kind: 'ok' | 'err', text: string) => void;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function MediaUrlUploadField({
  label,
  value,
  onChange,
  api,
  flash,
  folder = 'site',
  accept = 'image/*',
  previewImage = true,
  placeholder = '/assets/... or upload a file',
}: {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  api: V2Api;
  flash: FlashFn;
  folder?: string;
  accept?: string;
  previewImage?: boolean;
  placeholder?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaItems, setMediaItems] = useState<MediaAssetRecord[]>([]);
  const [mediaQuery, setMediaQuery] = useState('');

  const openLibrary = async () => {
    setPickerOpen(true);
    setMediaLoading(true);
    try {
      const items = await api.listMedia();
      setMediaItems(Array.isArray(items) ? items : []);
    } catch (err) {
      flash('err', (err as Error).message || 'Could not load Media Library.');
    } finally {
      setMediaLoading(false);
    }
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      flash('err', 'Please choose a file smaller than 10 MB.');
      return;
    }
    setUploading(true);
    try {
      const base64Data = await readFileAsBase64(file);
      const uploaded = await api.uploadMedia({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder,
        altText: label,
      });
      onChange(uploaded.url);
      flash('ok', `Uploaded "${uploaded.fileName}" successfully.`);
    } catch (err) {
      flash('err', (err as Error).message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const filteredMedia = mediaItems.filter((item) => {
    const q = mediaQuery.trim().toLowerCase();
    if (accept === 'application/pdf') {
      if (!/pdf/i.test(item.mimeType || item.fileName || item.url)) return false;
    } else if (accept.includes('image')) {
      if (item.mimeType && !item.mimeType.startsWith('image/') && !/\.(png|jpe?g|webp|gif|svg|ico)(\?|$)/i.test(item.url)) {
        return false;
      }
    }
    if (!q) return true;
    return (
      String(item.fileName || '').toLowerCase().includes(q) ||
      String(item.altText || '').toLowerCase().includes(q) ||
      String(item.folder || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-1.5 text-xs">
      <span className="font-semibold text-[#0B1930] dark:text-slate-200">{label}</span>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        {previewImage && value && /\.(png|jpe?g|webp|gif|svg|ico)(\?|$)/i.test(value) && (
          <img
            src={value}
            alt={label}
            className="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB] dark:border-[#1C3554] shrink-0 bg-slate-100"
          />
        )}
        <input
          type="text"
          className={INPUT_CLS}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={openLibrary}
          className={`${BTN_SECONDARY} shrink-0 whitespace-nowrap`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Library</span>
        </button>
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className={`${BTN_SECONDARY} shrink-0 whitespace-nowrap`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'Uploading...' : 'Upload'}</span>
        </button>
      </div>

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Choose ${label} from Media Library`}
        >
          <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-xl bg-white dark:bg-[#0D223B] border border-[#D1D9E0] dark:border-[#1C3554] shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#D1D9E0] dark:border-[#1C3554] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white">Select from Media Library</h3>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">Replacing: {label}</p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0B1930] dark:hover:text-white"
                aria-label="Close Media Library picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-[#E5E7EB] dark:border-[#1C3554]">
              <input
                type="search"
                className={INPUT_CLS}
                placeholder="Search by file name, alt text, or folder..."
                value={mediaQuery}
                onChange={(e) => setMediaQuery(e.target.value)}
              />
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {mediaLoading ? (
                <p className="text-xs text-[#64748B] py-8 text-center">Loading Media Library...</p>
              ) : filteredMedia.length === 0 ? (
                <p className="text-xs text-[#64748B] py-8 text-center">
                  No matching assets found. Use Upload to add a new file.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {filteredMedia.map((item) => {
                    const isImg =
                      (item.mimeType && item.mimeType.startsWith('image/')) ||
                      /\.(png|jpe?g|webp|gif|svg|ico)(\?|$)/i.test(item.url);
                    const selected = value === item.url;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onChange(item.url);
                          setPickerOpen(false);
                          flash('ok', `Selected "${item.fileName}" for ${label}.`);
                        }}
                        className={`text-left rounded-xl border overflow-hidden transition-colors ${
                          selected
                            ? 'border-[#FF7000] ring-2 ring-[#FF7000]/30'
                            : 'border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000]'
                        }`}
                      >
                        <div className="aspect-square bg-slate-100 dark:bg-[#081B32] flex items-center justify-center overflow-hidden">
                          {isImg ? (
                            <img src={item.url} alt={item.altText || item.fileName} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[11px] font-bold text-[#64748B] uppercase">
                              {(item.fileName.split('.').pop() || 'FILE').slice(0, 5)}
                            </span>
                          )}
                        </div>
                        <div className="p-2">
                          <p className="text-[11px] font-semibold text-[#0B1930] dark:text-white truncate">{item.fileName}</p>
                          <p className="text-[10px] text-[#64748B] truncate">{item.folder || 'library'}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionBanner({
  title,
  subtitle,
  icon: Icon,
  actions,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
}) {
  return (
    <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[24px] leading-[1.25] font-semibold tracking-[-0.015em] text-[#1F2328] dark:text-white truncate">{title}</h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0 sm:shrink-0">{actions}</div>}
    </div>
  );
}

export function V2AdminModuleView({
  moduleKey,
  activeTab,
  onTabChange,
  client,
  previewDemo,
  token,
  onPreviewV2,
  onDataChanged,
  embedded,
}: {
  moduleKey: AdminModuleKey;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  client?: ReturnType<typeof createAdminClient>;
  previewDemo: boolean;
  token?: string | null;
  onPreviewV2: () => void;
  onDataChanged: () => void;
  embedded?: boolean;
}) {
  const api = useMemo(() => createV2AdminClient({ previewDemo, token }), [previewDemo, token]);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice((cur) => (cur?.text === text ? null : cur)), 5000);
  }, []);

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border ${
            notice.kind === 'err'
              ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}

      {moduleKey === 'welcome-page' && (
        <WelcomeClockPanel api={api} flash={flash} onPreviewSite={onPreviewV2} onDataChanged={onDataChanged} />
      )}
      {moduleKey === 'site-identity' && (
        <SiteIdentityPanel api={api} flash={flash} onPreviewSite={onPreviewV2} onDataChanged={onDataChanged} />
      )}
      {moduleKey === 'about-manager' && (
        <AboutManagerPanel api={api} flash={flash} onPreviewSite={onPreviewV2} onDataChanged={onDataChanged} />
      )}
      {moduleKey === 'literature' && <LiteraturePanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'travel' && <TravelPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'social-wall' && (
        <SocialWallPanel
          api={api}
          client={client}
          activeTab={activeTab}
          onTabChange={onTabChange}
          flash={flash}
          onDataChanged={onDataChanged}
        />
      )}
      {moduleKey === 'guestbook' && (
        <GuestbookPanel api={api} flash={flash} onDataChanged={onDataChanged} embedded={embedded} />
      )}
      {moduleKey === 'life-lately' && <LifeLatelyPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'languages' && <LanguagesPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
    </div>
  );
}

/* ==================== 1. WELCOME PAGE MANAGER (6 TABS + LIVE PREVIEW) ==================== */
function WelcomeClockPanel({
  api,
  flash,
  onPreviewSite,
  onDataChanged,
}: {
  api: V2Api;
  flash: FlashFn;
  onPreviewSite: () => void;
  onDataChanged: () => void;
}) {
  const [cfg, setCfg] = useState<V2SiteConfig>(() => mergeV2SiteConfig(null));
  const [revisions, setRevisions] = useState<WebsiteVersionRevisionRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'content' | 'images' | 'appearance' | 'information' | 'animation' | 'behaviour'>('content');

  const load = useCallback(() => {
    api
      .getSiteConfig()
      .then((res) => {
        setCfg(mergeV2SiteConfig(res.draftConfig));
        setRevisions(res.revisions || []);
      })
      .catch((e) => flash('err', (e as Error).message));
  }, [api, flash]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await api.saveSiteDraft(cfg, 'Saved Welcome Page draft');
      flash('ok', 'Draft saved. Click Publish Live to update the public website.');
      load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handlePublishLive = async () => {
    setSaving(true);
    try {
      await api.publishSiteConfig(cfg, 'Published Welcome Page live');
      flash('ok', 'Welcome Page published live.');
      load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cfg.homeSections.length) return;
    const next = [...cfg.homeSections];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setCfg({ ...cfg, homeSections: next.map((s, i) => ({ ...s, order: i + 1 })) });
  };

  return (
    <div className="space-y-6">
      <SectionBanner
        title="Welcome Page Manager"
        subtitle="Customise the opening cover screen, portrait, live clock, Nepali date, weather, entrance animation, and visitor behaviour."
        icon={Globe}
        actions={
          <>
            <button type="button" onClick={onPreviewSite} className={BTN_SECONDARY}>
              <Eye className="w-4 h-4" />
              <span>Preview</span>
            </button>
            <button type="button" disabled={saving} onClick={handleSaveDraft} className={BTN_SECONDARY}>
              <Save className="w-4 h-4" />
              <span>Save Draft</span>
            </button>
            <button type="button" disabled={saving} onClick={handlePublishLive} className={BTN_PRIMARY}>
              <ShieldCheck className="w-4 h-4" />
              <span>{saving ? 'Publishing...' : 'Publish Live'}</span>
            </button>
          </>
        }
      />

      <ModuleTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'content', label: 'Content' },
          { id: 'images', label: 'Images' },
          { id: 'appearance', label: 'Appearance' },
          { id: 'information', label: 'Information' },
          { id: 'animation', label: 'Entrance Animation' },
          { id: 'behaviour', label: 'Behaviour' },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7 space-y-4">
          {tab === 'content' && (
            <div className={`${CARD_CLS} space-y-3.5`}>
              <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Welcome Text &amp; Greeting</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Eyebrow (English)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.eyebrow} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, eyebrow: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Eyebrow (नेपाली)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.eyebrowNe} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, eyebrowNe: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Headline (English)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.headline} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, headline: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Headline (नेपाली)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.headlineNe} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, headlineNe: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Enter Button (English)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.ctaLabel} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, ctaLabel: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Enter Button (नेपाली)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.ctaLabelNe} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, ctaLabelNe: e.target.value } })} />
                </label>
              </div>
              <label className="block">
                <span className={CMS_LABEL_CLS}>Subtitle (English)</span>
                <textarea rows={2} className={`${INPUT_CLS} py-3 min-h-[84px]`} value={cfg.welcome.subtitle} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, subtitle: e.target.value } })} />
              </label>
              <label className="block">
                <span className={CMS_LABEL_CLS}>Subtitle (नेपाली)</span>
                <textarea rows={2} className={`${INPUT_CLS} py-3 min-h-[84px]`} value={cfg.welcome.subtitleNe} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, subtitleNe: e.target.value } })} />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Optional Quotation (English)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.quotation || ''} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, quotation: e.target.value } })} placeholder="Add an inspiring line..." />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Optional Quotation (नेपाली)</span>
                  <input className={INPUT_CLS} value={cfg.welcome.quotationNe || ''} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, quotationNe: e.target.value } })} />
                </label>
              </div>
            </div>
          )}

          {tab === 'images' && (
            <div className={`${CARD_CLS} space-y-4`}>
              <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Welcome Cover Images</h2>
              <VisualImageField
                label="Desktop Background Image"
                whereUsed="Full-screen backdrop behind Welcome Page text"
                value={cfg.welcome.backgroundImage}
                originalUrl={DEFAULT_V2_SITE_CONFIG.welcome.backgroundImage}
                framing={cfg.imageFraming?.welcomeBackdrop}
                onFramingChange={(f) => setCfg({ ...cfg, imageFraming: { ...(cfg.imageFraming || {}), welcomeBackdrop: f } })}
                onChange={(url) => setCfg({ ...cfg, welcome: { ...cfg.welcome, backgroundImage: url } })}
                recommendedDimensions="1920 × 1080 px"
                aspectRatio="16:9"
                folder="welcome"
                previewSurface="dark"
                api={api}
                flash={flash}
              />
              <VisualImageField
                label="Mobile Background Image (Optional)"
                whereUsed="Shown on phones for sharper vertical framing"
                value={cfg.welcome.mobileBackgroundImage || ''}
                originalUrl={DEFAULT_V2_SITE_CONFIG.welcome.mobileBackgroundImage}
                framing={cfg.imageFraming?.welcomeMobileBackdrop}
                onFramingChange={(f) => setCfg({ ...cfg, imageFraming: { ...(cfg.imageFraming || {}), welcomeMobileBackdrop: f } })}
                onChange={(url) => setCfg({ ...cfg, welcome: { ...cfg.welcome, mobileBackgroundImage: url } })}
                recommendedDimensions="1080 × 1920 px"
                aspectRatio="9:16"
                folder="welcome"
                previewSurface="dark"
                api={api}
                flash={flash}
              />
              <VisualImageField
                label="Featured Portrait Image"
                whereUsed="Displayed on the Welcome Page alongside your introduction"
                value={cfg.welcome.portraitImage}
                originalUrl={DEFAULT_V2_SITE_CONFIG.welcome.portraitImage}
                framing={cfg.imageFraming?.welcomePortrait}
                onFramingChange={(f) => setCfg({ ...cfg, imageFraming: { ...(cfg.imageFraming || {}), welcomePortrait: f } })}
                onChange={(url) => setCfg({ ...cfg, welcome: { ...cfg.welcome, portraitImage: url } })}
                recommendedDimensions="800 × 1000 px"
                aspectRatio="4:5"
                folder="personal"
                previewSurface="dark"
                api={api}
                flash={flash}
              />
              <VisualImageField
                label="Mobile Portrait Image (Optional)"
                whereUsed="Separate portrait crop for phone screens"
                value={cfg.welcome.mobilePortraitImage || ''}
                onChange={(url) => setCfg({ ...cfg, welcome: { ...cfg.welcome, mobilePortraitImage: url } })}
                recommendedDimensions="800 × 800 px"
                aspectRatio="1:1"
                folder="personal"
                previewSurface="dark"
                api={api}
                flash={flash}
              />
              <VisualImageField
                label="Welcome Logo (Optional)"
                whereUsed="Replaces default emblem on the opening Welcome cover"
                value={cfg.welcome.logoImage || ''}
                onChange={(url) => setCfg({ ...cfg, welcome: { ...cfg.welcome, logoImage: url } })}
                recommendedDimensions="480 × 160 px (transparent PNG/SVG)"
                aspectRatio="3:1"
                folder="branding"
                previewSurface="dark"
                api={api}
                flash={flash}
              />
              <VisualImageField
                label="Signature Graphic"
                whereUsed="Shown beneath your portrait when enabled"
                value={cfg.welcome.signatureImage}
                onChange={(url) => setCfg({ ...cfg, welcome: { ...cfg.welcome, signatureImage: url } })}
                recommendedDimensions="600 × 180 px (transparent SVG/PNG)"
                aspectRatio="10:3"
                folder="branding"
                previewSurface="checker"
                api={api}
                flash={flash}
              />
            </div>
          )}

          {tab === 'appearance' && (
            <div className={`${CARD_CLS} space-y-4`}>
              <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Layout &amp; Visual Style</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Text Position</span>
                  <select className={INPUT_CLS} value={cfg.welcome.textPosition || 'left'} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, textPosition: e.target.value as 'left' | 'center' | 'right' } })}>
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Text Size</span>
                  <select className={INPUT_CLS} value={cfg.welcome.textSize || 'standard'} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, textSize: e.target.value as 'standard' | 'large' } })}>
                    <option value="standard">Standard</option>
                    <option value="large">Large Editorial</option>
                  </select>
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Button Style</span>
                  <select className={INPUT_CLS} value={cfg.welcome.buttonStyle || 'solid'} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, buttonStyle: e.target.value as 'solid' | 'outline' | 'pill' } })}>
                    <option value="solid">Solid Rounded</option>
                    <option value="pill">Pill</option>
                    <option value="outline">Outline</option>
                  </select>
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Text Colour</span>
                  <input type="color" className="w-full h-12 rounded-xl border border-[#D0D5DD] p-1 bg-white cursor-pointer" value={cfg.welcome.textColor || '#FFFFFF'} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, textColor: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Overlay Colour</span>
                  <input type="color" className="w-full h-12 rounded-xl border border-[#D0D5DD] p-1 bg-white cursor-pointer" value={cfg.welcome.overlayColor || '#081B32'} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, overlayColor: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Overlay Darkness ({Math.round((cfg.welcome.overlayOpacity ?? 0.55) * 100)}%)</span>
                  <input type="range" min={0} max={90} value={Math.round((cfg.welcome.overlayOpacity ?? 0.55) * 100)} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, overlayOpacity: Number(e.target.value) / 100 } })} className="w-full accent-[#FF7000] mt-3" />
                </label>
              </div>
              <div className="flex flex-wrap gap-5 pt-2">
                {(
                  [
                    ['showMainPortrait', 'Show Main Portrait (off by default)'],
                    ['showSignature', 'Show Uploaded Signature'],
                    ['showSocials', 'Show Social Links'],
                    ['showLanguageSelector', 'Show Language Selector'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        k === 'showLanguageSelector'
                          ? cfg.welcome.showLanguageSelector !== false
                          : k === 'showMainPortrait'
                            ? cfg.welcome.showMainPortrait === true
                            : Boolean(cfg.welcome[k])
                      }
                      onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, [k]: e.target.checked } })}
                      className="w-4 h-4 accent-[#FF7000]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {tab === 'information' && (
            <div className={`${CARD_CLS} space-y-4`}>
              <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Clock, Nepali Date &amp; Weather</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Timezone Mode</span>
                  <select className={INPUT_CLS} value={cfg.clockWeather.mode} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, mode: e.target.value as 'device' | 'fixed' } })}>
                    <option value="device">Visitor Device Local (Default)</option>
                    <option value="fixed">Fixed Timezone Override</option>
                  </select>
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Fixed Timezone</span>
                  <input className={INPUT_CLS} value={cfg.clockWeather.fixedTimezone} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, fixedTimezone: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Fallback Weather City</span>
                  <input className={INPUT_CLS} value={cfg.clockWeather.weatherCity} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, weatherCity: e.target.value } })} />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Temperature Unit</span>
                  <select className={INPUT_CLS} value={cfg.clockWeather.weatherUnit} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, weatherUnit: e.target.value as 'C' | 'F' } })}>
                    <option value="C">Celsius (°C)</option>
                    <option value="F">Fahrenheit (°F)</option>
                  </select>
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Hour Format</span>
                  <select className={INPUT_CLS} value={cfg.clockWeather.hourFormat} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, hourFormat: e.target.value as '12' | '24' } })}>
                    <option value="12">12-hour (AM/PM)</option>
                    <option value="24">24-hour</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-5 pt-2">
                {(
                  [
                    ['showClock', 'Show Live Clock'],
                    ['showBsDate', 'Show Nepali (BS) Date'],
                    ['showWeather', 'Show Weather Widget'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
                    <input type="checkbox" checked={cfg.welcome[k]} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, [k]: e.target.checked } })} className="w-4 h-4 accent-[#FF7000]" />
                    <span>{lbl}</span>
                  </label>
                ))}
                <label className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
                  <input type="checkbox" checked={cfg.clockWeather.weatherEnabled} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, weatherEnabled: e.target.checked } })} className="w-4 h-4 accent-[#FF7000]" />
                  <span>Enable Live Weather Feed</span>
                </label>
              </div>
            </div>
          )}

          {tab === 'animation' && (
            <div className={`${CARD_CLS} space-y-4`}>
              <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Entrance Animation</h2>
              <p className={CMS_HELPER_CLS}>Control how the Welcome Page smoothly transitions into the Homepage.</p>
              <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] cursor-pointer">
                <span className="text-[14px] font-medium">Enable Entrance Depth Motion</span>
                <input
                  type="checkbox"
                  checked={cfg.welcome.motionEnabled !== false && cfg.welcome.animationEnabled !== false}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      welcome: {
                        ...cfg.welcome,
                        motionEnabled: e.target.checked,
                        animationEnabled: e.target.checked,
                      },
                    })
                  }
                  className="w-4 h-4 accent-[#FF7000]"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] cursor-pointer">
                  <span className="text-[14px] font-medium">Auto-Enter Website</span>
                  <input
                    type="checkbox"
                    checked={cfg.welcome.autoEntryEnabled !== false}
                    onChange={(e) =>
                      setCfg({ ...cfg, welcome: { ...cfg.welcome, autoEntryEnabled: e.target.checked } })
                    }
                    className="w-4 h-4 accent-[#FF7000]"
                  />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>Auto-Entry Delay ({cfg.welcome.autoEntrySeconds ?? 3} s)</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={cfg.welcome.autoEntrySeconds ?? 3}
                    onChange={(e) =>
                      setCfg({ ...cfg, welcome: { ...cfg.welcome, autoEntrySeconds: Number(e.target.value) } })
                    }
                    className="w-full accent-[#FF7000] mt-2"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                {(
                  [
                    ['showPauseResume', 'Show Pause / Resume'],
                    ['showProgressBar', 'Show Progress Line'],
                    ['backgroundZoom', 'Subtle Background Zoom'],
                    ['homeReveal', 'Smooth Homepage Reveal'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.welcome[k] !== false}
                      onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, [k]: e.target.checked } })}
                      className="w-4 h-4 accent-[#FF7000]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {tab === 'behaviour' && (
            <div className="space-y-4">
              <div className={`${CARD_CLS} space-y-3.5`}>
                <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Visitor Behaviour</h2>
                <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] cursor-pointer">
                  <span className="text-[14px] font-medium">Enable Welcome Page</span>
                  <input type="checkbox" checked={cfg.welcome.enabled} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, enabled: e.target.checked } })} className="w-4 h-4 accent-[#FF7000]" />
                </label>
                <label className="block">
                  <span className={CMS_LABEL_CLS}>When to show Welcome Page</span>
                  <select className={INPUT_CLS} value={cfg.welcome.displayMode || 'first_visit'} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, displayMode: e.target.value as 'first_visit' | 'every_session' | 'disabled' } })}>
                    <option value="first_visit">First visit only (Recommended)</option>
                    <option value="every_session">Once per browser session</option>
                    <option value="disabled">Never automatically (accessible at /welcome)</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
                  <input type="checkbox" checked={cfg.welcome.showSkipOption} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, showSkipOption: e.target.checked } })} className="w-4 h-4 accent-[#FF7000]" />
                  <span>Show &ldquo;Skip next time&rdquo; option</span>
                </label>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        window.sessionStorage.removeItem('st_entered_space');
                        window.localStorage.removeItem('st_skip_welcome');
                      } catch {
                        // ignore storage errors
                      }
                      flash('ok', 'Welcome screen reset for this browser. Open /welcome or Home to replay.');
                    }}
                    className="h-10 px-4 rounded-xl border border-[#D0D5DD] dark:border-[#1E3552] text-[14px] font-semibold text-[#1F2328] dark:text-white hover:border-[#FF7000]"
                  >
                    Replay Welcome Screen
                  </button>
                </div>
              </div>

              <div className={`${CARD_CLS} space-y-2.5`}>
                <h3 className="text-[16px] font-semibold text-[#1F2328] dark:text-white">Homepage Section Order &amp; Visibility</h3>
                <div className="space-y-1.5">
                  {[...cfg.homeSections].sort((a, b) => a.order - b.order).map((sec, idx) => (
                    <div key={sec.id} className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border border-[#D1D9E0]/80 dark:border-[#1E3552] bg-[#F9FAFB] dark:bg-[#081B32]">
                      <span className="text-[14px] font-medium text-[#1F2328] dark:text-white">
                        {idx + 1}. {sec.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => moveSection(idx, -1)} className="w-7 h-7 rounded-md border border-[#D0D5DD] dark:border-[#1E3552] flex items-center justify-center hover:border-[#FF7000] cursor-pointer" aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => moveSection(idx, 1)} className="w-7 h-7 rounded-md border border-[#D0D5DD] dark:border-[#1E3552] flex items-center justify-center hover:border-[#FF7000] cursor-pointer" aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                        <input
                          type="checkbox"
                          checked={sec.visible}
                          onChange={(e) => {
                            const next = cfg.homeSections.map((s) => (s.id === sec.id ? { ...s, visible: e.target.checked } : s));
                            setCfg({ ...cfg, homeSections: next });
                          }}
                          className="w-4 h-4 accent-[#FF7000]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Welcome Cover Preview */}
        <div className="xl:col-span-5 space-y-4 xl:sticky xl:top-16">
          <div className={`${CARD_CLS} space-y-2.5`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1F2328] dark:text-white">Live Welcome Preview</h3>
              <span className="text-[12px] text-[#59636E] dark:text-slate-400">Updates as you edit</span>
            </div>
            <div className="relative rounded-xl overflow-hidden bg-[#081B32] text-white min-h-[300px] flex items-center p-5">
              {cfg.welcome.backgroundImage && (
                <img src={cfg.welcome.backgroundImage} alt="Welcome background" className="absolute inset-0 w-full h-full object-cover" />
              )}
              <div
                className="absolute inset-0"
                style={{ backgroundColor: cfg.welcome.overlayColor || '#081B32', opacity: cfg.welcome.overlayOpacity ?? 0.55 }}
              />
              <div className="relative z-10 w-full flex flex-col sm:flex-row items-center justify-between gap-4">
                <div
                  className={`space-y-2 flex-1 ${
                    cfg.welcome.textPosition === 'center' ? 'text-center' : cfg.welcome.textPosition === 'right' ? 'text-right' : 'text-left'
                  }`}
                  style={{ color: cfg.welcome.textColor || '#FFFFFF' }}
                >
                  {cfg.welcome.logoImage && <img src={cfg.welcome.logoImage} alt="Welcome logo" className="h-7 object-contain mb-1.5" />}
                  <p className="text-[12px] uppercase tracking-[0.14em] opacity-85 font-medium">{cfg.welcome.eyebrow}</p>
                  <h4 className={`font-v2-serif font-bold leading-tight ${cfg.welcome.textSize === 'large' ? 'text-[26px]' : 'text-[22px]'}`}>
                    {cfg.welcome.headline}
                  </h4>
                  <p className="text-[13px] opacity-90 line-clamp-3">{cfg.welcome.subtitle}</p>
                  {cfg.welcome.quotation && <p className="text-[12px] italic opacity-80">“{cfg.welcome.quotation}”</p>}
                  <div className="pt-1.5">
                    <span
                      className={`inline-block px-4 py-2 text-[13px] font-medium ${
                        cfg.welcome.buttonStyle === 'outline'
                          ? 'border-2 border-[#FF7000] rounded-lg'
                          : cfg.welcome.buttonStyle === 'pill'
                            ? 'bg-[#FF7000] rounded-full'
                            : 'bg-[#FF7000] rounded-lg'
                      }`}
                    >
                      {cfg.welcome.ctaLabel || 'Enter Website'}
                    </span>
                  </div>
                </div>
                {cfg.welcome.portraitImage && (
                  <img src={cfg.welcome.portraitImage} alt="Portrait" className="w-20 h-28 rounded-lg object-cover border border-white/30 shadow-lg shrink-0" />
                )}
              </div>
            </div>
          </div>

          <div className={CARD_CLS}>
            <h3 className="text-[16px] font-semibold text-[#1F2328] dark:text-white mb-2">Recent Revisions</h3>
            {revisions.length === 0 ? (
              <p className="text-[13px] text-[#59636E] dark:text-slate-400">No configuration changes recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E5E9EE] dark:divide-[#1E3552] text-[13px]">
                {revisions.slice(0, 6).map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold uppercase text-[12px] text-[#FF7000] mr-1.5">{r.action}</span>
                      <span className="text-[#1F2328] dark:text-white truncate">{r.note || 'Updated configuration'}</span>
                    </div>
                    <span className="text-[12px] text-[#59636E] dark:text-slate-400 tabular-nums shrink-0">{r.createdAt.slice(0, 10)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== 2. SITE IDENTITY & BRANDING MANAGER (6 TABS) ==================== */
function SiteIdentityPanel({
  api,
  flash,
  onPreviewSite,
  onDataChanged,
}: {
  api: V2Api;
  flash: FlashFn;
  onPreviewSite: () => void;
  onDataChanged: () => void;
}) {
  const [cfg, setCfg] = useState<V2SiteConfig>(() => mergeV2SiteConfig(null));
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'basic' | 'logos' | 'personal' | 'signature' | 'icons' | 'social'>('basic');
  const touchedBannersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    api.getSiteConfig().then((res) => setCfg(mergeV2SiteConfig(res.draftConfig))).catch((e) => flash('err', (e as Error).message));
  }, [api, flash]);

  const handleSave = async (publish: boolean) => {
    setSaving(true);
    try {
      const identityPatch = extractSiteIdentityPatch(cfg, {
        touchedBannerKeys: Array.from(touchedBannersRef.current),
      });
      if (publish) {
        await api.publishSiteConfig(
          identityPatch,
          'Published Site Identity & branding assets live',
          'identity'
        );
        touchedBannersRef.current.clear();
        flash('ok', 'Site Identity published live without publishing unrelated drafts.');
      } else {
        await api.saveSiteDraft(identityPatch, 'Saved Site Identity draft', 'identity');
        flash('ok', 'Site Identity draft saved.');
      }
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const setAsset = (key: keyof V2SiteConfig['assets'], url: string, isBanner = false) => {
    if (isBanner) touchedBannersRef.current.add(String(key));
    setCfg((prev) => ({ ...prev, assets: { ...prev.assets, [key]: url } }));
  };

  return (
    <div className="space-y-6">
      <SectionBanner
        title="Site Identity & Branding"
        subtitle="Manage your website name, logos for light and dark surfaces, personal photos, signature, browser icons, and social sharing image."
        icon={Sparkles}
        actions={
          <>
            <button type="button" onClick={onPreviewSite} className={BTN_SECONDARY}>
              <Eye className="w-4 h-4" />
              <span>Preview</span>
            </button>
            <button type="button" disabled={saving} onClick={() => handleSave(false)} className={BTN_SECONDARY}>
              <Save className="w-4 h-4" />
              <span>Save Draft</span>
            </button>
            <button type="button" disabled={saving} onClick={() => handleSave(true)} className={BTN_PRIMARY}>
              <ShieldCheck className="w-4 h-4" />
              <span>{saving ? 'Publishing...' : 'Publish Live'}</span>
            </button>
          </>
        }
      />

      <ModuleTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'basic', label: 'Basic Information' },
          { id: 'logos', label: 'Logos' },
          { id: 'personal', label: 'Personal Images' },
          { id: 'signature', label: 'Signature' },
          { id: 'icons', label: 'Website Icons' },
          { id: 'social', label: 'Social Sharing' },
        ]}
      />

      {tab === 'basic' && (
        <div className={`${CARD_CLS} space-y-4`}>
          <h2 className="text-[18px] font-semibold text-[#1F2328] dark:text-white">Basic Website Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block">
              <span className={CMS_LABEL_CLS}>Website Display Name</span>
              <input className={INPUT_CLS} value={cfg.siteDisplayName || ''} onChange={(e) => setCfg({ ...cfg, siteDisplayName: e.target.value })} placeholder="Salikram Timalsina — Digital Space" />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Personal Name (English)</span>
              <input className={INPUT_CLS} value={cfg.personalName || ''} onChange={(e) => setCfg({ ...cfg, personalName: e.target.value })} />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Personal Name (नेपाली)</span>
              <input className={INPUT_CLS} value={cfg.personalNameNe || ''} onChange={(e) => setCfg({ ...cfg, personalNameNe: e.target.value })} />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Professional Title</span>
              <input className={INPUT_CLS} value={cfg.professionalTitle || ''} onChange={(e) => setCfg({ ...cfg, professionalTitle: e.target.value })} />
            </label>
            <label className="block md:col-span-2">
              <span className={CMS_LABEL_CLS}>Tagline</span>
              <input className={INPUT_CLS} value={cfg.tagline || ''} onChange={(e) => setCfg({ ...cfg, tagline: e.target.value })} />
            </label>
            <label className="block md:col-span-2">
              <span className={CMS_LABEL_CLS}>Short Introduction</span>
              <textarea rows={2} className={`${INPUT_CLS} py-3 min-h-[88px]`} value={cfg.introduction || ''} onChange={(e) => setCfg({ ...cfg, introduction: e.target.value })} />
            </label>
            <label className="block md:col-span-2">
              <span className={CMS_LABEL_CLS}>Website Description</span>
              <textarea rows={2} className={`${INPUT_CLS} py-3 min-h-[88px]`} value={cfg.websiteDescription || ''} onChange={(e) => setCfg({ ...cfg, websiteDescription: e.target.value })} />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Public Contact Email</span>
              <input className={INPUT_CLS} value={cfg.publicContactEmail} onChange={(e) => setCfg({ ...cfg, publicContactEmail: e.target.value })} />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Public Location</span>
              <input className={INPUT_CLS} value={cfg.publicLocation || ''} onChange={(e) => setCfg({ ...cfg, publicLocation: e.target.value })} placeholder="Kathmandu, Nepal" />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Copyright Text</span>
              <input className={INPUT_CLS} value={cfg.copyrightText || ''} onChange={(e) => setCfg({ ...cfg, copyrightText: e.target.value })} placeholder="© {year} Salikram Timalsina" />
            </label>
            <label className="block">
              <span className={CMS_LABEL_CLS}>Default Website Language</span>
              <select className={INPUT_CLS} value={cfg.defaultLocale} onChange={(e) => setCfg({ ...cfg, defaultLocale: e.target.value as 'en' | 'ne' })}>
                <option value="en">English</option>
                <option value="ne">नेपाली (Nepali)</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
              <input type="checkbox" checked={cfg.enableNepaliNumerals} onChange={(e) => setCfg({ ...cfg, enableNepaliNumerals: e.target.checked })} className="w-4 h-4 accent-[#FF7000]" />
              <span>Use Nepali numerals in नेपाली mode</span>
            </label>
            <label className="inline-flex items-center gap-2 text-[14px] font-normal cursor-pointer">
              <input type="checkbox" checked={cfg.enableDarkModeToggle} onChange={(e) => setCfg({ ...cfg, enableDarkModeToggle: e.target.checked })} className="w-4 h-4 accent-[#FF7000]" />
              <span>Allow visitors to toggle Light/Dark Mode</span>
            </label>
          </div>
        </div>
      )}

      {tab === 'logos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            { key: 'primaryLogoUrl' as const, label: 'Primary Logo (Circular Portrait)', whereUsed: 'Main circular portrait logo inherited across header, footer, welcome, and mobile.', surface: 'checker' as const, dim: '512 × 512 px' },
            { key: 'logoLightUrl' as const, label: 'Light Header Logo', whereUsed: 'Displayed on light backgrounds such as the main white header.', surface: 'light' as const, dim: '520 × 140 px' },
            { key: 'logoDarkUrl' as const, label: 'Dark Header Logo', whereUsed: 'Displayed on dark navy surfaces and dark mode headers.', surface: 'dark' as const, dim: '520 × 140 px' },
            { key: 'welcomeLogoUrl' as const, label: 'Welcome Page Logo', whereUsed: 'Optional custom emblem shown on the opening Welcome cover.', surface: 'dark' as const, dim: '480 × 160 px' },
            { key: 'mobileLogoUrl' as const, label: 'Mobile Logo', whereUsed: 'Compact mark displayed on narrow phone screens.', surface: 'light' as const, dim: '160 × 160 px' },
            { key: 'footerLogoUrl' as const, label: 'Footer Logo', whereUsed: 'Displayed inside the website footer.', surface: 'dark' as const, dim: '440 × 120 px' },
            { key: 'adminLogoUrl' as const, label: 'Administration Console Logo', whereUsed: 'Optional custom emblem inside the CMS sidebar.', surface: 'dark' as const, dim: '240 × 80 px' },
            { key: 'emailLogoUrl' as const, label: 'Email Header Portrait', whereUsed: 'Used as a circular 44×44 portrait in outgoing newsletters and transactional emails.', surface: 'light' as const, dim: '132 × 132 px' },
          ].map((slot) => (
            <VisualImageField
              key={slot.key}
              label={slot.label}
              whereUsed={slot.whereUsed}
              value={cfg.assets[slot.key] || ''}
              originalUrl={DEFAULT_V2_SITE_CONFIG.assets[slot.key]}
              framing={cfg.imageFraming?.[slot.key]}
              onFramingChange={(f) => setCfg((prev) => ({ ...prev, imageFraming: { ...(prev.imageFraming || {}), [slot.key]: f } }))}
              onChange={(url) => setAsset(slot.key, url)}
              recommendedDimensions={slot.dim}
              aspectRatio="Transparent PNG / SVG"
              formats="PNG, SVG, WebP"
              folder="branding"
              previewSurface={slot.surface}
              api={api}
              flash={flash}
            />
          ))}
        </div>
      )}

      {tab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            { key: 'homepagePortrait' as const, label: 'Homepage Portrait', whereUsed: 'Main portrait shown inside the Homepage hero section.', dim: '900 × 1100 px', ratio: '4:5', surface: 'light' as const },
            { key: 'authorAvatar' as const, label: 'Author Profile Photo', whereUsed: 'Shown on article cards, author bio box, and comments.', dim: '400 × 400 px', ratio: '1:1', surface: 'light' as const },
            { key: 'contactPhoto' as const, label: 'Contact Page Photo', whereUsed: 'Friendly portrait displayed alongside your contact form.', dim: '800 × 1000 px', ratio: '4:5', surface: 'light' as const },
            { key: 'adminAvatar' as const, label: 'Administrator Avatar', whereUsed: 'Shown in the top-right corner of the CMS console.', dim: '256 × 256 px', ratio: '1:1', surface: 'light' as const },
            { key: 'welcomeBackdrop' as const, label: 'Default Welcome Backdrop', whereUsed: 'Fallback background photo for the opening Welcome cover.', dim: '1920 × 1080 px', ratio: '16:9', surface: 'dark' as const },
            { key: 'homepageHero' as const, label: 'Homepage Hero Background', whereUsed: 'Main wide landscape image for Homepage and Articles.', dim: '1920 × 1080 px', ratio: '16:9', surface: 'dark' as const },
            { key: 'literaturePortraitUrl' as const, label: 'Literature Author Portrait', whereUsed: 'Displayed alongside the Quote Card on the Literature page.', dim: '900 × 1200 px', ratio: '3:4', surface: 'light' as const },
            { key: 'travelPanoramaUrl' as const, label: 'Travel Ridge Panorama', whereUsed: 'Wide panoramic strip inside Field Frames on the Travel page.', dim: '1269 × 276 px', ratio: '21:5', surface: 'dark' as const },
            { key: 'travelCliffPhotoUrl' as const, label: 'Travel Card — Kalinchok Ridge', whereUsed: 'Kalinchok highlight card on the Travel page.', dim: '900 × 1200 px', ratio: '4:3', surface: 'dark' as const },
            { key: 'travelLakePhotoUrl' as const, label: 'Travel Card — Lake', whereUsed: 'Lake highlight card on the Travel page.', dim: '640 × 480 px', ratio: '4:3', surface: 'light' as const },
            { key: 'cultureGalleryPhotoUrl' as const, label: 'Culture Gallery Highlight', whereUsed: 'Featured Bell highlight card inside the Photography gallery.', dim: '1440 × 810 px', ratio: '16:9', surface: 'dark' as const },
            { key: 'mountainGalleryPhotoUrl' as const, label: 'Mountain Gallery Highlight', whereUsed: 'Mustang valley highlight card inside the Photography gallery.', dim: '1440 × 960 px', ratio: '3:2', surface: 'dark' as const },
            { key: 'personalSpacePhotoUrl' as const, label: 'Personal Moments — Photo 1', whereUsed: 'Shown in the Personal Moments strip on Life Lately.', dim: '800 × 1000 px', ratio: '4:5', surface: 'light' as const },
            { key: 'aboutStepsPhotoUrl' as const, label: 'Personal Moments — Photo 2', whereUsed: 'Shown in the Personal Moments strip on Life Lately.', dim: '900 × 1200 px', ratio: '4:5', surface: 'light' as const },
          ].map((slot) => (
            <VisualImageField
              key={slot.key}
              label={slot.label}
              whereUsed={slot.whereUsed}
              value={cfg.assets[slot.key] || ''}
              originalUrl={DEFAULT_V2_SITE_CONFIG.assets[slot.key]}
              framing={cfg.imageFraming?.[slot.key]}
              onFramingChange={(f) => setCfg((prev) => ({ ...prev, imageFraming: { ...(prev.imageFraming || {}), [slot.key]: f } }))}
              onChange={(url) => setAsset(slot.key, url)}
              recommendedDimensions={slot.dim}
              aspectRatio={slot.ratio}
              folder="personal"
              previewSurface={slot.surface}
              api={api}
              flash={flash}
            />
          ))}
        </div>
      )}

      {tab === 'signature' && (
        <div className="max-w-2xl">
          <VisualImageField
            label="Personal Handwritten Signature"
            whereUsed="Appears on the Welcome Page, About Me page, and article author sign-offs."
            value={cfg.assets.signatureSvgUrl || ''}
            onChange={(url) => setAsset('signatureSvgUrl', url)}
            recommendedDimensions="600 × 180 px (transparent SVG or PNG)"
            aspectRatio="10:3"
            formats="SVG, PNG, WebP"
            folder="branding"
            previewSurface="checker"
            api={api}
            flash={flash}
          />
        </div>
      )}

      {tab === 'icons' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            { key: 'faviconUrl' as const, label: 'Favicon', whereUsed: 'Tiny icon shown in browser tabs and bookmarks.', dim: '64 × 64 px', accept: 'image/*,.svg,.ico' },
            { key: 'browserIconUrl' as const, label: 'Browser Icon (High-Res)', whereUsed: 'Sharp square icon for modern desktop browsers.', dim: '192 × 192 px', accept: 'image/png,image/svg+xml,image/webp' },
            { key: 'appleTouchIconUrl' as const, label: 'Apple Touch Icon', whereUsed: 'Home screen icon when saved on iPhone or iPad.', dim: '180 × 180 px', accept: 'image/png' },
            { key: 'valleyFooterStrip' as const, label: 'Footer Valley Strip', whereUsed: 'Decorative Himalayan horizon band above the footer.', dim: '1920 × 280 px', accept: 'image/*,.svg' },
          ].map((slot) => (
            <VisualImageField
              key={slot.key}
              label={slot.label}
              whereUsed={slot.whereUsed}
              value={cfg.assets[slot.key] || ''}
              originalUrl={DEFAULT_V2_SITE_CONFIG.assets[slot.key]}
              framing={cfg.imageFraming?.[slot.key]}
              onFramingChange={(f) => setCfg((prev) => ({ ...prev, imageFraming: { ...(prev.imageFraming || {}), [slot.key]: f } }))}
              onChange={(url) => setAsset(slot.key, url)}
              recommendedDimensions={slot.dim}
              aspectRatio={slot.key === 'valleyFooterStrip' ? '21:3' : '1:1'}
              formats="PNG, ICO, SVG"
              folder="branding"
              accept={slot.accept}
              previewSurface="checker"
              api={api}
              flash={flash}
            />
          ))}
        </div>
      )}

      {tab === 'social' && (
        <div className="space-y-6">
          <div className="max-w-2xl">
            <VisualImageField
              label="Default Social Sharing Image (OpenGraph)"
              whereUsed="Preview card shown when your website link is shared on Facebook, X, WhatsApp, or LinkedIn."
              value={cfg.assets.socialShareImageUrl || ''}
              originalUrl={DEFAULT_V2_SITE_CONFIG.assets.socialShareImageUrl}
              framing={cfg.imageFraming?.socialShareImageUrl}
              onFramingChange={(f) => setCfg((prev) => ({ ...prev, imageFraming: { ...(prev.imageFraming || {}), socialShareImageUrl: f } }))}
              onChange={(url) => setAsset('socialShareImageUrl', url)}
              recommendedDimensions="1200 × 630 px"
              aspectRatio="1.91:1"
              formats="JPG, PNG, WebP"
              folder="branding"
              previewSurface="light"
              api={api}
              flash={flash}
            />
          </div>
          <div className={CARD_CLS}>
            <h3 className="text-[16px] font-semibold text-[#1F2328] dark:text-white mb-3">Page Header Banners</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(
                [
                  ['literatureBanner', 'Nepali Literature Banner'],
                  ['travelBanner', 'Travel Diaries Banner'],
                  ['photographyBanner', 'Photography Banner'],
                  ['videosBanner', 'Videos Banner'],
                  ['resourcesBanner', 'Learning Resources Banner'],
                  ['downloadsBanner', 'Download Centre Banner'],
                  ['socialBanner', 'Social Wall Banner'],
                  ['lifeLatelyBanner', 'Life Lately Banner'],
                  ['contactBanner', 'Contact & Guestbook Banner'],
                ] as Array<[keyof V2SiteConfig['assets'], string]>
              ).map(([key, label]) => (
                <VisualImageField
                  key={key}
                  label={label}
                  whereUsed="Header banner displayed at the top of that section."
                  value={cfg.assets[key] || ''}
                  originalUrl={DEFAULT_V2_SITE_CONFIG.assets[key]}
                  framing={cfg.imageFraming?.[key]}
                  onFramingChange={(f) => setCfg((prev) => ({ ...prev, imageFraming: { ...(prev.imageFraming || {}), [key]: f } }))}
                  onChange={(url) => setAsset(key, url, true)}
                  recommendedDimensions="1920 × 640 px"
                  aspectRatio="3:1"
                  folder="backgrounds"
                  previewSurface="dark"
                  api={api}
                  flash={flash}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 3. ABOUT ME PAGE MANAGER ==================== */
function AboutManagerPanel({
  api,
  flash,
  onPreviewSite,
  onDataChanged,
}: {
  api: V2Api;
  flash: FlashFn;
  onPreviewSite: () => void;
  onDataChanged: () => void;
}) {
  const [cfg, setCfg] = useState<V2SiteConfig>(() => mergeV2SiteConfig(null));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getSiteConfig().then((res) => setCfg(mergeV2SiteConfig(res.draftConfig))).catch((e) => flash('err', (e as Error).message));
  }, [api, flash]);

  const handleSave = async (publish: boolean) => {
    setSaving(true);
    try {
      if (publish) {
        await api.publishSiteConfig(cfg, 'Published About Me page live');
        flash('ok', 'About Me page published live.');
      } else {
        await api.saveSiteDraft(cfg, 'Saved About Me draft');
        flash('ok', 'About Me draft saved.');
      }
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const updateMilestone = (idx: number, patch: Partial<V2JourneyMilestone>) => {
    const next = cfg.about.milestones.map((m, i) => (i === idx ? { ...m, ...patch } : m));
    setCfg({ ...cfg, about: { ...cfg.about, milestones: next } });
  };

  const addMilestone = () => {
    const next: V2JourneyMilestone = {
      id: `ms-${Date.now()}`,
      title: 'New Chapter',
      titleNe: '',
      period: '',
      subtitle: '',
      description: '',
      icon: 'education',
    };
    setCfg({ ...cfg, about: { ...cfg.about, milestones: [...cfg.about.milestones, next] } });
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="About Me Manager"
        subtitle="Edit biography, CV upload, portrait & gallery images, skills, passions, and your journey timeline."
        icon={UserCheck}
        actions={
          <>
            <button type="button" onClick={onPreviewSite} className={BTN_SECONDARY}>
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
            <button type="button" disabled={saving} onClick={() => handleSave(false)} className={BTN_SECONDARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button type="button" disabled={saving} onClick={() => handleSave(true)} className={BTN_PRIMARY}>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{saving ? 'Publishing...' : 'Publish Live'}</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${CARD_CLS} space-y-3`}>
          <h2 className="text-[16px] font-semibold text-[#1F2328] dark:text-white">Biography & CV</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Eyebrow</span>
              <input className={INPUT_CLS} value={cfg.about.eyebrow} onChange={(e) => setCfg({ ...cfg, about: { ...cfg.about, eyebrow: e.target.value } })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Heading</span>
              <input className={INPUT_CLS} value={cfg.about.heading} onChange={(e) => setCfg({ ...cfg, about: { ...cfg.about, heading: e.target.value } })} />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Biography (English)</span>
            <textarea rows={4} className={INPUT_CLS} value={cfg.about.bio} onChange={(e) => setCfg({ ...cfg, about: { ...cfg.about, bio: e.target.value } })} />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Biography (नेपाली)</span>
            <textarea rows={4} className={INPUT_CLS} value={cfg.about.bioNe} onChange={(e) => setCfg({ ...cfg, about: { ...cfg.about, bioNe: e.target.value } })} />
          </label>
          <MediaUrlUploadField
            label="CV / Resume File (PDF)"
            value={cfg.about.cvUrl}
            onChange={(url) => setCfg({ ...cfg, about: { ...cfg.about, cvUrl: url } })}
            api={api}
            flash={flash}
            folder="documents"
            accept=".pdf,application/pdf"
            previewImage={false}
            placeholder="Upload your CV PDF or paste a link"
          />
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Skills (comma-separated)</span>
            <input
              className={INPUT_CLS}
              value={cfg.about.skills.join(', ')}
              onChange={(e) =>
                setCfg({
                  ...cfg,
                  about: {
                    ...cfg.about,
                    skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  },
                })
              }
            />
          </label>
        </div>

        <div className={`${CARD_CLS} space-y-3`}>
          <h2 className="text-[16px] font-semibold text-[#1F2328] dark:text-white">About Page Photography</h2>
          <MediaUrlUploadField
            label="Hero Banner Image"
            value={cfg.about.bannerImage}
            onChange={(url) => setCfg({ ...cfg, about: { ...cfg.about, bannerImage: url } })}
            api={api}
            flash={flash}
            folder="about"
          />
          <MediaUrlUploadField
            label="Primary Portrait Photo"
            value={cfg.about.profileImage}
            onChange={(url) => setCfg({ ...cfg, about: { ...cfg.about, profileImage: url } })}
            api={api}
            flash={flash}
            folder="about"
          />
          <MediaUrlUploadField
            label="Secondary Photo 1"
            value={cfg.about.secondaryImage1}
            onChange={(url) => setCfg({ ...cfg, about: { ...cfg.about, secondaryImage1: url } })}
            api={api}
            flash={flash}
            folder="about"
          />
          <MediaUrlUploadField
            label="Secondary Photo 2"
            value={cfg.about.secondaryImage2}
            onChange={(url) => setCfg({ ...cfg, about: { ...cfg.about, secondaryImage2: url } })}
            api={api}
            flash={flash}
            folder="about"
          />
          <MediaUrlUploadField
            label="Valley Strip Banner"
            value={cfg.about.valleyStripImage}
            onChange={(url) => setCfg({ ...cfg, about: { ...cfg.about, valleyStripImage: url } })}
            api={api}
            flash={flash}
            folder="about"
          />
        </div>
      </div>

      <div className={`${CARD_CLS} space-y-3`}>
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#1F2328] dark:text-white">My Journey Timeline</h2>
          <button type="button" onClick={addMilestone} className={BTN_SECONDARY}>
            <Plus className="w-3.5 h-3.5" /> Add Milestone
          </button>
        </div>
        <div className="space-y-3">
          {cfg.about.milestones.map((m, idx) => (
            <div key={m.id} className="p-3 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] bg-[#FCFBF9] dark:bg-[#081B32] space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input className={INPUT_CLS} placeholder="Title (EN)" value={m.title} onChange={(e) => updateMilestone(idx, { title: e.target.value })} />
                <input className={INPUT_CLS} placeholder="Title (NE)" value={m.titleNe} onChange={(e) => updateMilestone(idx, { titleNe: e.target.value })} />
                <input className={INPUT_CLS} placeholder="Period" value={m.period} onChange={(e) => updateMilestone(idx, { period: e.target.value })} />
                <div className="flex gap-2">
                  <select className={INPUT_CLS} value={m.icon} onChange={(e) => updateMilestone(idx, { icon: e.target.value as V2JourneyMilestone['icon'] })}>
                    {['education', 'teaching', 'writing', 'photography', 'travel', 'award'].map((ic) => (
                      <option key={ic} value={ic}>{ic}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Remove milestone"
                    onClick={() => setCfg({ ...cfg, about: { ...cfg.about, milestones: cfg.about.milestones.filter((_, i) => i !== idx) } })}
                    className="text-red-500 p-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input className={INPUT_CLS} placeholder="Subtitle" value={m.subtitle} onChange={(e) => updateMilestone(idx, { subtitle: e.target.value })} />
              <textarea rows={2} className={INPUT_CLS} placeholder="Description" value={m.description} onChange={(e) => updateMilestone(idx, { description: e.target.value })} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== 4. LITERATURE MANAGER ==================== */
function LiteraturePanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<LiteratureWorkRecord[]>([]);
  const [editing, setEditing] = useState<Partial<LiteratureWorkRecord> | null>(null);

  const load = useCallback(() => api.listLiterature().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const startNew = () =>
    setEditing({
      title: '',
      titleNe: '',
      slug: '',
      genre: 'कविता',
      language: 'ne',
      excerpt: '',
      body: '',
      quoteHighlight: '',
      coverImage: '',
      isPoetry: true,
      featured: false,
      status: 'draft',
      commentsEnabled: true,
      readingTime: '2 min read',
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveLiterature(editing);
      setEditing(null);
      flash('ok', 'Literature work saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteLiterature(id);
      flash('ok', 'Deleted literature work.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Nepali & English Literature Manager"
        subtitle="Manage poems (कविता), ghazals (गजल), muktak (मुक्तक), essays, and reflective prose."
        icon={BookOpen}
        actions={
          <button type="button" onClick={startNew} className={BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" />
            <span>New Work</span>
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Title (English)</span>
              <input required className={INPUT_CLS} value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Title (नेपाली)</span>
              <input className={INPUT_CLS} value={editing.titleNe || ''} onChange={(e) => setEditing({ ...editing, titleNe: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Genre</span>
              <select className={INPUT_CLS} value={editing.genre || 'कविता'} onChange={(e) => setEditing({ ...editing, genre: e.target.value })}>
                {['कविता', 'गजल', 'मुक्तक', 'कथा', 'निबन्ध', 'लघुकथा', 'संस्मरण', 'विचार', 'उद्धरण'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Body (Poetry line breaks preserved)</span>
            <textarea required rows={6} className={INPUT_CLS} value={editing.body || ''} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Featured Quote Highlight</span>
              <input className={INPUT_CLS} value={editing.quoteHighlight || ''} onChange={(e) => setEditing({ ...editing, quoteHighlight: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Status</span>
              <select className={INPUT_CLS} value={editing.status || 'draft'} onChange={(e) => setEditing({ ...editing, status: e.target.value as LiteratureWorkRecord['status'] })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>
          <MediaUrlUploadField
            label="Cover Image (Optional)"
            value={editing.coverImage || ''}
            onChange={(url) => setEditing({ ...editing, coverImage: url })}
            api={api}
            flash={flash}
            folder="literature"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.isPoetry)} onChange={(e) => setEditing({ ...editing, isPoetry: e.target.checked })} className="accent-[#FF7000]" /> Poetry Formatting</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.featured)} onChange={(e) => setEditing({ ...editing, featured: e.target.checked })} className="accent-[#FF7000]" /> Featured</label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
              <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
            </div>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No literature works in the database yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((w) => (
              <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B1930] dark:text-white truncate">{w.titleNe || w.title}</p>
                  <p className="text-[#64748B]">{w.genre} · {w.status} · {w.readingTime}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => setEditing(w)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => handleDelete(w.id)} aria-label="Delete" className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 5. TRAVEL MANAGER ==================== */
function TravelPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<TravelDestinationRecord[]>([]);
  const [editing, setEditing] = useState<Partial<TravelDestinationRecord> | null>(null);

  const load = useCallback(() => api.listTravel().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const startNew = () =>
    setEditing({
      name: '',
      nameNe: '',
      region: 'Gandaki Province',
      country: 'Nepal',
      latitude: 28.2,
      longitude: 83.98,
      duration: '3 Days',
      difficulty: 'Moderate',
      altitude: '2,500 m',
      bestSeason: 'Oct – Apr',
      summary: '',
      coverImage: '',
      status: 'draft',
      itinerary: [],
      budget: [],
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveTravel(editing);
      setEditing(null);
      flash('ok', 'Travel destination saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Travel Diaries Manager"
        subtitle="Manage interactive Nepal map markers, routes, altitudes, itineraries, and budgets."
        icon={Compass}
        actions={
          <button type="button" onClick={startNew} className={BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add Destination</span>
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1"><span className="font-semibold">Name (EN)</span><input required className={INPUT_CLS} value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Name (NE)</span><input className={INPUT_CLS} value={editing.nameNe || ''} onChange={(e) => setEditing({ ...editing, nameNe: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Status</span><select className={INPUT_CLS} value={editing.status || 'draft'} onChange={(e) => setEditing({ ...editing, status: e.target.value as TravelDestinationRecord['status'] })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
            <label className="space-y-1"><span className="font-semibold">Latitude</span><input type="number" step="0.0001" className={INPUT_CLS} value={editing.latitude ?? 27.7} onChange={(e) => setEditing({ ...editing, latitude: Number(e.target.value) })} /></label>
            <label className="space-y-1"><span className="font-semibold">Longitude</span><input type="number" step="0.0001" className={INPUT_CLS} value={editing.longitude ?? 85.3} onChange={(e) => setEditing({ ...editing, longitude: Number(e.target.value) })} /></label>
            <label className="space-y-1"><span className="font-semibold">Duration</span><input className={INPUT_CLS} value={editing.duration || ''} onChange={(e) => setEditing({ ...editing, duration: e.target.value })} /></label>
          </div>
          <MediaUrlUploadField
            label="Destination Cover Photo"
            value={editing.coverImage || ''}
            onChange={(url) => setEditing({ ...editing, coverImage: url })}
            api={api}
            flash={flash}
            folder="travel"
          />
          <label className="block space-y-1 text-xs"><span className="font-semibold">Summary</span><textarea rows={3} className={INPUT_CLS} value={editing.summary || ''} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No travel destinations saved yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0B1930] dark:text-white">{d.name} {d.nameNe ? `(${d.nameNe})` : ''}</p>
                  <p className="text-[#64748B]">{d.region} · {d.duration} · {d.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditing(d)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => api.deleteTravel(d.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 6. SOCIAL MEDIA MANAGER (ACCOUNTS + EMBEDDED POSTS) ==================== */
function SocialWallPanel({
  api,
  client,
  activeTab,
  onTabChange,
  flash,
  onDataChanged,
}: {
  api: V2Api;
  client?: ReturnType<typeof createAdminClient>;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  flash: FlashFn;
  onDataChanged: () => void;
}) {
  const [tab, setTab] = useState<'posts' | 'accounts'>(activeTab === 'accounts' ? 'accounts' : 'posts');
  const [items, setItems] = useState<SocialPostRecord[]>([]);
  const [editing, setEditing] = useState<Partial<SocialPostRecord> | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [savingAccounts, setSavingAccounts] = useState(false);

  useEffect(() => {
    if (activeTab === 'accounts' || activeTab === 'posts') {
      setTab(activeTab);
    }
  }, [activeTab]);

  const load = useCallback(() => api.listSocialPosts().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!client) return;
    client.getSettings().then(setSettings).catch(() => {});
  }, [client]);

  const parsedPreview = useMemo(() => parseSocialPostUrl(editing?.postUrl || ''), [editing?.postUrl]);

  const handleUrlInputChange = (rawUrl: string) => {
    if (!editing) return;
    const parsed = parseSocialPostUrl(rawUrl);
    setEditing({
      ...editing,
      postUrl: rawUrl,
      platform: parsed.ok && parsed.platform !== 'unknown' ? parsed.platform : editing.platform,
      postType: parsed.ok && parsed.platform === 'youtube' ? 'video' : editing.postType,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.postUrl?.trim() && !parsedPreview.ok) {
      flash('err', parsedPreview.reason || 'Please paste a valid public HTTPS URL from a supported social network.');
      return;
    }
    try {
      await api.saveSocialPost(editing);
      setEditing(null);
      flash('ok', 'Social post saved to your Right Sidebar.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  const handleSaveAccounts = async () => {
    if (!client || !settings) return;
    setSavingAccounts(true);
    try {
      const saved = await client.saveSettings(settings);
      setSettings(saved);
      flash('ok', 'Social profile accounts saved.');
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    } finally {
      setSavingAccounts(false);
    }
  };

  const previewRecord: SocialPostRecord | null = editing
    ? {
        id: editing.id || 'preview',
        platform: (editing.platform || 'instagram') as SocialPlatformKey,
        handle: editing.handle || '@salikramtimalsina',
        postType: editing.postType || 'photo',
        caption: editing.caption || '',
        mediaUrl: editing.mediaUrl || '',
        postUrl: editing.postUrl || '',
        postedAt: editing.postedAt || new Date().toISOString().slice(0, 10),
        status: editing.status || 'published',
        embedHtml: '',
        likesLabel: '0 likes',
        featured: false,
        sortOrder: 1,
        createdAt: editing.createdAt || new Date().toISOString(),
        updatedAt: editing.updatedAt || new Date().toISOString(),
      }
    : null;

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Social Media"
        subtitle="Manage your social profile links and safely embed public YouTube, Instagram, Facebook, TikTok, X, and LinkedIn posts into your homepage sidebar."
        icon={Share2}
        actions={
          tab === 'posts' ? (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  platform: 'youtube',
                  handle: '@salikramtimalsina',
                  postType: 'video',
                  caption: '',
                  postUrl: '',
                  mediaUrl: '',
                  status: 'published',
                })
              }
              className={BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" /> Add Post by Link
            </button>
          ) : (
            <button type="button" onClick={handleSaveAccounts} disabled={savingAccounts || !settings} className={BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" /> {savingAccounts ? 'Saving...' : 'Save Accounts'}
            </button>
          )
        }
      />

      <ModuleTabs
        tabs={[
          { id: 'posts', label: 'Embedded Posts', count: items.length },
          { id: 'accounts', label: 'Social Accounts', count: settings?.socialLinks?.filter((s) => s.visible).length },
        ]}
        activeTab={tab}
        onChange={(next) => {
          const cast = next as 'posts' | 'accounts';
          setTab(cast);
          onTabChange?.(cast);
        }}
      />

      {tab === 'accounts' ? (
        <div className={CARD_CLS}>
          {!settings ? (
            <p className="text-xs text-[#64748B] py-4">Loading social account profiles...</p>
          ) : (
            <div className="space-y-3 text-xs">
              <p className="text-[#475467] dark:text-slate-300">
                Choose which official social icons appear in your homepage Right Sidebar and Website Footer.
              </p>
              <div className="space-y-2">
                {settings.socialLinks.map((s, idx) => (
                  <div key={s.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center p-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#1C3554]">
                    <span className="font-semibold text-[#0B1930] dark:text-white">{s.label}</span>
                    <input
                      value={s.url}
                      placeholder="https://..."
                      onChange={(e) => {
                        const next = [...settings.socialLinks];
                        next[idx] = { ...s, url: e.target.value };
                        setSettings({ ...settings, socialLinks: next });
                      }}
                      className={`sm:col-span-2 ${INPUT_CLS}`}
                    />
                    <label className="flex items-center gap-2 font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.visible}
                        onChange={(e) => {
                          const next = [...settings.socialLinks];
                          next[idx] = { ...s, visible: e.target.checked };
                          setSettings({ ...settings, socialLinks: next });
                        }}
                      />
                      Show on Website
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {editing && (
            <form onSubmit={handleSave} className={`${CARD_CLS} space-y-4 text-xs`}>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="font-semibold">Paste Public Social Post URL (Auto-Detects Platform)</span>
                    <input
                      type="url"
                      placeholder="https://www.youtube.com/watch?v=... or Instagram / Facebook / TikTok / X / LinkedIn URL"
                      className={INPUT_CLS}
                      value={editing.postUrl || ''}
                      onChange={(e) => handleUrlInputChange(e.target.value)}
                    />
                    {editing.postUrl?.trim() ? (
                      parsedPreview.ok ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-1">
                          <Check className="w-3.5 h-3.5" />
                          Detected {parsedPreview.label} · {parsedPreview.embedType === 'iframe' ? 'Interactive Embed' : 'Clean Social Card'}
                        </span>
                      ) : (
                        <span className="block text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
                          {parsedPreview.reason}
                        </span>
                      )
                    ) : (
                      <span className="block text-[11px] text-[#64748B] mt-1">
                        Paste a clean https:// link only. Raw HTML/script tags are blocked automatically.
                      </span>
                    )}
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1">
                      <span className="font-semibold">Platform</span>
                      <select
                        className={INPUT_CLS}
                        value={editing.platform || 'youtube'}
                        onChange={(e) => setEditing({ ...editing, platform: e.target.value as SocialPlatformKey })}
                      >
                        {['youtube', 'instagram', 'facebook', 'tiktok', 'x', 'linkedin'].map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">Handle</span>
                      <input
                        className={INPUT_CLS}
                        value={editing.handle || ''}
                        onChange={(e) => setEditing({ ...editing, handle: e.target.value })}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">Status</span>
                      <select
                        className={INPUT_CLS}
                        value={editing.status || 'published'}
                        onChange={(e) => setEditing({ ...editing, status: e.target.value as SocialPostRecord['status'] })}
                      >
                        <option value="published">Published (Visible in Sidebar)</option>
                        <option value="draft">Draft (Hidden)</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="font-semibold">Caption / Note</span>
                    <textarea
                      rows={3}
                      required
                      className={INPUT_CLS}
                      value={editing.caption || ''}
                      onChange={(e) => setEditing({ ...editing, caption: e.target.value })}
                    />
                  </label>

                  <MediaUrlUploadField
                    label="Fallback Preview Photo (optional)"
                    value={editing.mediaUrl || ''}
                    onChange={(url) => setEditing({ ...editing, mediaUrl: url })}
                    api={api}
                    flash={flash}
                    folder="social"
                  />

                  <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
                    <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save Post</button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Sidebar Live Preview
                  </div>
                  {previewRecord && <V2SocialEmbedPostCard post={previewRecord} />}
                </div>
              </div>
            </form>
          )}

          <div className={CARD_CLS}>
            {items.length === 0 ? (
              <p className="text-xs text-[#64748B] text-center py-6">No embedded social posts yet. Click &ldquo;Add Post by Link&rdquo; above.</p>
            ) : (
              <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
                {items.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0B1930] dark:text-white capitalize">
                        {p.platform} · {p.handle}
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] uppercase">{p.status}</span>
                      </p>
                      <p className="text-[#64748B] truncate">{p.caption}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => setEditing(p)} className="text-[#FF7000] font-semibold">Edit</button>
                      <button type="button" onClick={() => api.deleteSocialPost(p.id).then(() => { flash('ok', 'Deleted.'); load(); onDataChanged(); })} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ==================== 7. GUESTBOOK MODERATION ==================== */
function GuestbookPanel({
  api,
  flash,
  onDataChanged,
  embedded,
}: {
  api: V2Api;
  flash: FlashFn;
  onDataChanged: () => void;
  embedded?: boolean;
}) {
  const [items, setItems] = useState<GuestbookEntryRecord[]>([]);
  const load = useCallback(() => api.listGuestbook().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (id: string, status: GuestbookEntryRecord['status']) => {
    try {
      await api.updateGuestbook(id, { status });
      flash('ok', `Marked entry as ${status}.`);
      load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      {!embedded && (
        <SectionBanner
          title="Guestbook Moderation"
          subtitle="Review visitor notes before they appear publicly. Reader emails remain private inside this admin console."
          icon={MessageSquare}
        />
      )}
      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No guestbook notes submitted yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((g) => (
              <div key={g.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="font-semibold text-[#0B1930] dark:text-white">
                    {g.name} {g.location ? `· ${g.location}` : ''}
                    <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-bold">{g.status}</span>
                  </p>
                  <p className="text-[#374151] dark:text-slate-300">{g.message}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {g.status !== 'approved' && (
                    <button type="button" onClick={() => setStatus(g.id, 'approved')} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"><Check className="w-3 h-3" /> Approve</button>
                  )}
                  {g.status !== 'rejected' && (
                    <button type="button" onClick={() => setStatus(g.id, 'rejected')} className={BTN_SECONDARY}>Reject</button>
                  )}
                  <button type="button" onClick={() => api.deleteGuestbook(g.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 8. LIFE LATELY MANAGER ==================== */
function LifeLatelyPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<LifeLatelyItemRecord[]>([]);
  const [editing, setEditing] = useState<Partial<LifeLatelyItemRecord> | null>(null);

  const load = useCallback(() => api.listLifeLately().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveLifeLately(editing);
      setEditing(null);
      flash('ok', 'Life Lately item saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Life Lately Manager"
        subtitle="Manage daily picture quotes, currently reading progress, listening picks, memories, and favourite places."
        icon={Sparkles}
        actions={
          <button
            type="button"
            onClick={() => setEditing({ itemType: 'quote', title: '', titleNe: '', subtitle: '', description: '', imageUrl: '', progressPercent: 0, status: 'published' })}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" /> Add Item
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3 text-xs`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1"><span className="font-semibold">Type</span><select className={INPUT_CLS} value={editing.itemType || 'quote'} onChange={(e) => setEditing({ ...editing, itemType: e.target.value as LifeLatelyItemType })}>{['quote', 'reading', 'listening', 'memory', 'place', 'saved_link'].map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
            <label className="space-y-1"><span className="font-semibold">Title (EN)</span><input required className={INPUT_CLS} value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Title (NE)</span><input className={INPUT_CLS} value={editing.titleNe || ''} onChange={(e) => setEditing({ ...editing, titleNe: e.target.value })} /></label>
          </div>
          <MediaUrlUploadField
            label="Image"
            value={editing.imageUrl || ''}
            onChange={(url) => setEditing({ ...editing, imageUrl: url })}
            api={api}
            flash={flash}
            folder="life-lately"
          />
          <label className="block space-y-1"><span className="font-semibold">Progress % (Reading)</span><input type="number" min={0} max={100} className={INPUT_CLS} value={editing.progressPercent || 0} onChange={(e) => setEditing({ ...editing, progressPercent: Number(e.target.value) })} /></label>
          <label className="block space-y-1"><span className="font-semibold">Description</span><textarea rows={2} className={INPUT_CLS} value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No Life Lately items saved yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((it) => (
              <div key={it.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0B1930] dark:text-white">{it.title} <span className="text-[#FF7000] uppercase text-[10px] ml-1">{it.itemType}</span></p>
                  <p className="text-[#64748B]">{it.subtitle || it.description.slice(0, 70)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditing(it)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => api.deleteLifeLately(it.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 9. LANGUAGES & TRANSLATIONS ==================== */
function LanguagesPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [overrides, setOverrides] = useState<TranslationOverrideRecord[]>([]);
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(() => api.listTranslations().then(setOverrides).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const overrideMap = useMemo(() => {
    const m = new Map<string, string>();
    overrides.forEach((o) => m.set(`${o.locale}:${o.translationKey}`, o.value));
    return m;
  }, [overrides]);

  const keys = useMemo(() => {
    const all = Object.keys(V2_BASE_DICT.en);
    if (!search.trim()) return all.slice(0, 24);
    const q = search.toLowerCase();
    return all.filter((k) => k.toLowerCase().includes(q) || V2_BASE_DICT.en[k].toLowerCase().includes(q));
  }, [search]);

  const saveKey = async (locale: 'en' | 'ne', key: string, fallback: string) => {
    const mapKey = `${locale}:${key}`;
    const value = drafts[mapKey] ?? overrideMap.get(mapKey) ?? fallback;
    try {
      await api.saveTranslation(locale, key, value);
      flash('ok', `Saved ${locale.toUpperCase()} override for "${key}".`);
      load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Languages & Bilingual Translations"
        subtitle="Customize any English or नेपाली interface label used across Salikram Timalsina — Digital Space."
        icon={Languages}
      />
      <div className={`${CARD_CLS} space-y-3`}>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter translation keys..."
          className={INPUT_CLS}
        />
        <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
          {keys.map((k) => {
            const enVal = drafts[`en:${k}`] ?? overrideMap.get(`en:${k}`) ?? V2_BASE_DICT.en[k];
            const neVal = drafts[`ne:${k}`] ?? overrideMap.get(`ne:${k}`) ?? V2_BASE_DICT.ne[k] ?? '';
            return (
              <div key={k} className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                <div className="lg:col-span-3 font-mono text-[11px] text-[#64748B] truncate">{k}</div>
                <div className="lg:col-span-4 flex gap-1.5">
                  <input
                    className={INPUT_CLS}
                    value={enVal}
                    onChange={(e) => setDrafts((d) => ({ ...d, [`en:${k}`]: e.target.value }))}
                  />
                  <button type="button" onClick={() => saveKey('en', k, enVal)} className="px-2.5 rounded-lg bg-[#081B32] text-white font-semibold shrink-0">EN</button>
                </div>
                <div className="lg:col-span-5 flex gap-1.5">
                  <input
                    className={INPUT_CLS}
                    value={neVal}
                    onChange={(e) => setDrafts((d) => ({ ...d, [`ne:${k}`]: e.target.value }))}
                  />
                  <button type="button" onClick={() => saveKey('ne', k, neVal)} className="px-2.5 rounded-lg bg-[#FF7000] text-white font-semibold shrink-0">NE</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
