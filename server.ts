import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_HOME_LAYOUT } from './src/shared/defaults';
import type {
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeLayoutDocument,
  MediaAssetRecord,
  MaintenanceConfig,
  MaintenanceHistoryEntry,
  MaintenanceStatus,
  PageRecord,
  RedirectRecord,
  SiteSettings,
  UserRecord,
  VideoRecord,
} from './src/shared/types';
import crypto from 'node:crypto';
import {
  computeRetryAfterSeconds,
  evaluateMaintenanceForPath,
  evaluateMaintenanceState,
  extendMaintenanceEndTime,
  getDefaultMaintenanceConfig,
  kathmanduDateTimeToIso,
  validateScheduleWindow,
} from './src/shared/maintenance';
import { buildAdsTxt, mergeAdvertisementSettings } from './src/shared/adsLogic';
import { documentMatchesSearch, resolveDocumentDownloadTarget } from './src/shared/documentMeta';
import { computeReadingStats, sanitizePageContent, sanitizeRichArticleHtml } from './src/shared/htmlSanitizer';
import { injectSeoIntoHtml, resolveServerRouteSeoMeta } from './src/shared/seoServer';
import { buildEnhancedOverviewPayload, handlePhase2AdminRoute } from './src/server/phase2AdminHandlers';
import { handlePhase3AdminRoute } from './src/server/phase3AdminHandlers';
import { AdminAuthRepository } from './src/server/db/adminAuthRepo';
import { handleAdminAuthRoute, resolveAuthContext } from './src/server/adminAuthHandlers';
import { resolveAdminAuthMode } from './src/shared/adminAuth';
import {
  handlePublicContactSubmission,
  handlePublicNewsletterSubscription,
} from './src/server/communicationService';
import { CommunicationRepository, createSqliteSqlDb } from './src/server/db/communicationRepo';
import { V2Repository } from './src/server/db/v2Repo';
import { handleAdminV2Route, handlePublicV2Route } from './src/server/v2Handlers';
import { mergeCommunicationSettings, serializePublicSiteSettings } from './src/shared/communication';
import {
  ALLOWED_BULK_IMPORT_MIMES,
  buildDraftPatchFromManifestAssignments,
  normalizeSalikramRelativePath,
  resolveManifestTarget,
  validateMediaFileSignature,
  type StagedAssetAssignment,
} from './src/shared/salikramManifest';
import {
  buildPersonalisedAlbumsAndPhotos,
  buildPersonalisedLifeLately,
  buildPersonalisedStarterContent,
  buildPersonalisedTravel,
} from './src/shared/salikramPersonalisation';
import type { V2SiteConfig } from './src/shared/v2Types';
import { getServerConfig } from './src/server/config';
import { cleanupUntouchedDemoRecords, SqliteCmsRepository } from './src/server/db/sqliteRepo';
import { SALIKRAM_ASSET_URLS } from './src/shared/salikramTemplateAssets';
import {
  SALIKRAM_BUILT_IN_ALBUMS,
  SALIKRAM_BUILT_IN_ARTICLES,
  SALIKRAM_BUILT_IN_VIDEOS,
} from './src/shared/salikramTemplateContent';
import {
  approveScheduledSampleContent,
  cancelHomeTemplateImportStep,
  executeHomeTemplateImport,
  getOriginalTemplateLivePreview,
  inspectHomeImportRollback,
  listAvailableHomeTemplates,
  previewHomeTemplateImport,
  publishImportedHomeAndContent,
  rollbackHomeTemplateImport,
  startHomeTemplateImport,
  stepHomeImportRollback,
  stepHomeTemplateImport,
  validateHomeTemplate,
} from './src/server/homeImportService';
import type {
  HomeImportExecuteRequest,
  HomeImportMode,
  ImportSectionKey,
  RollbackConflictResolution,
} from './src/shared/homeImport';
import {
  checkRateLimit,
  confinePath,
  escapeXml,
  hasPermission,
  hashPassword,
  sanitizeHtml,
  sanitizeUrl,
  signSessionToken,
  verifyCloudflareAccessJwt,
  verifyPassword,
  verifySessionToken,
  verifyTurnstileToken,
  type SessionPayload,
} from './src/server/security';
import type { NewsletterCampaignRecord } from './src/shared/types';

const config = getServerConfig();
const PORT = config.port;
const IS_PROD = config.isProd;
const ALLOW_PREVIEW_ADMIN = config.enablePreviewAdmin;

interface AuthedRequest extends Request {
  adminSession?: SessionPayload;
  isDemoPreview?: boolean;
}

const DB_PATH = config.sqliteDbPath;

const repo = new SqliteCmsRepository(DB_PATH);

// Scheduled publisher loop every 30 seconds + maintenance state sync every 2 seconds
setInterval(() => {
  const nowIso = new Date().toISOString();
  repo.publishDueScheduledItems(nowIso).catch(() => {});
}, 30_000);

setInterval(() => {
  repo.getSiteSettings().catch(() => {});
}, 2_000);

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

async function resolveAdminAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const configuredMode = process.env.ADMIN_AUTH_MODE || 'native';
  const modeRes = resolveAdminAuthMode(configuredMode);
  if (modeRes.mode === 'invalid') {
    return res.status(503).json({ error: 'Authentication mode configuration error. Access paused safely.' });
  }

  // 1. Check Cloudflare Access JWT ONLY in access/transition modes (never in native mode)
  if (modeRes.mode === 'access' || modeRes.mode === 'transition') {
    const cfJwt = req.headers['cf-access-jwt-assertion'];
    if (typeof cfJwt === 'string' && cfJwt.length > 0) {
      const verified = await verifyCloudflareAccessJwt(cfJwt);
      if (verified) {
        const user = await repo.getUserByEmail(verified.email);
        if (user && user.status === 'active') {
          req.adminSession = {
            userId: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            exp: Math.floor(Date.now() / 1000) + 3600,
          };
          return next();
        }
      }
    }
  }

  // 2. Check Bearer token (for legacy/API clients when not using cookie)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const session = verifySessionToken(token);
    if (session) {
      req.adminSession = session;
      return next();
    }
  }

  // 2.5 Check native server-side single-owner session cookie
  const cookieStr = req.headers.cookie || '';
  if (cookieStr.includes('st_admin_session=')) {
    const authRepo = new AdminAuthRepository(createSqliteSqlDb(repo.getRawDb()));
    const proto = typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'] : req.protocol;
    const host = req.get('host') || 'localhost:3000';
    const webReq = new Request(`${proto}://${host}${req.originalUrl}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
    });
    const ctx = await resolveAuthContext({
      request: webReq,
      env: {
        ADMIN_OWNER_EMAIL: process.env.ADMIN_OWNER_EMAIL || (IS_PROD ? undefined : 'iamsalikram2057@gmail.com'),
        ADMIN_AUTH_MODE: configuredMode,
        CF_ACCESS_TEAM_DOMAIN: process.env.CF_ACCESS_TEAM_DOMAIN,
        CF_ACCESS_AUDIENCE: process.env.CF_ACCESS_AUDIENCE,
        isProduction: IS_PROD,
      },
      authRepo,
    });
    if (ctx.nativeAuthenticated && ctx.owner) {
      req.adminSession = {
        userId: ctx.owner.id,
        email: ctx.owner.email,
        name: ctx.owner.name,
        role: ctx.owner.role,
        exp: Math.floor(Date.now() / 1000) + 3600,
      };
      return next();
    }
  }

  // 3. Isolated Development Preview Bypass (ONLY non-production + explicit preview header)
  if (ALLOW_PREVIEW_ADMIN && req.headers['x-preview-demo'] === '1') {
    req.isDemoPreview = true;
    req.adminSession = {
      userId: 'preview-demo',
      email: 'iamsalikram2057@gmail.com',
      name: 'Salikram Timalsina',
      role: 'owner',
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    return next();
  }

  return res.status(401).json({ error: 'Authentication required for administration console.' });
}

function isReservedSystemPath(slug: string): boolean {
  const clean = slug.replace(/^\/+/, '').toLowerCase();
  return [
    '',
    'about',
    'articles',
    'videos',
    'gallery',
    'documents',
    'contact',
    'search',
    'privacy-policy',
    'terms-of-service',
    'sitemap',
    'newsletter',
    'admin',
    'home-manager',
    '__preview',
    'api',
  ].includes(clean.split('/')[0]);
}

function parseDeviceFromUa(ua: string): 'Desktop' | 'Mobile' | 'Tablet' {
  const lower = (ua || '').toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(lower)) return 'Tablet';
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(lower)) return 'Mobile';
  return 'Desktop';
}

function parseSourceFromReferrer(ref: string, siteDomain: string): string {
  if (!ref) return 'Direct';
  try {
    const host = new URL(ref).hostname.toLowerCase();
    if (!host || host.includes(siteDomain.toLowerCase())) return 'Direct';
    if (/google|bing|duckduckgo|yahoo|baidu/.test(host)) return 'Organic Search';
    if (/facebook|instagram|youtube|tiktok|linkedin|twitter|t\.co|x\.com/.test(host)) return 'Social Media';
    return 'Referral';
  } catch {
    return 'Direct';
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Isolate local dev preview uploads outside public/ so Vite never copies them into dist/
  const uploadsDir = path.resolve(process.cwd(), 'data/preview-uploads');
  if (!IS_PROD) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    app.use('/uploads', express.static(uploadsDir));
  } else {
    app.use('/uploads', (_req, res) => {
      res.status(404).json({ error: 'Local preview uploads are disabled in production.' });
    });
  }

  // Canonical favicon route mapping to the permanent PNG brand icon
  app.get('/favicon.ico', (_req, res) => {
    res.redirect(302, SALIKRAM_ASSET_URLS.branding.faviconPng);
  });

  // ============== PUBLIC API ROUTES ==============
  app.get('/api/health', async (_req, res) => {
    const settings = await repo.getSiteSettings();
    res.json({
      ok: true,
      timezone: 'Asia/Kathmandu',
      maintenanceActive: settings.maintenanceMode,
      previewEnabled: ALLOW_PREVIEW_ADMIN,
      siteDomain: config.siteDomain,
      adminDomain: config.adminDomain,
      mediaDomain: config.mediaDomain,
      turnstileConfigured: Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY),
    });
  });

  app.get('/api/public/maintenance-status', async (_req, res) => {
    try {
      const settings = await repo.getSiteSettings();
      const maint = settings.maintenance;
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json({
        ok: true,
        serverNowIso: new Date().toISOString(),
        maintenanceActive: settings.maintenanceMode,
        status: maint?.status || (settings.maintenanceMode ? 'Maintenance Active' : 'Online'),
        startsAtIso: maint?.startsAtIso || null,
        endsAtIso: maint?.endsAtIso || null,
        autoRestore: maint?.autoRestore ?? true,
        previewEnabled: ALLOW_PREVIEW_ADMIN,
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to check maintenance status', detail: String(err) });
    }
  });

  app.get('/api/public/bootstrap', async (req, res) => {
    try {
      const settings = await repo.getSiteSettings();
      const previewHome = ALLOW_PREVIEW_ADMIN && req.query.previewHome === '1';
      const turnstileSiteKey = process.env.TURNSTILE_SITE_KEY?.trim() || null;
      const fullMaintActive = Boolean(settings.maintenanceMode) && settings.maintenance?.scope !== 'partial';

      if (fullMaintActive && !previewHome) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.json({
          previewEnabled: ALLOW_PREVIEW_ADMIN,
          serverNowIso: new Date().toISOString(),
          turnstileSiteKey,
          homeLayout: { ...DEFAULT_HOME_LAYOUT, blocks: [] },
          settings: serializePublicSiteSettings(settings, { maintenanceMinimal: true }),
          announcements: [],
          articles: [],
          videos: [],
          albums: [],
          documents: [],
          adSlots: [],
          adItems: [],
          categories: [],
          pages: [],
        });
      }

      const [homeLayout, announcements, articles, videos, albums, documents, adSlots, adItems, categories, pages] = await Promise.all([
        repo.getPublishedHomeLayout(),
        repo.listAnnouncements(true),
        repo.listArticles({ status: 'published' }),
        repo.listVideos(false),
        repo.listGalleryAlbums(false),
        repo.listDocuments(false),
        repo.listAdSlots(),
        repo.listAdItems(),
        repo.listCategories(),
        repo.listPages(false),
      ]);

      const activeLayout = previewHome ? await repo.getDraftHomeLayout() : homeLayout;
      const resolvedArticles = articles.length > 0 ? articles : SALIKRAM_BUILT_IN_ARTICLES;
      const resolvedVideos = videos.length > 0 ? videos : SALIKRAM_BUILT_IN_VIDEOS;
      const resolvedAlbums = albums.length > 0 ? albums : SALIKRAM_BUILT_IN_ALBUMS;

      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json({
        previewEnabled: ALLOW_PREVIEW_ADMIN,
        serverNowIso: new Date().toISOString(),
        turnstileSiteKey,
        homeLayout: activeLayout,
        settings: serializePublicSiteSettings(settings),
        announcements,
        articles: resolvedArticles,
        videos: resolvedVideos,
        albums: resolvedAlbums,
        documents,
        adSlots: adSlots.filter((a) => a.enabled),
        adItems: adItems.filter((a) => a.status === 'active' || a.status === 'scheduled'),
        categories: categories.filter((c) => c.enabled),
        pages: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title, template: p.template, showInSitemap: p.showInSitemap })),
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed to load site data', detail: String(err) });
    }
  });

  // Server-side Maintenance Mode HTTP 503 gate for public content & interactive APIs
  const enforcePublicMaintenanceApi = async (_req: Request, res: Response, next: NextFunction) => {
    const settings = await repo.getSiteSettings();
    if (!settings.maintenanceMode || settings.maintenance?.scope === 'partial') return next();
    const retryAfter = String(computeRetryAfterSeconds(settings.maintenance?.endsAtIso));
    res.setHeader('Retry-After', retryAfter);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.status(503).json({
      error: 'Website is temporarily unavailable due to scheduled maintenance.',
      maintenanceActive: true,
      retryAfterSeconds: Number(retryAfter),
    });
  };
  app.use('/api/public', enforcePublicMaintenanceApi);
  app.use('/api/documents', enforcePublicMaintenanceApi);

  // Salikram Timalsina — Digital Space Public Routes (bundle, weather, literature, travel, social wall, guestbook, life lately)
  app.use('/api/public', async (req, res, next) => {
    const v2Repo = new V2Repository(createSqliteSqlDb(repo.getRawDb()));
    const fullUrl = new URL(req.originalUrl, `http://${req.headers.host || 'localhost:3000'}`);
    const v2Res = await handlePublicV2Route({
      pathname: `/api/public${req.path === '/' ? '' : req.path}`,
      method: req.method,
      searchParams: fullUrl.searchParams,
      v2Repo,
      readJson: async <T>() => (req.body || {}) as T,
      verifyTurnstile: async (token?: string) =>
        verifyTurnstileToken({
          siteKey: process.env.TURNSTILE_SITE_KEY,
          secretKey: process.env.TURNSTILE_SECRET_KEY,
          token: token || '',
          remoteIp: getClientIp(req),
          expectedAction: 'guestbook',
          allowUnconfiguredDevSkip: !IS_PROD && ALLOW_PREVIEW_ADMIN,
        }),
    });
    if (v2Res) {
      if (!v2Res.headers?.['Cache-Control']) {
        res.setHeader(
          'Cache-Control',
          req.path === '/weather' ? 'public, max-age=300' : 'no-store, no-cache, must-revalidate'
        );
      }
      if (v2Res.headers) {
        for (const [k, v] of Object.entries(v2Res.headers)) res.setHeader(k, v);
      }
      return res.status(v2Res.status).json(v2Res.body);
    }
    return next();
  });

  app.get('/api/public/articles', async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'latest';
    const rawList = await repo.listArticles({ status: 'published', category, search });
    const list =
      rawList.length > 0 || category || search
        ? rawList
        : SALIKRAM_BUILT_IN_ARTICLES;
    if (sort === 'views') {
      list.sort((a, b) => b.views - a.views);
    } else if (sort === 'trending') {
      list.sort((a, b) => {
        const scoreA = a.views + (a.featured ? 4000 : 0) + (Date.parse(a.createdAt) || 0) / 1e10;
        const scoreB = b.views + (b.featured ? 4000 : 0) + (Date.parse(b.createdAt) || 0) / 1e10;
        return scoreB - scoreA;
      });
    }
    res.json(list);
  });

  app.get('/api/public/articles/:slug', async (req, res) => {
    const article = await repo.getArticleBySlug(req.params.slug, false);
    if (!article) {
      const builtIn = SALIKRAM_BUILT_IN_ARTICLES.find((a) => a.slug === req.params.slug);
      if (builtIn) return res.json({ article: builtIn, comments: [], related: [] });
      return res.status(404).json({ error: 'Article not found' });
    }
    await repo.incrementArticleViews(article.slug);
    const [comments, allArticles] = await Promise.all([
      repo.listComments(article.slug, true),
      repo.listArticles({ status: 'published' }),
    ]);
    const related = allArticles.filter((a) => a.slug !== article.slug).slice(0, 3);
    res.json({ article, comments, related });
  });

  app.get('/api/public/pages/:slug', async (req, res) => {
    const page = await repo.getPageBySlug(req.params.slug, false);
    if (!page) return res.status(404).json({ error: 'Page not found' });
    res.json(page);
  });

  app.get('/api/public/videos', async (_req, res) => {
    const list = await repo.listVideos(false);
    res.json(list.length > 0 ? list : SALIKRAM_BUILT_IN_VIDEOS);
  });

  app.get('/api/public/videos/:slug', async (req, res) => {
    const video = await repo.getVideoBySlug(req.params.slug, false);
    if (!video) {
      const builtIn = SALIKRAM_BUILT_IN_VIDEOS.find((v) => v.slug === req.params.slug);
      if (!builtIn) return res.status(404).json({ error: 'Video not found' });
      return res.json({ video: builtIn, related: SALIKRAM_BUILT_IN_VIDEOS.filter((v) => v.slug !== builtIn.slug).slice(0, 4) });
    }
    const all = await repo.listVideos(false);
    res.json({ video, related: all.filter((v) => v.slug !== video.slug).slice(0, 4) });
  });

  app.get('/api/public/gallery', async (_req, res) => {
    const list = await repo.listGalleryAlbums(false);
    res.json(list.length > 0 ? list : SALIKRAM_BUILT_IN_ALBUMS);
  });

  app.get('/api/public/gallery/:slug', async (req, res) => {
    const album = await repo.getGalleryAlbumBySlug(req.params.slug, false);
    if (!album) {
      const builtIn = SALIKRAM_BUILT_IN_ALBUMS.find((a) => a.slug === req.params.slug);
      if (builtIn) return res.json(builtIn);
      return res.status(404).json({ error: 'Album not found' });
    }
    res.json(album);
  });

  app.get('/api/public/documents', async (_req, res) => {
    res.json(await repo.listDocuments(false));
  });

  app.get('/api/public/documents/:slug', async (req, res) => {
    const doc = await repo.getDocumentBySlug(req.params.slug, false);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    res.json(doc);
  });

  app.get('/api/documents/:slug/download', async (req, res) => {
    const doc = await repo.getDocumentBySlug(req.params.slug, false);
    const fileId = typeof req.query.fileId === 'string' ? req.query.fileId : undefined;
    const target = doc ? resolveDocumentDownloadTarget(doc, fileId) : null;
    if (!doc || !target) return res.status(404).json({ error: 'File unavailable' });
    await repo.incrementDocumentDownloads(doc.slug, target.fileId);

    if (target.fileUrl.startsWith('http://') || target.fileUrl.startsWith('https://')) {
      return res.redirect(302, sanitizeUrl(target.fileUrl));
    }
    const filesBase = path.resolve(process.cwd(), 'public');
    const rel = target.fileUrl.replace(/^\/+/, '');
    const safePath = confinePath(filesBase, rel);
    if (safePath && fs.existsSync(safePath)) {
      return res.download(safePath, target.fileName);
    }
    if (target.fileUrl.startsWith('/')) {
      return res.redirect(302, target.fileUrl);
    }
    return res.status(404).json({ error: 'Document binary not found on disk' });
  });

  app.get('/api/public/search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const q = rawQ.toLocaleLowerCase();
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    if (!q) {
      return res.json({ query: '', results: [] });
    }
    const [articles, videos, albums, documents, pages] = await Promise.all([
      repo.listArticles({ status: 'published' }),
      repo.listVideos(false),
      repo.listGalleryAlbums(false),
      repo.listDocuments(false),
      repo.listPages(false),
    ]);

    const results: Array<{ id: string; type: string; title: string; excerpt: string; href: string; thumbnail?: string; meta: string }> = [];
    if (type === 'all' || type === 'articles') {
      for (const a of articles) {
        if (`${a.title} ${a.excerpt} ${a.category} ${a.tags.join(' ')}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: a.id, type: 'Article', title: a.title, excerpt: a.excerpt, href: `/articles/${a.slug}`, thumbnail: a.coverImage, meta: `${a.category} · ${a.publishedAt || ''}` });
        }
      }
    }
    if (type === 'all' || type === 'videos') {
      for (const v of videos) {
        if (`${v.title} ${v.description} ${v.category}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: v.id, type: 'Video', title: v.title, excerpt: v.description, href: `/videos/${v.slug}`, thumbnail: v.thumbnailUrl, meta: `${v.category} · ${v.duration}` });
        }
      }
    }
    if (type === 'all' || type === 'gallery') {
      for (const al of albums) {
        if (`${al.title} ${al.description} ${al.category}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: al.id, type: 'Gallery', title: al.title, excerpt: al.description, href: `/gallery/${al.slug}`, thumbnail: al.coverImage, meta: `${al.category} · ${al.photoCount || 0} photos` });
        }
      }
    }
    if (type === 'all' || type === 'documents') {
      for (const d of documents) {
        if (documentMatchesSearch(d, rawQ)) {
          results.push({
            id: d.id,
            type: 'Document',
            title: d.title,
            excerpt: d.description,
            href: `/documents/${d.slug}`,
            meta: [d.fileType, d.fileSize, d.subject, d.grade].filter(Boolean).join(' · '),
          });
        }
      }
    }
    if (type === 'all' || type === 'pages') {
      for (const p of pages) {
        if (`${p.title} ${p.seoDescription || ''}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: p.id, type: 'Page', title: p.title, excerpt: p.seoDescription || '', href: `/${p.slug}`, meta: 'Page' });
        }
      }
    }
    res.json({ query: q, results });
  });

  app.post('/api/public/track', async (req, res) => {
    const body = (req.body || {}) as {
      eventType?: string;
      path?: string;
      entityType?: string;
      entitySlug?: string;
      referrer?: string;
      durationSeconds?: number;
    };
    const allowedEvents = new Set(['pageview', 'video_play', 'gallery_open', 'document_download']);
    const eventType = allowedEvents.has(String(body.eventType || '')) ? String(body.eventType) : 'pageview';
    const ip = getClientIp(req);
    const ua = String(req.headers['user-agent'] || '');
    const day = new Date().toISOString().slice(0, 10);
    const visitorHash = crypto.createHash('sha256').update(`${ip}|${ua}|${day}`).digest('hex').slice(0, 16);
    await repo.recordAnalyticsEvent({
      eventType,
      path: body.path || '/',
      entityType: body.entityType,
      entitySlug: body.entitySlug,
      visitorHash,
      referrerSource: parseSourceFromReferrer(body.referrer || '', config.siteDomain),
      deviceType: parseDeviceFromUa(ua),
      durationSeconds: body.durationSeconds,
    });
    res.json({ ok: true });
  });

  app.post('/api/public/ad-event', async (req, res) => {
    const { slotKey, adId, eventType, path: reqPath } = (req.body || {}) as {
      slotKey?: string;
      adId?: string;
      eventType?: 'impression' | 'click';
      path?: string;
    };
    if (!slotKey || !['impression', 'click'].includes(eventType || '')) {
      return res.status(400).json({ error: 'Invalid ad event payload.' });
    }
    const ua = String(req.headers['user-agent'] || '');
    await repo.recordAdEvent(slotKey, eventType as 'impression' | 'click', reqPath || '/', parseDeviceFromUa(ua));
    if (adId) {
      await repo.recordAdItemEvent(adId, eventType as 'impression' | 'click').catch(() => {});
    }
    res.json({ ok: true });
  });

  app.post('/api/public/comments', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`comment:${ip}`, 10, 60_000)) {
      return res.status(429).json({ error: 'Too many submissions. Please wait a moment.' });
    }
    const { targetSlug, targetTitle, authorName, authorEmail, content, turnstileToken } = req.body as Record<string, string>;
    const turnstile = await verifyTurnstileToken({
      siteKey: process.env.TURNSTILE_SITE_KEY,
      secretKey: process.env.TURNSTILE_SECRET_KEY,
      token: turnstileToken,
      remoteIp: ip,
      expectedAction: 'comment',
      allowUnconfiguredDevSkip: !IS_PROD && ALLOW_PREVIEW_ADMIN,
    });
    if (!turnstile.ok) return res.status(turnstile.status || 403).json({ error: turnstile.error });

    if (!targetSlug || !authorName?.trim() || !content?.trim()) {
      return res.status(400).json({ error: 'Name and comment text are required.' });
    }
    const article = await repo.getArticleBySlug(targetSlug, false);
    if (!article || !article.commentsEnabled) {
      return res.status(403).json({ error: 'Comments are closed for this article.' });
    }
    const comment = await repo.createComment({
      id: `cmt-${Date.now()}`,
      targetType: 'article',
      targetSlug,
      targetTitle: targetTitle || article.title,
      authorName: authorName.trim().slice(0, 80),
      authorEmail: authorEmail?.trim().slice(0, 120),
      content: content.trim().slice(0, 1500),
      status: 'pending',
      createdAt: 'Just now',
    });
    res.status(201).json({ comment, message: 'Comment submitted for moderation.' });
  });

  app.post('/api/public/contact', async (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body || {}) as Record<string, unknown>;
    const turnstile = await verifyTurnstileToken({
      siteKey: process.env.TURNSTILE_SITE_KEY,
      secretKey: process.env.TURNSTILE_SECRET_KEY,
      token: String(body.turnstileToken || ''),
      remoteIp: ip,
      expectedAction: 'contact',
      allowUnconfiguredDevSkip: !IS_PROD && ALLOW_PREVIEW_ADMIN,
    });
    if (!turnstile.ok) return res.status(turnstile.status || 403).json({ error: turnstile.error });

    const commRepo = new CommunicationRepository(createSqliteSqlDb(repo.getRawDb()));
    const result = await handlePublicContactSubmission({
      commRepo,
      repo,
      env: {
        isProduction: IS_PROD,
        EMAIL_PROVIDER: config.emailProvider,
        EMAIL_SENDING_MODE: config.emailSendingMode,
        CONTACT_RECIPIENT_EMAIL: config.contactRecipientEmail,
        AUTOMATED_EMAIL_FROM: config.automatedSenderEmail,
        OFFICIAL_EMAIL_FROM: config.officialEmailFrom,
        ADMIN_NOTIFICATION_EMAIL: config.adminNotificationEmail,
        EMAIL_REPLY_TO: config.emailReplyTo,
        EXTERNAL_EMAIL_API_KEY: process.env.EXTERNAL_EMAIL_API_KEY,
        EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY,
        EXTERNAL_EMAIL_ENDPOINT: process.env.EXTERNAL_EMAIL_ENDPOINT,
        NEWSLETTER_PROVIDER_API_KEY: process.env.NEWSLETTER_PROVIDER_API_KEY,
      },
      clientIpKey: ip,
      body,
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/public/newsletter', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`newsletter:${ip}`, 10, 60_000)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please try again shortly.' });
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const turnstile = await verifyTurnstileToken({
      siteKey: process.env.TURNSTILE_SITE_KEY,
      secretKey: process.env.TURNSTILE_SECRET_KEY,
      token: String(body.turnstileToken || ''),
      remoteIp: ip,
      expectedAction: 'newsletter',
      allowUnconfiguredDevSkip: !IS_PROD && ALLOW_PREVIEW_ADMIN,
    });
    if (!turnstile.ok) return res.status(turnstile.status || 403).json({ error: turnstile.error });

    const commRepo = new CommunicationRepository(createSqliteSqlDb(repo.getRawDb()));
    const result = await handlePublicNewsletterSubscription({
      commRepo,
      repo,
      env: {
        isProduction: IS_PROD,
        EMAIL_PROVIDER: config.emailProvider,
        EMAIL_SENDING_MODE: config.emailSendingMode,
        CONTACT_RECIPIENT_EMAIL: config.contactRecipientEmail,
        AUTOMATED_EMAIL_FROM: config.automatedSenderEmail,
        OFFICIAL_EMAIL_FROM: config.officialEmailFrom,
        ADMIN_NOTIFICATION_EMAIL: config.adminNotificationEmail,
        EMAIL_REPLY_TO: config.emailReplyTo,
        EXTERNAL_EMAIL_API_KEY: process.env.EXTERNAL_EMAIL_API_KEY,
        EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY,
        EXTERNAL_EMAIL_ENDPOINT: process.env.EXTERNAL_EMAIL_ENDPOINT,
        NEWSLETTER_PROVIDER_API_KEY: process.env.NEWSLETTER_PROVIDER_API_KEY,
      },
      body,
    });
    res.status(result.status).json(result.body);
  });

  app.post('/api/public/newsletter/confirm', async (req, res) => {
    const token = String((req.body as { token?: string })?.token || '').trim();
    if (!token || token.length < 12) {
      return res.status(400).json({ error: 'A valid confirmation token is required.' });
    }
    const settings = await repo.getSiteSettings();
    const comm = mergeCommunicationSettings(settings.communication);
    const commRepo = new CommunicationRepository(createSqliteSqlDb(repo.getRawDb()));
    const result = await commRepo.confirmSubscriberByTokenDetailed(
      token,
      new Date().toISOString(),
      comm.newsletterConfirmationExpiryHours || 48
    );
    if (!result.ok || !result.subscriber) {
      if (result.reason === 'expired') {
        return res.status(410).json({
          error: 'This confirmation link has expired. Please request a fresh confirmation link from the newsletter signup form.',
          expired: true,
        });
      }
      return res.status(404).json({ error: 'Invalid or already-used confirmation link.' });
    }
    res.json({ ok: true, status: result.subscriber.status, message: 'Your newsletter subscription is now confirmed!' });
  });

  app.post('/api/public/newsletter/unsubscribe', async (req, res) => {
    const token = String((req.body as { token?: string })?.token || '').trim();
    if (!token || token.length < 12) {
      return res.status(400).json({
        error: 'For your privacy, unsubscribing requires the personal unsubscribe token link from your email.',
      });
    }
    const commRepo = new CommunicationRepository(createSqliteSqlDb(repo.getRawDb()));
    const unsub = await commRepo.unsubscribeByToken(token);
    if (!unsub) {
      return res.status(404).json({ error: 'Invalid unsubscribe token or subscription not found.' });
    }
    res.json({
      ok: true,
      unsubscribed: true,
      message: 'You have been unsubscribed from future newsletter updates.',
    });
  });

  app.get('/sitemap.xml', async (_req, res) => {
    const [pages, articles, videos, albums, docs, settings] = await Promise.all([
      repo.listPages(false),
      repo.listArticles({ status: 'published' }),
      repo.listVideos(false),
      repo.listGalleryAlbums(false),
      repo.listDocuments(false),
      repo.getSiteSettings(),
    ]);
    const base = `https://${settings.domain}`;
    const urls = Array.from(
      new Set([
        '/',
        '/about',
        '/articles',
        '/videos',
        '/gallery',
        '/documents',
        '/contact',
        '/rss',
        '/sitemap',
        ...pages.filter((p) => p.showInSitemap).map((p) => `/${p.slug}`),
        ...articles.map((a) => `/articles/${a.slug}`),
        ...videos.map((v) => `/videos/${v.slug}`),
        ...albums.map((al) => `/gallery/${al.slug}`),
        ...docs.map((d) => `/documents/${d.slug}`),
      ])
    );
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${escapeXml(`${base}${u}`)}</loc></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  app.get('/rss.xml', async (_req, res) => {
    const [articles, settings] = await Promise.all([
      repo.listArticles({ status: 'published' }),
      repo.getSiteSettings(),
    ]);
    const base = `https://${settings.domain}`;
    const items = articles
      .slice(0, 20)
      .map((a) => {
        const pubDate = new Date(a.publishedAt || a.createdAt || Date.now()).toUTCString();
        return `  <item>\n    <title>${escapeXml(a.title)}</title>\n    <link>${escapeXml(`${base}/articles/${a.slug}`)}</link>\n    <guid>${escapeXml(`${base}/articles/${a.slug}`)}</guid>\n    <pubDate>${escapeXml(pubDate)}</pubDate>\n    <description>${escapeXml(a.excerpt)}</description>\n  </item>`;
      })
      .join('\n');
    const rss = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>${escapeXml(settings.siteName)}</title>\n  <link>${escapeXml(base)}</link>\n  <description>${escapeXml(settings.bio)}</description>\n  <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>\n${items}\n</channel>\n</rss>`;
    res.type('application/rss+xml').send(rss);
  });

  app.get('/robots.txt', async (_req, res) => {
    const settings = await repo.getSiteSettings();
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /__preview\nDisallow: /api/admin\nSitemap: https://${settings.domain}/sitemap.xml\n`);
  });

  app.get('/ads.txt', async (_req, res) => {
    const settings = await repo.getSiteSettings();
    const adsTxt = buildAdsTxt(mergeAdvertisementSettings(settings.adsConfig));
    if (!adsTxt.configured) {
      return res.status(404).type('text/plain').send('# ads.txt not configured\n');
    }
    return res.type('text/plain').send(`${adsTxt.content}\n`);
  });

  // ============== SINGLE-OWNER AUTH & ACCOUNT ENDPOINTS ==============
  const localAuthRepo = new AdminAuthRepository(createSqliteSqlDb(repo.getRawDb()));
  const bridgeAuthHandler = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const proto =
        typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto'].split(',')[0].trim()
          : req.protocol || 'http';
      const host = req.get('host') || '127.0.0.1:3000';
      const fullUrl = new URL(req.originalUrl, `${proto}://${host}`);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
      const webReq = new Request(fullUrl.toString(), {
        method: req.method,
        headers,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      });
      const result = await handleAdminAuthRoute({
        request: webReq,
        url: fullUrl,
        env: {
          ADMIN_OWNER_EMAIL: process.env.ADMIN_OWNER_EMAIL || (IS_PROD ? undefined : 'iamsalikram2057@gmail.com'),
          ADMIN_AUTH_MODE: process.env.ADMIN_AUTH_MODE || 'native',
          ADMIN_DOMAIN: process.env.ADMIN_DOMAIN,
          CF_ACCESS_TEAM_DOMAIN: process.env.CF_ACCESS_TEAM_DOMAIN,
          CF_ACCESS_AUDIENCE: process.env.CF_ACCESS_AUDIENCE,
          TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY,
          TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
          AUTH_ENCRYPTION_KEY: process.env.AUTH_ENCRYPTION_KEY,
          AUTH_PASSWORD_PEPPER: process.env.AUTH_PASSWORD_PEPPER,
          EXTERNAL_EMAIL_API_KEY: process.env.EXTERNAL_EMAIL_API_KEY || process.env.EMAIL_PROVIDER_API_KEY,
          EXTERNAL_EMAIL_ENDPOINT: process.env.EXTERNAL_EMAIL_ENDPOINT,
          AUTOMATED_EMAIL_FROM: process.env.AUTOMATED_EMAIL_FROM,
          EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,
          isProduction: IS_PROD,
        },
        authRepo: localAuthRepo,
        readOwnerProfileMeta: async () => {
          const s = await repo.getSiteSettings();
          return {
            professionalTitle: s.templateDesign?.identity?.authorRoleTitle || s.tagline || '',
            avatarUrl: s.templateDesign?.identity?.authorPhotoUrl || '',
            preferredLanguage: 'en' as const,
          };
        },
        saveOwnerProfileMeta: async (patch) => {
          const s = await repo.getSiteSettings();
          const nextTemplateDesign = s.templateDesign
            ? {
                ...s.templateDesign,
                identity: {
                  ...s.templateDesign.identity,
                  ...(patch.professionalTitle !== undefined ? { authorRoleTitle: patch.professionalTitle } : {}),
                  ...(patch.avatarUrl !== undefined ? { authorPhotoUrl: patch.avatarUrl } : {}),
                },
              }
            : undefined;
          await repo.updateSiteSettings({
            ...s,
            ...(patch.professionalTitle !== undefined ? { tagline: patch.professionalTitle } : {}),
            ...(nextTemplateDesign ? { templateDesign: nextTemplateDesign } : {}),
          });
        },
      });
      if (!result) return next();
      if (result.headers) {
        for (const [hk, hv] of Object.entries(result.headers)) {
          res.setHeader(hk, hv);
        }
      }
      return res.status(result.status).json(result.body);
    } catch (err) {
      return next(err);
    }
  };

  // Allow isolated preview demo access to /api/admin/login-appearance and /api/admin/account GET in dev only
  app.use('/api/auth', bridgeAuthHandler);
  app.use('/api/admin/account', (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (ALLOW_PREVIEW_ADMIN && req.headers['x-preview-demo'] === '1') {
      return next();
    }
    return bridgeAuthHandler(req, res, next);
  });
  app.use('/api/admin/login-appearance', (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (ALLOW_PREVIEW_ADMIN && req.headers['x-preview-demo'] === '1') {
      if (req.method === 'GET') {
        Promise.all([localAuthRepo.getLoginAppearance(), import('./src/shared/adminAuth')])
          .then(([data, mod]) => {
            res.json({
              appearance: data.appearance,
              defaults: mod.DEFAULT_ADMIN_LOGIN_APPEARANCE,
              updatedAt: data.updatedAt,
              updatedBy: data.updatedBy,
            });
          })
          .catch(next);
        return;
      }
      if (req.method === 'PUT') {
        const body = (req.body || {}) as Record<string, unknown>;
        localAuthRepo.saveLoginAppearance(body.appearance || body, 'iamsalikram2057@gmail.com').then((saved) => {
          res.json({ ok: true, appearance: saved });
        }).catch(next);
        return;
      }
      if (req.method === 'POST' && req.path === '/reset') {
        localAuthRepo.resetLoginAppearance('iamsalikram2057@gmail.com').then((reset) => {
          res.json({ ok: true, appearance: reset });
        }).catch(next);
        return;
      }
    }
    return bridgeAuthHandler(req, res, next);
  });

  app.get('/api/admin/account', async (req: AuthedRequest, res, next) => {
    if (!ALLOW_PREVIEW_ADMIN || req.headers['x-preview-demo'] !== '1') return next();
    try {
      const owner = (await repo.listUsers()).find((u) => u.role === 'owner' && u.status === 'active');
      const creds = owner ? await localAuthRepo.getCredentials(owner.id) : null;
      const sessions = owner ? await localAuthRepo.listActiveSessions(owner.id) : [];
      const events = await localAuthRepo.listSecurityEvents(50);
      const settings = await repo.getSiteSettings();
      return res.json({
        profile: {
          id: owner?.id || 'usr-owner-primary',
          name: owner?.name || 'Salikram Timalsina',
          email: owner?.email || 'iamsalikram2057@gmail.com',
          role: 'Owner',
          professionalTitle: settings.templateDesign?.identity?.authorRoleTitle || settings.tagline || '',
          avatarUrl: settings.templateDesign?.identity?.authorPhotoUrl || '',
          preferredLanguage: 'en',
        },
        security: {
          authMode: process.env.ADMIN_AUTH_MODE || 'native',
          authMethod: 'preview_demo',
          passwordSet: Boolean(creds?.passwordHash),
          passwordChangedAt: creds?.passwordChangedAt || null,
          initialSetupCompleted: Boolean(creds?.initialSetupCompleted),
          initialSetupEligible: false,
          mfaEnabled: Boolean(creds?.mfaEnabled),
          mfaEnrolledAt: creds?.mfaEnrolledAt || null,
          recoveryCodesRemaining: owner ? await localAuthRepo.countRemainingRecoveryCodes(owner.id) : 0,
          recentAuthFresh: false,
          mfaEncryptionConfigured: true,
        },
        sessions,
        events,
      });
    } catch (err) {
      return next(err);
    }
  });

  // ============== PROTECTED ADMIN API ROUTES ==============
  app.use('/api/admin', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  app.use('/api/admin', resolveAdminAuth);
  app.use('/api/admin', async (req: AuthedRequest, res, next) => {
    if (req.isDemoPreview || req.adminSession?.role === 'owner') return next();
    const user = req.adminSession?.email ? await repo.getUserByEmail(req.adminSession.email) : null;
    if (!user || user.status !== 'active') {
      return res.status(403).json({ error: 'Account inactive or revoked.' });
    }
    const p = req.path;
    const m = req.method;
    let needed = 'dashboard.read';
    if (p.startsWith('/preferences') || p.startsWith('/profile')) {
      needed = 'dashboard.read';
    } else if (m === 'GET' || m === 'HEAD') {
      needed = p.startsWith('/audit') || p.startsWith('/users') || p.startsWith('/security') ? 'settings.write' : 'dashboard.read';
    } else if (p.startsWith('/home')) needed = 'home.write';
    else if (p.startsWith('/articles') || p.startsWith('/categories') || p.startsWith('/tags')) needed = 'articles.write';
    else if (p.startsWith('/pages')) needed = 'pages.write';
    else if (p.startsWith('/videos')) needed = 'videos.write';
    else if (p.startsWith('/gallery')) needed = 'gallery.write';
    else if (p.startsWith('/documents')) needed = 'documents.write';
    else if (p.startsWith('/upload') || p.startsWith('/media')) needed = 'media.write';
    else if (p.startsWith('/comments')) needed = 'comments.moderate';
    else if (p.startsWith('/messages')) needed = 'messages.write';
    else if (p.startsWith('/newsletter')) needed = 'newsletter.write';
    else if (p.startsWith('/announcements')) needed = 'announcements.write';
    else if (p.startsWith('/ads')) needed = 'ads.write';
    else if (p.startsWith('/template')) needed = 'appearance.write';
    else if (p.startsWith('/maintenance')) needed = 'maintenance.write';
    else if (p.startsWith('/redirects')) needed = 'seo.write';
    else if (p.startsWith('/backup')) needed = 'backup.write';
    else if (p.startsWith('/users')) needed = 'users.write';
    else needed = 'settings.write';

    if (!hasPermission(user, needed)) {
      return res.status(403).json({ error: `Permission "${needed}" required.` });
    }
    return next();
  });

  app.get('/api/admin/overview', async (_req: AuthedRequest, res) => {
    res.json(await buildEnhancedOverviewPayload(repo, false));
  });

  // Phase 2 Admin Endpoints Middleware (revisions, categories, tags, template editor, ads manager, preferences, profile, security)
  app.use('/api/admin', async (req: AuthedRequest, res, next) => {
    const actorUser: UserRecord = req.adminSession
      ? {
          id: req.adminSession.userId,
          email: req.adminSession.email,
          name: req.adminSession.name,
          role: req.adminSession.role as UserRecord['role'],
          permissions: ['*'],
          mfaEnabled: true,
          status: 'active',
          lastLoginAt: null,
          createdAt: '',
        }
      : {
          id: 'preview',
          email: 'iamsalikram2057@gmail.com',
          name: 'Salikram Timalsina',
          role: 'owner',
          permissions: ['*'],
          mfaEnabled: true,
          status: 'active',
          lastLoginAt: null,
          createdAt: '',
        };
    const fullPath = `/api/admin${req.path === '/' ? '' : req.path}`;
    const fullUrl = new URL(req.originalUrl, `http://${req.headers.host || 'localhost:3000'}`);
    const result = await handlePhase2AdminRoute({
      repo,
      user: actorUser,
      method: req.method,
      pathname: fullPath,
      url: fullUrl,
      readJson: async <T>() => (req.body || {}) as T,
      envFlags: {
        cfAccessConfigured: Boolean(process.env.CF_ACCESS_AUDIENCE?.trim()),
        cfAccessTeamDomain: config.cfAccessTeamDomain,
        turnstileConfigured: Boolean(process.env.TURNSTILE_SITE_KEY?.trim() && process.env.TURNSTILE_SECRET_KEY?.trim()),
        emailConfigured: Boolean(process.env.EMAIL_PROVIDER_API_KEY?.trim()),
        r2Configured: false,
        runtime: IS_PROD ? 'node-production' : 'local-dev-preview',
      },
    });
    if (result) {
      return res.status(result.status).json(result.body);
    }

    const commRepo = new CommunicationRepository(createSqliteSqlDb(repo.getRawDb()));
    const phase3 = await handlePhase3AdminRoute({
      pathname: fullPath,
      method: req.method,
      searchParams: fullUrl.searchParams,
      repo,
      commRepo,
      env: {
        isProduction: IS_PROD,
        EMAIL_PROVIDER: config.emailProvider,
        EMAIL_SENDING_MODE: config.emailSendingMode,
        CONTACT_RECIPIENT_EMAIL: config.contactRecipientEmail,
        AUTOMATED_EMAIL_FROM: config.automatedSenderEmail,
        OFFICIAL_EMAIL_FROM: config.officialEmailFrom,
        ADMIN_NOTIFICATION_EMAIL: config.adminNotificationEmail,
        EMAIL_REPLY_TO: config.emailReplyTo,
        EXTERNAL_EMAIL_API_KEY: process.env.EXTERNAL_EMAIL_API_KEY,
        EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY,
        EXTERNAL_EMAIL_ENDPOINT: process.env.EXTERNAL_EMAIL_ENDPOINT,
        NEWSLETTER_PROVIDER_API_KEY: process.env.NEWSLETTER_PROVIDER_API_KEY,
      },
      user: actorUser,
      readJson: async <T>() => (req.body || {}) as T,
    });
    if (phase3) {
      if (phase3.headers) {
        for (const [k, v] of Object.entries(phase3.headers)) res.setHeader(k, v);
      }
      if (phase3.headers?.['Content-Type']?.includes('text/csv')) {
        return res.status(phase3.status).send(String(phase3.body || ''));
      }
      return res.status(phase3.status).json(phase3.body);
    }

    const v2Repo = new V2Repository(createSqliteSqlDb(repo.getRawDb()));
    const v2Admin = await handleAdminV2Route({
      pathname: fullPath,
      method: req.method,
      v2Repo,
      actorEmail: actorUser.email,
      readJson: async <T>() => (req.body || {}) as T,
    });
    if (v2Admin) {
      if (v2Admin.headers) {
        for (const [k, v] of Object.entries(v2Admin.headers)) res.setHeader(k, v);
      }
      return res.status(v2Admin.status).json(v2Admin.body);
    }
    return next();
  });

  // Home Manager API
  app.get('/api/admin/home', async (_req, res) => {
    const [draft, published, revisions] = await Promise.all([
      repo.getDraftHomeLayout(),
      repo.getPublishedHomeLayout(),
      repo.listHomeRevisions(),
    ]);
    res.json({ draft, published, revisions });
  });

  app.put('/api/admin/home/draft', async (req: AuthedRequest, res) => {
    const layout = req.body as HomeLayoutDocument;
    if (!layout || !Array.isArray(layout.blocks)) {
      return res.status(400).json({ error: 'Invalid layout document' });
    }
    const saved = await repo.saveDraftHomeLayout({
      ...layout,
      editorName: req.adminSession?.name || 'Salikram Timalsina',
    });
    res.json(saved);
  });

  app.post('/api/admin/home/publish', async (req: AuthedRequest, res) => {
    const { note } = req.body as { note?: string };
    const published = await repo.publishHomeLayout('home-draft-current', req.adminSession?.name || 'Salikram Timalsina', note);
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: req.adminSession?.name || 'Salikram Timalsina',
      action: 'home.publish',
      entityType: 'home_layout',
      entityId: published.id,
      summary: `Homepage v${published.versionNumber} published`,
      iconType: 'home',
      createdAt: 'Just now',
    });
    res.json(published);
  });

  app.post('/api/admin/home/schedule', async (req: AuthedRequest, res) => {
    const { scheduledAt, layout } = req.body as { scheduledAt: string; layout: HomeLayoutDocument };
    if (!scheduledAt || !layout) return res.status(400).json({ error: 'scheduledAt and layout are required.' });
    const sched = await repo.scheduleHomeLayout(layout, scheduledAt);
    res.json(sched);
  });

  app.post('/api/admin/home/rollback', async (req: AuthedRequest, res) => {
    const { versionId } = req.body as { versionId: string };
    const draft = await repo.rollbackHomeLayout(versionId, req.adminSession?.name || 'Salikram Timalsina');
    res.json(draft);
  });

  app.post('/api/admin/home/reset', async (req: AuthedRequest, res) => {
    const draft = await repo.saveDraftHomeLayout({
      ...DEFAULT_HOME_LAYOUT,
      id: 'home-draft-current',
      status: 'draft',
      editorName: req.adminSession?.name || 'Salikram Timalsina',
      note: 'Reset to original default template',
    });
    res.json(draft);
  });

  const publicAssetsDir = path.resolve(process.cwd(), 'public');
  const checkPublicAssetExists = (assetUrl: string) => {
    const rel = assetUrl.replace(/^\/+/, '');
    const resolved = confinePath(publicAssetsDir, rel);
    return Boolean(resolved && fs.existsSync(resolved));
  };

  app.get('/api/admin/home/templates', (_req, res) => {
    res.json({ templates: listAvailableHomeTemplates() });
  });

  app.get('/api/admin/home/templates/original-preview', async (_req, res) => {
    res.json(await getOriginalTemplateLivePreview(repo));
  });

  app.post('/api/admin/home/import/validate', async (req, res) => {
    try {
      const { templateId } = (req.body || {}) as { templateId?: string };
      res.json(await validateHomeTemplate(repo, templateId, { existingAssetChecker: checkPublicAssetExists }));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/preview', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        templateId?: string;
        mode?: HomeImportMode;
        selectedKeys?: ImportSectionKey[];
      };
      res.json(
        await previewHomeTemplateImport(repo, {
          ...body,
          existingAssetChecker: checkPublicAssetExists,
        })
      );
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/start', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can start template imports.' });
    }
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      res.json(await startHomeTemplateImport(repo, req.body as HomeImportExecuteRequest, actor));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/step', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can run template import stages.' });
    }
    const { jobId } = (req.body || {}) as { jobId?: string };
    if (!jobId) return res.status(400).json({ error: 'jobId is required.' });
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      res.json(
        await stepHomeTemplateImport(repo, jobId, actor, {
          existingAssetChecker: checkPublicAssetExists,
        })
      );
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/cancel', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can cancel template imports.' });
    }
    const { jobId } = (req.body || {}) as { jobId?: string };
    if (!jobId) return res.status(400).json({ error: 'jobId is required.' });
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      res.json(await cancelHomeTemplateImportStep(repo, jobId, actor));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/admin/home/import/jobs/:id', async (req, res) => {
    const job = await repo.getHomeImportJob(req.params.id);
    if (!job) return res.status(404).json({ error: 'Import job not found.' });
    res.json({ job });
  });

  app.post('/api/admin/home/import/approve-scheduled', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can approve sample scheduled content.' });
    }
    const body = (req.body || {}) as { articleIds?: string[]; publishNow?: boolean };
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      res.json(
        await approveScheduledSampleContent(
          repo,
          { articleIds: body.articleIds || [], publishNow: body.publishNow },
          actor
        )
      );
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/execute', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can execute template imports.' });
    }
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      const result = await executeHomeTemplateImport(
        repo,
        req.body as HomeImportExecuteRequest,
        actor,
        { existingAssetChecker: checkPublicAssetExists }
      );
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/publish', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can publish imported website content.' });
    }
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      const result = await publishImportedHomeAndContent(repo, req.body || {}, actor);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/admin/home/import/history', async (_req, res) => {
    res.json({ history: await repo.getHomeImportHistory() });
  });

  app.post('/api/admin/home/import/rollback/inspect', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can inspect template import rollbacks.' });
    }
    const { jobId, importId } = (req.body || {}) as { jobId?: string; importId?: string };
    const id = jobId || importId;
    if (!id) return res.status(400).json({ error: 'jobId or importId is required.' });
    try {
      res.json(await inspectHomeImportRollback(repo, id));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/rollback/step', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can roll back template imports.' });
    }
    const { jobId, importId, conflictResolutions } = (req.body || {}) as {
      jobId?: string;
      importId?: string;
      conflictResolutions?: Record<string, RollbackConflictResolution>;
    };
    const id = jobId || importId;
    if (!id) return res.status(400).json({ error: 'jobId or importId is required.' });
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      res.json(await stepHomeImportRollback(repo, { jobId: id, conflictResolutions }, actor));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/admin/home/import/rollback', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only website owners can roll back template imports.' });
    }
    const { importId, conflictResolutions } = (req.body || {}) as {
      importId?: string;
      conflictResolutions?: Record<string, RollbackConflictResolution>;
    };
    if (!importId) return res.status(400).json({ error: 'importId is required.' });
    try {
      const actor = {
        email: req.adminSession?.email || 'iamsalikram2057@gmail.com',
        name: req.adminSession?.name || 'Salikram Timalsina',
      };
      res.json(await rollbackHomeTemplateImport(repo, importId, actor, conflictResolutions));
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Articles CRUD
  app.get('/api/admin/articles', async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json(await repo.listArticles({ status, category, search }));
  });

  app.post('/api/admin/articles', async (req: AuthedRequest, res) => {
    const body = req.body as ArticleRecord & { confirmUnpublish?: boolean; revisionNote?: string };
    if (!body.title?.trim() || !body.slug?.trim()) {
      return res.status(400).json({ error: 'Title and slug are required.' });
    }
    const existing = body.id ? (await repo.listArticles()).find((a) => a.id === body.id) : undefined;
    const safeStatus: ArticleRecord['status'] = body.status || 'draft';

    if (
      existing?.status === 'published' &&
      (safeStatus === 'draft' || safeStatus === 'scheduled') &&
      !body.confirmUnpublish
    ) {
      return res.status(409).json({
        error:
          'Published articles cannot be downgraded directly to draft or scheduled without unpublishing. Save a working draft or confirm Unpublish instead.',
      });
    }

    const cleanBodyHtml = sanitizeRichArticleHtml(body.bodyHtml || '');
    const stats = computeReadingStats(cleanBodyHtml, body.meta?.manualReadingTime);
    const workflowState = body.workflowState === 'pending_review' && safeStatus === 'draft' ? 'pending_review' : null;
    const cleanedMeta = { ...(body.meta || {}) };
    if (safeStatus === 'published' || body.confirmUnpublish) {
      delete cleanedMeta.workingDraftRevisionId;
      delete cleanedMeta.workingDraftFields;
    }

    const cleanArticle: ArticleRecord = {
      ...body,
      id: body.id || `art-${Date.now()}`,
      slug: body.slug.trim().toLowerCase().replace(/[^a-z0-9\u0900-\u097f-]+/g, '-').replace(/^-+|-+$/g, '') || `article-${Date.now()}`,
      bodyHtml: cleanBodyHtml,
      readingTime: stats.readingTimeLabel,
      status: safeStatus,
      workflowState,
      meta: cleanedMeta,
      publishedAt:
        safeStatus === 'published'
          ? body.publishedAt || existing?.publishedAt || new Date().toISOString()
          : (body.publishedAt ?? existing?.publishedAt ?? null),
      coverImage: sanitizeUrl(body.coverImage) || SALIKRAM_ASSET_URLS.banners.articles,
      createdAt: body.createdAt || existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    delete (cleanArticle as unknown as Record<string, unknown>).confirmUnpublish;
    delete (cleanArticle as unknown as Record<string, unknown>).revisionNote;

    const saved = await repo.upsertArticle(cleanArticle);
    if (saved.status === 'published' || body.confirmUnpublish) {
      await repo.deleteWorkingDraftRevision(saved.id).catch(() => {});
    }
    await repo.saveArticleRevision({
      id: `rev-${Date.now()}`,
      articleId: saved.id,
      revisionNumber: 0,
      kind: saved.status === 'published' ? 'published' : 'manual',
      title: saved.title,
      subtitle: saved.subtitle,
      slug: saved.slug,
      excerpt: saved.excerpt,
      bodyHtml: saved.bodyHtml,
      meta: saved.meta,
      editorEmail: req.adminSession?.email || 'admin',
      editorName: req.adminSession?.name || 'Salikram Timalsina',
      note: body.revisionNote || (saved.status === 'published' ? 'Published article snapshot' : 'Saved article snapshot'),
      createdAt: new Date().toISOString(),
    }).catch(() => {});
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: req.adminSession?.name || 'Salikram Timalsina',
      action: `article.${saved.status}`,
      entityType: 'article',
      entityId: saved.id,
      summary: `Article ${saved.status}: "${saved.title}"`,
      iconType: 'article',
      createdAt: 'Just now',
    });
    res.json(saved);
  });

  app.post('/api/admin/articles/bulk', async (req: AuthedRequest, res) => {
    const { ids, action } = req.body as {
      ids?: string[];
      action?: 'published' | 'draft' | 'archived' | 'trashed' | 'delete';
    };
    if (!Array.isArray(ids) || !ids.length || !action) {
      return res.status(400).json({ error: 'ids array and action are required.' });
    }
    const allowed = ['published', 'draft', 'archived', 'trashed', 'delete'];
    if (!allowed.includes(action)) {
      return res.status(400).json({ error: 'Invalid bulk action.' });
    }
    const affected = await repo.bulkArticlesAction(ids, action);
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: req.adminSession?.name || 'Salikram Timalsina',
      action: `article.bulk_${action}`,
      entityType: 'article',
      summary: `Bulk action (${action}) applied to ${affected} article(s)`,
      iconType: 'article',
      createdAt: 'Just now',
    });
    res.json({ ok: true, affected });
  });

  app.delete('/api/admin/articles/:id', async (req, res) => {
    await repo.deleteArticle(req.params.id);
    res.json({ ok: true });
  });

  // Pages CRUD
  app.get('/api/admin/pages', async (_req, res) => res.json(await repo.listPages(true)));
  app.post('/api/admin/pages', async (req, res) => {
    const body = req.body as PageRecord;
    const cleanSlug = body.slug.trim().toLowerCase().replace(/^\/+/, '').replace(/[^a-z0-9-/]+/g, '-');
    if (!body.id && isReservedSystemPath(cleanSlug)) {
      return res.status(400).json({ error: `Slug "${cleanSlug}" is a reserved system route.` });
    }
    const cleanContent = sanitizePageContent(body.content);
    const saved = await repo.upsertPage({ ...body, id: body.id || `pg-${Date.now()}`, slug: cleanSlug, content: cleanContent });
    res.json(saved);
  });
  app.delete('/api/admin/pages/:id', async (req, res) => {
    await repo.deletePage(req.params.id);
    res.json({ ok: true });
  });

  // Videos CRUD
  app.get('/api/admin/videos', async (_req, res) => res.json(await repo.listVideos(true)));
  app.post('/api/admin/videos', async (req, res) => {
    const v = req.body as VideoRecord;
    const saved = await repo.upsertVideo({
      ...v,
      id: v.id || `vid-${Date.now()}`,
      sourceUrl: sanitizeUrl(v.sourceUrl),
      createdAt: v.createdAt || new Date().toISOString(),
    });
    res.json(saved);
  });
  app.delete('/api/admin/videos/:id', async (req, res) => {
    await repo.deleteVideo(req.params.id);
    res.json({ ok: true });
  });

  // Gallery CRUD
  app.get('/api/admin/gallery', async (_req, res) => res.json(await repo.listGalleryAlbums(true)));
  app.post('/api/admin/gallery', async (req, res) => {
    const al = req.body as GalleryAlbumRecord;
    const saved = await repo.upsertGalleryAlbum({
      ...al,
      id: al.id || `alb-${Date.now()}`,
      createdAt: al.createdAt || new Date().toISOString(),
    });
    res.json(saved);
  });
  app.delete('/api/admin/gallery/:id', async (req, res) => {
    await repo.deleteGalleryAlbum(req.params.id);
    res.json({ ok: true });
  });
  app.post('/api/admin/gallery/photos', async (req, res) => {
    const ph = req.body as GalleryPhotoRecord;
    const saved = await repo.upsertGalleryPhoto({
      ...ph,
      id: ph.id || `ph-${Date.now()}`,
      createdAt: ph.createdAt || new Date().toISOString(),
    });
    res.json(saved);
  });
  app.delete('/api/admin/gallery/photos/:id', async (req, res) => {
    await repo.deleteGalleryPhoto(req.params.id);
    res.json({ ok: true });
  });

  // Documents CRUD
  app.get('/api/admin/documents', async (_req, res) => res.json(await repo.listDocuments(true)));
  app.post('/api/admin/documents', async (req, res) => {
    const d = req.body as DocumentRecord;
    const saved = await repo.upsertDocument({
      ...d,
      id: d.id || `doc-${Date.now()}`,
      createdAt: d.createdAt || new Date().toISOString(),
    });
    res.json(saved);
  });
  app.delete('/api/admin/documents/:id', async (req, res) => {
    await repo.deleteDocument(req.params.id);
    res.json({ ok: true });
  });

  // Media Library & Safe Base64 Upload + Usage Lookup + Replacement
  app.get('/api/admin/media', async (_req, res) => res.json(await repo.listMedia()));
  app.get('/api/admin/media/:id/usage', async (req, res) => {
    const all = await repo.listMedia();
    const target = all.find((m) => m.id === req.params.id);
    if (!target) return res.json({ refs: [] });
    res.json({ refs: await repo.findMediaUsage(target.url) });
  });
  app.post('/api/admin/upload', async (req, res) => {
    const { fileName, mimeType, base64Data, folder, altText, replaceAssetId } = req.body as {
      fileName: string;
      mimeType: string;
      base64Data: string;
      folder?: string;
      altText?: string;
      replaceAssetId?: string;
    };
    const allowedMimes = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ];
    if (!fileName || !allowedMimes.includes(mimeType)) {
      return res.status(400).json({ error: 'Unsupported file type.' });
    }
    const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length > 4_500_000) {
      return res.status(400).json({ error: 'File exceeds 4.5 MB limit.' });
    }
    const existing = replaceAssetId ? (await repo.listMedia()).find((m) => m.id === replaceAssetId) : undefined;
    const safeName =
      existing && existing.url.startsWith('/uploads/')
        ? path.basename(existing.url).replace(/[^a-zA-Z0-9._-]/g, '_')
        : `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const dest = confinePath(uploadsDir, safeName);
    if (!dest) return res.status(400).json({ error: 'Invalid upload path.' });
    fs.writeFileSync(dest, buffer);

    const asset: MediaAssetRecord = {
      id: existing?.id || replaceAssetId || `med-${Date.now()}`,
      folder: existing?.folder || folder || 'general',
      fileName: existing?.fileName || safeName,
      mimeType,
      sizeBytes: buffer.length,
      url: existing?.url || `/uploads/${safeName}`,
      altText: altText ?? existing?.altText ?? fileName,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    await repo.upsertMedia(asset);
    res.status(201).json(asset);
  });
  app.post('/api/admin/media/bulk-import', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only the website owner can bulk-import assets.' });
    }
    const body = (req.body || {}) as {
      relativePath?: string;
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      altText?: string;
      caption?: string;
      location?: string;
    };
    const normPath = normalizeSalikramRelativePath(String(body.relativePath || body.fileName || ''));
    if (!normPath) {
      return res.status(400).json({ error: 'Invalid or disallowed manifest path.' });
    }
    const target = resolveManifestTarget(normPath);
    if (!target) {
      return res.status(400).json({ error: `Path "${normPath}" is not in the recognized asset manifest.` });
    }
    const claimedMime = String(body.mimeType || '').toLowerCase();
    const isAllowedMime =
      !claimedMime || (ALLOWED_BULK_IMPORT_MIMES as readonly string[]).includes(claimedMime);
    if (!isAllowedMime) {
      return res.status(400).json({ error: `Unsupported file type: ${claimedMime}` });
    }
    const cleanBase64 = String(body.base64Data || '').replace(/^data:[^;]+;base64,/, '');
    if (!cleanBase64) return res.status(400).json({ error: 'Missing file data.' });
    const buffer = Buffer.from(cleanBase64, 'base64');
    const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const sigCheck = validateMediaFileSignature(bytes, claimedMime, target.fileName);
    if (!sigCheck.ok || !sigCheck.detectedMime) {
      return res.status(400).json({ error: sigCheck.error || 'File signature validation failed.' });
    }
    const maxBytes = sigCheck.detectedMime === 'video/mp4' ? 12_000_000 : 4_500_000;
    if (buffer.length > maxBytes) {
      return res.status(400).json({ error: `File exceeds ${sigCheck.detectedMime === 'video/mp4' ? '12 MB' : '4.5 MB'} limit.` });
    }

    const hashHex = crypto.createHash('sha256').update(buffer).digest('hex');
    const shortHash = hashHex.slice(0, 16);
    const dedupeId = `sk-${shortHash}`;
    const safeFileName = `sk-${shortHash}-${target.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const existingAll = await repo.listMedia();
    const existing = existingAll.find(
      (m) => m.id === dedupeId || m.fileName === safeFileName || m.fileName.startsWith(`sk-${shortHash}-`)
    );
    if (existing) {
      return res.json({ asset: existing, deduplicated: true, sha256: hashHex, target, relativePath: normPath });
    }

    const dest = confinePath(uploadsDir, safeFileName);
    if (!dest) return res.status(400).json({ error: 'Invalid upload path.' });
    fs.writeFileSync(dest, buffer);

    const safeFolder = target.collection.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const baseCaption = body.caption ?? (target.kind === 'photo' ? target.entry.caption : undefined);
    const resolvedLocation = body.location ?? (target.kind === 'photo' ? target.entry.location : undefined);
    const resolvedCaption =
      baseCaption && resolvedLocation && !baseCaption.toLowerCase().includes(resolvedLocation.toLowerCase())
        ? `${baseCaption} (${resolvedLocation})`
        : baseCaption || resolvedLocation;
    const asset: MediaAssetRecord = {
      id: dedupeId,
      folder: safeFolder,
      fileName: safeFileName,
      mimeType: sigCheck.detectedMime,
      sizeBytes: buffer.length,
      url: `/uploads/${safeFileName}`,
      altText: body.altText ?? target.alt,
      caption: resolvedCaption,
      createdAt: new Date().toISOString(),
    };
    await repo.upsertMedia(asset);
    return res.status(201).json({ asset, deduplicated: false, sha256: hashHex, target, relativePath: normPath, location: resolvedLocation });
  });
  app.post('/api/admin/media/manifest-stage', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only the website owner can stage manifest assignments.' });
    }
    const body = (req.body || {}) as {
      assignments?: StagedAssetAssignment[];
      allowOverwriteExisting?: boolean;
      applyLoginAppearance?: boolean;
    };
    const assignments = Array.isArray(body.assignments) ? body.assignments : [];
    if (assignments.length === 0) return res.status(400).json({ error: 'No asset assignments provided.' });
    const v2Repo = new V2Repository(createSqliteSqlDb(repo.getRawDb()));
    const currentDraft = await v2Repo.getV2DraftConfig();
    const staged = buildDraftPatchFromManifestAssignments(currentDraft, assignments, {
      allowOverwriteExisting: body.allowOverwriteExisting === true,
    });
    const actorEmail = req.adminSession?.email || 'iamsalikram2057@gmail.com';
    const savedDraft = await v2Repo.saveV2DraftConfig(
      staged.nextDraft,
      actorEmail,
      `Staged ${staged.appliedSlots.length} Salikram manifest asset(s) as draft`
    );
    const existingVideos = await repo.listVideos(true);
    const createdVideoIds: string[] = [];
    const previousVideoSnapshots: Array<typeof existingVideos[number]> = [];
    const skippedVideos: Array<{ slug: string; title: string; reason: string }> = [];
    for (const film of staged.filmDrafts) {
      const slug = `salikram-${film.id}`;
      const match = existingVideos.find((v) => v.slug === slug || v.sourceUrl === film.sourceUrl);
      if (match) {
        if (match.status === 'published') {
          skippedVideos.push({ slug, title: match.title, reason: 'Existing published video preserved' });
          continue;
        }
        const nextThumb = match.thumbnailUrl && !body.allowOverwriteExisting ? match.thumbnailUrl : film.thumbnailUrl || match.thumbnailUrl;
        const nextDuration = match.duration && !body.allowOverwriteExisting ? match.duration : film.duration;
        if (nextThumb !== match.thumbnailUrl || nextDuration !== match.duration) {
          previousVideoSnapshots.push(match);
          await repo.upsertVideo({ ...match, thumbnailUrl: nextThumb, duration: nextDuration });
        } else {
          skippedVideos.push({ slug, title: match.title, reason: 'Existing draft video preserved' });
        }
        continue;
      }
      const newVideo = {
        id: `vid-sk-${film.id}`,
        slug,
        title: film.title,
        description: `${film.title} (${film.orientation})`,
        category: 'Field Films',
        duration: film.duration,
        thumbnailUrl: film.thumbnailUrl || '',
        sourceType: 'mp4' as const,
        sourceUrl: film.sourceUrl,
        views: 0,
        status: 'draft' as const,
        sortOrder: film.id,
        publishedAt: '',
        createdAt: new Date().toISOString(),
      };
      await repo.upsertVideo(newVideo);
      createdVideoIds.push(newVideo.id);
    }

    const createdAlbumIds: string[] = [];
    const createdTravelIds: string[] = [];
    const createdLifeLatelyIds: string[] = [];
    const createdArticleIds: string[] = [];
    const createdLiteratureIds: string[] = [];

    const hasPhotoAssignments = assignments.some((a) =>
      (normalizeSalikramRelativePath(a.relativePath) || a.relativePath).startsWith('photos/')
    );
    if (hasPhotoAssignments) {
      const urlByRelative = new Map(
        assignments.map((a) => [(normalizeSalikramRelativePath(a.relativePath) || a.relativePath).toLowerCase(), a.mediaUrl])
      );
      const nowIso = new Date().toISOString();

      const { albums: builtAlbums, photos: builtPhotos } = buildPersonalisedAlbumsAndPhotos(urlByRelative, {
        status: 'draft',
        nowIso,
      });
      const existingAlbums = await repo.listGalleryAlbums(true);
      for (const al of builtAlbums) {
        const existingAl = existingAlbums.find((x) => x.id === al.id || x.slug === al.slug);
        if (existingAl) continue;
        await repo.upsertGalleryAlbum(al);
        createdAlbumIds.push(al.id);
        for (const ph of builtPhotos.filter((p) => p.albumId === al.id)) {
          await repo.upsertGalleryPhoto(ph);
        }
      }

      const existingTravel = await v2Repo.listTravel(true);
      for (const trv of buildPersonalisedTravel(urlByRelative, { status: 'draft', nowIso })) {
        if (existingTravel.some((x) => x.id === trv.id || x.slug === trv.slug)) continue;
        await v2Repo.upsertTravel(trv);
        createdTravelIds.push(trv.id);
      }

      const existingLife = await v2Repo.listLifeLately(true);
      for (const ll of buildPersonalisedLifeLately(urlByRelative, { status: 'draft', nowIso })) {
        if (existingLife.some((x) => x.id === ll.id)) continue;
        await v2Repo.upsertLifeLately(ll);
        createdLifeLatelyIds.push(ll.id);
      }

      const { articles: starterArticles, literature: starterLit } = buildPersonalisedStarterContent(urlByRelative, {
        status: 'draft',
        nowIso,
      });
      const existingArticles = await repo.listArticles();
      for (const art of starterArticles) {
        if (existingArticles.some((x) => x.id === art.id || x.slug === art.slug)) continue;
        await repo.upsertArticle(art);
        createdArticleIds.push(art.id);
      }
      const existingLit = await v2Repo.listLiterature(true);
      for (const lit of starterLit) {
        if (existingLit.some((x) => x.id === lit.id || x.slug === lit.slug)) continue;
        await v2Repo.upsertLiterature(lit);
        createdLiteratureIds.push(lit.id);
      }
    }

    let previousLoginAppearance: Record<string, unknown> | null = null;
    if (body.applyLoginAppearance === true && Object.keys(staged.loginAppearancePatch).length > 0) {
      const authRepo = new AdminAuthRepository(createSqliteSqlDb(repo.getRawDb()));
      const currentAppearance = (await authRepo.getLoginAppearance()).appearance;
      previousLoginAppearance = { ...currentAppearance };
      await authRepo.saveLoginAppearance({ ...currentAppearance, ...staged.loginAppearancePatch }, actorEmail);
    }

    return res.json({
      ok: true,
      appliedSlots: staged.appliedSlots,
      skippedSlots: staged.skippedSlots,
      unassignedOptional: staged.unassignedOptional,
      filmDrafts: staged.filmDrafts,
      createdVideoIds,
      createdAlbumIds,
      createdTravelIds,
      createdLifeLatelyIds,
      createdArticleIds,
      createdLiteratureIds,
      previousVideoSnapshots,
      skippedVideos,
      previousSnapshot: staged.previousSnapshot,
      previousLoginAppearance,
      draftConfig: savedDraft,
    });
  });
  app.post('/api/admin/media/manifest-undo', async (req: AuthedRequest, res) => {
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only the website owner can undo staged manifest assignments.' });
    }
    const body = (req.body || {}) as {
      previousSnapshot?: V2SiteConfig;
      createdVideoIds?: string[];
      createdAlbumIds?: string[];
      createdTravelIds?: string[];
      createdLifeLatelyIds?: string[];
      createdArticleIds?: string[];
      createdLiteratureIds?: string[];
      previousVideoSnapshots?: Array<Record<string, unknown>>;
      previousLoginAppearance?: Record<string, unknown> | null;
    };
    if (!body.previousSnapshot || typeof body.previousSnapshot !== 'object') {
      return res.status(400).json({ error: 'Missing previousSnapshot to restore.' });
    }
    const v2Repo = new V2Repository(createSqliteSqlDb(repo.getRawDb()));
    const actorEmail = req.adminSession?.email || 'iamsalikram2057@gmail.com';
    const restored = await v2Repo.saveV2DraftConfig(
      body.previousSnapshot,
      actorEmail,
      'Reverted last staged Salikram manifest assignment'
    );
    const deletedDraftVideoIds: string[] = [];
    const restoredVideoIds: string[] = [];
    const existingVideos = await repo.listVideos(true);
    if (Array.isArray(body.createdVideoIds)) {
      for (const vidId of body.createdVideoIds) {
        if (typeof vidId !== 'string' || !vidId) continue;
        const found = existingVideos.find((v) => v.id === vidId);
        if (found && found.status === 'draft') {
          await repo.deleteVideo(vidId);
          deletedDraftVideoIds.push(vidId);
        }
      }
    }
    if (Array.isArray(body.previousVideoSnapshots)) {
      for (const snap of body.previousVideoSnapshots) {
        const vidId = typeof snap?.id === 'string' ? snap.id : '';
        if (!vidId) continue;
        const found = existingVideos.find((v) => v.id === vidId);
        if (found && found.status === 'draft') {
          await repo.upsertVideo(snap as unknown as typeof existingVideos[number]);
          restoredVideoIds.push(vidId);
        }
      }
    }
    if (Array.isArray(body.createdAlbumIds) && body.createdAlbumIds.length > 0) {
      const existingAlbums = await repo.listGalleryAlbums(true);
      for (const alId of body.createdAlbumIds) {
        const found = existingAlbums.find((x) => x.id === alId);
        if (found && found.status === 'draft') await repo.deleteGalleryAlbum(alId);
      }
    }
    if (Array.isArray(body.createdTravelIds) && body.createdTravelIds.length > 0) {
      const existingTravel = await v2Repo.listTravel(true);
      for (const trId of body.createdTravelIds) {
        const found = existingTravel.find((x) => x.id === trId);
        if (found && found.status === 'draft') await v2Repo.deleteTravel(trId);
      }
    }
    if (Array.isArray(body.createdLifeLatelyIds) && body.createdLifeLatelyIds.length > 0) {
      const existingLife = await v2Repo.listLifeLately(true);
      for (const llId of body.createdLifeLatelyIds) {
        const found = existingLife.find((x) => x.id === llId);
        if (found && found.status === 'draft') await v2Repo.deleteLifeLately(llId);
      }
    }
    if (Array.isArray(body.createdArticleIds) && body.createdArticleIds.length > 0) {
      const existingArticles = await repo.listArticles();
      for (const artId of body.createdArticleIds) {
        const found = existingArticles.find((x) => x.id === artId);
        if (found && found.status === 'draft') await repo.deleteArticle(artId);
      }
    }
    if (Array.isArray(body.createdLiteratureIds) && body.createdLiteratureIds.length > 0) {
      const existingLit = await v2Repo.listLiterature(true);
      for (const litId of body.createdLiteratureIds) {
        const found = existingLit.find((x) => x.id === litId);
        if (found && found.status === 'draft') await v2Repo.deleteLiterature(litId);
      }
    }
    let restoredLoginAppearance = false;
    if (body.previousLoginAppearance && typeof body.previousLoginAppearance === 'object') {
      const authRepo = new AdminAuthRepository(createSqliteSqlDb(repo.getRawDb()));
      await authRepo.saveLoginAppearance(body.previousLoginAppearance, actorEmail);
      restoredLoginAppearance = true;
    }
    return res.json({ ok: true, draftConfig: restored, deletedDraftVideoIds, restoredVideoIds, restoredLoginAppearance });
  });
  app.delete('/api/admin/media/:id', async (req, res) => {
    await repo.deleteMedia(req.params.id);
    res.json({ ok: true });
  });

  // Comments Moderation
  app.get('/api/admin/comments', async (_req, res) => res.json(await repo.listComments()));
  app.patch('/api/admin/comments/:id', async (req, res) => {
    const updated = await repo.updateComment(req.params.id, req.body);
    res.json(updated);
  });
  app.delete('/api/admin/comments/:id', async (req, res) => {
    await repo.deleteComment(req.params.id);
    res.json({ ok: true });
  });

  // Messages Inbox
  app.get('/api/admin/messages', async (_req, res) => res.json(await repo.listMessages()));
  app.patch('/api/admin/messages/:id', async (req, res) => {
    const updated = await repo.updateMessage(req.params.id, req.body);
    res.json(updated);
  });

  // Newsletter & Campaigns
  app.get('/api/admin/newsletter', async (_req, res) => res.json(await repo.listSubscribers()));
  app.get('/api/admin/newsletter/campaigns', async (_req, res) => res.json(await repo.listNewsletterCampaigns()));
  app.post('/api/admin/newsletter/campaigns', async (req, res) => {
    const body = req.body as NewsletterCampaignRecord;
    if (!body.subject?.trim()) return res.status(400).json({ error: 'Subject is required.' });
    const saved = await repo.upsertNewsletterCampaign({
      ...body,
      id: body.id || `camp-${Date.now()}`,
      bodyHtml: sanitizeRichArticleHtml(body.bodyHtml || ''),
      createdAt: body.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    res.json(saved);
  });
  app.delete('/api/admin/newsletter/campaigns/:id', async (req, res) => {
    await repo.deleteNewsletterCampaign(req.params.id);
    res.json({ ok: true });
  });
  app.patch('/api/admin/newsletter/:id', async (req, res) => {
    await repo.updateSubscriber(req.params.id, req.body);
    res.json({ ok: true });
  });

  // Announcements
  app.get('/api/admin/announcements', async (_req, res) => res.json(await repo.listAnnouncements(false)));
  app.post('/api/admin/announcements', async (req, res) => {
    const a = req.body as AnnouncementRecord;
    res.json(await repo.upsertAnnouncement({ ...a, id: a.id || `ann-${Date.now()}`, createdAt: a.createdAt || new Date().toISOString() }));
  });
  app.delete('/api/admin/announcements/:id', async (req, res) => {
    await repo.deleteAnnouncement(req.params.id);
    res.json({ ok: true });
  });

  // Ad Slots
  app.get('/api/admin/ads', async (_req, res) => res.json(await repo.listAdSlots()));
  app.post('/api/admin/ads', async (req, res) => {
    const slot = req.body as AdSlotRecord;
    res.json(await repo.upsertAdSlot(slot));
  });

  // Development-only preview sample cleanup (never enabled in production or Cloudflare Workers/D1)
  app.post('/api/admin/dev/cleanup-sample-data', async (req: AuthedRequest, res) => {
    if (IS_PROD || !ALLOW_PREVIEW_ADMIN) {
      return res.status(404).json({ error: 'Not found.' });
    }
    if (!req.isDemoPreview && req.adminSession?.role !== 'owner') {
      return res.status(403).json({ error: 'Only the website owner can clean preview sample data.' });
    }
    try {
      const result = cleanupUntouchedDemoRecords(DB_PATH);
      return res.json({
        ok: true,
        backupPath: result.backupPath ? path.relative(process.cwd(), result.backupPath) : null,
        removedByTable: result.removedByTable,
        totalRemoved: result.totalRemoved,
      });
    } catch (err) {
      return res.status(500).json({ error: 'Failed to clean preview sample data.', detail: String(err) });
    }
  });

  // Site Settings (Theme, Nav, Footer, Social, General, SEO, Integrations)
  app.get('/api/admin/settings', async (_req, res) => res.json(await repo.getSiteSettings()));
  app.put('/api/admin/settings', async (req: AuthedRequest, res) => {
    const incoming = req.body as SiteSettings;
    const current = await repo.getSiteSettings();
    const merged: SiteSettings = {
      ...current,
      ...incoming,
      maintenance: incoming.maintenance
        ? {
            ...(current.maintenance || getDefaultMaintenanceConfig(current.contactEmail)),
            ...incoming.maintenance,
            history:
              Array.isArray(incoming.maintenance.history) && incoming.maintenance.history.length > 0
                ? incoming.maintenance.history
                : current.maintenance?.history || [],
          }
        : current.maintenance,
    };
    const saved = await repo.updateSiteSettings(merged);
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: req.adminSession?.name || 'Salikram Timalsina',
      action: 'settings.update',
      entityType: 'site_settings',
      summary: 'Website settings saved',
      iconType: 'settings',
      createdAt: 'Just now',
    });
    res.json(saved);
  });

  // Maintenance Management APIs (Authenticated Admin Only)
  app.get('/api/admin/maintenance', async (_req, res) => {
    const settings = await repo.getSiteSettings();
    res.json({
      serverNowIso: new Date().toISOString(),
      maintenanceMode: settings.maintenanceMode,
      status: settings.maintenance?.status || (settings.maintenanceMode ? 'Maintenance Active' : 'Online'),
      maintenance: settings.maintenance,
      settings,
    });
  });

  app.put('/api/admin/maintenance/config', async (req: AuthedRequest, res) => {
    const patch = req.body as Partial<MaintenanceConfig>;
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);

    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      ...patch,
      customLogoUrl: patch.customLogoUrl !== undefined ? (patch.customLogoUrl ? sanitizeUrl(patch.customLogoUrl) : '') : prevMaint.customLogoUrl,
      backgroundImageUrl:
        patch.backgroundImageUrl !== undefined
          ? patch.backgroundImageUrl
            ? sanitizeUrl(patch.backgroundImageUrl)
            : ''
          : prevMaint.backgroundImageUrl,
      history: prevMaint.history || [],
    };

    const saved = await repo.updateSiteSettings({
      ...current,
      maintenance: nextMaint,
    });
    res.json({
      serverNowIso: new Date().toISOString(),
      maintenanceMode: saved.maintenanceMode,
      maintenance: saved.maintenance,
      settings: saved,
    });
  });

  app.post('/api/admin/maintenance/activate', async (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Partial<MaintenanceConfig>;
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();

    let endsAtIso: string | null = null;
    if (body.endDate && body.endTime) {
      const parsedEnd = kathmanduDateTimeToIso(body.endDate, body.endTime);
      if (!parsedEnd) {
        return res.status(400).json({ error: 'Invalid ending date or time (Asia/Kathmandu).' });
      }
      if (Date.parse(parsedEnd) <= Date.now()) {
        return res.status(400).json({ error: 'Ending date and time must be later than current time.' });
      }
      endsAtIso = parsedEnd;
    }

    const actor = req.adminSession?.name || req.adminSession?.email || 'Salikram Timalsina';
    const activateHistory: MaintenanceHistoryEntry[] = [
      {
        id: `mhist-${Date.now()}`,
        action: 'Activated maintenance immediately',
        status: 'Maintenance Active' as MaintenanceStatus,
        actor,
        startsAt: nowIso,
        endsAt: endsAtIso,
        timestamp: nowIso,
        note: endsAtIso ? `Auto-restore scheduled for ${body.endDate} ${body.endTime} NPT` : 'Manual restoration required unless scheduled',
      },
      ...(prevMaint.history || []),
    ].slice(0, 50);

    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      ...body,
      customLogoUrl: body.customLogoUrl !== undefined ? (body.customLogoUrl ? sanitizeUrl(body.customLogoUrl) : '') : prevMaint.customLogoUrl,
      backgroundImageUrl:
        body.backgroundImageUrl !== undefined ? (body.backgroundImageUrl ? sanitizeUrl(body.backgroundImageUrl) : '') : prevMaint.backgroundImageUrl,
      enabled: true,
      mode: 'immediate',
      status: 'Maintenance Active',
      startsAtIso: nowIso,
      endsAtIso,
      history: activateHistory,
    };

    const saved = await repo.updateSiteSettings({
      ...current,
      maintenanceMode: true,
      maintenance: nextMaint,
    });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: actor,
      action: 'maintenance.activate',
      entityType: 'site_settings',
      summary: 'Maintenance Mode activated immediately',
      iconType: 'settings',
      createdAt: 'Just now',
    });

    res.json({
      serverNowIso: nowIso,
      maintenanceMode: saved.maintenanceMode,
      maintenance: saved.maintenance,
      settings: saved,
    });
  });

  app.post('/api/admin/maintenance/extend', async (req: AuthedRequest, res) => {
    const minutes = Math.max(5, Math.min(1440, Number((req.body as { minutes?: number })?.minutes || 30)));
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const extended = extendMaintenanceEndTime(prevMaint, minutes);
    const nowIso = new Date().toISOString();
    const actor = req.adminSession?.name || req.adminSession?.email || 'Salikram Timalsina';

    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      enabled: true,
      autoRestore: true,
      mode: prevMaint.mode === 'off' ? 'immediate' : prevMaint.mode,
      endsAtIso: extended.endsAtIso,
      endDate: extended.endDate,
      endTime: extended.endTime,
      history: [
        {
          id: `mhist-${Date.now()}`,
          action: `Extended maintenance window by ${minutes} minutes`,
          status: prevMaint.status,
          actor,
          startsAt: prevMaint.startsAtIso,
          endsAt: extended.endsAtIso,
          timestamp: nowIso,
          note: `New end time: ${extended.endDate} ${extended.endTime} NPT`,
        },
        ...(prevMaint.history || []),
      ].slice(0, 50),
    };

    const saved = await repo.updateSiteSettings({ ...current, maintenance: nextMaint });
    res.json({
      serverNowIso: nowIso,
      maintenanceMode: saved.maintenanceMode,
      maintenance: saved.maintenance,
      settings: saved,
    });
  });

  app.post('/api/admin/maintenance/schedule', async (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Partial<MaintenanceConfig>;
    const validation = validateScheduleWindow(
      body.startDate || '',
      body.startTime || '',
      body.endDate || '',
      body.endTime || ''
    );
    if (validation.valid === false) {
      return res.status(400).json({ error: validation.error });
    }

    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    const actor = req.adminSession?.name || req.adminSession?.email || 'Salikram Timalsina';

    const candidateMaint: MaintenanceConfig = {
      ...prevMaint,
      ...body,
      customLogoUrl: body.customLogoUrl !== undefined ? (body.customLogoUrl ? sanitizeUrl(body.customLogoUrl) : '') : prevMaint.customLogoUrl,
      backgroundImageUrl:
        body.backgroundImageUrl !== undefined ? (body.backgroundImageUrl ? sanitizeUrl(body.backgroundImageUrl) : '') : prevMaint.backgroundImageUrl,
      enabled: true,
      mode: 'scheduled',
      startDate: body.startDate!,
      startTime: body.startTime!,
      endDate: body.endDate!,
      endTime: body.endTime!,
      startsAtIso: validation.startsAtIso,
      endsAtIso: validation.endsAtIso,
      autoRestore: body.autoRestore !== undefined ? body.autoRestore : prevMaint.autoRestore,
      history: prevMaint.history || [],
    };

    const evaluated = evaluateMaintenanceState({ ...current, maintenance: candidateMaint }, Date.now());
    const finalStatus: MaintenanceStatus = evaluated.status === 'Maintenance Completed' ? 'Maintenance Completed' : evaluated.status;

    const updatedHistory: MaintenanceHistoryEntry[] = [
      {
        id: `mhist-${Date.now()}`,
        action: 'Scheduled maintenance window',
        status: finalStatus,
        actor,
        startsAt: validation.startsAtIso,
        endsAt: validation.endsAtIso,
        timestamp: nowIso,
        note: `${body.startDate} ${body.startTime} → ${body.endDate} ${body.endTime} NPT`,
      },
      ...(evaluated.config.history || []),
    ].slice(0, 50);

    const saved = await repo.updateSiteSettings({
      ...current,
      maintenanceMode: evaluated.maintenanceMode,
      maintenance: {
        ...evaluated.config,
        history: updatedHistory,
      },
    });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: actor,
      action: 'maintenance.schedule',
      entityType: 'site_settings',
      summary: `Maintenance scheduled (${body.startDate} ${body.startTime} to ${body.endDate} ${body.endTime} NPT)`,
      iconType: 'settings',
      createdAt: 'Just now',
    });

    res.json({
      serverNowIso: nowIso,
      maintenanceMode: saved.maintenanceMode,
      maintenance: saved.maintenance,
      settings: saved,
    });
  });

  app.post('/api/admin/maintenance/cancel', async (req: AuthedRequest, res) => {
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    const actor = req.adminSession?.name || req.adminSession?.email || 'Salikram Timalsina';

    const cancelHistory: MaintenanceHistoryEntry[] = [
      {
        id: `mhist-${Date.now()}`,
        action: 'Cancelled scheduled maintenance',
        status: 'Maintenance Cancelled' as MaintenanceStatus,
        actor,
        startsAt: prevMaint.startsAtIso,
        endsAt: prevMaint.endsAtIso,
        timestamp: nowIso,
        note: 'Scheduled maintenance was cancelled before or during execution.',
      },
      ...(prevMaint.history || []),
    ].slice(0, 50);

    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      enabled: false,
      mode: 'off',
      status: 'Maintenance Cancelled',
      history: cancelHistory,
    };

    const saved = await repo.updateSiteSettings({
      ...current,
      maintenanceMode: false,
      maintenance: nextMaint,
    });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: actor,
      action: 'maintenance.cancel',
      entityType: 'site_settings',
      summary: 'Scheduled maintenance cancelled',
      iconType: 'settings',
      createdAt: 'Just now',
    });

    res.json({
      serverNowIso: nowIso,
      maintenanceMode: saved.maintenanceMode,
      maintenance: saved.maintenance,
      settings: saved,
    });
  });

  app.post('/api/admin/maintenance/disable', async (req: AuthedRequest, res) => {
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    const actor = req.adminSession?.name || req.adminSession?.email || 'Salikram Timalsina';
    const nextStatus: MaintenanceStatus =
      current.maintenanceMode || prevMaint.status === 'Maintenance Active' ? 'Maintenance Completed' : 'Online';

    const disableHistory: MaintenanceHistoryEntry[] = [
      {
        id: `mhist-${Date.now()}`,
        action: 'Disabled maintenance & restored website',
        status: nextStatus,
        actor,
        startsAt: prevMaint.startsAtIso,
        endsAt: nowIso,
        timestamp: nowIso,
        note: 'Original published website restored immediately with all layout and content preserved.',
      },
      ...(prevMaint.history || []),
    ].slice(0, 50);

    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      enabled: false,
      mode: 'off',
      status: nextStatus,
      lastCompletedAt: nextStatus === 'Maintenance Completed' ? nowIso : prevMaint.lastCompletedAt || null,
      history: disableHistory,
    };

    const saved = await repo.updateSiteSettings({
      ...current,
      maintenanceMode: false,
      maintenance: nextMaint,
    });
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: actor,
      action: 'maintenance.disable',
      entityType: 'site_settings',
      summary: 'Maintenance ended and website restored online',
      iconType: 'settings',
      createdAt: 'Just now',
    });

    res.json({
      serverNowIso: nowIso,
      maintenanceMode: saved.maintenanceMode,
      maintenance: saved.maintenance,
      settings: saved,
    });
  });

  // Authenticated Site Preview (allows signed-in admins in production/dev to inspect live homepage during maintenance without any public bypass URL)
  app.get('/api/admin/public-preview', async (_req, res) => {
    const [homeLayout, settings, announcements, articles, videos, albums, documents, adSlots, pages] = await Promise.all([
      repo.getPublishedHomeLayout(),
      repo.getSiteSettings(),
      repo.listAnnouncements(true),
      repo.listArticles({ status: 'published' }),
      repo.listVideos(false),
      repo.listGalleryAlbums(false),
      repo.listDocuments(false),
      repo.listAdSlots(),
      repo.listPages(false),
    ]);
    res.json({
      previewEnabled: ALLOW_PREVIEW_ADMIN,
      serverNowIso: new Date().toISOString(),
      homeLayout,
      settings: serializePublicSiteSettings(settings),
      announcements,
      articles,
      videos,
      albums,
      documents,
      adSlots: adSlots.filter((a) => a.enabled),
      pages: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title, template: p.template, showInSitemap: p.showInSitemap })),
    });
  });

  // Single-owner mode: historical users read-only; mutations disabled
  app.get('/api/admin/users', async (_req, res) => {
    const all = await repo.listUsers();
    res.json((all as Array<UserRecord & { passwordHash?: unknown }>).map(({ passwordHash: _ignored, ...safe }) => safe));
  });
  app.all(['/api/admin/users', '/api/admin/users/*'], (req, res, next) => {
    if (req.method === 'GET' && req.path === '/api/admin/users') return next();
    return res.status(403).json({
      error: 'Single-owner mode: creating, inviting, modifying, or deleting additional administrator accounts is disabled.',
    });
  });

  // Redirects
  app.get('/api/admin/redirects', async (_req, res) => res.json(await repo.listRedirects()));
  app.post('/api/admin/redirects', async (req, res) => {
    const r = req.body as RedirectRecord;
    res.json(await repo.upsertRedirect({ ...r, id: r.id || `red-${Date.now()}`, createdAt: r.createdAt || new Date().toISOString() }));
  });
  app.delete('/api/admin/redirects/:id', async (req, res) => {
    await repo.deleteRedirect(req.params.id);
    res.json({ ok: true });
  });

  // Global Admin Search
  app.get('/api/admin/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json(await repo.searchAdminRecords(q));
  });

  // Audit & Backup & Scheduled Publish Trigger
  app.get('/api/admin/audit', async (_req, res) => res.json(await repo.listAuditLogs(60)));
  app.get('/api/admin/backups', async (_req, res) => res.json(await repo.listBackups()));
  app.get('/api/admin/backup', async (req, res) => {
    const scope = req.query.scope === 'full' ? 'full' : 'database';
    const snap = await repo.exportBackupSnapshot(scope);
    res.json(snap);
  });
  app.post('/api/admin/backup', async (req: AuthedRequest, res) => {
    const { type, note } = (req.body || {}) as { type?: 'database' | 'full'; note?: string };
    const created = await repo.createPersistedBackup(
      req.adminSession?.email || 'admin',
      type === 'full' ? 'full' : 'database',
      note
    );
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: req.adminSession?.email || 'admin',
      actorName: req.adminSession?.name || 'Salikram Timalsina',
      action: 'backup.create',
      entityType: 'system',
      entityId: created.record.id,
      summary: `Created ${created.record.scope} backup (${created.record.id})`,
      iconType: 'settings',
      createdAt: 'Just now',
    });
    res.status(201).json(created);
  });
  app.post('/api/admin/backup/inspect', async (req, res) => {
    const snap = req.body as Record<string, unknown>;
    res.json(await repo.previewBackupConflicts(snap));
  });
  app.get('/api/admin/backups/:id/download', async (req, res) => {
    const snap = await repo.getPersistedBackupSnapshot(req.params.id);
    if (!snap) return res.status(404).json({ error: 'Backup not found' });
    res.json(snap);
  });
  app.post('/api/admin/backup/restore', async (req: AuthedRequest, res) => {
    const snap = req.body as Record<string, unknown>;
    if (!snap || typeof snap !== 'object') {
      return res.status(400).json({ error: 'Invalid backup snapshot payload.' });
    }
    try {
      const result = await repo.restoreBackupSnapshot(snap, req.adminSession?.email || 'admin');
      await repo.appendAuditLog({
        id: `aud-${Date.now()}`,
        actorEmail: req.adminSession?.email || 'admin',
        actorName: req.adminSession?.name || 'Salikram Timalsina',
        action: 'backup.restore',
        entityType: 'system',
        summary: `Backup restored (safety snapshot ${result.safetyBackupId})`,
        iconType: 'settings',
        createdAt: 'Just now',
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });
  app.post('/api/admin/cron/publish-due', async (_req, res) => {
    const result = await repo.publishDueScheduledItems(new Date().toISOString());
    res.json(result);
  });

  // Require authentication on production admin preview routes
  if (!ALLOW_PREVIEW_ADMIN) {
    app.use('/admin/preview', resolveAdminAuth);
  }

  // Catch unknown /api routes with 404 JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // ============== VITE / STATIC FRONTEND + HTTP 404 & 503 MAINTENANCE CHECK ==============
  const checkRouteExists = async (urlPath: string): Promise<{ status: number; redirectTo?: string; isAdminUi?: boolean }> => {
    const clean = urlPath.split('?')[0].replace(/\/+$/, '') || '/';
    const isAdminUi =
      clean === '/admin' ||
      clean.startsWith('/admin/') ||
      clean === '/home-manager' ||
      clean === '/forgot-password' ||
      clean === '/reset-password' ||
      (ALLOW_PREVIEW_ADMIN && (clean === '/__preview/admin' || clean.startsWith('/__preview/admin/')));
    if (isAdminUi) return { status: 200, isAdminUi: true };

    const redirects = await repo.listRedirects();
    const red = redirects.find((r) => r.active && r.fromPath === clean);
    if (red) return { status: red.statusCode, redirectTo: red.toPath };

    const staticRoutes = new Set([
      '/',
      '/welcome',
      '/about',
      '/articles',
      '/literature',
      '/travel',
      '/photos',
      '/videos',
      '/gallery',
      '/resources',
      '/documents',
      '/downloads',
      '/social',
      '/contact',
      '/guestbook',
      '/life-lately',
      '/search',
      '/privacy-policy',
      '/terms-of-service',
      '/sitemap',
      '/rss',
      '/newsletter/confirm',
      '/newsletter/unsubscribe',
    ]);
    if (staticRoutes.has(clean)) return { status: 200 };
    if (ALLOW_PREVIEW_ADMIN && (clean === '/__preview/site' || clean.startsWith('/__preview/site/'))) return { status: 200 };
    if (clean === '/admin/preview/site' || clean.startsWith('/admin/preview/site/')) return { status: 200, isAdminUi: true };
    if (clean === '/admin/preview/v2' || clean.startsWith('/admin/preview/v2/')) return { status: 200, isAdminUi: true };
    if (ALLOW_PREVIEW_ADMIN && (clean === '/__preview/v2' || clean.startsWith('/__preview/v2/'))) return { status: 200 };

    const segs = clean.slice(1).split('/');
    if (segs.length === 2 && segs[0] === 'literature') {
      return { status: 200 };
    }
    if (segs.length === 2 && segs[0] === 'articles') {
      return (await repo.getArticleBySlug(segs[1], false)) ? { status: 200 } : { status: 404 };
    }
    if (segs.length === 2 && segs[0] === 'videos') {
      return (await repo.getVideoBySlug(segs[1], false)) ? { status: 200 } : { status: 404 };
    }
    if (segs.length === 2 && segs[0] === 'gallery') {
      return (await repo.getGalleryAlbumBySlug(segs[1], false)) ? { status: 200 } : { status: 404 };
    }
    if (segs.length === 2 && segs[0] === 'documents') {
      return (await repo.getDocumentBySlug(segs[1], false)) ? { status: 200 } : { status: 404 };
    }
    if (segs.length === 1) {
      return (await repo.getPageBySlug(segs[0], false)) ? { status: 200 } : { status: 404 };
    }
    return { status: 404 };
  };

  const applyPublicMaintenanceHeadersIfNeeded = async (req: Request, res: Response, routeStatus: number, isAdminUi?: boolean): Promise<number> => {
    if (isAdminUi) return routeStatus;
    const isPreviewBypass = ALLOW_PREVIEW_ADMIN && (req.query.previewSite === '1' || req.query.previewHome === '1');
    if (isPreviewBypass) return routeStatus;
    const settings = await repo.getSiteSettings();
    const pathMaint = evaluateMaintenanceForPath(settings, req.path || '/');
    if (!pathMaint.activeForPath) return routeStatus;
    const retryAfter = String(computeRetryAfterSeconds(settings.maintenance?.endsAtIso));
    res.setHeader('Retry-After', retryAfter);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return 503;
  };

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.method !== 'GET' || req.originalUrl.startsWith('/api')) return next();
      const cleanReqPath = (req.path || '/').toLowerCase();
      if (
        cleanReqPath.startsWith('/assets/') ||
        cleanReqPath.startsWith('/files/') ||
        cleanReqPath.startsWith('/uploads/') ||
        /\.(png|jpe?g|webp|gif|svg|ico|mp4|webm|woff2?|pdf|docx|pptx|xlsx|zip|map)$/i.test(cleanReqPath)
      ) {
        return res.status(404).type('text/plain').set('Cache-Control', 'no-store').send('Static asset not found');
      }
      try {
        const routeCheck = await checkRouteExists(req.originalUrl);
        if (routeCheck.redirectTo) {
          return res.redirect(routeCheck.status, routeCheck.redirectTo);
        }
        const finalStatus = await applyPublicMaintenanceHeadersIfNeeded(req, res, routeCheck.status, routeCheck.isAdminUi);
        const settings = await repo.getSiteSettings();
        const seoMeta = await resolveServerRouteSeoMeta(repo, req.originalUrl, settings, finalStatus);
        const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
        const seoHtml = injectSeoIntoHtml(indexHtml, seoMeta);
        const transformed = await vite.transformIndexHtml(req.originalUrl, seoHtml);
        res.status(finalStatus).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath, { index: false }));
    app.use(async (req, res) => {
      const cleanReqPath = (req.path || '/').toLowerCase();
      if (
        cleanReqPath.startsWith('/assets/') ||
        cleanReqPath.startsWith('/files/') ||
        cleanReqPath.startsWith('/uploads/') ||
        /\.(png|jpe?g|webp|gif|svg|ico|mp4|webm|woff2?|pdf|docx|pptx|xlsx|zip|map)$/i.test(cleanReqPath)
      ) {
        return res.status(404).type('text/plain').set('Cache-Control', 'no-store').send('Static asset not found');
      }
      const routeCheck = await checkRouteExists(req.originalUrl);
      if (routeCheck.redirectTo) {
        return res.redirect(routeCheck.status, routeCheck.redirectTo);
      }
      const finalStatus = await applyPublicMaintenanceHeadersIfNeeded(req, res, routeCheck.status, routeCheck.isAdminUi);
      const settings = await repo.getSiteSettings();
      const seoMeta = await resolveServerRouteSeoMeta(repo, req.originalUrl, settings, finalStatus);
      const html = injectSeoIntoHtml(fs.readFileSync(path.join(distPath, 'index.html'), 'utf8'), seoMeta);
      res.status(finalStatus).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled request error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (previewAdmin=${ALLOW_PREVIEW_ADMIN})`);
  });
}

startServer();

