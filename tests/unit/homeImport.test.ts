import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync, sign as nodeSign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { D1CmsAdapter, type D1DatabaseLike, type D1PreparedStatementLike } from '../../src/server/db/d1Adapter';
import {
  approveScheduledSampleContent,
  cancelHomeTemplateImportStep,
  getOriginalTemplateLivePreview,
  inspectHomeImportRollback,
  previewHomeTemplateImport,
  publishImportedHomeAndContent,
  rollbackHomeTemplateImport,
  startHomeTemplateImport,
  stepHomeImportRollback,
  stepHomeTemplateImport,
  validateHomeTemplate,
} from '../../src/server/homeImportService';
import { handleWorkerRequest, type R2BucketLike, type WorkerEnv } from '../../src/server/workerApp';
import { DEFAULT_HOME_LAYOUT } from '../../src/shared/defaults';
import {
  ALL_IMPORT_SECTION_KEYS,
  DEFAULT_MISSING_CONTENT_KEYS,
  ORIGINAL_TEMPLATE_ID,
} from '../../src/shared/homeImport';
import { computePairedGridLayout, diffHomeDraftVsLive, getBlockVisibilityClasses } from '../../src/shared/homeLayout';
import type { ArticleRecord } from '../../src/shared/types';

interface QueryBudgetTracker {
  count: number;
  maxLimit: number;
  failOnNextWrite: boolean;
  queries: string[];
  reset: (maxLimit?: number) => void;
}

function createSqliteD1Wrapper(
  db: DatabaseSync,
  maxQueriesPerRequest = 50
): { d1: D1DatabaseLike; tracker: QueryBudgetTracker } {
  const tracker: QueryBudgetTracker = {
    count: 0,
    maxLimit: maxQueriesPerRequest,
    failOnNextWrite: false,
    queries: [],
    reset(nextMax = maxQueriesPerRequest) {
      tracker.count = 0;
      tracker.maxLimit = nextMax;
      tracker.failOnNextWrite = false;
      tracker.queries = [];
    },
  };

  function recordQuery(sql: string, isWrite: boolean) {
    if (isWrite && tracker.failOnNextWrite) {
      tracker.failOnNextWrite = false;
      throw new Error('Simulated transient D1 write failure mid-stage');
    }
    tracker.count += 1;
    tracker.queries.push(sql.trim().split(/\s+/).slice(0, 4).join(' '));
    if (tracker.count > tracker.maxLimit) {
      throw new Error(
        `Cloudflare D1 Free Plan query limit exceeded: ${tracker.count} queries executed (limit ${tracker.maxLimit})`
      );
    }
  }

  function makeStmt(sql: string, bound: unknown[] = []): D1PreparedStatementLike {
    const isWrite = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)/i.test(sql);
    return {
      bind(...values: unknown[]) {
        return makeStmt(sql, values);
      },
      async first<T = Record<string, unknown>>() {
        recordQuery(sql, isWrite);
        const row = db.prepare(sql).get(...(bound as never[])) as T | undefined;
        return row ?? null;
      },
      async all<T = Record<string, unknown>>() {
        recordQuery(sql, isWrite);
        const rows = db.prepare(sql).all(...(bound as never[])) as T[];
        return { results: rows };
      },
      async run() {
        recordQuery(sql, isWrite);
        const info = db.prepare(sql).run(...(bound as never[]));
        return { success: true, meta: { changes: Number(info.changes || 0) } };
      },
    };
  }

  const d1: D1DatabaseLike = {
    prepare(query: string) {
      return makeStmt(query);
    },
  };

  return { d1, tracker };
}

async function measureQueries<T>(
  tracker: QueryBudgetTracker,
  label: string,
  fn: () => Promise<T>,
  targetLimit = 35
): Promise<{ result: T; queries: number; label: string }> {
  tracker.reset(50);
  const result = await fn();
  const executed = tracker.count;
  assert.ok(
    executed <= targetLimit,
    `Expected "${label}" to stay <= ${targetLimit} D1 queries (hard limit 50), but ran ${executed}: ${tracker.queries.join(' | ')}`
  );
  return { result, queries: executed, label };
}

function createMemoryR2(): R2BucketLike {
  const store = new Map<string, { bytes: Uint8Array; contentType: string }>();
  return {
    async head(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        size: entry.bytes.byteLength,
        etag: `"${key}"`,
        httpMetadata: { contentType: entry.contentType },
      };
    },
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
          start(c) {
            c.enqueue(entry.bytes);
            c.close();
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
    const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
    db.exec(sql);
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

function createRealStaticAssetChecker(): (assetPath: string) => boolean {
  return (p: string) => fs.existsSync(path.resolve(process.cwd(), 'public', p.replace(/^\/+/, '')));
}

function createWorkerTestSetup(r2: R2BucketLike, d1: D1DatabaseLike) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }) as Record<string, unknown>;
  const kid = 'test-key-home-import';
  jwk.kid = kid;
  jwk.use = 'sig';
  jwk.alg = 'RS256';

  const teamDomain = 'iamsalikram-unit-home-import.cloudflareaccess.com';
  const audience = 'aud-home-import-test';
  const nowSec = Math.floor(Date.now() / 1000);

  const editorJwt = signTestJwt(
    {
      iss: `https://${teamDomain}`,
      aud: [audience],
      exp: nowSec + 600,
      iat: nowSec - 10,
      email: 'editor@salikramtimalsina.com.np',
      sub: 'sub-editor',
    },
    privateKey,
    kid
  );

  const ownerJwt = signTestJwt(
    {
      iss: `https://${teamDomain}`,
      aud: [audience],
      exp: nowSec + 600,
      iat: nowSec - 10,
      email: 'iamsalikram2057@gmail.com',
      sub: 'sub-owner',
    },
    privateKey,
    kid
  );

  const env: WorkerEnv = {
    DB: d1,
    MEDIA_BUCKET: r2,
    SITE_DOMAIN: 'salikramtimalsina.com.np',
    ADMIN_DOMAIN: 'admin.salikramtimalsina.com.np',
    MEDIA_DOMAIN: 'media.salikramtimalsina.com.np',
    CF_ACCESS_TEAM_DOMAIN: teamDomain,
    CF_ACCESS_AUDIENCE: audience,
    ASSETS: {
      fetch: async (req) => {
        const reqUrl = typeof req === 'string' ? req : req.url;
        const pathname = new URL(reqUrl).pathname;
        const diskPath = path.resolve(process.cwd(), 'public', pathname.replace(/^\/+/, ''));
        if (pathname !== '/' && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
          return new Response(new Uint8Array(fs.readFileSync(diskPath)), {
            status: 200,
            headers: { 'Content-Type': 'application/octet-stream' },
          });
        }
        if (pathname === '/index.html') {
          return new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
        }
        return new Response('Not found', { status: 404 });
      },
    },
  };

  return { env, jwk, teamDomain, editorJwt, ownerJwt };
}

describe('Home Manager Templates, Resumable Import, D1 Query Limits, Rollback & Security', () => {
  let tmpDbPath: string;
  let db: DatabaseSync;
  let d1: D1DatabaseLike;
  let tracker: QueryBudgetTracker;
  let r2: R2BucketLike;
  let repo: D1CmsAdapter;
  const actor = { email: 'iamsalikram2057@gmail.com', name: 'Salikram Timalsina' };

  beforeEach(() => {
    tmpDbPath = path.resolve(process.cwd(), `data/unit-home-import-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.db`);
    fs.mkdirSync(path.dirname(tmpDbPath), { recursive: true });
    db = new DatabaseSync(tmpDbPath);
    applyProductionMigrations(db);
    const wrapped = createSqliteD1Wrapper(db, 50);
    d1 = wrapped.d1;
    tracker = wrapped.tracker;
    r2 = createMemoryR2();
    repo = new D1CmsAdapter(d1);
  });

  afterEach(() => {
    db.close();
    for (const suf of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${tmpDbPath}${suf}`)) fs.unlinkSync(`${tmpDbPath}${suf}`);
    }
  });

  it('stays under Cloudflare D1 Free Plan 50-query limit (<= 35 queries per request) across full staged import, publish, and rollback', async () => {
    const queryCounts: Record<string, number> = {};

    // 1. Validate & preview
    const valRes = await measureQueries(tracker, 'validate', () =>
      validateHomeTemplate(repo, ORIGINAL_TEMPLATE_ID, {
        existingAssetChecker: createRealStaticAssetChecker(),
      })
    );
    queryCounts[valRes.label] = valRes.queries;

    const prevRes = await measureQueries(tracker, 'preview', () =>
      previewHomeTemplateImport(repo, {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'missing_only',
        selectedKeys: ALL_IMPORT_SECTION_KEYS,
        existingAssetChecker: createRealStaticAssetChecker(),
      })
    );
    queryCounts[prevRes.label] = prevRes.queries;

    // 2. Start creates persisted job + history record BEFORE touching any collection table
    const startRes = await measureQueries(tracker, 'start', () =>
      startHomeTemplateImport(
        repo,
        {
          templateId: ORIGINAL_TEMPLATE_ID,
          mode: 'missing_only',
          selectedKeys: ALL_IMPORT_SECTION_KEYS,
        },
        actor
      )
    );
    queryCounts[startRes.label] = startRes.queries;
    const jobId = startRes.result.job.id;

    // Verify job exists in history and DB collections are still empty
    tracker.reset(50);
    assert.ok(await repo.getHomeImportJob(jobId));
    assert.equal((await repo.listArticles()).length, 0);

    // 3. Step through every single stage under strict <= 35 query ceiling
    let done = false;
    let guard = 0;
    while (!done && guard < 20) {
      guard += 1;
      const stepMeasured = await measureQueries(tracker, `step_${guard}`, () =>
        stepHomeTemplateImport(repo, jobId, actor, {
          existingAssetChecker: createRealStaticAssetChecker(),
        })
      );
      queryCounts[`step:${stepMeasured.result.stageExecuted}`] = stepMeasured.queries;
      done = stepMeasured.result.done;
    }
    assert.equal(done, true);

    // 4. Publish under strict query ceiling
    const pubMeasured = await measureQueries(tracker, 'publish', () =>
      publishImportedHomeAndContent(repo, { importId: jobId }, actor)
    );
    queryCounts.publish = pubMeasured.queries;
    assert.equal(pubMeasured.result.ok, true);

    // 5. Rollback Inspect under strict query ceiling
    const inspectMeasured = await measureQueries(tracker, 'rollback_inspect', () =>
      inspectHomeImportRollback(repo, jobId)
    );
    queryCounts.rollback_inspect = inspectMeasured.queries;
    assert.equal(inspectMeasured.result.canRollbackCleanly, true);

    // 6. Chunked Rollback Step under strict query ceiling
    let rbDone = false;
    let rbGuard = 0;
    while (!rbDone && rbGuard < 15) {
      rbGuard += 1;
      const rbMeasured = await measureQueries(tracker, `rollback_step_${rbGuard}`, () =>
        stepHomeImportRollback(repo, { jobId }, actor)
      );
      queryCounts[`rollback_step_${rbGuard}`] = rbMeasured.queries;
      rbDone = rbMeasured.result.done;
    }
    assert.equal(rbDone, true);

    // Confirm max across all requests stays comfortably below D1 Free Plan 50-query limit
    const maxObserved = Math.max(...Object.values(queryCounts));
    console.log('[D1 Query Counts per Request]', JSON.stringify(queryCounts), `max=${maxObserved}`);
    assert.ok(maxObserved <= 35, `Max observed queries ${maxObserved} exceeded target 35`);
  });

  it('imports missing content idempotently, initializes stats to 0, excludes private tables, and enforces FK safety', async () => {
    const customArticle: ArticleRecord = {
      id: 'custom-user-art',
      slug: 'my-live-article',
      title: 'Live Custom Article',
      excerpt: 'Custom excerpt preserved',
      bodyHtml: '<p>Live body</p>',
      category: 'Lifestyle',
      tags: ['Live'],
      coverImage: '/assets/salikram/banners/articles.webp',
      coverCrop: 'center',
      authorName: 'Salikram Timalsina',
      status: 'published',
      featured: false,
      readingTime: '2 min read',
      publishedAt: 'Dec 16, 2026',
      views: 42,
      commentsEnabled: true,
      createdAt: '2026-12-16',
      updatedAt: '2026-12-16',
    };
    await repo.upsertArticle(customArticle);

    const start = await startHomeTemplateImport(
      repo,
      { templateId: ORIGINAL_TEMPLATE_ID, mode: 'missing_only', selectedKeys: ALL_IMPORT_SECTION_KEYS },
      actor
    );
    let finalJob = start.job;
    while (finalJob.status === 'running') {
      tracker.reset(50);
      const s = await stepHomeTemplateImport(repo, start.job.id, actor, {
        existingAssetChecker: createRealStaticAssetChecker(),
      });
      finalJob = s.job;
      if (s.done) break;
    }

    assert.equal(finalJob.status, 'applied');
    assert.ok(finalJob.safetyBackupId);

    tracker.reset(50);
    const articles = await repo.listArticles();
    assert.equal(articles.length, 10); // 1 custom + 9 template
    assert.equal(articles.find((a) => a.slug === 'my-live-article')?.title, 'Live Custom Article');
    for (const tplArt of articles.filter((a) => a.id !== 'custom-user-art')) {
      assert.equal(tplArt.views, 0);
    }

    const videos = await repo.listVideos(true);
    assert.equal(videos.length, 4);
    assert.ok(videos.every((v) => v.views === 0));

    const albums = await repo.listGalleryAlbums(true);
    assert.equal(albums.length, 3);
    assert.equal(albums.reduce((n, al) => n + (al.photos?.length || 0), 0), 9);

    const docs = await repo.listDocuments(true);
    assert.equal(docs.length, 3);
    assert.ok(docs.every((d) => d.downloads === 0));

    const adSlots = await repo.listAdSlots();
    assert.equal(adSlots.length, 7);
    assert.ok(adSlots.every((ad) => ad.impressions === 0 && ad.clicks === 0));

    // Strict exclusion of operational/private tables
    assert.equal((await repo.listUsers()).length, 1);
    assert.equal((await repo.listMessages()).length, 0);
    assert.equal((await repo.listSubscribers()).length, 0);
    assert.equal((await repo.listComments()).length, 0);

    // Idempotent re-run creates 0 duplicates
    tracker.reset(50);
    const start2 = await startHomeTemplateImport(
      repo,
      { templateId: ORIGINAL_TEMPLATE_ID, mode: 'missing_only', selectedKeys: DEFAULT_MISSING_CONTENT_KEYS },
      actor
    );
    let secondJob = start2.job;
    while (secondJob.status === 'running') {
      tracker.reset(50);
      const s = await stepHomeTemplateImport(repo, start2.job.id, actor);
      secondJob = s.job;
      if (s.done) break;
    }
    assert.equal(secondJob.createdCounts.articles || 0, 0);
    assert.equal((await repo.listArticles()).length, 10);

    // Selecting galleryPhotos without galleryAlbums skips missing parent safely with warning
    const noAlbumDb = new DatabaseSync(`${tmpDbPath}.fk.db`);
    try {
      applyProductionMigrations(noAlbumDb);
      const { d1: fkD1, tracker: fkTracker } = createSqliteD1Wrapper(noAlbumDb, 50);
      const fkRepo = new D1CmsAdapter(fkD1);
      const fkStart = await startHomeTemplateImport(
        fkRepo,
        { templateId: ORIGINAL_TEMPLATE_ID, mode: 'missing_only', selectedKeys: ['collection.galleryPhotos'] },
        actor
      );
      let fkJob = fkStart.job;
      while (fkJob.status === 'running') {
        fkTracker.reset(50);
        const s = await stepHomeTemplateImport(fkRepo, fkStart.job.id, actor);
        fkJob = s.job;
        if (s.done) break;
      }
      assert.equal(fkJob.createdCounts.galleryPhotos || 0, 0);
      assert.ok(fkJob.warnings.some((w) => w.includes('parent album')));
    } finally {
      noAlbumDb.close();
      for (const suf of ['', '-wal', '-shm']) {
        const p = `${tmpDbPath}.fk.db${suf}`;
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    }
  });

  it('preserves original publication statuses (7 published, 1 draft, 1 future scheduled), protects cron from auto-publishing sample scheduled posts, and keeps inactive/disabled flags', async () => {
    const start = await startHomeTemplateImport(
      repo,
      {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'draft_only',
        selectedKeys: ALL_IMPORT_SECTION_KEYS,
        importAsDraftOnly: true,
      },
      actor
    );

    let job = start.job;
    while (job.status === 'running') {
      tracker.reset(50);
      const s = await stepHomeTemplateImport(repo, start.job.id, actor);
      job = s.job;
      if (s.done) break;
    }
    assert.equal(job.status, 'staged_draft');

    // Staged draft_only keeps ALL 9 articles as draft, announcements inactive, ad slots disabled
    assert.equal((await repo.listArticles({ status: 'published' })).length, 0);
    assert.equal((await repo.listArticles({ status: 'draft' })).length, 9);
    assert.equal((await repo.listAnnouncements(true)).length, 0);
    assert.equal((await repo.listAdSlots()).filter((a) => a.enabled).length, 0);

    // Publish without approving sample scheduled items -> 7 published, 1 draft (art-8), 1 scheduled (art-9)
    tracker.reset(50);
    const pub = await publishImportedHomeAndContent(repo, { importId: job.id, note: 'Go live preserving statuses' }, actor);
    assert.equal(pub.ok, true);

    tracker.reset(50);
    const publishedArts = await repo.listArticles({ status: 'published' });
    const draftArts = await repo.listArticles({ status: 'draft' });
    const scheduledArts = await repo.listArticles({ status: 'scheduled' });

    assert.equal(publishedArts.length, 7);
    assert.equal(draftArts.length, 1);
    assert.equal(draftArts[0].id, 'art-8');
    assert.equal(scheduledArts.length, 1);
    assert.equal(scheduledArts[0].id, 'art-9');
    assert.equal(scheduledArts[0].scheduledAt, '2026-12-18T10:00:00+05:45');

    // Cron scheduled runner must NOT auto-publish unapproved sample scheduled item even past scheduledAt
    const cronNoApproval = await repo.publishDueScheduledItems('2026-12-20T00:00:00+05:45');
    assert.equal(cronNoApproval.articlesPublished, 0);
    assert.equal((await repo.listArticles({ status: 'scheduled' })).length, 1);

    // Explicit owner approval unlocks scheduled publishing (and optional immediate publish)
    const approval = await approveScheduledSampleContent(repo, { articleIds: ['art-9'], publishNow: false }, actor);
    assert.equal(approval.approvedCount, 1);
    const cronAfterApproval = await repo.publishDueScheduledItems('2026-12-20T00:00:00+05:45');
    assert.equal(cronAfterApproval.articlesPublished, 1);
    assert.equal((await repo.listArticles({ status: 'published' })).length, 8);
    assert.equal((await repo.listArticles({ status: 'draft' })).length, 1);
  });

  it('handles mid-import failure recovery, resume, and cancel cleanup cleanly without leaking public records', async () => {
    const start = await startHomeTemplateImport(
      repo,
      {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'missing_only',
        selectedKeys: ['collection.articles', 'collection.pages', 'collection.announcements', 'collection.adSlots'],
      },
      actor
    );

    // Step through validating, creating_backup, importing_settings, importing_articles
    for (let i = 0; i < 4; i += 1) {
      tracker.reset(50);
      await stepHomeTemplateImport(repo, start.job.id, actor);
    }

    // Mid-import check: staged articles exist as drafts, 0 publicly visible
    tracker.reset(50);
    assert.equal((await repo.listArticles({ status: 'draft' })).length, 9);
    assert.equal((await repo.listArticles({ status: 'published' })).length, 0);
    const midJob = await repo.getHomeImportJob(start.job.id);
    assert.equal(midJob?.status, 'running');

    // Inject transient D1 failure on next stage (importing_pages)
    tracker.reset(50);
    tracker.failOnNextWrite = true;
    await assert.rejects(() => stepHomeTemplateImport(repo, start.job.id, actor), /Simulated transient D1 write failure/);

    const failedJob = await repo.getHomeImportJob(start.job.id);
    assert.equal(failedJob?.status, 'failed');
    assert.ok((failedJob?.errorMessage || '').includes('Simulated transient D1 write failure'));

    // Retry & resume cleanly to completion with zero duplicate articles
    let resumedJob = failedJob!;
    while (resumedJob.status === 'failed' || resumedJob.status === 'running') {
      tracker.reset(50);
      const s = await stepHomeTemplateImport(repo, start.job.id, actor);
      resumedJob = s.job;
      if (s.done) break;
    }
    assert.equal(resumedJob.status, 'applied');
    assert.equal((await repo.listArticles({ status: 'published' })).length, 7);
    assert.equal((await repo.listArticles({ status: 'draft' })).length, 1);
    assert.equal((await repo.listArticles({ status: 'scheduled' })).length, 1);

    // Now test Cancel on a fresh job: create draft_only on empty DB and cancel mid-way
    const cancelDb = new DatabaseSync(`${tmpDbPath}.cancel.db`);
    try {
      applyProductionMigrations(cancelDb);
      const { d1: cD1, tracker: cTracker } = createSqliteD1Wrapper(cancelDb, 50);
      const cRepo = new D1CmsAdapter(cD1);
      const cStart = await startHomeTemplateImport(
        cRepo,
        {
          templateId: ORIGINAL_TEMPLATE_ID,
          mode: 'draft_only',
          selectedKeys: ['collection.articles', 'collection.pages'],
        },
        actor
      );
      for (let i = 0; i < 4; i += 1) {
        cTracker.reset(50);
        await stepHomeTemplateImport(cRepo, cStart.job.id, actor);
      }
      assert.equal((await cRepo.listArticles()).length, 9);

      let cDone = false;
      while (!cDone) {
        const cancelMeasured = await measureQueries(cTracker, 'cancel_step', () =>
          cancelHomeTemplateImportStep(cRepo, cStart.job.id, actor)
        );
        cDone = cancelMeasured.result.done;
      }
      const cancelledJob = await cRepo.getHomeImportJob(cStart.job.id);
      assert.equal(cancelledJob?.status, 'cancelled');
      assert.equal((await cRepo.listArticles()).length, 0);
      assert.equal((await cRepo.listPages(true)).length, 0);
    } finally {
      cancelDb.close();
      for (const suf of ['', '-wal', '-shm']) {
        const p = `${tmpDbPath}.cancel.db${suf}`;
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    }
  });

  it('performs non-destructive per-import rollback, detects manual edit diffs, preserves custom records & safety backups, and supports restore_pre_import override', async () => {
    // Seed pre-existing custom article AND a pre-existing backup
    await repo.upsertArticle({
      id: 'custom-pre-art',
      slug: 'pre-existing-custom-post',
      title: 'Pre-Existing Custom Post',
      excerpt: 'Must stay untouched',
      bodyHtml: '<p>Pre</p>',
      category: 'Policy',
      tags: ['Custom'],
      coverImage: '/assets/salikram/banners/articles.webp',
      coverCrop: 'center',
      authorName: 'Salikram Timalsina',
      status: 'published',
      featured: false,
      readingTime: '2 min read',
      publishedAt: 'Dec 15, 2026',
      views: 15,
      commentsEnabled: true,
      createdAt: '2026-12-15',
      updatedAt: '2026-12-15',
    });
    const preBackup = await repo.createPersistedBackup(actor.email, 'database', 'Owner manual backup before import');

    // Run full ALL_IMPORT_SECTION_KEYS import
    const start = await startHomeTemplateImport(
      repo,
      { templateId: ORIGINAL_TEMPLATE_ID, mode: 'missing_only', selectedKeys: ALL_IMPORT_SECTION_KEYS },
      actor
    );
    let impJob = start.job;
    while (impJob.status === 'running') {
      tracker.reset(50);
      const s = await stepHomeTemplateImport(repo, start.job.id, actor);
      impJob = s.job;
      if (s.done) break;
    }

    // Create a brand new unrelated article AFTER import
    await repo.upsertArticle({
      id: 'custom-post-art',
      slug: 'post-import-user-post',
      title: 'Post-Import User Article',
      excerpt: 'Created after import',
      bodyHtml: '<p>Post</p>',
      category: 'Opinion',
      tags: ['New'],
      coverImage: '/assets/salikram/banners/articles.webp',
      coverCrop: 'center',
      authorName: 'Salikram Timalsina',
      status: 'published',
      featured: false,
      readingTime: '3 min read',
      publishedAt: 'Dec 17, 2026',
      views: 0,
      commentsEnabled: true,
      createdAt: '2026-12-17',
      updatedAt: '2026-12-17',
    });

    // Manually edit imported art-1 after import
    const art1 = (await repo.listArticles()).find((a) => a.id === 'art-1')!;
    assert.ok(art1);
    await repo.upsertArticle({
      ...art1,
      title: 'Manually Edited Title After Import',
    });

    // Inspect rollback -> detects exact conflict on art-1 only (and 0 false conflicts on gallery_albums!)
    tracker.reset(50);
    const inspection = await inspectHomeImportRollback(repo, impJob.id);
    assert.equal(inspection.canRollbackCleanly, false);
    assert.equal(inspection.summary.conflictCount, 1);
    const art1Inspect = inspection.items.find((i) => i.entityType === 'articles' && i.entityId === 'art-1');
    assert.ok(art1Inspect);
    assert.equal(art1Inspect.hasConflict, true);
    assert.ok(art1Inspect.changedFields.some((f) => f.field === 'title' && f.currentValue.includes('Manually Edited')));
    const albumInspects = inspection.items.filter((i) => i.entityType === 'gallery_albums');
    assert.equal(albumInspects.length, 3);
    assert.ok(albumInspects.every((al) => !al.hasConflict));

    // Rollback with default preserve_manual -> deletes unedited imported items, preserves custom-pre-art, custom-post-art, AND edited art-1
    let rbDone = false;
    let totalPreserved = 0;
    let totalDeleted = 0;
    while (!rbDone) {
      tracker.reset(50);
      const rbStep = await stepHomeImportRollback(repo, { jobId: impJob.id }, actor);
      totalPreserved += rbStep.preservedManualCount;
      totalDeleted += rbStep.deletedCount;
      rbDone = rbStep.done;
    }

    assert.equal(totalPreserved, 1);
    assert.ok(totalDeleted >= 20);

    const remainingArticles = await repo.listArticles();
    assert.equal(remainingArticles.length, 3);
    assert.ok(remainingArticles.some((a) => a.id === 'custom-pre-art'));
    assert.ok(remainingArticles.some((a) => a.id === 'custom-post-art'));
    assert.equal(remainingArticles.find((a) => a.id === 'art-1')?.title, 'Manually Edited Title After Import');
    assert.equal((await repo.listGalleryAlbums(true)).length, 0);
    assert.equal((await repo.listVideos(true)).length, 0);
    assert.equal((await repo.listDocuments(true)).length, 0);

    // Safety backups remain intact (never deleted/overwritten by full DB restore)
    const backups = await repo.listBackups();
    assert.ok(backups.some((b) => b.id === preBackup.record.id));
    assert.ok(backups.some((b) => b.id === impJob.safetyBackupId));

    // Test restore_pre_import override on updated item conflict
    const startRestore = await startHomeTemplateImport(
      repo,
      { templateId: ORIGINAL_TEMPLATE_ID, mode: 'restore_original', selectedKeys: ['collection.articles'] },
      actor
    );
    let restoreJob = startRestore.job;
    while (restoreJob.status === 'running') {
      tracker.reset(50);
      const s = await stepHomeTemplateImport(repo, startRestore.job.id, actor);
      restoreJob = s.job;
      if (s.done) break;
    }
    const afterRestoreArt1 = (await repo.listArticles()).find((a) => a.id === 'art-1')!;
    await repo.upsertArticle({ ...afterRestoreArt1, title: 'Edited Again Before Force Rollback' });

    const inspect2 = await inspectHomeImportRollback(repo, restoreJob.id);
    const conflictArt1 = inspect2.items.find((i) => i.entityType === 'articles' && i.entityId === 'art-1')!;
    assert.equal(conflictArt1.hasConflict, true);

    tracker.reset(50);
    const forcedRb = await rollbackHomeTemplateImport(repo, restoreJob.id, actor, {
      [conflictArt1.itemId]: 'restore_pre_import',
    });
    assert.equal(forcedRb.ok, true);
    assert.equal(
      (await repo.listArticles()).find((a) => a.id === 'art-1')?.title,
      'Manually Edited Title After Import'
    );
  });

  it('accurately differentiates R2-verified assets vs static bundle files and enforces owner-only auth across all Worker import/rollback endpoints', async () => {
    const emptyR2Validation = await validateHomeTemplate(repo, ORIGINAL_TEMPLATE_ID, {
      existingAssetChecker: createRealStaticAssetChecker(),
    });
    assert.equal(emptyR2Validation.valid, true);
    assert.equal(emptyR2Validation.assetsSummary.r2VerifiedCount, 0);
    assert.ok(emptyR2Validation.assetsSummary.staticOnlyCount > 0);
    assert.ok(
      emptyR2Validation.assetsSummary.mediaAssets.every(
        (a) => a.existsInR2 === false && a.storageStatus !== 'r2_verified'
      )
    );
    assert.ok(emptyR2Validation.warnings.some((w) => w.category === 'documents'));
    assert.ok(emptyR2Validation.warnings.some((w) => w.category === 'videos'));

    // Add editor user for Worker auth test
    await repo.upsertUser({
      id: 'usr-editor-1',
      name: 'Editorial Helper',
      email: 'editor@salikramtimalsina.com.np',
      role: 'editor',
      status: 'active',
      mfaEnabled: false,
      permissions: ['articles.*', 'layout.read'],
      lastLoginAt: 'Just now',
      createdAt: '2026-12-16',
    });

    // Seed TWO files directly into R2 while leaving others in static bundle only
    await r2.put('assets/salikram/homepage/homepage-hero.webp', new Uint8Array([1, 2, 3, 4]), {
      httpMetadata: { contentType: 'image/webp' },
    });
    await r2.put('files/Life-Productivity-Guide.pdf', new Uint8Array([5, 6, 7, 8]), {
      httpMetadata: { contentType: 'application/pdf' },
    });

    const { env, jwk, teamDomain, editorJwt, ownerJwt } = createWorkerTestSetup(r2, d1);
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === `https://${teamDomain}/cdn-cgi/access/certs`) {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return origFetch(input, init);
    }) as typeof fetch;

    const ownerHeaders = {
      'Content-Type': 'application/json',
      Origin: 'https://admin.salikramtimalsina.com.np',
      'X-Requested-With': 'XMLHttpRequest',
      'Cf-Access-Jwt-Assertion': ownerJwt,
    };
    const editorHeaders = {
      ...ownerHeaders,
      'Cf-Access-Jwt-Assertion': editorJwt,
    };

    try {
      // 1. Worker /validate accurately marks only R2-present assets as r2_verified
      tracker.reset(50);
      const valHttp = await handleWorkerRequest(
        new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/validate', {
          method: 'POST',
          headers: ownerHeaders,
          body: JSON.stringify({ templateId: ORIGINAL_TEMPLATE_ID }),
        }),
        env
      );
      assert.equal(valHttp.status, 200);
      const valReport = (await valHttp.json()) as {
        assetsSummary: {
          r2VerifiedCount: number;
          staticOnlyCount: number;
          mediaAssets: Array<{ url: string; existsInR2: boolean; storageStatus: string }>;
          documentFiles: Array<{ fileUrl: string; existsInR2: boolean; storageStatus: string }>;
        };
      };
      assert.equal(valReport.assetsSummary.r2VerifiedCount, 1); // homepage-hero.webp (image asset)
      assert.ok(valReport.assetsSummary.staticOnlyCount > 0);
      assert.equal(
        valReport.assetsSummary.mediaAssets.find((a) => a.url === '/assets/salikram/homepage/homepage-hero.webp')?.storageStatus,
        'r2_verified'
      );
      assert.equal(
        valReport.assetsSummary.mediaAssets.find((a) => a.url === '/assets/salikram/banners/articles.webp')?.storageStatus,
        'static_bundle_only'
      );
      assert.equal(
        valReport.assetsSummary.documentFiles.find((d) => d.fileUrl === '/files/Life-Productivity-Guide.pdf')?.existsInR2,
        true
      );
      assert.equal(
        valReport.assetsSummary.documentFiles.find((d) => d.fileUrl === '/files/Study-Planning-Template.docx')?.existsInR2,
        false
      );

      // 2. Unauthenticated -> 401 on /start
      tracker.reset(50);
      const unauth = await handleWorkerRequest(
        new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://admin.salikramtimalsina.com.np',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ templateId: ORIGINAL_TEMPLATE_ID, mode: 'missing_only', selectedKeys: ['collection.articles'] }),
        }),
        env
      );
      assert.equal(unauth.status, 401);

      // 3. Editor (non-owner) -> 403 across /start, /step, /cancel, /publish, /approve-scheduled, /rollback/inspect, /rollback/step
      for (const ep of [
        '/api/admin/home/import/start',
        '/api/admin/home/import/step',
        '/api/admin/home/import/cancel',
        '/api/admin/home/import/publish',
        '/api/admin/home/import/approve-scheduled',
        '/api/admin/home/import/rollback/inspect',
        '/api/admin/home/import/rollback/step',
      ]) {
        tracker.reset(50);
        const forbidden = await handleWorkerRequest(
          new Request(`https://admin.salikramtimalsina.com.np${ep}`, {
            method: 'POST',
            headers: editorHeaders,
            body: JSON.stringify({
              templateId: ORIGINAL_TEMPLATE_ID,
              jobId: 'imp-dummy',
              importId: 'imp-dummy',
              articleIds: ['art-9'],
              mode: 'missing_only',
              selectedKeys: ['collection.articles'],
            }),
          }),
          env
        );
        assert.equal(forbidden.status, 403, `Expected 403 for editor on ${ep}`);
      }

      // 4. Owner full multi-request Worker flow (/start -> /step* -> /rollback/inspect -> /rollback/step) under strict 50-query cap
      const startHttp = await measureQueries(tracker, 'worker_start', () =>
        handleWorkerRequest(
          new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/start', {
            method: 'POST',
            headers: ownerHeaders,
            body: JSON.stringify({
              templateId: ORIGINAL_TEMPLATE_ID,
              mode: 'missing_only',
              selectedKeys: ['collection.articles'],
            }),
          }),
          env
        )
      );
      assert.equal(startHttp.result.status, 200);
      const startJson = (await startHttp.result.json()) as { ok: boolean; job: { id: string } };
      assert.equal(startJson.ok, true);

      let wDone = false;
      let wGuard = 0;
      while (!wDone && wGuard < 12) {
        wGuard += 1;
        const stepHttp = await measureQueries(tracker, `worker_step_${wGuard}`, () =>
          handleWorkerRequest(
            new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/step', {
              method: 'POST',
              headers: ownerHeaders,
              body: JSON.stringify({ jobId: startJson.job.id }),
            }),
            env
          )
        );
        assert.equal(stepHttp.result.status, 200);
        const sJson = (await stepHttp.result.json()) as { done: boolean };
        wDone = sJson.done;
      }
      assert.equal(wDone, true);
      assert.equal((await repo.listArticles({ status: 'published' })).length, 7);

      const inspectHttp = await measureQueries(tracker, 'worker_rb_inspect', () =>
        handleWorkerRequest(
          new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/rollback/inspect', {
            method: 'POST',
            headers: ownerHeaders,
            body: JSON.stringify({ jobId: startJson.job.id }),
          }),
          env
        )
      );
      assert.equal(inspectHttp.result.status, 200);

      const rbStepHttp = await measureQueries(tracker, 'worker_rb_step', () =>
        handleWorkerRequest(
          new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/rollback/step', {
            method: 'POST',
            headers: ownerHeaders,
            body: JSON.stringify({ jobId: startJson.job.id }),
          }),
          env
        )
      );
      assert.equal(rbStepHttp.result.status, 200);
      assert.equal((await repo.listArticles()).length, 0);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('computes paired row single-side full-width expansion and draft-vs-live diffs cleanly', () => {
    const rowBlock = DEFAULT_HOME_LAYOUT.blocks.find((b) => b.type === 'paired_row_1')!;
    assert.deepEqual(computePairedGridLayout(rowBlock, 0, false), { mode: 'collapsed' });
    assert.deepEqual(computePairedGridLayout(rowBlock, 1, false), { mode: 'single_full' });
    assert.deepEqual(computePairedGridLayout(rowBlock, 2, true), { mode: 'single_full' });
    const paired = computePairedGridLayout(rowBlock, 2, false);
    assert.equal(paired.mode, 'paired');
    assert.equal(paired.gridTemplateColumns, 'minmax(0, 56fr) minmax(0, 44fr)');

    const modifiedDraft = {
      ...DEFAULT_HOME_LAYOUT,
      blocks: DEFAULT_HOME_LAYOUT.blocks.map((b) =>
        b.id === 'blk-hero' ? { ...b, visible: false } : b
      ),
    };
    const diffs = diffHomeDraftVsLive(modifiedDraft, DEFAULT_HOME_LAYOUT);
    const heroDiff = diffs.find((d) => d.id === 'blk-hero');
    assert.equal(heroDiff?.change, 'modified');
    assert.ok(heroDiff?.details.some((d) => d.includes('Visibility')));

    assert.equal(
      getBlockVisibilityClasses({ visibleDesktop: true, visibleTablet: true, visibleMobile: true }, 'grid'),
      'grid md:grid lg:grid'
    );
    assert.equal(
      getBlockVisibilityClasses({ visibleDesktop: true, visibleTablet: false, visibleMobile: true }, 'flex'),
      'flex md:hidden lg:flex'
    );
    assert.equal(
      getBlockVisibilityClasses({ visibleDesktop: false, visibleTablet: true, visibleMobile: true }, 'block'),
      'block md:block lg:hidden'
    );
  });
});
