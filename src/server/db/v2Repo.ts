import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_V2_SITE_CONFIG, mergeV2SiteConfig } from '../../shared/v2Defaults';
import type {
  GuestbookEntryRecord,
  LifeLatelyItemRecord,
  LiteratureWorkRecord,
  SocialPostRecord,
  TranslationOverrideRecord,
  TravelBudgetItem,
  TravelDestinationRecord,
  TravelItineraryDay,
  V2SiteConfig,
  WebsiteVersionKey,
  WebsiteVersionRecord,
  WebsiteVersionRevisionRecord,
  WebsiteVersionStatus,
} from '../../shared/v2Types';
import type { UnifiedSqlDb } from './communicationRepo';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function isMissingTableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.toLowerCase().includes('no such table');
}

export function ensureV2SqliteSchema(sqlite: DatabaseSync): void {
  const migPath = path.resolve(process.cwd(), 'migrations/0008_v2_himalayan_editorial.sql');
  if (fs.existsSync(migPath)) {
    const sql = fs.readFileSync(migPath, 'utf8');
    sqlite.exec(sql);
  }
}

export class V2Repository {
  constructor(private db: UnifiedSqlDb) {}

  // ==================== WEBSITE VERSION MANAGER ====================
  async getVersions(): Promise<WebsiteVersionRecord[]> {
    try {
      const rows = await this.db.all<Record<string, unknown>>(
        'SELECT * FROM website_versions ORDER BY version_key ASC'
      );
      if (rows.length === 0) {
        return this.defaultVersionRecords();
      }
      return rows.map((r) => this.mapVersionRow(r));
    } catch (err) {
      if (isMissingTableError(err)) return this.defaultVersionRecords();
      throw err;
    }
  }

  private defaultVersionRecords(): WebsiteVersionRecord[] {
    const now = new Date().toISOString();
    return [
      {
        id: 'ver-v2',
        versionKey: 'v2',
        label: 'Salikram Timalsina — Digital Space',
        description: 'Official website configuration (Version 1.0.0).',
        status: 'active',
        isActive: true,
        config: DEFAULT_V2_SITE_CONFIG,
        draftConfig: DEFAULT_V2_SITE_CONFIG,
        scheduledAt: null,
        publishedAt: now,
        updatedBy: 'system',
        createdAt: now,
        updatedAt: now,
      },
    ];
  }

  private mapVersionRow(r: Record<string, unknown>): WebsiteVersionRecord {
    return {
      id: String(r.id),
      versionKey: (String(r.version_key) === 'v2' ? 'v2' : 'v1') as WebsiteVersionKey,
      label: String(r.label || ''),
      description: String(r.description || ''),
      status: String(r.status || 'draft') as WebsiteVersionStatus,
      isActive: Number(r.is_active || 0) === 1,
      config: safeJsonParse<Partial<V2SiteConfig>>(r.config_json as string, {}),
      draftConfig: safeJsonParse<Partial<V2SiteConfig>>(r.draft_config_json as string, {}),
      scheduledAt: (r.scheduled_at as string) || null,
      publishedAt: (r.published_at as string) || null,
      updatedBy: String(r.updated_by || 'system'),
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  }

  async getActiveVersionSummary(): Promise<{
    activeVersion: WebsiteVersionKey;
    v2Status: WebsiteVersionStatus;
    v2ScheduledAt: string | null;
    v2Config: V2SiteConfig;
  }> {
    const versions = await this.getVersions();
    const active = versions.find((v) => v.isActive) || versions[0];
    const v2 = versions.find((v) => v.versionKey === 'v2');
    const v2Config = mergeV2SiteConfig(
      v2 && Object.keys(v2.config || {}).length > 0 ? v2.config : DEFAULT_V2_SITE_CONFIG
    );
    return {
      activeVersion: active?.versionKey === 'v2' ? 'v2' : 'v1',
      v2Status: v2?.status || 'draft',
      v2ScheduledAt: v2?.scheduledAt || null,
      v2Config,
    };
  }

  async getV2DraftConfig(): Promise<V2SiteConfig> {
    const versions = await this.getVersions();
    const v2 = versions.find((v) => v.versionKey === 'v2');
    const source =
      v2 && Object.keys(v2.draftConfig || {}).length > 0
        ? v2.draftConfig
        : v2?.config || DEFAULT_V2_SITE_CONFIG;
    return mergeV2SiteConfig(source);
  }

  async saveV2DraftConfig(
    patch: Partial<V2SiteConfig>,
    actorEmail: string,
    note = 'Updated site draft configuration'
  ): Promise<V2SiteConfig> {
    const now = new Date().toISOString();
    const current = await this.getV2DraftConfig();
    const merged = mergeV2SiteConfig({
      ...current,
      ...patch,
      welcome: { ...current.welcome, ...(patch.welcome || {}) },
      clockWeather: { ...current.clockWeather, ...(patch.clockWeather || {}) },
      about: { ...current.about, ...(patch.about || {}) },
      assets: { ...current.assets, ...(patch.assets || {}) },
    });
    const res = await this.db.run(
      `UPDATE website_versions
       SET draft_config_json = ?, updated_by = ?, updated_at = ?
       WHERE version_key = 'v2'`,
      [JSON.stringify(merged), actorEmail, now]
    );
    if (!res || Number((res as { changes?: number }).changes ?? 1) === 0) {
      await this.db.run(
        `INSERT OR REPLACE INTO website_versions (id, version_key, label, description, status, is_active, config_json, draft_config_json, scheduled_at, published_at, updated_by, created_at, updated_at)
         VALUES ('ver-v2', 'v2', 'Salikram Timalsina — Digital Space', 'Official website configuration (Version 1.0.0).', 'active', 1, ?, ?, NULL, ?, ?, ?, ?)`,
        [JSON.stringify(merged), JSON.stringify(merged), now, actorEmail, now, now]
      );
    }
    await this.appendVersionRevision('v2', 'save_draft', merged as unknown as Record<string, unknown>, actorEmail, note);
    return merged;
  }

  async getSiteConfigBundle(): Promise<{
    siteName: string;
    version: string;
    liveConfig: V2SiteConfig;
    draftConfig: V2SiteConfig;
    revisions: WebsiteVersionRevisionRecord[];
  }> {
    const [versions, draftConfig, revisions] = await Promise.all([
      this.getVersions(),
      this.getV2DraftConfig(),
      this.listVersionRevisions(30),
    ]);
    const row = versions.find((v) => v.versionKey === 'v2');
    const liveConfig = mergeV2SiteConfig(
      row && Object.keys(row.config || {}).length > 0 ? row.config : DEFAULT_V2_SITE_CONFIG
    );
    return {
      siteName: 'Salikram Timalsina — Digital Space',
      version: '1.0.0',
      liveConfig,
      draftConfig,
      revisions,
    };
  }

  async publishSiteConfig(
    patch: Partial<V2SiteConfig> | undefined,
    actorEmail: string,
    note = 'Published website configuration live'
  ): Promise<{ liveConfig: V2SiteConfig; draftConfig: V2SiteConfig; publishedAt: string }> {
    const now = new Date().toISOString();
    const base = await this.getV2DraftConfig();
    const nextConfig = patch
      ? mergeV2SiteConfig({
          ...base,
          ...patch,
          welcome: { ...base.welcome, ...(patch.welcome || {}) },
          clockWeather: { ...base.clockWeather, ...(patch.clockWeather || {}) },
          about: { ...base.about, ...(patch.about || {}) },
          assets: { ...base.assets, ...(patch.assets || {}) },
        })
      : base;
    await this.db.run(
      `UPDATE website_versions
       SET is_active = 1, status = 'active', config_json = ?, draft_config_json = ?,
           label = 'Salikram Timalsina — Digital Space',
           scheduled_at = NULL, published_at = ?, updated_by = ?, updated_at = ?
       WHERE version_key = 'v2'`,
      [JSON.stringify(nextConfig), JSON.stringify(nextConfig), now, actorEmail, now]
    );
    await this.appendVersionRevision(
      'v2',
      'publish',
      nextConfig as unknown as Record<string, unknown>,
      actorEmail,
      note
    );
    return { liveConfig: nextConfig, draftConfig: nextConfig, publishedAt: now };
  }

  async activateVersion(
    targetKey: WebsiteVersionKey,
    actorEmail: string,
    note = ''
  ): Promise<{ activeVersion: WebsiteVersionKey; versions: WebsiteVersionRecord[] }> {
    const now = new Date().toISOString();
    const versions = await this.getVersions();
    const currentActive = versions.find((v) => v.isActive);
    const target = versions.find((v) => v.versionKey === targetKey);

    if (currentActive) {
      await this.appendVersionRevision(
        currentActive.versionKey,
        'backup',
        { status: currentActive.status, config: currentActive.config, draftConfig: currentActive.draftConfig },
        actorEmail,
        `Pre-switch snapshot before activating ${targetKey.toUpperCase()}`
      );
    }

    // Archive previously active version without deleting it
    await this.db.run(
      `UPDATE website_versions SET is_active = 0, status = 'archived', updated_at = ? WHERE version_key != ?`,
      [now, targetKey]
    );

    if (targetKey === 'v2') {
      const nextConfig =
        target && Object.keys(target.draftConfig || {}).length > 0
          ? mergeV2SiteConfig(target.draftConfig)
          : target && Object.keys(target.config || {}).length > 0
          ? mergeV2SiteConfig(target.config)
          : DEFAULT_V2_SITE_CONFIG;
      await this.db.run(
        `UPDATE website_versions
         SET is_active = 1, status = 'active', config_json = ?, draft_config_json = ?,
             scheduled_at = NULL, published_at = ?, updated_by = ?, updated_at = ?
         WHERE version_key = 'v2'`,
        [JSON.stringify(nextConfig), JSON.stringify(nextConfig), now, actorEmail, now]
      );
      await this.appendVersionRevision(
        'v2',
        'publish',
        nextConfig as unknown as Record<string, unknown>,
        actorEmail,
        note || 'Activated Version 2.0 publicly'
      );
    } else {
      await this.db.run(
        `UPDATE website_versions
         SET is_active = 1, status = 'active', scheduled_at = NULL, published_at = ?, updated_by = ?, updated_at = ?
         WHERE version_key = 'v1'`,
        [now, actorEmail, now]
      );
      await this.db.run(
        `UPDATE website_versions SET status = 'draft', is_active = 0, updated_at = ? WHERE version_key = 'v2'`,
        [now]
      );
      await this.appendVersionRevision(
        'v1',
        'rollback',
        { restoredFrom: currentActive?.versionKey || 'v2' },
        actorEmail,
        note || 'Rolled back public site to Version 1.0'
      );
    }

    return { activeVersion: targetKey, versions: await this.getVersions() };
  }

  async scheduleV2Publish(scheduledAtIso: string, actorEmail: string, note = ''): Promise<WebsiteVersionRecord[]> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE website_versions
       SET status = CASE WHEN is_active = 1 THEN 'active' ELSE 'scheduled' END,
           scheduled_at = ?, updated_by = ?, updated_at = ?
       WHERE version_key = 'v2'`,
      [scheduledAtIso, actorEmail, now]
    );
    await this.appendVersionRevision('v2', 'schedule', { scheduledAt: scheduledAtIso }, actorEmail, note || 'Scheduled V2 launch');
    return this.getVersions();
  }

  async cancelV2Schedule(actorEmail: string): Promise<WebsiteVersionRecord[]> {
    const now = new Date().toISOString();
    await this.db.run(
      `UPDATE website_versions
       SET status = CASE WHEN is_active = 1 THEN 'active' ELSE 'draft' END,
           scheduled_at = NULL, updated_by = ?, updated_at = ?
       WHERE version_key = 'v2'`,
      [actorEmail, now]
    );
    await this.appendVersionRevision('v2', 'cancel_schedule', {}, actorEmail, 'Cancelled scheduled V2 launch');
    return this.getVersions();
  }

  async promoteScheduledVersionIfDue(nowIso: string): Promise<boolean> {
    try {
      const v2 = await this.db.first<Record<string, unknown>>(
        "SELECT * FROM website_versions WHERE version_key = 'v2' AND status = 'scheduled' AND scheduled_at IS NOT NULL"
      );
      if (!v2 || !v2.scheduled_at) return false;
      if (String(v2.scheduled_at) <= nowIso) {
        await this.activateVersion('v2', 'scheduler', `Scheduled launch executed at ${nowIso}`);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async appendVersionRevision(
    versionKey: WebsiteVersionKey,
    action: WebsiteVersionRevisionRecord['action'],
    snapshot: Record<string, unknown>,
    actorEmail: string,
    note: string
  ): Promise<void> {
    try {
      const row = await this.db.first<{ max_rev: number }>(
        'SELECT COALESCE(MAX(revision_number), 0) AS max_rev FROM website_version_revisions WHERE version_key = ?',
        [versionKey]
      );
      const nextRev = Number(row?.max_rev || 0) + 1;
      await this.db.run(
        `INSERT INTO website_version_revisions (id, version_key, revision_number, action, snapshot_json, actor_email, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [`vrev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, versionKey, nextRev, action, JSON.stringify(snapshot), actorEmail, note, new Date().toISOString()]
      );
    } catch {
      // safe no-op if migration pending
    }
  }

  async listVersionRevisions(limit = 30): Promise<WebsiteVersionRevisionRecord[]> {
    try {
      const rows = await this.db.all<Record<string, unknown>>(
        'SELECT * FROM website_version_revisions ORDER BY created_at DESC LIMIT ?',
        [limit]
      );
      return rows.map((r) => ({
        id: String(r.id),
        versionKey: (String(r.version_key) === 'v2' ? 'v2' : 'v1') as WebsiteVersionKey,
        revisionNumber: Number(r.revision_number || 1),
        action: String(r.action || 'save_draft') as WebsiteVersionRevisionRecord['action'],
        snapshot: safeJsonParse<Record<string, unknown>>(r.snapshot_json as string, {}),
        actorEmail: String(r.actor_email || ''),
        note: String(r.note || ''),
        createdAt: String(r.created_at || ''),
      }));
    } catch {
      return [];
    }
  }

  // ==================== LITERATURE ====================
  private mapLiterature(r: Record<string, unknown>): LiteratureWorkRecord {
    return {
      id: String(r.id),
      slug: String(r.slug),
      title: String(r.title || ''),
      titleNe: String(r.title_ne || ''),
      subtitle: String(r.subtitle || ''),
      genre: String(r.genre || 'कविता'),
      language: (String(r.language || 'ne') as 'ne' | 'en' | 'bilingual'),
      excerpt: String(r.excerpt || ''),
      body: String(r.body || ''),
      quoteHighlight: String(r.quote_highlight || ''),
      isPoetry: Number(r.is_poetry ?? 1) === 1,
      coverImage: String(r.cover_image || ''),
      authorName: String(r.author_name || 'Salikram Timalsina'),
      readingTime: String(r.reading_time || '2 min read'),
      featured: Number(r.featured || 0) === 1,
      status: String(r.status || 'draft') as LiteratureWorkRecord['status'],
      commentsEnabled: Number(r.comments_enabled ?? 1) === 1,
      likesCount: Number(r.likes_count || 0),
      views: Number(r.views || 0),
      seoTitle: String(r.seo_title || ''),
      seoDescription: String(r.seo_description || ''),
      publishedAt: (r.published_at as string) || null,
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  }

  async listLiterature(includeDrafts = false): Promise<LiteratureWorkRecord[]> {
    try {
      const sql = includeDrafts
        ? 'SELECT * FROM literature_works ORDER BY featured DESC, COALESCE(published_at, created_at) DESC'
        : "SELECT * FROM literature_works WHERE status = 'published' ORDER BY featured DESC, COALESCE(published_at, created_at) DESC";
      const rows = await this.db.all<Record<string, unknown>>(sql);
      return rows.map((r) => this.mapLiterature(r));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  }

  async upsertLiterature(input: Partial<LiteratureWorkRecord>): Promise<LiteratureWorkRecord> {
    const now = new Date().toISOString();
    const id = input.id || `lit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const slug = (input.slug || input.title || id)
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f-]+/g, '-')
      .replace(/^-+|-+$/g, '') || id;
    const status = input.status || 'draft';
    const publishedAt = status === 'published' ? input.publishedAt || now.slice(0, 10) : input.publishedAt || null;

    await this.db.run(
      `INSERT INTO literature_works (
        id, slug, title, title_ne, subtitle, genre, language, excerpt, body, quote_highlight,
        is_poetry, cover_image, author_name, reading_time, featured, status, comments_enabled,
        likes_count, views, seo_title, seo_description, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        slug=excluded.slug, title=excluded.title, title_ne=excluded.title_ne, subtitle=excluded.subtitle,
        genre=excluded.genre, language=excluded.language, excerpt=excluded.excerpt, body=excluded.body,
        quote_highlight=excluded.quote_highlight, is_poetry=excluded.is_poetry, cover_image=excluded.cover_image,
        author_name=excluded.author_name, reading_time=excluded.reading_time, featured=excluded.featured,
        status=excluded.status, comments_enabled=excluded.comments_enabled, seo_title=excluded.seo_title,
        seo_description=excluded.seo_description, published_at=excluded.published_at, updated_at=excluded.updated_at`,
      [
        id, slug, input.title || '', input.titleNe || '', input.subtitle || '', input.genre || 'कविता',
        input.language || 'ne', input.excerpt || '', input.body || '', input.quoteHighlight || '',
        input.isPoetry === false ? 0 : 1, input.coverImage || '', input.authorName || 'Salikram Timalsina',
        input.readingTime || '2 min read', input.featured ? 1 : 0, status,
        input.commentsEnabled === false ? 0 : 1, Number(input.likesCount || 0), Number(input.views || 0),
        input.seoTitle || '', input.seoDescription || '', publishedAt, input.createdAt || now, now,
      ]
    );
    const saved = await this.db.first<Record<string, unknown>>('SELECT * FROM literature_works WHERE id = ?', [id]);
    return this.mapLiterature(saved!);
  }

  async deleteLiterature(id: string): Promise<void> {
    await this.db.run('DELETE FROM literature_works WHERE id = ?', [id]);
  }

  async likeLiterature(slug: string): Promise<number> {
    await this.db.run('UPDATE literature_works SET likes_count = likes_count + 1 WHERE slug = ?', [slug]);
    const row = await this.db.first<{ likes_count: number }>('SELECT likes_count FROM literature_works WHERE slug = ?', [slug]);
    return Number(row?.likes_count || 0);
  }

  // ==================== TRAVEL ====================
  private mapTravel(r: Record<string, unknown>): TravelDestinationRecord {
    return {
      id: String(r.id),
      slug: String(r.slug),
      name: String(r.name || ''),
      nameNe: String(r.name_ne || ''),
      region: String(r.region || ''),
      country: String(r.country || 'Nepal'),
      latitude: Number(r.latitude || 27.7172),
      longitude: Number(r.longitude || 85.324),
      coverImage: String(r.cover_image || ''),
      summary: String(r.summary || ''),
      storyHtml: String(r.story_html || ''),
      duration: String(r.duration || ''),
      difficulty: String(r.difficulty || 'Moderate'),
      altitude: String(r.altitude || ''),
      bestSeason: String(r.best_season || ''),
      estimatedBudget: String(r.estimated_budget || ''),
      distance: String(r.distance || ''),
      itinerary: safeJsonParse<TravelItineraryDay[]>(r.itinerary_json as string, []),
      budget: safeJsonParse<TravelBudgetItem[]>(r.budget_json as string, []),
      linkedGallerySlug: String(r.linked_gallery_slug || ''),
      linkedVideoSlug: String(r.linked_video_slug || ''),
      linkedArticleSlug: String(r.linked_article_slug || ''),
      featured: Number(r.featured || 0) === 1,
      status: String(r.status || 'draft') as TravelDestinationRecord['status'],
      sortOrder: Number(r.sort_order || 0),
      publishedAt: (r.published_at as string) || null,
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  }

  async listTravel(includeDrafts = false): Promise<TravelDestinationRecord[]> {
    try {
      const sql = includeDrafts
        ? 'SELECT * FROM travel_destinations ORDER BY sort_order ASC, created_at DESC'
        : "SELECT * FROM travel_destinations WHERE status = 'published' ORDER BY sort_order ASC, created_at DESC";
      const rows = await this.db.all<Record<string, unknown>>(sql);
      return rows.map((r) => this.mapTravel(r));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  }

  async upsertTravel(input: Partial<TravelDestinationRecord>): Promise<TravelDestinationRecord> {
    const now = new Date().toISOString();
    const id = input.id || `trv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const slug = (input.slug || input.name || id)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || id;
    const status = input.status || 'draft';
    await this.db.run(
      `INSERT INTO travel_destinations (
        id, slug, name, name_ne, region, country, latitude, longitude, cover_image, summary,
        story_html, duration, difficulty, altitude, best_season, estimated_budget, distance,
        itinerary_json, budget_json, linked_gallery_slug, linked_video_slug, linked_article_slug,
        featured, status, sort_order, published_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        slug=excluded.slug, name=excluded.name, name_ne=excluded.name_ne, region=excluded.region,
        country=excluded.country, latitude=excluded.latitude, longitude=excluded.longitude,
        cover_image=excluded.cover_image, summary=excluded.summary, story_html=excluded.story_html,
        duration=excluded.duration, difficulty=excluded.difficulty, altitude=excluded.altitude,
        best_season=excluded.best_season, estimated_budget=excluded.estimated_budget, distance=excluded.distance,
        itinerary_json=excluded.itinerary_json, budget_json=excluded.budget_json,
        linked_gallery_slug=excluded.linked_gallery_slug, linked_video_slug=excluded.linked_video_slug,
        linked_article_slug=excluded.linked_article_slug, featured=excluded.featured,
        status=excluded.status, sort_order=excluded.sort_order, published_at=excluded.published_at, updated_at=excluded.updated_at`,
      [
        id, slug, input.name || '', input.nameNe || '', input.region || '', input.country || 'Nepal',
        Number(input.latitude ?? 27.7172), Number(input.longitude ?? 85.324), input.coverImage || '',
        input.summary || '', input.storyHtml || '', input.duration || '', input.difficulty || 'Moderate',
        input.altitude || '', input.bestSeason || '', input.estimatedBudget || '', input.distance || '',
        JSON.stringify(input.itinerary || []), JSON.stringify(input.budget || []),
        input.linkedGallerySlug || '', input.linkedVideoSlug || '', input.linkedArticleSlug || '',
        input.featured ? 1 : 0, status, Number(input.sortOrder || 0),
        status === 'published' ? input.publishedAt || now.slice(0, 10) : input.publishedAt || null,
        input.createdAt || now, now,
      ]
    );
    const saved = await this.db.first<Record<string, unknown>>('SELECT * FROM travel_destinations WHERE id = ?', [id]);
    return this.mapTravel(saved!);
  }

  async deleteTravel(id: string): Promise<void> {
    await this.db.run('DELETE FROM travel_destinations WHERE id = ?', [id]);
  }

  // ==================== SOCIAL WALL ====================
  private mapSocial(r: Record<string, unknown>): SocialPostRecord {
    return {
      id: String(r.id),
      platform: String(r.platform || 'instagram') as SocialPostRecord['platform'],
      handle: String(r.handle || ''),
      caption: String(r.caption || ''),
      postUrl: String(r.post_url || ''),
      mediaUrl: String(r.media_url || ''),
      embedHtml: String(r.embed_html || ''),
      postType: String(r.post_type || 'photo') as SocialPostRecord['postType'],
      postedAt: (r.posted_at as string) || null,
      likesLabel: String(r.likes_label || ''),
      featured: Number(r.featured || 0) === 1,
      status: String(r.status || 'draft') as SocialPostRecord['status'],
      sortOrder: Number(r.sort_order || 0),
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  }

  async listSocialPosts(includeDrafts = false): Promise<SocialPostRecord[]> {
    try {
      const sql = includeDrafts
        ? 'SELECT * FROM social_posts ORDER BY sort_order ASC, created_at DESC'
        : "SELECT * FROM social_posts WHERE status = 'published' ORDER BY sort_order ASC, created_at DESC";
      const rows = await this.db.all<Record<string, unknown>>(sql);
      return rows.map((r) => this.mapSocial(r));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  }

  async upsertSocialPost(input: Partial<SocialPostRecord>): Promise<SocialPostRecord> {
    const now = new Date().toISOString();
    const id = input.id || `soc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await this.db.run(
      `INSERT INTO social_posts (
        id, platform, handle, caption, post_url, media_url, embed_html, post_type,
        posted_at, likes_label, featured, status, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        platform=excluded.platform, handle=excluded.handle, caption=excluded.caption,
        post_url=excluded.post_url, media_url=excluded.media_url, embed_html=excluded.embed_html,
        post_type=excluded.post_type, posted_at=excluded.posted_at, likes_label=excluded.likes_label,
        featured=excluded.featured, status=excluded.status, sort_order=excluded.sort_order, updated_at=excluded.updated_at`,
      [
        id, input.platform || 'instagram', input.handle || '', input.caption || '', input.postUrl || '',
        input.mediaUrl || '', input.embedHtml || '', input.postType || 'photo',
        input.postedAt || now.slice(0, 10), input.likesLabel || '', input.featured ? 1 : 0,
        input.status || 'draft', Number(input.sortOrder || 0), input.createdAt || now, now,
      ]
    );
    const saved = await this.db.first<Record<string, unknown>>('SELECT * FROM social_posts WHERE id = ?', [id]);
    return this.mapSocial(saved!);
  }

  async deleteSocialPost(id: string): Promise<void> {
    await this.db.run('DELETE FROM social_posts WHERE id = ?', [id]);
  }

  // ==================== GUESTBOOK ====================
  private mapGuestbook(r: Record<string, unknown>, includeEmail: boolean): GuestbookEntryRecord {
    return {
      id: String(r.id),
      name: String(r.name || ''),
      ...(includeEmail ? { email: String(r.email || '') } : {}),
      location: String(r.location || ''),
      avatarUrl: String(r.avatar_url || ''),
      message: String(r.message || ''),
      adminReply: String(r.admin_reply || ''),
      status: String(r.status || 'pending') as GuestbookEntryRecord['status'],
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  }

  async listGuestbook(onlyApproved = true): Promise<GuestbookEntryRecord[]> {
    try {
      const sql = onlyApproved
        ? "SELECT * FROM guestbook_entries WHERE status = 'approved' ORDER BY created_at DESC LIMIT 100"
        : 'SELECT * FROM guestbook_entries ORDER BY created_at DESC LIMIT 200';
      const rows = await this.db.all<Record<string, unknown>>(sql);
      return rows.map((r) => this.mapGuestbook(r, !onlyApproved));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  }

  async createGuestbookEntry(input: { name: string; email?: string; location?: string; message: string }): Promise<GuestbookEntryRecord> {
    const now = new Date().toISOString();
    const id = `gb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await this.db.run(
      `INSERT INTO guestbook_entries (id, name, email, location, avatar_url, message, admin_reply, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', ?, '', 'pending', ?, ?)`,
      [id, input.name.trim().slice(0, 80), (input.email || '').trim().slice(0, 120), (input.location || '').trim().slice(0, 80), input.message.trim().slice(0, 1000), now, now]
    );
    const saved = await this.db.first<Record<string, unknown>>('SELECT * FROM guestbook_entries WHERE id = ?', [id]);
    return this.mapGuestbook(saved!, false);
  }

  async updateGuestbookEntry(id: string, patch: { status?: GuestbookEntryRecord['status']; adminReply?: string }): Promise<GuestbookEntryRecord | null> {
    const now = new Date().toISOString();
    const existing = await this.db.first<Record<string, unknown>>('SELECT * FROM guestbook_entries WHERE id = ?', [id]);
    if (!existing) return null;
    await this.db.run(
      'UPDATE guestbook_entries SET status = ?, admin_reply = ?, updated_at = ? WHERE id = ?',
      [patch.status || String(existing.status), patch.adminReply ?? String(existing.admin_reply || ''), now, id]
    );
    const updated = await this.db.first<Record<string, unknown>>('SELECT * FROM guestbook_entries WHERE id = ?', [id]);
    return updated ? this.mapGuestbook(updated, true) : null;
  }

  async deleteGuestbookEntry(id: string): Promise<void> {
    await this.db.run('DELETE FROM guestbook_entries WHERE id = ?', [id]);
  }

  // ==================== LIFE LATELY ====================
  private mapLifeLately(r: Record<string, unknown>): LifeLatelyItemRecord {
    return {
      id: String(r.id),
      itemType: String(r.item_type || 'reading') as LifeLatelyItemRecord['itemType'],
      title: String(r.title || ''),
      titleNe: String(r.title_ne || ''),
      subtitle: String(r.subtitle || ''),
      description: String(r.description || ''),
      imageUrl: String(r.image_url || ''),
      mediaUrl: String(r.media_url || ''),
      href: String(r.href || ''),
      meta: safeJsonParse<Record<string, unknown>>(r.meta_json as string, {}),
      progressPercent: Number(r.progress_percent || 0),
      displayDate: String(r.display_date || ''),
      featured: Number(r.featured || 0) === 1,
      status: String(r.status || 'draft') as LifeLatelyItemRecord['status'],
      sortOrder: Number(r.sort_order || 0),
      createdAt: String(r.created_at || ''),
      updatedAt: String(r.updated_at || ''),
    };
  }

  async listLifeLately(includeDrafts = false): Promise<LifeLatelyItemRecord[]> {
    try {
      const sql = includeDrafts
        ? 'SELECT * FROM life_lately_items ORDER BY item_type ASC, sort_order ASC, created_at DESC'
        : "SELECT * FROM life_lately_items WHERE status = 'published' ORDER BY item_type ASC, sort_order ASC, created_at DESC";
      const rows = await this.db.all<Record<string, unknown>>(sql);
      return rows.map((r) => this.mapLifeLately(r));
    } catch (err) {
      if (isMissingTableError(err)) return [];
      throw err;
    }
  }

  async upsertLifeLately(input: Partial<LifeLatelyItemRecord>): Promise<LifeLatelyItemRecord> {
    const now = new Date().toISOString();
    const id = input.id || `ll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await this.db.run(
      `INSERT INTO life_lately_items (
        id, item_type, title, title_ne, subtitle, description, image_url, media_url, href,
        meta_json, progress_percent, display_date, featured, status, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        item_type=excluded.item_type, title=excluded.title, title_ne=excluded.title_ne,
        subtitle=excluded.subtitle, description=excluded.description, image_url=excluded.image_url,
        media_url=excluded.media_url, href=excluded.href, meta_json=excluded.meta_json,
        progress_percent=excluded.progress_percent, display_date=excluded.display_date,
        featured=excluded.featured, status=excluded.status, sort_order=excluded.sort_order, updated_at=excluded.updated_at`,
      [
        id, input.itemType || 'reading', input.title || '', input.titleNe || '', input.subtitle || '',
        input.description || '', input.imageUrl || '', input.mediaUrl || '', input.href || '',
        JSON.stringify(input.meta || {}), Math.max(0, Math.min(100, Number(input.progressPercent || 0))),
        input.displayDate || '', input.featured ? 1 : 0, input.status || 'draft',
        Number(input.sortOrder || 0), input.createdAt || now, now,
      ]
    );
    const saved = await this.db.first<Record<string, unknown>>('SELECT * FROM life_lately_items WHERE id = ?', [id]);
    return this.mapLifeLately(saved!);
  }

  async deleteLifeLately(id: string): Promise<void> {
    await this.db.run('DELETE FROM life_lately_items WHERE id = ?', [id]);
  }

  // ==================== TRANSLATIONS ====================
  async getTranslationsMap(): Promise<Record<'en' | 'ne', Record<string, string>>> {
    const out: Record<'en' | 'ne', Record<string, string>> = { en: {}, ne: {} };
    try {
      const rows = await this.db.all<Record<string, unknown>>('SELECT locale, translation_key, value FROM i18n_translations');
      for (const r of rows) {
        const loc = String(r.locale) === 'ne' ? 'ne' : 'en';
        out[loc][String(r.translation_key)] = String(r.value || '');
      }
      return out;
    } catch {
      return out;
    }
  }

  async listTranslationOverrides(): Promise<TranslationOverrideRecord[]> {
    try {
      const rows = await this.db.all<Record<string, unknown>>('SELECT * FROM i18n_translations ORDER BY translation_key ASC, locale ASC');
      return rows.map((r) => ({
        id: String(r.id),
        locale: String(r.locale) === 'ne' ? 'ne' : 'en',
        translationKey: String(r.translation_key),
        value: String(r.value || ''),
        updatedBy: String(r.updated_by || ''),
        updatedAt: String(r.updated_at || ''),
      }));
    } catch {
      return [];
    }
  }

  async upsertTranslation(locale: 'en' | 'ne', key: string, value: string, actorEmail: string): Promise<void> {
    const now = new Date().toISOString();
    const id = `tr-${locale}-${key}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    await this.db.run(
      `INSERT INTO i18n_translations (id, locale, translation_key, value, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(locale, translation_key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at`,
      [id, locale, key, value, actorEmail, now]
    );
  }
}
