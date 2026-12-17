import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateKeyPairSync, sign as nodeSign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { D1CmsAdapter, type D1DatabaseLike, type D1PreparedStatementLike } from '../../src/server/db/d1Adapter';
import {
  executeHomeTemplateImport,
  getOriginalTemplateLivePreview,
  previewHomeTemplateImport,
  publishImportedHomeAndContent,
  rollbackHomeTemplateImport,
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

describe('Home Manager Templates, Import, Rollback, Layout & Security', () => {
  let tmpDbPath: string;
  let db: DatabaseSync;
  let d1: D1DatabaseLike;
  let r2: R2BucketLike;
  let repo: D1CmsAdapter;

  beforeEach(() => {
    tmpDbPath = path.resolve(process.cwd(), `data/unit-home-import-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.db`);
    fs.mkdirSync(path.dirname(tmpDbPath), { recursive: true });
    db = new DatabaseSync(tmpDbPath);
    applyProductionMigrations(db);
    d1 = createSqliteD1Wrapper(db);
    r2 = createMemoryR2();
    repo = new D1CmsAdapter(d1);
  });

  afterEach(() => {
    db.close();
    for (const suf of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${tmpDbPath}${suf}`)) fs.unlinkSync(`${tmpDbPath}${suf}`);
    }
  });

  it('imports missing content into empty production D1, initializes counters to 0, excludes operational/private tables, and stays idempotent on re-import', async () => {
    // Empty D1 only has owner user from 0003_owner_init.sql and zero articles/videos/albums/documents
    assert.equal((await repo.listArticles()).length, 0);
    assert.equal((await repo.listVideos(true)).length, 0);
    assert.equal((await repo.listGalleryAlbums(true)).length, 0);
    assert.equal((await repo.listDocuments(true)).length, 0);

    // Seed one custom pre-existing article with overlapping custom edits to ensure missing_only never overwrites it
    await repo.upsertArticle({
      id: 'custom-user-art',
      slug: 'my-live-article',
      title: 'Live Custom Article',
      excerpt: 'Custom excerpt preserved',
      bodyHtml: '<p>Live body</p>',
      category: 'Lifestyle',
      tags: ['Live'],
      coverImage: '/assets/extracted/featured_article.png',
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
    });

    const result = await executeHomeTemplateImport(
      repo,
      {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'missing_only',
        selectedKeys: ALL_IMPORT_SECTION_KEYS,
      },
      { email: 'iamsalikram2057@gmail.com', name: 'Salikram Timalsina' }
    );

    assert.equal(result.ok, true);
    assert.ok(result.safetyBackupId);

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

    // Strict exclusion of SEED_USERS, SEED_MESSAGES, SEED_SUBSCRIBERS, SEED_COMMENTS
    const users = await repo.listUsers();
    assert.equal(users.length, 1); // Only migration owner
    assert.equal((await repo.listMessages()).length, 0);
    assert.equal((await repo.listSubscribers()).length, 0);
    assert.equal((await repo.listComments()).length, 0);

    // Re-running missing_only produces 0 duplicates and zero UNIQUE constraint errors
    const second = await executeHomeTemplateImport(
      repo,
      {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'missing_only',
        selectedKeys: DEFAULT_MISSING_CONTENT_KEYS,
      },
      { email: 'iamsalikram2057@gmail.com', name: 'Salikram Timalsina' }
    );
    assert.equal(second.createdCounts.articles || 0, 0);
    assert.equal((await repo.listArticles()).length, 10);
  });

  it('validates starter documents (.pdf/.docx/.pptx) & sample YouTube URLs and enforces album-photo FK safety', async () => {
    const validation = await validateHomeTemplate(repo, ORIGINAL_TEMPLATE_ID, (p) =>
      fs.existsSync(path.resolve(process.cwd(), 'public', p.replace(/^\/+/, '')))
    );
    assert.equal(validation.valid, true);
    assert.equal(validation.errors.length, 0);
    assert.ok(validation.warnings.some((w) => w.category === 'documents'));
    assert.ok(validation.warnings.some((w) => w.category === 'videos'));

    // Selecting galleryPhotos WITHOUT galleryAlbums skips missing parents safely with warnings (never fails D1 FK)
    const photoOnlyRes = await executeHomeTemplateImport(
      repo,
      {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'missing_only',
        selectedKeys: ['collection.galleryPhotos'],
      },
      { email: 'iamsalikram2057@gmail.com', name: 'Salikram Timalsina' }
    );
    assert.equal(photoOnlyRes.ok, true);
    assert.equal(photoOnlyRes.createdCounts.galleryPhotos || 0, 0);
    assert.ok(photoOnlyRes.warnings.some((w) => w.includes('parent album')));
  });

  it('stages draft_only imports without altering live content, promotes on publish, and performs complete rollback', async () => {
    const previewRes = await getOriginalTemplateLivePreview(repo);
    assert.equal(previewRes.articles.length, 7);
    assert.equal(previewRes.homeLayout.blocks.length, DEFAULT_HOME_LAYOUT.blocks.length);

    const compareBefore = await previewHomeTemplateImport(repo, {
      templateId: ORIGINAL_TEMPLATE_ID,
      mode: 'draft_only',
      selectedKeys: ['layout.sectionStructure', 'collection.articles', 'collection.pages'],
    });
    assert.equal(compareBefore.mode, 'draft_only');

    // Execute draft_only import
    const draftRun = await executeHomeTemplateImport(
      repo,
      {
        templateId: ORIGINAL_TEMPLATE_ID,
        mode: 'draft_only',
        selectedKeys: ['layout.sectionStructure', 'collection.articles', 'collection.pages'],
        importAsDraftOnly: true,
      },
      { email: 'iamsalikram2057@gmail.com', name: 'Salikram Timalsina' }
    );
    assert.equal(draftRun.importEntry.status, 'staged_draft');
    // Staged articles remain drafts (hidden publicly) until published
    assert.equal((await repo.listArticles({ status: 'published' })).length, 0);
    assert.equal((await repo.listArticles({ status: 'draft' })).length, 9);

    // Publish promoted draft import
    const pub = await publishImportedHomeAndContent(
      repo,
      { importId: draftRun.importEntry.id, note: 'Go live with template articles' },
      { email: 'iamsalikram2057@gmail.com', name: 'Salikram Timalsina' }
    );
    assert.equal(pub.ok, true);
    assert.ok(pub.promotedCount >= 9);
    assert.equal((await repo.listArticles({ status: 'published' })).length, 9);

    // Rollback restores pre-import state and removes newly created records
    const rb = await rollbackHomeTemplateImport(repo, draftRun.importEntry.id, {
      email: 'iamsalikram2057@gmail.com',
      name: 'Salikram Timalsina',
    });
    assert.equal(rb.ok, true);
    assert.equal(rb.importEntry.status, 'rolled_back');
    assert.equal((await repo.listArticles()).length, 0);
    assert.equal((await repo.listPages(true)).length, 0);
  });

  it('enforces owner-only (HTTP 403 for non-owner, 401 unauthenticated) on Worker import endpoints', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = publicKey.export({ format: 'jwk' }) as Record<string, unknown>;
    const kid = 'test-key-home-import';
    jwk.kid = kid;
    jwk.use = 'sig';
    jwk.alg = 'RS256';

    // Add an active editor user in DB (non-owner)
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
        fetch: async () => new Response('<html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
      },
    };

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

    try {
      // Unauthenticated -> 401
      const unauth = await handleWorkerRequest(
        new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/execute', {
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

      // Authenticated non-owner (editor) -> 403
      const editorExec = await handleWorkerRequest(
        new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://admin.salikramtimalsina.com.np',
            'X-Requested-With': 'XMLHttpRequest',
            'Cf-Access-Jwt-Assertion': editorJwt,
          },
          body: JSON.stringify({ templateId: ORIGINAL_TEMPLATE_ID, mode: 'missing_only', selectedKeys: ['collection.articles'] }),
        }),
        env
      );
      assert.equal(editorExec.status, 403);
      const editorErr = (await editorExec.json()) as { error?: string };
      assert.ok((editorErr.error || '').toLowerCase().includes('owner') || (editorErr.error || '').toLowerCase().includes('permission'));

      // Authenticated owner -> 200
      const ownerExec = await handleWorkerRequest(
        new Request('https://admin.salikramtimalsina.com.np/api/admin/home/import/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://admin.salikramtimalsina.com.np',
            'X-Requested-With': 'XMLHttpRequest',
            'Cf-Access-Jwt-Assertion': ownerJwt,
          },
          body: JSON.stringify({
            templateId: ORIGINAL_TEMPLATE_ID,
            mode: 'missing_only',
            selectedKeys: ['collection.articles'],
          }),
        }),
        env
      );
      assert.equal(ownerExec.status, 200);
      const body = (await ownerExec.json()) as { ok: boolean; createdCounts: Record<string, number> };
      assert.equal(body.ok, true);
      assert.equal(body.createdCounts.articles, 9);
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
