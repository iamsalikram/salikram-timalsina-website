import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { D1CmsAdapter, type D1DatabaseLike, type D1PreparedStatementLike } from '../../src/server/db/d1Adapter';
import { SqliteCmsRepository } from '../../src/server/db/sqliteRepo';
import { handleWorkerRequest, type R2BucketLike, type WorkerEnv } from '../../src/server/workerApp';
import { aggregateRealAnalytics } from '../../src/shared/cmsLogic';

/**
 * Wraps Node built-in sqlite.DatabaseSync with a faithful Cloudflare D1Binding interface
 * so we can verify D1CmsAdapter & handleWorkerRequest against real SQLite SQL semantics locally.
 */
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
  const store = new Map<string, { bytes: Uint8Array; contentType: string; cacheControl?: string }>();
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
      store.set(key, {
        bytes,
        contentType: options?.httpMetadata?.contentType || 'application/octet-stream',
        cacheControl: options?.httpMetadata?.cacheControl,
      });
    },
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        size: entry.bytes.byteLength,
        etag: `"${key}"`,
        httpEtag: `"${key}"`,
        httpMetadata: { contentType: entry.contentType, cacheControl: entry.cacheControl },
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

describe('Cloudflare D1 Adapter & Worker Request Routing', () => {
  const tmpDbPath = path.resolve(process.cwd(), `data/unit-d1-${Date.now()}.db`);
  let db: DatabaseSync;
  let d1: D1DatabaseLike;
  let r2: R2BucketLike;
  let env: WorkerEnv;

  before(async () => {
    fs.mkdirSync(path.dirname(tmpDbPath), { recursive: true });
    // Initialize schema and seed records identically to production/D1 migrations
    new SqliteCmsRepository(tmpDbPath);
    db = new DatabaseSync(tmpDbPath);
    d1 = createSqliteD1Wrapper(db);
    r2 = createMemoryR2();
    env = {
      DB: d1,
      MEDIA_BUCKET: r2,
      SITE_DOMAIN: 'salikramtimalsina.com.np',
      ADMIN_DOMAIN: 'admin.salikramtimalsina.com.np',
      MEDIA_DOMAIN: 'media.salikramtimalsina.com.np',
      CF_ACCESS_TEAM_DOMAIN: 'iamsalikram.cloudflareaccess.com',
      CF_ACCESS_AUDIENCE: 'test-aud',
      ASSETS: {
        fetch: async (req) => {
          const url = new URL(typeof req === 'string' ? req : req.url);
          return new Response(`<html><body>Asset Shell ${url.pathname}</body></html>`, {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          });
        },
      },
    };
  });

  after(() => {
    db.close();
    for (const suf of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${tmpDbPath}${suf}`)) fs.unlinkSync(`${tmpDbPath}${suf}`);
    }
  });

  it('redirects www.salikramtimalsina.com.np 301 to apex domain', async () => {
    const res = await handleWorkerRequest(new Request('https://www.salikramtimalsina.com.np/articles?page=2'), env);
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('location'), 'https://salikramtimalsina.com.np/articles?page=2');
  });

  it('blocks /__preview/admin routes (404) and unauthenticated /api/admin calls (401) in Worker production mode', async () => {
    const previewRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/__preview/admin'), env);
    assert.equal(previewRes.status, 404);

    const apiRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/admin/overview', {
        headers: { 'x-preview-demo': '1' },
      }),
      env
    );
    assert.equal(apiRes.status, 401);
  });

  it('serves uploaded R2 media on /media/* and media subdomain while blocking private keys', async () => {
    await r2.put('uploads/hello.txt', 'hello-media', { httpMetadata: { contentType: 'text/plain' } });
    await r2.put('backups/secret.json', '{}', { httpMetadata: { contentType: 'application/json' } });

    const okMedia = await handleWorkerRequest(new Request('https://media.salikramtimalsina.com.np/uploads/hello.txt'), env);
    assert.equal(okMedia.status, 200);
    assert.equal(await okMedia.text(), 'hello-media');

    const blockedBackup = await handleWorkerRequest(new Request('https://media.salikramtimalsina.com.np/backups/secret.json'), env);
    assert.equal(blockedBackup.status, 403);
  });

  it('returns HTTP 503 with Retry-After and Cache-Control: no-store during maintenance and serves RSS/sitemap', async () => {
    const rssRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/rss.xml'), env);
    assert.equal(rssRes.status, 200);
    assert.ok((await rssRes.text()).includes('<rss'));

    const repo = new D1CmsAdapter(d1);
    const settings = await repo.getSiteSettings();
    await repo.updateSiteSettings({
      ...settings,
      maintenanceMode: true,
      maintenance: {
        ...(settings.maintenance!),
        enabled: true,
        mode: 'immediate',
        status: 'Maintenance Active',
        endsAtIso: new Date(Date.now() + 600_000).toISOString(),
      },
    });

    const maintRes = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/articles'), env);
    assert.equal(maintRes.status, 503);
    assert.ok(maintRes.headers.get('retry-after'));
    assert.ok((maintRes.headers.get('cache-control') || '').includes('no-store'));

    await repo.updateSiteSettings({
      ...settings,
      maintenanceMode: false,
      maintenance: { ...(settings.maintenance!), enabled: false, mode: 'off', status: 'Online' },
    });
    const recovered = await handleWorkerRequest(new Request('https://salikramtimalsina.com.np/articles'), env);
    assert.equal(recovered.status, 200);
  });

  it('aggregates real analytics events accurately without fabricated figures', () => {
    const nowMs = Date.UTC(2026, 11, 16, 12, 0, 0);
    const res = aggregateRealAnalytics(
      [
        {
          id: 'e1',
          eventType: 'pageview',
          path: '/',
          visitorHash: 'h1',
          referrerSource: 'Direct',
          deviceType: 'Desktop',
          durationSeconds: 120,
          createdAt: new Date(nowMs - 3600_000).toISOString(),
        },
        {
          id: 'e2',
          eventType: 'pageview',
          path: '/articles',
          visitorHash: 'h2',
          referrerSource: 'Organic Search',
          deviceType: 'Mobile',
          durationSeconds: 60,
          createdAt: new Date(nowMs - 1800_000).toISOString(),
        },
      ],
      [],
      [],
      [],
      nowMs
    );
    assert.equal(res.analytics.totalVisitors, '2');
    assert.equal(res.analytics.uniqueVisitors, '2');
    assert.equal(res.analytics.avgEngagement, '1m 30s');
    assert.equal(res.earnings.monetizationActive, false);
    assert.equal(res.earnings.estimatedEarnings, '$0.00');
  });

  it('rejects /api/public/bootstrap on the admin subdomain with 401/404 to ensure administrative API isolation', async () => {
    const unauthRes = await handleWorkerRequest(
      new Request('https://admin.salikramtimalsina.com.np/api/public/bootstrap'),
      env
    );
    // On the admin subdomain, public APIs are never served: returns 401 (unauthenticated) or 404
    assert.ok(unauthRes.status === 401 || unauthRes.status === 404);
  });

  it('serves /api/public/bootstrap on the public website domain with complete bootstrap structure', async () => {
    const pubRes = await handleWorkerRequest(
      new Request('https://salikramtimalsina.com.np/api/public/bootstrap'),
      env
    );
    assert.equal(pubRes.status, 200);
    const data = (await pubRes.json()) as any;
    assert.ok(data.homeLayout);
    assert.ok(data.settings);
    assert.ok(Array.isArray(data.articles));
    assert.ok(Array.isArray(data.announcements));
    assert.ok(Array.isArray(data.videos));
    assert.ok(Array.isArray(data.albums));
    assert.ok(Array.isArray(data.documents));
    assert.ok(Array.isArray(data.adSlots));
  });

  it('handles completely empty analytics telemetry safely without NaN or division by zero', () => {
    const emptyResult = aggregateRealAnalytics([], [], [], [], Date.now());
    assert.equal(emptyResult.analytics.totalVisitors, '0');
    assert.equal(emptyResult.analytics.uniqueVisitors, '0');
    assert.equal(emptyResult.analytics.pageViews, '0');
    assert.equal(emptyResult.analytics.avgEngagement, '0m 00s');
    assert.equal(emptyResult.earnings.estimatedEarnings, '$0.00');
    assert.equal(emptyResult.earnings.monetizationActive, false);
    assert.ok(Array.isArray(emptyResult.analytics.sources));
    assert.ok(Array.isArray(emptyResult.analytics.devices));
  });
});
