import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync, sign as nodeSign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../src/server/db/d1Adapter';
import { handleWorkerRequest, type R2BucketLike, type WorkerEnv } from '../../src/server/workerApp';
import {
  buildAdsTxt,
  getDefaultAdvertisementSettings,
  resolvePlacementRenderState,
} from '../../src/shared/adsLogic';
import { DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults';
import {
  buildArticleRenderSegments,
  computeReadingStats,
  extractHeadingsAndInjectIds,
  sanitizeRichArticleHtml,
} from '../../src/shared/htmlSanitizer';
import { evaluateMaintenanceForPath } from '../../src/shared/maintenance';
import { getDefaultTemplateDesign } from '../../src/shared/templateDefaults';
import type { AdItemRecord, ArticleRecord, SiteSettings } from '../../src/shared/types';

function createSqliteD1Wrapper(db: DatabaseSync): D1DatabaseLike {
  function makeStmt(sql: string, bound: unknown[] = []): D1PreparedStatementLike {
    return {
      bind(...values: unknown[]) {
        return makeStmt(sql, values);
      },
      async first<T = Record<string, unknown>>() {
        const row = db.prepare(sql).get(...(bound as never[])) as T | undefined;
        return row ?? null;
      },
      async all<T = Record<string, unknown>>() {
        const rows = db.prepare(sql).all(...(bound as never[])) as T[];
        return { results: rows };
      },
      async run() {
        const info = db.prepare(sql).run(...(bound as never[]));
        return { success: true, meta: { changes: Number(info.changes || 0) } };
      },
    };
  }
  return {
    prepare(query: string) {
      return makeStmt(query);
    },
  };
}

function createMemoryR2(): R2BucketLike {
  const store = new Map<string, { bytes: Uint8Array; contentType: string }>();
  return {
    async put(key, value, options) {
      const bytes =
        typeof value === 'string'
          ? new TextEncoder().encode(value)
          : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : ArrayBuffer.isView(value)
          ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
          : new Uint8Array();
      store.set(key, { bytes, contentType: options?.httpMetadata?.contentType || 'application/octet-stream' });
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        size: entry.bytes.byteLength,
        etag: `"${key}"`,
        httpEtag: `"${key}"`,
        httpMetadata: { contentType: entry.contentType },
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(entry.bytes);
            controller.close();
          },
        }),
      };
    },
    async delete(key) {
      const keys = Array.isArray(key) ? key : [key];
      for (const k of keys) store.delete(k);
    },
  };
}

function applyProductionMigrations(db: DatabaseSync) {
  db.exec('PRAGMA foreign_keys = ON;');
  const migDir = path.resolve(process.cwd(), 'migrations');
  const files = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    db.exec(fs.readFileSync(path.join(migDir, file), 'utf8'));
  }
}

function signTestJwt(
  payload: Record<string, unknown>,
  privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'],
  kid: string
): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = nodeSign('RSA-SHA256', Buffer.from(signingInput), privateKey).toString('base64url');
  return `${signingInput}.${sig}`;
}

describe('Phase 2 CMS Core Logic (Sanitizer, Ads, Maintenance, Editorial Rendering)', () => {
  it('preserves Devanagari Nepali text, tables, callouts, and manual ad nodes while stripping XSS payloads', () => {
    const raw = `
      <h2>नेपाली भाषा परीक्षण &amp; Deep Focus</h2>
      <p onclick="evil()">यो एक नेपाली अनुच्छेद हो where clarity grows daily.</p>
      <div data-cms-callout="true" data-callout-type="info"><p>Important note</p></div>
      <div data-cms-ad="true" data-ad-id="ad-1" data-ad-slot="article_manual_inline">Ad</div>
      <table><thead><tr><th>विषय</th><th>मापन</th></tr></thead><tbody><tr><td>नेपाली</td><td>100%</td></tr></tbody></table>
      <script>alert('xss')</script>
      <img src="/assets/salikram/banners/articles.webp" onerror="steal()" />
      <a href="javascript:alert(1)">Bad link</a>
      <a href="https://salikramtimalsina.com.np/articles" target="_blank">Safe link</a>
    `;

    const clean = sanitizeRichArticleHtml(raw);
    assert.ok(clean.includes('नेपाली भाषा परीक्षण'));
    assert.ok(clean.includes('यो एक नेपाली अनुच्छेद हो'));
    assert.ok(clean.includes('<table><thead><tr><th>विषय</th>'));
    assert.ok(clean.includes('data-cms-callout="true"'));
    assert.ok(clean.includes('data-cms-ad="true"'));
    assert.ok(!clean.includes('<script'));
    assert.ok(!clean.includes('onclick'));
    assert.ok(!clean.includes('onerror'));
    assert.ok(!clean.includes('javascript:'));
    assert.ok(clean.includes('rel="noopener noreferrer"'));
  });

  it('counts bilingual Nepali + English words accurately and injects unique TOC heading IDs', () => {
    const html = `
      <h2>पहिलो अध्याय: ध्यान</h2>
      <p>सफलता साना दैनिक अभ्यासबाट निर्माण हुन्छ। Daily consistency compounds.</p>
      <h3>Step Two: Reflection</h3>
      <p>Write clearly and review weekly goals in peace.</p>
    `;

    const stats = computeReadingStats(html);
    assert.ok(stats.words >= 18);
    assert.equal(stats.paragraphs, 2);
    assert.ok(stats.readingTimeLabel.endsWith('min read'));

    const { html: decorated, headings } = extractHeadingsAndInjectIds(html);
    assert.equal(headings.length, 2);
    assert.equal(headings[0].level, 2);
    assert.equal(headings[0].text, 'पहिलो अध्याय: ध्यान');
    assert.ok(decorated.includes(`id="${headings[0].id}"`));
    assert.equal(headings[1].level, 3);
    assert.equal(headings[1].text, 'Step Two: Reflection');
  });

  it('inserts manual/auto in-article ads safely without splitting tables, lists, blockquotes, or short posts', () => {
    const longParagraph = '<p>' + 'Structured writing builds durable understanding across readers and disciplines. '.repeat(12) + '</p>';
    const richHtml = [
      '<h2>Section One</h2>',
      longParagraph,
      longParagraph,
      longParagraph,
      '<table><tbody><tr><td>Cell 1</td><td>Cell 2</td></tr></tbody></table>',
      longParagraph,
      '<div data-cms-ad="true" data-ad-id="ad-sponsor" data-ad-slot="article_manual_inline" data-ad-align="center"></div>',
      longParagraph,
      '<ul><li>Bullet one</li><li>Bullet two</li></ul>',
    ].join('\n');

    const autoSettings = {
      ...getDefaultAdvertisementSettings().autoInArticle,
      enabled: true,
      firstAfterParagraph: 2,
      repeatEveryParagraphs: 2,
      maxAdsPerArticle: 3,
      minWordCount: 120,
      minParagraphSpacing: 1,
      skipManualAdSections: true,
      avoidHeadingsMediaTables: true,
    };

    const segments = buildArticleRenderSegments(richHtml, {
      allowManualAds: true,
      allowAutoAds: true,
      autoSettings,
      articleWords: 450,
      articleCategory: 'Productivity',
    });

    const manualAds = segments.filter((s) => s.kind === 'ad' && s.source === 'manual');
    const autoAds = segments.filter((s) => s.kind === 'ad' && s.source === 'auto');
    assert.equal(manualAds.length, 1);
    assert.equal(manualAds[0].kind === 'ad' && manualAds[0].adId, 'ad-sponsor');
    assert.ok(autoAds.length >= 1);

    // Table and list must stay intact inside html segments (never sliced open)
    const combinedHtml = segments.filter((s) => s.kind === 'html').map((s) => (s.kind === 'html' ? s.html : '')).join('\n');
    assert.ok(combinedHtml.includes('<table><tbody><tr><td>Cell 1</td><td>Cell 2</td></tr></tbody></table>'));
    assert.ok(combinedHtml.includes('<ul><li>Bullet one</li><li>Bullet two</li></ul>'));

    // Short article below minWordCount should suppress auto ads while preserving manual blocks
    const shortSegments = buildArticleRenderSegments(richHtml, {
      allowManualAds: true,
      allowAutoAds: true,
      autoSettings: { ...autoSettings, minWordCount: 2000 },
      articleWords: 450,
    });
    assert.equal(shortSegments.filter((s) => s.kind === 'ad' && s.source === 'auto').length, 0);
    assert.equal(shortSegments.filter((s) => s.kind === 'ad' && s.source === 'manual').length, 1);
  });

  it('enforces the 7-level Advertisement Manager priority hierarchy and ads.txt formatting', () => {
    const baseAds = getDefaultAdvertisementSettings();
    baseAds.placements.header_banner.enabled = true;

    const adItem: AdItemRecord = {
      id: 'ad-sponsor-1',
      name: 'Nepal Book Club',
      advertiserName: 'Book Club',
      adType: 'custom_banner',
      slotKey: 'header_banner',
      placements: ['header_banner'],
      imageUrl: '/assets/salikram/banners/articles.webp',
      linkUrl: 'https://example.com',
      openNewTab: true,
      sponsoredRel: true,
      responsive: true,
      alignment: 'center',
      deviceTargets: ['desktop', 'mobile'],
      pageTargets: ['homepage'],
      categoryTargets: [],
      priority: 10,
      weight: 1,
      status: 'active',
      impressions: 0,
      clicks: 0,
      createdAt: '2026-12-16T00:00:00Z',
      updatedAt: '2026-12-16T00:00:00Z',
    };

    const settingsOn: SiteSettings = { ...DEFAULT_SITE_SETTINGS, adsConfig: baseAds };
    const rendered = resolvePlacementRenderState({
      placementKey: 'header_banner',
      pageGroup: 'homepage',
      device: 'desktop',
      siteSettings: settingsOn,
      adSlots: [],
      adItems: [adItem],
    });
    assert.equal(rendered.shouldRender, true);
    assert.equal(rendered.renderMode, 'custom');

    // Global Master Switch OFF immediately collapses slot
    const settingsOff: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      adsConfig: { ...baseAds, masterEnabled: false },
    };
    const collapsed = resolvePlacementRenderState({
      placementKey: 'header_banner',
      pageGroup: 'homepage',
      device: 'desktop',
      siteSettings: settingsOff,
      adSlots: [],
      adItems: [adItem],
    });
    assert.equal(collapsed.shouldRender, false);

    // Article-level disableAllAds collapses all slots on that article
    const disabledOnArticle = resolvePlacementRenderState({
      placementKey: 'article_sidebar_top',
      pageGroup: 'article_detail',
      device: 'desktop',
      siteSettings: {
        ...DEFAULT_SITE_SETTINGS,
        adsConfig: {
          ...baseAds,
          placements: {
            ...baseAds.placements,
            article_sidebar_top: { ...baseAds.placements.article_sidebar_top, enabled: true, mode: 'placeholder' },
          },
        },
      },
      adSlots: [],
      adItems: [],
      article: {
        id: 'a1',
        slug: 'test',
        title: 'Test',
        excerpt: '',
        bodyHtml: '',
        category: 'General',
        tags: [],
        coverImage: '',
        coverCrop: 'center',
        authorName: 'Salikram',
        status: 'published',
        featured: false,
        readingTime: '1 min',
        views: 0,
        commentsEnabled: true,
        publishedAt: null,
        createdAt: '',
        updatedAt: '',
        meta: {
          adSettings: {
            mode: 'disabled',
            disableAllAds: true,
            disableAutoInArticleAds: true,
            disableSidebarAds: true,
            disableTopAds: true,
            disableBottomAds: true,
            allowManualPlacements: false,
          },
        },
      },
    });
    assert.equal(disabledOnArticle.shouldRender, false);

    // ads.txt validation
    const emptyAdsTxt = buildAdsTxt(baseAds);
    assert.equal(emptyAdsTxt.configured, false);
    const validAdsTxt = buildAdsTxt({
      ...baseAds,
      adsense: { ...baseAds.adsense, enabled: true, publisherId: 'ca-pub-1234567890123456' },
    });
    assert.equal(validAdsTxt.configured, true);
    assert.ok(validAdsTxt.content.includes('google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0'));
  });

  it('evaluates Partial vs Full Maintenance scopes without blocking Admin or allowed routes', () => {
    const partialSettings: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      maintenanceMode: true,
      maintenance: {
        ...(DEFAULT_SITE_SETTINGS.maintenance!),
        enabled: true,
        mode: 'immediate',
        scope: 'partial',
        partialPaths: ['/articles', '/gallery'],
        status: 'Maintenance Active',
      },
    };

    assert.equal(evaluateMaintenanceForPath(partialSettings, '/articles').activeForPath, true);
    assert.equal(evaluateMaintenanceForPath(partialSettings, '/articles/my-post').activeForPath, true);
    assert.equal(evaluateMaintenanceForPath(partialSettings, '/gallery').activeForPath, true);
    assert.equal(evaluateMaintenanceForPath(partialSettings, '/').activeForPath, false);
    assert.equal(evaluateMaintenanceForPath(partialSettings, '/videos').activeForPath, false);
    assert.equal(evaluateMaintenanceForPath(partialSettings, '/admin').activeForPath, false);
    assert.equal(evaluateMaintenanceForPath(partialSettings, '/__preview/admin').activeForPath, false);
  });
});

describe('Phase 2 Worker API, Workflow Isolation, Working Draft & Ads.txt Integration', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sharedJwk = {
    ...(publicKey.export({ format: 'jwk' }) as Record<string, unknown>),
    kid: 'p2-shared-key',
    use: 'sig',
    alg: 'RS256',
  };
  const sharedTeamDomain = 'iamsalikram.cloudflareaccess.com';
  const sharedAudience = 'aud-phase2-unit';

  let tmpDbPath: string;
  let db: DatabaseSync;
  let env: WorkerEnv;
  let ownerJwt: string;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    tmpDbPath = path.resolve(process.cwd(), `data/unit-phase2-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.db`);
    fs.mkdirSync(path.dirname(tmpDbPath), { recursive: true });
    db = new DatabaseSync(tmpDbPath);
    applyProductionMigrations(db);
    const d1 = createSqliteD1Wrapper(db);
    const r2 = createMemoryR2();

    const nowSec = Math.floor(Date.now() / 1000);
    ownerJwt = signTestJwt(
      {
        iss: `https://${sharedTeamDomain}`,
        aud: [sharedAudience],
        exp: nowSec + 600,
        iat: nowSec - 10,
        email: 'iamsalikram2057@gmail.com',
        sub: 'sub-owner',
      },
      privateKey,
      'p2-shared-key'
    );

    originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (target.includes('/cdn-cgi/access/certs')) {
        return new Response(JSON.stringify({ keys: [sharedJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(input, init);
    }) as typeof globalThis.fetch;

    env = {
      DB: d1,
      MEDIA_BUCKET: r2,
      SITE_DOMAIN: 'salikramtimalsina.com.np',
      ADMIN_DOMAIN: 'admin.salikramtimalsina.com.np',
      MEDIA_DOMAIN: 'media.salikramtimalsina.com.np',
      CF_ACCESS_TEAM_DOMAIN: sharedTeamDomain,
      CF_ACCESS_AUDIENCE: sharedAudience,
      ASSETS: {
        fetch: async () => new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
      },
    };
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    db.close();
    for (const suf of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${tmpDbPath}${suf}`)) fs.unlinkSync(`${tmpDbPath}${suf}`);
    }
  });

  function adminReq(urlPath: string, method = 'GET', body?: unknown): Request {
    return new Request(`https://admin.salikramtimalsina.com.np${urlPath}`, {
      method,
      headers: {
        'Cf-Access-Jwt-Assertion': ownerJwt,
        Origin: 'https://admin.salikramtimalsina.com.np',
        'X-Requested-With': 'XMLHttpRequest',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  it('hides draft/scheduled/pending_review articles on public routes & isolates published live HTML during working-draft autosave', async () => {
    // Seed a published article and a draft article via Admin API
    const pubSave = await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-live-1',
        slug: 'live-essay',
        title: 'Live Essay',
        excerpt: 'Published excerpt',
        bodyHtml: '<p>Original published body content.</p>',
        category: 'Lifestyle',
        status: 'published',
      }),
      env
    );
    assert.equal(pubSave.status, 200);

    const draftSave = await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-draft-1',
        slug: 'hidden-draft',
        title: 'Hidden Draft',
        excerpt: 'Private excerpt',
        bodyHtml: '<p>Secret draft content.</p>',
        category: 'Lifestyle',
        status: 'draft',
        workflowState: 'pending_review',
      }),
      env
    );
    assert.equal(draftSave.status, 200);

    // Public bootstrap & detail endpoint must exclude draft and show published
    const bootRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/api/public/bootstrap'), env);
    assert.equal(bootRes.status, 200);
    const bootJson = (await bootRes.json()) as { articles: ArticleRecord[] };
    assert.ok(bootJson.articles.some((a) => a.slug === 'live-essay'));
    assert.ok(!bootJson.articles.some((a) => a.slug === 'hidden-draft'));

    const missingDraft = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/hidden-draft'),
      env
    );
    assert.equal(missingDraft.status, 404);

    // Working-draft autosave on published article preserves live published bodyHtml
    const autoRes = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-live-1/autosave', 'POST', {
        title: 'Live Essay (Unsaved WIP)',
        bodyHtml: '<p>Edited working draft only — not live yet.</p>',
      }),
      env
    );
    assert.equal(autoRes.status, 200);
    const autoJson = (await autoRes.json()) as { livePreserved: boolean; revision: { id: string } };
    assert.equal(autoJson.livePreserved, true);

    const liveCheck = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/live-essay'),
      env
    );
    assert.equal(liveCheck.status, 200);
    const liveData = (await liveCheck.json()) as { article: ArticleRecord };
    assert.ok(liveData.article.bodyHtml.includes('Original published body content.'));
    assert.ok(!liveData.article.bodyHtml.includes('Edited working draft only'));

    // Admin private preview receives the working draft HTML
    const previewRes = await handleWorkerRequest(adminReq('/api/admin/articles/art-live-1/preview'), env);
    assert.equal(previewRes.status, 200);
    const previewData = (await previewRes.json()) as { renderedHtml: string };
    assert.ok(previewData.renderedHtml.includes('Edited working draft only'));
  });

  it('isolates Template Editor draft vs publish, persists Admin UI preferences, and serves /ads.txt', async () => {
    // Template draft should not alter live published templateDesign until published
    const tplGet1 = await handleWorkerRequest(adminReq('/api/admin/template'), env);
    assert.equal(tplGet1.status, 200);
    const tplData1 = (await tplGet1.json()) as { publishedDesign: ReturnType<typeof getDefaultTemplateDesign> };

    const nextDraft = {
      ...tplData1.publishedDesign,
      colors: { ...tplData1.publishedDesign.colors, primaryBlue: '#0F4C81' },
    };
    const putDraft = await handleWorkerRequest(adminReq('/api/admin/template/draft', 'PUT', { draftDesign: nextDraft }), env);
    assert.equal(putDraft.status, 200);

    const bootBeforePublish = await (
      await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/api/public/bootstrap'), env)
    ).json() as { settings: SiteSettings };
    assert.notEqual(bootBeforePublish.settings.primaryColor, '#0F4C81');

    const pubTpl = await handleWorkerRequest(
      adminReq('/api/admin/template/publish', 'POST', { note: 'Updated primary tone', draftDesign: nextDraft }),
      env
    );
    assert.equal(pubTpl.status, 200);

    const bootAfterPublish = await (
      await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/api/public/bootstrap'), env)
    ).json() as { settings: SiteSettings };
    assert.equal(bootAfterPublish.settings.primaryColor, '#0F4C81');

    // Admin preferences round-trip
    const putPref = await handleWorkerRequest(
      adminReq('/api/admin/preferences', 'PUT', {
        sidebarCollapsed: true,
        articlesViewMode: 'grid',
        activeDashboardTab: 'content-summary',
      }),
      env
    );
    assert.equal(putPref.status, 200);
    const getPref = await (await handleWorkerRequest(adminReq('/api/admin/preferences'), env)).json() as {
      sidebarCollapsed: boolean;
      articlesViewMode: string;
      activeDashboardTab: string;
    };
    assert.equal(getPref.sidebarCollapsed, true);
    assert.equal(getPref.articlesViewMode, 'grid');
    assert.equal(getPref.activeDashboardTab, 'content-summary');

    // Ads config & /ads.txt integration
    const adsTxtBefore = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/ads.txt'), env);
    assert.equal(adsTxtBefore.status, 404);

    const adsCfgPut = await handleWorkerRequest(
      adminReq('/api/admin/ads/config', 'PUT', {
        adsense: {
          enabled: true,
          publisherId: 'ca-pub-9876543210987654',
          autoAdsEnabled: false,
          adsTxtCustomLines: '',
          disableInAdminAndPreview: true,
        },
      }),
      env
    );
    assert.equal(adsCfgPut.status, 200);

    const adsTxtAfter = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/ads.txt'), env);
    assert.equal(adsTxtAfter.status, 200);
    assert.ok((await adsTxtAfter.text()).includes('google.com, pub-9876543210987654, DIRECT, f08c47fec0942fa0'));

    // Overview dashboard honest metrics & content summary
    const ovRes = await handleWorkerRequest(adminReq('/api/admin/overview'), env);
    assert.equal(ovRes.status, 200);
    const ovJson = (await ovRes.json()) as {
      kpis: { totalArticles: number };
      contentSummary: Array<{ id: string }>;
      earnings: { rpm: string };
    };
    assert.equal(ovJson.kpis.totalArticles, 0);
    assert.ok(Array.isArray(ovJson.contentSummary) && ovJson.contentSummary.length > 0);
  });
});
