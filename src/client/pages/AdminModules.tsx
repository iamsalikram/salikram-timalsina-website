import React, { Suspense, useEffect, useRef, useState } from 'react';
import { isProtectedBuiltInMedia, SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
const LazyTiptapPageEditor = React.lazy(() =>
  import('../components/editor/TiptapArticleEditor').then((m) => ({ default: m.TiptapArticleEditor }))
);
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Database,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Lock,
  Mail,
  Megaphone,
  MessageSquare,
  Navigation,
  Palette,
  PanelBottom,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  Share2,
  Shield,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { MEDIA_COLLECTIONS } from '../../shared/cmsNav';
import { getPublicSiteUrl } from '../api';
import { SalikramAssetImporter } from '../admin/SalikramAssetImporter';
import type { createV2AdminClient } from '../v2Api';
import type {
  AdSlotRecord,
  AdminOverviewData,
  AnalyticsDateRangeQuery,
  AnalyticsRangePreset,
  AnnouncementRecord,
  ArticleRecord,
  AuditLogRecord,
  BackupRecord,
  CommentRecord,
  ContentStatus,
  DocumentRecord,
  FooterLinkItem,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  MessageRecord,
  NewsletterCampaignRecord,
  PageRecord,
  PageSidebarConfig,
  RedirectRecord,
  SidebarPageSettings,
  SidebarTemplateKey,
  SidebarWidgetItem,
  SidebarWidgetKey,
  SiteSettings,
  SubscriberRecord,
  UserRecord,
  VideoRecord,
} from '../../shared/types';
import { DEFAULT_SITE_SETTINGS } from '../../shared/defaults';
import type { BackupConflictSummary } from '../../shared/cmsLogic';
import type { DemoEntityType, DemoScanResult } from '../../shared/demoCleanup';
import { sanitizeRichArticleHtml } from '../../shared/htmlSanitizer';
import { ALL_SIDEBAR_WIDGETS, SIDEBAR_TEMPLATE_LABELS, resolveSidebarTemplate } from '../../shared/homeLayout';
import type { createAdminClient } from '../api';
import type { AdminModuleKey } from '../components/AdminShell';
import { FileTypeBadge } from '../components/BrandMark';
import { MaintenanceManagerCard } from '../components/MaintenanceManagerCard';
import { ModuleTabs } from '../components/admin/CmsUi';
import type { V2SiteConfig } from '../../shared/v2Types';
import { ActivityLogsModule, ProfileModule, SecurityModule } from './SecurityActivityProfileModules';

const LazyMessagesEmailPage = React.lazy(() =>
  import('./MessagesEmailPage').then((m) => ({ default: m.MessagesEmailPage }))
);
const LazyAnnouncementsCenterPage = React.lazy(() =>
  import('./AnnouncementsCenterPage').then((m) => ({ default: m.AnnouncementsCenterPage }))
);
const LazyNewsletterCenterPage = React.lazy(() =>
  import('./NewsletterCenterPage').then((m) => ({ default: m.NewsletterCenterPage }))
);
const LazyEmailIntegrationsSection = React.lazy(() =>
  import('./EmailIntegrationsSection').then((m) => ({ default: m.EmailIntegrationsSection }))
);
const LazyMaintenanceCenterPage = React.lazy(() =>
  import('./MaintenanceCenterPage').then((m) => ({ default: m.MaintenanceCenterPage }))
);
const LazyV2AdminModuleView = React.lazy(() =>
  import('../v2/admin/V2AdminModules').then((m) => ({ default: m.V2AdminModuleView }))
);

export type AdminApiClient = ReturnType<typeof createAdminClient>;

function Card({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl shadow-[0_2px_8px_rgba(15,23,42,0.03)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-sm text-[#0F172A] dark:text-white">{title}</h2>
          {subtitle && <p className="text-[11.5px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function StatusBanner({ msg, onClose }: { msg: { type: 'ok' | 'err'; text: string } | null; onClose: () => void }) {
  if (!msg) return null;
  return (
    <div
      className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 ${
        msg.type === 'ok'
          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
          : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800'
      }`}
    >
      <span>{msg.text}</span>
      <button type="button" onClick={onClose} className="opacity-70 hover:opacity-100">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

const INPUT_CLS =
  'w-full h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#155EEF]';
const TEXTAREA_CLS =
  'w-full px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#155EEF]';
const BTN_PRIMARY =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-xs font-semibold transition-colors disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] bg-white dark:bg-[#03162D] hover:bg-slate-50 dark:hover:bg-[#0A2547] text-xs font-semibold transition-colors';
const BTN_DANGER =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors disabled:opacity-50';

function slugify(s: string) {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

/* ================= 1. ARTICLES MODULE ================= */
function ArticlesModule({
  client,
  startCreating,
  onClearCreating,
  onChanged,
}: {
  client: AdminApiClient;
  startCreating: boolean;
  onClearCreating: () => void;
  onChanged?: () => Promise<void> | void;
}) {
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [media, setMedia] = useState<MediaAssetRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ArticleRecord | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const load = async () => {
    const [a, m] = await Promise.all([client.listArticles(), client.listMedia()]);
    setArticles(a);
    setMedia(m);
  };

  useEffect(() => {
    load().catch((e) => setMsg({ type: 'err', text: String(e) }));
  }, []);

  const createEmpty = (): ArticleRecord => ({
    id: '',
    slug: '',
    title: '',
    excerpt: '',
    bodyHtml: '<p>Start writing your article here...</p>',
    quoteText: '',
    quoteAuthor: 'Salikram Timalsina',
    category: 'Lifestyle',
    tags: [],
    coverImage: SALIKRAM_ASSET_URLS.banners.articles,
    coverCrop: 'center',
    authorName: 'Salikram Timalsina',
    status: 'draft',
    featured: false,
    readingTime: '4 min read',
    views: 0,
    commentsEnabled: true,
    seoTitle: '',
    seoDescription: '',
    publishedAt: 'Dec 16, 2026',
    scheduledAt: null,
    createdAt: '',
    updatedAt: '',
  });

  useEffect(() => {
    if (startCreating) {
      setEditing(createEmpty());
      onClearCreating();
    }
  }, [startCreating, onClearCreating]);

  const insertFormat = (openTag: string, closeTag: string) => {
    if (!editing) return;
    const el = bodyRef.current;
    if (!el) {
      setEditing({ ...editing, bodyHtml: `${editing.bodyHtml}\n${openTag}Text${closeTag}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const val = editing.bodyHtml;
    const sel = val.slice(start, end) || 'Text';
    const next = val.slice(0, start) + openTag + sel + closeTag + val.slice(end);
    setEditing({ ...editing, bodyHtml: next });
  };

  const handleSave = async (nextStatus?: ContentStatus) => {
    if (!editing) return;
    if (!editing.title.trim()) {
      setMsg({ type: 'err', text: 'Article title is required.' });
      return;
    }
    try {
      const payload: ArticleRecord = {
        ...editing,
        slug: editing.slug.trim() || slugify(editing.title),
        status: nextStatus || editing.status,
      };
      const saved = await client.saveArticle(payload);
      setEditing(saved);
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: `Saved "${saved.title}" (${saved.status}).` });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  const handleDuplicate = async (a: ArticleRecord) => {
    try {
      await client.saveArticle({
        ...a,
        id: '',
        title: `${a.title} (Copy)`,
        slug: `${a.slug}-copy-${Date.now().toString().slice(-4)}`,
        status: 'draft',
        featured: false,
        views: 0,
      });
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: `Duplicated "${a.title}" as draft.` });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  const handleBulkAction = async (action: 'published' | 'draft' | 'archived' | 'trashed' | 'delete') => {
    if (selectedIds.length === 0) return;
    try {
      const res = await client.bulkArticles(selectedIds, action);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: `Updated ${res.affected} selected articles (${action}).` });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    try {
      const base64Data = await readFileAsDataUrl(file);
      const asset = await client.uploadMedia({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        folder: 'articles',
        altText: editing.title || file.name,
      });
      setEditing({ ...editing, coverImage: asset.url });
      await load();
      setMsg({ type: 'ok', text: 'Cover image uploaded.' });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    }
  };

  const filtered = articles.filter((a) => {
    if (filterStatus !== 'all' && a.status !== filterStatus) return false;
    if (search.trim() && !`${a.title} ${a.category} ${a.slug}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  if (editing) {
    return (
      <div className="space-y-3">
        <StatusBanner msg={msg} onClose={() => setMsg(null)} />
        <Card
          title={editing.id ? `Edit Article: ${editing.title}` : 'New Article'}
          subtitle="Create, format, categorize, schedule, or publish articles"
          actions={
            <>
              <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>
                Back to List
              </button>
              <button type="button" onClick={() => handleSave('draft')} className={BTN_SECONDARY}>
                <Save className="w-3.5 h-3.5" /> Save Draft
              </button>
              <button type="button" onClick={() => handleSave('published')} className={BTN_PRIMARY}>
                <Check className="w-3.5 h-3.5" /> Publish Article
              </button>
            </>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Article Title</label>
                <input
                  value={editing.title}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      title: e.target.value,
                      slug: editing.id ? editing.slug : slugify(e.target.value),
                    })
                  }
                  placeholder="Enter article headline..."
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">URL Slug</label>
                  <input
                    value={editing.slug}
                    onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Excerpt</label>
                  <input
                    value={editing.excerpt}
                    onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
                    placeholder="Concise summary shown in listings..."
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-semibold">Article Body (Formatted HTML)</label>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: 'H2', open: '<h2>', close: '</h2>' },
                      { label: 'P', open: '<p>', close: '</p>' },
                      { label: 'Bold', open: '<strong>', close: '</strong>' },
                      { label: 'Italic', open: '<em>', close: '</em>' },
                      { label: 'List', open: '<ul>\n  <li>', close: '</li>\n</ul>' },
                      { label: 'Quote', open: '<blockquote>', close: '</blockquote>' },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => insertFormat(btn.open, btn.close)}
                        className="px-2 py-0.5 rounded border border-[#CBD5E1] dark:border-[#1E497A] text-[10px] font-semibold hover:bg-slate-100 dark:hover:bg-[#0A2547]"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  ref={bodyRef}
                  rows={10}
                  value={editing.bodyHtml}
                  onChange={(e) => setEditing({ ...editing, bodyHtml: e.target.value })}
                  className={`${TEXTAREA_CLS} font-mono`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Pull Quote Callout</label>
                  <input
                    value={editing.quoteText || ''}
                    onChange={(e) => setEditing({ ...editing, quoteText: e.target.value })}
                    placeholder="Highlighted quote inside article..."
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Quote Attribution</label>
                  <input
                    value={editing.quoteAuthor || ''}
                    onChange={(e) => setEditing({ ...editing, quoteAuthor: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 bg-[#F8FAFC] dark:bg-[#03162D] p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661]">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Publishing Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as ContentStatus })}
                  className={INPUT_CLS}
                >
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                  <option value="trashed">Trashed</option>
                </select>
              </div>
              {editing.status === 'scheduled' && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Scheduled Publish ISO Time</label>
                  <input
                    value={editing.scheduledAt || '2026-12-20T09:00:00+05:45'}
                    onChange={(e) => setEditing({ ...editing, scheduledAt: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold mb-1">Category</label>
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className={INPUT_CLS}
                >
                  {['Lifestyle', 'Productivity', 'Self-Development', 'Travel', 'Technology', 'Photography', 'General'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Tags (comma separated)</label>
                <input
                  value={editing.tags.join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      tags: e.target.value
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Display Date</label>
                  <input
                    value={editing.publishedAt || ''}
                    onChange={(e) => setEditing({ ...editing, publishedAt: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Reading Time</label>
                  <input
                    value={editing.readingTime}
                    onChange={(e) => setEditing({ ...editing, readingTime: e.target.value })}
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Cover Image</label>
                <img src={editing.coverImage} alt="" className="w-full h-28 object-cover rounded-lg border border-[#E2E8F0] dark:border-[#123661] mb-2" />
                <select
                  value={editing.coverImage}
                  onChange={(e) => setEditing({ ...editing, coverImage: e.target.value })}
                  className={`${INPUT_CLS} mb-1.5`}
                >
                  <option value={SALIKRAM_ASSET_URLS.banners.articles}>Temple Against Blue Sky</option>
                  <option value={SALIKRAM_ASSET_URLS.banners.about}>Clouds Over Green Valley</option>
                  <option value={SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk}>Kalinchok Cliff Walk</option>
                  <option value={SALIKRAM_ASSET_URLS.travel.mustangSnowLine}>Mustang Snow Line</option>
                  {media
                    .filter((m) => m.mimeType.startsWith('image/'))
                    .map((m) => (
                      <option key={m.id} value={m.url}>
                        {m.fileName}
                      </option>
                    ))}
                </select>
                <label className={`${BTN_SECONDARY} w-full justify-center cursor-pointer`}>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload New Cover</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleUploadCover} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={editing.featured}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                />
                Feature on Homepage
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={editing.commentsEnabled}
                  onChange={(e) => setEditing({ ...editing, commentsEnabled: e.target.checked })}
                />
                Allow Reader Comments
              </label>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedArticles = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Articles Management"
        subtitle={`${articles.length} total articles across published, draft, scheduled, and archived states`}
        actions={
          <button type="button" onClick={() => setEditing(createEmpty())} className={BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> New Article
          </button>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap gap-1">
            {['all', 'published', 'draft', 'scheduled', 'archived', 'trashed'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setFilterStatus(st);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                  filterStatus === st
                    ? 'bg-[#155EEF] text-white'
                    : 'bg-slate-100 dark:bg-[#0A2547] text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter articles..."
              className="w-full h-8 pl-8 pr-2 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs"
            />
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="mb-3 px-3 py-2 rounded-lg bg-[#EFF6FF] dark:bg-[#0A294E] border border-blue-200 dark:border-[#1A4377] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#155EEF] dark:text-[#38BDF8]">{selectedIds.length} article(s) selected</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => handleBulkAction('published')} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold">
                Publish
              </button>
              <button type="button" onClick={() => handleBulkAction('draft')} className="px-2.5 py-1 rounded bg-slate-700 text-white text-[11px] font-semibold">
                Move to Draft
              </button>
              <button type="button" onClick={() => handleBulkAction('archived')} className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-[#1E497A] text-[11px] font-semibold">
                Archive
              </button>
              <button type="button" onClick={() => handleBulkAction('trashed')} className="px-2.5 py-1 rounded border border-amber-300 text-amber-700 text-[11px] font-semibold">
                Trash
              </button>
              {confirmBulkDelete ? (
                <>
                  <button type="button" onClick={() => handleBulkAction('delete')} className="px-2.5 py-1 rounded bg-red-600 text-white text-[11px] font-semibold">
                    Confirm Permanent Delete
                  </button>
                  <button type="button" onClick={() => setConfirmBulkDelete(false)} className="px-2 py-1 text-[11px]">
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmBulkDelete(true)} className="px-2.5 py-1 rounded bg-red-50 text-red-600 text-[11px] font-semibold">
                  Delete Selected
                </button>
              )}
              <button type="button" onClick={() => setSelectedIds([])} className="text-[11px] underline ml-1">
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10.5px] text-slate-400 border-b border-[#E2E8F0] dark:border-[#123661]">
                <th className="py-2 pr-2 w-7">
                  <input
                    type="checkbox"
                    aria-label="Select all articles on page"
                    checked={pagedArticles.length > 0 && pagedArticles.every((a) => selectedIds.includes(a.id))}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds((prev) => Array.from(new Set([...prev, ...pagedArticles.map((a) => a.id)])));
                      } else {
                        const pageIds = new Set(pagedArticles.map((a) => a.id));
                        setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
                      }
                    }}
                  />
                </th>
                <th className="py-2 pr-3">Article</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Views</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0F2F57]">
              {pagedArticles.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 pr-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${a.title}`}
                      checked={selectedIds.includes(a.id)}
                      onChange={(e) =>
                        setSelectedIds((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)))
                      }
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2.5">
                      <img src={a.coverImage} alt="" className="w-12 h-7 rounded object-cover shrink-0" />
                      <div>
                        <div className="font-semibold text-[#0F172A] dark:text-white">{a.title}</div>
                        <div className="text-[10.5px] text-slate-400">/articles/{a.slug}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 pr-3">{a.category}</td>
                  <td className="py-2 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                        a.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700'
                          : a.status === 'scheduled'
                          ? 'bg-purple-50 text-purple-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{a.views.toLocaleString()}</td>
                  <td className="py-2 pr-3 text-slate-500">{a.publishedAt || a.scheduledAt || '—'}</td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {a.status === 'published' && (
                      <a href={getPublicSiteUrl(`/articles/${a.slug}`)} target="_blank" rel="noopener noreferrer" className="inline-block p-1.5 hover:text-[#155EEF]" title="View Live">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button type="button" onClick={() => setEditing(a)} className="p-1.5 hover:text-[#155EEF]" title="Edit">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => handleDuplicate(a)} className="p-1.5 hover:text-[#155EEF]" title="Duplicate">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {a.status === 'trashed' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await client.saveArticle({ ...a, status: 'draft' });
                          await load();
                          await onChanged?.();
                        }}
                        className="p-1.5 hover:text-emerald-600"
                        title="Restore to Draft"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                    {confirmDeleteId === a.id ? (
                      <span className="inline-flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await client.deleteArticle(a.id);
                            setConfirmDeleteId(null);
                            await load();
                            await onChanged?.();
                          }}
                          className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                        >
                          Confirm
                        </button>
                        <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-[10px] px-1">
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(a.id)}
                        className="p-1.5 hover:text-red-600"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Page {safePage} of {totalPages} ({filtered.length} matching articles)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={BTN_SECONDARY}
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={BTN_SECONDARY}
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ================= 2. PAGES MODULE ================= */
function PagesModule({
  client,
  activeTab,
  onChanged,
}: {
  client: AdminApiClient;
  activeTab?: string;
  onChanged?: () => Promise<void> | void;
}) {
  const [pages, setPages] = useState<PageRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'trashed'>(() =>
    ['published', 'draft', 'trashed'].includes(activeTab || '') ? (activeTab as 'published' | 'draft' | 'trashed') : 'all'
  );
  const [editing, setEditing] = useState<PageRecord | null>(null);
  const [contentJson, setContentJson] = useState('');
  const [editorMode, setEditorMode] = useState<'visual' | 'json'>('visual');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (['all', 'published', 'draft', 'trashed'].includes(activeTab || '')) {
      setStatusFilter((activeTab || 'all') as 'all' | 'published' | 'draft' | 'trashed');
    }
  }, [activeTab]);

  const load = async () => setPages(await client.listPages());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const startEdit = (p: PageRecord) => {
    setEditing(p);
    setContentJson(JSON.stringify(p.content, null, 2));
    setEditorMode('visual');
  };

  const handleSave = async () => {
    if (!editing) return;
    try {
      const parsed = JSON.parse(contentJson || '{}');
      const saved = await client.savePage({ ...editing, content: parsed });
      setEditing(saved);
      setContentJson(JSON.stringify(saved.content, null, 2));
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: `Saved page "/${saved.slug}".` });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  const parsedEditingContent = (() => {
    try {
      return JSON.parse(contentJson || '{}') as Record<string, unknown>;
    } catch {
      return {};
    }
  })();

  const updateContentObj = (updater: (prev: Record<string, unknown>) => Record<string, unknown>) => {
    const next = updater(parsedEditingContent);
    setContentJson(JSON.stringify(next, null, 2));
  };

  const filteredPages = pages.filter((p) => statusFilter === 'all' || p.status === statusFilter);

  const tiptapFallback = <div className="p-6 text-center text-xs text-slate-500">Loading Visual Editor...</div>;

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Pages Manager"
        subtitle="Manage core pages (About, Contact, Privacy, Terms) and custom CMS routes with Visual Tiptap Editor"
        actions={
          <button
            type="button"
            onClick={() =>
              startEdit({
                id: '',
                slug: 'resources-guide',
                title: 'New Custom Page',
                template: 'custom',
                status: 'published',
                content: { bodyHtml: '<p>Custom CMS page content rendered cleanly at /resources-guide.</p>' },
                seoTitle: 'New Custom Page | Salikram Timalsina',
                seoDescription: '',
                showInSitemap: true,
                updatedAt: '',
                createdAt: '',
              })
            }
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" /> New Custom Page
          </button>
        }
      >
        {editing ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Page Title</label>
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Slug</label>
                <input
                  value={editing.slug}
                  disabled={Boolean(editing.id && editing.template !== 'custom')}
                  onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as PageRecord['status'] })}
                  className={INPUT_CLS}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="trashed">Trashed</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">SEO Description</label>
              <input
                value={editing.seoDescription || ''}
                onChange={(e) => setEditing({ ...editing, seoDescription: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="block text-[11px] font-semibold">Page Content Editor ({editing.template})</label>
              <div className="inline-flex rounded-lg border border-[#CBD5E1] dark:border-[#123661] overflow-hidden text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditorMode('visual')}
                  className={`px-2.5 py-1 font-semibold ${editorMode === 'visual' ? 'bg-[#155EEF] text-white' : ''}`}
                >
                  Visual Editor
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('json')}
                  className={`px-2.5 py-1 font-semibold ${editorMode === 'json' ? 'bg-[#155EEF] text-white' : ''}`}
                >
                  Structured JSON
                </button>
              </div>
            </div>

            {editorMode === 'json' ? (
              <textarea
                rows={12}
                value={contentJson}
                onChange={(e) => setContentJson(e.target.value)}
                className={`${TEXTAREA_CLS} font-mono`}
              />
            ) : editing.template === 'about' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Hero Heading</label>
                    <input
                      value={String(parsedEditingContent.heading || 'About Me')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, heading: e.target.value }))}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Hero Subtitle / Role</label>
                    <input
                      value={String(parsedEditingContent.subtitle || '')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, subtitle: e.target.value }))}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Location</label>
                    <input
                      value={String(parsedEditingContent.location || '')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, location: e.target.value }))}
                      placeholder="Kathmandu, Nepal"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Portrait Image URL</label>
                    <input
                      value={String(parsedEditingContent.portraitImage || '')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, portraitImage: e.target.value }))}
                      placeholder="Select or paste portrait image URL"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Optional Cover Banner URL</label>
                    <input
                      value={String(parsedEditingContent.coverPhotoUrl || '')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, coverPhotoUrl: e.target.value }))}
                      placeholder="Leave empty to omit cover banner"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Personal Quotation</label>
                    <input
                      value={String(parsedEditingContent.personalQuotation || '')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, personalQuotation: e.target.value }))}
                      placeholder="Overrides site tagline on About hero"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">CV / Resume URL (Optional)</label>
                    <input
                      value={String(parsedEditingContent.resumeUrl || '')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, resumeUrl: e.target.value }))}
                      placeholder="https://media.salikramtimalsina.com.np/..."
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">CV / Resume Button Label</label>
                    <input
                      value={String(parsedEditingContent.resumeLabel || 'View / Download CV')}
                      onChange={(e) => updateContentObj((p) => ({ ...p, resumeLabel: e.target.value }))}
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={parsedEditingContent.showSocialProfiles !== false}
                        onChange={(e) => updateContentObj((p) => ({ ...p, showSocialProfiles: e.target.checked }))}
                      />
                      <span>Show Social Profile Buttons</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">Introduction (Visual Editor)</label>
                  <Suspense fallback={tiptapFallback}>
                    <LazyTiptapPageEditor
                      value={String(parsedEditingContent.intro || '<p></p>')}
                      allowAdInsert={false}
                      minHeightPx={160}
                      client={client}
                      onChange={(html) => updateContentObj((p) => ({ ...p, intro: html }))}
                    />
                  </Suspense>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">Detailed Biography (Optional — leave empty to hide)</label>
                  <Suspense fallback={tiptapFallback}>
                    <LazyTiptapPageEditor
                      value={String(parsedEditingContent.detailedBio || '<p></p>')}
                      allowAdInsert={false}
                      minHeightPx={160}
                      client={client}
                      onChange={(html) => updateContentObj((p) => ({ ...p, detailedBio: html }))}
                    />
                  </Suspense>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1">Journey Section Title & Narrative (leave empty to hide)</label>
                  <input
                    value={String(parsedEditingContent.journeyTitle || 'My Journey')}
                    onChange={(e) => updateContentObj((p) => ({ ...p, journeyTitle: e.target.value }))}
                    className={`${INPUT_CLS} mb-2`}
                  />
                  <Suspense fallback={tiptapFallback}>
                    <LazyTiptapPageEditor
                      value={String(parsedEditingContent.journeyText || '<p></p>')}
                      allowAdInsert={false}
                      minHeightPx={170}
                      client={client}
                      onChange={(html) => updateContentObj((p) => ({ ...p, journeyText: html }))}
                    />
                  </Suspense>
                </div>

                {/* Experience Builder */}
                {(() => {
                  const experienceList = Array.isArray(parsedEditingContent.experience)
                    ? (parsedEditingContent.experience as Array<{ id: string; role: string; organization: string; period?: string; location?: string; description?: string }>)
                    : [];
                  const educationList = Array.isArray(parsedEditingContent.education)
                    ? (parsedEditingContent.education as Array<{ id: string; degree: string; institution: string; period?: string; location?: string; description?: string }>)
                    : [];
                  const achievementsList = Array.isArray(parsedEditingContent.achievements)
                    ? (parsedEditingContent.achievements as Array<{ id: string; title: string; year?: string; detail?: string }>)
                    : [];
                  const certsList = Array.isArray(parsedEditingContent.certifications)
                    ? (parsedEditingContent.certifications as Array<{ id: string; title: string; issuer?: string; year?: string; credentialUrl?: string }>)
                    : [];
                  const pubsList = Array.isArray(parsedEditingContent.publications)
                    ? (parsedEditingContent.publications as Array<{ id: string; title: string; venue?: string; year?: string; url?: string }>)
                    : [];
                  const skillsCsv = Array.isArray(parsedEditingContent.skills)
                    ? (parsedEditingContent.skills as Array<string | { name: string }>).map((s) => (typeof s === 'string' ? s : s.name)).join(', ')
                    : '';
                  const interestsCsv = Array.isArray(parsedEditingContent.interests)
                    ? (parsedEditingContent.interests as string[]).join(', ')
                    : '';

                  return (
                    <div className="space-y-4 pt-2 border-t border-[#E4E7EC] dark:border-[#123661]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">Skills (comma-separated, leave blank to hide)</label>
                          <input
                            value={skillsCsv}
                            onChange={(e) =>
                              updateContentObj((p) => ({
                                ...p,
                                skills: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                              }))
                            }
                            placeholder="Editorial Writing, Productivity Systems, Photography..."
                            className={INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1">Interests / Topics (comma-separated, leave blank to hide)</label>
                          <input
                            value={interestsCsv}
                            onChange={(e) =>
                              updateContentObj((p) => ({
                                ...p,
                                interests: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                              }))
                            }
                            placeholder="Education, Himalayan Travel, Public Policy..."
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>

                      {/* Experience entries */}
                      <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">Experience Entries ({experienceList.length})</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateContentObj((p) => ({
                                ...p,
                                experience: [...experienceList, { id: `exp-${Date.now()}`, role: '', organization: '', period: '', location: '', description: '' }],
                              }))
                            }
                            className={BTN_SECONDARY}
                          >
                            <Plus className="w-3 h-3" /> Add Role
                          </button>
                        </div>
                        {experienceList.map((item, idx) => (
                          <div key={item.id} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center p-2 rounded-lg bg-[#F9FAFB] dark:bg-[#02162E]">
                            <input
                              placeholder="Role / Title"
                              value={item.role}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  experience: experienceList.map((x, i) => (i === idx ? { ...x, role: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <input
                              placeholder="Organization"
                              value={item.organization}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  experience: experienceList.map((x, i) => (i === idx ? { ...x, organization: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <input
                              placeholder="Period (e.g. 2022–Present)"
                              value={item.period || ''}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  experience: experienceList.map((x, i) => (i === idx ? { ...x, period: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <input
                              placeholder="Short description"
                              value={item.description || ''}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  experience: experienceList.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateContentObj((p) => ({
                                  ...p,
                                  experience: experienceList.filter((_, i) => i !== idx),
                                }))
                              }
                              className={BTN_DANGER}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Education entries */}
                      <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">Education Entries ({educationList.length})</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateContentObj((p) => ({
                                ...p,
                                education: [...educationList, { id: `edu-${Date.now()}`, degree: '', institution: '', period: '', location: '', description: '' }],
                              }))
                            }
                            className={BTN_SECONDARY}
                          >
                            <Plus className="w-3 h-3" /> Add Education
                          </button>
                        </div>
                        {educationList.map((item, idx) => (
                          <div key={item.id} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center p-2 rounded-lg bg-[#F9FAFB] dark:bg-[#02162E]">
                            <input
                              placeholder="Degree / Program"
                              value={item.degree}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  education: educationList.map((x, i) => (i === idx ? { ...x, degree: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <input
                              placeholder="Institution"
                              value={item.institution}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  education: educationList.map((x, i) => (i === idx ? { ...x, institution: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <input
                              placeholder="Period"
                              value={item.period || ''}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  education: educationList.map((x, i) => (i === idx ? { ...x, period: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <input
                              placeholder="Notes"
                              value={item.description || ''}
                              onChange={(e) =>
                                updateContentObj((p) => ({
                                  ...p,
                                  education: educationList.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)),
                                }))
                              }
                              className={INPUT_CLS}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateContentObj((p) => ({
                                  ...p,
                                  education: educationList.filter((_, i) => i !== idx),
                                }))
                              }
                              className={BTN_DANGER}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Achievements, Certifications & Publications */}
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                        <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">Achievements ({achievementsList.length})</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateContentObj((p) => ({
                                  ...p,
                                  achievements: [...achievementsList, { id: `ach-${Date.now()}`, title: '', year: '', detail: '' }],
                                }))
                              }
                              className={BTN_SECONDARY}
                            >
                              <Plus className="w-3 h-3" /> Add
                            </button>
                          </div>
                          {achievementsList.map((item, idx) => (
                            <div key={item.id} className="space-y-1.5 p-2 rounded-lg bg-[#F9FAFB] dark:bg-[#02162E]">
                              <div className="flex gap-1.5">
                                <input
                                  placeholder="Title"
                                  value={item.title}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      achievements: achievementsList.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                                    }))
                                  }
                                  className={INPUT_CLS}
                                />
                                <input
                                  placeholder="Year"
                                  value={item.year || ''}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      achievements: achievementsList.map((x, i) => (i === idx ? { ...x, year: e.target.value } : x)),
                                    }))
                                  }
                                  className={`${INPUT_CLS} w-20`}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      achievements: achievementsList.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className={BTN_DANGER}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <input
                                placeholder="Detail"
                                value={item.detail || ''}
                                onChange={(e) =>
                                  updateContentObj((p) => ({
                                    ...p,
                                    achievements: achievementsList.map((x, i) => (i === idx ? { ...x, detail: e.target.value } : x)),
                                  }))
                                }
                                className={INPUT_CLS}
                              />
                            </div>
                          ))}
                        </div>

                        <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">Certifications ({certsList.length})</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateContentObj((p) => ({
                                  ...p,
                                  certifications: [...certsList, { id: `cert-${Date.now()}`, title: '', issuer: '', year: '', credentialUrl: '' }],
                                }))
                              }
                              className={BTN_SECONDARY}
                            >
                              <Plus className="w-3 h-3" /> Add
                            </button>
                          </div>
                          {certsList.map((item, idx) => (
                            <div key={item.id} className="space-y-1.5 p-2 rounded-lg bg-[#F9FAFB] dark:bg-[#02162E]">
                              <div className="flex gap-1.5">
                                <input
                                  placeholder="Certificate title"
                                  value={item.title}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      certifications: certsList.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                                    }))
                                  }
                                  className={INPUT_CLS}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      certifications: certsList.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className={BTN_DANGER}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="flex gap-1.5">
                                <input
                                  placeholder="Issuer"
                                  value={item.issuer || ''}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      certifications: certsList.map((x, i) => (i === idx ? { ...x, issuer: e.target.value } : x)),
                                    }))
                                  }
                                  className={INPUT_CLS}
                                />
                                <input
                                  placeholder="Year"
                                  value={item.year || ''}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      certifications: certsList.map((x, i) => (i === idx ? { ...x, year: e.target.value } : x)),
                                    }))
                                  }
                                  className={`${INPUT_CLS} w-20`}
                                />
                              </div>
                              <input
                                placeholder="Credential URL (optional)"
                                value={item.credentialUrl || ''}
                                onChange={(e) =>
                                  updateContentObj((p) => ({
                                    ...p,
                                    certifications: certsList.map((x, i) => (i === idx ? { ...x, credentialUrl: e.target.value } : x)),
                                  }))
                                }
                                className={INPUT_CLS}
                              />
                            </div>
                          ))}
                        </div>

                        <div className="p-3 rounded-xl border border-[#E4E7EC] dark:border-[#123661] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">Publications ({pubsList.length})</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateContentObj((p) => ({
                                  ...p,
                                  publications: [...pubsList, { id: `pub-${Date.now()}`, title: '', venue: '', year: '', url: '' }],
                                }))
                              }
                              className={BTN_SECONDARY}
                            >
                              <Plus className="w-3 h-3" /> Add
                            </button>
                          </div>
                          {pubsList.map((item, idx) => (
                            <div key={item.id} className="space-y-1.5 p-2 rounded-lg bg-[#F9FAFB] dark:bg-[#02162E]">
                              <div className="flex gap-1.5">
                                <input
                                  placeholder="Publication title"
                                  value={item.title}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      publications: pubsList.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                                    }))
                                  }
                                  className={INPUT_CLS}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      publications: pubsList.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className={BTN_DANGER}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="flex gap-1.5">
                                <input
                                  placeholder="Journal / Venue"
                                  value={item.venue || ''}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      publications: pubsList.map((x, i) => (i === idx ? { ...x, venue: e.target.value } : x)),
                                    }))
                                  }
                                  className={INPUT_CLS}
                                />
                                <input
                                  placeholder="Year"
                                  value={item.year || ''}
                                  onChange={(e) =>
                                    updateContentObj((p) => ({
                                      ...p,
                                      publications: pubsList.map((x, i) => (i === idx ? { ...x, year: e.target.value } : x)),
                                    }))
                                  }
                                  className={`${INPUT_CLS} w-20`}
                                />
                              </div>
                              <input
                                placeholder="Link URL (optional)"
                                value={item.url || ''}
                                onChange={(e) =>
                                  updateContentObj((p) => ({
                                    ...p,
                                    publications: pubsList.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)),
                                  }))
                                }
                                className={INPUT_CLS}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-[11px] font-semibold mb-1">Closing Section Title & Content (leave empty to hide)</label>
                  <input
                    value={String(parsedEditingContent.closingTitle || 'Philosophy & Looking Ahead')}
                    onChange={(e) => updateContentObj((p) => ({ ...p, closingTitle: e.target.value }))}
                    className={`${INPUT_CLS} mb-2`}
                  />
                  <Suspense fallback={tiptapFallback}>
                    <LazyTiptapPageEditor
                      value={String(parsedEditingContent.closingText || '<p></p>')}
                      allowAdInsert={false}
                      minHeightPx={160}
                      client={client}
                      onChange={(html) => updateContentObj((p) => ({ ...p, closingText: html }))}
                    />
                  </Suspense>
                </div>
              </div>
            ) : editing.template === 'privacy' || editing.template === 'terms' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Last Updated Label</label>
                  <input
                    value={String(parsedEditingContent.lastUpdated || 'December 15, 2026')}
                    onChange={(e) => updateContentObj((p) => ({ ...p, lastUpdated: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Opening Summary (Visual Editor)</label>
                  <Suspense fallback={tiptapFallback}>
                    <LazyTiptapPageEditor
                      value={String(parsedEditingContent.intro || '<p></p>')}
                      allowAdInsert={false}
                      minHeightPx={160}
                      client={client}
                      onChange={(html) => updateContentObj((p) => ({ ...p, intro: html }))}
                    />
                  </Suspense>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold">Legal Document Sections</span>
                    <button
                      type="button"
                      onClick={() => {
                        const existingSecs = Array.isArray(parsedEditingContent.sections)
                          ? (parsedEditingContent.sections as Array<{ id: string; title: string; body: string }>)
                          : [];
                        updateContentObj((p) => ({
                          ...p,
                          sections: [
                            ...existingSecs,
                            { id: `sec-${Date.now()}`, title: `${existingSecs.length + 1}. New Section`, body: '<p>Section text...</p>' },
                          ],
                        }));
                      }}
                      className={BTN_SECONDARY}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Section
                    </button>
                  </div>
                  {(Array.isArray(parsedEditingContent.sections)
                    ? (parsedEditingContent.sections as Array<{ id: string; title: string; body: string }>)
                    : []
                  ).map((sec, idx) => (
                    <div key={sec.id || idx} className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          value={sec.title}
                          onChange={(e) => {
                            const list = [...(parsedEditingContent.sections as Array<{ id: string; title: string; body: string }>)];
                            list[idx] = { ...list[idx], title: e.target.value };
                            updateContentObj((p) => ({ ...p, sections: list }));
                          }}
                          placeholder="Section Heading"
                          className={INPUT_CLS}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const list = (parsedEditingContent.sections as Array<{ id: string; title: string; body: string }>).filter((_, i) => i !== idx);
                            updateContentObj((p) => ({ ...p, sections: list }));
                          }}
                          className="p-2 text-red-600"
                          title="Remove Section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <Suspense fallback={tiptapFallback}>
                        <LazyTiptapPageEditor
                          value={sec.body || '<p></p>'}
                          allowAdInsert={false}
                          minHeightPx={160}
                          client={client}
                          onChange={(html) => {
                            const list = [...(parsedEditingContent.sections as Array<{ id: string; title: string; body: string }>)];
                            list[idx] = { ...list[idx], body: html };
                            updateContentObj((p) => ({ ...p, sections: list }));
                          }}
                        />
                      </Suspense>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <Suspense fallback={tiptapFallback}>
                <LazyTiptapPageEditor
                  value={String(parsedEditingContent.bodyHtml || parsedEditingContent.intro || '<p></p>')}
                  allowAdInsert={false}
                  minHeightPx={320}
                  client={client}
                  onChange={(html) => {
                    updateContentObj((p) => ({ ...p, bodyHtml: html }));
                  }}
                />
              </Suspense>
            )}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editing.showInSitemap}
                  onChange={(e) => setEditing({ ...editing, showInSitemap: e.target.checked })}
                />
                Include in sitemap.xml
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>
                  Cancel
                </button>
                <button type="button" onClick={handleSave} className={BTN_PRIMARY}>
                  <Save className="w-3.5 h-3.5" /> Save Page
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'published', 'draft', 'trashed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                    statusFilter === st ? 'bg-[#155EEF] text-white' : 'bg-slate-100 dark:bg-[#0A2547]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#0F2F57]">
              {filteredPages.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-[#0F172A] dark:text-white">{p.title}</div>
                    <div className="text-[11px] text-slate-400">
                      /{p.slug} · Template: {p.template} · Status: {p.status}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => startEdit(p)} className={BTN_SECONDARY}>
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    {p.template === 'custom' &&
                      (confirmDeleteId === p.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await client.deletePage(p.id);
                              setConfirmDeleteId(null);
                              await load();
                              await onChanged?.();
                            }}
                            className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                          >
                            Confirm
                          </button>
                          <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-[10px] px-1">
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setConfirmDeleteId(p.id)} className="p-1.5 text-red-600" title="Delete page">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ================= 3. VIDEOS MODULE ================= */
function VideosModule({ client, activeTab, onChanged }: { client: AdminApiClient; activeTab?: string; onChanged?: () => Promise<void> | void }) {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'trashed'>(() =>
    ['published', 'draft', 'trashed'].includes(activeTab || '') ? (activeTab as 'published' | 'draft' | 'trashed') : 'all'
  );
  const [editing, setEditing] = useState<VideoRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (['all', 'published', 'draft', 'trashed'].includes(activeTab || '')) {
      setStatusFilter((activeTab || 'all') as 'all' | 'published' | 'draft' | 'trashed');
    }
  }, [activeTab]);

  const load = async () => setVideos(await client.listVideos());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!editing) return;
    try {
      const saved = await client.saveVideo({ ...editing, slug: editing.slug || slugify(editing.title) });
      setEditing(null);
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: `Saved video "${saved.title}".` });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Videos Management"
        subtitle="Manage YouTube, Cloudflare Stream, or MP4 videos shown on Homepage and /videos"
        actions={
          <button
            type="button"
            onClick={() =>
              setEditing({
                id: '',
                slug: '',
                title: '',
                description: '',
                category: 'Travel',
                duration: '08:15',
                thumbnailUrl: SALIKRAM_ASSET_URLS.posters.valleyMist,
                sourceType: 'youtube',
                sourceUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
                views: 0,
                status: 'published',
                sortOrder: videos.length + 1,
                publishedAt: 'Just now',
                createdAt: '',
              })
            }
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" /> Add Video
          </button>
        }
      >
        {editing ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">Video Title</label>
              <input
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value, slug: editing.id ? editing.slug : slugify(e.target.value) })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Category</label>
              <input value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Source Type</label>
              <select
                value={editing.sourceType}
                onChange={(e) => setEditing({ ...editing, sourceType: e.target.value as VideoRecord['sourceType'] })}
                className={INPUT_CLS}
              >
                <option value="youtube">YouTube Embed URL</option>
                <option value="mp4">Direct MP4 URL</option>
                <option value="stream">Cloudflare Stream URL</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Video URL</label>
              <input value={editing.sourceUrl} onChange={(e) => setEditing({ ...editing, sourceUrl: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Duration Badge</label>
              <input value={editing.duration} onChange={(e) => setEditing({ ...editing, duration: e.target.value })} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Poster Thumbnail URL</label>
              <input value={editing.thumbnailUrl} onChange={(e) => setEditing({ ...editing, thumbnailUrl: e.target.value })} className={INPUT_CLS} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">Description</label>
              <textarea rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className={TEXTAREA_CLS} />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
              <button type="button" onClick={handleSave} className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save Video</button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'published', 'draft', 'trashed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                    statusFilter === st ? 'bg-[#155EEF] text-white' : 'bg-slate-100 dark:bg-[#0A2547]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {videos
                .filter((v) => statusFilter === 'all' || v.status === statusFilter)
                .map((v) => (
              <div key={v.id} className="flex gap-3 p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] items-center">
                <img src={v.thumbnailUrl} alt="" className="w-24 h-16 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-xs truncate">{v.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {v.category} · {v.duration} · {v.status}
                  </div>
                </div>
                <button type="button" onClick={() => setEditing(v)} className="p-1.5 hover:text-[#155EEF]"><Edit3 className="w-3.5 h-3.5" /></button>
                {confirmDeleteId === v.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await client.deleteVideo(v.id);
                        setConfirmDeleteId(null);
                        await load();
                        await onChanged?.();
                      }}
                      className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                    >
                      Confirm
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-[10px] px-1">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmDeleteId(v.id)} className="p-1.5 hover:text-red-600" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ================= 4. GALLERY MODULE ================= */
function GalleryModule({ client, activeTab, onChanged }: { client: AdminApiClient; activeTab?: string; onChanged?: () => Promise<void> | void }) {
  const [albums, setAlbums] = useState<GalleryAlbumRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'trashed'>(() =>
    ['published', 'draft', 'trashed'].includes(activeTab || '') ? (activeTab as 'published' | 'draft' | 'trashed') : 'all'
  );
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('');
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>(SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (['all', 'published', 'draft', 'trashed'].includes(activeTab || '')) {
      setStatusFilter((activeTab || 'all') as 'all' | 'published' | 'draft' | 'trashed');
    }
  }, [activeTab]);

  const load = async () => {
    const list = await client.listGallery();
    setAlbums(list);
    if (!selectedAlbumId && list.length > 0) setSelectedAlbumId(list[0].id);
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const filteredAlbums = albums.filter((a) => statusFilter === 'all' || a.status === statusFilter);
  const activeAlbum = filteredAlbums.find((a) => a.id === selectedAlbumId) || filteredAlbums[0];

  const handleCreateAlbum = async () => {
    if (!newAlbumTitle.trim()) return;
    await client.saveAlbum({
      id: '',
      slug: slugify(newAlbumTitle),
      title: newAlbumTitle.trim(),
      description: 'Curated photo collection by Salikram Timalsina',
      category: 'Nature',
      coverImage: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
      status: 'published',
      publishedAt: 'Dec 16, 2026',
      createdAt: '',
    });
    setNewAlbumTitle('');
    await load();
    await onChanged?.();
    setMsg({ type: 'ok', text: 'Gallery album created.' });
  };

  const handleAddPhoto = async () => {
    if (!activeAlbum || !newPhotoTitle.trim()) return;
    await client.savePhoto({
      id: '',
      albumId: activeAlbum.id,
      title: newPhotoTitle.trim(),
      altText: newPhotoTitle.trim(),
      caption: '',
      imageUrl: newPhotoUrl,
      cropMode: 'center',
      sortOrder: (activeAlbum.photos?.length || 0) + 1,
      createdAt: '',
    });
    setNewPhotoTitle('');
    await load();
    await onChanged?.();
    setMsg({ type: 'ok', text: 'Photo added to album.' });
  };

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Gallery & Albums"
        subtitle="Manage photography albums and individual lightbox photos"
        actions={
          <div className="flex items-center gap-2">
            <input
              value={newAlbumTitle}
              onChange={(e) => setNewAlbumTitle(e.target.value)}
              placeholder="New album title..."
              className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs"
            />
            <button type="button" onClick={handleCreateAlbum} className={BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Create Album
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap gap-1.5 mb-3">
          {(['all', 'published', 'draft', 'trashed'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                statusFilter === st ? 'bg-[#155EEF] text-white' : 'bg-slate-100 dark:bg-[#0A2547]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            {filteredAlbums.map((al) => (
              <div
                key={al.id}
                onClick={() => setSelectedAlbumId(al.id)}
                className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2.5 ${
                  al.id === selectedAlbumId
                    ? 'border-[#155EEF] bg-[#EFF6FF] dark:bg-[#0A2547]'
                    : 'border-[#E2E8F0] dark:border-[#123661]'
                }`}
              >
                <img src={al.coverImage} alt="" className="w-12 h-10 rounded object-cover" />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-xs truncate">{al.title}</div>
                  <div className="text-[10.5px] text-slate-400">{al.photos?.length || 0} photos · {al.status}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="lg:col-span-2 space-y-3">
            {activeAlbum && (
              <>
                <div className="flex flex-wrap gap-2 items-center p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661]">
                  <input
                    value={newPhotoTitle}
                    onChange={(e) => setNewPhotoTitle(e.target.value)}
                    placeholder="Photo caption/title..."
                    className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#041F3E] text-xs"
                  />
                  <select
                    value={newPhotoUrl}
                    onChange={(e) => setNewPhotoUrl(e.target.value)}
                    className="h-8 px-2 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#041F3E] text-xs"
                  >
                    <option value={SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk}>Kalinchok Cliff Walk</option>
                    <option value={SALIKRAM_ASSET_URLS.travel.kalinchokBronzeBell}>Kalinchok Bronze Bell</option>
                    <option value={SALIKRAM_ASSET_URLS.travel.mustangSnowLine}>Mustang Snow Line</option>
                    <option value={SALIKRAM_ASSET_URLS.photography.steps}>Mountain Steps</option>
                  </select>
                  <button type="button" onClick={handleAddPhoto} className={BTN_PRIMARY}>
                    <Plus className="w-3.5 h-3.5" /> Add Photo
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(activeAlbum.photos || []).map((ph) => (
                    <div key={ph.id} className="relative group rounded-lg overflow-hidden border border-[#E2E8F0] dark:border-[#123661]">
                      <img src={ph.imageUrl} alt={ph.altText} className="w-full aspect-[4/3] object-cover" />
                      <div className="p-1.5 text-[10.5px] font-medium truncate">{ph.title}</div>
                      <button
                        type="button"
                        onClick={async () => {
                          await client.deletePhoto(ph.id);
                          load();
                        }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </Card>


    </div>
  );
}

/* ================= 5. DOCUMENTS MODULE ================= */
function DocumentsModule({ client, activeTab, onChanged }: { client: AdminApiClient; activeTab?: string; onChanged?: () => Promise<void> | void }) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'trashed'>(() =>
    ['published', 'draft', 'trashed'].includes(activeTab || '') ? (activeTab as 'published' | 'draft' | 'trashed') : 'all'
  );
  const [editing, setEditing] = useState<DocumentRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (['all', 'published', 'draft', 'trashed'].includes(activeTab || '')) {
      setStatusFilter((activeTab || 'all') as 'all' | 'published' | 'draft' | 'trashed');
    }
  }, [activeTab]);

  const load = async () => setDocs(await client.listDocuments());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const inferFileType = (name: string): DocumentRecord['fileType'] => {
    const lower = name.toLowerCase();
    if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'DOCX';
    if (lower.endsWith('.pptx') || lower.endsWith('.ppt')) return 'PPTX';
    return 'PDF';
  };

  const makeBlankDoc = (): DocumentRecord => ({
    id: '',
    slug: '',
    title: '',
    fileName: 'Resource.pdf',
    fileType: 'PDF',
    fileSize: '1.0 MB',
    fileUrl: '',
    description: '',
    category: 'Study Notes',
    downloads: 0,
    allowPreview: true,
    allowDownload: true,
    version: '1.0',
    status: 'published',
    publishedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    createdAt: '',
    educationLevel: '',
    grade: '',
    subject: '',
    unit: '',
    chapter: '',
    topic: '',
    academicYear: '',
    resourceType: 'Notes',
    language: 'Nepali / English',
    files: [],
  });

  const startEdit = (d: DocumentRecord) => {
    const files =
      Array.isArray(d.files) && d.files.length > 0
        ? d.files
        : d.fileUrl
          ? [
              {
                id: `file-${Date.now()}`,
                title: d.title || d.fileName,
                fileName: d.fileName,
                fileType: d.fileType,
                fileSize: d.fileSize,
                fileUrl: d.fileUrl,
                allowPreview: d.allowPreview,
                allowDownload: d.allowDownload,
                visible: true,
                order: 1,
                downloads: d.downloads,
              },
            ]
          : [];
    setEditing({ ...makeBlankDoc(), ...d, files });
  };

  const handleUploadAttachments = async (e: React.ChangeEvent<HTMLInputElement>, replaceIndex?: number) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length || !editing) return;
    try {
      const uploadedItems: NonNullable<DocumentRecord['files']> = [];
      for (const file of selectedFiles) {
        const base64Data = await readFileAsDataUrl(file);
        const asset = await client.uploadMedia({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
          folder: 'documents',
          altText: file.name,
        });
        const fType = inferFileType(file.name);
        const fSize = `${Math.max(0.1, asset.sizeBytes / 1024 / 1024).toFixed(1)} MB`;
        uploadedItems.push({
          id: `file-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          title: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          fileType: fType,
          fileSize: fSize,
          fileUrl: asset.url,
          allowPreview: true,
          allowDownload: true,
          visible: true,
          order: (editing.files?.length || 0) + uploadedItems.length + 1,
          downloads: 0,
        });
      }
      setEditing((prev) => {
        if (!prev) return prev;
        const currentFiles = [...(prev.files || [])];
        if (typeof replaceIndex === 'number' && uploadedItems[0]) {
          currentFiles[replaceIndex] = {
            ...currentFiles[replaceIndex],
            ...uploadedItems[0],
            id: currentFiles[replaceIndex].id,
            title: currentFiles[replaceIndex].title || uploadedItems[0].title,
            order: currentFiles[replaceIndex].order,
          };
        } else {
          currentFiles.push(...uploadedItems);
        }
        const primary = currentFiles[0];
        return {
          ...prev,
          title: prev.title || uploadedItems[0]?.title || '',
          slug: prev.slug || slugify(prev.title || uploadedItems[0]?.title || ''),
          fileName: primary?.fileName || prev.fileName,
          fileType: primary?.fileType || prev.fileType,
          fileSize: primary?.fileSize || prev.fileSize,
          fileUrl: primary?.fileUrl || prev.fileUrl,
          files: currentFiles.map((item, idx) => ({ ...item, order: idx + 1 })),
        };
      });
      setMsg({ type: 'ok', text: `Uploaded ${uploadedItems.length} attachment(s). Click Save Resource to publish changes.` });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveDoc = async () => {
    if (!editing || !editing.title.trim()) {
      setMsg({ type: 'err', text: 'Document title is required.' });
      return;
    }
    const cleanFiles = (editing.files || []).filter((f) => f.fileUrl?.trim());
    const primary = cleanFiles.find((f) => f.visible !== false) || cleanFiles[0];
    const resolvedUrl = primary?.fileUrl || editing.fileUrl.trim();
    if (!resolvedUrl) {
      setMsg({ type: 'err', text: 'Attach or enter at least one file URL before saving.' });
      return;
    }
    const payload: DocumentRecord = {
      ...editing,
      slug: (editing.slug || slugify(editing.title)).trim(),
      title: editing.title.trim(),
      fileName: primary?.fileName || editing.fileName.trim() || `${slugify(editing.title)}.pdf`,
      fileType: (primary?.fileType || editing.fileType || 'PDF') as DocumentRecord['fileType'],
      fileSize: primary?.fileSize || editing.fileSize || '1.0 MB',
      fileUrl: resolvedUrl,
      files: cleanFiles.map((f, idx) => ({ ...f, order: idx + 1 })),
    };
    try {
      await client.saveDocument(payload);
      setEditing(null);
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: `Saved resource "${payload.title}".` });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    }
  };

  const moveAttachment = (idx: number, dir: -1 | 1) => {
    if (!editing?.files) return;
    const target = idx + dir;
    if (target < 0 || target >= editing.files.length) return;
    const copy = [...editing.files];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setEditing({ ...editing, files: copy.map((f, i) => ({ ...f, order: i + 1 })) });
  };

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Documents & Educational Resources"
        subtitle="Manage multi-file study notes, syllabus PDFs, slides, and Nepali/English academic resources"
        actions={
          !editing && (
            <button type="button" onClick={() => setEditing(makeBlankDoc())} className={BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Add Resource
            </button>
          )
        }
      >
        {editing ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Resource Title</label>
                <input
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value, slug: editing.id ? editing.slug : slugify(e.target.value) })}
                  placeholder="e.g. Class 10 Science Unit 1 Notes"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">URL Slug</label>
                <input
                  value={editing.slug}
                  onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                  placeholder="class-10-science-unit-1"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Category</label>
                <input
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  placeholder="Study Notes / Guides"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Education Level</label>
                <input
                  value={editing.educationLevel || ''}
                  onChange={(e) => setEditing({ ...editing, educationLevel: e.target.value })}
                  placeholder="e.g. School / +2 / Bachelor"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Grade / Class / Semester</label>
                <input
                  value={editing.grade || ''}
                  onChange={(e) => setEditing({ ...editing, grade: e.target.value })}
                  placeholder="e.g. Grade 10 / BBS 1st Year"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Subject</label>
                <input
                  value={editing.subject || ''}
                  onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                  placeholder="e.g. Science / Economics / नेपाली"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Unit</label>
                <input
                  value={editing.unit || ''}
                  onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                  placeholder="Unit 1"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Chapter / Lesson</label>
                <input
                  value={editing.chapter || ''}
                  onChange={(e) => setEditing({ ...editing, chapter: e.target.value })}
                  placeholder="Chapter 2"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Topic / Keyword</label>
                <input
                  value={editing.topic || ''}
                  onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                  placeholder="Specific topic..."
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Resource Type</label>
                <input
                  value={editing.resourceType || ''}
                  onChange={(e) => setEditing({ ...editing, resourceType: e.target.value })}
                  placeholder="Notes / Question Bank / Syllabus / Slides"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Language</label>
                <select
                  value={editing.language || 'English'}
                  onChange={(e) => setEditing({ ...editing, language: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="English">English</option>
                  <option value="Nepali">Nepali (नेपाली)</option>
                  <option value="Nepali / English">Nepali / English</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Academic Year / Version</label>
                <div className="flex gap-2">
                  <input
                    value={editing.academicYear || ''}
                    onChange={(e) => setEditing({ ...editing, academicYear: e.target.value })}
                    placeholder="2083 BS / 2026"
                    className={INPUT_CLS}
                  />
                  <input
                    value={editing.version}
                    onChange={(e) => setEditing({ ...editing, version: e.target.value })}
                    placeholder="v1.0"
                    className={`${INPUT_CLS} w-20`}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">Description</label>
              <textarea
                rows={2}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Describe what is included in this document pack..."
                className={TEXTAREA_CLS}
              />
            </div>

            {/* Multi-File Attachments Manager */}
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">Attached Files ({editing.files?.length || 0})</div>
                  <div className="text-[11px] text-[#667085] dark:text-slate-400">
                    Upload multiple PDF, DOCX, or PPTX files under one resource page, reorder, toggle visibility, preview, or download.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className={`${BTN_SECONDARY} cursor-pointer`}>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload File(s)</span>
                    <input type="file" multiple className="hidden" onChange={(e) => handleUploadAttachments(e)} />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        files: [
                          ...(editing.files || []),
                          {
                            id: `file-${Date.now()}`,
                            title: `Attachment ${(editing.files?.length || 0) + 1}`,
                            fileName: 'document.pdf',
                            fileType: 'PDF',
                            fileSize: '1.0 MB',
                            fileUrl: '/files/',
                            allowPreview: true,
                            allowDownload: true,
                            visible: true,
                            order: (editing.files?.length || 0) + 1,
                            downloads: 0,
                          },
                        ],
                      })
                    }
                    className={BTN_SECONDARY}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add File URL
                  </button>
                </div>
              </div>

              {(editing.files || []).length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={editing.fileUrl}
                    onChange={(e) => setEditing({ ...editing, fileUrl: e.target.value })}
                    placeholder="Primary file URL (/files/... or https://media...)"
                    className={INPUT_CLS}
                  />
                  <input
                    value={editing.fileName}
                    onChange={(e) => setEditing({ ...editing, fileName: e.target.value })}
                    placeholder="File name"
                    className={INPUT_CLS}
                  />
                  <select
                    value={editing.fileType}
                    onChange={(e) => setEditing({ ...editing, fileType: e.target.value as DocumentRecord['fileType'] })}
                    className={INPUT_CLS}
                  >
                    <option value="PDF">PDF</option>
                    <option value="DOCX">DOCX</option>
                    <option value="PPTX">PPTX</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  {(editing.files || []).map((att, idx) => (
                    <div key={att.id} className="p-2.5 rounded-lg bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                        <input
                          value={att.title}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              files: editing.files!.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)),
                            })
                          }
                          placeholder="Display title"
                          className={INPUT_CLS}
                        />
                        <input
                          value={att.fileName}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              files: editing.files!.map((x, i) => (i === idx ? { ...x, fileName: e.target.value } : x)),
                            })
                          }
                          placeholder="File name"
                          className={INPUT_CLS}
                        />
                        <select
                          value={att.fileType}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              files: editing.files!.map((x, i) => (i === idx ? { ...x, fileType: e.target.value as DocumentRecord['fileType'] } : x)),
                            })
                          }
                          className={INPUT_CLS}
                        >
                          <option value="PDF">PDF</option>
                          <option value="DOCX">DOCX</option>
                          <option value="PPTX">PPTX</option>
                        </select>
                        <input
                          value={att.fileUrl}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              files: editing.files!.map((x, i) => (i === idx ? { ...x, fileUrl: e.target.value } : x)),
                            })
                          }
                          placeholder="File URL"
                          className={INPUT_CLS}
                        />
                        <input
                          value={att.fileSize}
                          onChange={(e) =>
                            setEditing({
                              ...editing,
                              files: editing.files!.map((x, i) => (i === idx ? { ...x, fileSize: e.target.value } : x)),
                            })
                          }
                          placeholder="Size (e.g. 1.2 MB)"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={att.visible !== false}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  files: editing.files!.map((x, i) => (i === idx ? { ...x, visible: e.target.checked } : x)),
                                })
                              }
                            />
                            <span>Visible</span>
                          </label>
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={att.allowPreview !== false}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  files: editing.files!.map((x, i) => (i === idx ? { ...x, allowPreview: e.target.checked } : x)),
                                })
                              }
                            />
                            <span>Preview</span>
                          </label>
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={att.allowDownload !== false}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  files: editing.files!.map((x, i) => (i === idx ? { ...x, allowDownload: e.target.checked } : x)),
                                })
                              }
                            />
                            <span>Downloadable</span>
                          </label>
                        </div>
                        <div className="flex items-center gap-1">
                          <label className="px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] cursor-pointer hover:border-[#155EEF]">
                            Replace
                            <input type="file" className="hidden" onChange={(e) => handleUploadAttachments(e, idx)} />
                          </label>
                          <button type="button" onClick={() => moveAttachment(idx, -1)} className="px-1.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B]" title="Move up">
                            ↑
                          </button>
                          <button type="button" onClick={() => moveAttachment(idx, 1)} className="px-1.5 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B]" title="Move down">
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                ...editing,
                                files: editing.files!.filter((_, i) => i !== idx).map((x, i) => ({ ...x, order: i + 1 })),
                              })
                            }
                            className={BTN_DANGER}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as DocumentRecord['status'] })}
                  className={`${INPUT_CLS} w-36`}
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="trashed">Trashed</option>
                </select>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editing.allowPreview}
                    onChange={(e) => setEditing({ ...editing, allowPreview: e.target.checked })}
                  />
                  <span>Allow Browser Preview</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editing.allowDownload}
                    onChange={(e) => setEditing({ ...editing, allowDownload: e.target.checked })}
                  />
                  <span>Allow Downloads</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>
                  Cancel
                </button>
                <button type="button" onClick={handleSaveDoc} className={BTN_PRIMARY}>
                  <Save className="w-3.5 h-3.5" /> Save Resource
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {(['all', 'published', 'draft', 'trashed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                    statusFilter === st ? 'bg-[#155EEF] text-white' : 'bg-slate-100 dark:bg-[#0A2547]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {docs
                .filter((d) => statusFilter === 'all' || d.status === statusFilter)
                .map((d) => (
                  <div key={d.id} className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileTypeBadge fileType={d.fileType} />
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{d.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {[
                            d.educationLevel,
                            d.grade,
                            d.subject,
                            d.files?.length ? `${d.files.length} files` : d.fileName,
                            d.fileSize,
                            `v${d.version}`,
                            `${d.downloads} downloads`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => startEdit(d)} className={BTN_SECONDARY}>
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <label className="text-[11px] flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={d.allowDownload}
                          onChange={async (e) => {
                            await client.saveDocument({ ...d, allowDownload: e.target.checked });
                            await load();
                            await onChanged?.();
                          }}
                        />
                        Downloadable
                      </label>
                      {confirmDeleteId === d.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await client.deleteDocument(d.id);
                              setConfirmDeleteId(null);
                              await load();
                              await onChanged?.();
                            }}
                            className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                          >
                            Confirm
                          </button>
                          <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-[10px] px-1">
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button type="button" onClick={() => setConfirmDeleteId(d.id)} className="p-1.5 text-red-600" title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

/* ================= 6. MEDIA LIBRARY MODULE (CMS v1.1.0) ================= */
function MediaModule({
  client,
  v2Client,
  activeTab,
  onChanged,
}: {
  client: AdminApiClient;
  v2Client?: ReturnType<typeof createV2AdminClient>;
  activeTab?: string;
  onChanged?: () => Promise<void> | void;
}) {
  const [media, setMedia] = useState<MediaAssetRecord[]>([]);
  const [search, setSearch] = useState('');
  const [collection, setCollection] = useState<string>('all');
  const [uploadFolder, setUploadFolder] = useState<string>('articles');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [usageConfirm, setUsageConfirm] = useState<{
    asset: MediaAssetRecord;
    refs: { entityType: string; id: string; title: string }[];
  } | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => setMedia(await client.listMedia());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const uploadSingleFile = async (file: File, replaceAssetId?: string) => {
    setUploading(true);
    try {
      const base64Data = await readFileAsDataUrl(file);
      await client.uploadMedia({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        folder: replaceAssetId ? 'uploads' : uploadFolder,
        altText: file.name,
        replaceAssetId,
      });
      await load();
      await onChanged?.();
      setMsg({ type: 'ok', text: replaceAssetId ? `Replaced file with "${file.name}".` : `Uploaded "${file.name}" to ${uploadFolder}.` });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, replaceAssetId?: string) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadSingleFile(file, replaceAssetId);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;
    for (const f of files.slice(0, 5)) {
      await uploadSingleFile(f);
    }
  };

  const handleRequestDelete = async (asset: MediaAssetRecord) => {
    try {
      const res = await client.getMediaUsage(asset.id);
      setUsageConfirm({ asset, refs: res.refs || [] });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  const filtered = media.filter((m) => {
    if (collection !== 'all') {
      const fld = String(m.folder || '').toLowerCase();
      const hit =
        fld === collection ||
        fld.includes(collection) ||
        (collection === 'backgrounds' && (fld.includes('banner') || fld.includes('backdrop'))) ||
        (collection === 'education' && fld.includes('doc')) ||
        (collection === 'personal' && fld.includes('about'));
      if (!hit) return false;
    }
    if (!search.trim()) return true;
    return `${m.fileName} ${m.folder} ${m.url} ${m.altText || ''}`.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="space-y-5">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />

      {usageConfirm && (
        <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[15px] space-y-3">
          <div className="font-bold text-amber-950 dark:text-amber-100">
            Confirm Delete Media: {usageConfirm.asset.fileName}
          </div>
          {usageConfirm.refs.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-amber-900 dark:text-amber-200 font-semibold">
                This file is currently used in {usageConfirm.refs.length} place(s):
              </div>
              <ul className="list-disc pl-6 text-amber-900 dark:text-amber-200 space-y-1">
                {usageConfirm.refs.map((r, i) => (
                  <li key={`${r.id}-${i}`}>
                    <span className="capitalize font-semibold">{r.entityType}</span>: {r.title}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="text-[#475467] dark:text-slate-300">No active references found. Safe to remove.</div>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={async () => {
                await client.deleteMedia(usageConfirm.asset.id);
                setUsageConfirm(null);
                await load();
                await onChanged?.();
                setMsg({ type: 'ok', text: `Deleted "${usageConfirm.asset.fileName}".` });
              }}
              className="h-11 px-4 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-[15px] font-semibold"
            >
              Confirm Delete Asset
            </button>
            <button type="button" onClick={() => setUsageConfirm(null)} className={BTN_SECONDARY}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {activeTab === 'import' && (
        <SalikramAssetImporter
          v2Client={v2Client}
          defaultExpanded
          onCompleted={async () => {
            await load();
            await onChanged?.();
          }}
        />
      )}

      {/* Drag-and-Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          dragActive
            ? 'border-[#FF7000] bg-[#FFF4EB] dark:bg-[#FF7000]/15'
            : 'border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#0D223B]'
        }`}
      >
        <div className="max-w-xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 text-left">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF4EB] text-[#FF7000] flex items-center justify-center shrink-0">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[16px] font-bold text-[#101828] dark:text-white">
                {uploading ? 'Uploading files...' : 'Drag & drop photos, SVG, PDF, or documents here'}
              </p>
              <p className="text-[14px] text-[#475467] dark:text-slate-400">
                Or choose a collection folder and click Upload Media.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Upload collection folder"
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value)}
              className="h-11 px-3 rounded-xl border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[15px]"
            >
              {MEDIA_COLLECTIONS.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <label className={`${BTN_PRIMARY} h-11 px-4 rounded-xl text-[15px] cursor-pointer`}>
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Upload Media'}</span>
              <input type="file" accept="image/*,.svg,.ico,.pdf,.docx,.pptx" className="hidden" onChange={(e) => handleUpload(e)} />
            </label>
          </div>
        </div>
      </div>

      {/* 12 Media Collection Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {MEDIA_COLLECTIONS.map((col) => {
          const active = collection === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setCollection(col.id)}
              className={`h-10 px-3.5 rounded-xl text-[14px] font-semibold transition-colors border ${
                active
                  ? 'bg-[#FF7000] border-[#FF7000] text-white'
                  : 'bg-white dark:bg-[#0D223B] border-[#E4E7EC] dark:border-[#1E3552] text-[#344054] dark:text-slate-200 hover:border-[#FF7000]'
              }`}
            >
              {col.label}
            </button>
          );
        })}
      </div>

      <Card
        title="Media Library"
        subtitle={`${filtered.length} shown of ${media.length} uploaded asset(s) · Usage check before delete enabled`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files..."
              className="h-11 px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#1E3552] bg-white dark:bg-[#081B32] text-[15px]"
            />
            <div className="inline-flex rounded-xl border border-[#D0D5DD] dark:border-[#1E3552] overflow-hidden">
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setViewMode('grid')}
                className={`w-11 h-11 flex items-center justify-center ${
                  viewMode === 'grid' ? 'bg-[#FF7000] text-white' : 'bg-white dark:bg-[#081B32] text-[#475467] dark:text-slate-300'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode('list')}
                className={`w-11 h-11 flex items-center justify-center ${
                  viewMode === 'list' ? 'bg-[#FF7000] text-white' : 'bg-white dark:bg-[#081B32] text-[#475467] dark:text-slate-300'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-[15px] text-[#475467] dark:text-slate-400">
            No matching files in this collection. Upload a file above or choose &ldquo;All Files&rdquo;.
          </p>
        ) : viewMode === 'list' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="text-left text-[14px] font-semibold text-[#475467] dark:text-slate-400 border-b border-[#E4E7EC] dark:border-[#1E3552]">
                  <th className="pb-3 pr-4">File</th>
                  <th className="pb-3 pr-4">Collection</th>
                  <th className="pb-3 pr-4">Size</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#1E3552]">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F9FAFB] dark:hover:bg-white/5">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        {m.mimeType.startsWith('image/') ? (
                          <img src={m.url} alt={m.altText || m.fileName} className="w-12 h-9 rounded-lg object-cover shrink-0 border border-[#E4E7EC]" />
                        ) : (
                          <div className="w-12 h-9 rounded-lg bg-[#F2F4F7] dark:bg-[#081B32] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5 text-[#667085]" />
                          </div>
                        )}
                        <span className="font-semibold text-[#101828] dark:text-white truncate max-w-[260px]">{m.fileName}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 capitalize text-[#475467] dark:text-slate-300">{m.folder}</td>
                    <td className="py-3 pr-4 tabular-nums text-[#475467] dark:text-slate-300">{Math.max(1, Math.round(m.sizeBytes / 1024))} KB</td>
                    <td className="py-3 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(m.url).catch(() => {});
                          setMsg({ type: 'ok', text: `Copied ${m.url}` });
                        }}
                        className="text-[14px] font-semibold text-[#FF7000] hover:underline"
                      >
                        Copy Link
                      </button>
                      <label className="text-[14px] font-semibold text-[#344054] dark:text-slate-200 hover:underline cursor-pointer">
                        Replace
                        <input type="file" accept="image/*,.svg,.ico,.pdf,.docx,.pptx" className="hidden" onChange={(e) => handleUpload(e, m.id)} />
                      </label>
                      {isProtectedBuiltInMedia(m.url) ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          <Lock className="w-3 h-3" /> Built-in
                        </span>
                      ) : (
                        <button type="button" onClick={() => handleRequestDelete(m)} className="text-[14px] font-semibold text-[#DC2626] hover:underline">
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((m) => (
              <div key={m.id} className="rounded-2xl border border-[#E4E7EC] dark:border-[#1E3552] overflow-hidden flex flex-col bg-white dark:bg-[#0D223B]">
                {m.mimeType.startsWith('image/') ? (
                  <img src={m.url} alt={m.altText || m.fileName} className="w-full aspect-video object-cover bg-[#F2F4F7]" />
                ) : (
                  <div className="w-full aspect-video bg-[#F2F4F7] dark:bg-[#081B32] flex items-center justify-center">
                    <FileText className="w-8 h-8 text-[#667085]" />
                  </div>
                )}
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="truncate font-semibold text-[15px] text-[#101828] dark:text-white" title={m.url}>{m.fileName}</div>
                    <div className="text-[14px] text-[#475467] dark:text-slate-400">{Math.max(1, Math.round(m.sizeBytes / 1024))} KB · {m.folder}</div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E7EC] dark:border-[#1E3552]">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(m.url).catch(() => {});
                        setMsg({ type: 'ok', text: `Copied ${m.url}` });
                      }}
                      className="text-[14px] text-[#FF7000] font-semibold hover:underline"
                    >
                      Copy Link
                    </button>
                    <label className="text-[14px] text-[#344054] dark:text-slate-200 hover:text-[#FF7000] font-semibold cursor-pointer">
                      Replace
                      <input type="file" accept="image/*,.svg,.ico,.pdf,.docx,.pptx" className="hidden" onChange={(e) => handleUpload(e, m.id)} />
                    </label>
                    {isProtectedBuiltInMedia(m.url) ? (
                      <span
                        title="Official built-in template asset cannot be deleted"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        <Lock className="w-3 h-3" /> Protected
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRequestDelete(m)}
                        aria-label={`Delete ${m.fileName}`}
                        className="text-[#DC2626] p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ================= 7. COMMENTS MODULE ================= */
function CommentsModule({ client, activeTab }: { client: AdminApiClient; activeTab?: string }) {
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [tab, setTab] = useState<'all' | 'pending' | 'approved' | 'spam'>(() =>
    ['pending', 'approved', 'spam'].includes(activeTab || '') ? (activeTab as 'pending' | 'approved' | 'spam') : 'all'
  );
  const [replyId, setReplyId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (['all', 'pending', 'approved', 'spam'].includes(activeTab || '')) {
      setTab((activeTab || 'all') as 'all' | 'pending' | 'approved' | 'spam');
    }
  }, [activeTab]);

  const load = async () => setComments(await client.listComments());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const filtered = comments.filter((c) => tab === 'all' || c.status === tab);

  return (
    <Card
      title="Comments Moderation"
      subtitle="Approve, reply, mark spam, or remove reader comments"
      actions={
        <div className="flex gap-1">
          {(['all', 'pending', 'approved', 'spam'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                tab === t ? 'bg-[#155EEF] text-white' : 'bg-slate-100 dark:bg-[#0A2547]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      }
    >
      <div className="space-y-2.5">
        {filtered.map((c) => (
          <div key={c.id} className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold">{c.authorName}</span> on{' '}
                <span className="text-[#155EEF] font-medium">{c.targetTitle}</span>
                <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0A2547] text-[10px] capitalize">{c.status}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {c.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await client.updateComment(c.id, { status: 'approved' });
                      load();
                    }}
                    className="px-2 py-1 rounded bg-emerald-600 text-white text-[10.5px] font-semibold"
                  >
                    Approve
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setReplyId(c.id);
                    setReplyText(c.replyText || '');
                  }}
                  className={BTN_SECONDARY}
                >
                  Reply
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await client.updateComment(c.id, { status: 'spam' });
                    load();
                  }}
                  className="px-2 py-1 rounded border border-amber-300 text-amber-700 text-[10.5px]"
                >
                  Spam
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await client.deleteComment(c.id);
                    load();
                  }}
                  className="p-1 text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{c.content}</p>
            {c.replyText && (
              <div className="pl-3 border-l-2 border-[#155EEF] text-[11px] text-slate-500">
                Reply: {c.replyText}
              </div>
            )}
            {replyId === c.id && (
              <div className="flex gap-2 pt-1">
                <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write moderator reply..." className={INPUT_CLS} />
                <button
                  type="button"
                  onClick={async () => {
                    await client.updateComment(c.id, { replyText, status: 'approved' });
                    setReplyId(null);
                    load();
                  }}
                  className={BTN_PRIMARY}
                >
                  Send
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ================= 8. LAYOUT & SIDEBAR MANAGER ================= */
function LayoutManagerModule({
  client,
  onOpenHomeManager,
  onChanged,
}: {
  client: AdminApiClient;
  onOpenHomeManager: () => void;
  onChanged?: () => Promise<void> | void;
}) {
  const [doc, setDoc] = useState<HomeLayoutDocument | null>(null);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [sidebarPage, setSidebarPage] = useState<SidebarTemplateKey>('articles');
  const [addWidgetKey, setAddWidgetKey] = useState<SidebarWidgetKey>('custom_text');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    client.getHome().then((r) => setDoc(r.draft)).catch(() => {});
    client.getSettings().then(setSettings).catch(() => {});
  }, [client]);

  const toggleBlock = async (id: string) => {
    if (!doc) return;
    const next = {
      ...doc,
      blocks: doc.blocks.map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)),
    };
    setDoc(next);
    await client.saveHomeDraft(next);
    setMsg({ type: 'ok', text: 'Draft section visibility updated. Publish in Home Manager to push live.' });
  };

  const currentTpl: SidebarPageSettings = resolveSidebarTemplate(
    settings?.sidebarConfig || DEFAULT_SITE_SETTINGS.sidebarConfig,
    sidebarPage
  );
  const sidebarList: SidebarWidgetItem[] = currentTpl.widgets;

  const updateTemplateSettings = (patch: Partial<SidebarPageSettings>) => {
    if (!settings) return;
    const baseCfg: PageSidebarConfig = {
      ...(DEFAULT_SITE_SETTINGS.sidebarConfig as PageSidebarConfig),
      ...(settings.sidebarConfig || {}),
    };
    const nextTpl: SidebarPageSettings = {
      ...currentTpl,
      ...patch,
    };
    const nextTemplates = {
      ...(baseCfg.templates || {}),
      [sidebarPage]: nextTpl,
    };
    const updatedCfg: PageSidebarConfig = {
      ...baseCfg,
      templates: nextTemplates,
    };
    if (
      sidebarPage === 'articles' ||
      sidebarPage === 'articleDetail' ||
      sidebarPage === 'videos' ||
      sidebarPage === 'videoDetail' ||
      sidebarPage === 'documents'
    ) {
      updatedCfg[sidebarPage] = nextTpl.widgets;
    }
    setSettings({
      ...settings,
      sidebarConfig: updatedCfg,
    });
  };

  const updateSidebarList = (nextList: SidebarWidgetItem[]) => {
    updateTemplateSettings({ widgets: nextList });
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sidebarList.length) return;
    const next = [...sidebarList];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    updateSidebarList(next);
  };

  const saveSidebars = async () => {
    if (!settings) return;
    const saved = await client.saveSettings(settings);
    setSettings(saved);
    await onChanged?.();
    setMsg({ type: 'ok', text: 'Dynamic page sidebar layout & widgets saved and applied live.' });
  };

  return (
    <div className="space-y-4">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Layout Manager"
        subtitle="Quick homepage block visibility & launch full Visual Home Manager"
        actions={
          <button type="button" onClick={onOpenHomeManager} className={BTN_PRIMARY}>
            Open Visual Home Manager
          </button>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {doc?.blocks
            .filter((b) => !b.parentId)
            .sort((a, b) => a.order - b.order)
            .map((b) => (
              <div key={b.id} className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{b.label}</div>
                  <div className="text-[10.5px] text-slate-400">Order #{b.order} · {b.type}</div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleBlock(b.id)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold ${
                    b.visible ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {b.visible ? 'Visible' : 'Hidden'}
                </button>
              </div>
            ))}
        </div>
      </Card>

      <Card
        title="Inner Page Dynamic Sidebar Manager (All 15 Page Templates)"
        subtitle="Control sidebar visibility, left/right placement, sticky behavior, mobile collapse, and widget order across every page type"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const defTpl = resolveSidebarTemplate(DEFAULT_SITE_SETTINGS.sidebarConfig, sidebarPage);
                updateTemplateSettings(defTpl);
              }}
              className={BTN_SECONDARY}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Page Default
            </button>
            <button type="button" onClick={saveSidebars} className={BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" /> Save Sidebars
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap gap-1.5 mb-4">
          {SIDEBAR_TEMPLATE_LABELS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setSidebarPage(key)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                sidebarPage === key
                  ? 'bg-[#155EEF] text-white'
                  : 'bg-slate-100 dark:bg-[#0A2547] text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Page-level sidebar placement & responsive controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-4 p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] text-xs">
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={currentTpl.enabled}
              onChange={(e) => updateTemplateSettings({ enabled: e.target.checked })}
            />
            Sidebar Enabled
          </label>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">Desktop Placement</label>
            <select
              value={currentTpl.placement}
              onChange={(e) => updateTemplateSettings({ placement: e.target.value as 'left' | 'right' })}
              className={INPUT_CLS}
            >
              <option value="right">Right Sidebar</option>
              <option value="left">Left Sidebar</option>
            </select>
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">Mobile Behavior</label>
            <select
              value={currentTpl.mobileBehavior}
              onChange={(e) => updateTemplateSettings({ mobileBehavior: e.target.value as 'bottom' | 'top' | 'hidden' })}
              className={INPUT_CLS}
            >
              <option value="bottom">Stack Below Main Content</option>
              <option value="top">Stack Above Main Content</option>
              <option value="hidden">Hide Sidebar on Mobile</option>
            </select>
          </div>
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={currentTpl.sticky}
              onChange={(e) => updateTemplateSettings({ sticky: e.target.checked })}
            />
            Sticky on Desktop Scroll
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-3">
          <select
            value={addWidgetKey}
            onChange={(e) => setAddWidgetKey(e.target.value as SidebarWidgetKey)}
            className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs"
          >
            {ALL_SIDEBAR_WIDGETS.map((w) => (
              <option key={w.id} value={w.id}>{w.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const meta = ALL_SIDEBAR_WIDGETS.find((w) => w.id === addWidgetKey);
              updateSidebarList([
                ...sidebarList,
                {
                  id: addWidgetKey,
                  label: meta?.label || addWidgetKey,
                  enabled: true,
                  limit: 5,
                  ...(addWidgetKey === 'custom_text' ? { customTitle: 'Quick Note', customText: 'Helpful resource note for visitors.' } : {}),
                },
              ]);
            }}
            className={BTN_SECONDARY}
          >
            <Plus className="w-3.5 h-3.5" /> Add Widget to {SIDEBAR_TEMPLATE_LABELS.find((x) => x.key === sidebarPage)?.label}
          </button>
        </div>

        <div className="space-y-2">
          {sidebarList.map((w, idx) => (
            <div key={`${w.id}-${idx}`} className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{w.label}</span>
                  <span className="text-[10px] font-mono text-slate-400">{w.id}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    value={w.customTitle || ''}
                    onChange={(e) => {
                      const next = [...sidebarList];
                      next[idx] = { ...w, customTitle: e.target.value };
                      updateSidebarList(next);
                    }}
                    placeholder="Custom heading..."
                    className="h-7 px-2 rounded border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-[11px] w-32"
                  />
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={w.limit ?? 5}
                    onChange={(e) => {
                      const next = [...sidebarList];
                      next[idx] = { ...w, limit: Math.max(1, Number(e.target.value) || 5) };
                      updateSidebarList(next);
                    }}
                    title="Max items"
                    className="h-7 px-1.5 rounded border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-[11px] w-14"
                  />
                  <button type="button" onClick={() => moveWidget(idx, -1)} className="p-1 rounded border" title="Move Up">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => moveWidget(idx, 1)} className="p-1 rounded border" title="Move Down">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...sidebarList];
                      next[idx] = { ...w, enabled: !w.enabled };
                      updateSidebarList(next);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      w.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {w.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSidebarList(sidebarList.filter((_, i) => i !== idx))}
                    className="p-1 text-red-500"
                    title="Remove widget"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {w.id === 'custom_text' && (
                <textarea
                  rows={2}
                  value={w.customText || ''}
                  onChange={(e) => {
                    const next = [...sidebarList];
                    next[idx] = { ...w, customText: e.target.value };
                    updateSidebarList(next);
                  }}
                  placeholder="Custom sidebar notice body..."
                  className={TEXTAREA_CLS}
                />
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ================= 9–13. SITE SETTINGS DERIVED MODULES ================= */
function SettingsEditorWrapper({
  client,
  onChanged,
  render,
}: {
  client: AdminApiClient;
  onChanged?: () => Promise<void> | void;
  render: (
    settings: SiteSettings,
    setSettings: React.Dispatch<React.SetStateAction<SiteSettings | null>>,
    save: (next?: SiteSettings) => Promise<void>,
    setMsg: React.Dispatch<React.SetStateAction<{ type: 'ok' | 'err'; text: string } | null>>
  ) => React.ReactNode;
}) {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    client.getSettings().then(setSettings).catch(() => {});
  }, [client]);

  const save = async (next?: SiteSettings) => {
    const target = next || settings;
    if (!target) return;
    try {
      const saved = await client.saveSettings(target);
      setSettings(saved);
      await onChanged?.();
      setMsg({ type: 'ok', text: 'Settings saved to database.' });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  if (!settings) return <div className="p-4 text-xs text-slate-500">Loading configuration...</div>;

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      {render(settings, setSettings, save, setMsg)}
    </div>
  );
}

/* ================= 14. ANNOUNCEMENTS ================= */
function AnnouncementsModule({ client, onChanged }: { client: AdminApiClient; onChanged?: () => Promise<void> | void }) {
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [editingId, setEditingId] = useState<string>('');
  const [label, setLabel] = useState('Update');
  const [text, setText] = useState('');
  const [href, setHref] = useState('/articles');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => setItems(await client.listAnnouncements());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const resetForm = () => {
    setEditingId('');
    setLabel('Update');
    setText('');
    setHref('/articles');
    setStartsAt('');
    setEndsAt('');
  };

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card title="Updates & Announcements Ticker" subtitle="Scheduled headlines shown in the Latest Updates ticker strip">
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 mb-4">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Prefix (e.g. New Article)" className={INPUT_CLS} />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Headline text..." className={`sm:col-span-2 ${INPUT_CLS}`} />
          <input value={href} onChange={(e) => setHref(e.target.value)} placeholder="/articles" className={INPUT_CLS} />
          <input value={startsAt} onChange={(e) => setStartsAt(e.target.value)} placeholder="Starts ISO (optional)" className={INPUT_CLS} />
          <div className="flex gap-1.5">
            <input value={endsAt} onChange={(e) => setEndsAt(e.target.value)} placeholder="Ends ISO" className={INPUT_CLS} />
            <button
              type="button"
              onClick={async () => {
                if (!text.trim()) return;
                const existing = items.find((x) => x.id === editingId);
                await client.saveAnnouncement({
                  id: editingId,
                  label,
                  text: text.trim(),
                  href,
                  pinned: existing?.pinned ?? false,
                  priority: existing?.priority ?? items.length + 1,
                  active: existing?.active ?? true,
                  startsAt: startsAt.trim() || null,
                  endsAt: endsAt.trim() || null,
                  createdAt: existing?.createdAt || '',
                });
                const wasEdit = Boolean(editingId);
                resetForm();
                await load();
                await onChanged?.();
                setMsg({ type: 'ok', text: wasEdit ? 'Announcement updated.' : 'Announcement added.' });
              }}
              className={`${BTN_PRIMARY} shrink-0 justify-center`}
            >
              {editingId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />} {editingId ? 'Save' : 'Add'}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className={`${BTN_SECONDARY} shrink-0`}>
                Cancel
              </button>
            )}
          </div>
        </div>
        <div className="space-y-2">
          {items.map((a) => (
            <div key={a.id} className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-[#155EEF]">{a.label}: </span>
                <span>{a.text}</span>
                <span className="ml-2 text-[10.5px] text-slate-400">({a.href})</span>
                {(a.startsAt || a.endsAt) && (
                  <span className="ml-2 text-[10px] text-amber-600 tabular-nums">
                    Schedule: {a.startsAt || 'Now'} → {a.endsAt || 'Open'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(a.id);
                    setLabel(a.label);
                    setText(a.text);
                    setHref(a.href);
                    setStartsAt(a.startsAt || '');
                    setEndsAt(a.endsAt || '');
                  }}
                  className={BTN_SECONDARY}
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await client.saveAnnouncement({ ...a, active: !a.active });
                    await load();
                    await onChanged?.();
                  }}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                    a.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {a.active ? 'Active' : 'Paused'}
                </button>
                {confirmDeleteId === a.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await client.deleteAnnouncement(a.id);
                        setConfirmDeleteId(null);
                        await load();
                        await onChanged?.();
                      }}
                      className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                    >
                      Confirm
                    </button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-[10px] px-1">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmDeleteId(a.id)} className="text-red-600 p-1" title="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ================= 15. ADS MODULE ================= */
function AdsModule({ client, onChanged }: { client: AdminApiClient; onChanged?: () => Promise<void> | void }) {
  const [slots, setSlots] = useState<AdSlotRecord[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => setSlots(await client.listAds());
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const updateSlot = async (s: AdSlotRecord) => {
    const saved = await client.saveAd(s);
    setSlots((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    await onChanged?.();
    setMsg({ type: 'ok', text: `Updated slot "${saved.name}".` });
  };

  const handleUploadBanner = async (slot: AdSlotRecord, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64Data = await readFileAsDataUrl(file);
      const asset = await client.uploadMedia({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        folder: 'ads',
        altText: slot.name,
      });
      await updateSlot({ ...slot, mode: 'custom', customImageUrl: asset.url });
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message });
    }
  };

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card title="Earnings & Advertisement Placements" subtitle="Configure all 7 ad slots, custom sponsor creatives, schedules, alignment, and device targeting">
        <div className="space-y-2.5">
          {slots.map((s) => {
            const isExpanded = expandedId === s.id;
            return (
              <div key={s.id} className="rounded-xl border border-[#E2E8F0] dark:border-[#123661] text-xs overflow-hidden">
                <div className="p-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold">{s.name}</div>
                    <div className="text-[11px] text-slate-400">
                      Key: {s.slotKey} · Recommended: {s.recommendedSize} · {s.impressions.toLocaleString()} imp · {s.clicks.toLocaleString()} clicks
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={s.mode}
                      onChange={(e) => updateSlot({ ...s, mode: e.target.value as AdSlotRecord['mode'] })}
                      className="h-8 px-2 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs"
                    >
                      <option value="placeholder">Reference Placeholder</option>
                      <option value="custom">Custom Sponsor Banner</option>
                      <option value="provider">Ad Network Script</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => updateSlot({ ...s, enabled: !s.enabled })}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                        s.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {s.enabled ? 'Active' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : s.id)}
                      className={BTN_SECONDARY}
                    >
                      {isExpanded ? 'Close Editor' : 'Configure'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3 bg-[#F8FAFC] dark:bg-[#03162D] border-t border-[#E2E8F0] dark:border-[#123661] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Sponsor / Slot Label</label>
                        <input
                          value={s.customLabel || ''}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, customLabel: e.target.value } : x)))}
                          placeholder="Sponsored Partner"
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Recommended Size Label</label>
                        <input
                          value={s.recommendedSize}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, recommendedSize: e.target.value } : x)))}
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Ad Provider (if Network mode)</label>
                        <input
                          value={s.provider || ''}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, provider: e.target.value } : x)))}
                          placeholder="AdSense / Direct"
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Target Click URL</label>
                        <input
                          value={s.customLinkUrl || ''}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, customLinkUrl: e.target.value } : x)))}
                          placeholder="https://example.com"
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Creative Image URL</label>
                        <div className="flex gap-1.5 mt-1">
                          <input
                            value={s.customImageUrl || ''}
                            onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, customImageUrl: e.target.value } : x)))}
                            placeholder="/media/..."
                            className={INPUT_CLS}
                          />
                          <label className={`${BTN_SECONDARY} h-9 shrink-0 cursor-pointer`}>
                            <Upload className="w-3.5 h-3.5" />
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadBanner(s, e)} />
                          </label>
                        </div>
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Alignment & Background</label>
                        <div className="grid grid-cols-2 gap-1.5 mt-1">
                          <select
                            value={s.alignment || 'center'}
                            onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, alignment: e.target.value as 'left' | 'center' | 'right' } : x)))}
                            className={INPUT_CLS}
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                          <input
                            value={s.backgroundColor || ''}
                            onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, backgroundColor: e.target.value } : x)))}
                            placeholder="#E5ECF5"
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Start Date (YYYY-MM-DD)</label>
                        <input
                          value={s.startDate || ''}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, startDate: e.target.value || null } : x)))}
                          placeholder="Optional"
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Expiry Date (YYYY-MM-DD)</label>
                        <input
                          value={s.expiryDate || ''}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, expiryDate: e.target.value || null } : x)))}
                          placeholder="Optional"
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                      <div>
                        <label className="text-[10.5px] font-semibold text-slate-500">Vertical Spacing</label>
                        <input
                          value={s.spacingY || ''}
                          onChange={(e) => setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, spacingY: e.target.value } : x)))}
                          placeholder="e.g. 8px"
                          className={`mt-1 ${INPUT_CLS}`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-4">
                        {(['desktop', 'tablet', 'mobile'] as const).map((dev) => (
                          <label key={dev} className="inline-flex items-center gap-1.5 capitalize">
                            <input
                              type="checkbox"
                              checked={s.devices.includes(dev)}
                              onChange={(e) => {
                                const nextDevices = e.target.checked
                                  ? Array.from(new Set([...s.devices, dev]))
                                  : s.devices.filter((d) => d !== dev);
                                setSlots((prev) => prev.map((x) => (x.id === s.id ? { ...x, devices: nextDevices } : x)));
                              }}
                            />
                            {dev}
                          </label>
                        ))}
                      </div>
                      <button type="button" onClick={() => updateSlot(s)} className={BTN_PRIMARY}>
                        <Save className="w-3.5 h-3.5" /> Save Slot Settings
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

/* ================= 16. SEO & REDIRECTS MODULE ================= */
function SeoModule({ client }: { client: AdminApiClient }) {
  const [redirects, setRedirects] = useState<RedirectRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savingSeo, setSavingSeo] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    const [reds, st] = await Promise.all([client.listRedirects(), client.getSettings()]);
    setRedirects(reds);
    setSettings(st);
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const seoCfg = settings?.seoConfig || {};
  const updateSeoCfg = (patch: Partial<NonNullable<SiteSettings['seoConfig']>>) => {
    if (!settings) return;
    setSettings({
      ...settings,
      seoConfig: {
        ...seoCfg,
        ...patch,
      },
    });
  };

  return (
    <div className="space-y-4">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />

      {settings && (
        <Card
          title="Search Engine Verification, Meta Defaults & Structured Data"
          subtitle="Server-rendered HTML meta tags, canonical URLs, JSON-LD Schema.org, and verification tokens"
          actions={
            <button
              type="button"
              disabled={savingSeo}
              onClick={async () => {
                setSavingSeo(true);
                try {
                  const saved = await client.saveSettings(settings);
                  setSettings(saved);
                  setMsg({ type: 'ok', text: 'SEO configuration and verification settings saved.' });
                } catch (err) {
                  setMsg({ type: 'err', text: (err as Error).message });
                } finally {
                  setSavingSeo(false);
                }
              }}
              className={BTN_PRIMARY}
            >
              <Save className="w-3.5 h-3.5" /> {savingSeo ? 'Saving...' : 'Save SEO Settings'}
            </button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold mb-1">Default Title Suffix</label>
              <input
                value={seoCfg.defaultTitleSuffix || ''}
                onChange={(e) => updateSeoCfg({ defaultTitleSuffix: e.target.value })}
                placeholder={settings.siteName || 'Salikram Timalsina'}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Twitter / X Handle</label>
              <input
                value={seoCfg.twitterHandle || ''}
                onChange={(e) => updateSeoCfg({ twitterHandle: e.target.value })}
                placeholder="@salikram"
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">Default Meta Description Fallback</label>
              <textarea
                rows={2}
                value={seoCfg.defaultDescription || ''}
                onChange={(e) => updateSeoCfg({ defaultDescription: e.target.value })}
                placeholder={settings.bio || 'Official website description...'}
                className={TEXTAREA_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Default OpenGraph Share Image URL</label>
              <input
                value={seoCfg.defaultOgImage || ''}
                onChange={(e) => updateSeoCfg({ defaultOgImage: e.target.value })}
                placeholder={SALIKRAM_ASSET_URLS.social.share}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Noindex Paths (comma-separated)</label>
              <input
                value={(seoCfg.noindexPaths || []).join(', ')}
                onChange={(e) =>
                  updateSeoCfg({
                    noindexPaths: e.target.value
                      .split(',')
                      .map((p) => p.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="/draft-preview, /internal-notes"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Google Search Console Verification Code</label>
              <input
                value={seoCfg.googleVerificationCode || ''}
                onChange={(e) => updateSeoCfg({ googleVerificationCode: e.target.value })}
                placeholder="Paste content token for google-site-verification"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Bing Webmaster Verification Code</label>
              <input
                value={seoCfg.bingVerificationCode || ''}
                onChange={(e) => updateSeoCfg({ bingVerificationCode: e.target.value })}
                placeholder="Paste content token for msvalidate.01"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={seoCfg.enableJsonLd !== false}
              onChange={(e) => updateSeoCfg({ enableJsonLd: e.target.checked })}
            />
            Emit Schema.org JSON-LD (Person, WebSite, Article, BreadcrumbList, VideoObject, LearningResource)
          </label>
        </Card>
      )}

      <Card title="Sitemaps, Feeds & 301/302 Redirects" subtitle="XML Sitemap, RSS 2.0 Feed, robots.txt, and URL redirects">
        <div className="flex flex-wrap gap-2 mb-4">
          <a href={getPublicSiteUrl('/sitemap.xml')} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
            <Globe className="w-3.5 h-3.5" /> Open /sitemap.xml
          </a>
          <a href={getPublicSiteUrl('/robots.txt')} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
            <FileText className="w-3.5 h-3.5" /> Open /robots.txt
          </a>
          <a href={getPublicSiteUrl('/rss.xml')} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
            <Globe className="w-3.5 h-3.5" /> Open /rss.xml
          </a>
          <a href={getPublicSiteUrl('/rss')} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
            <FileText className="w-3.5 h-3.5" /> Open /rss Page
          </a>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
          <input value={fromPath} onChange={(e) => setFromPath(e.target.value)} placeholder="/old-slug" className={INPUT_CLS} />
          <input value={toPath} onChange={(e) => setToPath(e.target.value)} placeholder="/articles/new-slug" className={INPUT_CLS} />
          <button
            type="button"
            onClick={async () => {
              if (!fromPath.startsWith('/') || !toPath.startsWith('/')) {
                setMsg({ type: 'err', text: 'Paths must start with /' });
                return;
              }
              await client.saveRedirect({ id: '', fromPath, toPath, statusCode: 301, active: true, createdAt: '' });
              setFromPath('');
              setToPath('');
              load();
              setMsg({ type: 'ok', text: '301 redirect rule added.' });
            }}
            className={`${BTN_PRIMARY} justify-center`}
          >
            <Plus className="w-3.5 h-3.5" /> Add 301 Redirect
          </button>
        </div>
        <div className="space-y-1.5">
          {redirects.map((r) => (
            <div key={r.id} className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between text-xs">
              <span>
                <code className="text-[#155EEF]">{r.fromPath}</code> → <code>{r.toPath}</code> ({r.statusCode})
              </span>
              {confirmDeleteId === r.id ? (
                <span className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await client.deleteRedirect(r.id);
                      setConfirmDeleteId(null);
                      load();
                    }}
                    className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px]"
                  >
                    Confirm
                  </button>
                  <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-[10px] px-1">
                    Cancel
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmDeleteId(r.id)} className="text-red-600 p-1" title="Delete redirect">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ================= 17. MESSAGES & CONTACT FAQ MODULE ================= */
function MessagesModule({ client, activeTab, onChanged }: { client: AdminApiClient; activeTab?: string; onChanged?: () => Promise<void> | void }) {
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'read' | 'replied' | 'archived'>(() =>
    ['unread', 'read', 'replied', 'archived'].includes(activeTab || '') ? (activeTab as 'unread' | 'read' | 'replied' | 'archived') : 'all'
  );
  const [selected, setSelected] = useState<MessageRecord | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (['all', 'unread', 'read', 'replied', 'archived'].includes(activeTab || '')) {
      setStatusFilter((activeTab || 'all') as 'all' | 'unread' | 'read' | 'replied' | 'archived');
    }
  }, [activeTab]);

  const load = async () => {
    const [msgs, st] = await Promise.all([client.listMessages(), client.getSettings()]);
    setMessages(msgs);
    setSettings(st);
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const saveFaqs = async (nextFaqs: SiteSettings['contactFaqs']) => {
    if (!settings) return;
    const saved = await client.saveSettings({ ...settings, contactFaqs: nextFaqs });
    setSettings(saved);
    await onChanged?.();
    setMsg({ type: 'ok', text: 'Contact FAQs saved.' });
  };

  return (
    <div className="space-y-4">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Contact & Messages Inbox"
        subtitle="Reader inquiries persisted from /contact with delivery & reply status"
        actions={
          <div className="flex flex-wrap gap-1">
            {(['all', 'unread', 'read', 'replied', 'archived'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize ${
                  statusFilter === st ? 'bg-[#155EEF] text-white' : 'bg-slate-100 dark:bg-[#0A2547]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            {messages
              .filter((m) => statusFilter === 'all' || m.status === statusFilter)
              .map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={async () => {
                  setSelected(m);
                  setReplyBody(m.replyBody || '');
                  if (m.status === 'unread') {
                    await client.updateMessage(m.id, { status: 'read' });
                    await load();
                    await onChanged?.();
                  }
                }}
                className={`w-full text-left p-3 rounded-xl border text-xs ${
                  selected?.id === m.id ? 'border-[#155EEF] bg-[#EFF6FF] dark:bg-[#0A2547]' : 'border-[#E2E8F0] dark:border-[#123661]'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>{m.senderName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#03162D] text-[10px] capitalize">{m.status}</span>
                </div>
                <div className="text-[#155EEF] font-medium mt-0.5">{m.subject}</div>
                <div className="text-[11px] text-slate-400 truncate mt-0.5">{m.body}</div>
              </button>
            ))}
          </div>
          <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] text-xs space-y-2">
            {selected ? (
              <>
                <div className="font-bold text-sm">{selected.subject}</div>
                <div className="text-slate-500">
                  From: {selected.senderName} &lt;{selected.senderEmail}&gt; · Category: {selected.category}
                </div>
                <div className="p-3 rounded-lg bg-[#F8FAFC] dark:bg-[#03162D] whitespace-pre-wrap">{selected.body}</div>
                <textarea
                  rows={4}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Draft reply or note..."
                  className={TEXTAREA_CLS}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const up = await client.updateMessage(selected.id, { status: 'replied', replyBody });
                      setSelected(up);
                      await load();
                      await onChanged?.();
                    }}
                    className={BTN_PRIMARY}
                  >
                    Save Reply & Mark Replied
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const up = await client.updateMessage(selected.id, { status: 'archived' });
                      setSelected(up);
                      await load();
                      await onChanged?.();
                    }}
                    className={BTN_SECONDARY}
                  >
                    <Archive className="w-3.5 h-3.5" /> Archive
                  </button>
                </div>
              </>
            ) : (
              <div className="text-slate-400">Select a message from the inbox to inspect or reply.</div>
            )}
          </div>
        </div>
      </Card>

      {settings && (
        <Card title="Contact Page Frequently Asked Questions" subtitle="Add or edit FAQ accordions displayed on /contact">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
            <input value={faqQ} onChange={(e) => setFaqQ(e.target.value)} placeholder="Question..." className={INPUT_CLS} />
            <input value={faqA} onChange={(e) => setFaqA(e.target.value)} placeholder="Answer..." className={INPUT_CLS} />
            <button
              type="button"
              onClick={async () => {
                if (!faqQ.trim() || !faqA.trim()) return;
                await saveFaqs([...settings.contactFaqs, { id: `faq-${Date.now()}`, question: faqQ.trim(), answer: faqA.trim() }]);
                setFaqQ('');
                setFaqA('');
              }}
              className={`${BTN_PRIMARY} justify-center`}
            >
              <Plus className="w-3.5 h-3.5" /> Add FAQ Item
            </button>
          </div>
          <div className="space-y-2 text-xs">
            {settings.contactFaqs.map((fq, idx) => (
              <div key={fq.id} className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] flex items-start justify-between gap-2">
                <div className="flex-1 space-y-1">
                  <input
                    value={fq.question}
                    onChange={(e) => {
                      const next = [...settings.contactFaqs];
                      next[idx] = { ...fq, question: e.target.value };
                      setSettings({ ...settings, contactFaqs: next });
                    }}
                    className={INPUT_CLS}
                  />
                  <input
                    value={fq.answer}
                    onChange={(e) => {
                      const next = [...settings.contactFaqs];
                      next[idx] = { ...fq, answer: e.target.value };
                      setSettings({ ...settings, contactFaqs: next });
                    }}
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <button type="button" onClick={() => saveFaqs(settings.contactFaqs)} className={BTN_SECONDARY}>
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => saveFaqs(settings.contactFaqs.filter((x) => x.id !== fq.id))}
                    className="p-1.5 text-red-600 self-end"
                    title="Delete FAQ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

/* ================= 18. NEWSLETTER MODULE ================= */
function NewsletterModule({ client }: { client: AdminApiClient }) {
  const [subs, setSubs] = useState<SubscriberRecord[]>([]);
  const [campaigns, setCampaigns] = useState<NewsletterCampaignRecord[]>([]);
  const [editingId, setEditingId] = useState<string>('');
  const [subject, setSubject] = useState('Monthly Highlights from Salikram Timalsina');
  const [groupName, setGroupName] = useState('general');
  const [bodyHtml, setBodyHtml] = useState('<p>Hello readers,</p><p>Here are this month\'s new articles on consistent habits, travel photography, and downloadable guides.</p>');
  const [composerMode, setComposerMode] = useState<'visual' | 'source'>('visual');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    const [s, c] = await Promise.all([client.listSubscribers(), client.listNewsletterCampaigns()]);
    setSubs(s);
    setCampaigns(c);
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const exportCsv = () => {
    const header = ['Email', 'Name', 'Group', 'Status', 'ConsentAt'];
    const rows = subs.map((s) => [s.email, s.name || '', s.groupName, s.status, s.consentAt]);
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salikram-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const verifiedCount = subs.filter((s) => s.status === 'verified' && (groupName === 'all' || s.groupName === groupName)).length;

  const handleSaveCampaign = async (status: 'draft' | 'sent') => {
    if (!subject.trim()) {
      setMsg({ type: 'err', text: 'Campaign subject line is required.' });
      return;
    }
    try {
      await client.saveNewsletterCampaign({
        id: editingId,
        subject: subject.trim(),
        groupName,
        bodyHtml: sanitizeRichArticleHtml(bodyHtml),
        status,
        recipientCount: verifiedCount,
        sentAt: status === 'sent' ? new Date().toISOString() : null,
        createdAt: '',
        updatedAt: '',
      });
      setEditingId('');
      await load();
      setMsg({
        type: 'ok',
        text:
          status === 'sent'
            ? `Campaign logged as sent snapshot (${verifiedCount} subscribers). Configure Cloudflare Email Routing worker for live bulk relay.`
            : 'Campaign draft saved to database.',
      });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    }
  };

  return (
    <div className="space-y-4">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Newsletter Subscribers"
        subtitle={`${subs.length} recorded subscribers with consent timestamps & self-serve unsubscribe support`}
        actions={
          <div className="flex items-center gap-2">
            <a href={getPublicSiteUrl('/newsletter/unsubscribe')} target="_blank" rel="noopener noreferrer" className={BTN_SECONDARY}>
              <ExternalLink className="w-3.5 h-3.5" /> Unsubscribe Page
            </a>
            <button type="button" onClick={exportCsv} className={BTN_PRIMARY}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10.5px] text-slate-400 border-b border-[#E2E8F0] dark:border-[#123661]">
                <th className="py-2">Email</th>
                <th className="py-2">Name</th>
                <th className="py-2">Group</th>
                <th className="py-2">Status</th>
                <th className="py-2">Consent Recorded</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0F2F57]">
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 font-medium">{s.email}</td>
                  <td className="py-2">{s.name || '—'}</td>
                  <td className="py-2">{s.groupName}</td>
                  <td className="py-2 capitalize">{s.status}</td>
                  <td className="py-2 text-slate-400">{s.consentAt}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await client.updateSubscriber(s.id, {
                          status: s.status === 'verified' ? 'unsubscribed' : 'verified',
                        });
                        load();
                      }}
                      className={BTN_SECONDARY}
                    >
                      {s.status === 'verified' ? 'Unsubscribe' : 'Re-verify'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Newsletter Campaigns & Composer"
        subtitle="Compose rich campaigns with the unified visual editor (Outbound automated sender website@salikramtimalsina.com.np)"
        actions={
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPreviewOpen((v) => !v)} className={BTN_SECONDARY}>
              <Eye className="w-3.5 h-3.5" /> {previewOpen ? 'Hide Preview' : 'Preview Email'}
            </button>
            <button type="button" onClick={() => handleSaveCampaign('draft')} className={BTN_SECONDARY}>
              <Save className="w-3.5 h-3.5" /> Save Draft
            </button>
            <button type="button" onClick={() => handleSaveCampaign('sent')} className={BTN_PRIMARY}>
              <Send className="w-3.5 h-3.5" /> Record Campaign Dispatch
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">Subject Line</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">Audience Group</label>
              <select value={groupName} onChange={(e) => setGroupName(e.target.value)} className={INPUT_CLS}>
                <option value="general">General Subscribers</option>
                <option value="all">All Verified Subscribers</option>
              </select>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-[11px] font-semibold">Campaign Body</label>
              <div className="inline-flex rounded-lg border border-[#CBD5E1] dark:border-[#123661] overflow-hidden text-[11px]">
                <button
                  type="button"
                  onClick={() => setComposerMode('visual')}
                  className={`px-2.5 py-1 font-semibold ${composerMode === 'visual' ? 'bg-[#155EEF] text-white' : ''}`}
                >
                  Visual Editor
                </button>
                <button
                  type="button"
                  onClick={() => setComposerMode('source')}
                  className={`px-2.5 py-1 font-semibold ${composerMode === 'source' ? 'bg-[#155EEF] text-white' : ''}`}
                >
                  HTML Source
                </button>
              </div>
            </div>
            {composerMode === 'visual' ? (
              <Suspense fallback={<div className="p-6 text-center text-xs text-slate-500">Loading Visual Editor...</div>}>
                <LazyTiptapPageEditor
                  value={bodyHtml}
                  allowAdInsert={false}
                  minHeightPx={260}
                  client={client}
                  onChange={setBodyHtml}
                />
              </Suspense>
            ) : (
              <textarea rows={6} value={bodyHtml} onChange={(e) => setBodyHtml(e.target.value)} className={`${TEXTAREA_CLS} font-mono`} />
            )}
          </div>
          {previewOpen && (
            <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#123661] bg-[#F8FAFC] dark:bg-[#03162D] space-y-2">
              <div className="text-[11px] text-slate-400">Recipients ({groupName}): {verifiedCount} verified subscribers</div>
              <div className="font-display font-bold text-sm">{subject}</div>
              <div className="cms-article-prose text-xs" dangerouslySetInnerHTML={{ __html: sanitizeRichArticleHtml(bodyHtml) }} />
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] text-[10.5px] text-slate-400">
                Sent by Salikram Timalsina · Unsubscribe anytime at{' '}
                <a href="/newsletter/unsubscribe" className="text-[#155EEF] underline">/newsletter/unsubscribe</a>
              </div>
            </div>
          )}

          {campaigns.length > 0 && (
            <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#123661] space-y-2">
              <div className="font-bold text-[11.5px]">Saved Campaigns ({campaigns.length})</div>
              {campaigns.map((c) => (
                <div key={c.id} className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{c.subject}</div>
                    <div className="text-[10.5px] text-slate-400 capitalize">
                      {c.status} · Group: {c.groupName} · {c.recipientCount} recipients · {c.updatedAt}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setSubject(c.subject);
                        setGroupName(c.groupName);
                        setBodyHtml(c.bodyHtml);
                      }}
                      className={BTN_SECONDARY}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await client.deleteNewsletterCampaign(c.id);
                        await load();
                      }}
                      className="p-1.5 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

/* ================= 19. USERS & AUDIT LOGS ================= */
const RBAC_PERMISSION_KEYS = ['articles', 'pages', 'media', 'comments', 'layout', 'ads', 'seo', 'messages', 'newsletter', 'settings'];

function UsersAuditModule({ client }: { client: AdminApiClient }) {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRecord['role']>('editor');
  const [perms, setPerms] = useState<string[]>(['articles', 'media']);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    const [u, l] = await Promise.all([client.listUsers(), client.listAudit()]);
    setUsers(u);
    setLogs(l);
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Users & Role-Based Permissions"
        subtitle="Server-side RBAC enforcement + Cloudflare Access Identity Verification + Last-Owner Protection"
      >
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name..." className={INPUT_CLS} />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@domain.com" className={INPUT_CLS} />
          <select
            value={role}
            onChange={(e) => {
              const r = e.target.value as UserRecord['role'];
              setRole(r);
              if (r === 'administrator') setPerms(['*']);
              else if (r === 'editor') setPerms(['articles', 'pages', 'media', 'comments']);
            }}
            className={INPUT_CLS}
          >
            <option value="administrator">Administrator</option>
            <option value="editor">Editor</option>
            <option value="custom">Custom Moderator</option>
          </select>
          <button
            type="button"
            onClick={async () => {
              if (!email.includes('@') || !name.trim()) return;
              try {
                await client.saveUser({
                  id: '',
                  email: email.trim(),
                  name: name.trim(),
                  role,
                  permissions: role === 'administrator' ? ['*'] : perms,
                  mfaEnabled: false,
                  status: 'active',
                  lastLoginAt: null,
                  createdAt: '',
                });
                setEmail('');
                setName('');
                load();
                setMsg({ type: 'ok', text: 'Team member saved with RBAC scope.' });
              } catch (e) {
                setMsg({ type: 'err', text: (e as Error).message });
              }
            }}
            className={`${BTN_PRIMARY} justify-center`}
          >
            <Plus className="w-3.5 h-3.5" /> Add User
          </button>
        </div>

        {role !== 'administrator' && (
          <div className="mb-3 p-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] text-[11px] flex flex-wrap gap-3">
            <span className="font-semibold text-slate-500">Module Permissions:</span>
            {RBAC_PERMISSION_KEYS.map((k) => (
              <label key={k} className="inline-flex items-center gap-1 capitalize">
                <input
                  type="checkbox"
                  checked={perms.includes(k)}
                  onChange={(e) =>
                    setPerms((prev) => (e.target.checked ? Array.from(new Set([...prev, k])) : prev.filter((x) => x !== k)))
                  }
                />
                {k}
              </label>
            ))}
          </div>
        )}

        <div className="space-y-2">
          {users.map((u) => (
            <div key={u.id} className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">
                  {u.name} <span className="text-slate-400 font-normal">({u.email})</span>
                </div>
                <div className="text-[11px] text-slate-400 capitalize">
                  Role: {u.role} · Permissions: {u.permissions.join(', ')} · Status: {u.status}
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await client.saveUser({ ...u, status: u.status === 'active' ? 'revoked' : 'active' });
                    load();
                  } catch (e) {
                    setMsg({ type: 'err', text: (e as Error).message });
                  }
                }}
                className={BTN_SECONDARY}
              >
                {u.status === 'active' ? 'Revoke Access' : 'Restore Access'}
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Administration Activity Audit Log" subtitle="Recent editorial, settings, and security actions">
        <div className="space-y-1.5 text-xs">
          {logs.map((l) => (
            <div key={l.id} className="py-1.5 border-b border-[#F1F5F9] dark:border-[#0F2F57] flex items-center justify-between">
              <span>
                <strong className="text-[#155EEF]">{l.actorName}</strong> · {l.summary}
              </span>
              <span className="text-[11px] text-slate-400">{l.createdAt}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ================= 20. BACKUP & RESTORE ================= */
function BackupModule({ client, onChanged }: { client: AdminApiClient; onChanged?: () => Promise<void> | void }) {
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [mediaSummary, setMediaSummary] = useState<{ count: number; bytes: number }>({ count: 0, bytes: 0 });
  const [note, setNote] = useState('');
  const [restoreJson, setRestoreJson] = useState<{
    name: string;
    data: Record<string, unknown>;
    inspection: BackupConflictSummary;
  } | null>(null);
  const [demoScan, setDemoScan] = useState<DemoScanResult | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoSelected, setDemoSelected] = useState<Record<string, boolean>>({});
  const [demoTypeFilter, setDemoTypeFilter] = useState<string>('all');
  const [confirmPermanent, setConfirmPermanent] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const runDemoScan = async () => {
    setDemoLoading(true);
    try {
      const res = await client.scanDemoCleanup();
      setDemoScan(res);
      const defaults: Record<string, boolean> = {};
      for (const c of res.candidates) {
        defaults[`${c.entityType}:${c.id}`] = !c.alreadyArchived;
      }
      setDemoSelected(defaults);
      setConfirmPermanent(false);
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    } finally {
      setDemoLoading(false);
    }
  };

  const handleRunCleanup = async (mode: 'archive' | 'permanent') => {
    if (!demoScan) return;
    const chosen = demoScan.candidates
      .filter((c) => demoSelected[`${c.entityType}:${c.id}`])
      .map((c) => ({ entityType: c.entityType as DemoEntityType, id: c.id }));
    if (chosen.length === 0) {
      setMsg({ type: 'err', text: 'Select at least one demonstration item to process.' });
      return;
    }
    setDemoLoading(true);
    try {
      const res = await client.executeDemoCleanup({ mode, items: chosen });
      setDemoScan(res.scan);
      const nextSelected: Record<string, boolean> = {};
      for (const c of res.scan.candidates) {
        nextSelected[`${c.entityType}:${c.id}`] = !c.alreadyArchived;
      }
      setDemoSelected(nextSelected);
      setConfirmPermanent(false);
      await load();
      await onChanged?.();
      setMsg({
        type: 'ok',
        text: `${mode === 'archive' ? 'Archived / paused' : 'Permanently deleted'} ${res.processedCount} demonstration record(s). Pre-cleanup safety backup saved (${res.safetyBackupId}).`,
      });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    } finally {
      setDemoLoading(false);
    }
  };

  const load = async () => {
    const [bList, st, mediaList] = await Promise.all([
      client.listBackups(),
      client.getSettings(),
      client.listMedia().catch(() => []),
    ]);
    setBackups(bList);
    setSettings(st);
    setMediaSummary({
      count: mediaList.length,
      bytes: mediaList.reduce((sum, m) => sum + (m.sizeBytes || 0), 0),
    });
  };
  useEffect(() => {
    load().catch(() => {});
  }, []);

  const triggerDownload = (data: Record<string, unknown>, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleInspectPayload = async (name: string, parsed: Record<string, unknown>) => {
    const inspection = await client.inspectBackup(parsed);
    setRestoreJson({ name, data: parsed, inspection });
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await handleInspectPayload(file.name, parsed);
    } catch {
      setMsg({ type: 'err', text: 'Invalid backup JSON file.' });
    }
  };

  return (
    <div className="space-y-3">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Backup & Restore"
        subtitle="Create verified SHA-256 JSON snapshots, inspect conflicts, and create automatic pre-restore safety backups"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] space-y-1">
              <div className="font-bold text-[#071A3A] dark:text-white">Database & R2 Media Coverage</div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>Database Snapshots</strong> export all CMS tables (articles, pages, Home layout, settings, SEO, ads, users, redirects, subscribers).{' '}
                <strong>Full + Media Snapshots</strong> also embed the full metadata manifest for{' '}
                <strong>{mediaSummary.count} registered assets ({(mediaSummary.bytes / (1024 * 1024)).toFixed(2)} MB)</strong>; binary files remain stored in Cloudflare R2 bucket <code>salikram-cms-media</code>.
              </p>
            </div>
            {settings && (
              <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#071A3A] dark:text-white">Retention & Schedule Policy</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const saved = await client.saveSettings(settings);
                      setSettings(saved);
                      setMsg({ type: 'ok', text: 'Backup retention & schedule preferences saved.' });
                    }}
                    className="px-2.5 py-1 rounded bg-[#155EEF] text-white text-[11px] font-semibold"
                  >
                    Save Policy
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Schedule</label>
                    <select
                      value={settings.backupConfig?.autoScheduleFrequency || 'manual'}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          backupConfig: {
                            ...settings.backupConfig,
                            autoScheduleFrequency: e.target.value as 'manual' | 'daily' | 'weekly',
                          },
                        })
                      }
                      className={INPUT_CLS}
                    >
                      <option value="manual">Manual</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Keep Snapshots</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={settings.backupConfig?.retentionCount ?? 10}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          backupConfig: {
                            ...settings.backupConfig,
                            retentionCount: Number(e.target.value) || 10,
                          },
                        })
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-0.5">Retention Days</label>
                    <input
                      type="number"
                      min={7}
                      max={365}
                      value={settings.backupConfig?.retentionDays ?? 90}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          backupConfig: {
                            ...settings.backupConfig,
                            retentionDays: Number(e.target.value) || 90,
                          },
                        })
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Backup note (e.g. Pre-theme update)..."
              className={INPUT_CLS}
            />
            <button
              type="button"
              onClick={async () => {
                const res = await client.createBackup('database', note || 'Manual DB snapshot');
                setNote('');
                await load();
                await onChanged?.();
                setMsg({ type: 'ok', text: `Saved database backup #${res.record.id.slice(0, 8)} (SHA-256 verified).` });
              }}
              className={`${BTN_PRIMARY} justify-center`}
            >
              <Database className="w-3.5 h-3.5" /> Create DB Backup
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await client.createBackup('full', note || 'Full DB + Media manifest');
                setNote('');
                await load();
                await onChanged?.();
                setMsg({ type: 'ok', text: `Saved full backup #${res.record.id.slice(0, 8)} with media manifest.` });
              }}
              className={`${BTN_SECONDARY} justify-center`}
            >
              <Archive className="w-3.5 h-3.5" /> Create Full + Media Backup
            </button>
            <label className={`${BTN_SECONDARY} justify-center cursor-pointer`}>
              <Upload className="w-3.5 h-3.5" />
              <span>Inspect & Restore .json</span>
              <input type="file" accept=".json,application/json" className="hidden" onChange={handleSelectFile} />
            </label>
          </div>

          {restoreJson && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-amber-950 dark:text-amber-100">
                  Dry-Run Conflict Inspection: {restoreJson.name}
                </div>
                <span className="text-[11px] font-mono">
                  v{restoreJson.inspection.formatVersion} · Scope: {restoreJson.inspection.scope} · SHA-256:{' '}
                  {restoreJson.inspection.checksumMatched === true
                    ? 'Verified'
                    : restoreJson.inspection.checksumMatched === false
                    ? 'MISMATCH'
                    : 'Legacy (no hash)'}
                </span>
              </div>

              {restoreJson.inspection.errors.length > 0 && (
                <div className="p-2 rounded bg-red-100 text-red-800 text-[11px]">
                  {restoreJson.inspection.errors.join(' ')}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                {restoreJson.inspection.conflicts.map((c) => (
                  <div key={c.section} className="p-2 rounded bg-white/80 dark:bg-[#03162D] border border-amber-200 dark:border-[#123661]">
                    <div className="font-bold">{c.section}</div>
                    <div className="text-slate-500">
                      {c.existingMatchingIds} matching · {c.newItems} new
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!restoreJson.inspection.valid}
                  onClick={async () => {
                    try {
                      const res = await client.restoreBackup(restoreJson.data);
                      setRestoreJson(null);
                      await load();
                      await onChanged?.();
                      setMsg({
                        type: 'ok',
                        text: res.safetyBackupId
                          ? `Snapshot restored. Automatic pre-restore safety backup saved (${res.safetyBackupId}).`
                          : 'CMS backup snapshot restored successfully.',
                      });
                    } catch (e) {
                      setMsg({ type: 'err', text: (e as Error).message });
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-50"
                >
                  Create Safety Backup & Restore Now
                </button>
                <button type="button" onClick={() => setRestoreJson(null)} className={BTN_SECONDARY}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] space-y-2">
            <div className="font-bold text-[11.5px]">Saved Backup History ({backups.length})</div>
            {backups.length === 0 ? (
              <p className="text-slate-500">No persisted backup snapshots recorded yet. Click Create DB Backup above.</p>
            ) : (
              backups.map((b) => (
                <div key={b.id} className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold capitalize">
                      {b.backupType} Backup · {b.scope}
                    </div>
                    <div className="text-[10.5px] text-slate-400 font-mono">
                      {b.createdAt} · {(b.sizeBytes / 1024).toFixed(1)} KB · sha256:{b.sha256.slice(0, 12)}… {b.note ? `· ${b.note}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const snap = await client.downloadSavedBackup(b.id);
                        triggerDownload(snap, `salikram-backup-${b.backupType}-${b.createdAt.slice(0, 10)}.json`);
                      }}
                      className={BTN_SECONDARY}
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const snap = await client.downloadSavedBackup(b.id);
                        await handleInspectPayload(`Saved Backup ${b.createdAt.slice(0, 10)}`, snap);
                      }}
                      className={BTN_SECONDARY}
                    >
                      Inspect / Restore
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ================= ARCHIVED CONTENT SETTINGS PANEL ================= */
function ArchivedContentSettingsTab({
  client,
  v2Client,
  onChanged,
}: {
  client: AdminApiClient;
  v2Client?: ReturnType<typeof createV2AdminClient>;
  onChanged?: () => Promise<void> | void;
}) {
  const [config, setConfig] = useState<V2SiteConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!v2Client) return;
    v2Client.getSiteConfig().then((res) => setConfig(res.draftConfig || res.liveConfig)).catch(() => {});
  }, [v2Client]);

  const toggleSection = async (key: 'resources' | 'downloads' | 'social' | 'life-lately', nextVisible: boolean) => {
    if (!v2Client || !config) return;
    setSaving(true);
    try {
      const updated: V2SiteConfig = {
        ...config,
        pageVisibility: {
          ...config.pageVisibility,
          [key]: nextVisible,
        },
      };
      const published = await v2Client.publishSiteConfig(updated, `Toggle archived section ${key}`);
      setConfig(published.draftConfig || published.liveConfig);
      await onChanged?.();
      setMsg({ type: 'ok', text: `Updated "${key}" visibility to ${nextVisible ? 'visible' : 'archived (hidden)'}.` });
    } catch (e) {
      setMsg({ type: 'err', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <StatusBanner msg={msg} onClose={() => setMsg(null)} />
      <Card
        title="Archived Public Sections"
        subtitle="These legacy sections remain archived from your main navigation, homepage, and search to keep your magazine clean. Enable any section only if needed."
      >
        {!config ? (
          <p className="text-xs text-slate-500">Loading section visibility controls...</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(
              [
                ['resources', 'Educational Resources'],
                ['downloads', 'Download Centre & Documents'],
                ['social', 'Full Social Wall Page (/social)'],
                ['life-lately', 'Life Lately Journal (/life-lately)'],
              ] as const
            ).map(([key, label]) => {
              const visible = config.pageVisibility?.[key] === true;
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-[#0F172A] dark:text-white">{label}</div>
                    <div className="text-[11px] text-slate-500">
                      {visible ? 'Currently visible in public routes' : 'Archived (hidden from nav, homepage & search)'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={visible}
                    onChange={(e) => toggleSection(key, e.target.checked)}
                  />
                </label>
              );
            })}
          </div>
        )}
      </Card>

      <DocumentsModule client={client} onChanged={onChanged} />
    </div>
  );
}

/* ================= MAIN MODULE ROUTER ================= */
export function AdminModuleContent({
  moduleKey,
  activeTab,
  onTabChange,
  onNavigateModule,
  client,
  overview,
  startCreatingArticle,
  onClearCreatingArticle,
  onOpenHomeManager,
  fromHomeManager,
  onDataChanged,
  v2Client,
  token,
  previewDemo,
}: {
  moduleKey: AdminModuleKey;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onNavigateModule?: (mod: AdminModuleKey, opts?: { tab?: string }) => void;
  client: AdminApiClient;
  overview: AdminOverviewData;
  startCreatingArticle: boolean;
  onClearCreatingArticle: () => void;
  onOpenHomeManager: () => void;
  fromHomeManager?: boolean;
  onDataChanged?: () => Promise<void> | void;
  v2Client?: ReturnType<typeof createV2AdminClient>;
  token?: string | null;
  previewDemo?: boolean;
}) {
  const modStr = moduleKey as string;
  const phase3Fallback = (
    <div className="p-8 text-center text-xs text-slate-500">Loading communication workspace...</div>
  );
  const renderModule = () => {
    if (modStr === 'articles') {
      return (
        <ArticlesModule
          client={client}
          startCreating={startCreatingArticle}
          onClearCreating={onClearCreatingArticle}
          onChanged={onDataChanged}
        />
      );
    }
    if (modStr === 'pages') return <PagesModule client={client} activeTab={activeTab} onChanged={onDataChanged} />;
    if (modStr === 'videos') return <VideosModule client={client} activeTab={activeTab} onChanged={onDataChanged} />;
    if (modStr === 'gallery') return <GalleryModule client={client} activeTab={activeTab} onChanged={onDataChanged} />;
    if (modStr === 'documents') return <DocumentsModule client={client} activeTab={activeTab} onChanged={onDataChanged} />;
    if (modStr === 'media') {
      return <MediaModule client={client} v2Client={v2Client} activeTab={activeTab} onChanged={onDataChanged} />;
    }
    if (modStr === 'comments') return <CommentsModule client={client} activeTab={activeTab} />;
    if (modStr === 'layout') return <LayoutManagerModule client={client} onOpenHomeManager={onOpenHomeManager} onChanged={onDataChanged} />;
    if (modStr === 'announcements') {
      return (
        <Suspense fallback={phase3Fallback}>
          <LazyAnnouncementsCenterPage
            client={client}
            activeTab={activeTab}
            onTabChange={onTabChange}
            onChanged={onDataChanged}
          />
        </Suspense>
      );
    }
    if (modStr === 'ads') return <AdsModule client={client} onChanged={onDataChanged} />;
    if (modStr === 'seo') return <SeoModule client={client} />;
    if (modStr === 'messages') {
      const inboxTab = ['comments', 'guestbook', 'newsletter'].includes(activeTab || '') ? activeTab! : 'messages';
      return (
        <div className="space-y-4">
          <ModuleTabs
            tabs={[
              { id: 'messages', label: 'Messages' },
              { id: 'comments', label: 'Comments' },
              { id: 'guestbook', label: 'Guestbook' },
              { id: 'newsletter', label: 'Subscribers' },
            ]}
            activeTab={inboxTab}
            onChange={(next) => onTabChange?.(next)}
          />
          {inboxTab === 'comments' ? (
            <CommentsModule client={client} />
          ) : inboxTab === 'guestbook' ? (
            <Suspense fallback={phase3Fallback}>
              <LazyV2AdminModuleView
                moduleKey="guestbook"
                embedded
                previewDemo={Boolean(previewDemo)}
                token={token}
                onPreviewV2={() => {}}
                onDataChanged={() => {
                  onDataChanged?.();
                }}
              />
            </Suspense>
          ) : inboxTab === 'newsletter' ? (
            <Suspense fallback={phase3Fallback}>
              <LazyNewsletterCenterPage client={client} />
            </Suspense>
          ) : (
            <Suspense fallback={phase3Fallback}>
              <LazyMessagesEmailPage
                client={client}
                activeTab={activeTab}
                onTabChange={onTabChange}
                onChanged={onDataChanged}
              />
            </Suspense>
          )}
        </div>
      );
    }
    if (modStr === 'newsletter') {
      return (
        <Suspense fallback={phase3Fallback}>
          <LazyNewsletterCenterPage
            client={client}
            activeTab={activeTab}
            onTabChange={onTabChange}
          />
        </Suspense>
      );
    }
    if (modStr === 'users') return <UsersAuditModule client={client} />;
    if (modStr === 'security') return <SecurityModule client={client} />;
    if (modStr === 'activity-logs') return <ActivityLogsModule client={client} />;
    if (modStr === 'profile') return <ProfileModule client={client} />;
    return null;
  };

  const standardModule = renderModule();
  if (standardModule) {
    return (
      <div className="space-y-3">
        {fromHomeManager && (
          <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-[#07264D] border border-blue-200 dark:border-[#183E6B] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#0F172A] dark:text-slate-200 font-medium">
              Editing linked content from <strong>Home Manager</strong>. Changes automatically sync back to your homepage blocks.
            </span>
            <button
              type="button"
              onClick={onOpenHomeManager}
              className="px-3 py-1.5 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-semibold whitespace-nowrap"
            >
              ← Return to Home Manager
            </button>
          </div>
        )}
        {standardModule}
      </div>
    );
  }

  if (moduleKey === 'analytics') {
    return <AnalyticsModule client={client} overview={overview} />;
  }

  if (moduleKey === 'backup') {
    return <BackupModule client={client} onChanged={onDataChanged} />;
  }

  return (
    <SettingsEditorWrapper
      client={client}
      onChanged={onDataChanged}
      render={(settings, setSettings, save, setMsg) => {
        if (modStr === 'appearance') {
          return (
            <Card
              title="Appearance & Theme"
              subtitle="Control default visitor theme, brand primary blue, and secondary cyan"
              actions={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      save({
                        ...settings,
                        defaultTheme: DEFAULT_SITE_SETTINGS.defaultTheme,
                        primaryColor: DEFAULT_SITE_SETTINGS.primaryColor,
                        accentColor: DEFAULT_SITE_SETTINGS.accentColor,
                      })
                    }
                    className={BTN_SECONDARY}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore Defaults
                  </button>
                  <button type="button" onClick={() => save()} className={BTN_PRIMARY}>
                    <Save className="w-3.5 h-3.5" /> Save Theme
                  </button>
                </div>
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Default Site Theme</label>
                  <select
                    value={settings.defaultTheme}
                    onChange={(e) => setSettings({ ...settings, defaultTheme: e.target.value as SiteSettings['defaultTheme'] })}
                    className={INPUT_CLS}
                  >
                    <option value="light">Light Theme</option>
                    <option value="dark">Dark Navy Theme</option>
                    <option value="system">Follow System</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Primary Color</label>
                  <input type="color" value={settings.primaryColor} onChange={(e) => setSettings({ ...settings, primaryColor: e.target.value })} className="w-full h-9 rounded-lg border border-[#CBD5E1]" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Accent Color</label>
                  <input type="color" value={settings.accentColor} onChange={(e) => setSettings({ ...settings, accentColor: e.target.value })} className="w-full h-9 rounded-lg border border-[#CBD5E1]" />
                </div>
              </div>
            </Card>
          );
        }

        if (modStr === 'header-nav') {
          return (
            <Card
              title="Header & Navigation"
              subtitle="Manage navigation links, order, new-tab behavior, nested dropdown submenus, and ticker visibility"
              actions={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        navigation: [
                          ...settings.navigation,
                          {
                            id: `nav-${Date.now().toString(36)}`,
                            label: 'New Link',
                            href: '/articles',
                            order: settings.navigation.length + 1,
                            visible: true,
                            openInNewTab: false,
                            children: [],
                          },
                        ],
                      })
                    }
                    className={BTN_SECONDARY}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Nav Item
                  </button>
                  <button type="button" onClick={() => save()} className={BTN_PRIMARY}>
                    <Save className="w-3.5 h-3.5" /> Save Header
                  </button>
                </div>
              }
            >
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={settings.showTicker}
                    onChange={(e) => setSettings({ ...settings, showTicker: e.target.checked })}
                  />
                  Show Latest Updates Ticker Strip under Header
                </label>
                {settings.navigation.map((item, idx) => (
                  <div key={item.id} className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
                      <input
                        value={item.label}
                        onChange={(e) => {
                          const nav = [...settings.navigation];
                          nav[idx] = { ...item, label: e.target.value };
                          setSettings({ ...settings, navigation: nav });
                        }}
                        className={INPUT_CLS}
                      />
                      <input
                        value={item.href}
                        onChange={(e) => {
                          const nav = [...settings.navigation];
                          nav[idx] = { ...item, href: e.target.value };
                          setSettings({ ...settings, navigation: nav });
                        }}
                        className={`sm:col-span-2 ${INPUT_CLS}`}
                      />
                      <input
                        type="number"
                        value={item.order}
                        onChange={(e) => {
                          const nav = [...settings.navigation];
                          nav[idx] = { ...item, order: Number(e.target.value) };
                          setSettings({ ...settings, navigation: nav });
                        }}
                        className={INPUT_CLS}
                      />
                      <div className="flex items-center gap-3 text-xs">
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={item.visible}
                            onChange={(e) => {
                              const nav = [...settings.navigation];
                              nav[idx] = { ...item, visible: e.target.checked };
                              setSettings({ ...settings, navigation: nav });
                            }}
                          />
                          Visible
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(item.openInNewTab)}
                            onChange={(e) => {
                              const nav = [...settings.navigation];
                              nav[idx] = { ...item, openInNewTab: e.target.checked };
                              setSettings({ ...settings, navigation: nav });
                            }}
                          />
                          New Tab
                        </label>
                      </div>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nav = [...settings.navigation];
                            const existingChildren = item.children || [];
                            nav[idx] = {
                              ...item,
                              children: [
                                ...existingChildren,
                                { id: `sub-${Date.now().toString(36)}`, label: 'Submenu Link', href: item.href, openInNewTab: false },
                              ],
                            };
                            setSettings({ ...settings, navigation: nav });
                          }}
                          className="px-2 py-1 rounded border text-[10.5px] font-semibold"
                        >
                          + Sub-link
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              navigation: settings.navigation.filter((n) => n.id !== item.id),
                            })
                          }
                          className="p-1 text-red-500"
                          title="Delete item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {(item.children || []).length > 0 && (
                      <div className="pl-4 border-l-2 border-[#155EEF]/40 space-y-1.5">
                        {(item.children || []).map((child, cIdx) => (
                          <div key={child.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center text-xs">
                            <input
                              value={child.label}
                              onChange={(e) => {
                                const nav = [...settings.navigation];
                                const children = [...(item.children || [])];
                                children[cIdx] = { ...child, label: e.target.value };
                                nav[idx] = { ...item, children };
                                setSettings({ ...settings, navigation: nav });
                              }}
                              className={INPUT_CLS}
                            />
                            <input
                              value={child.href}
                              onChange={(e) => {
                                const nav = [...settings.navigation];
                                const children = [...(item.children || [])];
                                children[cIdx] = { ...child, href: e.target.value };
                                nav[idx] = { ...item, children };
                                setSettings({ ...settings, navigation: nav });
                              }}
                              className={`sm:col-span-2 ${INPUT_CLS}`}
                            />
                            <div className="flex items-center justify-between gap-2">
                              <label className="flex items-center gap-1 text-[11px]">
                                <input
                                  type="checkbox"
                                  checked={Boolean(child.openInNewTab)}
                                  onChange={(e) => {
                                    const nav = [...settings.navigation];
                                    const children = [...(item.children || [])];
                                    children[cIdx] = { ...child, openInNewTab: e.target.checked };
                                    nav[idx] = { ...item, children };
                                    setSettings({ ...settings, navigation: nav });
                                  }}
                                />
                                New Tab
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  const nav = [...settings.navigation];
                                  nav[idx] = {
                                    ...item,
                                    children: (item.children || []).filter((ch) => ch.id !== child.id),
                                  };
                                  setSettings({ ...settings, navigation: nav });
                                }}
                                className="p-1 text-red-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          );
        }

        if (modStr === 'footer') {
          const quickLinks: FooterLinkItem[] = settings.footerQuickLinks || DEFAULT_SITE_SETTINGS.footerQuickLinks || [];
          const infoLinks: FooterLinkItem[] = settings.footerInfoLinks || DEFAULT_SITE_SETTINGS.footerInfoLinks || [];
          return (
            <Card
              title="Footer Manager"
              subtitle="Edit footer tagline, brand summary, email, Quick Links, Information Links, credit, and copyright"
              actions={<button type="button" onClick={() => save()} className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save Footer</button>}
            >
              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Footer Tagline</label>
                  <input value={settings.tagline} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className={INPUT_CLS} />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Brand Summary</label>
                  <textarea rows={2} value={settings.bio} onChange={(e) => setSettings({ ...settings, bio: e.target.value })} className={TEXTAREA_CLS} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Public Contact Email</label>
                    <input value={settings.contactEmail} onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })} className={INPUT_CLS} />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Footer Credit / Location Line</label>
                    <input value={settings.footerCredit || ''} onChange={(e) => setSettings({ ...settings, footerCredit: e.target.value })} className={INPUT_CLS} />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Copyright Text</label>
                    <input value={settings.footerCopyright} onChange={(e) => setSettings({ ...settings, footerCopyright: e.target.value })} className={INPUT_CLS} />
                  </div>
                </div>

                {/* Footer Quick Links & Information Links Columns */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0] dark:border-[#123661]">
                  {(
                    [
                      ['Quick Links Column', 'footerQuickLinks', quickLinks] as const,
                      ['Information Column', 'footerInfoLinks', infoLinks] as const,
                    ]
                  ).map(([colTitle, keyName, list]) => (
                    <div key={keyName} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{colTitle}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              [keyName]: [...list, { id: `fl-${Date.now().toString(36)}`, label: 'New Link', href: '/', openInNewTab: false }],
                            })
                          }
                          className={BTN_SECONDARY}
                        >
                          <Plus className="w-3 h-3" /> Add Link
                        </button>
                      </div>
                      {list.map((lnk, idx) => (
                        <div key={lnk.id} className="grid grid-cols-12 gap-1.5 items-center">
                          <input
                            value={lnk.label}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...lnk, label: e.target.value };
                              setSettings({ ...settings, [keyName]: next });
                            }}
                            className={`col-span-4 ${INPUT_CLS}`}
                          />
                          <input
                            value={lnk.href}
                            onChange={(e) => {
                              const next = [...list];
                              next[idx] = { ...lnk, href: e.target.value };
                              setSettings({ ...settings, [keyName]: next });
                            }}
                            className={`col-span-5 ${INPUT_CLS}`}
                          />
                          <label className="col-span-2 flex items-center gap-1 text-[10px]">
                            <input
                              type="checkbox"
                              checked={Boolean(lnk.openInNewTab)}
                              onChange={(e) => {
                                const next = [...list];
                                next[idx] = { ...lnk, openInNewTab: e.target.checked };
                                setSettings({ ...settings, [keyName]: next });
                              }}
                            />
                            Tab
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setSettings({
                                ...settings,
                                [keyName]: list.filter((x) => x.id !== lnk.id),
                              })
                            }
                            className="col-span-1 text-red-500 flex justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          );
        }

        if (modStr === 'social') {
          return (
            <Card
              title="Social Media Channels"
              subtitle="Manage social profile URLs shown in Contact & Footer"
              actions={<button type="button" onClick={() => save()} className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save Links</button>}
            >
              <div className="space-y-2">
                {settings.socialLinks.map((s, idx) => (
                  <div key={s.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center p-2 rounded-lg border border-[#E2E8F0] dark:border-[#123661]">
                    <div className="font-semibold text-xs">{s.label}</div>
                    <input
                      value={s.url}
                      onChange={(e) => {
                        const next = [...settings.socialLinks];
                        next[idx] = { ...s, url: e.target.value };
                        setSettings({ ...settings, socialLinks: next });
                      }}
                      className={`sm:col-span-2 ${INPUT_CLS}`}
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={s.visible}
                        onChange={(e) => {
                          const next = [...settings.socialLinks];
                          next[idx] = { ...s, visible: e.target.checked };
                          setSettings({ ...settings, socialLinks: next });
                        }}
                      />
                      Show Icon
                    </label>
                  </div>
                ))}
              </div>
            </Card>
          );
        }

        if (moduleKey === 'integrations') {
          return (
            <div className="space-y-4">
              <Suspense fallback={<div className="p-6 text-xs text-slate-500">Loading email & automation status...</div>}>
                <LazyEmailIntegrationsSection client={client} />
              </Suspense>
              <Card title="Provider Integrations" subtitle="Database, object storage, Auth, and optional AI/Ad providers">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {settings.integrations.map((intg) => (
                    <div key={intg.id} className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{intg.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            intg.status === 'connected'
                              ? 'bg-emerald-50 text-emerald-700'
                              : intg.status === 'configured'
                              ? 'bg-sky-50 text-sky-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {intg.status === 'connected'
                            ? 'Connected'
                            : intg.status === 'configured'
                            ? 'Configured (Unverified)'
                            : 'Not Configured'}
                        </span>
                      </div>
                      <div className="text-slate-500">{intg.description}</div>
                      <div className="text-[11px] font-mono text-slate-400">{intg.provider} · {intg.maskedId}</div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          );
        }

        // Unified Settings Workspace with Clean Owner Tabs
        const settingsTab = ['email', 'privacy', 'maintenance', 'backup', 'archived'].includes(activeTab || '')
          ? activeTab!
          : 'general';

        return (
          <div className="space-y-4">
            <ModuleTabs
              tabs={[
                { id: 'general', label: 'General' },
                { id: 'email', label: 'Email & Alerts' },
                { id: 'privacy', label: 'Privacy & Security' },
                { id: 'maintenance', label: 'Maintenance' },
                { id: 'backup', label: 'Backups' },
                { id: 'archived', label: 'Archived Content' },
              ]}
              activeTab={settingsTab}
              onChange={(next) => onTabChange?.(next)}
            />

            {settingsTab === 'email' ? (
              <Suspense fallback={phase3Fallback}>
                <LazyEmailIntegrationsSection client={client} />
              </Suspense>
            ) : settingsTab === 'privacy' ? (
              <div className="space-y-4">
                <Card
                  title="Analytics & Visitor Privacy"
                  subtitle="Configure optional Google Analytics 4, Cloudflare Web Analytics, Do Not Track, and Cookie Consent"
                  actions={
                    <button type="button" onClick={() => save()} className={BTN_PRIMARY}>
                      <Save className="w-3.5 h-3.5" /> Save Privacy Settings
                    </button>
                  }
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                      <label className="flex items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={Boolean(settings.analyticsConfig?.ga4Enabled)}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              analyticsConfig: { ...settings.analyticsConfig, ga4Enabled: e.target.checked },
                            })
                          }
                        />
                        Enable Google Analytics 4 (GA4)
                      </label>
                      <input
                        value={settings.analyticsConfig?.ga4MeasurementId || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            analyticsConfig: { ...settings.analyticsConfig, ga4MeasurementId: e.target.value },
                          })
                        }
                        placeholder="G-XXXXXXXXXX"
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                    <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-2">
                      <label className="flex items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={Boolean(settings.analyticsConfig?.cfWebAnalyticsEnabled)}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              analyticsConfig: { ...settings.analyticsConfig, cfWebAnalyticsEnabled: e.target.checked },
                            })
                          }
                        />
                        Enable Cloudflare Web Analytics
                      </label>
                      <input
                        value={settings.analyticsConfig?.cfAnalyticsToken || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            analyticsConfig: { ...settings.analyticsConfig, cfAnalyticsToken: e.target.value },
                          })
                        }
                        placeholder="Cloudflare Web Analytics Beacon Token"
                        className={`${INPUT_CLS} font-mono`}
                      />
                    </div>
                    <label className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={settings.analyticsConfig?.respectDoNotTrack !== false}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            analyticsConfig: { ...settings.analyticsConfig, respectDoNotTrack: e.target.checked },
                          })
                        }
                      />
                      Respect Browser Do Not Track (DNT)
                    </label>
                    <label className="flex items-center gap-2 font-medium">
                      <input
                        type="checkbox"
                        checked={Boolean(settings.analyticsConfig?.requireConsentBanner)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            analyticsConfig: { ...settings.analyticsConfig, requireConsentBanner: e.target.checked },
                          })
                        }
                      />
                      Require Analytics Consent Banner on Public Website
                    </label>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold mb-1">Consent Banner Text</label>
                      <input
                        value={settings.analyticsConfig?.consentBannerText || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            analyticsConfig: { ...settings.analyticsConfig, consentBannerText: e.target.value },
                          })
                        }
                        placeholder="This website uses privacy-respecting analytics."
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>
                </Card>

                <Card
                  title="Account Security, 2FA & Sessions"
                  subtitle="Manage password, two-factor authentication, recovery email, and active devices"
                  actions={
                    <button
                      type="button"
                      onClick={() => onNavigateModule?.('account', { tab: 'security' })}
                      className={BTN_PRIMARY}
                    >
                      <Shield className="w-3.5 h-3.5" /> Open Account Security
                    </button>
                  }
                >
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Your password, authenticator 2FA, and active session controls are available in My Account → Security.
                  </p>
                </Card>
              </div>
            ) : settingsTab === 'maintenance' ? (
              <Suspense fallback={phase3Fallback}>
                <LazyMaintenanceCenterPage
                  client={client}
                  onSettingsSynced={async () => {
                    await onDataChanged?.();
                  }}
                />
              </Suspense>
            ) : settingsTab === 'backup' ? (
              <div className="space-y-4">
                <BackupModule client={client} onChanged={onDataChanged} />
                {import.meta.env.DEV && (
                  <DevPreviewCleanupCard
                    previewDemo={Boolean(previewDemo)}
                    onChanged={onDataChanged}
                  />
                )}
              </div>
            ) : settingsTab === 'archived' ? (
              <ArchivedContentSettingsTab
                client={client}
                v2Client={v2Client}
                onChanged={onDataChanged}
              />
            ) : (
              <div className="space-y-4">
                <Card
                  title="General Website Settings"
                  subtitle="Site identity, domain, Asia/Kathmandu timezone, and scheduled publishing"
                  actions={
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await client.runScheduledPublish();
                            await onDataChanged?.();
                            setMsg({
                              type: 'ok',
                              text: `Scheduled check complete: ${r.articlesPublished} due article(s) published${r.homePublished ? ' and scheduled Home layout promoted live' : ''}.`,
                            });
                          } catch (e) {
                            setMsg({ type: 'err', text: (e as Error).message });
                          }
                        }}
                        className={BTN_SECONDARY}
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Run Scheduled Publisher
                      </button>
                      <button type="button" onClick={() => save()} className={BTN_PRIMARY}>
                        <Save className="w-3.5 h-3.5" /> Save Settings
                      </button>
                    </div>
                  }
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Website Name</label>
                      <input value={settings.siteName} onChange={(e) => setSettings({ ...settings, siteName: e.target.value })} className={INPUT_CLS} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Primary Domain</label>
                      <input value={settings.domain} onChange={(e) => setSettings({ ...settings, domain: e.target.value })} className={INPUT_CLS} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Location</label>
                      <input value={settings.location} onChange={(e) => setSettings({ ...settings, location: e.target.value })} className={INPUT_CLS} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Timezone</label>
                      <input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} className={INPUT_CLS} />
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500">Public Status:</span>
                      <strong className={settings.maintenanceMode ? 'text-amber-600' : 'text-emerald-600'}>
                        {settings.maintenanceMode ? 'Website Under Maintenance' : 'Website Online'}
                      </strong>
                    </div>
                  </div>
                </Card>

                <MaintenanceManagerCard
                  settings={settings}
                  setSettings={setSettings}
                  client={client}
                  onChanged={onDataChanged}
                />
              </div>
            )}
          </div>
        );
      }}
    />
  );
}

function DevPreviewCleanupCard({
  previewDemo,
  onChanged,
}: {
  previewDemo: boolean;
  onChanged?: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    backupPath: string | null;
    removedByTable: Record<string, number>;
    totalRemoved: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCleanup = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/dev/cleanup-sample-data', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(previewDemo ? { 'x-preview-demo': '1' } : {}),
        },
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        backupPath?: string | null;
        removedByTable?: Record<string, number>;
        totalRemoved?: number;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Cleanup failed.');
      }
      setResult({
        backupPath: json.backupPath ?? null,
        removedByTable: json.removedByTable || {},
        totalRemoved: json.totalRemoved || 0,
      });
      await onChanged?.();
    } catch (err) {
      setError((err as Error).message || 'Could not run preview cleanup.');
    } finally {
      setBusy(false);
    }
  };

  const entries = result ? Object.entries(result.removedByTable).filter(([, n]) => n > 0) : [];

  return (
    <Card
      title="Clean Preview Sample Data (Development Only)"
      subtitle="Creates a consistent local SQLite backup, then removes only verified untouched sample seed records. Modified items, owner settings, authentication, media, and personal customisations are never deleted."
      actions={
        <button
          type="button"
          onClick={handleCleanup}
          disabled={busy}
          className={BTN_SECONDARY}
        >
          <Trash2 className="w-3.5 h-3.5" />
          {busy ? 'Cleaning...' : 'Clean Preview Sample Data'}
        </button>
      }
    >
      <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
        <p className="text-[11px] text-amber-700 dark:text-amber-300">
          Available only in local development preview. Disabled automatically in production builds and never runs against Cloudflare D1.
        </p>
        {error && (
          <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-red-800 dark:bg-red-950/30 dark:border-red-800 dark:text-red-200">
            {error}
          </div>
        )}
        {result && (
          <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200 space-y-1.5">
            <div className="font-semibold">
              {result.totalRemoved === 0
                ? 'No untouched sample records found. Preview database is already clean.'
                : `Removed ${result.totalRemoved} untouched sample record${result.totalRemoved === 1 ? '' : 's'}.`}
            </div>
            {result.backupPath && (
              <div className="text-[11px] opacity-90 break-all">
                Backup saved: <code>{result.backupPath}</code>
              </div>
            )}
            {entries.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px]">
                {entries.map(([table, count]) => (
                  <span key={table}>
                    {table}: <strong>{count}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function AnalyticsModule({ client, overview }: { client: AdminApiClient; overview: AdminOverviewData }) {
  const [range, setRange] = useState<AnalyticsRangePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeAnalytics, setActiveAnalytics] = useState<AdminOverviewData['analytics']>(overview.analytics);

  useEffect(() => {
    setActiveAnalytics(overview.analytics);
  }, [overview]);

  const applyRange = async (nextRange: AnalyticsRangePreset, start?: string, end?: string) => {
    setRange(nextRange);
    setLoading(true);
    try {
      const q: AnalyticsDateRangeQuery = { range: nextRange, ...(start ? { start } : {}), ...(end ? { end } : {}) };
      const res = await client.getAnalyticsSummary(q);
      setActiveAnalytics(res.analytics);
    } catch {
      // keep current state on network failure
    } finally {
      setLoading(false);
    }
  };

  const exportAnalyticsCsv = () => {
    const lines = [
      ['Metric', 'Value'],
      ['Range (Asia/Kathmandu)', activeAnalytics.rangeLabel || range],
      ['Total Visitors', activeAnalytics.totalVisitors],
      ['Unique Visitors', activeAnalytics.uniqueVisitors],
      ['Page Views', activeAnalytics.pageViews],
      ['Avg Engagement', activeAnalytics.avgEngagement],
      ['Video Plays', String(activeAnalytics.interactionCounts?.videoPlays || 0)],
      ['Gallery Opens', String(activeAnalytics.interactionCounts?.galleryOpens || 0)],
      ['Document Downloads', String(activeAnalytics.interactionCounts?.documentDownloads || 0)],
      ['', ''],
      ['Top Pages', 'Views'],
      ...activeAnalytics.topPages.map((p) => [p.path, String(p.views)]),
      ['', ''],
      ['Traffic Sources', 'Percent'],
      ...activeAnalytics.sources.map((s) => [s.name, `${s.percent}%`]),
      ['', ''],
      ['Devices', 'Percent'],
      ...activeAnalytics.devices.map((d) => [d.name, `${d.percent}%`]),
    ];
    const csv = lines.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salikram-analytics-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const presets: { id: AnalyticsRangePreset; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: '7d', label: '7 Days' },
    { id: '30d', label: '30 Days' },
    { id: 'this_month', label: 'This Month' },
    { id: 'this_year', label: 'This Year' },
    { id: 'custom', label: 'Custom' },
  ];

  return (
    <Card
      title="Statistics & Traffic Analytics (Asia/Kathmandu)"
      subtitle={activeAnalytics.rangeLabel || 'Recorded server telemetry & page views'}
      actions={
        <button type="button" onClick={exportAnalyticsCsv} className={BTN_PRIMARY}>
          <Download className="w-3.5 h-3.5" /> Export Analytics CSV
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-1.5 mb-4">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={loading}
            onClick={() => {
              if (p.id === 'custom') {
                setRange('custom');
                if (customStart && customEnd) applyRange('custom', customStart, customEnd);
              } else {
                applyRange(p.id);
              }
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
              range === p.id
                ? 'bg-[#155EEF] text-white border-[#155EEF]'
                : 'bg-white dark:bg-[#041F3E] border-[#CBD5E1] dark:border-[#183E6B]'
            }`}
          >
            {p.label}
          </button>
        ))}
        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs ml-1">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#02162E] text-xs"
            />
            <span>to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2 py-1 rounded border border-[#CBD5E1] dark:border-[#183E6B] bg-white dark:bg-[#02162E] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (customStart && customEnd) applyRange('custom', customStart, customEnd);
              }}
              className={BTN_SECONDARY}
            >
              Apply
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <div className="p-3 rounded-xl bg-[#EEF4FF] dark:bg-[#0A2547]">
          <div className="text-[11px] text-slate-500 dark:text-slate-300">Total Visitors</div>
          <div className="text-xl font-extrabold tabular-nums">{activeAnalytics.totalVisitors}</div>
        </div>
        <div className="p-3 rounded-xl bg-[#EEF4FF] dark:bg-[#0A2547]">
          <div className="text-[11px] text-slate-500 dark:text-slate-300">Unique Visitors</div>
          <div className="text-xl font-extrabold tabular-nums">{activeAnalytics.uniqueVisitors}</div>
        </div>
        <div className="p-3 rounded-xl bg-[#EEF4FF] dark:bg-[#0A2547]">
          <div className="text-[11px] text-slate-500 dark:text-slate-300">Page Views</div>
          <div className="text-xl font-extrabold tabular-nums">{activeAnalytics.pageViews}</div>
        </div>
        <div className="p-3 rounded-xl bg-[#EEF4FF] dark:bg-[#0A2547]">
          <div className="text-[11px] text-slate-500 dark:text-slate-300">Avg. Engagement</div>
          <div className="text-xl font-extrabold tabular-nums">{activeAnalytics.avgEngagement}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4 text-xs">
        <div className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Video Plays</div>
          <div className="text-base font-bold tabular-nums">{activeAnalytics.interactionCounts?.videoPlays || 0}</div>
        </div>
        <div className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Gallery Lightbox Opens</div>
          <div className="text-base font-bold tabular-nums">{activeAnalytics.interactionCounts?.galleryOpens || 0}</div>
        </div>
        <div className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Document Downloads</div>
          <div className="text-base font-bold tabular-nums">{activeAnalytics.interactionCounts?.documentDownloads || 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 text-xs">
        <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-1.5">
          <div className="font-bold">Traffic Sources</div>
          {activeAnalytics.sources.map((s) => (
            <div key={s.name} className="flex items-center justify-between">
              <span>{s.name}</span>
              <span className="font-bold tabular-nums">{s.percent}%</span>
            </div>
          ))}
        </div>
        <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-1.5">
          <div className="font-bold">Device Breakdown</div>
          {activeAnalytics.devices.map((d) => (
            <div key={d.name} className="flex items-center justify-between">
              <span>{d.name}</span>
              <span className="font-bold tabular-nums">{d.percent}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2 text-xs">
        {activeAnalytics.topPages.length === 0 ? (
          <div className="p-4 text-center text-slate-400 border border-dashed border-[#E2E8F0] dark:border-[#123661] rounded-lg">
            No pageviews recorded in this Asia/Kathmandu date range yet.
          </div>
        ) : (
          activeAnalytics.topPages.map((p) => (
            <div key={p.path} className="p-2.5 rounded-lg border border-[#E2E8F0] dark:border-[#123661] flex items-center justify-between">
              <span className="font-medium">{p.path}</span>
              <span className="font-bold tabular-nums">
                {p.views.toLocaleString()} views ({p.delta})
              </span>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
