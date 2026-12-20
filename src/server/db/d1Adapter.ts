import { DEFAULT_HOME_LAYOUT, DEFAULT_SITE_SETTINGS } from '../../shared/defaults';
import {
  aggregateRealAnalytics,
  computeSha256Hex,
  stripSecretsFromUsers,
  validateAndInspectBackup,
  type AdEventRow,
  type AnalyticsEventRow,
  type BackupConflictSummary,
} from '../../shared/cmsLogic';
import { evaluateMaintenanceState, getDefaultMaintenanceConfig, isAnnouncementVisibleNow } from '../../shared/maintenance';
import type {
  AdSlotRecord,
  AdminOverviewData,
  AnalyticsDateRangeQuery,
  AnnouncementRecord,
  ArticleRecord,
  AuditLogRecord,
  BackupRecord,
  CommentRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  MessageRecord,
  NewsletterCampaignRecord,
  PageRecord,
  RedirectRecord,
  SiteSettings,
  SubscriberRecord,
  UserRecord,
  VideoRecord,
} from '../../shared/types';

function isMissingColumnError(err: unknown, columnName: string): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.toLowerCase().includes('no such column') && msg.toLowerCase().includes(columnName.toLowerCase());
}
import type { AnalyticsTrackInput, CmsRepository } from './repository';
import {
  jobToHistoryEntry,
  type HomeImportEntityType,
  type HomeImportHistoryEntry,
  type HomeImportItemRecord,
  type HomeImportJob,
  type HomeImportMode,
  type HomeImportStageKey,
  type HomeImportJobStatus,
  type ImportSectionKey,
  type TemplateValidationReport,
} from '../../shared/homeImport';
import { mergeAdvertisementSettings } from '../../shared/adsLogic';
import { extractDocumentMeta, normalizeDocumentRecord, serializeDocumentMeta } from '../../shared/documentMeta';
import { getDefaultAdminUiPreferences, getDefaultTemplateDesign, mergeTemplateDesign } from '../../shared/templateDefaults';
import type {
  AdCampaignRecord,
  AdItemRecord,
  AdminUiPreferences,
  ArticleMeta,
  ArticleRevisionRecord,
  CategoryRecord,
  TagRecord,
} from '../../shared/types';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch?<T = unknown>(statements: D1PreparedStatementLike[]): Promise<Array<{ success: boolean; results?: T[]; meta?: { changes?: number } }>>;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/**
 * Full Cloudflare D1 adapter implementing CmsRepository for production Cloudflare Workers.
 * Bound via `env.DB` in `src/workers/index.ts`.
 */
export class D1CmsAdapter implements CmsRepository {
  constructor(private db: D1DatabaseLike) {}

  async getPublishedHomeLayout(): Promise<HomeLayoutDocument> {
    const row = await this.db
      .prepare("SELECT layout_json FROM home_layouts WHERE status = 'published' ORDER BY version_number DESC LIMIT 1")
      .first<{ layout_json: string }>();
    return row ? (JSON.parse(row.layout_json) as HomeLayoutDocument) : DEFAULT_HOME_LAYOUT;
  }

  async getDraftHomeLayout(): Promise<HomeLayoutDocument> {
    const draftRow = await this.db
      .prepare("SELECT layout_json FROM home_layouts WHERE status = 'draft' ORDER BY created_at DESC LIMIT 1")
      .first<{ layout_json: string }>();
    if (draftRow) return JSON.parse(draftRow.layout_json) as HomeLayoutDocument;
    return this.getPublishedHomeLayout();
  }

  async listHomeRevisions(): Promise<HomeLayoutDocument[]> {
    const { results } = await this.db
      .prepare('SELECT layout_json FROM home_layouts ORDER BY version_number DESC, created_at DESC LIMIT 25')
      .all<{ layout_json: string }>();
    return results.map((r) => JSON.parse(r.layout_json) as HomeLayoutDocument);
  }

  async saveDraftHomeLayout(layout: HomeLayoutDocument): Promise<HomeLayoutDocument> {
    const now = new Date().toISOString();
    const draftDoc: HomeLayoutDocument = {
      ...layout,
      id: 'home-draft-current',
      status: 'draft',
    };
    await this.db
      .prepare(
        `INSERT INTO home_layouts (id, version_number, status, layout_json, editor_name, note, scheduled_at, published_at, created_at)
         VALUES (?, ?, 'draft', ?, ?, ?, NULL, NULL, ?)
         ON CONFLICT(id) DO UPDATE SET
           layout_json=excluded.layout_json,
           version_number=excluded.version_number,
           editor_name=excluded.editor_name,
           note=excluded.note,
           created_at=excluded.created_at`
      )
      .bind(draftDoc.id, draftDoc.versionNumber || 2, JSON.stringify(draftDoc), draftDoc.editorName, draftDoc.note ?? '', now)
      .run();
    return draftDoc;
  }

  async publishHomeLayout(layoutId: string, editorName: string, note?: string): Promise<HomeLayoutDocument> {
    const now = new Date().toISOString();
    const sourceRow = await this.db
      .prepare('SELECT layout_json FROM home_layouts WHERE id = ?')
      .bind(layoutId)
      .first<{ layout_json: string }>();
    const sourceDoc = sourceRow ? (JSON.parse(sourceRow.layout_json) as HomeLayoutDocument) : await this.getDraftHomeLayout();

    const maxRow = await this.db
      .prepare("SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM home_layouts WHERE status != 'draft'")
      .first<{ max_ver: number }>();
    const nextVer = Number(maxRow?.max_ver || 0) + 1;

    await this.db.prepare("UPDATE home_layouts SET status = 'archived' WHERE status = 'published'").run();

    const publishedDoc: HomeLayoutDocument = {
      ...sourceDoc,
      id: `home-v${nextVer}`,
      versionNumber: nextVer,
      status: 'published',
      editorName,
      note: note ?? sourceDoc.note ?? `Published v${nextVer}`,
      publishedAt: now,
      createdAt: now,
      scheduledAt: null,
    };

    await this.db
      .prepare(
        `INSERT INTO home_layouts (id, version_number, status, layout_json, editor_name, note, scheduled_at, published_at, created_at)
         VALUES (?, ?, 'published', ?, ?, ?, NULL, ?, ?)`
      )
      .bind(publishedDoc.id, nextVer, JSON.stringify(publishedDoc), editorName, publishedDoc.note ?? '', now, now)
      .run();

    await this.saveDraftHomeLayout({ ...publishedDoc, versionNumber: nextVer + 1 });
    return publishedDoc;
  }

  async scheduleHomeLayout(layout: HomeLayoutDocument, scheduledAt: string): Promise<HomeLayoutDocument> {
    const now = new Date().toISOString();
    const maxRow = await this.db
      .prepare('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM home_layouts')
      .first<{ max_ver: number }>();
    const nextVer = Number(maxRow?.max_ver || 1) + 1;
    const id = `home-sched-${Date.now()}`;
    const doc: HomeLayoutDocument = {
      ...layout,
      id,
      versionNumber: nextVer,
      status: 'scheduled',
      scheduledAt,
      createdAt: now,
    };
    await this.db
      .prepare(
        `INSERT INTO home_layouts (id, version_number, status, layout_json, editor_name, note, scheduled_at, published_at, created_at)
         VALUES (?, ?, 'scheduled', ?, ?, ?, ?, NULL, ?)`
      )
      .bind(id, nextVer, JSON.stringify(doc), doc.editorName, doc.note ?? 'Scheduled update', scheduledAt, now)
      .run();
    return doc;
  }

  async rollbackHomeLayout(versionId: string, editorName: string): Promise<HomeLayoutDocument> {
    const row = await this.db
      .prepare('SELECT layout_json FROM home_layouts WHERE id = ?')
      .bind(versionId)
      .first<{ layout_json: string }>();
    if (!row) throw new Error('Revision not found');
    const doc = JSON.parse(row.layout_json) as HomeLayoutDocument;
    return this.saveDraftHomeLayout({
      ...doc,
      editorName,
      note: `Rolled back from v${doc.versionNumber}`,
    });
  }

  async getSiteSettings(): Promise<SiteSettings> {
    const row = await this.db
      .prepare('SELECT value_json FROM site_settings WHERE key = ?')
      .bind('site_settings')
      .first<{ value_json: string }>();
    const parsed = row ? (JSON.parse(row.value_json) as Partial<SiteSettings>) : {};
    const merged: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      ...parsed,
      maintenance: {
        ...getDefaultMaintenanceConfig(parsed.contactEmail || DEFAULT_SITE_SETTINGS.contactEmail),
        ...(parsed.maintenance || {}),
        history: Array.isArray(parsed.maintenance?.history) ? parsed.maintenance.history : [],
      },
      automatedEmail: parsed.automatedEmail || DEFAULT_SITE_SETTINGS.automatedEmail,
      footerQuickLinks: parsed.footerQuickLinks || DEFAULT_SITE_SETTINGS.footerQuickLinks,
      footerInfoLinks: parsed.footerInfoLinks || DEFAULT_SITE_SETTINGS.footerInfoLinks,
      adsConfig: mergeAdvertisementSettings(parsed.adsConfig),
      templateDesign: mergeTemplateDesign(parsed.templateDesign, parsed),
      templateDraft: mergeTemplateDesign(parsed.templateDraft || parsed.templateDesign, parsed),
      templateHistory: Array.isArray(parsed.templateHistory) ? parsed.templateHistory : [],
      integrations: Array.isArray(parsed.integrations) && parsed.integrations.length ? parsed.integrations : DEFAULT_SITE_SETTINGS.integrations,
    };

    const evaluated = evaluateMaintenanceState(merged);
    if (evaluated.changed) {
      const updated: SiteSettings = {
        ...merged,
        maintenanceMode: evaluated.maintenanceMode,
        maintenance: evaluated.config,
      };
      await this.updateSiteSettings(updated);
      return updated;
    }
    return merged;
  }

  async updateSiteSettings(settings: SiteSettings): Promise<SiteSettings> {
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at`
      )
      .bind('site_settings', JSON.stringify(settings), now)
      .run();
    return settings;
  }

  private mapArticleRow(r: Record<string, unknown>): ArticleRecord {
    let parsedMeta: ArticleMeta | undefined;
    if (r.meta_json) {
      try {
        parsedMeta = JSON.parse(String(r.meta_json)) as ArticleMeta;
      } catch {
        parsedMeta = undefined;
      }
    }
    return {
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      subtitle: r.subtitle ? String(r.subtitle) : undefined,
      excerpt: String(r.excerpt),
      bodyHtml: String(r.body_html),
      quoteText: r.quote_text ? String(r.quote_text) : undefined,
      quoteAuthor: r.quote_author ? String(r.quote_author) : undefined,
      category: String(r.category),
      tags: JSON.parse(String(r.tags_json || '[]')) as string[],
      coverImage: String(r.cover_image),
      coverCrop: String(r.cover_crop || 'center'),
      authorName: String(r.author_name),
      status: r.status as ArticleRecord['status'],
      workflowState: r.workflow_state === 'pending_review' ? 'pending_review' : null,
      featured: Boolean(r.featured),
      readingTime: String(r.reading_time),
      views: Number(r.views || 0),
      commentsEnabled: Boolean(r.comments_enabled),
      seoTitle: r.seo_title ? String(r.seo_title) : undefined,
      seoDescription: r.seo_description ? String(r.seo_description) : undefined,
      publishedAt: r.published_at ? String(r.published_at) : null,
      scheduledAt: r.scheduled_at ? String(r.scheduled_at) : null,
      meta: parsedMeta,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  async listArticles(opts?: { status?: string; category?: string; search?: string }): Promise<ArticleRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (opts?.status && opts.status !== 'all') {
      if (opts.status === 'pending_review') {
        clauses.push("workflow_state = 'pending_review'");
      } else {
        clauses.push('status = ?');
        params.push(opts.status);
      }
    }
    if (opts?.category && opts.category !== 'All') {
      clauses.push('LOWER(category) = LOWER(?)');
      params.push(opts.category);
    }
    if (opts?.search) {
      clauses.push('(LOWER(title) LIKE ? OR LOWER(excerpt) LIKE ? OR LOWER(category) LIKE ?)');
      const term = `%${opts.search.toLowerCase()}%`;
      params.push(term, term, term);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { results } = await this.db
      .prepare(`SELECT * FROM articles ${where} ORDER BY featured DESC, created_at DESC`)
      .bind(...params)
      .all<Record<string, unknown>>();
    return results.map((r) => this.mapArticleRow(r));
  }

  async getArticleBySlug(slug: string, includeUnpublished = false): Promise<ArticleRecord | null> {
    const sql = includeUnpublished
      ? 'SELECT * FROM articles WHERE slug = ?'
      : "SELECT * FROM articles WHERE slug = ? AND status = 'published'";
    const row = await this.db.prepare(sql).bind(slug).first<Record<string, unknown>>();
    return row ? this.mapArticleRow(row) : null;
  }

  async upsertArticle(a: ArticleRecord): Promise<ArticleRecord> {
    const now = new Date().toISOString();
    const safeStatus: ArticleRecord['status'] = a.status ?? 'draft';
    const workflowState = a.workflowState === 'pending_review' && safeStatus === 'draft' ? 'pending_review' : null;
    const record: ArticleRecord = { ...a, status: safeStatus, workflowState, updatedAt: now, createdAt: a.createdAt || now };
    await this.db
      .prepare(
        `INSERT INTO articles (id, slug, title, subtitle, excerpt, body_html, quote_text, quote_author, category, tags_json, cover_image, cover_crop, author_name, status, workflow_state, featured, reading_time, views, comments_enabled, seo_title, seo_description, published_at, scheduled_at, meta_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           slug=excluded.slug, title=excluded.title, subtitle=excluded.subtitle, excerpt=excluded.excerpt, body_html=excluded.body_html,
           quote_text=excluded.quote_text, quote_author=excluded.quote_author, category=excluded.category,
           tags_json=excluded.tags_json, cover_image=excluded.cover_image, cover_crop=excluded.cover_crop,
           author_name=excluded.author_name, status=excluded.status, workflow_state=excluded.workflow_state, featured=excluded.featured,
           reading_time=excluded.reading_time, comments_enabled=excluded.comments_enabled,
           seo_title=excluded.seo_title, seo_description=excluded.seo_description,
           published_at=excluded.published_at, scheduled_at=excluded.scheduled_at, meta_json=excluded.meta_json, updated_at=excluded.updated_at`
      )
      .bind(
        record.id,
        record.slug,
        record.title,
        record.subtitle ?? null,
        record.excerpt,
        record.bodyHtml,
        record.quoteText ?? null,
        record.quoteAuthor ?? null,
        record.category,
        JSON.stringify(record.tags || []),
        record.coverImage,
        record.coverCrop || 'center',
        record.authorName || 'Salikram Timalsina',
        record.status,
        record.workflowState ?? null,
        record.featured ? 1 : 0,
        record.readingTime || '5 min read',
        record.views || 0,
        record.commentsEnabled ? 1 : 0,
        record.seoTitle ?? null,
        record.seoDescription ?? null,
        record.publishedAt ?? null,
        record.scheduledAt ?? null,
        record.meta ? JSON.stringify(record.meta) : null,
        record.createdAt,
        record.updatedAt
      )
      .run();
    return record;
  }

  async deleteArticle(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM articles WHERE id = ?').bind(id).run();
  }

  async incrementArticleViews(slug: string): Promise<void> {
    await this.db.prepare('UPDATE articles SET views = views + 1 WHERE slug = ?').bind(slug).run();
  }

  async listPages(includeDrafts = false): Promise<PageRecord[]> {
    const sql = includeDrafts ? 'SELECT * FROM pages ORDER BY created_at ASC' : "SELECT * FROM pages WHERE status = 'published' ORDER BY created_at ASC";
    const { results } = await this.db.prepare(sql).all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      template: r.template as PageRecord['template'],
      status: r.status as PageRecord['status'],
      content: JSON.parse(String(r.content_json || '{}')) as Record<string, unknown>,
      seoTitle: r.seo_title ? String(r.seo_title) : undefined,
      seoDescription: r.seo_description ? String(r.seo_description) : undefined,
      showInSitemap: Boolean(r.show_in_sitemap),
      updatedAt: String(r.updated_at),
      createdAt: String(r.created_at),
    }));
  }

  async getPageBySlug(slug: string, includeDrafts = false): Promise<PageRecord | null> {
    const sql = includeDrafts ? 'SELECT * FROM pages WHERE slug = ?' : "SELECT * FROM pages WHERE slug = ? AND status = 'published'";
    const r = await this.db.prepare(sql).bind(slug).first<Record<string, unknown>>();
    if (!r) return null;
    return {
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      template: r.template as PageRecord['template'],
      status: r.status as PageRecord['status'],
      content: JSON.parse(String(r.content_json || '{}')) as Record<string, unknown>,
      seoTitle: r.seo_title ? String(r.seo_title) : undefined,
      seoDescription: r.seo_description ? String(r.seo_description) : undefined,
      showInSitemap: Boolean(r.show_in_sitemap),
      updatedAt: String(r.updated_at),
      createdAt: String(r.created_at),
    };
  }

  async upsertPage(p: PageRecord): Promise<PageRecord> {
    const now = new Date().toISOString();
    const record = { ...p, updatedAt: now };
    await this.db
      .prepare(
        `INSERT INTO pages (id, slug, title, template, status, content_json, seo_title, seo_description, show_in_sitemap, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           slug=excluded.slug, title=excluded.title, template=excluded.template, status=excluded.status,
           content_json=excluded.content_json, seo_title=excluded.seo_title, seo_description=excluded.seo_description,
           show_in_sitemap=excluded.show_in_sitemap, updated_at=excluded.updated_at`
      )
      .bind(
        record.id,
        record.slug,
        record.title,
        record.template,
        record.status,
        JSON.stringify(record.content || {}),
        record.seoTitle ?? null,
        record.seoDescription ?? null,
        record.showInSitemap ? 1 : 0,
        record.updatedAt,
        record.createdAt || now
      )
      .run();
    return record;
  }

  async deletePage(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM pages WHERE id = ?').bind(id).run();
  }

  async listVideos(includeDrafts = false): Promise<VideoRecord[]> {
    const sql = includeDrafts
      ? 'SELECT * FROM videos ORDER BY sort_order ASC, created_at DESC'
      : "SELECT * FROM videos WHERE status = 'published' ORDER BY sort_order ASC, created_at DESC";
    const { results } = await this.db.prepare(sql).all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      description: String(r.description),
      category: String(r.category),
      duration: String(r.duration),
      thumbnailUrl: String(r.thumbnail_url),
      sourceType: r.source_type as VideoRecord['sourceType'],
      sourceUrl: String(r.source_url),
      views: Number(r.views || 0),
      status: r.status as VideoRecord['status'],
      sortOrder: Number(r.sort_order || 0),
      publishedAt: String(r.published_at),
      createdAt: String(r.created_at),
    }));
  }

  async getVideoBySlug(slug: string, includeDrafts = false): Promise<VideoRecord | null> {
    const sql = includeDrafts ? 'SELECT * FROM videos WHERE slug = ?' : "SELECT * FROM videos WHERE slug = ? AND status = 'published'";
    const r = await this.db.prepare(sql).bind(slug).first<Record<string, unknown>>();
    if (!r) return null;
    return {
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      description: String(r.description),
      category: String(r.category),
      duration: String(r.duration),
      thumbnailUrl: String(r.thumbnail_url),
      sourceType: r.source_type as VideoRecord['sourceType'],
      sourceUrl: String(r.source_url),
      views: Number(r.views || 0),
      status: r.status as VideoRecord['status'],
      sortOrder: Number(r.sort_order || 0),
      publishedAt: String(r.published_at),
      createdAt: String(r.created_at),
    };
  }

  async upsertVideo(v: VideoRecord): Promise<VideoRecord> {
    await this.db
      .prepare(
        `INSERT INTO videos (id, slug, title, description, category, duration, thumbnail_url, source_type, source_url, views, status, sort_order, published_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           slug=excluded.slug, title=excluded.title, description=excluded.description, category=excluded.category,
           duration=excluded.duration, thumbnail_url=excluded.thumbnail_url, source_type=excluded.source_type,
           source_url=excluded.source_url, status=excluded.status, sort_order=excluded.sort_order, published_at=excluded.published_at`
      )
      .bind(
        v.id,
        v.slug,
        v.title,
        v.description,
        v.category,
        v.duration,
        v.thumbnailUrl,
        v.sourceType,
        v.sourceUrl,
        v.views || 0,
        v.status,
        v.sortOrder || 0,
        v.publishedAt,
        v.createdAt
      )
      .run();
    return v;
  }

  async deleteVideo(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM videos WHERE id = ?').bind(id).run();
  }

  async listGalleryAlbums(includeDrafts = false): Promise<GalleryAlbumRecord[]> {
    const sql = includeDrafts
      ? 'SELECT * FROM gallery_albums ORDER BY created_at DESC'
      : "SELECT * FROM gallery_albums WHERE status = 'published' ORDER BY created_at DESC";
    const { results } = await this.db.prepare(sql).all<Record<string, unknown>>();
    const { results: photoRows } = await this.db
      .prepare('SELECT * FROM gallery_photos ORDER BY sort_order ASC, created_at ASC')
      .all<Record<string, unknown>>();

    const byAlbum = new Map<string, GalleryPhotoRecord[]>();
    for (const p of photoRows) {
      const albId = String(p.album_id);
      const list = byAlbum.get(albId) || [];
      list.push({
        id: String(p.id),
        albumId: albId,
        title: String(p.title),
        caption: p.caption ? String(p.caption) : undefined,
        altText: String(p.alt_text),
        imageUrl: String(p.image_url),
        cropMode: String(p.crop_mode || 'cover'),
        sortOrder: Number(p.sort_order || 0),
        createdAt: String(p.created_at),
      });
      byAlbum.set(albId, list);
    }

    return results.map((r) => {
      const photos = byAlbum.get(String(r.id)) || [];
      return {
        id: String(r.id),
        slug: String(r.slug),
        title: String(r.title),
        description: String(r.description),
        category: String(r.category),
        coverImage: String(r.cover_image),
        status: r.status as GalleryAlbumRecord['status'],
        publishedAt: String(r.published_at),
        createdAt: String(r.created_at),
        photos,
        photoCount: photos.length,
      };
    });
  }

  async getGalleryAlbumBySlug(slug: string, includeDrafts = false): Promise<GalleryAlbumRecord | null> {
    const list = await this.listGalleryAlbums(includeDrafts);
    return list.find((a) => a.slug === slug) ?? null;
  }

  async upsertGalleryAlbum(al: GalleryAlbumRecord): Promise<GalleryAlbumRecord> {
    await this.db
      .prepare(
        `INSERT INTO gallery_albums (id, slug, title, description, category, cover_image, status, published_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           slug=excluded.slug, title=excluded.title, description=excluded.description,
           category=excluded.category, cover_image=excluded.cover_image, status=excluded.status`
      )
      .bind(al.id, al.slug, al.title, al.description, al.category, al.coverImage, al.status, al.publishedAt, al.createdAt)
      .run();
    return al;
  }

  async deleteGalleryAlbum(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM gallery_albums WHERE id = ?').bind(id).run();
  }

  async upsertGalleryPhoto(ph: GalleryPhotoRecord): Promise<GalleryPhotoRecord> {
    await this.db
      .prepare(
        `INSERT INTO gallery_photos (id, album_id, title, caption, alt_text, image_url, crop_mode, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title=excluded.title, caption=excluded.caption, alt_text=excluded.alt_text,
           image_url=excluded.image_url, crop_mode=excluded.crop_mode, sort_order=excluded.sort_order`
      )
      .bind(ph.id, ph.albumId, ph.title, ph.caption ?? null, ph.altText, ph.imageUrl, ph.cropMode, ph.sortOrder, ph.createdAt)
      .run();
    return ph;
  }

  async deleteGalleryPhoto(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM gallery_photos WHERE id = ?').bind(id).run();
  }

  private mapDocRow(r: Record<string, unknown>): DocumentRecord {
    const meta = extractDocumentMeta(r.meta_json);
    return normalizeDocumentRecord({
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title),
      fileName: String(r.file_name),
      fileType: r.file_type as DocumentRecord['fileType'],
      fileSize: String(r.file_size),
      fileUrl: String(r.file_url),
      description: String(r.description),
      category: String(r.category),
      downloads: Number(r.downloads || 0),
      allowPreview: Boolean(r.allow_preview),
      allowDownload: Boolean(r.allow_download),
      version: String(r.version),
      status: r.status as DocumentRecord['status'],
      publishedAt: String(r.published_at),
      createdAt: String(r.created_at),
      ...meta,
    });
  }

  async listDocuments(includeDrafts = false): Promise<DocumentRecord[]> {
    const sql = includeDrafts
      ? 'SELECT * FROM documents ORDER BY created_at DESC'
      : "SELECT * FROM documents WHERE status = 'published' ORDER BY created_at DESC";
    const { results } = await this.db.prepare(sql).all<Record<string, unknown>>();
    return results.map((r) => this.mapDocRow(r));
  }

  async getDocumentBySlug(slug: string, includeDrafts = false): Promise<DocumentRecord | null> {
    const sql = includeDrafts ? 'SELECT * FROM documents WHERE slug = ?' : "SELECT * FROM documents WHERE slug = ? AND status = 'published'";
    const r = await this.db.prepare(sql).bind(slug).first<Record<string, unknown>>();
    return r ? this.mapDocRow(r) : null;
  }

  async upsertDocument(d: DocumentRecord): Promise<DocumentRecord> {
    const normalized = normalizeDocumentRecord(d);
    const metaJson = serializeDocumentMeta(normalized);
    try {
      await this.db
        .prepare(
          `INSERT INTO documents (id, slug, title, file_name, file_type, file_size, file_url, description, category, downloads, allow_preview, allow_download, version, status, published_at, created_at, meta_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             slug=excluded.slug, title=excluded.title, file_name=excluded.file_name, file_type=excluded.file_type,
             file_size=excluded.file_size, file_url=excluded.file_url, description=excluded.description,
             category=excluded.category, allow_preview=excluded.allow_preview, allow_download=excluded.allow_download,
             version=excluded.version, status=excluded.status, published_at=excluded.published_at, meta_json=excluded.meta_json`
        )
        .bind(
          normalized.id,
          normalized.slug,
          normalized.title,
          normalized.fileName,
          normalized.fileType,
          normalized.fileSize,
          normalized.fileUrl,
          normalized.description,
          normalized.category,
          normalized.downloads,
          normalized.allowPreview ? 1 : 0,
          normalized.allowDownload ? 1 : 0,
          normalized.version,
          normalized.status,
          normalized.publishedAt,
          normalized.createdAt,
          metaJson
        )
        .run();
    } catch {
      await this.db
        .prepare(
          `INSERT INTO documents (id, slug, title, file_name, file_type, file_size, file_url, description, category, downloads, allow_preview, allow_download, version, status, published_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             slug=excluded.slug, title=excluded.title, file_name=excluded.file_name, file_type=excluded.file_type,
             file_size=excluded.file_size, file_url=excluded.file_url, description=excluded.description,
             category=excluded.category, allow_preview=excluded.allow_preview, allow_download=excluded.allow_download,
             version=excluded.version, status=excluded.status`
        )
        .bind(
          normalized.id,
          normalized.slug,
          normalized.title,
          normalized.fileName,
          normalized.fileType,
          normalized.fileSize,
          normalized.fileUrl,
          normalized.description,
          normalized.category,
          normalized.downloads,
          normalized.allowPreview ? 1 : 0,
          normalized.allowDownload ? 1 : 0,
          normalized.version,
          normalized.status,
          normalized.publishedAt,
          normalized.createdAt
        )
        .run();
    }
    return normalized;
  }

  async deleteDocument(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM documents WHERE id = ?').bind(id).run();
  }

  async incrementDocumentDownloads(slug: string, fileId?: string): Promise<void> {
    await this.db.prepare('UPDATE documents SET downloads = downloads + 1 WHERE slug = ?').bind(slug).run();
    if (fileId && fileId !== 'primary') {
      try {
        const existing = await this.getDocumentBySlug(slug, true);
        if (existing?.files?.length) {
          const updatedFiles = existing.files.map((f) =>
            f.id === fileId ? { ...f, downloads: Number(f.downloads || 0) + 1 } : f
          );
          const metaJson = serializeDocumentMeta({ ...existing, files: updatedFiles });
          await this.db.prepare('UPDATE documents SET meta_json = ? WHERE slug = ?').bind(metaJson, slug).run();
        }
      } catch {
        // Ignore if meta_json column has not yet been applied
      }
    }
  }

  async listMedia(): Promise<MediaAssetRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM media_assets ORDER BY created_at DESC')
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      folder: String(r.folder),
      fileName: String(r.file_name),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes),
      url: String(r.url),
      altText: r.alt_text ? String(r.alt_text) : undefined,
      caption: r.caption ? String(r.caption) : undefined,
      width: r.width ? Number(r.width) : undefined,
      height: r.height ? Number(r.height) : undefined,
      createdAt: String(r.created_at),
    }));
  }

  async upsertMedia(m: MediaAssetRecord): Promise<MediaAssetRecord> {
    await this.db
      .prepare(
        `INSERT INTO media_assets (id, folder, file_name, mime_type, size_bytes, url, alt_text, caption, width, height, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           folder=excluded.folder, file_name=excluded.file_name, mime_type=excluded.mime_type,
           size_bytes=excluded.size_bytes, alt_text=excluded.alt_text, caption=excluded.caption, url=excluded.url`
      )
      .bind(m.id, m.folder, m.fileName, m.mimeType, m.sizeBytes, m.url, m.altText ?? null, m.caption ?? null, m.width ?? null, m.height ?? null, m.createdAt)
      .run();
    return m;
  }

  async deleteMedia(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM media_assets WHERE id = ?').bind(id).run();
  }

  async findMediaUsage(url: string): Promise<{ entityType: string; id: string; title: string }[]> {
    const refs: { entityType: string; id: string; title: string }[] = [];
    if (!url) return refs;
    const [articles, albums, videos, pages, adSlots, home] = await Promise.all([
      this.listArticles(),
      this.listGalleryAlbums(true),
      this.listVideos(true),
      this.listPages(true),
      this.listAdSlots(),
      this.getDraftHomeLayout(),
    ]);
    for (const a of articles) {
      if (a.coverImage === url || a.bodyHtml.includes(url)) refs.push({ entityType: 'Article', id: a.id, title: a.title });
    }
    for (const al of albums) {
      if (al.coverImage === url || al.photos?.some((p) => p.imageUrl === url)) refs.push({ entityType: 'Gallery Album', id: al.id, title: al.title });
    }
    for (const v of videos) {
      if (v.thumbnailUrl === url || v.sourceUrl === url) refs.push({ entityType: 'Video', id: v.id, title: v.title });
    }
    for (const p of pages) {
      if (JSON.stringify(p.content || {}).includes(url)) refs.push({ entityType: 'Page', id: p.id, title: p.title });
    }
    for (const ad of adSlots) {
      if (ad.customImageUrl === url) refs.push({ entityType: 'Ad Slot', id: ad.id, title: ad.name });
    }
    for (const blk of home.blocks) {
      if (JSON.stringify(blk.content || {}).includes(url)) refs.push({ entityType: 'Home Section', id: blk.id, title: blk.label });
    }
    return refs;
  }

  async listComments(targetSlug?: string, onlyApproved = false): Promise<CommentRecord[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (targetSlug) {
      clauses.push('target_slug = ?');
      params.push(targetSlug);
    }
    if (onlyApproved) {
      clauses.push("status = 'approved'");
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const { results } = await this.db
      .prepare(`SELECT * FROM comments ${where} ORDER BY rowid DESC`)
      .bind(...params)
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      targetType: String(r.target_type),
      targetSlug: String(r.target_slug),
      targetTitle: String(r.target_title),
      authorName: String(r.author_name),
      authorEmail: r.author_email ? String(r.author_email) : undefined,
      content: String(r.content),
      replyText: r.reply_text ? String(r.reply_text) : undefined,
      status: r.status as CommentRecord['status'],
      createdAt: String(r.created_at),
    }));
  }

  async createComment(c: CommentRecord): Promise<CommentRecord> {
    await this.db
      .prepare('INSERT INTO comments (id, target_type, target_slug, target_title, author_name, author_email, content, reply_text, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(c.id, c.targetType, c.targetSlug, c.targetTitle, c.authorName, c.authorEmail ?? null, c.content, c.replyText ?? null, c.status, c.createdAt)
      .run();
    return c;
  }

  async updateComment(id: string, patch: Partial<CommentRecord>): Promise<CommentRecord | null> {
    const existing = await this.db.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first<Record<string, unknown>>();
    if (!existing) return null;
    const status = patch.status ?? String(existing.status);
    const replyText = patch.replyText !== undefined ? patch.replyText : (existing.reply_text ? String(existing.reply_text) : null);
    await this.db.prepare('UPDATE comments SET status = ?, reply_text = ? WHERE id = ?').bind(status, replyText, id).run();
    const list = await this.listComments();
    return list.find((c) => c.id === id) ?? null;
  }

  async deleteComment(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM comments WHERE id = ?').bind(id).run();
  }

  async listMessages(): Promise<MessageRecord[]> {
    const { results } = await this.db.prepare('SELECT * FROM messages ORDER BY rowid DESC').all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      senderName: String(r.sender_name),
      senderEmail: String(r.sender_email),
      subject: String(r.subject),
      category: String(r.category),
      body: String(r.body),
      status: r.status as MessageRecord['status'],
      deliveryStatus: String(r.delivery_status),
      replyBody: r.reply_body ? String(r.reply_body) : undefined,
      createdAt: String(r.created_at),
    }));
  }

  async createMessage(m: MessageRecord): Promise<MessageRecord> {
    await this.db
      .prepare('INSERT INTO messages (id, sender_name, sender_email, subject, category, body, status, delivery_status, reply_body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(m.id, m.senderName, m.senderEmail, m.subject, m.category, m.body, m.status, m.deliveryStatus, m.replyBody ?? null, m.createdAt)
      .run();
    return m;
  }

  async updateMessage(id: string, patch: Partial<MessageRecord>): Promise<MessageRecord | null> {
    const existing = await this.db.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first<Record<string, unknown>>();
    if (!existing) return null;
    await this.db
      .prepare('UPDATE messages SET status = ?, delivery_status = ?, reply_body = ? WHERE id = ?')
      .bind(
        patch.status ?? String(existing.status),
        patch.deliveryStatus ?? String(existing.delivery_status),
        patch.replyBody !== undefined ? patch.replyBody : (existing.reply_body ? String(existing.reply_body) : null),
        id
      )
      .run();
    const all = await this.listMessages();
    return all.find((x) => x.id === id) ?? null;
  }

  async deleteMessage(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM messages WHERE id = ?').bind(id).run();
  }

  async listSubscribers(): Promise<SubscriberRecord[]> {
    const { results } = await this.db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      email: String(r.email),
      name: r.name ? String(r.name) : undefined,
      groupName: String(r.group_name),
      status: r.status as SubscriberRecord['status'],
      consentAt: String(r.consent_at),
      createdAt: String(r.created_at),
    }));
  }

  async subscribeNewsletter(email: string, name?: string, groupName = 'General'): Promise<{ status: 'created' | 'duplicate'; subscriber: SubscriberRecord }> {
    const normalized = email.trim().toLowerCase();
    const existing = await this.db
      .prepare('SELECT * FROM newsletter_subscribers WHERE LOWER(email) = ?')
      .bind(normalized)
      .first<Record<string, unknown>>();
    if (existing) {
      return {
        status: 'duplicate',
        subscriber: {
          id: String(existing.id),
          email: String(existing.email),
          name: existing.name ? String(existing.name) : undefined,
          groupName: String(existing.group_name),
          status: existing.status as SubscriberRecord['status'],
          consentAt: String(existing.consent_at),
          createdAt: String(existing.created_at),
        },
      };
    }
    const now = new Date().toISOString();
    const sub: SubscriberRecord = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      email: normalized,
      name,
      groupName,
      status: 'verified',
      consentAt: now,
      createdAt: now,
    };
    await this.db
      .prepare('INSERT INTO newsletter_subscribers (id, email, name, group_name, status, consent_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(sub.id, sub.email, sub.name ?? null, sub.groupName, sub.status, sub.consentAt, sub.createdAt)
      .run();
    return { status: 'created', subscriber: sub };
  }

  async unsubscribeNewsletter(email: string): Promise<boolean> {
    const normalized = email.trim().toLowerCase();
    const res = await this.db
      .prepare("UPDATE newsletter_subscribers SET status = 'unsubscribed' WHERE LOWER(email) = ?")
      .bind(normalized)
      .run();
    return Number(res.meta?.changes || 0) > 0;
  }

  async updateSubscriber(id: string, patch: Partial<SubscriberRecord>): Promise<void> {
    if (patch.status) {
      await this.db.prepare('UPDATE newsletter_subscribers SET status = ? WHERE id = ?').bind(patch.status, id).run();
    }
  }

  async deleteSubscriber(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').bind(id).run();
  }

  async listNewsletterCampaigns(): Promise<NewsletterCampaignRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM newsletter_campaigns ORDER BY updated_at DESC')
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      subject: String(r.subject),
      groupName: String(r.group_name),
      bodyHtml: String(r.body_html),
      status: (r.status === 'sent' ? 'sent' : 'draft') as 'draft' | 'sent',
      recipientCount: Number(r.recipient_count || 0),
      sentAt: r.sent_at ? String(r.sent_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  async upsertNewsletterCampaign(c: NewsletterCampaignRecord): Promise<NewsletterCampaignRecord> {
    const now = new Date().toISOString();
    const next = { ...c, updatedAt: now };
    await this.db
      .prepare(
        `INSERT INTO newsletter_campaigns (id, subject, group_name, body_html, status, recipient_count, sent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           subject=excluded.subject, group_name=excluded.group_name, body_html=excluded.body_html,
           status=excluded.status, recipient_count=excluded.recipient_count, sent_at=excluded.sent_at, updated_at=excluded.updated_at`
      )
      .bind(next.id, next.subject, next.groupName, next.bodyHtml, next.status, next.recipientCount, next.sentAt ?? null, next.createdAt || now, next.updatedAt)
      .run();
    return next;
  }

  async deleteNewsletterCampaign(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM newsletter_campaigns WHERE id = ?').bind(id).run();
  }

  async listAnnouncements(onlyActive = false): Promise<AnnouncementRecord[]> {
    const sql = onlyActive
      ? 'SELECT * FROM announcements WHERE active = 1 ORDER BY pinned DESC, priority ASC'
      : 'SELECT * FROM announcements ORDER BY pinned DESC, priority ASC';
    const { results } = await this.db.prepare(sql).all<Record<string, unknown>>();
    const mapped = results.map((r) => ({
      id: String(r.id),
      text: String(r.text),
      label: String(r.label),
      href: String(r.href),
      pinned: Boolean(r.pinned),
      priority: Number(r.priority),
      active: Boolean(r.active),
      startsAt: r.starts_at ? String(r.starts_at) : null,
      endsAt: r.ends_at ? String(r.ends_at) : null,
      createdAt: String(r.created_at),
    }));
    return onlyActive ? mapped.filter((a) => isAnnouncementVisibleNow(a)) : mapped;
  }

  async upsertAnnouncement(a: AnnouncementRecord): Promise<AnnouncementRecord> {
    await this.db
      .prepare(
        `INSERT INTO announcements (id, text, label, href, pinned, priority, active, starts_at, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           text=excluded.text, label=excluded.label, href=excluded.href, pinned=excluded.pinned,
           priority=excluded.priority, active=excluded.active, starts_at=excluded.starts_at, ends_at=excluded.ends_at`
      )
      .bind(a.id, a.text, a.label, a.href, a.pinned ? 1 : 0, a.priority, a.active ? 1 : 0, a.startsAt ?? null, a.endsAt ?? null, a.createdAt)
      .run();
    return a;
  }

  async deleteAnnouncement(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
  }

  async listAdSlots(): Promise<AdSlotRecord[]> {
    const { results } = await this.db.prepare('SELECT * FROM ad_slots ORDER BY id ASC').all<Record<string, unknown>>();
    return results.map((r) => {
      let extra: Partial<AdSlotRecord> = {};
      try {
        if (r.extra_json) extra = JSON.parse(String(r.extra_json)) as Partial<AdSlotRecord>;
      } catch {
        extra = {};
      }
      return {
        id: String(r.id),
        slotKey: String(r.slot_key),
        name: String(r.name),
        recommendedSize: String(r.recommended_size),
        enabled: Boolean(r.enabled),
        mode: r.mode as AdSlotRecord['mode'],
        provider: extra.provider,
        customImageUrl: r.custom_image_url ? String(r.custom_image_url) : undefined,
        customLinkUrl: r.custom_link_url ? String(r.custom_link_url) : undefined,
        customLabel: r.custom_label ? String(r.custom_label) : undefined,
        startDate: extra.startDate ?? null,
        expiryDate: extra.expiryDate ?? null,
        alignment: extra.alignment || 'center',
        backgroundColor: extra.backgroundColor,
        spacingY: extra.spacingY,
        impressions: Number(r.impressions || 0),
        clicks: Number(r.clicks || 0),
        devices: JSON.parse(String(r.devices_json || '["desktop","tablet","mobile"]')) as string[],
        updatedAt: String(r.updated_at),
      };
    });
  }

  async upsertAdSlot(ad: AdSlotRecord): Promise<AdSlotRecord> {
    const now = new Date().toISOString();
    const updated = { ...ad, updatedAt: now };
    const extraJson = JSON.stringify({
      provider: updated.provider || undefined,
      startDate: updated.startDate || null,
      expiryDate: updated.expiryDate || null,
      alignment: updated.alignment || 'center',
      backgroundColor: updated.backgroundColor || undefined,
      spacingY: updated.spacingY || undefined,
    });
    await this.db
      .prepare(
        `INSERT INTO ad_slots (id, slot_key, name, recommended_size, enabled, mode, custom_image_url, custom_link_url, custom_label, impressions, clicks, devices_json, extra_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name, recommended_size=excluded.recommended_size,
           enabled=excluded.enabled, mode=excluded.mode, custom_image_url=excluded.custom_image_url,
           custom_link_url=excluded.custom_link_url, custom_label=excluded.custom_label,
           devices_json=excluded.devices_json, extra_json=excluded.extra_json, updated_at=excluded.updated_at`
      )
      .bind(
        updated.id,
        updated.slotKey,
        updated.name,
        updated.recommendedSize,
        updated.enabled ? 1 : 0,
        updated.mode,
        updated.customImageUrl ?? null,
        updated.customLinkUrl ?? null,
        updated.customLabel ?? null,
        updated.impressions,
        updated.clicks,
        JSON.stringify(updated.devices),
        extraJson,
        updated.updatedAt
      )
      .run();
    return updated;
  }

  async recordAdEvent(slotKey: string, eventType: 'impression' | 'click', reqPath: string, deviceType: string): Promise<void> {
    const id = `adev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    await this.db
      .prepare('INSERT INTO ad_events (id, slot_key, event_type, path, device_type, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, slotKey, eventType, reqPath.slice(0, 240), deviceType, now)
      .run();
    if (eventType === 'impression') {
      await this.db.prepare('UPDATE ad_slots SET impressions = impressions + 1 WHERE slot_key = ?').bind(slotKey).run();
    } else if (eventType === 'click') {
      await this.db.prepare('UPDATE ad_slots SET clicks = clicks + 1 WHERE slot_key = ?').bind(slotKey).run();
    }
  }

  async recordAnalyticsEvent(input: AnalyticsTrackInput): Promise<void> {
    const id = `ana-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO analytics_events (id, event_type, path, entity_type, entity_slug, visitor_hash, referrer_source, device_type, duration_seconds, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        input.eventType || 'pageview',
        input.path.slice(0, 260),
        input.entityType ?? null,
        input.entitySlug ?? null,
        input.visitorHash.slice(0, 64),
        input.referrerSource || 'Direct',
        input.deviceType || 'Desktop',
        Math.max(0, Math.min(3600, Math.round(input.durationSeconds || 0))),
        now
      )
      .run();
  }

  async getAnalyticsSummary(range?: AnalyticsDateRangeQuery): Promise<{
    analytics: AdminOverviewData['analytics'];
    earnings: AdminOverviewData['earnings'];
  }> {
    const { results: evRows } = await this.db
      .prepare('SELECT * FROM analytics_events ORDER BY created_at DESC LIMIT 5000')
      .all<Record<string, unknown>>();
    const events: AnalyticsEventRow[] = evRows.map((r) => ({
      id: String(r.id),
      eventType: String(r.event_type),
      path: String(r.path),
      entityType: r.entity_type ? String(r.entity_type) : null,
      entitySlug: r.entity_slug ? String(r.entity_slug) : null,
      visitorHash: String(r.visitor_hash),
      referrerSource: String(r.referrer_source || 'Direct'),
      deviceType: String(r.device_type || 'Desktop'),
      durationSeconds: Number(r.duration_seconds || 0),
      createdAt: String(r.created_at),
    }));

    const { results: adEvRows } = await this.db
      .prepare('SELECT * FROM ad_events ORDER BY created_at DESC LIMIT 3000')
      .all<Record<string, unknown>>();
    const adEvents: AdEventRow[] = adEvRows.map((r) => ({
      id: String(r.id),
      slotKey: String(r.slot_key),
      eventType: (r.event_type === 'click' ? 'click' : 'impression') as 'impression' | 'click',
      path: String(r.path),
      deviceType: String(r.device_type || 'Desktop'),
      createdAt: String(r.created_at),
    }));

    const [adSlots, articles] = await Promise.all([this.listAdSlots(), this.listArticles()]);
    return aggregateRealAnalytics(events, adSlots, articles, adEvents, Date.now(), range);
  }

  async listUsers(): Promise<UserRecord[]> {
    const { results } = await this.db.prepare('SELECT * FROM users ORDER BY created_at ASC').all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      email: String(r.email),
      name: String(r.name),
      role: r.role as UserRecord['role'],
      permissions: JSON.parse(String(r.permissions_json || '[]')) as string[],
      mfaEnabled: Boolean(r.mfa_enabled),
      status: r.status as UserRecord['status'],
      lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  async getUserByEmail(email: string): Promise<(UserRecord & { passwordHash?: string | null }) | null> {
    const r = await this.db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .bind(email)
      .first<Record<string, unknown>>();
    if (!r) return null;
    return {
      id: String(r.id),
      email: String(r.email),
      name: String(r.name),
      role: r.role as UserRecord['role'],
      permissions: JSON.parse(String(r.permissions_json || '[]')) as string[],
      passwordHash: r.password_hash ? String(r.password_hash) : null,
      mfaEnabled: Boolean(r.mfa_enabled),
      status: r.status as UserRecord['status'],
      lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
      createdAt: String(r.created_at),
    };
  }

  async upsertUser(u: UserRecord & { passwordHash?: string | null }): Promise<UserRecord> {
    const existing = await this.db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .bind(u.id)
      .first<{ password_hash?: string | null }>();
    const pwHash = u.passwordHash !== undefined ? u.passwordHash : (existing?.password_hash ?? null);
    await this.db
      .prepare(
        `INSERT INTO users (id, email, name, role, permissions_json, password_hash, mfa_enabled, status, last_login_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           email=excluded.email, name=excluded.name, role=excluded.role, permissions_json=excluded.permissions_json,
           password_hash=excluded.password_hash, mfa_enabled=excluded.mfa_enabled, status=excluded.status,
           last_login_at=excluded.last_login_at`
      )
      .bind(u.id, u.email, u.name, u.role, JSON.stringify(u.permissions), pwHash, u.mfaEnabled ? 1 : 0, u.status, u.lastLoginAt, u.createdAt)
      .run();
    const { passwordHash: _ignored, ...safeUser } = u;
    return safeUser;
  }

  async hasAnyAdminPassword(): Promise<boolean> {
    const row = await this.db
      .prepare("SELECT COUNT(*) as c FROM users WHERE password_hash IS NOT NULL AND status = 'active'")
      .first<{ c: number }>();
    return (row?.c ?? 0) > 0;
  }

  async listRedirects(): Promise<RedirectRecord[]> {
    const { results } = await this.db.prepare('SELECT * FROM redirects ORDER BY created_at DESC').all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      fromPath: String(r.from_path),
      toPath: String(r.to_path),
      statusCode: Number(r.status_code) as 301 | 302,
      active: Boolean(r.active),
      createdAt: String(r.created_at),
    }));
  }

  async upsertRedirect(r: RedirectRecord): Promise<RedirectRecord> {
    await this.db
      .prepare(
        `INSERT INTO redirects (id, from_path, to_path, status_code, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET from_path=excluded.from_path, to_path=excluded.to_path, status_code=excluded.status_code, active=excluded.active`
      )
      .bind(r.id, r.fromPath, r.toPath, r.statusCode, r.active ? 1 : 0, r.createdAt)
      .run();
    return r;
  }

  async deleteRedirect(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM redirects WHERE id = ?').bind(id).run();
  }

  async listAuditLogs(limit = 40): Promise<AuditLogRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM audit_logs ORDER BY rowid DESC LIMIT ?')
      .bind(limit)
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      actorEmail: String(r.actor_email),
      actorName: String(r.actor_name),
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: r.entity_id ? String(r.entity_id) : undefined,
      summary: String(r.summary),
      iconType: String(r.icon_type),
      createdAt: String(r.created_at),
    }));
  }

  async appendAuditLog(log: AuditLogRecord): Promise<void> {
    await this.db
      .prepare('INSERT INTO audit_logs (id, actor_email, actor_name, action, entity_type, entity_id, summary, icon_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(log.id, log.actorEmail, log.actorName, log.action, log.entityType, log.entityId ?? null, log.summary, log.iconType, log.createdAt)
      .run();
  }

  async publishDueScheduledItems(nowIso: string): Promise<{ articlesPublished: number; homePublished: boolean }> {
    const nowMs = Date.parse(nowIso);
    const { results: dueArticles } = await this.db
      .prepare("SELECT id, scheduled_at FROM articles WHERE status = 'scheduled' AND scheduled_at IS NOT NULL")
      .all<{ id: string; scheduled_at: string }>();

    let unapprovedSampleIds = new Set<string>();
    if (dueArticles.length > 0) {
      try {
        const { results: pendingRows } = await this.db
          .prepare("SELECT entity_id FROM home_import_items WHERE entity_type = 'articles' AND intended_status = 'scheduled' AND rolled_back = 0")
          .all<{ entity_id: string }>();
        unapprovedSampleIds = new Set(pendingRows.map((r) => String(r.entity_id)));
      } catch {
        unapprovedSampleIds = new Set();
      }
    }

    const toPublishIds: string[] = [];
    for (const a of dueArticles) {
      if (unapprovedSampleIds.has(a.id)) continue;
      if (Date.parse(a.scheduled_at) <= nowMs) {
        toPublishIds.push(a.id);
      }
    }

    let articlesPublished = 0;
    if (toPublishIds.length > 0) {
      const displayDate = new Date(nowMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Kathmandu' });
      for (const batch of chunkArray(toPublishIds, 50)) {
        const placeholders = batch.map(() => '?').join(', ');
        await this.db
          .prepare(`UPDATE articles SET status = 'published', published_at = ?, updated_at = ? WHERE id IN (${placeholders})`)
          .bind(displayDate, nowIso, ...batch)
          .run();
      }
      articlesPublished = toPublishIds.length;
    }

    let homePublished = false;
    const { results: dueHome } = await this.db
      .prepare("SELECT id, scheduled_at, layout_json FROM home_layouts WHERE status = 'scheduled' AND scheduled_at IS NOT NULL ORDER BY scheduled_at ASC")
      .all<{ id: string; scheduled_at: string; layout_json: string }>();
    for (const h of dueHome) {
      if (Date.parse(h.scheduled_at) <= nowMs) {
        const doc = JSON.parse(h.layout_json) as HomeLayoutDocument;
        doc.status = 'published';
        doc.publishedAt = nowIso;
        await this.db.prepare("UPDATE home_layouts SET status = 'archived' WHERE status = 'published'").run();
        await this.db
          .prepare("UPDATE home_layouts SET status = 'published', published_at = ?, layout_json = ? WHERE id = ?")
          .bind(nowIso, JSON.stringify(doc), h.id)
          .run();
        homePublished = true;
      }
    }

    // Also advance due maintenance transitions when scheduled trigger runs
    await this.getSiteSettings();
    return { articlesPublished, homePublished };
  }

  async bulkArticlesAction(ids: string[], action: 'published' | 'draft' | 'archived' | 'trashed' | 'delete'): Promise<number> {
    if (!ids.length) return 0;
    const now = new Date().toISOString();
    let affected = 0;
    for (const id of ids) {
      if (action === 'delete') {
        const res = await this.db.prepare('DELETE FROM articles WHERE id = ?').bind(id).run();
        affected += Number(res.meta?.changes || 1);
      } else {
        const res = await this.db.prepare('UPDATE articles SET status = ?, updated_at = ? WHERE id = ?').bind(action, now, id).run();
        affected += Number(res.meta?.changes || 1);
      }
    }
    return affected;
  }

  async searchAdminRecords(q: string): Promise<Array<{ id: string; type: string; title: string; subtitle: string; module: string }>> {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    const results: Array<{ id: string; type: string; title: string; subtitle: string; module: string }> = [];
    const [articles, pages, videos, albums, docs, announcements] = await Promise.all([
      this.listArticles(),
      this.listPages(true),
      this.listVideos(true),
      this.listGalleryAlbums(true),
      this.listDocuments(true),
      this.listAnnouncements(false),
    ]);
    for (const a of articles) {
      if (`${a.title} ${a.category} ${a.slug}`.toLowerCase().includes(term)) results.push({ id: a.id, type: 'Article', title: a.title, subtitle: `${a.category} · ${a.status}`, module: 'articles' });
    }
    for (const p of pages) {
      if (`${p.title} ${p.slug}`.toLowerCase().includes(term)) results.push({ id: p.id, type: 'Page', title: p.title, subtitle: `/${p.slug} · ${p.status}`, module: 'pages' });
    }
    for (const v of videos) {
      if (`${v.title} ${v.category}`.toLowerCase().includes(term)) results.push({ id: v.id, type: 'Video', title: v.title, subtitle: `${v.category} · ${v.duration}`, module: 'videos' });
    }
    for (const al of albums) {
      if (`${al.title} ${al.category}`.toLowerCase().includes(term)) results.push({ id: al.id, type: 'Gallery', title: al.title, subtitle: `${al.photoCount || 0} photos`, module: 'gallery' });
    }
    for (const d of docs) {
      if (`${d.title} ${d.fileType} ${d.category}`.toLowerCase().includes(term)) results.push({ id: d.id, type: 'Document', title: d.title, subtitle: `${d.fileType} · ${d.fileSize}`, module: 'documents' });
    }
    for (const an of announcements) {
      if (`${an.label} ${an.text}`.toLowerCase().includes(term)) results.push({ id: an.id, type: 'Update', title: an.text, subtitle: an.label, module: 'announcements' });
    }
    return results.slice(0, 12);
  }

  async exportBackupSnapshot(scope: 'database' | 'full' = 'database'): Promise<Record<string, unknown>> {
    const [
      settingsRow,
      homeLayoutRows,
      articles,
      pages,
      videos,
      galleryAlbums,
      documents,
      mediaAssets,
      announcements,
      adSlots,
      redirects,
      comments,
      messages,
      subscribers,
      newsletterCampaigns,
      users,
      auditLogs,
    ] = await Promise.all([
      this.db.prepare('SELECT value_json FROM site_settings WHERE key = ?').bind('site_settings').first<{ value_json: string }>(),
      this.db.prepare('SELECT status, layout_json FROM home_layouts ORDER BY version_number DESC, created_at DESC LIMIT 25').all<{ status: string; layout_json: string }>(),
      this.listArticles(),
      this.listPages(true),
      this.listVideos(true),
      this.listGalleryAlbums(true),
      this.listDocuments(true),
      this.listMedia(),
      this.listAnnouncements(false),
      this.listAdSlots(),
      this.listRedirects(),
      this.listComments(),
      this.listMessages(),
      this.listSubscribers(),
      this.listNewsletterCampaigns(),
      this.listUsers(),
      this.listAuditLogs(200),
    ]);

    const parsedSettings = settingsRow ? (JSON.parse(settingsRow.value_json) as Partial<SiteSettings>) : {};
    const settings: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      ...parsedSettings,
      maintenance: {
        ...getDefaultMaintenanceConfig(parsedSettings.contactEmail || DEFAULT_SITE_SETTINGS.contactEmail),
        ...(parsedSettings.maintenance || {}),
        history: Array.isArray(parsedSettings.maintenance?.history) ? parsedSettings.maintenance.history : [],
      },
      automatedEmail: parsedSettings.automatedEmail || DEFAULT_SITE_SETTINGS.automatedEmail,
      footerQuickLinks: parsedSettings.footerQuickLinks || DEFAULT_SITE_SETTINGS.footerQuickLinks,
      footerInfoLinks: parsedSettings.footerInfoLinks || DEFAULT_SITE_SETTINGS.footerInfoLinks,
      integrations:
        Array.isArray(parsedSettings.integrations) && parsedSettings.integrations.length
          ? parsedSettings.integrations
          : DEFAULT_SITE_SETTINGS.integrations,
    };
    const homeRevisions = homeLayoutRows.results.map((r) => JSON.parse(r.layout_json) as HomeLayoutDocument);
    const homeLayout = homeRevisions.find((r) => r.status === 'published') || DEFAULT_HOME_LAYOUT;
    const homeDraftLayout = homeRevisions.find((r) => r.status === 'draft') || homeLayout;

    const payload: Record<string, unknown> = {
      formatVersion: '2.0',
      app: 'salikram-timalsina-cms',
      exportedAt: new Date().toISOString(),
      timezone: 'Asia/Kathmandu',
      scope,
      counts: {
        articles: articles.length,
        pages: pages.length,
        videos: videos.length,
        galleryAlbums: galleryAlbums.length,
        documents: documents.length,
        mediaAssets: mediaAssets.length,
        announcements: announcements.length,
        comments: comments.length,
        messages: messages.length,
        subscribers: subscribers.length,
        newsletterCampaigns: newsletterCampaigns.length,
        redirects: redirects.length,
      },
      settings,
      homeLayout,
      homeDraftLayout,
      homeRevisions,
      articles,
      pages,
      videos,
      galleryAlbums,
      documents,
      mediaAssets,
      ...(scope === 'full'
        ? {
            mediaManifest: mediaAssets.map((m) => ({
              id: m.id,
              url: m.url,
              fileName: m.fileName,
              mimeType: m.mimeType,
              sizeBytes: m.sizeBytes,
            })),
          }
        : {}),
      announcements,
      adSlots,
      redirects,
      comments,
      messages,
      subscribers,
      newsletterCampaigns,
      users: stripSecretsFromUsers(users),
      auditLogs,
    };

    payload.checksumSha256 = await computeSha256Hex(JSON.stringify(payload));
    return payload;
  }

  async listBackups(): Promise<BackupRecord[]> {
    const { results } = await this.db
      .prepare('SELECT id, backup_type, scope, size_bytes, sha256, created_by, note, created_at FROM backups ORDER BY created_at DESC LIMIT 30')
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      backupType: (r.backup_type || 'database') as BackupRecord['backupType'],
      scope: String(r.scope || 'database'),
      sizeBytes: Number(r.size_bytes || 0),
      sha256: String(r.sha256 || ''),
      createdBy: String(r.created_by || 'System'),
      note: r.note ? String(r.note) : undefined,
      createdAt: String(r.created_at),
    }));
  }

  async createPersistedBackup(
    createdBy: string,
    backupType: 'database' | 'full' | 'pre-restore',
    note?: string
  ): Promise<{ record: BackupRecord; snapshot: Record<string, unknown> }> {
    const scope: 'database' | 'full' = backupType === 'full' ? 'full' : 'database';
    const snapshot = await this.exportBackupSnapshot(scope);
    const json = JSON.stringify(snapshot);
    const sha256 = String(snapshot.checksumSha256 || (await computeSha256Hex(json)));
    const now = new Date().toISOString();
    const record: BackupRecord = {
      id: `bak-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      backupType,
      scope,
      sizeBytes: new TextEncoder().encode(json).byteLength,
      sha256,
      createdBy,
      note,
      createdAt: now,
    };
    await this.db
      .prepare('INSERT INTO backups (id, backup_type, scope, size_bytes, sha256, created_by, note, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(record.id, record.backupType, record.scope, record.sizeBytes, record.sha256, record.createdBy, record.note ?? null, json, record.createdAt)
      .run();
    return { record, snapshot };
  }

  async getPersistedBackupSnapshot(id: string): Promise<Record<string, unknown> | null> {
    const row = await this.db
      .prepare('SELECT snapshot_json FROM backups WHERE id = ?')
      .bind(id)
      .first<{ snapshot_json?: string }>();
    return row?.snapshot_json ? (JSON.parse(row.snapshot_json) as Record<string, unknown>) : null;
  }

  async previewBackupConflicts(snapshot: Record<string, unknown>): Promise<BackupConflictSummary> {
    const [articles, pages, videos, albums, documents, announcements, redirects] = await Promise.all([
      this.listArticles(),
      this.listPages(true),
      this.listVideos(true),
      this.listGalleryAlbums(true),
      this.listDocuments(true),
      this.listAnnouncements(false),
      this.listRedirects(),
    ]);
    return validateAndInspectBackup(snapshot, {
      articles: new Set(articles.map((x) => x.id)),
      pages: new Set(pages.map((x) => x.id)),
      videos: new Set(videos.map((x) => x.id)),
      albums: new Set(albums.map((x) => x.id)),
      documents: new Set(documents.map((x) => x.id)),
      announcements: new Set(announcements.map((x) => x.id)),
      redirects: new Set(redirects.map((x) => x.id)),
    });
  }

  async restoreBackupSnapshot(
    snapshot: Record<string, unknown>,
    actorEmail = 'admin'
  ): Promise<{ safetyBackupId: string; summary: BackupConflictSummary }> {
    const summary = await this.previewBackupConflicts(snapshot);
    if (!summary.valid) throw new Error(summary.errors.join(' '));
    const { record: safety } = await this.createPersistedBackup(
      actorEmail,
      'pre-restore',
      `Automatic safety snapshot before restore (${summary.exportedAt || 'manual import'})`
    );

    if (snapshot.settings && typeof snapshot.settings === 'object') {
      await this.updateSiteSettings(snapshot.settings as SiteSettings);
    }
    if (snapshot.homeLayout && typeof snapshot.homeLayout === 'object' && Array.isArray((snapshot.homeLayout as HomeLayoutDocument).blocks)) {
      const hl = snapshot.homeLayout as HomeLayoutDocument;
      await this.saveDraftHomeLayout({ ...hl, id: 'home-draft-current', status: 'draft', note: 'Restored from backup' });
    }
    if (snapshot.homeDraftLayout && typeof snapshot.homeDraftLayout === 'object' && Array.isArray((snapshot.homeDraftLayout as HomeLayoutDocument).blocks)) {
      const hdl = snapshot.homeDraftLayout as HomeLayoutDocument;
      await this.saveDraftHomeLayout({ ...hdl, id: 'home-draft-current', status: 'draft' });
    }
    if (Array.isArray(snapshot.articles)) {
      for (const a of snapshot.articles as ArticleRecord[]) if (a?.id && a?.slug && a?.title) await this.upsertArticle(a);
    }
    if (Array.isArray(snapshot.pages)) {
      for (const p of snapshot.pages as PageRecord[]) if (p?.id && p?.slug && p?.title) await this.upsertPage(p);
    }
    if (Array.isArray(snapshot.videos)) {
      for (const v of snapshot.videos as VideoRecord[]) if (v?.id && v?.slug && v?.title) await this.upsertVideo(v);
    }
    if (Array.isArray(snapshot.galleryAlbums)) {
      for (const al of snapshot.galleryAlbums as GalleryAlbumRecord[]) {
        if (al?.id && al?.slug && al?.title) {
          await this.upsertGalleryAlbum(al);
          if (Array.isArray(al.photos)) {
            for (const ph of al.photos) if (ph?.id && ph?.imageUrl) await this.upsertGalleryPhoto(ph);
          }
        }
      }
    }
    if (Array.isArray(snapshot.documents)) {
      for (const d of snapshot.documents as DocumentRecord[]) if (d?.id && d?.slug && d?.title) await this.upsertDocument(d);
    }
    if (Array.isArray(snapshot.mediaAssets)) {
      for (const m of snapshot.mediaAssets as MediaAssetRecord[]) if (m?.id && m?.url) await this.upsertMedia(m);
    }
    if (Array.isArray(snapshot.announcements)) {
      for (const an of snapshot.announcements as AnnouncementRecord[]) if (an?.id && an?.text) await this.upsertAnnouncement(an);
    }
    if (Array.isArray(snapshot.adSlots)) {
      for (const ad of snapshot.adSlots as AdSlotRecord[]) if (ad?.id && ad?.slotKey) await this.upsertAdSlot(ad);
    }
    if (Array.isArray(snapshot.redirects)) {
      for (const r of snapshot.redirects as RedirectRecord[]) if (r?.id && r?.fromPath && r?.toPath) await this.upsertRedirect(r);
    }
    if (Array.isArray(snapshot.newsletterCampaigns)) {
      for (const nc of snapshot.newsletterCampaigns as NewsletterCampaignRecord[]) if (nc?.id && nc?.subject) await this.upsertNewsletterCampaign(nc);
    }

    return { safetyBackupId: safety.id, summary };
  }

  async getHomeImportHistory(): Promise<HomeImportHistoryEntry[]> {
    const jobs = await this.listHomeImportJobs(40);
    if (jobs.length > 0) {
      return jobs.map(jobToHistoryEntry);
    }
    const row = await this.db
      .prepare('SELECT value_json FROM site_settings WHERE key = ?')
      .bind('home_import_history')
      .first<{ value_json: string }>();
    if (!row?.value_json) return [];
    try {
      const parsed = JSON.parse(row.value_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async saveHomeImportHistory(entries: HomeImportHistoryEntry[]): Promise<void> {
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at`
      )
      .bind('home_import_history', JSON.stringify(entries.slice(0, 40)), now)
      .run();
  }

  private mapImportJobRow(r: Record<string, unknown>): HomeImportJob {
    const safeJson = <T,>(raw: unknown, fallback: T): T => {
      if (!raw || typeof raw !== 'string') return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    };
    return {
      id: String(r.id),
      templateId: String(r.template_id),
      templateName: String(r.template_name),
      mode: r.mode as HomeImportMode,
      selectedKeys: safeJson<ImportSectionKey[]>(r.selected_keys_json, []),
      status: r.status as HomeImportJobStatus,
      currentStage: r.current_stage as HomeImportStageKey,
      stages: safeJson<HomeImportStageKey[]>(r.stages_json, []),
      completedStages: safeJson<HomeImportStageKey[]>(r.completed_stages_json, []),
      safetyBackupId: r.safety_backup_id ? String(r.safety_backup_id) : null,
      draftOnly: Boolean(r.draft_only),
      note: r.note ? String(r.note) : undefined,
      importedByEmail: String(r.imported_by_email),
      importedByName: String(r.imported_by_name),
      createdCounts: safeJson<Record<string, number>>(r.created_counts_json, {}),
      updatedCounts: safeJson<Record<string, number>>(r.updated_counts_json, {}),
      skippedCounts: safeJson<Record<string, number>>(r.skipped_counts_json, {}),
      createdIds: safeJson<Record<string, string[]>>(r.created_ids_json, {}),
      warnings: safeJson<string[]>(r.warnings_json, []),
      validation: safeJson<TemplateValidationReport | null>(r.validation_json, null),
      errorMessage: r.error_message ? String(r.error_message) : null,
      publishedAt: r.published_at ? String(r.published_at) : null,
      rolledBackAt: r.rolled_back_at ? String(r.rolled_back_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  async createHomeImportJob(job: HomeImportJob): Promise<HomeImportJob> {
    await this.db
      .prepare(
        `INSERT INTO home_import_jobs (
          id, template_id, template_name, mode, selected_keys_json, status, current_stage,
          stages_json, completed_stages_json, safety_backup_id, draft_only, note,
          imported_by_email, imported_by_name, created_counts_json, updated_counts_json,
          skipped_counts_json, created_ids_json, warnings_json, validation_json,
          error_message, published_at, rolled_back_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        job.id,
        job.templateId,
        job.templateName,
        job.mode,
        JSON.stringify(job.selectedKeys || []),
        job.status,
        job.currentStage,
        JSON.stringify(job.stages || []),
        JSON.stringify(job.completedStages || []),
        job.safetyBackupId ?? null,
        job.draftOnly ? 1 : 0,
        job.note ?? null,
        job.importedByEmail,
        job.importedByName,
        JSON.stringify(job.createdCounts || {}),
        JSON.stringify(job.updatedCounts || {}),
        JSON.stringify(job.skippedCounts || {}),
        JSON.stringify(job.createdIds || {}),
        JSON.stringify(job.warnings || []),
        job.validation ? JSON.stringify(job.validation) : null,
        job.errorMessage ?? null,
        job.publishedAt ?? null,
        job.rolledBackAt ?? null,
        job.createdAt,
        job.updatedAt
      )
      .run();
    return job;
  }

  async getHomeImportJob(id: string): Promise<HomeImportJob | null> {
    const row = await this.db
      .prepare('SELECT * FROM home_import_jobs WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();
    return row ? this.mapImportJobRow(row) : null;
  }

  async listHomeImportJobs(limit = 40): Promise<HomeImportJob[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM home_import_jobs ORDER BY created_at DESC LIMIT ?')
      .bind(limit)
      .all<Record<string, unknown>>();
    return results.map((r) => this.mapImportJobRow(r));
  }

  async updateHomeImportJob(job: HomeImportJob): Promise<HomeImportJob> {
    const updated = { ...job, updatedAt: new Date().toISOString() };
    await this.db
      .prepare(
        `UPDATE home_import_jobs SET
          status = ?, current_stage = ?, stages_json = ?, completed_stages_json = ?,
          safety_backup_id = ?, note = ?, created_counts_json = ?, updated_counts_json = ?,
          skipped_counts_json = ?, created_ids_json = ?, warnings_json = ?, validation_json = ?,
          error_message = ?, published_at = ?, rolled_back_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        updated.status,
        updated.currentStage,
        JSON.stringify(updated.stages || []),
        JSON.stringify(updated.completedStages || []),
        updated.safetyBackupId ?? null,
        updated.note ?? null,
        JSON.stringify(updated.createdCounts || {}),
        JSON.stringify(updated.updatedCounts || {}),
        JSON.stringify(updated.skippedCounts || {}),
        JSON.stringify(updated.createdIds || {}),
        JSON.stringify(updated.warnings || []),
        updated.validation ? JSON.stringify(updated.validation) : null,
        updated.errorMessage ?? null,
        updated.publishedAt ?? null,
        updated.rolledBackAt ?? null,
        updated.updatedAt,
        updated.id
      )
      .run();
    return updated;
  }

  async upsertHomeImportItemsBatch(items: HomeImportItemRecord[]): Promise<void> {
    if (!items.length) return;
    for (const chunk of chunkArray(items, 5)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const it of chunk) {
        params.push(
          it.id,
          it.jobId,
          it.entityType,
          it.entityId,
          it.operation,
          it.intendedStatus ?? null,
          it.intendedActive === null || it.intendedActive === undefined ? null : it.intendedActive ? 1 : 0,
          it.intendedEnabled === null || it.intendedEnabled === undefined ? null : it.intendedEnabled ? 1 : 0,
          it.intendedScheduledAt ?? null,
          it.intendedPublishedAt ?? null,
          it.beforeJson ?? null,
          it.afterJson,
          it.beforeHash ?? null,
          it.afterHash,
          it.rolledBack ? 1 : 0,
          it.createdAt
        );
      }
      await this.db
        .prepare(
          `INSERT INTO home_import_items (
            id, job_id, entity_type, entity_id, operation, intended_status,
            intended_active, intended_enabled, intended_scheduled_at, intended_published_at,
            before_json, after_json, before_hash, after_hash, rolled_back, created_at
          ) VALUES ${tuples}
          ON CONFLICT(id) DO UPDATE SET
            operation=excluded.operation,
            intended_status=excluded.intended_status,
            intended_active=excluded.intended_active,
            intended_enabled=excluded.intended_enabled,
            intended_scheduled_at=excluded.intended_scheduled_at,
            intended_published_at=excluded.intended_published_at,
            after_json=excluded.after_json,
            after_hash=excluded.after_hash,
            rolled_back=excluded.rolled_back`
        )
        .bind(...params)
        .run();
    }
  }

  async listHomeImportItems(
    jobId: string,
    opts?: { onlyPendingRollback?: boolean; entityTypes?: HomeImportEntityType[] }
  ): Promise<HomeImportItemRecord[]> {
    const clauses: string[] = ['job_id = ?'];
    const params: unknown[] = [jobId];
    if (opts?.onlyPendingRollback) {
      clauses.push('rolled_back = 0');
    }
    if (opts?.entityTypes && opts.entityTypes.length > 0) {
      clauses.push(`entity_type IN (${opts.entityTypes.map(() => '?').join(', ')})`);
      params.push(...opts.entityTypes);
    }
    const { results } = await this.db
      .prepare(`SELECT * FROM home_import_items WHERE ${clauses.join(' AND ')} ORDER BY rowid ASC`)
      .bind(...params)
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      jobId: String(r.job_id),
      entityType: r.entity_type as HomeImportEntityType,
      entityId: String(r.entity_id),
      operation: r.operation as 'created' | 'updated',
      intendedStatus: r.intended_status ? String(r.intended_status) : null,
      intendedActive: r.intended_active === null || r.intended_active === undefined ? null : Boolean(r.intended_active),
      intendedEnabled: r.intended_enabled === null || r.intended_enabled === undefined ? null : Boolean(r.intended_enabled),
      intendedScheduledAt: r.intended_scheduled_at ? String(r.intended_scheduled_at) : null,
      intendedPublishedAt: r.intended_published_at ? String(r.intended_published_at) : null,
      beforeJson: r.before_json ? String(r.before_json) : null,
      afterJson: String(r.after_json),
      beforeHash: r.before_hash ? String(r.before_hash) : null,
      afterHash: String(r.after_hash),
      rolledBack: Boolean(r.rolled_back),
      createdAt: String(r.created_at),
    }));
  }

  async markHomeImportItemsRolledBack(itemIds: string[]): Promise<void> {
    if (!itemIds.length) return;
    for (const chunk of chunkArray(itemIds, 60)) {
      const ph = chunk.map(() => '?').join(', ');
      await this.db.prepare(`UPDATE home_import_items SET rolled_back = 1 WHERE id IN (${ph})`).bind(...chunk).run();
    }
  }

  async clearPendingScheduledApprovalFlag(articleIds: string[]): Promise<void> {
    if (!articleIds.length) return;
    for (const chunk of chunkArray(articleIds, 60)) {
      const ph = chunk.map(() => '?').join(', ');
      await this.db
        .prepare(
          `UPDATE home_import_items SET intended_status = 'scheduled_approved' WHERE entity_type = 'articles' AND intended_status = 'scheduled' AND entity_id IN (${ph})`
        )
        .bind(...chunk)
        .run();
    }
  }

  async listGalleryPhotos(): Promise<GalleryPhotoRecord[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM gallery_photos ORDER BY sort_order ASC, created_at ASC')
      .all<Record<string, unknown>>();
    return results.map((p) => ({
      id: String(p.id),
      albumId: String(p.album_id),
      title: String(p.title),
      caption: p.caption ? String(p.caption) : undefined,
      altText: String(p.alt_text),
      imageUrl: String(p.image_url),
      cropMode: String(p.crop_mode || 'cover'),
      sortOrder: Number(p.sort_order || 0),
      createdAt: String(p.created_at),
    }));
  }

  async upsertArticlesBatch(articles: ArticleRecord[]): Promise<void> {
    if (!articles.length) return;
    const now = new Date().toISOString();
    for (const chunk of chunkArray(articles, 3)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const a of chunk) {
        params.push(
          a.id,
          a.slug,
          a.title,
          a.excerpt,
          a.bodyHtml,
          a.quoteText ?? null,
          a.quoteAuthor ?? null,
          a.category,
          JSON.stringify(a.tags || []),
          a.coverImage,
          a.coverCrop || 'center',
          a.authorName || 'Salikram Timalsina',
          a.status,
          a.featured ? 1 : 0,
          a.readingTime || '5 min read',
          a.views || 0,
          a.commentsEnabled ? 1 : 0,
          a.seoTitle ?? null,
          a.seoDescription ?? null,
          a.publishedAt ?? null,
          a.scheduledAt ?? null,
          a.createdAt || now,
          a.updatedAt || now
        );
      }
      await this.db
        .prepare(
          `INSERT INTO articles (id, slug, title, excerpt, body_html, quote_text, quote_author, category, tags_json, cover_image, cover_crop, author_name, status, featured, reading_time, views, comments_enabled, seo_title, seo_description, published_at, scheduled_at, created_at, updated_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             slug=excluded.slug, title=excluded.title, excerpt=excluded.excerpt, body_html=excluded.body_html,
             quote_text=excluded.quote_text, quote_author=excluded.quote_author, category=excluded.category,
             tags_json=excluded.tags_json, cover_image=excluded.cover_image, cover_crop=excluded.cover_crop,
             author_name=excluded.author_name, status=excluded.status, featured=excluded.featured,
             reading_time=excluded.reading_time, comments_enabled=excluded.comments_enabled,
             seo_title=excluded.seo_title, seo_description=excluded.seo_description,
             published_at=excluded.published_at, scheduled_at=excluded.scheduled_at, updated_at=excluded.updated_at`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertPagesBatch(pages: PageRecord[]): Promise<void> {
    if (!pages.length) return;
    const now = new Date().toISOString();
    for (const chunk of chunkArray(pages, 7)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const p of chunk) {
        params.push(
          p.id,
          p.slug,
          p.title,
          p.template,
          p.status,
          JSON.stringify(p.content || {}),
          p.seoTitle ?? null,
          p.seoDescription ?? null,
          p.showInSitemap ? 1 : 0,
          p.updatedAt || now,
          p.createdAt || now
        );
      }
      await this.db
        .prepare(
          `INSERT INTO pages (id, slug, title, template, status, content_json, seo_title, seo_description, show_in_sitemap, updated_at, created_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             slug=excluded.slug, title=excluded.title, template=excluded.template, status=excluded.status,
             content_json=excluded.content_json, seo_title=excluded.seo_title, seo_description=excluded.seo_description,
             show_in_sitemap=excluded.show_in_sitemap, updated_at=excluded.updated_at`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertVideosBatch(videos: VideoRecord[]): Promise<void> {
    if (!videos.length) return;
    for (const chunk of chunkArray(videos, 6)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const v of chunk) {
        params.push(
          v.id,
          v.slug,
          v.title,
          v.description,
          v.category,
          v.duration,
          v.thumbnailUrl,
          v.sourceType,
          v.sourceUrl,
          v.views || 0,
          v.status,
          v.sortOrder || 0,
          v.publishedAt,
          v.createdAt
        );
      }
      await this.db
        .prepare(
          `INSERT INTO videos (id, slug, title, description, category, duration, thumbnail_url, source_type, source_url, views, status, sort_order, published_at, created_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             slug=excluded.slug, title=excluded.title, description=excluded.description, category=excluded.category,
             duration=excluded.duration, thumbnail_url=excluded.thumbnail_url, source_type=excluded.source_type,
             source_url=excluded.source_url, status=excluded.status, sort_order=excluded.sort_order, published_at=excluded.published_at`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertGalleryAlbumsBatch(albums: GalleryAlbumRecord[]): Promise<void> {
    if (!albums.length) return;
    for (const chunk of chunkArray(albums, 9)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const al of chunk) {
        params.push(al.id, al.slug, al.title, al.description, al.category, al.coverImage, al.status, al.publishedAt, al.createdAt);
      }
      await this.db
        .prepare(
          `INSERT INTO gallery_albums (id, slug, title, description, category, cover_image, status, published_at, created_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             slug=excluded.slug, title=excluded.title, description=excluded.description,
             category=excluded.category, cover_image=excluded.cover_image, status=excluded.status`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertGalleryPhotosBatch(photos: GalleryPhotoRecord[]): Promise<void> {
    if (!photos.length) return;
    for (const chunk of chunkArray(photos, 9)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const ph of chunk) {
        params.push(ph.id, ph.albumId, ph.title, ph.caption ?? null, ph.altText, ph.imageUrl, ph.cropMode, ph.sortOrder, ph.createdAt);
      }
      await this.db
        .prepare(
          `INSERT INTO gallery_photos (id, album_id, title, caption, alt_text, image_url, crop_mode, sort_order, created_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             title=excluded.title, caption=excluded.caption, alt_text=excluded.alt_text,
             image_url=excluded.image_url, crop_mode=excluded.crop_mode, sort_order=excluded.sort_order`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertDocumentsBatch(docs: DocumentRecord[]): Promise<void> {
    if (!docs.length) return;
    const normalizedDocs = docs.map((d) => normalizeDocumentRecord(d));
    try {
      for (const chunk of chunkArray(normalizedDocs, 5)) {
        const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params: unknown[] = [];
        for (const d of chunk) {
          params.push(
            d.id,
            d.slug,
            d.title,
            d.fileName,
            d.fileType,
            d.fileSize,
            d.fileUrl,
            d.description,
            d.category,
            d.downloads,
            d.allowPreview ? 1 : 0,
            d.allowDownload ? 1 : 0,
            d.version,
            d.status,
            d.publishedAt,
            d.createdAt,
            serializeDocumentMeta(d)
          );
        }
        await this.db
          .prepare(
            `INSERT INTO documents (id, slug, title, file_name, file_type, file_size, file_url, description, category, downloads, allow_preview, allow_download, version, status, published_at, created_at, meta_json)
             VALUES ${tuples}
             ON CONFLICT(id) DO UPDATE SET
               slug=excluded.slug, title=excluded.title, file_name=excluded.file_name, file_type=excluded.file_type,
               file_size=excluded.file_size, file_url=excluded.file_url, description=excluded.description,
               category=excluded.category, allow_preview=excluded.allow_preview, allow_download=excluded.allow_download,
               version=excluded.version, status=excluded.status, meta_json=excluded.meta_json`
          )
          .bind(...params)
          .run();
      }
    } catch (err) {
      if (!isMissingColumnError(err, 'meta_json')) throw err;
      for (const chunk of chunkArray(normalizedDocs, 5)) {
        const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const params: unknown[] = [];
        for (const d of chunk) {
          params.push(
            d.id,
            d.slug,
            d.title,
            d.fileName,
            d.fileType,
            d.fileSize,
            d.fileUrl,
            d.description,
            d.category,
            d.downloads,
            d.allowPreview ? 1 : 0,
            d.allowDownload ? 1 : 0,
            d.version,
            d.status,
            d.publishedAt,
            d.createdAt
          );
        }
        await this.db
          .prepare(
            `INSERT INTO documents (id, slug, title, file_name, file_type, file_size, file_url, description, category, downloads, allow_preview, allow_download, version, status, published_at, created_at)
             VALUES ${tuples}
             ON CONFLICT(id) DO UPDATE SET
               slug=excluded.slug, title=excluded.title, file_name=excluded.file_name, file_type=excluded.file_type,
               file_size=excluded.file_size, file_url=excluded.file_url, description=excluded.description,
               category=excluded.category, allow_preview=excluded.allow_preview, allow_download=excluded.allow_download,
               version=excluded.version, status=excluded.status`
          )
          .bind(...params)
          .run();
      }
    }
  }

  async upsertAnnouncementsBatch(announcements: AnnouncementRecord[]): Promise<void> {
    if (!announcements.length) return;
    for (const chunk of chunkArray(announcements, 8)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const a of chunk) {
        params.push(a.id, a.text, a.label, a.href, a.pinned ? 1 : 0, a.priority, a.active ? 1 : 0, a.startsAt ?? null, a.endsAt ?? null, a.createdAt);
      }
      await this.db
        .prepare(
          `INSERT INTO announcements (id, text, label, href, pinned, priority, active, starts_at, ends_at, created_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             text=excluded.text, label=excluded.label, href=excluded.href, pinned=excluded.pinned,
             priority=excluded.priority, active=excluded.active, starts_at=excluded.starts_at, ends_at=excluded.ends_at`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertMediaBatch(media: MediaAssetRecord[]): Promise<void> {
    if (!media.length) return;
    for (const chunk of chunkArray(media, 7)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const m of chunk) {
        params.push(m.id, m.folder, m.fileName, m.mimeType, m.sizeBytes, m.url, m.altText ?? null, m.caption ?? null, m.width ?? null, m.height ?? null, m.createdAt);
      }
      await this.db
        .prepare(
          `INSERT INTO media_assets (id, folder, file_name, mime_type, size_bytes, url, alt_text, caption, width, height, created_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             folder=excluded.folder, file_name=excluded.file_name, mime_type=excluded.mime_type,
             size_bytes=excluded.size_bytes, alt_text=excluded.alt_text, caption=excluded.caption, url=excluded.url`
        )
        .bind(...params)
        .run();
    }
  }

  async upsertAdSlotsBatch(adSlots: AdSlotRecord[]): Promise<void> {
    if (!adSlots.length) return;
    const now = new Date().toISOString();
    for (const chunk of chunkArray(adSlots, 6)) {
      const tuples = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
      const params: unknown[] = [];
      for (const ad of chunk) {
        const extraJson = JSON.stringify({
          provider: ad.provider || undefined,
          startDate: ad.startDate || null,
          expiryDate: ad.expiryDate || null,
          alignment: ad.alignment || 'center',
          backgroundColor: ad.backgroundColor || undefined,
          spacingY: ad.spacingY || undefined,
        });
        params.push(
          ad.id,
          ad.slotKey,
          ad.name,
          ad.recommendedSize,
          ad.enabled ? 1 : 0,
          ad.mode,
          ad.customImageUrl ?? null,
          ad.customLinkUrl ?? null,
          ad.customLabel ?? null,
          ad.impressions,
          ad.clicks,
          JSON.stringify(ad.devices),
          extraJson,
          ad.updatedAt || now
        );
      }
      await this.db
        .prepare(
          `INSERT INTO ad_slots (id, slot_key, name, recommended_size, enabled, mode, custom_image_url, custom_link_url, custom_label, impressions, clicks, devices_json, extra_json, updated_at)
           VALUES ${tuples}
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, recommended_size=excluded.recommended_size,
             enabled=excluded.enabled, mode=excluded.mode, custom_image_url=excluded.custom_image_url,
             custom_link_url=excluded.custom_link_url, custom_label=excluded.custom_label,
             devices_json=excluded.devices_json, extra_json=excluded.extra_json, updated_at=excluded.updated_at`
        )
        .bind(...params)
        .run();
    }
  }

  async promoteImportedItemsBatch(params: {
    articlePublishIds?: string[];
    articlePublishes?: Array<{ id: string; publishedAt: string }>;
    articlePublishDisplayDate: string;
    articleSchedules: Array<{ id: string; scheduledAt: string; publishedAt?: string | null }>;
    videoIds: string[];
    albumIds: string[];
    documentIds: string[];
    pageIds: string[];
    announcementActivateIds: string[];
    adSlotEnableIds: string[];
  }): Promise<number> {
    const now = new Date().toISOString();
    let total = 0;

    if (params.articlePublishes && params.articlePublishes.length > 0) {
      for (const batch of chunkArray(params.articlePublishes, 25)) {
        const whenClauses = batch.map(() => 'WHEN ? THEN ?').join(' ');
        const ph = batch.map(() => '?').join(', ');
        const bindParams: unknown[] = [];
        for (const item of batch) bindParams.push(item.id, item.publishedAt);
        const ids = batch.map((b) => b.id);
        const res = await this.db
          .prepare(
            `UPDATE articles SET status = 'published', published_at = CASE id ${whenClauses} ELSE COALESCE(published_at, ?) END, updated_at = ? WHERE id IN (${ph}) AND status = 'draft'`
          )
          .bind(...bindParams, params.articlePublishDisplayDate, now, ...ids)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    } else if (params.articlePublishIds && params.articlePublishIds.length > 0) {
      for (const batch of chunkArray(params.articlePublishIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE articles SET status = 'published', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id IN (${ph}) AND status = 'draft'`)
          .bind(params.articlePublishDisplayDate, now, ...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    for (const sched of params.articleSchedules) {
      const res = await this.db
        .prepare(`UPDATE articles SET status = 'scheduled', scheduled_at = ?, published_at = ?, updated_at = ? WHERE id = ? AND status = 'draft'`)
        .bind(sched.scheduledAt, sched.publishedAt ?? null, now, sched.id)
        .run();
      total += Number(res.meta?.changes || 0);
    }

    if (params.videoIds.length > 0) {
      for (const batch of chunkArray(params.videoIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE videos SET status = 'published' WHERE id IN (${ph}) AND status = 'draft'`)
          .bind(...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    if (params.albumIds.length > 0) {
      for (const batch of chunkArray(params.albumIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE gallery_albums SET status = 'published' WHERE id IN (${ph}) AND status = 'draft'`)
          .bind(...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    if (params.documentIds.length > 0) {
      for (const batch of chunkArray(params.documentIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE documents SET status = 'published' WHERE id IN (${ph}) AND status = 'draft'`)
          .bind(...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    if (params.pageIds.length > 0) {
      for (const batch of chunkArray(params.pageIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE pages SET status = 'published', updated_at = ? WHERE id IN (${ph}) AND status = 'draft'`)
          .bind(now, ...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    if (params.announcementActivateIds.length > 0) {
      for (const batch of chunkArray(params.announcementActivateIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE announcements SET active = 1 WHERE id IN (${ph}) AND active = 0`)
          .bind(...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    if (params.adSlotEnableIds.length > 0) {
      for (const batch of chunkArray(params.adSlotEnableIds, 50)) {
        const ph = batch.map(() => '?').join(', ');
        const res = await this.db
          .prepare(`UPDATE ad_slots SET enabled = 1, updated_at = ? WHERE id IN (${ph}) AND enabled = 0`)
          .bind(now, ...batch)
          .run();
        total += Number(res.meta?.changes || 0);
      }
    }

    return total;
  }

  async getRecordsByIds(entityType: HomeImportEntityType, ids: string[]): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    if (!ids.length) return out;

    if (entityType === 'settings') {
      const settings = await this.getSiteSettings();
      out['site_settings'] = settings;
      return out;
    }
    if (entityType === 'home_draft') {
      out['home-draft-current'] = await this.getDraftHomeLayout();
      return out;
    }
    if (entityType === 'home_published') {
      const pub = await this.getPublishedHomeLayout();
      out['home-published-current'] = pub;
      return out;
    }

    const batchIds = Array.from(new Set(ids)).slice(0, 80);
    const ph = batchIds.map(() => '?').join(', ');

    if (entityType === 'articles') {
      const { results } = await this.db.prepare(`SELECT * FROM articles WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const mapped = this.mapArticleRow(r);
        out[mapped.id] = mapped;
      }
      return out;
    }
    if (entityType === 'pages') {
      const { results } = await this.db.prepare(`SELECT * FROM pages WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        out[id] = {
          id,
          slug: String(r.slug),
          title: String(r.title),
          template: r.template as PageRecord['template'],
          status: r.status as PageRecord['status'],
          content: JSON.parse(String(r.content_json || '{}')) as Record<string, unknown>,
          seoTitle: r.seo_title ? String(r.seo_title) : undefined,
          seoDescription: r.seo_description ? String(r.seo_description) : undefined,
          showInSitemap: Boolean(r.show_in_sitemap),
          updatedAt: String(r.updated_at),
          createdAt: String(r.created_at),
        };
      }
      return out;
    }
    if (entityType === 'videos') {
      const { results } = await this.db.prepare(`SELECT * FROM videos WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        out[id] = {
          id,
          slug: String(r.slug),
          title: String(r.title),
          description: String(r.description),
          category: String(r.category),
          duration: String(r.duration),
          thumbnailUrl: String(r.thumbnail_url),
          sourceType: r.source_type as VideoRecord['sourceType'],
          sourceUrl: String(r.source_url),
          views: Number(r.views || 0),
          status: r.status as VideoRecord['status'],
          sortOrder: Number(r.sort_order || 0),
          publishedAt: String(r.published_at),
          createdAt: String(r.created_at),
        };
      }
      return out;
    }
    if (entityType === 'gallery_albums') {
      const { results } = await this.db.prepare(`SELECT * FROM gallery_albums WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        out[id] = {
          id,
          slug: String(r.slug),
          title: String(r.title),
          description: String(r.description),
          category: String(r.category),
          coverImage: String(r.cover_image),
          status: r.status as GalleryAlbumRecord['status'],
          publishedAt: String(r.published_at),
          createdAt: String(r.created_at),
        };
      }
      return out;
    }
    if (entityType === 'gallery_photos') {
      const { results } = await this.db.prepare(`SELECT * FROM gallery_photos WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const p of results) {
        const id = String(p.id);
        out[id] = {
          id,
          albumId: String(p.album_id),
          title: String(p.title),
          caption: p.caption ? String(p.caption) : undefined,
          altText: String(p.alt_text),
          imageUrl: String(p.image_url),
          cropMode: String(p.crop_mode || 'cover'),
          sortOrder: Number(p.sort_order || 0),
          createdAt: String(p.created_at),
        };
      }
      return out;
    }
    if (entityType === 'documents') {
      const { results } = await this.db.prepare(`SELECT * FROM documents WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        out[id] = {
          id,
          slug: String(r.slug),
          title: String(r.title),
          fileName: String(r.file_name),
          fileType: r.file_type as DocumentRecord['fileType'],
          fileSize: String(r.file_size),
          fileUrl: String(r.file_url),
          description: String(r.description),
          category: String(r.category),
          downloads: Number(r.downloads || 0),
          allowPreview: Boolean(r.allow_preview),
          allowDownload: Boolean(r.allow_download),
          version: String(r.version),
          status: r.status as DocumentRecord['status'],
          publishedAt: String(r.published_at),
          createdAt: String(r.created_at),
        };
      }
      return out;
    }
    if (entityType === 'announcements') {
      const { results } = await this.db.prepare(`SELECT * FROM announcements WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        out[id] = {
          id,
          text: String(r.text),
          label: String(r.label),
          href: String(r.href),
          pinned: Boolean(r.pinned),
          priority: Number(r.priority),
          active: Boolean(r.active),
          startsAt: r.starts_at ? String(r.starts_at) : null,
          endsAt: r.ends_at ? String(r.ends_at) : null,
          createdAt: String(r.created_at),
        };
      }
      return out;
    }
    if (entityType === 'media') {
      const { results } = await this.db.prepare(`SELECT * FROM media_assets WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        out[id] = {
          id,
          folder: String(r.folder),
          fileName: String(r.file_name),
          mimeType: String(r.mime_type),
          sizeBytes: Number(r.size_bytes),
          url: String(r.url),
          altText: r.alt_text ? String(r.alt_text) : undefined,
          caption: r.caption ? String(r.caption) : undefined,
          width: r.width ? Number(r.width) : undefined,
          height: r.height ? Number(r.height) : undefined,
          createdAt: String(r.created_at),
        };
      }
      return out;
    }
    if (entityType === 'ad_slots') {
      const { results } = await this.db.prepare(`SELECT * FROM ad_slots WHERE id IN (${ph})`).bind(...batchIds).all<Record<string, unknown>>();
      for (const r of results) {
        const id = String(r.id);
        let extra: Partial<AdSlotRecord> = {};
        try {
          if (r.extra_json) extra = JSON.parse(String(r.extra_json)) as Partial<AdSlotRecord>;
        } catch {
          extra = {};
        }
        out[id] = {
          id,
          slotKey: String(r.slot_key),
          name: String(r.name),
          recommendedSize: String(r.recommended_size),
          enabled: Boolean(r.enabled),
          mode: r.mode as AdSlotRecord['mode'],
          provider: extra.provider,
          customImageUrl: r.custom_image_url ? String(r.custom_image_url) : undefined,
          customLinkUrl: r.custom_link_url ? String(r.custom_link_url) : undefined,
          customLabel: r.custom_label ? String(r.custom_label) : undefined,
          startDate: extra.startDate ?? null,
          expiryDate: extra.expiryDate ?? null,
          alignment: extra.alignment || 'center',
          backgroundColor: extra.backgroundColor,
          spacingY: extra.spacingY,
          impressions: Number(r.impressions || 0),
          clicks: Number(r.clicks || 0),
          devices: JSON.parse(String(r.devices_json || '["desktop","tablet","mobile"]')) as string[],
          updatedAt: String(r.updated_at),
        };
      }
      return out;
    }
    return out;
  }

  async deleteRecordsByIds(entityType: HomeImportEntityType, ids: string[]): Promise<void> {
    if (!ids.length) return;
    const tableMap: Partial<Record<HomeImportEntityType, string>> = {
      articles: 'articles',
      pages: 'pages',
      videos: 'videos',
      gallery_albums: 'gallery_albums',
      gallery_photos: 'gallery_photos',
      documents: 'documents',
      announcements: 'announcements',
      media: 'media_assets',
      ad_slots: 'ad_slots',
    };
    const tableName = tableMap[entityType];
    if (!tableName) return;
    for (const chunk of chunkArray(ids, 60)) {
      const ph = chunk.map(() => '?').join(', ');
      await this.db.prepare(`DELETE FROM ${tableName} WHERE id IN (${ph})`).bind(...chunk).run();
    }
  }

  // ============== PHASE 2 REPOSITORY METHODS ==============
  async listArticleRevisions(articleId: string, limit = 30): Promise<ArticleRevisionRecord[]> {
    try {
      const { results } = await this.db
        .prepare('SELECT * FROM article_revisions WHERE article_id = ? ORDER BY revision_number DESC, created_at DESC LIMIT ?')
        .bind(articleId, limit)
        .all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        articleId: String(r.article_id),
        revisionNumber: Number(r.revision_number || 1),
        kind: r.kind as ArticleRevisionRecord['kind'],
        title: String(r.title),
        subtitle: r.subtitle ? String(r.subtitle) : undefined,
        slug: String(r.slug),
        excerpt: String(r.excerpt),
        bodyHtml: String(r.body_html),
        meta: r.meta_json ? (JSON.parse(String(r.meta_json)) as ArticleMeta) : undefined,
        editorEmail: r.editor_email ? String(r.editor_email) : undefined,
        editorName: String(r.editor_name || 'Editor'),
        note: r.note ? String(r.note) : undefined,
        createdAt: String(r.created_at),
      }));
    } catch {
      return [];
    }
  }

  async getArticleRevisionById(revisionId: string): Promise<ArticleRevisionRecord | null> {
    const r = await this.db
      .prepare('SELECT * FROM article_revisions WHERE id = ?')
      .bind(revisionId)
      .first<Record<string, unknown>>();
    if (!r) return null;
    return {
      id: String(r.id),
      articleId: String(r.article_id),
      revisionNumber: Number(r.revision_number || 1),
      kind: r.kind as ArticleRevisionRecord['kind'],
      title: String(r.title),
      subtitle: r.subtitle ? String(r.subtitle) : undefined,
      slug: String(r.slug),
      excerpt: String(r.excerpt),
      bodyHtml: String(r.body_html),
      meta: r.meta_json ? (JSON.parse(String(r.meta_json)) as ArticleMeta) : undefined,
      editorEmail: r.editor_email ? String(r.editor_email) : undefined,
      editorName: String(r.editor_name || 'Editor'),
      note: r.note ? String(r.note) : undefined,
      createdAt: String(r.created_at),
    };
  }

  async saveArticleRevision(rev: ArticleRevisionRecord): Promise<ArticleRevisionRecord> {
    const now = rev.createdAt || new Date().toISOString();
    const maxRow = await this.db
      .prepare('SELECT COALESCE(MAX(revision_number), 0) AS m FROM article_revisions WHERE article_id = ?')
      .bind(rev.articleId)
      .first<{ m: number }>();
    const nextNum = rev.revisionNumber > 0 ? rev.revisionNumber : Number(maxRow?.m || 0) + 1;

    if (rev.kind === 'working_draft') {
      const existingWorking = await this.db
        .prepare("SELECT id FROM article_revisions WHERE article_id = ? AND kind = 'working_draft' LIMIT 1")
        .bind(rev.articleId)
        .first<{ id: string }>();
      if (existingWorking) {
        await this.db
          .prepare(
            `UPDATE article_revisions SET title=?, subtitle=?, slug=?, excerpt=?, body_html=?, meta_json=?, editor_email=?, editor_name=?, note=?, created_at=? WHERE id=?`
          )
          .bind(
            rev.title,
            rev.subtitle ?? null,
            rev.slug,
            rev.excerpt,
            rev.bodyHtml,
            rev.meta ? JSON.stringify(rev.meta) : null,
            rev.editorEmail ?? null,
            rev.editorName,
            rev.note ?? 'Working draft autosave',
            now,
            existingWorking.id
          )
          .run();
        return { ...rev, id: existingWorking.id, createdAt: now };
      }
    }

    const finalRev: ArticleRevisionRecord = { ...rev, revisionNumber: nextNum, createdAt: now };
    await this.db
      .prepare(
        `INSERT INTO article_revisions (id, article_id, revision_number, kind, title, subtitle, slug, excerpt, body_html, meta_json, editor_email, editor_name, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        finalRev.id,
        finalRev.articleId,
        finalRev.revisionNumber,
        finalRev.kind,
        finalRev.title,
        finalRev.subtitle ?? null,
        finalRev.slug,
        finalRev.excerpt,
        finalRev.bodyHtml,
        finalRev.meta ? JSON.stringify(finalRev.meta) : null,
        finalRev.editorEmail ?? null,
        finalRev.editorName,
        finalRev.note ?? null,
        finalRev.createdAt
      )
      .run();
    return finalRev;
  }

  async deleteWorkingDraftRevision(articleId: string): Promise<void> {
    await this.db.prepare("DELETE FROM article_revisions WHERE article_id = ? AND kind = 'working_draft'").bind(articleId).run();
  }

  async listCategories(): Promise<CategoryRecord[]> {
    try {
      const { results } = await this.db
        .prepare('SELECT * FROM categories ORDER BY sort_order ASC, name ASC')
        .all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        slug: String(r.slug),
        name: String(r.name),
        description: String(r.description || ''),
        icon: r.icon ? String(r.icon) : 'Bookmark',
        color: r.color ? String(r.color) : '#155EEF',
        tint: r.tint ? String(r.tint) : '#EEF4FF',
        parentId: r.parent_id ? String(r.parent_id) : null,
        thumbnailUrl: r.thumbnail_url ? String(r.thumbnail_url) : undefined,
        sortOrder: Number(r.sort_order || 0),
        enabled: Boolean(r.enabled),
        showOnHomepage: Boolean(r.show_on_homepage),
        seoTitle: r.seo_title ? String(r.seo_title) : undefined,
        seoDescription: r.seo_description ? String(r.seo_description) : undefined,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      }));
    } catch {
      return [];
    }
  }

  async upsertCategory(c: CategoryRecord): Promise<CategoryRecord> {
    const now = new Date().toISOString();
    const record: CategoryRecord = { ...c, updatedAt: now, createdAt: c.createdAt || now };
    await this.db
      .prepare(
        `INSERT INTO categories (id, slug, name, description, icon, color, tint, parent_id, thumbnail_url, sort_order, enabled, show_on_homepage, seo_title, seo_description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           slug=excluded.slug, name=excluded.name, description=excluded.description, icon=excluded.icon,
           color=excluded.color, tint=excluded.tint, parent_id=excluded.parent_id, thumbnail_url=excluded.thumbnail_url,
           sort_order=excluded.sort_order, enabled=excluded.enabled, show_on_homepage=excluded.show_on_homepage,
           seo_title=excluded.seo_title, seo_description=excluded.seo_description, updated_at=excluded.updated_at`
      )
      .bind(
        record.id,
        record.slug,
        record.name,
        record.description,
        record.icon ?? 'Bookmark',
        record.color ?? '#155EEF',
        record.tint ?? '#EEF4FF',
        record.parentId ?? null,
        record.thumbnailUrl ?? null,
        record.sortOrder,
        record.enabled ? 1 : 0,
        record.showOnHomepage ? 1 : 0,
        record.seoTitle ?? null,
        record.seoDescription ?? null,
        record.createdAt,
        record.updatedAt
      )
      .run();
    return record;
  }

  async deleteCategory(id: string, reassignToName = 'General'): Promise<void> {
    const existing = await this.db
      .prepare('SELECT name FROM categories WHERE id = ?')
      .bind(id)
      .first<{ name?: string }>();
    if (existing?.name) {
      await this.db.prepare('UPDATE articles SET category = ? WHERE LOWER(category) = LOWER(?)').bind(reassignToName, existing.name).run();
    }
    await this.db.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  }

  async listTags(): Promise<TagRecord[]> {
    try {
      const { results } = await this.db.prepare('SELECT * FROM tags ORDER BY name ASC').all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        slug: String(r.slug),
        name: String(r.name),
        description: String(r.description || ''),
        color: r.color ? String(r.color) : '#155EEF',
        createdAt: String(r.created_at),
      }));
    } catch {
      return [];
    }
  }

  async upsertTag(tag: TagRecord): Promise<TagRecord> {
    const now = tag.createdAt || new Date().toISOString();
    const record: TagRecord = { ...tag, createdAt: now };
    await this.db
      .prepare(
        `INSERT INTO tags (id, slug, name, description, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name=excluded.name, description=excluded.description, color=excluded.color`
      )
      .bind(record.id, record.slug, record.name, record.description, record.color ?? '#155EEF', record.createdAt)
      .run();
    return record;
  }

  async deleteTag(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM tags WHERE id = ?').bind(id).run();
  }

  async listAdItems(): Promise<AdItemRecord[]> {
    try {
      const { results } = await this.db
        .prepare('SELECT * FROM ad_items ORDER BY priority DESC, created_at DESC')
        .all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        advertiserName: String(r.advertiser_name || ''),
        campaignId: r.campaign_id ? String(r.campaign_id) : null,
        adType: r.ad_type as AdItemRecord['adType'],
        slotKey: String(r.slot_key || ''),
        placements: JSON.parse(String(r.placements_json || '[]')) as string[],
        imageUrl: r.image_url ? String(r.image_url) : undefined,
        altText: r.alt_text ? String(r.alt_text) : undefined,
        title: r.title ? String(r.title) : undefined,
        bodyText: r.body_text ? String(r.body_text) : undefined,
        ctaLabel: r.cta_label ? String(r.cta_label) : undefined,
        linkUrl: r.link_url ? String(r.link_url) : undefined,
        openNewTab: Boolean(r.open_new_tab),
        sponsoredRel: Boolean(r.sponsored_rel),
        width: r.width ? Number(r.width) : null,
        height: r.height ? Number(r.height) : null,
        responsive: Boolean(r.responsive),
        alignment: (r.alignment || 'center') as AdItemRecord['alignment'],
        bgColor: r.bg_color ? String(r.bg_color) : undefined,
        borderRadius: r.border_radius ? String(r.border_radius) : '12px',
        marginY: r.margin_y ? String(r.margin_y) : '16px',
        padding: r.padding ? String(r.padding) : '12px',
        startDate: r.start_date ? String(r.start_date) : null,
        endDate: r.end_date ? String(r.end_date) : null,
        deviceTargets: JSON.parse(String(r.device_targets_json || '["desktop","tablet","mobile"]')) as ('desktop' | 'tablet' | 'mobile')[],
        pageTargets: JSON.parse(String(r.page_targets_json || '["all"]')) as string[],
        categoryTargets: JSON.parse(String(r.category_targets_json || '[]')) as string[],
        adsenseSlotId: r.adsense_slot_id ? String(r.adsense_slot_id) : undefined,
        adsenseFormat: (r.adsense_format || 'auto') as AdItemRecord['adsenseFormat'],
        priority: Number(r.priority || 10),
        weight: Number(r.weight || 1),
        status: r.status as AdItemRecord['status'],
        impressions: Number(r.impressions || 0),
        clicks: Number(r.clicks || 0),
        manualRevenueNote: r.manual_revenue_note ? String(r.manual_revenue_note) : undefined,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      }));
    } catch {
      return [];
    }
  }

  async upsertAdItem(item: AdItemRecord): Promise<AdItemRecord> {
    const now = new Date().toISOString();
    const record: AdItemRecord = { ...item, updatedAt: now, createdAt: item.createdAt || now };
    await this.db
      .prepare(
        `INSERT INTO ad_items (id, name, advertiser_name, campaign_id, ad_type, slot_key, placements_json, image_url, alt_text, title, body_text, cta_label, link_url, open_new_tab, sponsored_rel, width, height, responsive, alignment, bg_color, border_radius, margin_y, padding, start_date, end_date, device_targets_json, page_targets_json, category_targets_json, adsense_slot_id, adsense_format, priority, weight, status, impressions, clicks, manual_revenue_note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name, advertiser_name=excluded.advertiser_name, campaign_id=excluded.campaign_id, ad_type=excluded.ad_type,
           slot_key=excluded.slot_key, placements_json=excluded.placements_json, image_url=excluded.image_url, alt_text=excluded.alt_text,
           title=excluded.title, body_text=excluded.body_text, cta_label=excluded.cta_label, link_url=excluded.link_url,
           open_new_tab=excluded.open_new_tab, sponsored_rel=excluded.sponsored_rel, width=excluded.width, height=excluded.height,
           responsive=excluded.responsive, alignment=excluded.alignment, bg_color=excluded.bg_color, border_radius=excluded.border_radius,
           margin_y=excluded.margin_y, padding=excluded.padding, start_date=excluded.start_date, end_date=excluded.end_date,
           device_targets_json=excluded.device_targets_json, page_targets_json=excluded.page_targets_json, category_targets_json=excluded.category_targets_json,
           adsense_slot_id=excluded.adsense_slot_id, adsense_format=excluded.adsense_format, priority=excluded.priority, weight=excluded.weight,
           status=excluded.status, manual_revenue_note=excluded.manual_revenue_note, updated_at=excluded.updated_at`
      )
      .bind(
        record.id,
        record.name,
        record.advertiserName,
        record.campaignId ?? null,
        record.adType,
        record.slotKey,
        JSON.stringify(record.placements || []),
        record.imageUrl ?? null,
        record.altText ?? null,
        record.title ?? null,
        record.bodyText ?? null,
        record.ctaLabel ?? null,
        record.linkUrl ?? null,
        record.openNewTab ? 1 : 0,
        record.sponsoredRel ? 1 : 0,
        record.width ?? null,
        record.height ?? null,
        record.responsive ? 1 : 0,
        record.alignment,
        record.bgColor ?? null,
        record.borderRadius ?? '12px',
        record.marginY ?? '16px',
        record.padding ?? '12px',
        record.startDate ?? null,
        record.endDate ?? null,
        JSON.stringify(record.deviceTargets || ['desktop', 'tablet', 'mobile']),
        JSON.stringify(record.pageTargets || ['all']),
        JSON.stringify(record.categoryTargets || []),
        record.adsenseSlotId ?? null,
        record.adsenseFormat ?? 'auto',
        record.priority ?? 10,
        record.weight ?? 1,
        record.status,
        record.impressions || 0,
        record.clicks || 0,
        record.manualRevenueNote ?? null,
        record.createdAt,
        record.updatedAt
      )
      .run();
    return record;
  }

  async deleteAdItem(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM ad_items WHERE id = ?').bind(id).run();
  }

  async recordAdItemEvent(adId: string, eventType: 'impression' | 'click'): Promise<void> {
    const col = eventType === 'click' ? 'clicks' : 'impressions';
    await this.db.prepare(`UPDATE ad_items SET ${col} = ${col} + 1 WHERE id = ?`).bind(adId).run();
  }

  async listAdCampaigns(): Promise<AdCampaignRecord[]> {
    try {
      const { results } = await this.db
        .prepare('SELECT * FROM ad_campaigns ORDER BY created_at DESC')
        .all<Record<string, unknown>>();
      return results.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        advertiser: String(r.advertiser || ''),
        status: r.status as AdCampaignRecord['status'],
        startDate: r.start_date ? String(r.start_date) : null,
        endDate: r.end_date ? String(r.end_date) : null,
        notes: String(r.notes || ''),
        manualSponsorshipAmount: Number(r.manual_sponsorship_amount || 0),
        currency: String(r.currency || 'USD'),
        contactDetails: r.contact_details ? String(r.contact_details) : '',
        paymentStatus: (r.payment_status as AdCampaignRecord['paymentStatus']) || 'pending',
        paymentDate: r.payment_date ? String(r.payment_date) : null,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      }));
    } catch {
      return [];
    }
  }

  async upsertAdCampaign(c: AdCampaignRecord): Promise<AdCampaignRecord> {
    const now = new Date().toISOString();
    const record: AdCampaignRecord = {
      ...c,
      contactDetails: c.contactDetails || '',
      paymentStatus: c.paymentStatus || 'pending',
      paymentDate: c.paymentDate ?? null,
      updatedAt: now,
      createdAt: c.createdAt || now,
    };
    try {
      await this.db
        .prepare(
          `INSERT INTO ad_campaigns (id, name, advertiser, status, start_date, end_date, notes, manual_sponsorship_amount, currency, contact_details, payment_status, payment_date, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, advertiser=excluded.advertiser, status=excluded.status, start_date=excluded.start_date,
             end_date=excluded.end_date, notes=excluded.notes, manual_sponsorship_amount=excluded.manual_sponsorship_amount,
             currency=excluded.currency, contact_details=excluded.contact_details, payment_status=excluded.payment_status,
             payment_date=excluded.payment_date, updated_at=excluded.updated_at`
        )
        .bind(
          record.id,
          record.name,
          record.advertiser,
          record.status,
          record.startDate ?? null,
          record.endDate ?? null,
          record.notes,
          record.manualSponsorshipAmount || 0,
          record.currency || 'USD',
          record.contactDetails || '',
          record.paymentStatus || 'pending',
          record.paymentDate ?? null,
          record.createdAt,
          record.updatedAt
        )
        .run();
    } catch (err) {
      if (!isMissingColumnError(err, 'contact_details') && !isMissingColumnError(err, 'payment_status')) {
        throw err;
      }
      await this.db
        .prepare(
          `INSERT INTO ad_campaigns (id, name, advertiser, status, start_date, end_date, notes, manual_sponsorship_amount, currency, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name, advertiser=excluded.advertiser, status=excluded.status, start_date=excluded.start_date,
             end_date=excluded.end_date, notes=excluded.notes, manual_sponsorship_amount=excluded.manual_sponsorship_amount,
             currency=excluded.currency, updated_at=excluded.updated_at`
        )
        .bind(
          record.id,
          record.name,
          record.advertiser,
          record.status,
          record.startDate ?? null,
          record.endDate ?? null,
          record.notes,
          record.manualSponsorshipAmount || 0,
          record.currency || 'USD',
          record.createdAt,
          record.updatedAt
        )
        .run();
    }
    return record;
  }

  async deleteAdCampaign(id: string): Promise<void> {
    await this.db.prepare('DELETE FROM ad_campaigns WHERE id = ?').bind(id).run();
  }

  async listAdEvents(limit = 1000): Promise<AdEventRow[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM ad_events ORDER BY created_at DESC LIMIT ?')
      .bind(limit)
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      slotKey: String(r.slot_key),
      eventType: (r.event_type === 'click' ? 'click' : 'impression') as 'impression' | 'click',
      path: String(r.path),
      deviceType: String(r.device_type || 'Desktop'),
      createdAt: String(r.created_at),
    }));
  }

  async listAnalyticsEvents(limit = 2000): Promise<AnalyticsEventRow[]> {
    const { results } = await this.db
      .prepare('SELECT * FROM analytics_events ORDER BY created_at DESC LIMIT ?')
      .bind(limit)
      .all<Record<string, unknown>>();
    return results.map((r) => ({
      id: String(r.id),
      eventType: String(r.event_type || 'pageview'),
      path: String(r.path),
      entityType: r.entity_type ? String(r.entity_type) : null,
      entitySlug: r.entity_slug ? String(r.entity_slug) : null,
      visitorHash: String(r.visitor_hash || ''),
      referrerSource: String(r.referrer_source || 'Direct'),
      deviceType: String(r.device_type || 'Desktop'),
      durationSeconds: Number(r.duration_seconds || 0),
      createdAt: String(r.created_at),
    }));
  }

  async getAdminPreferences(userEmail: string): Promise<AdminUiPreferences> {
    const defaults = getDefaultAdminUiPreferences();
    try {
      const row = await this.db
        .prepare('SELECT prefs_json FROM admin_preferences WHERE LOWER(user_email) = LOWER(?)')
        .bind(userEmail)
        .first<{ prefs_json?: string }>();
      if (!row?.prefs_json) return defaults;
      return { ...defaults, ...(JSON.parse(row.prefs_json) as Partial<AdminUiPreferences>) };
    } catch {
      return defaults;
    }
  }

  async saveAdminPreferences(userEmail: string, prefs: AdminUiPreferences): Promise<AdminUiPreferences> {
    const now = new Date().toISOString();
    await this.db
      .prepare(
        `INSERT INTO admin_preferences (user_email, prefs_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(user_email) DO UPDATE SET prefs_json=excluded.prefs_json, updated_at=excluded.updated_at`
      )
      .bind(userEmail.toLowerCase(), JSON.stringify(prefs), now)
      .run();
    return prefs;
  }
}
