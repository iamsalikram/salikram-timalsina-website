import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Edit3,
  ExternalLink,
  FolderPlus,
  LayoutGrid,
  List as ListIcon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Tag as TagIcon,
  Trash2,
} from 'lucide-react';
import { DEFAULT_SITE_SETTINGS } from '../../shared/defaults';
import { SALIKRAM_ASSET_URLS } from '../../shared/salikramTemplateAssets';
import type {
  AdItemRecord,
  ArticleRecord,
  ArticleWorkflowStatus,
  CategoryRecord,
  ContentStatus,
  SiteSettings,
  TagRecord,
} from '../../shared/types';
import type { createAdminClient } from '../api';
import {
  CMS_BTN_DANGER,
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_CARD_CLS,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
  CmsDrawer,
  CmsEmptyState,
  CmsFilterBar,
  CmsPageHeader,
  CmsPagination,
  CmsToastBanner,
  ModuleTabs,
  StatusText,
} from '../components/admin/CmsUi';

const LazyArticleEditorPage = React.lazy(() => import('./ArticleEditorPage'));

type AdminClient = ReturnType<typeof createAdminClient>;

const ARTICLE_TABS = [
  'all',
  'published',
  'drafts',
  'scheduled',
  'pending-review',
  'archived',
  'categories',
  'tags',
  'trash',
  'settings',
] as const;

export function ArticleManagerPage({
  client,
  activeTab,
  onTabChange,
  startCreating,
  initialEditId,
  onClearTriggers,
}: {
  client: AdminClient;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  startCreating?: boolean;
  initialEditId?: string | null;
  onClearTriggers?: () => void;
}) {
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [adItems, setAdItems] = useState<AdItemRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettings | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const tab = ARTICLE_TABS.includes((activeTab || 'all') as (typeof ARTICLE_TABS)[number])
    ? (activeTab as (typeof ARTICLE_TABS)[number])
    : 'all';

  const setTab = (next: string) => {
    onTabChange?.(next);
    setPage(1);
    setSelectedIds([]);
  };

  // List filters
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'updated' | 'views' | 'title'>('updated');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Editor state
  const [editingArticle, setEditingArticle] = useState<ArticleRecord | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  // Quick Edit Drawer
  const [quickEdit, setQuickEdit] = useState<(ArticleRecord & { _originalStatus?: ContentStatus; _confirmUnpublish?: boolean }) | null>(null);

  // Categories / Tags CRUD forms
  const [catForm, setCatForm] = useState<Partial<CategoryRecord>>({
    name: '',
    slug: '',
    description: '',
    color: '#155EEF',
    enabled: true,
    showOnHomepage: true,
  });
  const [tagForm, setTagForm] = useState<Partial<TagRecord>>({
    name: '',
    slug: '',
    description: '',
    color: '#155EEF',
  });

  // Article Defaults state
  const [defaultsForm, setDefaultsForm] = useState<NonNullable<SiteSettings['articleDefaults']>>({
    defaultAuthorName: 'Salikram Timalsina',
    defaultCategory: 'Civic Brief',
    defaultCommentsEnabled: true,
    defaultShowToc: true,
    defaultShowProgressBar: true,
    defaultShowAuthorBio: true,
    defaultShowShareButtons: true,
    autoSaveIntervalSeconds: 12,
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [arts, cats, tgs, siteSettings, items] = await Promise.all([
        client.listArticles(),
        client.listCategories().catch(() => []),
        client.listTags().catch(() => []),
        client.getSettings().catch(() => undefined),
        client.listAdItems().catch(() => []),
      ]);
      setArticles(arts);
      setCategories(cats);
      setTags(tgs);
      setAdItems(items);
      if (siteSettings) {
        setSettings(siteSettings);
        if (siteSettings.articleDefaults) {
          setDefaultsForm((prev) => ({ ...prev, ...siteSettings.articleDefaults }));
        }
      }
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message || 'Failed to load articles workspace.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  useEffect(() => {
    if (startCreating) {
      setEditingArticle(null);
      setCreatingNew(true);
      onClearTriggers?.();
    } else if (initialEditId && articles.length > 0) {
      const found = articles.find((a) => a.id === initialEditId);
      if (found) {
        setEditingArticle(found);
        setCreatingNew(false);
        onClearTriggers?.();
      }
    }
  }, [startCreating, initialEditId, articles]);

  const counts = useMemo(() => {
    return {
      all: articles.filter((a) => a.status !== 'trashed').length,
      published: articles.filter((a) => a.status === 'published').length,
      drafts: articles.filter((a) => a.status === 'draft' && a.workflowState !== 'pending_review').length,
      scheduled: articles.filter((a) => a.status === 'scheduled').length,
      pendingReview: articles.filter((a) => a.workflowState === 'pending_review').length,
      archived: articles.filter((a) => a.status === 'archived').length,
      trash: articles.filter((a) => a.status === 'trashed').length,
    };
  }, [articles]);

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles
      .filter((a) => {
        if (tab === 'all' && a.status === 'trashed') return false;
        if (tab === 'published' && a.status !== 'published') return false;
        if (tab === 'drafts' && !(a.status === 'draft' && a.workflowState !== 'pending_review')) return false;
        if (tab === 'scheduled' && a.status !== 'scheduled') return false;
        if (tab === 'pending-review' && a.workflowState !== 'pending_review') return false;
        if (tab === 'archived' && a.status !== 'archived') return false;
        if (tab === 'trash' && a.status !== 'trashed') return false;

        if (catFilter !== 'all' && a.category !== catFilter) return false;
        if (featuredOnly && !a.featured) return false;
        if (q) {
          const hay = `${a.title} ${a.subtitle || ''} ${a.category} ${a.slug} ${(a.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'views') return (b.views || 0) - (a.views || 0);
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [articles, tab, catFilter, featuredOnly, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / pageSize));
  const paginated = filteredArticles.slice((page - 1) * pageSize, page * pageSize);

  const handleBulkStatus = async (status: ArticleRecord['status'], workflowState: ArticleRecord['workflowState'] = null) => {
    if (selectedIds.length === 0) return;
    try {
      await Promise.all(
        selectedIds.map(async (id) => {
          const art = articles.find((a) => a.id === id);
          if (!art) return;
          await client.saveArticle({
            ...art,
            status,
            workflowState,
            publishedAt: status === 'published' ? art.publishedAt || new Date().toISOString() : art.publishedAt,
          });
        })
      );
      setToast({ type: 'ok', text: `Updated ${selectedIds.length} article(s).` });
      setSelectedIds([]);
      await loadAll();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    }
  };

  const handleDuplicate = async (art: ArticleRecord) => {
    try {
      const copy: ArticleRecord = {
        ...art,
        id: `art-${Date.now().toString(36)}`,
        title: `${art.title} (Copy)`,
        slug: `${art.slug}-copy-${Date.now().toString(36).slice(-4)}`,
        status: 'draft',
        workflowState: null,
        views: 0,
        publishedAt: null,
        scheduledAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await client.saveArticle(copy);
      setToast({ type: 'ok', text: 'Duplicated article into Drafts.' });
      await loadAll();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    }
  };

  const handleDeleteArticle = async (art: ArticleRecord, permanent = false) => {
    try {
      if (permanent || art.status === 'trashed') {
        await client.deleteArticle(art.id);
        setToast({ type: 'ok', text: 'Article permanently deleted.' });
      } else {
        await client.saveArticle({ ...art, status: 'trashed', workflowState: null });
        setToast({ type: 'ok', text: 'Article moved to Trash.' });
      }
      await loadAll();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    }
  };

  // Show full visual Tiptap editor when creating or editing an article
  if (creatingNew || editingArticle) {
    return (
      <Suspense
        fallback={
          <div className={`${CMS_CARD_CLS} p-8 text-center text-sm text-slate-500`}>
            Loading Visual Article Editor...
          </div>
        }
      >
        <LazyArticleEditorPage
          client={client}
          initialArticle={editingArticle}
          isNew={creatingNew}
          allArticles={articles}
          categories={categories}
          tags={tags}
          adItems={adItems}
          settings={settings}
          onCategoriesChange={setCategories}
          onTagsChange={setTags}
          onSaved={async () => {
            await loadAll();
          }}
          onCancel={() => {
            setCreatingNew(false);
            setEditingArticle(null);
            loadAll().catch(() => {});
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Articles Manager"
        subtitle="Manage editorial articles, workflow approvals, categories, tags, and launch the visual article editor."
        meta={<span>{counts.published} published · {counts.drafts} drafts · {counts.scheduled} scheduled · {counts.pendingReview} pending review</span>}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingArticle(null);
              setCreatingNew(true);
            }}
            className={CMS_BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" />
            <span>Write New Article</span>
          </button>
        }
      />

      <ModuleTabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'all', label: 'All Articles', count: counts.all },
          { id: 'published', label: 'Published', count: counts.published },
          { id: 'drafts', label: 'Drafts', count: counts.drafts },
          { id: 'scheduled', label: 'Scheduled', count: counts.scheduled },
          { id: 'pending-review', label: 'Pending Review', count: counts.pendingReview },
          { id: 'archived', label: 'Archived', count: counts.archived },
          { id: 'categories', label: 'Categories', count: categories.length },
          { id: 'tags', label: 'Tags', count: tags.length },
          { id: 'trash', label: 'Trash', count: counts.trash },
          { id: 'settings', label: 'Article Settings' },
        ]}
      />

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      {/* Categories Tab */}
      {tab === 'categories' && (
        <div className="grid lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
          <CmsCard title={catForm.id ? 'Edit Category' : 'Add New Category'}>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Category Name</label>
                <input
                  type="text"
                  value={catForm.name || ''}
                  onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Civic Brief"
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Slug</label>
                <input
                  type="text"
                  value={catForm.slug || ''}
                  onChange={(e) => setCatForm((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="civic-brief"
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={catForm.description || ''}
                  onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Accent Color</label>
                  <input
                    type="color"
                    value={catForm.color || '#155EEF'}
                    onChange={(e) => setCatForm((p) => ({ ...p, color: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white px-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={catForm.sortOrder ?? 0}
                    onChange={(e) => setCatForm((p) => ({ ...p, sortOrder: Number(e.target.value) }))}
                    className={CMS_INPUT_CLS}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={catForm.showOnHomepage !== false}
                  onChange={(e) => setCatForm((p) => ({ ...p, showOnHomepage: e.target.checked }))}
                />
                <span>Show in Homepage Categories</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!catForm.name?.trim()) return;
                    try {
                      await client.saveCategory(catForm);
                      setCatForm({ name: '', slug: '', description: '', color: '#155EEF', enabled: true, showOnHomepage: true });
                      setToast({ type: 'ok', text: 'Category saved.' });
                      await loadAll();
                    } catch (e) {
                      setToast({ type: 'err', text: (e as Error).message });
                    }
                  }}
                  className={CMS_BTN_PRIMARY}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>{catForm.id ? 'Update Category' : 'Save Category'}</span>
                </button>
                {catForm.id && (
                  <button
                    type="button"
                    onClick={() => setCatForm({ name: '', slug: '', description: '', color: '#155EEF', enabled: true, showOnHomepage: true })}
                    className={CMS_BTN_SECONDARY}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </CmsCard>

          <CmsCard title="Configured Categories" noPadding>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase tracking-wider text-[#667085] dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-3">Slug</th>
                    <th className="py-2.5 px-3">Homepage</th>
                    <th className="py-2.5 px-3">Articles</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547]/50">
                      <td className="py-2.5 px-4 font-semibold text-[#101828] dark:text-white">
                        <span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ backgroundColor: cat.color || '#155EEF' }} />
                        {cat.name}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#667085]">{cat.slug}</td>
                      <td className="py-2.5 px-3 text-xs">{cat.showOnHomepage ? 'Visible' : 'Hidden'}</td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {articles.filter((a) => a.category === cat.name && a.status !== 'trashed').length}
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-2">
                        <button type="button" onClick={() => setCatForm(cat)} className="text-[#155EEF] font-semibold text-xs hover:underline">
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await client.deleteCategory(cat.id, 'General');
                            setToast({ type: 'ok', text: 'Category deleted and articles reassigned.' });
                            await loadAll();
                          }}
                          className="text-[#B42318] font-semibold text-xs hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CmsCard>
        </div>
      )}

      {/* Tags Tab */}
      {tab === 'tags' && (
        <div className="grid lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
          <CmsCard title={tagForm.id ? 'Edit Tag' : 'Add Editorial Tag'}>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Tag Name</label>
                <input
                  type="text"
                  value={tagForm.name || ''}
                  onChange={(e) => setTagForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Digital Governance"
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Slug</label>
                <input
                  type="text"
                  value={tagForm.slug || ''}
                  onChange={(e) => setTagForm((p) => ({ ...p, slug: e.target.value }))}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={tagForm.description || ''}
                  onChange={(e) => setTagForm((p) => ({ ...p, description: e.target.value }))}
                  className={CMS_TEXTAREA_CLS}
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!tagForm.name?.trim()) return;
                  await client.saveTag(tagForm);
                  setTagForm({ name: '', slug: '', description: '', color: '#155EEF' });
                  setToast({ type: 'ok', text: 'Tag saved.' });
                  await loadAll();
                }}
                className={CMS_BTN_PRIMARY}
              >
                <TagIcon className="w-3.5 h-3.5" />
                <span>{tagForm.id ? 'Update Tag' : 'Create Tag'}</span>
              </button>
            </div>
          </CmsCard>

          <CmsCard title="Editorial Tags Directory" noPadding>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase tracking-wider text-[#667085] dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4">Tag</th>
                    <th className="py-2.5 px-3">Slug</th>
                    <th className="py-2.5 px-3">Articles</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {tags.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 px-4 font-semibold text-[#101828] dark:text-white">{t.name}</td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#667085]">{t.slug}</td>
                      <td className="py-2.5 px-3 tabular-nums">{articles.filter((a) => (a.tags || []).includes(t.name)).length}</td>
                      <td className="py-2.5 px-4 text-right space-x-2">
                        <button type="button" onClick={() => setTagForm(t)} className="text-[#155EEF] font-semibold text-xs hover:underline">
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await client.deleteTag(t.id);
                            setToast({ type: 'ok', text: 'Tag deleted.' });
                            await loadAll();
                          }}
                          className="text-[#B42318] font-semibold text-xs hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CmsCard>
        </div>
      )}

      {/* Article Settings Tab */}
      {tab === 'settings' && (
        <CmsCard title="Default Editorial & Reading Settings">
          <div className="grid sm:grid-cols-2 gap-4 max-w-3xl">
            <div>
              <label className="block text-xs font-semibold mb-1">Default Author Name</label>
              <input
                type="text"
                value={defaultsForm.defaultAuthorName}
                onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultAuthorName: e.target.value }))}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Category</label>
              <select
                value={defaultsForm.defaultCategory}
                onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultCategory: e.target.value }))}
                className={CMS_INPUT_CLS}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Autosave Interval (Seconds)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={defaultsForm.autoSaveIntervalSeconds}
                onChange={(e) => setDefaultsForm((p) => ({ ...p, autoSaveIntervalSeconds: Number(e.target.value) }))}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-2 grid sm:grid-cols-2 gap-2.5 pt-2 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={defaultsForm.defaultCommentsEnabled}
                  onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultCommentsEnabled: e.target.checked }))}
                />
                <span>Enable Comments by default</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={defaultsForm.defaultShowToc}
                  onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultShowToc: e.target.checked }))}
                />
                <span>Show Table of Contents by default</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={defaultsForm.defaultShowProgressBar}
                  onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultShowProgressBar: e.target.checked }))}
                />
                <span>Show Reading Progress Bar by default</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={defaultsForm.defaultShowAuthorBio}
                  onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultShowAuthorBio: e.target.checked }))}
                />
                <span>Show Author Bio Box by default</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={defaultsForm.defaultShowShareButtons}
                  onChange={(e) => setDefaultsForm((p) => ({ ...p, defaultShowShareButtons: e.target.checked }))}
                />
                <span>Show Share Buttons by default</span>
              </label>
            </div>
            <div className="sm:col-span-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await client.saveSettings({ ...(settings || DEFAULT_SITE_SETTINGS), articleDefaults: defaultsForm });
                    setToast({ type: 'ok', text: 'Default article settings updated.' });
                    await loadAll();
                  } catch (e) {
                    setToast({ type: 'err', text: (e as Error).message });
                  }
                }}
                className={CMS_BTN_PRIMARY}
              >
                Save Article Settings
              </button>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Article Listing Tabs */}
      {tab !== 'categories' && tab !== 'tags' && tab !== 'settings' && (
        <CmsCard noPadding>
          <div className="p-4 border-b border-[#E4E7EC] dark:border-[#123661] space-y-3">
            <CmsFilterBar
              search={search}
              onSearchChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              searchPlaceholder="Search articles by title, category, tag, or slug..."
            >
              <select
                value={catFilter}
                onChange={(e) => {
                  setCatFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter category"
                className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-xs"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'updated' | 'views' | 'title')}
                aria-label="Sort articles"
                className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-xs"
              >
                <option value="updated">Sort: Last Updated</option>
                <option value="views">Sort: Most Viewed</option>
                <option value="title">Sort: Title A–Z</option>
              </select>
              <label className="h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={featuredOnly}
                  onChange={(e) => {
                    setFeaturedOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>Featured</span>
              </label>
              <div className="inline-flex rounded-lg border border-[#D0D5DD] dark:border-[#163B66] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  title="Table View"
                  className={`h-9 px-2.5 ${viewMode === 'table' ? 'bg-[#155EEF] text-white' : 'bg-white dark:bg-[#03152D]'}`}
                >
                  <ListIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Grid View"
                  className={`h-9 px-2.5 ${viewMode === 'grid' ? 'bg-[#155EEF] text-white' : 'bg-white dark:bg-[#03152D]'}`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </CmsFilterBar>

            {selectedIds.length > 0 && (
              <div className="px-3 py-2 rounded-lg bg-[#EFF4FF] dark:bg-[#0A2547] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#101828] dark:text-white">
                  {selectedIds.length} article(s) selected
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => handleBulkStatus('published', null)} className={CMS_BTN_PRIMARY}>
                    Publish Selected
                  </button>
                  <button type="button" onClick={() => handleBulkStatus('draft', null)} className={CMS_BTN_SECONDARY}>
                    Move to Drafts
                  </button>
                  <button type="button" onClick={() => handleBulkStatus('archived', null)} className={CMS_BTN_SECONDARY}>
                    Archive
                  </button>
                  <button type="button" onClick={() => handleBulkStatus('trashed', null)} className={CMS_BTN_DANGER}>
                    Move to Trash
                  </button>
                </div>
              </div>
            )}
          </div>

          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">Loading articles...</div>
          ) : paginated.length === 0 ? (
            <CmsEmptyState
              title="No articles found"
              description="No articles match your current tab or search filters."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingArticle(null);
                    setCreatingNew(true);
                  }}
                  className={CMS_BTN_PRIMARY}
                >
                  <Plus className="w-4 h-4" />
                  <span>Write New Article</span>
                </button>
              }
            />
          ) : viewMode === 'grid' ? (
            <div className="p-4 grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {paginated.map((art) => {
                const effStatus = art.workflowState === 'pending_review' ? 'pending_review' : art.status;
                return (
                  <div
                    key={art.id}
                    className="rounded-xl border border-[#E4E7EC] dark:border-[#123661] bg-white dark:bg-[#03152D] overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/9] bg-slate-100 dark:bg-[#021226] overflow-hidden">
                      <img
                        src={art.coverImage || SALIKRAM_ASSET_URLS.banners.articles}
                        alt={art.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <StatusText status={effStatus} />
                          <span className="text-[#667085] dark:text-slate-400">{art.category}</span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-[#101828] dark:text-white line-clamp-2">
                          {art.title}
                        </h3>
                        <p className="text-xs text-[#667085] dark:text-slate-400 line-clamp-2">{art.excerpt}</p>
                      </div>
                      <div className="pt-2 border-t border-[#E4E7EC] dark:border-[#123661] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#667085] dark:text-slate-400 tabular-nums">
                          {art.views} views · {art.readingTime}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQuickEdit({ ...art, _originalStatus: art.status, _confirmUnpublish: false })}
                            className="text-[#475467] dark:text-slate-300 hover:text-[#155EEF] font-semibold"
                          >
                            Quick Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingArticle(art);
                              setCreatingNew(false);
                            }}
                            className="text-[#155EEF] font-semibold"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12.5px]">
                <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661] text-[11px] uppercase tracking-wider text-[#667085] dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all articles"
                        checked={paginated.length > 0 && paginated.every((a) => selectedIds.includes(a.id))}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? paginated.map((a) => a.id) : [])
                        }
                      />
                    </th>
                    <th className="py-2.5 px-3">Title & Category</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Views</th>
                    <th className="py-2.5 px-3">Updated</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                  {paginated.map((art) => {
                    const effStatus = art.workflowState === 'pending_review' ? 'pending_review' : art.status;
                    return (
                      <tr key={art.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547]/50">
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${art.title}`}
                            checked={selectedIds.includes(art.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, art.id] : prev.filter((x) => x !== art.id)
                              )
                            }
                          />
                        </td>
                        <td className="py-3 px-3 min-w-[260px]">
                          <div className="flex items-center gap-3">
                            <img
                              src={art.coverImage || SALIKRAM_ASSET_URLS.banners.articles}
                              alt={art.title}
                              className="w-12 h-9 rounded-lg object-cover shrink-0 bg-slate-100"
                              referrerPolicy="no-referrer"
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingArticle(art);
                                  setCreatingNew(false);
                                }}
                                className="font-semibold text-[#101828] dark:text-white hover:text-[#155EEF] text-left line-clamp-1"
                              >
                                {art.title}
                              </button>
                              <div className="text-[11px] text-[#667085] dark:text-slate-400">
                                {art.category} · {art.readingTime}
                                {art.featured ? ' · Featured' : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <StatusText status={effStatus} />
                          {art.status === 'scheduled' && art.scheduledAt && (
                            <div className="text-[10.5px] text-[#667085] dark:text-slate-400">
                              {new Date(art.scheduledAt).toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-[#475467] dark:text-slate-300">
                          {(art.views || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-xs text-[#667085] dark:text-slate-400 whitespace-nowrap">
                          {new Date(art.updatedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Edit in Visual Editor"
                              onClick={() => {
                                setEditingArticle(art);
                                setCreatingNew(false);
                              }}
                              className="px-2 py-1 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] hover:border-[#155EEF] text-xs font-semibold text-[#155EEF] inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              title="Quick Edit"
                              onClick={() => setQuickEdit({ ...art, _originalStatus: art.status, _confirmUnpublish: false })}
                              className="p-1.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] hover:border-[#155EEF]"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Duplicate as Draft"
                              onClick={() => handleDuplicate(art)}
                              className="p-1.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] hover:border-[#155EEF]"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {art.status === 'published' && (
                              <a
                                href={`/articles/${art.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="View Live Article"
                                className="p-1.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] hover:border-[#155EEF]"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {art.status === 'trashed' ? (
                              <>
                                <button
                                  type="button"
                                  title="Restore to Draft"
                                  onClick={async () => {
                                    await client.saveArticle({ ...art, status: 'draft', workflowState: null });
                                    await loadAll();
                                  }}
                                  className="p-1.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] text-[#027A48]"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete Permanently"
                                  onClick={() => handleDeleteArticle(art, true)}
                                  className="p-1.5 rounded-lg border border-red-200 dark:border-red-900 text-[#B42318]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                title="Move to Trash"
                                onClick={() => handleDeleteArticle(art, false)}
                                className="p-1.5 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] hover:border-red-400 text-[#B42318]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredArticles.length > pageSize && (
            <div className="px-4 pb-4">
              <CmsPagination
                page={page}
                totalPages={totalPages}
                totalItems={filteredArticles.length}
                onPageChange={setPage}
              />
            </div>
          )}
        </CmsCard>
      )}

      {/* Quick Edit Drawer */}
      <CmsDrawer
        open={Boolean(quickEdit)}
        title="Quick Edit Article"
        subtitle="Update metadata without launching the full visual canvas"
        onClose={() => setQuickEdit(null)}
        footer={
          quickEdit && (
            <>
              <button type="button" onClick={() => setQuickEdit(null)} className={CMS_BTN_SECONDARY}>
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const needsUnpublishConfirm =
                      quickEdit._originalStatus === 'published' &&
                      (quickEdit.status === 'draft' || quickEdit.status === 'scheduled');
                    if (needsUnpublishConfirm && !quickEdit._confirmUnpublish) {
                      setToast({
                        type: 'err',
                        text: 'Confirm the Unpublish checkbox before moving a published article back to Draft/Scheduled.',
                      });
                      return;
                    }
                    const { _originalStatus: _o, _confirmUnpublish: confirmUnpublish, ...clean } = quickEdit;
                    await client.saveArticle({ ...clean, confirmUnpublish });
                    setQuickEdit(null);
                    setToast({ type: 'ok', text: 'Article metadata updated.' });
                    await loadAll();
                  } catch (e) {
                    setToast({ type: 'err', text: (e as Error).message });
                  }
                }}
                className={CMS_BTN_PRIMARY}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </>
          )
        }
      >
        {quickEdit && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Title</label>
              <input
                type="text"
                value={quickEdit.title}
                onChange={(e) => setQuickEdit({ ...quickEdit, title: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Slug</label>
              <input
                type="text"
                value={quickEdit.slug}
                onChange={(e) => setQuickEdit({ ...quickEdit, slug: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select
                value={quickEdit.workflowState === 'pending_review' ? 'pending_review' : quickEdit.status}
                onChange={(e) => {
                  const val = e.target.value as ArticleWorkflowStatus;
                  setQuickEdit({
                    ...quickEdit,
                    status: val === 'pending_review' ? 'draft' : val,
                    workflowState: val === 'pending_review' ? 'pending_review' : null,
                  });
                }}
                className={CMS_INPUT_CLS}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Review</option>
                <option value="scheduled">Scheduled</option>
                <option value="archived">Archived</option>
                <option value="trashed">Trash</option>
              </select>
            </div>
            {quickEdit._originalStatus === 'published' &&
              (quickEdit.status === 'draft' || quickEdit.status === 'scheduled') && (
                <label className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                  <input
                    type="checkbox"
                    checked={Boolean(quickEdit._confirmUnpublish)}
                    onChange={(e) => setQuickEdit({ ...quickEdit, _confirmUnpublish: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    Confirm unpublishing live article (removes it from the public website immediately).
                  </span>
                </label>
              )}
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={quickEdit.category}
                onChange={(e) => setQuickEdit({ ...quickEdit, category: e.target.value })}
                className={CMS_INPUT_CLS}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Excerpt</label>
              <textarea
                rows={3}
                value={quickEdit.excerpt}
                onChange={(e) => setQuickEdit({ ...quickEdit, excerpt: e.target.value })}
                className={CMS_TEXTAREA_CLS}
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={quickEdit.featured}
                onChange={(e) => setQuickEdit({ ...quickEdit, featured: e.target.checked })}
              />
              <span>Featured article</span>
            </label>
          </div>
        )}
      </CmsDrawer>
    </div>
  );
}
export default ArticleManagerPage;
