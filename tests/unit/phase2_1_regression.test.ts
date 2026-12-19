import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync, sign as nodeSign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { D1DatabaseLike, D1PreparedStatementLike } from '../../src/server/db/d1Adapter';
import { handleWorkerRequest, type R2BucketLike, type WorkerEnv } from '../../src/server/workerApp';
import { getDefaultAdvertisementSettings, resolvePlacementRenderState } from '../../src/shared/adsLogic';
import { buildContentSummaryRows } from '../../src/shared/cmsLogic';
import { DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults';
import {
  buildArticleRenderSegments,
  sanitizePageContent,
  sanitizeRichArticleHtml,
} from '../../src/shared/htmlSanitizer';
import {
  evaluateMaintenanceForPath,
  evaluateMaintenanceState,
  getDefaultMaintenanceConfig,
} from '../../src/shared/maintenance';
import type {
  AdItemRecord,
  ArticleRecord,
  ArticleRevisionRecord,
  NewsletterCampaignRecord,
  PageRecord,
  SiteSettings,
} from '../../src/shared/types';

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

describe('Phase 2.1 Regression Suite (14 End-to-End & Pure Checks)', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sharedJwk = {
    ...(publicKey.export({ format: 'jwk' }) as Record<string, unknown>),
    kid: 'p21-shared-key',
    use: 'sig',
    alg: 'RS256',
  };
  const sharedTeamDomain = 'iamsalikram.cloudflareaccess.com';
  const sharedAudience = 'aud-phase2-1-unit';

  let tmpDbPath: string;
  let db: DatabaseSync;
  let env: WorkerEnv;
  let ownerJwt: string;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    tmpDbPath = path.resolve(process.cwd(), `data/unit-phase21-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.db`);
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
      'p21-shared-key'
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
        fetch: async () => new Response('<html><head></head><body><div id="root"></div></body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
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

  // 1. Lockfile parity
  it('1. keeps package-lock.json in sync with every dependency in package.json including Tiptap extensions', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const lock = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package-lock.json'), 'utf8')) as {
      packages?: Record<string, { dependencies?: Record<string, string> }>;
    };
    const rootEntry = lock.packages?.[''];
    assert.ok(rootEntry, 'package-lock.json must contain root package entry');
    const tiptapDeps = Object.keys(pkg.dependencies).filter((k) => k.startsWith('@tiptap/'));
    assert.ok(tiptapDeps.length >= 10, 'Expected Tiptap dependencies in package.json');
    for (const dep of tiptapDeps) {
      assert.ok(rootEntry.dependencies?.[dep], `Root lockfile missing ${dep}`);
      assert.ok(lock.packages?.[`node_modules/${dep}`], `Lockfile missing installed node_modules/${dep} record`);
    }
  });

  // 2. Published article working draft preserves live URL
  it('2. saves manual/autosaved working draft on published article without altering live /api/public/articles/:slug', async () => {
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-pub-1',
        slug: 'himalayan-focus',
        title: 'Himalayan Focus',
        excerpt: 'Live summary',
        bodyHtml: '<p>Live production body paragraph.</p>',
        category: 'Lifestyle',
        status: 'published',
      }),
      env
    );

    const draftRes = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-pub-1/autosave', 'POST', {
        manual: true,
        title: 'Himalayan Focus — Unpublished Revision',
        excerpt: 'Draft excerpt change',
        bodyHtml: '<p>Edited working draft body not live yet.</p>',
        category: 'Productivity',
      }),
      env
    );
    assert.equal(draftRes.status, 200);
    const draftJson = (await draftRes.json()) as { ok: boolean; livePreserved: boolean; revision: ArticleRevisionRecord };
    assert.equal(draftJson.livePreserved, true);
    assert.ok(draftJson.revision.note?.includes('Working draft saved'));

    const pubRes = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/himalayan-focus'),
      env
    );
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as { article: ArticleRecord };
    assert.equal(pubJson.article.title, 'Himalayan Focus');
    assert.equal(pubJson.article.status, 'published');
    assert.ok(pubJson.article.bodyHtml.includes('Live production body paragraph.'));
    assert.ok(!pubJson.article.bodyHtml.includes('Edited working draft body'));
  });

  // 3. Guard against accidental downgrade of published article via saveArticle
  it('3. blocks accidental downgrade of a published article to draft or scheduled without explicit confirmUnpublish', async () => {
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-guard-1',
        slug: 'guarded-article',
        title: 'Guarded Live Article',
        excerpt: 'Live excerpt',
        bodyHtml: '<p>Must stay published.</p>',
        category: 'General',
        status: 'published',
      }),
      env
    );

    const downgradeDraft = await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-guard-1',
        slug: 'guarded-article',
        title: 'Guarded Live Article',
        excerpt: 'Live excerpt',
        bodyHtml: '<p>Must stay published.</p>',
        category: 'General',
        status: 'draft',
      }),
      env
    );
    assert.equal(downgradeDraft.status, 409);

    const downgradeScheduled = await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-guard-1',
        slug: 'guarded-article',
        title: 'Guarded Live Article',
        excerpt: 'Live excerpt',
        bodyHtml: '<p>Must stay published.</p>',
        category: 'General',
        status: 'scheduled',
        scheduledAt: '2026-12-30T10:00:00+05:45',
      }),
      env
    );
    assert.equal(downgradeScheduled.status, 409);

    const stillLive = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/guarded-article'),
      env
    );
    assert.equal(stillLive.status, 200);
  });

  // 4. Explicit unpublish endpoint requires confirmation & removes from public site
  it('4. unpublishes live article only with explicit confirmation and removes it from public routes', async () => {
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-unpub-1',
        slug: 'unpublish-me',
        title: 'Temporary Live Article',
        excerpt: 'Live',
        bodyHtml: '<p>Visible initially.</p>',
        category: 'General',
        status: 'published',
      }),
      env
    );

    const unconfirmed = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-unpub-1/unpublish', 'POST', { confirm: false }),
      env
    );
    assert.equal(unconfirmed.status, 400);

    const confirmed = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-unpub-1/unpublish', 'POST', { confirm: true }),
      env
    );
    assert.equal(confirmed.status, 200);
    const confirmedJson = (await confirmed.json()) as { article: ArticleRecord };
    assert.equal(confirmedJson.article.status, 'draft');

    const publicAfter = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/unpublish-me'),
      env
    );
    assert.equal(publicAfter.status, 404);
  });

  // 5. Discard working draft leaves live article clean and intact
  it('5. discards working draft cleanly while keeping the live published article intact', async () => {
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-disc-1',
        slug: 'discard-test',
        title: 'Original Live Title',
        excerpt: 'Live',
        bodyHtml: '<p>Original live body.</p>',
        category: 'Lifestyle',
        status: 'published',
      }),
      env
    );

    await handleWorkerRequest(
      adminReq('/api/admin/articles/art-disc-1/autosave', 'POST', {
        manual: true,
        title: 'Draft Title To Discard',
        bodyHtml: '<p>Draft body to discard.</p>',
      }),
      env
    );

    const delRes = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-disc-1/working-draft', 'DELETE'),
      env
    );
    assert.equal(delRes.status, 200);

    const revRes = await handleWorkerRequest(adminReq('/api/admin/articles/art-disc-1/revisions'), env);
    assert.equal(revRes.status, 200);
    const revList = (await revRes.json()) as ArticleRevisionRecord[];
    assert.equal(revList.some((r) => r.kind === 'working_draft'), false);

    const pubRes = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/discard-test'),
      env
    );
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as { article: ArticleRecord };
    assert.equal(pubJson.article.title, 'Original Live Title');
  });

  // 6. Single authoritative revision created per save (no duplicates)
  it('6. creates exactly one revision snapshot per article save with optional revisionNote', async () => {
    const createRes = await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-rev-1',
        slug: 'revision-dedup',
        title: 'Revision Dedup v1',
        excerpt: 'v1',
        bodyHtml: '<p>Version 1 content.</p>',
        category: 'Lifestyle',
        status: 'published',
        revisionNote: 'Initial publish',
      }),
      env
    );
    assert.equal(createRes.status, 200);

    let revList = (await (await handleWorkerRequest(adminReq('/api/admin/articles/art-rev-1/revisions'), env)).json()) as ArticleRevisionRecord[];
    const initialPublishedRevs = revList.filter((r) => r.kind !== 'working_draft');
    assert.equal(initialPublishedRevs.length, 1);
    assert.equal(initialPublishedRevs[0].note, 'Initial publish');

    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-rev-1',
        slug: 'revision-dedup',
        title: 'Revision Dedup v2',
        excerpt: 'v2',
        bodyHtml: '<p>Version 2 content.</p>',
        category: 'Lifestyle',
        status: 'published',
        revisionNote: 'Second edit',
      }),
      env
    );

    revList = (await (await handleWorkerRequest(adminReq('/api/admin/articles/art-rev-1/revisions'), env)).json()) as ArticleRevisionRecord[];
    const afterSecondRevs = revList.filter((r) => r.kind !== 'working_draft');
    assert.equal(afterSecondRevs.length, 2);
  });

  // 7. Publishing working draft changes updates live public article & clears working draft
  it('7. publishing changes from a working draft updates live article and clears stale working drafts', async () => {
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-pubwd-1',
        slug: 'promote-draft',
        title: 'Before Update',
        excerpt: 'Before',
        bodyHtml: '<p>Before text.</p>',
        category: 'Technology',
        status: 'published',
      }),
      env
    );

    await handleWorkerRequest(
      adminReq('/api/admin/articles/art-pubwd-1/autosave', 'POST', {
        manual: true,
        title: 'After Promoted Update',
        bodyHtml: '<p>Newly promoted live text.</p>',
      }),
      env
    );

    const updateLiveRes = await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-pubwd-1',
        slug: 'promote-draft',
        title: 'After Promoted Update',
        excerpt: 'After',
        bodyHtml: '<p>Newly promoted live text.</p>',
        category: 'Technology',
        status: 'published',
      }),
      env
    );
    assert.equal(updateLiveRes.status, 200);

    const revList = (await (await handleWorkerRequest(adminReq('/api/admin/articles/art-pubwd-1/revisions'), env)).json()) as ArticleRevisionRecord[];
    assert.equal(revList.some((r) => r.kind === 'working_draft'), false);

    const pubRes = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/articles/promote-draft'),
      env
    );
    const pubJson = (await pubRes.json()) as { article: ArticleRecord };
    assert.equal(pubJson.article.title, 'After Promoted Update');
    assert.ok(pubJson.article.bodyHtml.includes('Newly promoted live text.'));
  });

  // 8. Restoring a revision onto a published article respects applyToLive flag
  it('8. loads restored revision into working_draft when applyToLive=false on published article and promotes when applyToLive=true', async () => {
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-restore-1',
        slug: 'restore-check',
        title: 'Revision One Title',
        excerpt: 'r1',
        bodyHtml: '<p>Revision one body.</p>',
        category: 'Lifestyle',
        status: 'published',
      }),
      env
    );
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-restore-1',
        slug: 'restore-check',
        title: 'Revision Two Title',
        excerpt: 'r2',
        bodyHtml: '<p>Revision two live body.</p>',
        category: 'Lifestyle',
        status: 'published',
      }),
      env
    );

    const revList = (await (await handleWorkerRequest(adminReq('/api/admin/articles/art-restore-1/revisions'), env)).json()) as ArticleRevisionRecord[];
    const revOne = revList.find((r) => r.title === 'Revision One Title');
    assert.ok(revOne, 'Expected revision one snapshot');

    // Restore as working draft only
    const resDraftRestore = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-restore-1/restore-revision', 'POST', {
        revisionId: revOne.id,
        applyToLive: false,
      }),
      env
    );
    assert.equal(resDraftRestore.status, 200);
    const liveStillTwo = (await (
      await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/api/public/articles/restore-check'), env)
    ).json()) as { article: ArticleRecord };
    assert.equal(liveStillTwo.article.title, 'Revision Two Title');

    // Now restore directly to live
    const resLiveRestore = await handleWorkerRequest(
      adminReq('/api/admin/articles/art-restore-1/restore-revision', 'POST', {
        revisionId: revOne.id,
        applyToLive: true,
      }),
      env
    );
    assert.equal(resLiveRestore.status, 200);
    const liveNowOne = (await (
      await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/api/public/articles/restore-check'), env)
    ).json()) as { article: ArticleRecord };
    assert.equal(liveNowOne.article.title, 'Revision One Title');
  });

  // 9. Honest Content Inventory counts and diagnostics
  it('9. builds accurate Content Inventory counts and diagnostics without fabricating counts', () => {
    const summary = buildContentSummaryRows({
      articles: [
        {
          id: 'a1', slug: 's1', title: 'Hidden Pub', excerpt: '', bodyHtml: '<p>x</p>', category: 'General',
          tags: [], coverImage: '', coverCrop: 'center', authorName: 'Salikram', status: 'published',
          featured: false, readingTime: '1 min', views: 0, commentsEnabled: true, publishedAt: null,
          createdAt: '', updatedAt: '', meta: { showOnHomepage: false },
        },
        {
          id: 'a2', slug: 's2', title: 'Arch', excerpt: '', bodyHtml: '<p>x</p>', category: 'General',
          tags: [], coverImage: '', coverCrop: 'center', authorName: 'Salikram', status: 'archived',
          featured: false, readingTime: '1 min', views: 0, commentsEnabled: true, publishedAt: null,
          createdAt: '', updatedAt: '',
        },
      ],
      pages: [],
      videos: [
        {
          id: 'v1', slug: 'v1', title: 'Draft Vid', description: '', category: 'Travel', duration: '2:00',
          thumbnailUrl: '', sourceType: 'youtube', sourceUrl: 'https://youtube.com', views: 0,
          status: 'draft', sortOrder: 1, publishedAt: '', createdAt: '',
        },
      ],
      albums: [],
      documents: [],
      announcements: [
        { id: 'an1', label: 'Note', text: 'Paused', href: '/', pinned: false, priority: 1, active: false, createdAt: '' },
      ],
      comments: [],
      messages: [],
      subscribers: [],
      adItems: [],
      adSlots: [],
    });

    const artRow = summary.find((r) => r.moduleKey === 'articles');
    assert.equal(artRow?.total, 2);
    assert.equal(artRow?.published, 1);
    assert.equal(artRow?.archived, 1);
    assert.equal(artRow?.homepageEligible, 0);
    assert.equal(artRow?.diagnosticStatus, 'excluded_homepage');

    const pageRow = summary.find((r) => r.moduleKey === 'pages');
    assert.equal(pageRow?.total, 0);
    assert.equal(pageRow?.diagnosticStatus, 'empty');

    const vidRow = summary.find((r) => r.moduleKey === 'videos');
    assert.equal(vidRow?.draft, 1);
    assert.equal(vidRow?.diagnosticStatus, 'unpublished');

    const annRow = summary.find((r) => r.moduleKey === 'announcements');
    assert.equal(annRow?.disabled, 1);
    assert.equal(annRow?.diagnosticStatus, 'hidden');
  });

  // 10. Unified Tiptap HTML sanitization & persistence on Pages
  it('10. sanitizes and persists visual Tiptap HTML across About/Legal/Custom CMS pages', async () => {
    const cleanPayload = sanitizePageContent({
      heading: 'About Me',
      intro: '<h2>Hello</h2><p>I am Salikram.</p><script>alert("xss")</script>',
      sections: [{ id: 's1', title: 'Data', body: '<p onclick="hack()">Safe policy paragraph</p>' }],
    });
    assert.ok(String(cleanPayload.intro).includes('<h2>Hello</h2>'));
    assert.ok(!String(cleanPayload.intro).includes('<script'));
    assert.ok(!JSON.stringify(cleanPayload).includes('onclick'));

    const saveRes = await handleWorkerRequest(
      adminReq('/api/admin/pages', 'POST', {
        id: 'page-about-test',
        slug: 'custom-guide',
        title: 'Custom Guide',
        template: 'custom',
        status: 'published',
        content: {
          bodyHtml: '<h2>Guide Title</h2><ul><li>Step 1</li></ul><img src="javascript:alert(1)" />',
        },
        seoTitle: 'Custom Guide',
        seoDescription: 'Test',
        showInSitemap: true,
      }),
      env
    );
    assert.equal(saveRes.status, 200);
    const savedPage = (await saveRes.json()) as PageRecord;
    const bodyHtml = String((savedPage.content as Record<string, unknown>).bodyHtml || '');
    assert.ok(bodyHtml.includes('<h2>Guide Title</h2>'));
    assert.ok(!bodyHtml.includes('javascript:'));
  });

  // 11. Unified Tiptap HTML sanitization & persistence on Newsletter campaigns
  it('11. preserves sanitized rich Tiptap formatting in Newsletter campaigns while stripping dangerous markup', async () => {
    const saveRes = await handleWorkerRequest(
      adminReq('/api/admin/newsletter/campaigns', 'POST', {
        subject: 'Winter Update',
        groupName: 'general',
        bodyHtml: '<h2>Highlights</h2><p>Read the <strong>new essays</strong>.</p><script>evil()</script>',
        status: 'draft',
        recipientCount: 0,
      }),
      env
    );
    assert.equal(saveRes.status, 200);
    const saved = (await saveRes.json()) as NewsletterCampaignRecord;
    assert.ok(saved.bodyHtml.includes('<h2>Highlights</h2>'));
    assert.ok(saved.bodyHtml.includes('<strong>new essays</strong>'));
    assert.ok(!saved.bodyHtml.includes('<script'));
    assert.ok(sanitizeRichArticleHtml('<ul><li>Bullet</li></ul>').includes('<ul><li>Bullet</li></ul>'));
  });

  // 12. Ad Master Switch OFF & per-article disableAllAds completely collapse ads
  it('12. enforces Master Ad switch OFF and per-article disableAllAds across placements and inline ads', () => {
    const cfg = getDefaultAdvertisementSettings();
    cfg.placements.header_banner.enabled = true;
    cfg.placements.article_manual_inline.enabled = true;
    cfg.autoInArticle.enabled = true;
    cfg.autoInArticle.minWordCount = 50;

    const adItem: AdItemRecord = {
      id: 'ad-master-test',
      name: 'Sponsor',
      advertiserName: 'Sponsor',
      adType: 'custom_banner',
      slotKey: 'header_banner',
      placements: ['header_banner', 'article_manual_inline'],
      imageUrl: '/assets/extracted/featured_article.png',
      linkUrl: 'https://example.com',
      openNewTab: true,
      sponsoredRel: true,
      responsive: true,
      alignment: 'center',
      deviceTargets: ['desktop', 'mobile'],
      pageTargets: ['homepage', 'article_detail'],
      categoryTargets: [],
      priority: 10,
      weight: 1,
      status: 'active',
      impressions: 0,
      clicks: 0,
      createdAt: '',
      updatedAt: '',
    };

    const masterOff: SiteSettings = { ...DEFAULT_SITE_SETTINGS, adsConfig: { ...cfg, masterEnabled: false } };
    const headerRes = resolvePlacementRenderState({
      placementKey: 'header_banner',
      pageGroup: 'homepage',
      device: 'desktop',
      siteSettings: masterOff,
      adSlots: [],
      adItems: [adItem],
    });
    assert.equal(headerRes.shouldRender, false);

    const para = '<p>' + 'Consistent daily writing helps readers think clearly over many years. '.repeat(5) + '</p>';
    const segmentsOff = buildArticleRenderSegments(
      `${para}<div data-cms-ad="true" data-ad-id="ad-master-test"></div>${para}`,
      {
        allowManualAds: false,
        allowAutoAds: false,
        autoSettings: cfg.autoInArticle,
        articleWords: 300,
      }
    );
    assert.equal(segmentsOff.filter((s) => s.kind === 'ad').length, 0);
  });

  // 13. Maintenance partial scope: SSR 503 on selected routes, bootstrap intact for client SPA, admin never locked out
  it('13. handles Partial Maintenance across SSR 503, public SPA bootstrap, and Admin Console access', async () => {
    const partialMaint = {
      ...getDefaultMaintenanceConfig('info@salikramtimalsina.com.np'),
      enabled: true,
      mode: 'immediate' as const,
      scope: 'partial' as const,
      partialPaths: ['/articles', '/gallery'],
      status: 'Maintenance Active' as const,
    };
    const actRes = await handleWorkerRequest(
      adminReq('/api/admin/maintenance/activate', 'POST', partialMaint),
      env
    );
    assert.equal(actRes.status, 200);

    // Selected maintenance route returns 503 + Retry-After on SSR page fetch
    const maintHtmlRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/articles'), env);
    assert.equal(maintHtmlRes.status, 503);
    assert.ok(maintHtmlRes.headers.get('Retry-After'));

    // Excluded route stays 200
    const liveHtmlRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/videos'), env);
    assert.equal(liveHtmlRes.status, 200);

    // Public bootstrap keeps content lists intact during partial maintenance so SPA navigation to /videos works
    await handleWorkerRequest(
      adminReq('/api/admin/articles', 'POST', {
        id: 'art-partial-1',
        slug: 'partial-test',
        title: 'Partial Scope Check',
        excerpt: 'Test',
        bodyHtml: '<p>Test</p>',
        category: 'General',
        status: 'published',
      }),
      env
    );
    const bootRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/api/public/bootstrap'), env);
    assert.equal(bootRes.status, 200);
    const bootJson = (await bootRes.json()) as { articles: ArticleRecord[]; settings: SiteSettings };
    assert.equal(bootJson.articles.length, 1);
    assert.equal(evaluateMaintenanceForPath(bootJson.settings, '/').activeForPath, false);
    assert.equal(evaluateMaintenanceForPath(bootJson.settings, '/articles').activeForPath, true);

    // Admin Console API remains reachable
    const adminOvRes = await handleWorkerRequest(adminReq('/api/admin/overview'), env);
    assert.equal(adminOvRes.status, 200);
  });

  // 14. Scheduled maintenance transitions & auto-complete in Asia/Kathmandu window
  it('14. transitions NPT scheduled maintenance cleanly to Maintenance Completed after end time passes', () => {
    const cfg = getDefaultMaintenanceConfig('info@salikramtimalsina.com.np');
    const settings: SiteSettings = {
      ...DEFAULT_SITE_SETTINGS,
      maintenanceMode: false,
      maintenance: {
        ...cfg,
        enabled: true,
        mode: 'scheduled',
        status: 'Maintenance Scheduled',
        startsAtIso: '2026-12-20T04:15:00.000Z', // 10:00 NPT
        endsAtIso: '2026-12-20T05:15:00.000Z',   // 11:00 NPT
        autoRestore: true,
      },
    };

    const during = evaluateMaintenanceState(settings, Date.parse('2026-12-20T04:45:00.000Z'));
    assert.equal(during.maintenanceMode, true);
    assert.equal(during.config.status, 'Maintenance Active');

    const after = evaluateMaintenanceState(
      { ...settings, maintenanceMode: during.maintenanceMode, maintenance: during.config },
      Date.parse('2026-12-20T05:20:00.000Z')
    );
    assert.equal(after.maintenanceMode, false);
    assert.equal(after.config.enabled, false);
    assert.equal(after.config.status, 'Maintenance Completed');
    assert.equal(after.changed, true);
  });
});
