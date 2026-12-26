import { buildAdsTxt, mergeAdvertisementSettings } from '../shared/adsLogic';
import { buildContentSummaryRows } from '../shared/cmsLogic';
import { scanDemoCandidates, type DemoEntityType } from '../shared/demoCleanup';
import { computeReadingStats, extractHeadingsAndInjectIds, sanitizeCmsUrl, sanitizeRichArticleHtml } from '../shared/htmlSanitizer';
import { SALIKRAM_ASSET_URLS } from '../shared/salikramTemplateAssets';
import { getDefaultTemplateDesign, mergeTemplateDesign } from '../shared/templateDefaults';
import type {
  AdCampaignRecord,
  AdItemRecord,
  AdminUiPreferences,
  AdvertisementSettings,
  AnalyticsRangePreset,
  ArticleRecord,
  ArticleRevisionRecord,
  CategoryRecord,
  SiteSettings,
  TagRecord,
  TemplateDesignConfig,
  UserRecord,
} from '../shared/types';
import type { CmsRepository } from './db/repository';

export interface HandlerResult {
  status: number;
  body: unknown;
}

function cleanSlug(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f-]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export async function buildEnhancedOverviewPayload(repo: CmsRepository, isDemoMode = false) {
  const [
    articles,
    pages,
    videos,
    albums,
    docs,
    comments,
    messages,
    logs,
    ads,
    adItems,
    media,
    backups,
    settings,
    announcements,
    subscribers,
    analyticsData,
  ] = await Promise.all([
    repo.listArticles(),
    repo.listPages(true),
    repo.listVideos(true),
    repo.listGalleryAlbums(true),
    repo.listDocuments(true),
    repo.listComments(),
    repo.listMessages(),
    repo.listAuditLogs(25),
    repo.listAdSlots(),
    repo.listAdItems(),
    repo.listMedia(),
    repo.listBackups(),
    repo.getSiteSettings(),
    repo.listAnnouncements(false),
    repo.listSubscribers(),
    repo.getAnalyticsSummary(),
  ]);

  const adsConfig = mergeAdvertisementSettings(settings.adsConfig);
  const placementsList = Object.values(adsConfig.placements || {});
  const enabledPlacements = adsConfig.masterEnabled ? placementsList.filter((p) => p.enabled).length : 0;
  const activeAdsCount = adItems.filter((a) => a.status === 'active').length;
  const totalImpressions =
    adItems.reduce((sum, a) => sum + (a.impressions || 0), 0) + ads.reduce((sum, s) => sum + (s.impressions || 0), 0);
  const totalClicks = adItems.reduce((sum, a) => sum + (a.clicks || 0), 0) + ads.reduce((sum, s) => sum + (s.clicks || 0), 0);

  const photoCount = albums.reduce((s, al) => s + (al.photoCount || 0), 0);
  const storageBytes = media.reduce((s, m) => s + (m.sizeBytes || 0), 0);

  const calendarEvents = [
    ...articles
      .filter((a) => a.status === 'scheduled' && a.scheduledAt)
      .map((a) => ({
        id: `cal-art-${a.id}`,
        title: 'Scheduled Article',
        subtitle: a.title,
        dateIso: a.scheduledAt!,
        kind: 'article' as const,
      })),
    ...announcements
      .filter((an) => an.active && an.startsAt)
      .map((an) => ({
        id: `cal-ann-${an.id}`,
        title: 'Announcement',
        subtitle: an.text,
        dateIso: an.startsAt!,
        kind: 'announcement' as const,
      })),
    ...(settings.maintenance?.startsAtIso && settings.maintenance.enabled
      ? [
          {
            id: 'cal-maint-1',
            title: 'Maintenance Window',
            subtitle: settings.maintenance.heading,
            dateIso: settings.maintenance.startsAtIso,
            kind: 'maintenance' as const,
          },
        ]
      : []),
  ];

  const contentSummary = buildContentSummaryRows({
    articles,
    pages,
    videos,
    albums,
    documents: docs,
    announcements,
    comments,
    messages,
    subscribers,
    adItems,
    adSlots: ads,
  });

  const adsenseConfigured = Boolean(adsConfig.adsense.enabled && adsConfig.adsense.publisherId?.trim());
  const ctr = totalImpressions > 0 ? `${((totalClicks / totalImpressions) * 100).toFixed(2)}%` : '0.00%';

  return {
    isDemoMode,
    kpis: {
      totalArticles: articles.length,
      publishedArticles: articles.filter((a) => a.status === 'published').length,
      draftArticles: articles.filter((a) => a.status === 'draft' && a.workflowState !== 'pending_review').length,
      scheduledArticles: articles.filter((a) => a.status === 'scheduled').length,
      pendingReviewArticles: articles.filter((a) => a.workflowState === 'pending_review').length,
      totalPages: pages.length,
      totalVideos: videos.length,
      galleryAlbums: albums.length,
      galleryPhotos: photoCount,
      documents: docs.length,
      mediaAssets: media.length,
      commentsTotal: comments.length,
      pendingComments: comments.filter((c) => c.status === 'pending').length,
      unreadMessages: messages.filter((m) => m.status === 'unread').length,
      subscribersCount: subscribers.filter((s) => s.status === 'verified').length,
      activeAdsCount,
      enabledAdPlacements: enabledPlacements,
      totalAdPlacements: placementsList.length,
      totalImpressions,
      totalClicks,
    },
    contentSummary,
    analytics: analyticsData.analytics,
    earnings: {
      ...analyticsData.earnings,
      adsenseConfigured,
      monetizationActive: adsConfig.masterEnabled && (activeAdsCount > 0 || adsenseConfigured),
      estimatedEarnings: adsenseConfigured ? 'Managed in AdSense' : 'Not Configured',
      todayEarnings: adsenseConfigured ? 'Managed in AdSense' : 'Not Configured',
      monthlyEarnings: adsenseConfigured ? 'Managed in AdSense' : 'Not Configured',
      impressions: totalImpressions.toLocaleString('en-US'),
      clicks: totalClicks.toLocaleString('en-US'),
      ctr,
      rpm: adsenseConfigured ? 'Managed in AdSense' : 'Not Configured',
    },
    storageBytes,
    mediaCount: media.length,
    latestBackupAt: backups[0]?.createdAt || null,
    lastUpdatedAt: new Date().toISOString(),
    pendingUpdatesCount:
      comments.filter((c) => c.status === 'pending').length +
      messages.filter((m) => m.status === 'unread').length +
      articles.filter((a) => a.status === 'scheduled' || a.workflowState === 'pending_review').length,
    calendarEvents,
    recentArticles: articles.slice(0, 8),
    recentComments: comments,
    recentMessages: messages,
    auditLogs: logs,
    adSlots: ads,
  };
}

export async function handlePhase2AdminRoute(params: {
  repo: CmsRepository;
  user: UserRecord;
  method: string;
  pathname: string;
  url: URL;
  readJson: <T>() => Promise<T>;
  envFlags?: {
    cfAccessConfigured?: boolean;
    cfAccessTeamDomain?: string;
    turnstileConfigured?: boolean;
    emailConfigured?: boolean;
    r2Configured?: boolean;
    runtime?: string;
  };
}): Promise<HandlerResult | null> {
  const { repo, user, method, pathname, url, readJson, envFlags } = params;

  // 1. Article Revisions, Autosave (working_draft isolation), Restore, Preview
  const artRevMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)\/revisions$/);
  if (artRevMatch && method === 'GET') {
    const articleId = decodeURIComponent(artRevMatch[1]);
    return { status: 200, body: await repo.listArticleRevisions(articleId, 30) };
  }
  if (artRevMatch && method === 'POST') {
    const articleId = decodeURIComponent(artRevMatch[1]);
    const body = await readJson<Partial<ArticleRevisionRecord>>();
    const saved = await repo.saveArticleRevision({
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      articleId,
      revisionNumber: 0,
      kind: body.kind || 'manual',
      title: String(body.title || 'Untitled'),
      subtitle: body.subtitle,
      slug: String(body.slug || articleId),
      excerpt: String(body.excerpt || ''),
      bodyHtml: sanitizeRichArticleHtml(String(body.bodyHtml || '')),
      meta: body.meta,
      editorEmail: user.email,
      editorName: user.name,
      note: body.note || 'Manual revision snapshot',
      createdAt: new Date().toISOString(),
    });
    return { status: 201, body: saved };
  }

  const artAutosaveMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)\/autosave$/);
  if (artAutosaveMatch && method === 'POST') {
    const articleId = decodeURIComponent(artAutosaveMatch[1]);
    const body = await readJson<Partial<ArticleRecord> & { manual?: boolean }>();
    const existingList = await repo.listArticles();
    const existing = existingList.find((a) => a.id === articleId);
    const cleanBody = sanitizeRichArticleHtml(String(body.bodyHtml ?? existing?.bodyHtml ?? ''));

    const workingFields: Record<string, unknown> = {
      category: body.category ?? existing?.category,
      tags: Array.isArray(body.tags) ? body.tags : existing?.tags,
      coverImage: body.coverImage
        ? sanitizeCmsUrl(body.coverImage) || existing?.coverImage || SALIKRAM_ASSET_URLS.banners.articles
        : existing?.coverImage,
      coverCrop: body.coverCrop ?? existing?.coverCrop,
      authorName: body.authorName ?? existing?.authorName,
      quoteText: body.quoteText ?? existing?.quoteText,
      quoteAuthor: body.quoteAuthor ?? existing?.quoteAuthor,
      featured: body.featured ?? existing?.featured,
      commentsEnabled: body.commentsEnabled ?? existing?.commentsEnabled,
      seoTitle: body.seoTitle ?? existing?.seoTitle,
      seoDescription: body.seoDescription ?? existing?.seoDescription,
      scheduledAt: body.scheduledAt ?? existing?.scheduledAt,
      workflowState: body.workflowState ?? existing?.workflowState,
    };

    const mergedMeta = {
      ...(existing?.meta || {}),
      ...(body.meta || {}),
      workingDraftFields: workingFields,
    };

    // Save isolated working_draft revision first — NEVER overwrites live published article row!
    const rev = await repo.saveArticleRevision({
      id: `wrev-${Date.now()}`,
      articleId,
      revisionNumber: 0,
      kind: 'working_draft',
      title: String(body.title ?? existing?.title ?? 'Untitled Draft'),
      subtitle: body.subtitle ?? existing?.subtitle,
      slug: String(body.slug ?? existing?.slug ?? cleanSlug(String(body.title || 'draft'))),
      excerpt: String(body.excerpt ?? existing?.excerpt ?? ''),
      bodyHtml: cleanBody,
      meta: mergedMeta,
      editorEmail: user.email,
      editorName: user.name,
      note:
        existing?.status === 'published'
          ? body.manual
            ? 'Working draft saved (live article preserved)'
            : 'Working draft autosave (live article preserved)'
          : 'Draft autosave',
      createdAt: new Date().toISOString(),
    });

    // If article does not yet exist OR is an unpublished draft (never published/scheduled), keep record synced safely
    if (!existing || existing.status === 'draft') {
      const stats = computeReadingStats(cleanBody, body.meta?.manualReadingTime);
      const nextArticle: ArticleRecord = {
        ...(existing || {
          id: articleId,
          slug: cleanSlug(String(body.slug || body.title || articleId)),
          title: String(body.title || 'Untitled Draft'),
          excerpt: String(body.excerpt || ''),
          bodyHtml: cleanBody,
          category: String(body.category || 'General'),
          tags: Array.isArray(body.tags) ? body.tags : [],
          coverImage: sanitizeCmsUrl(body.coverImage || '') || SALIKRAM_ASSET_URLS.banners.articles,
          coverCrop: body.coverCrop || 'center',
          authorName: body.authorName || user.name || 'Salikram Timalsina',
          status: 'draft',
          featured: Boolean(body.featured),
          readingTime: stats.readingTimeLabel,
          views: 0,
          commentsEnabled: body.commentsEnabled ?? true,
          publishedAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
        title: String(body.title ?? existing?.title ?? 'Untitled Draft'),
        subtitle: body.subtitle ?? existing?.subtitle,
        excerpt: String(body.excerpt ?? existing?.excerpt ?? ''),
        bodyHtml: cleanBody,
        category: String(body.category ?? existing?.category ?? 'General'),
        tags: Array.isArray(body.tags) ? body.tags : existing?.tags || [],
        coverImage: body.coverImage
          ? sanitizeCmsUrl(body.coverImage) || existing?.coverImage || SALIKRAM_ASSET_URLS.banners.articles
          : existing?.coverImage || SALIKRAM_ASSET_URLS.banners.articles,
        coverCrop: body.coverCrop ?? existing?.coverCrop ?? 'center',
        authorName: body.authorName ?? existing?.authorName ?? user.name ?? 'Salikram Timalsina',
        quoteText: body.quoteText ?? existing?.quoteText,
        quoteAuthor: body.quoteAuthor ?? existing?.quoteAuthor,
        featured: body.featured ?? existing?.featured ?? false,
        commentsEnabled: body.commentsEnabled ?? existing?.commentsEnabled ?? true,
        seoTitle: body.seoTitle ?? existing?.seoTitle,
        seoDescription: body.seoDescription ?? existing?.seoDescription,
        readingTime: stats.readingTimeLabel,
        meta: { ...(existing?.meta || {}), ...(body.meta || {}), workingDraftRevisionId: rev.id },
      };
      await repo.upsertArticle(nextArticle);
    }

    return { status: 200, body: { ok: true, revision: rev, livePreserved: existing?.status === 'published' } };
  }

  const artWorkingDraftDeleteMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)\/working-draft$/);
  if (artWorkingDraftDeleteMatch && method === 'DELETE') {
    const articleId = decodeURIComponent(artWorkingDraftDeleteMatch[1]);
    await repo.deleteWorkingDraftRevision(articleId);
    const existing = (await repo.listArticles()).find((a) => a.id === articleId);
    if (existing && (existing.meta?.workingDraftRevisionId || existing.meta?.workingDraftFields)) {
      const cleanedMeta = { ...(existing.meta || {}) };
      delete cleanedMeta.workingDraftRevisionId;
      delete cleanedMeta.workingDraftFields;
      await repo.upsertArticle({
        ...existing,
        meta: cleanedMeta,
        updatedAt: existing.updatedAt,
      });
    }
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'article.discard_working_draft',
      entityType: 'article',
      entityId: articleId,
      summary: `Discarded unpublished working draft for article "${existing?.title || articleId}"`,
      iconType: 'article',
      createdAt: 'Just now',
    });
    return { status: 200, body: { ok: true } };
  }

  const artUnpublishMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)\/unpublish$/);
  if (artUnpublishMatch && method === 'POST') {
    const articleId = decodeURIComponent(artUnpublishMatch[1]);
    const body = await readJson<{ confirm?: boolean; note?: string }>();
    if (!body.confirm) {
      return { status: 400, body: { error: 'Explicit unpublish confirmation is required.' } };
    }
    const existing = (await repo.listArticles()).find((a) => a.id === articleId);
    if (!existing) return { status: 404, body: { error: 'Article not found.' } };
    const cleanedMeta = { ...(existing.meta || {}) };
    delete cleanedMeta.workingDraftRevisionId;
    delete cleanedMeta.workingDraftFields;
    const updated = await repo.upsertArticle({
      ...existing,
      status: 'draft',
      workflowState: null,
      meta: cleanedMeta,
      updatedAt: new Date().toISOString(),
    });
    await repo.deleteWorkingDraftRevision(articleId);
    await repo.saveArticleRevision({
      id: `rev-${Date.now()}`,
      articleId: updated.id,
      revisionNumber: 0,
      kind: 'manual',
      title: updated.title,
      subtitle: updated.subtitle,
      slug: updated.slug,
      excerpt: updated.excerpt,
      bodyHtml: updated.bodyHtml,
      meta: updated.meta,
      editorEmail: user.email,
      editorName: user.name,
      note: body.note || 'Unpublished live article to Draft',
      createdAt: new Date().toISOString(),
    }).catch(() => {});
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'article.unpublish',
      entityType: 'article',
      entityId: updated.id,
      summary: `Unpublished article "${updated.title}" to Draft`,
      iconType: 'article',
      createdAt: 'Just now',
    });
    return { status: 200, body: { ok: true, article: updated } };
  }

  const artRestoreMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)\/restore-revision$/);
  if (artRestoreMatch && method === 'POST') {
    const articleId = decodeURIComponent(artRestoreMatch[1]);
    const { revisionId, applyToLive } = await readJson<{ revisionId?: string; applyToLive?: boolean }>();
    if (!revisionId) return { status: 400, body: { error: 'revisionId is required.' } };
    const rev = await repo.getArticleRevisionById(revisionId);
    if (!rev || rev.articleId !== articleId) return { status: 404, body: { error: 'Revision not found.' } };

    const all = await repo.listArticles();
    const existing = all.find((a) => a.id === articleId);
    if (!existing) return { status: 404, body: { error: 'Article not found.' } };

    if (applyToLive || existing.status !== 'published') {
      const updated = await repo.upsertArticle({
        ...existing,
        title: rev.title,
        subtitle: rev.subtitle,
        excerpt: rev.excerpt,
        bodyHtml: rev.bodyHtml,
        meta: rev.meta ?? existing.meta,
        updatedAt: new Date().toISOString(),
      });
      await repo.saveArticleRevision({
        ...rev,
        id: `rev-${Date.now()}`,
        revisionNumber: 0,
        kind: 'restore',
        editorEmail: user.email,
        editorName: user.name,
        note: `Restored from revision #${rev.revisionNumber}`,
        createdAt: new Date().toISOString(),
      });
      return { status: 200, body: { ok: true, article: updated, revision: rev, livePreserved: false } };
    }

    // Published article with !applyToLive: load into isolated working_draft without modifying live
    const workingRev = await repo.saveArticleRevision({
      id: `wrev-${Date.now()}`,
      articleId,
      revisionNumber: 0,
      kind: 'working_draft',
      title: rev.title,
      subtitle: rev.subtitle,
      slug: rev.slug,
      excerpt: rev.excerpt,
      bodyHtml: rev.bodyHtml,
      meta: rev.meta ?? existing.meta,
      editorEmail: user.email,
      editorName: user.name,
      note: `Working draft loaded from revision #${rev.revisionNumber}`,
      createdAt: new Date().toISOString(),
    });
    return { status: 200, body: { ok: true, revision: workingRev, livePreserved: true } };
  }

  const artPreviewMatch = pathname.match(/^\/api\/admin\/articles\/([^/]+)\/preview$/);
  if (artPreviewMatch && method === 'GET') {
    const articleId = decodeURIComponent(artPreviewMatch[1]);
    const all = await repo.listArticles();
    const existing = all.find((a) => a.id === articleId || a.slug === articleId);
    if (!existing) return { status: 404, body: { error: 'Article not found.' } };
    const revisions = await repo.listArticleRevisions(existing.id, 15);
    const working = revisions.find((r) => r.kind === 'working_draft');
    const previewBody = working && url.searchParams.get('useWorking') !== '0' ? working.bodyHtml : existing.bodyHtml;
    const { html: withIds, headings } = extractHeadingsAndInjectIds(previewBody);
    const stats = computeReadingStats(previewBody, existing.meta?.manualReadingTime);
    return {
      status: 200,
      body: {
        article: existing,
        workingDraft: working || null,
        renderedHtml: withIds,
        headings,
        stats,
      },
    };
  }

  // 2. Categories & Tags CRUD
  if (pathname === '/api/admin/categories' && method === 'GET') {
    const [categories, articles] = await Promise.all([repo.listCategories(), repo.listArticles()]);
    const counts = new Map<string, number>();
    for (const a of articles) {
      if (a.status !== 'trashed') {
        const key = a.category.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return {
      status: 200,
      body: categories.map((c) => ({ ...c, articleCount: counts.get(c.name.toLowerCase()) || 0 })),
    };
  }
  if (pathname === '/api/admin/categories' && method === 'POST') {
    const body = await readJson<Partial<CategoryRecord>>();
    if (!body.name?.trim()) return { status: 400, body: { error: 'Category name is required.' } };
    const now = new Date().toISOString();
    const saved = await repo.upsertCategory({
      id: body.id || `cat-${Date.now()}`,
      slug: cleanSlug(body.slug || body.name),
      name: body.name.trim(),
      description: body.description || '',
      icon: body.icon || 'Bookmark',
      color: body.color || '#155EEF',
      tint: body.tint || '#EEF4FF',
      parentId: body.parentId || null,
      thumbnailUrl: body.thumbnailUrl ? sanitizeCmsUrl(body.thumbnailUrl) : undefined,
      sortOrder: Number(body.sortOrder ?? 10),
      enabled: body.enabled ?? true,
      showOnHomepage: body.showOnHomepage ?? true,
      seoTitle: body.seoTitle,
      seoDescription: body.seoDescription,
      createdAt: body.createdAt || now,
      updatedAt: now,
    });
    return { status: 200, body: saved };
  }
  if (pathname.startsWith('/api/admin/categories/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/admin/categories/'.length));
    const reassign = url.searchParams.get('reassignTo') || 'General';
    await repo.deleteCategory(id, reassign);
    return { status: 200, body: { ok: true } };
  }

  if (pathname === '/api/admin/tags' && method === 'GET') {
    const [tags, articles] = await Promise.all([repo.listTags(), repo.listArticles()]);
    const counts = new Map<string, number>();
    for (const a of articles) {
      for (const t of a.tags || []) {
        const key = t.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    // Also synthesize unregistered tags found on articles cleanly
    const map = new Map<string, TagRecord>();
    for (const t of tags) map.set(t.name.toLowerCase(), { ...t, articleCount: counts.get(t.name.toLowerCase()) || 0 });
    for (const [key, cnt] of counts.entries()) {
      if (!map.has(key)) {
        map.set(key, {
          id: `tag-auto-${cleanSlug(key)}`,
          slug: cleanSlug(key),
          name: key,
          description: 'Auto-detected from articles',
          color: '#155EEF',
          articleCount: cnt,
          createdAt: '2026-12-16T10:24:00+05:45',
        });
      }
    }
    return { status: 200, body: Array.from(map.values()) };
  }
  if (pathname === '/api/admin/tags' && method === 'POST') {
    const body = await readJson<Partial<TagRecord>>();
    if (!body.name?.trim()) return { status: 400, body: { error: 'Tag name is required.' } };
    const saved = await repo.upsertTag({
      id: body.id || `tag-${Date.now()}`,
      slug: cleanSlug(body.slug || body.name),
      name: body.name.trim(),
      description: body.description || '',
      color: body.color || '#155EEF',
      createdAt: body.createdAt || new Date().toISOString(),
    });
    return { status: 200, body: saved };
  }
  if (pathname.startsWith('/api/admin/tags/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/api/admin/tags/'.length));
    await repo.deleteTag(id);
    return { status: 200, body: { ok: true } };
  }

  // 3. Complete Template Editor (Draft vs Publish + Version History)
  if (pathname === '/api/admin/template' && method === 'GET') {
    const settings = await repo.getSiteSettings();
    const publishedDesign = settings.templateDesign || getDefaultTemplateDesign(settings);
    const draftDesign = settings.templateDraft || publishedDesign;
    return {
      status: 200,
      body: {
        publishedDesign,
        draftDesign,
        history: settings.templateHistory || [],
        navigation: settings.navigation,
        footerQuickLinks: settings.footerQuickLinks || [],
        footerInfoLinks: settings.footerInfoLinks || [],
        socialLinks: settings.socialLinks || [],
        sidebarConfig: settings.sidebarConfig,
        settings,
      },
    };
  }
  if (pathname === '/api/admin/template/draft' && method === 'PUT') {
    const body = await readJson<{
      draftDesign: TemplateDesignConfig;
      navigation?: SiteSettings['navigation'];
      footerQuickLinks?: SiteSettings['footerQuickLinks'];
      footerInfoLinks?: SiteSettings['footerInfoLinks'];
      socialLinks?: SiteSettings['socialLinks'];
      sidebarConfig?: SiteSettings['sidebarConfig'];
    }>();
    const current = await repo.getSiteSettings();
    const nextDraft: TemplateDesignConfig = {
      ...getDefaultTemplateDesign(current),
      ...body.draftDesign,
      updatedAt: new Date().toISOString(),
      updatedBy: user.name,
    };
    const saved = await repo.updateSiteSettings({
      ...current,
      templateDraft: nextDraft,
      ...(body.navigation ? { navigation: body.navigation } : {}),
      ...(body.footerQuickLinks ? { footerQuickLinks: body.footerQuickLinks } : {}),
      ...(body.footerInfoLinks ? { footerInfoLinks: body.footerInfoLinks } : {}),
      ...(body.socialLinks ? { socialLinks: body.socialLinks } : {}),
      ...(body.sidebarConfig ? { sidebarConfig: body.sidebarConfig } : {}),
    });
    return { status: 200, body: { ok: true, draftDesign: saved.templateDraft, settings: saved } };
  }
  if (pathname === '/api/admin/template/publish' && method === 'POST') {
    const body = await readJson<{ note?: string; draftDesign?: TemplateDesignConfig }>().catch(() => ({} as { note?: string; draftDesign?: TemplateDesignConfig }));
    const current = await repo.getSiteSettings();
    const prevDesign = current.templateDesign || getDefaultTemplateDesign(current);
    const nextVer = (prevDesign.version || 1) + 1;
    const now = new Date().toISOString();
    const sourceDraft = body.draftDesign || current.templateDraft || prevDesign;
    const mergedDraft = mergeTemplateDesign(sourceDraft, current);
    const publishedDesign: TemplateDesignConfig = {
      ...mergedDraft,
      version: nextVer,
      updatedAt: now,
      updatedBy: user.name,
    };
    const historyEntry = {
      id: `tplrev-${Date.now()}`,
      version: nextVer,
      note: body.note || `Published template v${nextVer}`,
      editorName: user.name,
      createdAt: now,
      config: publishedDesign,
    };
    const saved = await repo.updateSiteSettings({
      ...current,
      siteName: publishedDesign.identity.siteName || current.siteName,
      tagline: publishedDesign.identity.tagline || current.tagline,
      bio: publishedDesign.identity.shortIntro?.trim() ? publishedDesign.identity.shortIntro : current.bio,
      primaryColor: publishedDesign.colors.primaryBlue || current.primaryColor,
      accentColor: publishedDesign.colors.accentSky || current.accentColor,
      footerCopyright: publishedDesign.footer.copyrightText || current.footerCopyright,
      footerCredit: publishedDesign.footer.creditText || current.footerCredit,
      defaultTheme: publishedDesign.darkMode.defaultMode || current.defaultTheme,
      showTicker: publishedDesign.header.showTicker,
      templateDesign: publishedDesign,
      templateDraft: publishedDesign,
      templateHistory: [historyEntry, ...(current.templateHistory || [])].slice(0, 25),
    });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'template.publish',
      entityType: 'template_design',
      entityId: historyEntry.id,
      summary: `Published site template v${nextVer}: ${historyEntry.note}`,
      iconType: 'settings',
      createdAt: 'Just now',
    });
    return { status: 200, body: { ok: true, publishedDesign, historyEntry, settings: saved } };
  }
  if (pathname === '/api/admin/template/restore' && method === 'POST') {
    const { revisionId } = await readJson<{ revisionId?: string }>();
    const current = await repo.getSiteSettings();
    const target = (current.templateHistory || []).find((h) => h.id === revisionId);
    if (!target) return { status: 404, body: { error: 'Template revision not found.' } };
    const saved = await repo.updateSiteSettings({
      ...current,
      templateDraft: { ...target.config, updatedAt: new Date().toISOString(), updatedBy: user.name },
    });
    return { status: 200, body: { ok: true, draftDesign: saved.templateDraft } };
  }
  if (pathname === '/api/admin/template/reset' && method === 'POST') {
    const current = await repo.getSiteSettings();
    const resetDraft = getDefaultTemplateDesign(current);
    const saved = await repo.updateSiteSettings({ ...current, templateDraft: resetDraft });
    return { status: 200, body: { ok: true, draftDesign: saved.templateDraft } };
  }

  // 4. Complete Advertisement Manager Bundle, Config, Ad Items, Campaigns
  if (pathname === '/api/admin/ads/bundle' && method === 'GET') {
    const [settings, adSlots, adItems, campaigns, adEvents] = await Promise.all([
      repo.getSiteSettings(),
      repo.listAdSlots(),
      repo.listAdItems(),
      repo.listAdCampaigns(),
      repo.listAdEvents(500),
    ]);
    const adsConfig = mergeAdvertisementSettings(settings.adsConfig);
    return {
      status: 200,
      body: {
        adsConfig,
        adSlots,
        adItems,
        campaigns,
        adEvents,
        adsTxt: buildAdsTxt(adsConfig),
      },
    };
  }
  if (pathname === '/api/admin/ads/config' && method === 'PUT') {
    const incoming = await readJson<Partial<AdvertisementSettings>>();
    const current = await repo.getSiteSettings();
    const nextConfig = mergeAdvertisementSettings({ ...(current.adsConfig || {}), ...incoming });
    const saved = await repo.updateSiteSettings({
      ...current,
      demoAdPlaceholders: nextConfig.showDemoPlaceholders,
      adsConfig: nextConfig,
    });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'ads.config_update',
      entityType: 'advertisement_settings',
      summary: `Updated advertisement settings (Master Ads: ${nextConfig.masterEnabled ? 'ON' : 'OFF'})`,
      iconType: 'settings',
      createdAt: 'Just now',
    });
    return { status: 200, body: { ok: true, adsConfig: saved.adsConfig, adsTxt: buildAdsTxt(nextConfig) } };
  }
  if (pathname === '/api/admin/ads/items' && method === 'GET') {
    return { status: 200, body: await repo.listAdItems() };
  }
  if (pathname === '/api/admin/ads/items' && method === 'POST') {
    const body = await readJson<Partial<AdItemRecord>>();
    if (!body.name?.trim()) return { status: 400, body: { error: 'Advertisement name is required.' } };
    const now = new Date().toISOString();
    const saved = await repo.upsertAdItem({
      id: body.id || `ad-${Date.now()}`,
      name: body.name.trim(),
      advertiserName: body.advertiserName || '',
      campaignId: body.campaignId || null,
      adType: body.adType || 'custom_banner',
      slotKey: body.slotKey || '',
      placements: Array.isArray(body.placements) ? body.placements : [],
      imageUrl: body.imageUrl ? sanitizeCmsUrl(body.imageUrl) : undefined,
      altText: body.altText || body.name,
      title: body.title || '',
      bodyText: body.bodyText || '',
      ctaLabel: body.ctaLabel || 'Learn More',
      linkUrl: body.linkUrl ? sanitizeCmsUrl(body.linkUrl) : undefined,
      openNewTab: body.openNewTab ?? true,
      sponsoredRel: body.sponsoredRel ?? true,
      width: body.width ?? null,
      height: body.height ?? null,
      responsive: body.responsive ?? true,
      alignment: body.alignment || 'center',
      bgColor: body.bgColor || '',
      borderRadius: body.borderRadius || '12px',
      marginY: body.marginY || '16px',
      padding: body.padding || '12px',
      startDate: body.startDate || null,
      endDate: body.endDate || null,
      deviceTargets: body.deviceTargets?.length ? body.deviceTargets : ['desktop', 'tablet', 'mobile'],
      pageTargets: body.pageTargets?.length ? body.pageTargets : ['all'],
      categoryTargets: Array.isArray(body.categoryTargets) ? body.categoryTargets : [],
      adsenseSlotId: body.adsenseSlotId || '',
      adsenseFormat: body.adsenseFormat || 'auto',
      priority: Number(body.priority ?? 10),
      weight: Number(body.weight ?? 1),
      status: body.status || 'active',
      impressions: Number(body.impressions ?? 0),
      clicks: Number(body.clicks ?? 0),
      manualRevenueNote: body.manualRevenueNote || '',
      createdAt: body.createdAt || now,
      updatedAt: now,
    });
    return { status: 200, body: saved };
  }
  if (pathname.startsWith('/api/admin/ads/items/') && method === 'DELETE') {
    await repo.deleteAdItem(decodeURIComponent(pathname.slice('/api/admin/ads/items/'.length)));
    return { status: 200, body: { ok: true } };
  }
  if (pathname === '/api/admin/ads/campaigns' && method === 'POST') {
    const body = await readJson<Partial<AdCampaignRecord>>();
    if (!body.name?.trim()) return { status: 400, body: { error: 'Campaign name is required.' } };
    const now = new Date().toISOString();
    const saved = await repo.upsertAdCampaign({
      id: body.id || `camp-ad-${Date.now()}`,
      name: body.name.trim(),
      advertiser: body.advertiser || '',
      status: body.status || 'active',
      startDate: body.startDate || null,
      endDate: body.endDate || null,
      notes: body.notes || '',
      manualSponsorshipAmount: Number(body.manualSponsorshipAmount || 0),
      currency: body.currency || 'NPR',
      contactDetails: body.contactDetails || '',
      paymentStatus: body.paymentStatus || 'pending',
      paymentDate: body.paymentDate || null,
      createdAt: body.createdAt || now,
      updatedAt: now,
    });
    return { status: 200, body: saved };
  }
  if (pathname.startsWith('/api/admin/ads/campaigns/') && method === 'DELETE') {
    await repo.deleteAdCampaign(decodeURIComponent(pathname.slice('/api/admin/ads/campaigns/'.length)));
    return { status: 200, body: { ok: true } };
  }

  // 5. Preferences, Profile, Security Summary
  if (pathname === '/api/admin/preferences' && method === 'GET') {
    return { status: 200, body: await repo.getAdminPreferences(user.email) };
  }
  if (pathname === '/api/admin/preferences' && method === 'PUT') {
    const prefs = await readJson<AdminUiPreferences>();
    return { status: 200, body: await repo.saveAdminPreferences(user.email, prefs) };
  }
  if (pathname === '/api/admin/profile' && method === 'GET') {
    const settings = await repo.getSiteSettings();
    const td = settings.templateDesign || getDefaultTemplateDesign(settings);
    return {
      status: 200,
      body: {
        email: user.email,
        name: user.name,
        role: user.role,
        bio: settings.bio,
        avatarUrl: td.identity.authorPhotoUrl,
        signature: td.identity.authorSignatureText,
        roleTitle: td.identity.authorRoleTitle,
        mfaEnabled: user.mfaEnabled,
        lastLoginAt: user.lastLoginAt,
      },
    };
  }
  if (pathname === '/api/admin/profile' && method === 'PUT') {
    const body = await readJson<{ name?: string; bio?: string; avatarUrl?: string; signature?: string; roleTitle?: string }>();
    const existing = await repo.getUserByEmail(user.email);
    if (existing && body.name?.trim()) {
      await repo.upsertUser({ ...existing, name: body.name.trim() });
    }
    const settings = await repo.getSiteSettings();
    const td = settings.templateDesign || getDefaultTemplateDesign(settings);
    const updatedTd: TemplateDesignConfig = {
      ...td,
      identity: {
        ...td.identity,
        authorPhotoUrl: body.avatarUrl ? sanitizeCmsUrl(body.avatarUrl) || td.identity.authorPhotoUrl : td.identity.authorPhotoUrl,
        authorSignatureText: body.signature !== undefined ? body.signature : td.identity.authorSignatureText,
        authorRoleTitle: body.roleTitle !== undefined ? body.roleTitle : td.identity.authorRoleTitle,
      },
    };
    await repo.updateSiteSettings({
      ...settings,
      ...(body.bio !== undefined ? { bio: body.bio } : {}),
      templateDesign: updatedTd,
    });
    return { status: 200, body: { ok: true } };
  }
  if (pathname === '/api/admin/security' && method === 'GET') {
    const [users, logs] = await Promise.all([repo.listUsers(), repo.listAuditLogs(40)]);
    return {
      status: 200,
      body: {
        runtime: envFlags?.runtime || 'local-node',
        cfAccessConfigured: Boolean(envFlags?.cfAccessConfigured),
        cfAccessTeamDomain: envFlags?.cfAccessTeamDomain || 'iamsalikram.cloudflareaccess.com',
        turnstileConfigured: Boolean(envFlags?.turnstileConfigured),
        emailConfigured: Boolean(envFlags?.emailConfigured),
        r2Configured: Boolean(envFlags?.r2Configured),
        activeUsers: users.filter((u) => u.status === 'active').length,
        totalUsers: users.length,
        recentSecurityEvents: logs.filter((l) => /auth|user|backup|settings|maintenance|security|home/i.test(l.action)).slice(0, 20),
      },
    };
  }

  if (pathname === '/api/admin/analytics' && method === 'GET') {
    const rangeParam = (url.searchParams.get('range') || '30d') as AnalyticsRangePreset;
    const allowed: AnalyticsRangePreset[] = ['today', 'yesterday', '7d', '30d', 'this_month', 'this_year', 'custom'];
    const range = allowed.includes(rangeParam) ? rangeParam : '30d';
    const start = url.searchParams.get('start') || undefined;
    const end = url.searchParams.get('end') || undefined;
    const summary = await repo.getAnalyticsSummary({ range, start, end });
    return {
      status: 200,
      body: {
        range,
        start,
        end,
        ...summary,
      },
    };
  }

  // 6. Phase 9: Safe Demonstration Content Scanner & Cleanup
  const loadDemoData = async () => {
    const [articles, videos, albums, documents, announcements, comments, messages, subscribers, adItems, adSlots, adCampaigns] =
      await Promise.all([
        repo.listArticles(),
        repo.listVideos(true),
        repo.listGalleryAlbums(true),
        repo.listDocuments(true),
        repo.listAnnouncements(false),
        repo.listComments(),
        repo.listMessages(),
        repo.listSubscribers(),
        repo.listAdItems(),
        repo.listAdSlots(),
        repo.listAdCampaigns(),
      ]);
    return { articles, videos, albums, documents, announcements, comments, messages, subscribers, adItems, adSlots, adCampaigns };
  };

  if (pathname === '/api/admin/demo-cleanup/scan' && method === 'GET') {
    const data = await loadDemoData();
    return { status: 200, body: scanDemoCandidates(data) };
  }

  if (pathname === '/api/admin/demo-cleanup/execute' && method === 'POST') {
    const body = await readJson<{
      mode?: 'archive' | 'permanent';
      items?: Array<{ entityType: DemoEntityType; id: string }>;
    }>();
    const mode = body.mode === 'permanent' ? 'permanent' : 'archive';
    const requested = Array.isArray(body.items) ? body.items : [];
    if (requested.length === 0) {
      return { status: 400, body: { error: 'Select at least one demonstration record to clean up.' } };
    }

    const data = await loadDemoData();
    const scan = scanDemoCandidates(data);
    const validKeySet = new Set(scan.candidates.map((c) => `${c.entityType}:${c.id}`));
    const targets = requested.filter((item) => item && validKeySet.has(`${item.entityType}:${item.id}`));

    if (targets.length === 0) {
      return { status: 400, body: { error: 'No matching demonstration records were found for cleanup.' } };
    }

    // Always create an automatic safety backup before mutating/removing content
    const { record: safetyBackup } = await repo.createPersistedBackup(
      user.email,
      'full',
      `Automatic pre-cleanup safety backup (${mode}, ${targets.length} item(s))`
    );

    let processedCount = 0;
    const artMap = new Map(data.articles.map((a) => [a.id, a]));
    const vidMap = new Map(data.videos.map((v) => [v.id, v]));
    const albMap = new Map(data.albums.map((al) => [al.id, al]));
    const docMap = new Map(data.documents.map((d) => [d.id, d]));
    const annMap = new Map(data.announcements.map((an) => [an.id, an]));
    const slotMap = new Map(data.adSlots.map((s) => [s.id, s]));
    const adItemMap = new Map(data.adItems.map((i) => [i.id, i]));
    const campMap = new Map(data.adCampaigns.map((c) => [c.id, c]));

    for (const item of targets) {
      if (item.entityType === 'article') {
        const rec = artMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteArticle(rec.id);
        else await repo.upsertArticle({ ...rec, status: 'archived', featured: false, updatedAt: new Date().toISOString() });
        processedCount += 1;
      } else if (item.entityType === 'video') {
        const rec = vidMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteVideo(rec.id);
        else await repo.upsertVideo({ ...rec, status: 'draft' });
        processedCount += 1;
      } else if (item.entityType === 'album') {
        const rec = albMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteGalleryAlbum(rec.id);
        else await repo.upsertGalleryAlbum({ ...rec, status: 'draft' });
        processedCount += 1;
      } else if (item.entityType === 'document') {
        const rec = docMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteDocument(rec.id);
        else await repo.upsertDocument({ ...rec, status: 'draft' });
        processedCount += 1;
      } else if (item.entityType === 'announcement') {
        const rec = annMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteAnnouncement(rec.id);
        else await repo.upsertAnnouncement({ ...rec, active: false });
        processedCount += 1;
      } else if (item.entityType === 'comment') {
        if (mode === 'permanent') await repo.deleteComment(item.id);
        else await repo.updateComment(item.id, { status: 'trashed' });
        processedCount += 1;
      } else if (item.entityType === 'message') {
        if (mode === 'permanent') await repo.deleteMessage(item.id);
        else await repo.updateMessage(item.id, { status: 'archived' });
        processedCount += 1;
      } else if (item.entityType === 'subscriber') {
        if (mode === 'permanent') await repo.deleteSubscriber(item.id);
        else await repo.updateSubscriber(item.id, { status: 'unsubscribed' });
        processedCount += 1;
      } else if (item.entityType === 'ad_item') {
        const rec = adItemMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteAdItem(rec.id);
        else await repo.upsertAdItem({ ...rec, status: 'paused', updatedAt: new Date().toISOString() });
        processedCount += 1;
      } else if (item.entityType === 'ad_slot') {
        const rec = slotMap.get(item.id);
        if (!rec) continue;
        await repo.upsertAdSlot({
          ...rec,
          enabled: false,
          mode: 'disabled',
          updatedAt: new Date().toISOString(),
        });
        processedCount += 1;
      } else if (item.entityType === 'ad_campaign') {
        const rec = campMap.get(item.id);
        if (!rec) continue;
        if (mode === 'permanent') await repo.deleteAdCampaign(rec.id);
        else await repo.upsertAdCampaign({ ...rec, status: 'paused', updatedAt: new Date().toISOString() });
        processedCount += 1;
      }
    }

    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'demo_cleanup.execute',
      entityType: 'system',
      entityId: safetyBackup.id,
      summary: `Demo cleanup (${mode}) processed ${processedCount} record(s) after saving safety backup ${safetyBackup.id}`,
      iconType: 'settings',
      createdAt: new Date().toISOString(),
    });

    const afterData = await loadDemoData();
    return {
      status: 200,
      body: {
        ok: true,
        mode,
        processedCount,
        safetyBackupId: safetyBackup.id,
        scan: scanDemoCandidates(afterData),
      },
    };
  }

  return null;
}
