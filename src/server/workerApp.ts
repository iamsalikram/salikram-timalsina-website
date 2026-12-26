import { DEFAULT_HOME_LAYOUT } from '../shared/defaults';
import {
  computeRetryAfterSeconds,
  evaluateMaintenanceForPath,
  evaluateMaintenanceState,
  extendMaintenanceEndTime,
  getDefaultMaintenanceConfig,
  kathmanduDateTimeToIso,
  validateScheduleWindow,
} from '../shared/maintenance';
import {
  escapeXml,
  hasPermission,
  isSafePublicMediaKey,
  sanitizeHtml,
  sanitizeUrl,
  verifyCloudflareAccessJwt,
  verifyTurnstileToken,
} from '../shared/securityHelpers';
import { buildAdsTxt, mergeAdvertisementSettings } from '../shared/adsLogic';
import { documentMatchesSearch, resolveDocumentDownloadTarget } from '../shared/documentMeta';
import { computeReadingStats, sanitizePageContent, sanitizeRichArticleHtml } from '../shared/htmlSanitizer';
import { injectSeoIntoHtml, resolveServerRouteSeoMeta } from '../shared/seoServer';
import { buildEnhancedOverviewPayload, handlePhase2AdminRoute } from './phase2AdminHandlers';
import { handlePhase3AdminRoute } from './phase3AdminHandlers';
import {
  handlePublicContactSubmission,
  handlePublicNewsletterSubscription,
  runContentPublishedAutomation,
} from './communicationService';
import { CommunicationRepository, createD1SqlDb } from './db/communicationRepo';
import { AdminAuthRepository } from './db/adminAuthRepo';
import { handleAdminAuthRoute, resolveAuthContext } from './adminAuthHandlers';
import { V2Repository } from './db/v2Repo';
import { handleAdminV2Route, handlePublicV2Route } from './v2Handlers';
import { mergeCommunicationSettings, serializePublicSiteSettings } from '../shared/communication';
import {
  ALLOWED_BULK_IMPORT_MIMES,
  buildDraftPatchFromManifestAssignments,
  normalizeSalikramRelativePath,
  resolveManifestTarget,
  validateMediaFileSignature,
  type StagedAssetAssignment,
} from '../shared/salikramManifest';
import {
  buildPersonalisedAlbumsAndPhotos,
  buildPersonalisedLifeLately,
  buildPersonalisedStarterContent,
  buildPersonalisedTravel,
} from '../shared/salikramPersonalisation';
import type { V2SiteConfig } from '../shared/v2Types';
import { isProtectedBuiltInMedia, SALIKRAM_ASSET_URLS } from '../shared/salikramTemplateAssets';
import {
  SALIKRAM_BUILT_IN_ALBUMS,
  SALIKRAM_BUILT_IN_ARTICLES,
  SALIKRAM_BUILT_IN_VIDEOS,
} from '../shared/salikramTemplateContent';
import type { CloudflareEmailBindingLike } from './emailProviders';
import type {
  AdSlotRecord,
  AnnouncementRecord,
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  GalleryPhotoRecord,
  HomeLayoutDocument,
  MaintenanceConfig,
  MaintenanceHistoryEntry,
  MaintenanceStatus,
  MediaAssetRecord,
  NewsletterCampaignRecord,
  PageRecord,
  RedirectRecord,
  SiteSettings,
  UserRecord,
  VideoRecord,
} from '../shared/types';
import { D1CmsAdapter, type D1DatabaseLike } from './db/d1Adapter';
import type { CmsRepository } from './db/repository';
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
  type ValidateTemplateOptions,
} from './homeImportService';
import {
  getOriginalWebsiteTemplateBundle,
  type HomeImportExecuteRequest,
  type HomeImportMode,
  type ImportSectionKey,
  type RollbackConflictResolution,
} from '../shared/homeImport';

export interface R2ObjectBodyLike {
  body: ReadableStream<Uint8Array>;
  size: number;
  etag: string;
  httpEtag?: string;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
}

export interface R2BucketLike {
  head?(key: string): Promise<{ size: number; etag?: string; httpMetadata?: { contentType?: string } } | null>;
  get(
    key: string,
    options?: {
      range?: { offset?: number; length?: number };
      onlyIf?: Headers;
    }
  ): Promise<R2ObjectBodyLike | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string | ReadableStream<Uint8Array>,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  ): Promise<unknown>;
  delete(key: string | string[]): Promise<void>;
}

export interface AssetsBindingLike {
  fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
  DB: D1DatabaseLike;
  MEDIA_BUCKET?: R2BucketLike;
  ASSETS?: AssetsBindingLike;
  SITE_DOMAIN?: string;
  ADMIN_DOMAIN?: string;
  MEDIA_DOMAIN?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUDIENCE?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  CONTACT_RECIPIENT_EMAIL?: string;
  AUTOMATED_EMAIL_FROM?: string;
  OFFICIAL_EMAIL_FROM?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
  EMAIL_REPLY_TO?: string;
  EMAIL_PROVIDER?: string;
  EMAIL_SENDING_MODE?: string;
  EMAIL?: CloudflareEmailBindingLike;
  EXTERNAL_EMAIL_API_KEY?: string;
  EMAIL_PROVIDER_API_KEY?: string;
  EXTERNAL_EMAIL_ENDPOINT?: string;
  NEWSLETTER_PROVIDER_API_KEY?: string;
  ALLOW_PREVIEW_HOSTS?: string;
  ENABLE_PREVIEW_ADMIN?: string;
  ADMIN_OWNER_EMAIL?: string;
  ADMIN_AUTH_MODE?: string;
  AUTH_ENCRYPTION_KEY?: string;
  AUTH_PASSWORD_PEPPER?: string;
}

const SECURITY_HEADERS_BASE: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function withHeaders(res: Response, extra: Record<string, string>): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS_BASE)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  for (const [k, v] of Object.entries(extra)) {
    headers.set(k, v);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

function jsonRes(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return withHeaders(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }),
    extraHeaders
  );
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

async function hashVisitor(ip: string, ua: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const bytes = new TextEncoder().encode(`${ip}|${ua}|${day}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function checkPermissionForPath(user: UserRecord, method: string, pathname: string): boolean {
  if (user.role === 'owner') return true;
  if (pathname.startsWith('/api/admin/preferences') || pathname.startsWith('/api/admin/profile')) {
    return hasPermission(user, 'dashboard.read');
  }
  if (method === 'GET' || method === 'HEAD') {
    if (pathname.startsWith('/api/admin/audit') || pathname.startsWith('/api/admin/users') || pathname.startsWith('/api/admin/security')) {
      return hasPermission(user, 'settings.write');
    }
    return hasPermission(user, 'dashboard.read');
  }
  if (pathname.startsWith('/api/admin/home')) return hasPermission(user, 'home.write');
  if (pathname.startsWith('/api/admin/articles') || pathname.startsWith('/api/admin/categories') || pathname.startsWith('/api/admin/tags')) {
    return hasPermission(user, 'articles.write');
  }
  if (pathname.startsWith('/api/admin/pages')) return hasPermission(user, 'pages.write');
  if (pathname.startsWith('/api/admin/videos')) return hasPermission(user, 'videos.write');
  if (pathname.startsWith('/api/admin/gallery')) return hasPermission(user, 'gallery.write');
  if (pathname.startsWith('/api/admin/documents')) return hasPermission(user, 'documents.write');
  if (pathname.startsWith('/api/admin/media/bulk-import') || pathname.startsWith('/api/admin/media/manifest-stage') || pathname.startsWith('/api/admin/media/manifest-undo')) {
    return false; // Owner already returned true at top of checkPermissionForPath
  }
  if (pathname.startsWith('/api/admin/upload') || pathname.startsWith('/api/admin/media')) return hasPermission(user, 'media.write');
  if (pathname.startsWith('/api/admin/comments')) return hasPermission(user, 'comments.moderate');
  if (pathname.startsWith('/api/admin/messages') || pathname.startsWith('/api/admin/comm') || pathname.startsWith('/api/admin/email')) return hasPermission(user, 'messages.write');
  if (pathname.startsWith('/api/admin/notifications')) return hasPermission(user, 'dashboard.read');
  if (pathname.startsWith('/api/admin/automations')) return hasPermission(user, 'settings.write');
  if (pathname.startsWith('/api/admin/newsletter')) return hasPermission(user, 'newsletter.write');
  if (pathname.startsWith('/api/admin/announcements')) return hasPermission(user, 'announcements.write');
  if (pathname.startsWith('/api/admin/ads')) return hasPermission(user, 'ads.write');
  if (pathname.startsWith('/api/admin/template')) return hasPermission(user, 'appearance.write') || hasPermission(user, 'settings.write');
  if (pathname.startsWith('/api/admin/maintenance')) return hasPermission(user, 'maintenance.write');
  if (pathname.startsWith('/api/admin/redirects')) return hasPermission(user, 'seo.write');
  if (pathname.startsWith('/api/admin/settings')) return hasPermission(user, 'settings.write');
  if (pathname.startsWith('/api/admin/backup')) return hasPermission(user, 'backup.write');
  if (pathname.startsWith('/api/admin/users')) return hasPermission(user, 'users.write');
  return hasPermission(user, 'settings.write');
}

async function checkPublicRouteExists(repo: CmsRepository, pathname: string): Promise<{ status: number; redirectTo?: string }> {
  const clean = pathname.replace(/\/+$/, '') || '/';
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
    '/disclaimer',
    '/sitemap',
    '/rss',
    '/newsletter/confirm',
    '/newsletter/unsubscribe',
  ]);
  if (staticRoutes.has(clean)) return { status: 200 };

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
}

async function serveMediaFromBucket(request: Request, bucket: R2BucketLike | undefined, rawKey: string): Promise<Response> {
  if (!bucket) return jsonRes({ error: 'R2 media bucket binding is not configured' }, 503);
  const key = decodeURIComponent(rawKey).replace(/^\/+/, '');
  if (!isSafePublicMediaKey(key)) {
    return jsonRes({ error: 'Forbidden media path' }, 403);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return jsonRes({ error: 'Method not allowed' }, 405);
  }

  const ifNoneMatch = request.headers.get('if-none-match');
  const rangeHeader = request.headers.get('range');
  const headObj = await bucket.get(key);
  if (!headObj) {
    return jsonRes({ error: 'Media asset not found' }, 404);
  }

  const etag = headObj.httpEtag || `"${headObj.etag}"`;
  if (ifNoneMatch && ifNoneMatch === etag) {
    return withHeaders(new Response(null, { status: 304 }), { ETag: etag });
  }

  const contentType = headObj.httpMetadata?.contentType || 'application/octet-stream';
  const cacheControl = headObj.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable';
  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    ETag: etag,
    'Content-Length': String(headObj.size),
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  };

  if (request.method === 'HEAD') {
    return withHeaders(new Response(null, { status: 200 }), headers);
  }

  if (rangeHeader && headObj.size > 0) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const endRaw = match[2] ? Number(match[2]) : headObj.size - 1;
      if (Number.isFinite(start) && Number.isFinite(endRaw) && start >= 0 && start <= endRaw && start < headObj.size) {
        const end = Math.min(endRaw, headObj.size - 1);
        const length = end - start + 1;
        const rangedObj = await bucket.get(key, { range: { offset: start, length } });
        if (rangedObj) {
          return withHeaders(new Response(rangedObj.body, { status: 206 }), {
            ...headers,
            'Content-Length': String(length),
            'Content-Range': `bytes ${start}-${end}/${headObj.size}`,
          });
        }
      }
      return withHeaders(new Response('Requested Range Not Satisfiable', { status: 416 }), {
        ...headers,
        'Content-Length': '29',
        'Content-Range': `bytes */${headObj.size}`,
      });
    }
  }

  return withHeaders(new Response(headObj.body, { status: 200 }), headers);
}

export async function handleWorkerRequest(
  request: Request,
  env: WorkerEnv,
  repoOverride?: CmsRepository
): Promise<Response> {
  const url = new URL(request.url);
  const hostname = url.hostname.toLowerCase();
  const pathname = url.pathname;

  const siteDomain = (env.SITE_DOMAIN || 'salikramtimalsina.com.np').toLowerCase();
  const adminDomain = (env.ADMIN_DOMAIN || 'admin.salikramtimalsina.com.np').toLowerCase();
  const mediaDomain = (env.MEDIA_DOMAIN || 'media.salikramtimalsina.com.np').toLowerCase();
  const contactRecipient = env.CONTACT_RECIPIENT_EMAIL || 'info@salikramtimalsina.com.np';
  const automatedSender = env.AUTOMATED_EMAIL_FROM || 'website@salikramtimalsina.com.np';

  // 1. Canonical www -> apex 301 redirect preserving path and query
  if (hostname === `www.${siteDomain}`) {
    url.hostname = siteDomain;
    return Response.redirect(url.toString(), 301);
  }

  // 2. Hostname allow-list enforcement (reject arbitrary workers.dev unless explicitly allowed in staging)
  const allowPreviewHosts = env.ALLOW_PREVIEW_HOSTS === 'true';
  const isSiteHost = hostname === siteDomain;
  const isAdminHost = hostname === adminDomain;
  const isMediaHost = hostname === mediaDomain;
  if (!isSiteHost && !isAdminHost && !isMediaHost && !allowPreviewHosts) {
    return jsonRes({ error: 'Unknown or unauthorized host header' }, 403);
  }

  // 3. Dedicated Media Subdomain (media.salikramtimalsina.com.np)
  if (isMediaHost) {
    return serveMediaFromBucket(request, env.MEDIA_BUCKET, pathname);
  }

  // Block dev preview and unauthenticated bootstrap/registration endpoints completely in production Worker
  if (
    pathname === '/__preview' ||
    pathname.startsWith('/__preview/') ||
    pathname === '/api/auth/bootstrap' ||
    pathname === '/api/auth/register' ||
    pathname === '/api/auth/signup' ||
    pathname === '/api/auth/claim' ||
    pathname === '/api/admin/users/invite'
  ) {
    return jsonRes({ error: 'Not found' }, 404);
  }

  // Block design-board reference screenshots in production assets
  if (pathname.startsWith('/assets/aistudio/')) {
    return jsonRes({ error: 'Not found' }, 404);
  }

  // Serve canonical PNG favicon for /favicon.ico requests
  if (pathname === '/favicon.ico' && env.ASSETS) {
    const iconReq = new Request(new URL(SALIKRAM_ASSET_URLS.branding.faviconPng, request.url), { method: 'GET' });
    const iconRes = await env.ASSETS.fetch(iconReq);
    if (iconRes.ok) {
      return withHeaders(iconRes, { 'Cache-Control': 'public, max-age=604800' });
    }
  }

  const repo: CmsRepository = repoOverride || new D1CmsAdapter(env.DB);

  // 4. Health check (always available)
  if (pathname === '/api/health') {
    const settings = await repo.getSiteSettings();
    return jsonRes({
      ok: true,
      runtime: 'cloudflare-workers',
      timezone: 'Asia/Kathmandu',
      maintenanceActive: settings.maintenanceMode,
      siteDomain,
      adminDomain,
      mediaDomain,
      turnstileConfigured: Boolean(env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim()),
    });
  }

  // 5. Public media proxy route if accessed via /media/*
  if (pathname.startsWith('/media/')) {
    return serveMediaFromBucket(request, env.MEDIA_BUCKET, pathname.slice('/media/'.length));
  }

  // 6. Strict Public vs Admin Hostname Isolation
  if (
    isSiteHost &&
    (pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname === '/home-manager' ||
      pathname === '/forgot-password' ||
      pathname === '/reset-password' ||
      pathname.startsWith('/api/admin') ||
      pathname.startsWith('/api/auth/'))
  ) {
    return jsonRes({ error: 'Administration console is served exclusively on its dedicated subdomain.' }, 404);
  }

  // Reject admin/auth API paths if accessed on non-admin hostnames
  if (!isAdminHost && !allowPreviewHosts && (pathname.startsWith('/api/admin') || pathname.startsWith('/api/auth/'))) {
    return jsonRes({ error: 'Administration console is served exclusively on its dedicated subdomain.' }, 404);
  }

  // ============== ADMIN SUBDOMAIN & ADMIN API ==============
  if (isAdminHost || pathname.startsWith('/api/admin') || pathname.startsWith('/api/auth/')) {
    const noCacheHeaders = {
      'Cache-Control': 'no-store, private',
      'X-Robots-Tag': 'noindex, nofollow',
    };

    const authRepo = new AdminAuthRepository(createD1SqlDb(env.DB));
    const authEnv = { ...env, isProduction: true };
    const authRouteResult = await handleAdminAuthRoute({
      request,
      url,
      env: authEnv,
      authRepo,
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
    if (authRouteResult) {
      return jsonRes(authRouteResult.body, authRouteResult.status, {
        ...noCacheHeaders,
        ...(authRouteResult.headers || {}),
      });
    }

    const authCtx = await resolveAuthContext({
      request,
      env: authEnv,
      authRepo,
    });

    if (authCtx.authMode === 'invalid') {
      return jsonRes(
        { error: 'Authentication mode configuration error. Access paused safely.' },
        503,
        noCacheHeaders
      );
    }

    let user: UserRecord | null =
      authCtx.authenticated && authCtx.owner
        ? {
            id: authCtx.owner.id,
            email: authCtx.owner.email,
            name: authCtx.owner.name,
            role: authCtx.owner.role,
            permissions: authCtx.owner.permissions,
            mfaEnabled: true,
            status: 'active',
            lastLoginAt: authCtx.owner.lastLoginAt,
            createdAt: authCtx.owner.createdAt,
          }
        : null;

    // Preserve multi-role Cloudflare Access RBAC verification when ADMIN_AUTH_MODE=access and ADMIN_OWNER_EMAIL is unset
    if (!user && authCtx.authMode === 'access' && !env.ADMIN_OWNER_EMAIL?.trim()) {
      const jwt = request.headers.get('CF-Access-Jwt-Assertion');
      if (jwt && env.CF_ACCESS_AUDIENCE) {
        const verified = await verifyCloudflareAccessJwt(jwt, {
          teamDomain: env.CF_ACCESS_TEAM_DOMAIN || 'iamsalikram.cloudflareaccess.com',
          audience: env.CF_ACCESS_AUDIENCE,
        });
        if (verified) {
          const allUsers = await repo.listUsers();
          const matched = allUsers.find((u) => u.email.toLowerCase() === verified.email && u.status === 'active');
          if (matched) user = matched;
        }
      }
    }

    if (!user) {
      if (
        pathname.startsWith('/api/admin') ||
        pathname.startsWith('/api/auth/') ||
        pathname === '/admin/preview' ||
        pathname.startsWith('/admin/preview/')
      ) {
        return jsonRes({ error: 'Authentication required' }, 401, noCacheHeaders);
      }
    }

    if (pathname.startsWith('/api/admin') && user) {
      if (!checkPermissionForPath(user, request.method, pathname)) {
        return jsonRes({ error: 'Insufficient role permissions for this operation' }, 403, noCacheHeaders);
      }

      if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
        const secFetchSite = request.headers.get('Sec-Fetch-Site');
        if (secFetchSite && secFetchSite !== 'same-origin') {
          return jsonRes({ error: 'Cross-site administrative request rejected.' }, 403, noCacheHeaders);
        }
        const originHeader = request.headers.get('Origin');
        const refererHeader = request.headers.get('Referer');
        const xrw = request.headers.get('X-Requested-With');
        if (originHeader) {
          try {
            if (new URL(originHeader).origin !== url.origin) {
              return jsonRes({ error: 'Origin mismatch on administrative mutation.' }, 403, noCacheHeaders);
            }
          } catch {
            return jsonRes({ error: 'Invalid Origin header.' }, 403, noCacheHeaders);
          }
        }
        if (refererHeader) {
          try {
            if (new URL(refererHeader).origin !== url.origin) {
              return jsonRes({ error: 'Referer mismatch on administrative mutation.' }, 403, noCacheHeaders);
            }
          } catch {
            return jsonRes({ error: 'Invalid Referer header.' }, 403, noCacheHeaders);
          }
        }
        if (!originHeader && xrw !== 'XMLHttpRequest') {
          return jsonRes({ error: 'Missing required CSRF verification header.' }, 403, noCacheHeaders);
        }
      }

      return handleAdminApi(request, url, env, repo, user, noCacheHeaders);
    }

    // Never fall back to index.html for any /api/* path on the admin hostname
    if (pathname.startsWith('/api/')) {
      return jsonRes({ error: 'API endpoint not found' }, 404, noCacheHeaders);
    }

    // Serve exact static assets with accurate MIME types and 404 for missing asset files
    const isAdminAssetFile =
      pathname.startsWith('/assets/') ||
      pathname.startsWith('/files/') ||
      pathname.startsWith('/uploads/') ||
      /\.(js|mjs|css|map|svg|png|jpg|jpeg|webp|gif|ico|mp4|webm|woff2?|ttf|eot|pdf|docx|pptx|xlsx|zip|json|txt|xml)$/i.test(
        pathname
      );

    if (isAdminAssetFile) {
      if (env.ASSETS) {
        const assetRes = await env.ASSETS.fetch(request);
        if (assetRes.status !== 404) {
          return withHeaders(assetRes, { 'X-Robots-Tag': 'noindex, nofollow' });
        }
      }
      return new Response('Static asset not found', { status: 404, headers: noCacheHeaders });
    }

    // Serve Admin SPA index.html for direct navigation & deep-link browser refreshes
    if (env.ASSETS) {
      const htmlReq = new Request(new URL('/index.html', request.url), { method: 'GET' });
      const htmlRes = await env.ASSETS.fetch(htmlReq);
      if (htmlRes.ok) {
        return withHeaders(htmlRes, noCacheHeaders);
      }
    }
    return new Response('Admin Console Static Assets Missing', { status: 500, headers: noCacheHeaders });
  }

  // ============== PUBLIC SITE ROUTES ==============
  const settings = await repo.getSiteSettings();
  const isMaint = Boolean(settings.maintenanceMode);
  const retryAfter = String(computeRetryAfterSeconds(settings.maintenance?.endsAtIso));
  const maintHeaders = {
    'Retry-After': retryAfter,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  };

  if (pathname === '/api/public/maintenance-status') {
    const maint = settings.maintenance;
    return jsonRes(
      {
        ok: true,
        serverNowIso: new Date().toISOString(),
        maintenanceActive: isMaint,
        status: maint?.status || (isMaint ? 'Maintenance Active' : 'Online'),
        startsAtIso: maint?.startsAtIso || null,
        endsAtIso: maint?.endsAtIso || null,
        autoRestore: maint?.autoRestore ?? true,
        previewEnabled: false,
      },
      200,
      { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
    );
  }

  if (pathname === '/api/public/v2/bundle' || pathname === '/api/public/weather' || pathname.startsWith('/api/public/literature') || pathname === '/api/public/travel' || pathname === '/api/public/social-wall' || pathname === '/api/public/life-lately' || pathname === '/api/public/guestbook') {
    if (isMaint && settings.maintenance?.scope !== 'partial') {
      return jsonRes({ error: 'Website is temporarily unavailable due to scheduled maintenance.', maintenanceActive: true }, 503, maintHeaders);
    }
    const v2Repo = new V2Repository(createD1SqlDb(env.DB));
    const v2PubRes = await handlePublicV2Route({
      pathname,
      method: request.method,
      searchParams: url.searchParams,
      v2Repo,
      readJson: async <T>() => (await request.json().catch(() => ({}))) as T,
      verifyTurnstile: async (token?: string) =>
        verifyTurnstileToken({
          siteKey: env.TURNSTILE_SITE_KEY,
          secretKey: env.TURNSTILE_SECRET_KEY,
          token: token || '',
          remoteIp: request.headers.get('cf-connecting-ip') || 'unknown',
          expectedAction: 'guestbook',
          allowUnconfiguredDevSkip: false,
        }),
    });
    if (v2PubRes) {
      const pubHeaders: Record<string, string> = {
        'Cache-Control': pathname === '/api/public/weather' ? 'public, max-age=300' : 'no-store, no-cache, must-revalidate',
        ...(v2PubRes.headers || {}),
      };
      return jsonRes(v2PubRes.body, v2PubRes.status, pubHeaders);
    }
  }

  if (pathname === '/api/public/bootstrap') {
    const turnstileSiteKey = env.TURNSTILE_SITE_KEY?.trim() || null;
    const fullMaintActive = isMaint && settings.maintenance?.scope !== 'partial';
    if (fullMaintActive) {
      return jsonRes(
        {
          previewEnabled: false,
          serverNowIso: new Date().toISOString(),
          turnstileSiteKey,
          homeLayout: {
            ...DEFAULT_HOME_LAYOUT,
            blocks: [],
          },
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
        },
        200,
        { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
      );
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
    return jsonRes(
      {
        previewEnabled: false,
        serverNowIso: new Date().toISOString(),
        turnstileSiteKey,
        homeLayout,
        settings: serializePublicSiteSettings(settings),
        announcements,
        articles: articles.length > 0 ? articles : SALIKRAM_BUILT_IN_ARTICLES,
        videos: videos.length > 0 ? videos : SALIKRAM_BUILT_IN_VIDEOS,
        albums: albums.length > 0 ? albums : SALIKRAM_BUILT_IN_ALBUMS,
        documents,
        adSlots: adSlots.filter((a) => a.enabled),
        adItems: adItems.filter((a) => a.status === 'active' || a.status === 'scheduled'),
        categories: categories.filter((c) => c.enabled),
        pages: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title, template: p.template, showInSitemap: p.showInSitemap })),
      },
      200,
      { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
    );
  }

  // Maintenance gate on public content & interactive endpoints -> HTTP 503 + Retry-After (respects partial scope)
  if (isMaint && settings.maintenance?.scope !== 'partial' && (pathname.startsWith('/api/public/') || pathname.startsWith('/api/documents/'))) {
    return jsonRes(
      {
        error: 'Website is temporarily unavailable due to scheduled maintenance.',
        maintenanceActive: true,
        retryAfterSeconds: Number(retryAfter),
      },
      503,
      maintHeaders
    );
  }

  if (pathname === '/api/public/articles') {
    const category = url.searchParams.get('category') || undefined;
    const search = url.searchParams.get('search') || undefined;
    const sort = url.searchParams.get('sort') || 'latest';
    const rawList = await repo.listArticles({ status: 'published', category, search });
    const list =
      rawList.length > 0 || category || search
        ? rawList
        : SALIKRAM_BUILT_IN_ARTICLES;
    if (sort === 'views') list.sort((a, b) => b.views - a.views);
    else if (sort === 'trending') {
      list.sort((a, b) => b.views + (b.featured ? 4000 : 0) - (a.views + (a.featured ? 4000 : 0)));
    }
    return jsonRes(list);
  }

  if (pathname.startsWith('/api/public/articles/')) {
    const slug = decodeURIComponent(pathname.slice('/api/public/articles/'.length));
    const article = await repo.getArticleBySlug(slug, false);
    if (!article) {
      const builtIn = SALIKRAM_BUILT_IN_ARTICLES.find((a) => a.slug === slug);
      if (builtIn) return jsonRes({ article: builtIn, comments: [], related: [] });
      return jsonRes({ error: 'Article not found' }, 404);
    }
    await repo.incrementArticleViews(article.slug);
    const [comments, allArticles] = await Promise.all([
      repo.listComments(article.slug, true),
      repo.listArticles({ status: 'published' }),
    ]);
    return jsonRes({ article, comments, related: allArticles.filter((a) => a.slug !== article.slug).slice(0, 3) });
  }

  if (pathname.startsWith('/api/public/pages/')) {
    const slug = decodeURIComponent(pathname.slice('/api/public/pages/'.length));
    const page = await repo.getPageBySlug(slug, false);
    if (!page) return jsonRes({ error: 'Page not found' }, 404);
    return jsonRes(page);
  }

  if (pathname === '/api/public/videos') {
    const list = await repo.listVideos(false);
    return jsonRes(list.length > 0 ? list : SALIKRAM_BUILT_IN_VIDEOS);
  }
  if (pathname.startsWith('/api/public/videos/')) {
    const slug = decodeURIComponent(pathname.slice('/api/public/videos/'.length));
    const video = await repo.getVideoBySlug(slug, false);
    if (!video) {
      const builtIn = SALIKRAM_BUILT_IN_VIDEOS.find((v) => v.slug === slug);
      if (!builtIn) return jsonRes({ error: 'Video not found' }, 404);
      return jsonRes({ video: builtIn, related: SALIKRAM_BUILT_IN_VIDEOS.filter((v) => v.slug !== builtIn.slug).slice(0, 4) });
    }
    const all = await repo.listVideos(false);
    return jsonRes({ video, related: all.filter((v) => v.slug !== video.slug).slice(0, 4) });
  }

  if (pathname === '/api/public/gallery') {
    const list = await repo.listGalleryAlbums(false);
    return jsonRes(list.length > 0 ? list : SALIKRAM_BUILT_IN_ALBUMS);
  }
  if (pathname.startsWith('/api/public/gallery/')) {
    const slug = decodeURIComponent(pathname.slice('/api/public/gallery/'.length));
    const album = await repo.getGalleryAlbumBySlug(slug, false);
    if (!album) {
      const builtIn = SALIKRAM_BUILT_IN_ALBUMS.find((a) => a.slug === slug);
      if (builtIn) return jsonRes(builtIn);
      return jsonRes({ error: 'Album not found' }, 404);
    }
    return jsonRes(album);
  }

  if (pathname === '/api/public/documents') return jsonRes(await repo.listDocuments(false));
  if (pathname.startsWith('/api/public/documents/')) {
    const slug = decodeURIComponent(pathname.slice('/api/public/documents/'.length));
    const doc = await repo.getDocumentBySlug(slug, false);
    if (!doc) return jsonRes({ error: 'Document not found' }, 404);
    return jsonRes(doc);
  }

  if (pathname.startsWith('/api/documents/') && pathname.endsWith('/download')) {
    const slug = decodeURIComponent(pathname.slice('/api/documents/'.length, -'/download'.length));
    const doc = await repo.getDocumentBySlug(slug, false);
    const fileId = url.searchParams.get('fileId');
    const target = doc ? resolveDocumentDownloadTarget(doc, fileId) : null;
    if (!doc || !target) return jsonRes({ error: 'File unavailable' }, 404);
    await repo.incrementDocumentDownloads(doc.slug, target.fileId);

    if (target.fileUrl.startsWith(`https://${mediaDomain}/`) && env.MEDIA_BUCKET) {
      const r2Key = target.fileUrl.replace(`https://${mediaDomain}/`, '');
      return serveMediaFromBucket(request, env.MEDIA_BUCKET, r2Key);
    }
    if (env.ASSETS && target.fileUrl.startsWith('/files/')) {
      return env.ASSETS.fetch(new Request(new URL(target.fileUrl, request.url)));
    }
    return Response.redirect(new URL(sanitizeUrl(target.fileUrl), request.url).toString(), 302);
  }

  if (pathname === '/api/public/search') {
    const rawQ = (url.searchParams.get('q') || '').trim();
    const q = rawQ.toLocaleLowerCase();
    const type = url.searchParams.get('type') || 'all';
    if (!q) return jsonRes({ query: '', results: [] });

    const v2Repo = env.DB ? new V2Repository(createD1SqlDb(env.DB)) : null;
    const summary = v2Repo ? await v2Repo.getActiveVersionSummary().catch(() => null) : null;
    const vis = summary?.v2Config.pageVisibility || {};
    const includeResources = vis.resources === true || vis.downloads === true;

    const [articles, videos, albums, documents, pages, literature, travel] = await Promise.all([
      repo.listArticles({ status: 'published' }),
      repo.listVideos(false),
      repo.listGalleryAlbums(false),
      includeResources ? repo.listDocuments(false) : Promise.resolve([]),
      repo.listPages(false),
      v2Repo ? v2Repo.listLiterature(false).catch(() => []) : Promise.resolve([]),
      v2Repo ? v2Repo.listTravel(false).catch(() => []) : Promise.resolve([]),
    ]);
    const results: Array<{ id: string; type: string; title: string; excerpt: string; href: string; thumbnail?: string; meta: string }> = [];
    if (type === 'all' || type === 'articles') {
      for (const a of articles) {
        if (`${a.title} ${a.excerpt} ${a.category} ${a.tags.join(' ')}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: a.id, type: 'Article', title: a.title, excerpt: a.excerpt, href: `/articles/${a.slug}`, thumbnail: a.coverImage, meta: `${a.category} · ${a.publishedAt || ''}` });
        }
      }
    }
    if (type === 'all' || type === 'literature') {
      for (const lit of literature) {
        if (`${lit.title} ${lit.titleNe} ${lit.genre} ${lit.excerpt}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: lit.id, type: 'Literature', title: lit.title || lit.titleNe, excerpt: lit.excerpt, href: `/literature/${lit.slug}`, thumbnail: lit.coverImage, meta: lit.genre });
        }
      }
    }
    if (type === 'all' || type === 'travel') {
      for (const tr of travel) {
        if (`${tr.name} ${tr.nameNe} ${tr.region} ${tr.summary}`.toLocaleLowerCase().includes(q)) {
          results.push({ id: tr.id, type: 'Travel', title: tr.name, excerpt: tr.summary, href: `/travel/${tr.slug}`, thumbnail: tr.coverImage, meta: tr.region });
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
    if ((type === 'all' || type === 'documents') && includeResources) {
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
    return jsonRes({ query: q, results });
  }

  if (pathname === '/api/public/track' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      eventType?: string;
      path?: string;
      entityType?: string;
      entitySlug?: string;
      referrer?: string;
      durationSeconds?: number;
    };
    const allowedEvents = new Set(['pageview', 'video_play', 'gallery_open', 'document_download']);
    const eventType = allowedEvents.has(String(body.eventType || '')) ? String(body.eventType) : 'pageview';
    const ip = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
    const ua = request.headers.get('User-Agent') || '';
    await repo.recordAnalyticsEvent({
      eventType,
      path: body.path || '/',
      entityType: body.entityType,
      entitySlug: body.entitySlug,
      visitorHash: await hashVisitor(ip, ua),
      referrerSource: parseSourceFromReferrer(body.referrer || '', siteDomain),
      deviceType: parseDeviceFromUa(ua),
      durationSeconds: body.durationSeconds,
    });
    return jsonRes({ ok: true });
  }

  if (pathname === '/api/public/ad-event' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { slotKey?: string; adId?: string; eventType?: 'impression' | 'click'; path?: string };
    if (!body.slotKey || !['impression', 'click'].includes(body.eventType || '')) {
      return jsonRes({ error: 'Invalid ad event payload' }, 400);
    }
    const ua = request.headers.get('User-Agent') || '';
    await repo.recordAdEvent(body.slotKey, body.eventType as 'impression' | 'click', body.path || '/', parseDeviceFromUa(ua));
    if (body.adId) {
      await repo.recordAdItemEvent(body.adId, body.eventType as 'impression' | 'click').catch(() => {});
    }
    return jsonRes({ ok: true });
  }

  if (pathname === '/api/public/comments' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, string>;
    const turnstile = await verifyTurnstileToken({
      siteKey: env.TURNSTILE_SITE_KEY,
      secretKey: env.TURNSTILE_SECRET_KEY,
      token: body.turnstileToken,
      remoteIp: request.headers.get('CF-Connecting-IP') || undefined,
      expectedHostname: hostname,
      expectedAction: 'comment',
      allowUnconfiguredDevSkip: allowPreviewHosts,
    });
    if (!turnstile.ok) return jsonRes({ error: turnstile.error }, turnstile.status || 403);

    const { targetSlug, targetTitle, authorName, authorEmail, content } = body;
    if (!targetSlug || !authorName?.trim() || !content?.trim()) {
      return jsonRes({ error: 'Name and comment text are required.' }, 400);
    }
    const article = await repo.getArticleBySlug(targetSlug, false);
    if (!article || !article.commentsEnabled) {
      return jsonRes({ error: 'Comments are closed for this article.' }, 403);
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
    return jsonRes({ comment, message: 'Comment submitted for moderation.' }, 201);
  }

  if (pathname === '/api/public/contact' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const turnstile = await verifyTurnstileToken({
      siteKey: env.TURNSTILE_SITE_KEY,
      secretKey: env.TURNSTILE_SECRET_KEY,
      token: String(body.turnstileToken || ''),
      remoteIp: request.headers.get('CF-Connecting-IP') || undefined,
      expectedHostname: hostname,
      expectedAction: 'contact',
      allowUnconfiguredDevSkip: allowPreviewHosts,
    });
    if (!turnstile.ok) return jsonRes({ error: turnstile.error }, turnstile.status || 403);

    const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
    const clientIpKey = request.headers.get('CF-Connecting-IP') || 'unknown';
    const result = await handlePublicContactSubmission({
      commRepo,
      repo,
      env: { ...env, isProduction: !allowPreviewHosts },
      clientIpKey,
      body,
    });
    return jsonRes(result.body, result.status);
  }

  if (pathname === '/api/public/newsletter' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const turnstile = await verifyTurnstileToken({
      siteKey: env.TURNSTILE_SITE_KEY,
      secretKey: env.TURNSTILE_SECRET_KEY,
      token: String(body.turnstileToken || ''),
      remoteIp: request.headers.get('CF-Connecting-IP') || undefined,
      expectedHostname: hostname,
      expectedAction: 'newsletter',
      allowUnconfiguredDevSkip: allowPreviewHosts,
    });
    if (!turnstile.ok) return jsonRes({ error: turnstile.error }, turnstile.status || 403);

    const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
    const clientIpKey = request.headers.get('CF-Connecting-IP') || 'unknown';
    const rl = await commRepo.checkAndIncrementRateLimit(`newsletter:${clientIpKey}`, 10, 15);
    if (!rl.allowed) {
      return jsonRes({ error: 'Too many subscription requests. Please wait a few minutes and try again.' }, 429);
    }

    const res = await handlePublicNewsletterSubscription({
      commRepo,
      repo,
      env: { ...env, isProduction: !allowPreviewHosts },
      body,
    });
    return jsonRes(res.body, res.status);
  }

  if (pathname === '/api/public/newsletter/confirm' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { token?: string };
    const token = String(body.token || '').trim();
    if (!token || token.length < 12) {
      return jsonRes({ error: 'A valid confirmation token is required.' }, 400);
    }
    const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
    const comm = mergeCommunicationSettings(settings.communication);
    const result = await commRepo.confirmSubscriberByTokenDetailed(
      token,
      new Date().toISOString(),
      comm.newsletterConfirmationExpiryHours || 48
    );
    if (!result.ok || !result.subscriber) {
      if (result.reason === 'expired') {
        return jsonRes(
          {
            error: 'This confirmation link has expired. Please request a fresh confirmation link from the newsletter signup form.',
            expired: true,
          },
          410
        );
      }
      return jsonRes({ error: 'Invalid or already-used confirmation link.' }, 404);
    }
    return jsonRes({
      ok: true,
      status: result.subscriber.status,
      message: 'Your newsletter subscription is now confirmed!',
    });
  }

  if (pathname === '/api/public/newsletter/unsubscribe' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { token?: string };
    const token = String(body.token || '').trim();
    if (!token || token.length < 12) {
      return jsonRes(
        {
          error: 'For your privacy, unsubscribing requires the personal unsubscribe token link from your email.',
        },
        400
      );
    }
    const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
    const unsub = await commRepo.unsubscribeByToken(token);
    if (!unsub) {
      return jsonRes({ error: 'Invalid unsubscribe token or subscription not found.' }, 404);
    }
    return jsonRes({
      ok: true,
      unsubscribed: true,
      message: 'You have been unsubscribed from future newsletter updates.',
    });
  }

  if (pathname === '/sitemap.xml') {
    const v2Repo = env.DB ? new V2Repository(createD1SqlDb(env.DB)) : null;
    const summary = v2Repo ? await v2Repo.getActiveVersionSummary().catch(() => null) : null;
    const vis = summary?.v2Config.pageVisibility || {};
    const includeResources = vis.resources === true || vis.downloads === true;

    const [pages, articles, videos, albums, docs, literature, travel] = await Promise.all([
      repo.listPages(false),
      repo.listArticles({ status: 'published' }),
      repo.listVideos(false),
      repo.listGalleryAlbums(false),
      includeResources ? repo.listDocuments(false) : Promise.resolve([]),
      v2Repo ? v2Repo.listLiterature(false).catch(() => []) : Promise.resolve([]),
      v2Repo ? v2Repo.listTravel(false).catch(() => []) : Promise.resolve([]),
    ]);
    const base = `https://${settings.domain || siteDomain}`;
    const urls = Array.from(
      new Set([
        '/',
        '/about',
        '/articles',
        '/literature',
        '/travel',
        '/gallery',
        '/videos',
        '/contact',
        '/privacy-policy',
        '/disclaimer',
        '/terms-of-service',
        '/rss',
        '/sitemap',
        ...(includeResources ? ['/documents'] : []),
        ...pages.filter((p) => p.showInSitemap).map((p) => `/${p.slug}`),
        ...articles.map((a) => `/articles/${a.slug}`),
        ...literature.map((l) => `/literature/${l.slug}`),
        ...travel.map((t) => `/travel/${t.slug}`),
        ...videos.map((v) => `/videos/${v.slug}`),
        ...albums.map((al) => `/gallery/${al.slug}`),
        ...(includeResources ? docs.map((d) => `/documents/${d.slug}`) : []),
      ])
    );
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${escapeXml(`${base}${u}`)}</loc></url>`)
      .join('\n')}\n</urlset>`;
    return withHeaders(new Response(xml, { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } }), {});
  }

  if (pathname === '/rss.xml') {
    const articles = await repo.listArticles({ status: 'published' });
    const base = `https://${settings.domain || siteDomain}`;
    const items = articles
      .slice(0, 20)
      .map((a) => {
        const pubDate = new Date(a.publishedAt || a.createdAt || Date.now()).toUTCString();
        return `  <item>\n    <title>${escapeXml(a.title)}</title>\n    <link>${escapeXml(`${base}/articles/${a.slug}`)}</link>\n    <guid>${escapeXml(`${base}/articles/${a.slug}`)}</guid>\n    <pubDate>${escapeXml(pubDate)}</pubDate>\n    <description>${escapeXml(a.excerpt)}</description>\n  </item>`;
      })
      .join('\n');
    const rss = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>${escapeXml(settings.siteName)}</title>\n  <link>${escapeXml(base)}</link>\n  <description>${escapeXml(settings.bio)}</description>\n  <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>\n${items}\n</channel>\n</rss>`;
    return withHeaders(new Response(rss, { status: 200, headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } }), {});
  }

  if (pathname === '/robots.txt') {
    const robots = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /__preview\nDisallow: /api/admin\nSitemap: https://${settings.domain || siteDomain}/sitemap.xml\n`;
    return withHeaders(new Response(robots, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }), {});
  }

  if (pathname === '/ads.txt') {
    const adsTxt = buildAdsTxt(mergeAdvertisementSettings(settings.adsConfig));
    const body = adsTxt.configured ? `${adsTxt.content}\n` : '# ads.txt not configured\n';
    return withHeaders(new Response(body, { status: adsTxt.configured ? 200 : 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }), {});
  }

  if (pathname.startsWith('/api/')) {
    return jsonRes({ error: 'API endpoint not found' }, 404);
  }

  // Static asset pass-through (JS/CSS/SVG/PNG/WEBP/MP4/files)
  const isAssetFile =
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/files/') ||
    pathname.startsWith('/uploads/') ||
    /\.(js|css|svg|png|jpg|jpeg|webp|gif|ico|mp4|webm|woff2?|pdf|docx|pptx|xlsx|zip|json|txt)$/i.test(pathname);
  if (isAssetFile) {
    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status !== 404) {
        const cacheHeaders = new Headers(assetRes.headers);
        if (!cacheHeaders.has('Content-Type') || cacheHeaders.get('Content-Type') === 'application/octet-stream') {
          if (/\.webp$/i.test(pathname)) cacheHeaders.set('Content-Type', 'image/webp');
          else if (/\.png$/i.test(pathname)) cacheHeaders.set('Content-Type', 'image/png');
          else if (/\.mp4$/i.test(pathname)) cacheHeaders.set('Content-Type', 'video/mp4');
          else if (/\.svg$/i.test(pathname)) cacheHeaders.set('Content-Type', 'image/svg+xml');
          else if (/\.json$/i.test(pathname)) cacheHeaders.set('Content-Type', 'application/json; charset=utf-8');
        }
        if (!cacheHeaders.has('Cache-Control')) {
          const isHashedBundle = /\/assets\/index-[a-z0-9_-]+\.(js|css)$/i.test(pathname);
          const isPermanentTemplateAsset = pathname.startsWith('/assets/salikram/');
          cacheHeaders.set(
            'Cache-Control',
            isHashedBundle
              ? 'public, max-age=31536000, immutable'
              : isPermanentTemplateAsset
                ? 'public, max-age=604800, stale-while-revalidate=86400'
                : 'public, max-age=3600'
          );
        }
        if (pathname.startsWith('/assets/salikram/')) {
          cacheHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');
          cacheHeaders.set('Access-Control-Allow-Origin', '*');
        }
        return withHeaders(new Response(assetRes.body, { status: assetRes.status, headers: cacheHeaders }), {});
      }
    }
    return new Response('Static asset not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  // Route check + Maintenance HTTP 503 on public HTML documents (respecting partial scope)
  const routeCheck = await checkPublicRouteExists(repo, pathname);
  if (routeCheck.redirectTo) {
    return Response.redirect(new URL(sanitizeUrl(routeCheck.redirectTo), request.url).toString(), routeCheck.status);
  }
  const pathMaint = evaluateMaintenanceForPath(settings, pathname);

  if (env.ASSETS) {
    const htmlRes = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url), { method: 'GET' }));
    if (htmlRes.ok) {
      const htmlStatus = pathMaint.activeForPath ? 503 : routeCheck.status;
      const seoMeta = await resolveServerRouteSeoMeta(repo, pathname, settings, htmlStatus);
      const rawHtml = await htmlRes.text();
      const seoHtml = injectSeoIntoHtml(rawHtml, seoMeta);
      const headers = new Headers(htmlRes.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.delete('Content-Length');
      return withHeaders(
        new Response(seoHtml, { status: htmlStatus, headers }),
        pathMaint.activeForPath ? maintHeaders : {}
      );
    }
  }

  return jsonRes(
    {
      error: isMaint ? 'Website is temporarily unavailable due to scheduled maintenance.' : 'Static assets binding not mounted',
    },
    isMaint ? 503 : 500,
    isMaint ? maintHeaders : {}
  );
}

async function handleAdminApi(
  request: Request,
  url: URL,
  env: WorkerEnv,
  repo: CmsRepository,
  user: UserRecord,
  noCacheHeaders: Record<string, string>
): Promise<Response> {
  const pathname = url.pathname;
  const method = request.method;
  const send = (data: unknown, status = 200) => jsonRes(data, status, noCacheHeaders);

  if (pathname === '/api/admin/overview' && method === 'GET') {
    return send(await buildEnhancedOverviewPayload(repo, false));
  }

  // Dispatch Phase 2 endpoints (article revisions, categories, tags, template editor, ads manager, preferences, profile, security)
  const phase2Res = await handlePhase2AdminRoute({
    repo,
    user,
    method,
    pathname,
    url,
    readJson: async <T>() => (await request.json().catch(() => ({}))) as T,
    envFlags: {
      cfAccessConfigured: Boolean(env.CF_ACCESS_AUDIENCE?.trim()),
      cfAccessTeamDomain: env.CF_ACCESS_TEAM_DOMAIN || 'iamsalikram.cloudflareaccess.com',
      turnstileConfigured: Boolean(env.TURNSTILE_SITE_KEY?.trim() && env.TURNSTILE_SECRET_KEY?.trim()),
      emailConfigured: false,
      r2Configured: Boolean(env.MEDIA_BUCKET),
      runtime: 'cloudflare-workers',
    },
  });
  if (phase2Res) {
    return send(phase2Res.body, phase2Res.status);
  }

  // Dispatch Phase 3 endpoints (Messages & Email Centre, Outbox, Templates, Notifications, Automations, Announcements/Ticker, Newsletter)
  const commRepo = new CommunicationRepository(createD1SqlDb(env.DB));
  const phase3Res = await handlePhase3AdminRoute({
    pathname,
    method,
    searchParams: url.searchParams,
    repo,
    commRepo,
    env: { ...env, isProduction: env.ALLOW_PREVIEW_HOSTS !== 'true' },
    user,
    readJson: async <T>() => (await request.json().catch(() => ({}))) as T,
  });
  if (phase3Res) {
    if (phase3Res.headers?.['Content-Type']?.includes('text/csv')) {
      return new Response(String(phase3Res.body || ''), {
        status: phase3Res.status,
        headers: { ...noCacheHeaders, ...phase3Res.headers },
      });
    }
    return send(phase3Res.body, phase3Res.status);
  }

  // Dispatch Digital Space v1.0.0 Admin endpoints (Site Config, Literature, Travel, Social Wall, Guestbook, Life Lately, Translations)
  const v2Repo = new V2Repository(createD1SqlDb(env.DB));
  const v2AdminRes = await handleAdminV2Route({
    pathname,
    method,
    v2Repo,
    actorEmail: user.email,
    readJson: async <T>() => (await request.json().catch(() => ({}))) as T,
  });
  if (v2AdminRes) {
    return jsonRes(v2AdminRes.body, v2AdminRes.status, { ...noCacheHeaders, ...(v2AdminRes.headers || {}) });
  }

  if (pathname === '/api/admin/home' && method === 'GET') {
    const [draft, published, revisions] = await Promise.all([
      repo.getDraftHomeLayout(),
      repo.getPublishedHomeLayout(),
      repo.listHomeRevisions(),
    ]);
    return send({ draft, published, revisions });
  }
  if (pathname === '/api/admin/home/draft' && method === 'PUT') {
    const layout = (await request.json()) as HomeLayoutDocument;
    if (!layout || !Array.isArray(layout.blocks)) return send({ error: 'Invalid layout document' }, 400);
    return send(await repo.saveDraftHomeLayout({ ...layout, editorName: user.name }));
  }
  if (pathname === '/api/admin/home/publish' && method === 'POST') {
    const { note } = (await request.json().catch(() => ({}))) as { note?: string };
    const published = await repo.publishHomeLayout('home-draft-current', user.name, note);
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'home.publish',
      entityType: 'home_layout',
      entityId: published.id,
      summary: `Homepage v${published.versionNumber} published`,
      iconType: 'home',
      createdAt: 'Just now',
    });
    return send(published);
  }
  if (pathname === '/api/admin/home/schedule' && method === 'POST') {
    const { scheduledAt, layout } = (await request.json()) as { scheduledAt: string; layout: HomeLayoutDocument };
    if (!scheduledAt || !layout) return send({ error: 'scheduledAt and layout are required.' }, 400);
    return send(await repo.scheduleHomeLayout(layout, scheduledAt));
  }
  if (pathname === '/api/admin/home/rollback' && method === 'POST') {
    const { versionId } = (await request.json()) as { versionId: string };
    return send(await repo.rollbackHomeLayout(versionId, user.name));
  }
  if (pathname === '/api/admin/home/reset' && method === 'POST') {
    return send(
      await repo.saveDraftHomeLayout({
        ...DEFAULT_HOME_LAYOUT,
        id: 'home-draft-current',
        status: 'draft',
        editorName: user.name,
        note: 'Reset to original default template',
      })
    );
  }
  const resolveWorkerTemplateValidationOpts = async (): Promise<ValidateTemplateOptions> => {
    const bundle = getOriginalWebsiteTemplateBundle({ draftStatus: false });
    const urls = new Set<string>();
    for (const b of bundle.homeLayout.blocks) {
      for (const k of ['portraitImage', 'backgroundImage', 'imageOverride']) {
        const val = b.content?.[k];
        if (typeof val === 'string' && val.trim()) urls.add(val.trim());
      }
    }
    for (const a of bundle.articles) if (a.coverImage) urls.add(a.coverImage);
    for (const v of bundle.videos) if (v.thumbnailUrl) urls.add(v.thumbnailUrl);
    for (const al of bundle.albums) if (al.coverImage) urls.add(al.coverImage);
    for (const ph of bundle.photos) if (ph.imageUrl) urls.add(ph.imageUrl);
    for (const d of bundle.documents) if (d.fileUrl) urls.add(d.fileUrl);

    const localUrls = Array.from(urls).filter((u) => u.startsWith('/'));
    const mediaDomain = env.MEDIA_DOMAIN || 'media.salikramtimalsina.com.np';

    const existingR2Urls = new Set<string>();
    if (env.MEDIA_BUCKET) {
      await Promise.all(
        Array.from(urls).map(async (u) => {
          const candidates: string[] = [];
          if (u.startsWith(`https://${mediaDomain}/`)) {
            candidates.push(u.slice(`https://${mediaDomain}/`.length));
          } else if (u.startsWith('/media/')) {
            candidates.push(u.slice('/media/'.length));
          } else if (u.startsWith('/')) {
            candidates.push(u.replace(/^\/+/, ''));
          }
          for (const key of candidates) {
            if (!key) continue;
            try {
              if (env.MEDIA_BUCKET!.head) {
                const meta = await env.MEDIA_BUCKET!.head(key);
                if (meta) {
                  existingR2Urls.add(u);
                  return;
                }
              } else {
                const obj = await env.MEDIA_BUCKET!.get(key);
                if (obj) {
                  await obj.body?.cancel?.().catch(() => {});
                  existingR2Urls.add(u);
                  return;
                }
              }
            } catch {
              // R2 key missing or inaccessible
            }
          }
        })
      );
    }

    let existingAssetChecker: ((assetPath: string) => boolean) | undefined;
    if (env.ASSETS) {
      const existingStatic = new Set<string>();
      await Promise.all(
        localUrls.map(async (u) => {
          try {
            const headRes = await env.ASSETS!.fetch(new Request(new URL(u, request.url), { method: 'HEAD' }));
            if (headRes.ok) {
              existingStatic.add(u);
              return;
            }
            if (headRes.status === 405) {
              const getRes = await env.ASSETS!.fetch(new Request(new URL(u, request.url), { method: 'GET' }));
              await getRes.body?.cancel?.().catch(() => {});
              if (getRes.ok) existingStatic.add(u);
            }
          } catch {
            // Asset absent
          }
        })
      );
      existingAssetChecker = (p: string) => existingStatic.has(p);
    }

    return {
      existingAssetChecker,
      existingR2Urls,
    };
  };

  if (pathname === '/api/admin/home/templates' && method === 'GET') {
    return send({ templates: listAvailableHomeTemplates() });
  }
  if (pathname === '/api/admin/home/templates/original-preview' && method === 'GET') {
    return send(await getOriginalTemplateLivePreview(repo));
  }
  if (pathname === '/api/admin/home/import/validate' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { templateId?: string };
    try {
      const opts = await resolveWorkerTemplateValidationOpts();
      return send(await validateHomeTemplate(repo, body.templateId, opts));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/preview' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as {
      templateId?: string;
      mode?: HomeImportMode;
      selectedKeys?: ImportSectionKey[];
    };
    try {
      const opts = await resolveWorkerTemplateValidationOpts();
      return send(await previewHomeTemplateImport(repo, { ...body, ...opts }));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/start' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can start template imports.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as HomeImportExecuteRequest;
    try {
      return send(await startHomeTemplateImport(repo, body, { email: user.email, name: user.name }));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/step' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can run template import stages.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as { jobId?: string };
    if (!body.jobId) return send({ error: 'jobId is required.' }, 400);
    try {
      const existing = await repo.getHomeImportJob(body.jobId);
      const nextUncompleted = existing?.stages.find((s) => !existing.completedStages.includes(s));
      const opts = nextUncompleted === 'validating' ? await resolveWorkerTemplateValidationOpts() : undefined;
      return send(await stepHomeTemplateImport(repo, body.jobId, { email: user.email, name: user.name }, opts));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/cancel' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can cancel template imports.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as { jobId?: string };
    if (!body.jobId) return send({ error: 'jobId is required.' }, 400);
    try {
      return send(await cancelHomeTemplateImportStep(repo, body.jobId, { email: user.email, name: user.name }));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname.startsWith('/api/admin/home/import/jobs/') && method === 'GET') {
    const jobId = decodeURIComponent(pathname.slice('/api/admin/home/import/jobs/'.length));
    const job = await repo.getHomeImportJob(jobId);
    if (!job) return send({ error: 'Import job not found.' }, 404);
    return send({ job });
  }
  if (pathname === '/api/admin/home/import/approve-scheduled' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can approve sample scheduled content.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as { articleIds?: string[]; publishNow?: boolean };
    try {
      return send(
        await approveScheduledSampleContent(
          repo,
          { articleIds: body.articleIds || [], publishNow: body.publishNow },
          { email: user.email, name: user.name }
        )
      );
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/execute' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can execute template imports.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as HomeImportExecuteRequest;
    try {
      const opts = await resolveWorkerTemplateValidationOpts();
      return send(await executeHomeTemplateImport(repo, body, { email: user.email, name: user.name }, opts));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/publish' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can publish imported website content.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      importId?: string;
      note?: string;
      approveScheduledIds?: string[];
    };
    try {
      return send(await publishImportedHomeAndContent(repo, body, { email: user.email, name: user.name }));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/history' && method === 'GET') {
    return send({ history: await repo.getHomeImportHistory() });
  }
  if (pathname === '/api/admin/home/import/rollback/inspect' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can inspect template import rollbacks.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as { importId?: string; jobId?: string };
    const id = body.jobId || body.importId;
    if (!id) return send({ error: 'jobId or importId is required.' }, 400);
    try {
      return send(await inspectHomeImportRollback(repo, id));
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/rollback/step' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can roll back template imports.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      importId?: string;
      jobId?: string;
      conflictResolutions?: Record<string, RollbackConflictResolution>;
    };
    const id = body.jobId || body.importId;
    if (!id) return send({ error: 'jobId or importId is required.' }, 400);
    try {
      return send(
        await stepHomeImportRollback(
          repo,
          { jobId: id, conflictResolutions: body.conflictResolutions },
          { email: user.email, name: user.name }
        )
      );
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }
  if (pathname === '/api/admin/home/import/rollback' && method === 'POST') {
    if (user.role !== 'owner') {
      return send({ error: 'Only website owners can roll back template imports.' }, 403);
    }
    const body = (await request.json().catch(() => ({}))) as {
      importId?: string;
      conflictResolutions?: Record<string, RollbackConflictResolution>;
    };
    if (!body.importId) return send({ error: 'importId is required.' }, 400);
    try {
      return send(
        await rollbackHomeTemplateImport(repo, body.importId, { email: user.email, name: user.name }, body.conflictResolutions)
      );
    } catch (err) {
      return send({ error: (err as Error).message }, 400);
    }
  }

  if (pathname === '/api/admin/articles' && method === 'GET') {
    return send(
      await repo.listArticles({
        status: url.searchParams.get('status') || undefined,
        category: url.searchParams.get('category') || undefined,
        search: url.searchParams.get('search') || undefined,
      })
    );
  }
  if (pathname === '/api/admin/articles' && method === 'POST') {
    const body = (await request.json()) as ArticleRecord & { confirmUnpublish?: boolean; revisionNote?: string };
    if (!body.title?.trim() || !body.slug?.trim()) return send({ error: 'Title and slug are required.' }, 400);
    const allArticles = body.id ? await repo.listArticles() : [];
    const existing = body.id ? allArticles.find((a) => a.id === body.id) : undefined;
    const safeStatus: ArticleRecord['status'] = body.status || 'draft';

    if (
      existing?.status === 'published' &&
      (safeStatus === 'draft' || safeStatus === 'scheduled') &&
      !body.confirmUnpublish
    ) {
      return send(
        {
          error:
            'Published articles cannot be downgraded directly to draft or scheduled without unpublishing. Save a working draft or confirm Unpublish instead.',
        },
        409
      );
    }

    const cleanBodyHtml = sanitizeRichArticleHtml(body.bodyHtml || '');
    const stats = computeReadingStats(cleanBodyHtml, body.meta?.manualReadingTime);
    const workflowState = body.workflowState === 'pending_review' && safeStatus === 'draft' ? 'pending_review' : null;
    const cleanedMeta = { ...(body.meta || {}) };
    if (safeStatus === 'published' || body.confirmUnpublish) {
      delete cleanedMeta.workingDraftRevisionId;
      delete cleanedMeta.workingDraftFields;
    }

    const articleToSave: ArticleRecord = {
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
    delete (articleToSave as unknown as Record<string, unknown>).confirmUnpublish;
    delete (articleToSave as unknown as Record<string, unknown>).revisionNote;

    const saved = await repo.upsertArticle(articleToSave);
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
      editorEmail: user.email,
      editorName: user.name,
      note: body.revisionNote || (saved.status === 'published' ? 'Published article snapshot' : 'Saved article snapshot'),
      createdAt: new Date().toISOString(),
    }).catch(() => {});
    const currentSettings = await repo.getSiteSettings();
    await runContentPublishedAutomation({
      commRepo,
      settings: currentSettings,
      entityType: 'article',
      entityId: saved.id,
      title: saved.title,
      slug: saved.slug,
      category: saved.category,
      status: saved.status,
    }).catch(() => {});
    return send(saved);
  }
  if (pathname === '/api/admin/articles/bulk' && method === 'POST') {
    const { ids, action } = (await request.json()) as { ids?: string[]; action?: 'published' | 'draft' | 'archived' | 'trashed' | 'delete' };
    if (!Array.isArray(ids) || !ids.length || !action) return send({ error: 'ids and action are required.' }, 400);
    const affected = await repo.bulkArticlesAction(ids, action);
    return send({ ok: true, affected });
  }
  if (pathname.startsWith('/api/admin/articles/') && method === 'DELETE') {
    await repo.deleteArticle(pathname.slice('/api/admin/articles/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/pages' && method === 'GET') return send(await repo.listPages(true));
  if (pathname === '/api/admin/pages' && method === 'POST') {
    const body = (await request.json()) as PageRecord;
    const cleanSlug = body.slug.trim().toLowerCase().replace(/^\/+/, '').replace(/[^a-z0-9-/]+/g, '-');
    if (!body.id && isReservedSystemPath(cleanSlug)) return send({ error: `Slug "${cleanSlug}" is a reserved system route.` }, 400);
    const cleanContent = sanitizePageContent(body.content);
    return send(await repo.upsertPage({ ...body, id: body.id || `pg-${Date.now()}`, slug: cleanSlug, content: cleanContent }));
  }
  if (pathname.startsWith('/api/admin/pages/') && method === 'DELETE') {
    await repo.deletePage(pathname.slice('/api/admin/pages/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/videos' && method === 'GET') return send(await repo.listVideos(true));
  if (pathname === '/api/admin/videos' && method === 'POST') {
    const v = (await request.json()) as VideoRecord;
    const saved = await repo.upsertVideo({ ...v, id: v.id || `vid-${Date.now()}`, sourceUrl: sanitizeUrl(v.sourceUrl), createdAt: v.createdAt || new Date().toISOString() });
    const currentSettings = await repo.getSiteSettings();
    await runContentPublishedAutomation({
      commRepo,
      settings: currentSettings,
      entityType: 'video',
      entityId: saved.id,
      title: saved.title,
      slug: saved.slug,
      category: saved.category,
      status: saved.status,
    }).catch(() => {});
    return send(saved);
  }
  if (pathname.startsWith('/api/admin/videos/') && method === 'DELETE') {
    await repo.deleteVideo(pathname.slice('/api/admin/videos/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/gallery' && method === 'GET') return send(await repo.listGalleryAlbums(true));
  if (pathname === '/api/admin/gallery' && method === 'POST') {
    const al = (await request.json()) as GalleryAlbumRecord;
    const saved = await repo.upsertGalleryAlbum({ ...al, id: al.id || `alb-${Date.now()}`, createdAt: al.createdAt || new Date().toISOString() });
    const currentSettings = await repo.getSiteSettings();
    await runContentPublishedAutomation({
      commRepo,
      settings: currentSettings,
      entityType: 'gallery',
      entityId: saved.id,
      title: saved.title,
      slug: saved.slug,
      category: saved.category,
      status: saved.status,
    }).catch(() => {});
    return send(saved);
  }
  if (pathname === '/api/admin/gallery/photos' && method === 'POST') {
    const ph = (await request.json()) as GalleryPhotoRecord;
    return send(await repo.upsertGalleryPhoto({ ...ph, id: ph.id || `ph-${Date.now()}`, createdAt: ph.createdAt || new Date().toISOString() }));
  }
  if (pathname.startsWith('/api/admin/gallery/photos/') && method === 'DELETE') {
    await repo.deleteGalleryPhoto(pathname.slice('/api/admin/gallery/photos/'.length));
    return send({ ok: true });
  }
  if (pathname.startsWith('/api/admin/gallery/') && method === 'DELETE') {
    await repo.deleteGalleryAlbum(pathname.slice('/api/admin/gallery/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/documents' && method === 'GET') return send(await repo.listDocuments(true));
  if (pathname === '/api/admin/documents' && method === 'POST') {
    const d = (await request.json()) as DocumentRecord;
    const saved = await repo.upsertDocument({ ...d, id: d.id || `doc-${Date.now()}`, createdAt: d.createdAt || new Date().toISOString() });
    const currentSettings = await repo.getSiteSettings();
    await runContentPublishedAutomation({
      commRepo,
      settings: currentSettings,
      entityType: 'document',
      entityId: saved.id,
      title: saved.title,
      slug: saved.slug,
      category: saved.category,
      status: saved.status,
    }).catch(() => {});
    return send(saved);
  }
  if (pathname.startsWith('/api/admin/documents/') && method === 'DELETE') {
    await repo.deleteDocument(pathname.slice('/api/admin/documents/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/media' && method === 'GET') return send(await repo.listMedia());
  if (pathname.startsWith('/api/admin/media/') && pathname.endsWith('/usage') && method === 'GET') {
    const id = pathname.slice('/api/admin/media/'.length, -'/usage'.length);
    const all = await repo.listMedia();
    const target = all.find((m) => m.id === id);
    if (!target) return send({ refs: [] });
    return send({ refs: await repo.findMediaUsage(target.url) });
  }
  if (pathname === '/api/admin/upload' && method === 'POST') {
    const { fileName, mimeType, base64Data, folder, altText, replaceAssetId } = (await request.json()) as {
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
    if (!fileName || !allowedMimes.includes(mimeType)) return send({ error: 'Unsupported file type.' }, 400);
    const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
    const bin = atob(cleanBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    if (bytes.byteLength > 4_500_000) return send({ error: 'File exceeds 4.5 MB limit.' }, 400);

    const existing = replaceAssetId ? (await repo.listMedia()).find((m) => m.id === replaceAssetId) : undefined;
    const mediaHost = env.MEDIA_DOMAIN || 'media.salikramtimalsina.com.np';
    const mediaHostPrefix = `https://${mediaHost}/`;
    const existingKey =
      existing && existing.url.startsWith(mediaHostPrefix)
        ? existing.url.slice(mediaHostPrefix.length)
        : existing && existing.url.startsWith('/media/')
          ? existing.url.slice('/media/'.length)
          : '';

    const safeFolder = (existing?.folder || folder || 'general').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const objectKey = existingKey && isSafePublicMediaKey(existingKey) ? existingKey : `${safeFolder}/${safeName}`;
    if (!env.MEDIA_BUCKET) return send({ error: 'R2 MEDIA_BUCKET is not bound.' }, 503);

    await env.MEDIA_BUCKET.put(objectKey, bytes, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: existingKey ? 'public, max-age=3600, must-revalidate' : 'public, max-age=31536000, immutable',
      },
    });
    const asset: MediaAssetRecord = {
      id: existing?.id || replaceAssetId || `med-${Date.now()}`,
      folder: safeFolder,
      fileName: existing?.fileName || safeName,
      mimeType,
      sizeBytes: bytes.byteLength,
      url: existing?.url || `https://${mediaHost}/${objectKey}`,
      altText: altText ?? existing?.altText ?? fileName,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    await repo.upsertMedia(asset);
    return send(asset, 201);
  }
  if (pathname === '/api/admin/media/bulk-import' && method === 'POST') {
    if (user.role !== 'owner') return send({ error: 'Only the website owner can bulk-import assets.' }, 403);
    const body = (await request.json().catch(() => ({}))) as {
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
      return send({ error: 'Invalid or disallowed manifest path.' }, 400);
    }
    const target = resolveManifestTarget(normPath);
    if (!target) {
      return send({ error: `Path "${normPath}" is not in the recognized asset manifest.` }, 400);
    }
    const claimedMime = String(body.mimeType || '').toLowerCase();
    const isAllowedMime =
      !claimedMime || (ALLOWED_BULK_IMPORT_MIMES as readonly string[]).includes(claimedMime);
    if (!isAllowedMime) {
      return send({ error: `Unsupported file type: ${claimedMime}` }, 400);
    }
    const cleanBase64 = String(body.base64Data || '').replace(/^data:[^;]+;base64,/, '');
    if (!cleanBase64) return send({ error: 'Missing file data.' }, 400);
    let bin: string;
    try {
      bin = atob(cleanBase64);
    } catch {
      return send({ error: 'Invalid base64 file encoding.' }, 400);
    }
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const sigCheck = validateMediaFileSignature(bytes, claimedMime, target.fileName);
    if (!sigCheck.ok || !sigCheck.detectedMime) {
      return send({ error: sigCheck.error || 'File signature validation failed.' }, 400);
    }
    const maxBytes = sigCheck.detectedMime === 'video/mp4' ? 12_000_000 : 4_500_000;
    if (bytes.byteLength > maxBytes) {
      return send({ error: `File exceeds ${sigCheck.detectedMime === 'video/mp4' ? '12 MB' : '4.5 MB'} limit.` }, 400);
    }

    const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hashHex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const shortHash = hashHex.slice(0, 16);
    const dedupeId = `sk-${shortHash}`;
    const safeFileName = `sk-${shortHash}-${target.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const existingAll = await repo.listMedia();
    const existing = existingAll.find(
      (m) => m.id === dedupeId || m.fileName === safeFileName || m.fileName.startsWith(`sk-${shortHash}-`)
    );
    if (existing) {
      return send({ asset: existing, deduplicated: true, sha256: hashHex, target, relativePath: normPath }, 200);
    }

    if (!env.MEDIA_BUCKET) return send({ error: 'R2 MEDIA_BUCKET is not bound.' }, 503);
    const mediaHost = env.MEDIA_DOMAIN || 'media.salikramtimalsina.com.np';
    const safeFolder = target.collection.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const objectKey = `${safeFolder}/${safeFileName}`;
    if (!isSafePublicMediaKey(objectKey)) {
      return send({ error: 'Invalid destination media key.' }, 400);
    }
    await env.MEDIA_BUCKET.put(objectKey, bytes, {
      httpMetadata: {
        contentType: sigCheck.detectedMime,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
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
      sizeBytes: bytes.byteLength,
      url: `https://${mediaHost}/${objectKey}`,
      altText: body.altText ?? target.alt,
      caption: resolvedCaption,
      createdAt: new Date().toISOString(),
    };
    await repo.upsertMedia(asset);
    return send({ asset, deduplicated: false, sha256: hashHex, target, relativePath: normPath, location: resolvedLocation }, 201);
  }
  if (pathname === '/api/admin/media/manifest-stage' && method === 'POST') {
    if (user.role !== 'owner') return send({ error: 'Only the website owner can stage manifest assignments.' }, 403);
    const body = (await request.json().catch(() => ({}))) as {
      assignments?: StagedAssetAssignment[];
      allowOverwriteExisting?: boolean;
      applyLoginAppearance?: boolean;
    };
    const assignments = Array.isArray(body.assignments) ? body.assignments : [];
    if (assignments.length === 0) return send({ error: 'No asset assignments provided.' }, 400);
    const currentDraft = await v2Repo.getV2DraftConfig();
    const staged = buildDraftPatchFromManifestAssignments(currentDraft, assignments, {
      allowOverwriteExisting: body.allowOverwriteExisting === true,
    });
    const savedDraft = await v2Repo.saveV2DraftConfig(
      staged.nextDraft,
      user.email,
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
          // Never silently modify a published video during draft staging
          skippedVideos.push({ slug, title: match.title, reason: 'Existing published video preserved' });
          continue;
        }
        // Only fill empty poster/duration on an existing draft video unless overwrite is requested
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
    if (body.applyLoginAppearance === true && Object.keys(staged.loginAppearancePatch).length > 0 && env.DB) {
      const authRepo = new AdminAuthRepository(createD1SqlDb(env.DB));
      const currentAppearance = (await authRepo.getLoginAppearance()).appearance;
      previousLoginAppearance = { ...currentAppearance };
      await authRepo.saveLoginAppearance({ ...currentAppearance, ...staged.loginAppearancePatch }, user.email);
    }

    return send({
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
  }
  if (pathname === '/api/admin/media/manifest-undo' && method === 'POST') {
    if (user.role !== 'owner') return send({ error: 'Only the website owner can undo staged manifest assignments.' }, 403);
    const body = (await request.json().catch(() => ({}))) as {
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
      return send({ error: 'Missing previousSnapshot to restore.' }, 400);
    }
    const restored = await v2Repo.saveV2DraftConfig(
      body.previousSnapshot,
      user.email,
      'Reverted last staged Salikram manifest assignment'
    );
    const deletedDraftVideoIds: string[] = [];
    const restoredVideoIds: string[] = [];
    const existingVideos = await repo.listVideos(true);
    if (Array.isArray(body.createdVideoIds)) {
      for (const vidId of body.createdVideoIds) {
        if (typeof vidId !== 'string' || !vidId) continue;
        const found = existingVideos.find((v) => v.id === vidId);
        // Only delete videos created by that stage that are STILL drafts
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
    if (body.previousLoginAppearance && typeof body.previousLoginAppearance === 'object' && env.DB) {
      const authRepo = new AdminAuthRepository(createD1SqlDb(env.DB));
      await authRepo.saveLoginAppearance(body.previousLoginAppearance, user.email);
      restoredLoginAppearance = true;
    }
    return send({ ok: true, draftConfig: restored, deletedDraftVideoIds, restoredVideoIds, restoredLoginAppearance });
  }
  if (pathname.startsWith('/api/admin/media/') && method === 'DELETE') {
    const id = pathname.slice('/api/admin/media/'.length);
    const all = await repo.listMedia();
    const target = all.find((m) => m.id === id);
    if (target && isProtectedBuiltInMedia(target.url)) {
      return jsonRes(
        { error: 'Built-in official template assets are permanent and cannot be deleted.' },
        400
      );
    }
    if (target && env.MEDIA_BUCKET) {
      const mediaHostPrefix = `https://${env.MEDIA_DOMAIN || 'media.salikramtimalsina.com.np'}/`;
      if (target.url.startsWith(mediaHostPrefix)) {
        const key = target.url.slice(mediaHostPrefix.length);
        if (isSafePublicMediaKey(key)) await env.MEDIA_BUCKET.delete(key);
      }
    }
    await repo.deleteMedia(id);
    return send({ ok: true });
  }

  if (pathname === '/api/admin/comments' && method === 'GET') return send(await repo.listComments());
  if (pathname.startsWith('/api/admin/comments/') && method === 'PATCH') {
    return send(await repo.updateComment(pathname.slice('/api/admin/comments/'.length), (await request.json()) as Record<string, unknown>));
  }
  if (pathname.startsWith('/api/admin/comments/') && method === 'DELETE') {
    await repo.deleteComment(pathname.slice('/api/admin/comments/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/messages' && method === 'GET') return send(await repo.listMessages());
  if (pathname.startsWith('/api/admin/messages/') && method === 'PATCH') {
    return send(await repo.updateMessage(pathname.slice('/api/admin/messages/'.length), (await request.json()) as Record<string, unknown>));
  }

  if (pathname === '/api/admin/newsletter' && method === 'GET') return send(await repo.listSubscribers());
  if (pathname === '/api/admin/newsletter/campaigns' && method === 'GET') return send(await repo.listNewsletterCampaigns());
  if (pathname === '/api/admin/newsletter/campaigns' && method === 'POST') {
    const c = (await request.json()) as NewsletterCampaignRecord;
    return send(
      await repo.upsertNewsletterCampaign({
        ...c,
        id: c.id || `camp-${Date.now()}`,
        bodyHtml: sanitizeRichArticleHtml(c.bodyHtml || ''),
        createdAt: c.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );
  }
  if (pathname.startsWith('/api/admin/newsletter/campaigns/') && method === 'DELETE') {
    await repo.deleteNewsletterCampaign(pathname.slice('/api/admin/newsletter/campaigns/'.length));
    return send({ ok: true });
  }
  if (pathname.startsWith('/api/admin/newsletter/') && method === 'PATCH') {
    await repo.updateSubscriber(pathname.slice('/api/admin/newsletter/'.length), (await request.json()) as Record<string, unknown>);
    return send({ ok: true });
  }

  if (pathname === '/api/admin/announcements' && method === 'GET') return send(await repo.listAnnouncements(false));
  if (pathname === '/api/admin/announcements' && method === 'POST') {
    const a = (await request.json()) as AnnouncementRecord;
    return send(await repo.upsertAnnouncement({ ...a, id: a.id || `ann-${Date.now()}`, createdAt: a.createdAt || new Date().toISOString() }));
  }
  if (pathname.startsWith('/api/admin/announcements/') && method === 'DELETE') {
    await repo.deleteAnnouncement(pathname.slice('/api/admin/announcements/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/ads' && method === 'GET') return send(await repo.listAdSlots());
  if (pathname === '/api/admin/ads' && method === 'POST') return send(await repo.upsertAdSlot((await request.json()) as AdSlotRecord));

  if (pathname === '/api/admin/settings' && method === 'GET') return send(await repo.getSiteSettings());
  if (pathname === '/api/admin/settings' && method === 'PUT') {
    const incoming = (await request.json()) as SiteSettings;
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
      actorEmail: user.email,
      actorName: user.name,
      action: 'settings.update',
      entityType: 'site_settings',
      summary: 'Website settings saved',
      iconType: 'settings',
      createdAt: 'Just now',
    });
    return send(saved);
  }

  if (pathname === '/api/admin/maintenance' && method === 'GET') {
    const settings = await repo.getSiteSettings();
    return send({
      serverNowIso: new Date().toISOString(),
      maintenanceMode: settings.maintenanceMode,
      status: settings.maintenance?.status || (settings.maintenanceMode ? 'Maintenance Active' : 'Online'),
      maintenance: settings.maintenance,
      settings,
    });
  }
  if (pathname === '/api/admin/maintenance/config' && method === 'PUT') {
    const patch = (await request.json()) as Partial<MaintenanceConfig>;
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      ...patch,
      customLogoUrl: patch.customLogoUrl !== undefined ? (patch.customLogoUrl ? sanitizeUrl(patch.customLogoUrl) : '') : prevMaint.customLogoUrl,
      backgroundImageUrl: patch.backgroundImageUrl !== undefined ? (patch.backgroundImageUrl ? sanitizeUrl(patch.backgroundImageUrl) : '') : prevMaint.backgroundImageUrl,
      history: prevMaint.history || [],
    };
    const saved = await repo.updateSiteSettings({ ...current, maintenance: nextMaint });
    return send({ serverNowIso: new Date().toISOString(), maintenanceMode: saved.maintenanceMode, maintenance: saved.maintenance, settings: saved });
  }
  if (pathname === '/api/admin/maintenance/activate' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Partial<MaintenanceConfig>;
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    let endsAtIso: string | null = null;
    if (body.endDate && body.endTime) {
      const parsedEnd = kathmanduDateTimeToIso(body.endDate, body.endTime);
      if (!parsedEnd) return send({ error: 'Invalid ending date or time (Asia/Kathmandu).' }, 400);
      if (Date.parse(parsedEnd) <= Date.now()) return send({ error: 'Ending date and time must be later than current time.' }, 400);
      endsAtIso = parsedEnd;
    }
    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      ...body,
      customLogoUrl: body.customLogoUrl !== undefined ? (body.customLogoUrl ? sanitizeUrl(body.customLogoUrl) : '') : prevMaint.customLogoUrl,
      backgroundImageUrl: body.backgroundImageUrl !== undefined ? (body.backgroundImageUrl ? sanitizeUrl(body.backgroundImageUrl) : '') : prevMaint.backgroundImageUrl,
      enabled: true,
      mode: 'immediate',
      status: 'Maintenance Active',
      startsAtIso: nowIso,
      endsAtIso,
      history: [
        {
          id: `mhist-${Date.now()}`,
          action: 'Activated maintenance immediately',
          status: 'Maintenance Active' as const,
          actor: user.name,
          startsAt: nowIso,
          endsAt: endsAtIso,
          timestamp: nowIso,
        },
        ...(prevMaint.history || []),
      ].slice(0, 50),
    };
    const saved = await repo.updateSiteSettings({ ...current, maintenanceMode: true, maintenance: nextMaint });
    return send({ serverNowIso: nowIso, maintenanceMode: saved.maintenanceMode, maintenance: saved.maintenance, settings: saved });
  }
  if (pathname === '/api/admin/maintenance/extend' && method === 'POST') {
    const { minutes } = (await request.json().catch(() => ({}))) as { minutes?: number };
    const extraMins = Math.max(5, Math.min(1440, Number(minutes || 30)));
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const extended = extendMaintenanceEndTime(prevMaint, extraMins);
    const nowIso = new Date().toISOString();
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
          action: `Extended maintenance window by ${extraMins} min`,
          status: prevMaint.status,
          actor: user.name,
          startsAt: prevMaint.startsAtIso,
          endsAt: extended.endsAtIso,
          timestamp: nowIso,
          note: `New end time: ${extended.endDate} ${extended.endTime} NPT`,
        },
        ...(prevMaint.history || []),
      ].slice(0, 50),
    };
    const saved = await repo.updateSiteSettings({ ...current, maintenance: nextMaint });
    return send({ serverNowIso: nowIso, maintenanceMode: saved.maintenanceMode, maintenance: saved.maintenance, settings: saved });
  }
  if (pathname === '/api/admin/maintenance/schedule' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Partial<MaintenanceConfig>;
    const validation = validateScheduleWindow(body.startDate || '', body.startTime || '', body.endDate || '', body.endTime || '');
    if (validation.valid === false) return send({ error: validation.error }, 400);
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    const candidate: MaintenanceConfig = {
      ...prevMaint,
      ...body,
      enabled: true,
      mode: 'scheduled',
      startDate: body.startDate!,
      startTime: body.startTime!,
      endDate: body.endDate!,
      endTime: body.endTime!,
      startsAtIso: validation.startsAtIso,
      endsAtIso: validation.endsAtIso,
      history: prevMaint.history || [],
    };
    const evaluated = evaluateMaintenanceState({ ...current, maintenance: candidate }, Date.now());
    const saved = await repo.updateSiteSettings({
      ...current,
      maintenanceMode: evaluated.maintenanceMode,
      maintenance: {
        ...evaluated.config,
        history: [
          {
            id: `mhist-${Date.now()}`,
            action: 'Scheduled maintenance window',
            status: evaluated.status,
            actor: user.name,
            startsAt: validation.startsAtIso,
            endsAt: validation.endsAtIso,
            timestamp: nowIso,
          },
          ...(evaluated.config.history || []),
        ].slice(0, 50),
      },
    });
    return send({ serverNowIso: nowIso, maintenanceMode: saved.maintenanceMode, maintenance: saved.maintenance, settings: saved });
  }
  if (pathname === '/api/admin/maintenance/cancel' && method === 'POST') {
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      enabled: false,
      mode: 'off',
      status: 'Maintenance Cancelled',
      history: [
        { id: `mhist-${Date.now()}`, action: 'Cancelled scheduled maintenance', status: 'Maintenance Cancelled' as const, actor: user.name, startsAt: prevMaint.startsAtIso, endsAt: prevMaint.endsAtIso, timestamp: nowIso },
        ...(prevMaint.history || []),
      ].slice(0, 50),
    };
    const saved = await repo.updateSiteSettings({ ...current, maintenanceMode: false, maintenance: nextMaint });
    return send({ serverNowIso: nowIso, maintenanceMode: saved.maintenanceMode, maintenance: saved.maintenance, settings: saved });
  }
  if (pathname === '/api/admin/maintenance/disable' && method === 'POST') {
    const current = await repo.getSiteSettings();
    const prevMaint = current.maintenance || getDefaultMaintenanceConfig(current.contactEmail);
    const nowIso = new Date().toISOString();
    const nextStatus: MaintenanceStatus = current.maintenanceMode || prevMaint.status === 'Maintenance Active' ? 'Maintenance Completed' : 'Online';
    const nextMaint: MaintenanceConfig = {
      ...prevMaint,
      enabled: false,
      mode: 'off',
      status: nextStatus,
      lastCompletedAt: nextStatus === 'Maintenance Completed' ? nowIso : prevMaint.lastCompletedAt || null,
      history: [
        { id: `mhist-${Date.now()}`, action: 'Disabled maintenance & restored website', status: nextStatus, actor: user.name, startsAt: prevMaint.startsAtIso, endsAt: nowIso, timestamp: nowIso },
        ...(prevMaint.history || []),
      ].slice(0, 50),
    };
    const saved = await repo.updateSiteSettings({ ...current, maintenanceMode: false, maintenance: nextMaint });
    return send({ serverNowIso: nowIso, maintenanceMode: saved.maintenanceMode, maintenance: saved.maintenance, settings: saved });
  }

  if (pathname === '/api/admin/public-preview' && method === 'GET') {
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
    return send({
      previewEnabled: false,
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
  }

  if (pathname === '/api/admin/users' && method === 'GET') {
    const all = await repo.listUsers();
    return send((all as Array<UserRecord & { passwordHash?: unknown }>).map(({ passwordHash: _ignored, ...safe }) => safe));
  }
  if (
    (pathname === '/api/admin/users' && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) ||
    pathname.startsWith('/api/admin/users/')
  ) {
    return send(
      { error: 'Single-owner mode: creating, inviting, modifying, or deleting additional administrator accounts is disabled.' },
      403
    );
  }

  if (pathname === '/api/admin/redirects' && method === 'GET') return send(await repo.listRedirects());
  if (pathname === '/api/admin/redirects' && method === 'POST') {
    const r = (await request.json()) as RedirectRecord;
    return send(await repo.upsertRedirect({ ...r, id: r.id || `red-${Date.now()}`, createdAt: r.createdAt || new Date().toISOString() }));
  }
  if (pathname.startsWith('/api/admin/redirects/') && method === 'DELETE') {
    await repo.deleteRedirect(pathname.slice('/api/admin/redirects/'.length));
    return send({ ok: true });
  }

  if (pathname === '/api/admin/search' && method === 'GET') {
    return send(await repo.searchAdminRecords(url.searchParams.get('q') || ''));
  }

  if (pathname === '/api/admin/audit' && method === 'GET') return send(await repo.listAuditLogs(60));
  if (pathname === '/api/admin/backups' && method === 'GET') return send(await repo.listBackups());
  if (pathname === '/api/admin/backup' && method === 'GET') {
    const scope = url.searchParams.get('scope') === 'full' ? 'full' : 'database';
    return send(await repo.exportBackupSnapshot(scope));
  }
  if (pathname === '/api/admin/backup' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { type?: 'database' | 'full'; note?: string };
    return send(await repo.createPersistedBackup(user.email, body.type === 'full' ? 'full' : 'database', body.note), 201);
  }
  if (pathname === '/api/admin/backup/inspect' && method === 'POST') {
    const snap = (await request.json()) as Record<string, unknown>;
    return send(await repo.previewBackupConflicts(snap));
  }
  if (pathname.startsWith('/api/admin/backups/') && pathname.endsWith('/download') && method === 'GET') {
    const id = pathname.slice('/api/admin/backups/'.length, -'/download'.length);
    const snap = await repo.getPersistedBackupSnapshot(id);
    if (!snap) return send({ error: 'Backup not found' }, 404);
    return send(snap);
  }
  if (pathname === '/api/admin/backup/restore' && method === 'POST') {
    const snap = (await request.json()) as Record<string, unknown>;
    const result = await repo.restoreBackupSnapshot(snap, user.email);
    await repo.appendAuditLog({
      id: `aud-${Date.now()}`,
      actorEmail: user.email,
      actorName: user.name,
      action: 'backup.restore',
      entityType: 'system',
      summary: `Backup restored (safety snapshot ${result.safetyBackupId})`,
      iconType: 'settings',
      createdAt: 'Just now',
    });
    return send({ ok: true, ...result });
  }
  if (pathname === '/api/admin/cron/publish-due' && method === 'POST') {
    return send(await repo.publishDueScheduledItems(new Date().toISOString()));
  }

  return send({ error: 'Admin endpoint not found' }, 404);
}
