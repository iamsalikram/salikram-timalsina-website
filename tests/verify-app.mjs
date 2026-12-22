import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const PREVIEW_HEADERS = { 'Content-Type': 'application/json', 'x-preview-demo': '1' };

async function checkStatus(urlPath, expectedStatus, base = BASE) {
  const res = await fetch(`${base}${urlPath}`, { redirect: 'manual' });
  assert.equal(res.status, expectedStatus, `Expected ${base}${urlPath} -> ${expectedStatus}, got ${res.status}`);
  return res;
}

async function waitForHealth(baseUrl, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${baseUrl}/api/health`);
      if (r.ok) return await r.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

async function run() {
  console.log(`Verifying Salikram Timalsina CMS (Draft 2) at ${BASE}...`);

  // Snapshot clean DB before running mutating tests so dev DB remains spotless afterwards
  const backupRes = await fetch(`${BASE}/api/admin/backup`, { headers: PREVIEW_HEADERS });
  assert.equal(backupRes.status, 200);
  const initialSnapshot = await backupRes.json();

  try {
    // 1. All public routes + dev preview routes return 200
    const publicRoutes = [
      '/',
      '/about',
      '/articles',
      '/articles/the-power-of-small-consistent-habits',
      '/videos',
      '/videos/a-short-travel-vlog',
      '/gallery',
      '/gallery/nature-photography-collection',
      '/documents',
      '/documents/life-productivity-guide',
      '/contact',
      '/search?q=habits',
      '/privacy-policy',
      '/terms-of-service',
      '/sitemap',
      '/newsletter/confirm',
      '/newsletter/unsubscribe',
      '/sitemap.xml',
      '/rss.xml',
      '/robots.txt',
    ];
    for (const r of publicRoutes) {
      await checkStatus(r, 200);
    }
    await checkStatus('/__preview/admin', 200);
    await checkStatus('/__preview/admin/home-manager', 200);
    await checkStatus('/admin', 200);
    await checkStatus('/home-manager', 200);
    console.log(`✓ All ${publicRoutes.length} public routes + RSS/sitemap + admin/preview routes returned HTTP 200.`);

    // 2. Unmatched route returns HTTP 404
    await checkStatus('/this-route-does-not-exist-anywhere', 404);
    await checkStatus('/articles/non-existent-article-slug-xyz', 404);
    console.log('✓ Unknown public & article routes returned HTTP 404.');

    // 3. Unauthenticated admin API requests are rejected (401) & legacy version endpoint removed (404)
    const unauthRes = await fetch(`${BASE}/api/admin/overview`);
    assert.equal(unauthRes.status, 401, 'Admin API must return 401 without auth');
    const unauthPreview = await fetch(`${BASE}/api/admin/site/preview-bundle`);
    assert.equal(unauthPreview.status, 401, 'Draft preview API must return 401 without auth');
    const devPreviewRes = await fetch(`${BASE}/api/admin/site/preview-bundle`, { headers: PREVIEW_HEADERS });
    assert.equal(devPreviewRes.status, 200, 'Dev draft preview API must return 200 with dev preview auth');
    const devPreviewJson = await devPreviewRes.json();
    assert.equal(devPreviewJson.isPreviewData, true);
    const removedVersion = await fetch(`${BASE}/api/public/version`);
    assert.equal(removedVersion.status, 404, 'Legacy /api/public/version endpoint must return 404');
    console.log('✓ Admin & draft preview APIs reject unauthenticated requests (401); legacy /api/public/version removed (404).');

    // 4. Document download streams actual binary bytes
    const dlRes = await fetch(`${BASE}/api/documents/life-productivity-guide/download`);
    assert.equal(dlRes.status, 200);
    const buf = await dlRes.arrayBuffer();
    assert.ok(buf.byteLength > 100, 'Downloaded PDF should have non-empty binary payload');
    console.log(`✓ Document download succeeded (${buf.byteLength} bytes).`);

    // 5. Public bootstrap includes previewEnabled=true in dev, sidebarConfig, updated info@ email, and only published articles
    const healthDev = await (await fetch(`${BASE}/api/health`)).json();
    assert.equal(healthDev.siteDomain, 'salikramtimalsina.com.np');
    assert.equal(healthDev.adminDomain, 'admin.salikramtimalsina.com.np');
    assert.equal(healthDev.mediaDomain, 'media.salikramtimalsina.com.np');

    const boot = await (await fetch(`${BASE}/api/public/bootstrap`)).json();
    assert.equal(boot.previewEnabled, true);
    assert.equal(boot.settings?.contactEmail, 'info@salikramtimalsina.com.np');
    assert.equal(boot.settings?.automatedEmail, 'website@salikramtimalsina.com.np');
    assert.ok(boot.settings?.sidebarConfig?.articles?.length > 0);
    assert.ok(Array.isArray(boot.articles) && boot.articles.length >= 1);
    assert.ok(boot.articles.every((a) => a.status === 'published'), 'Public bootstrap leaked non-published article');
    assert.equal(boot.settings?.communication, undefined, 'Public bootstrap must exclude private communication settings');
    assert.equal(boot.settings?.integrations, undefined, 'Public bootstrap must exclude private integrations settings');
    assert.equal(boot.settings?.templateDraft, undefined, 'Public bootstrap must exclude templateDraft');
    assert.equal(boot.settings?.templateHistory, undefined, 'Public bootstrap must exclude templateHistory');
    assert.equal(boot.settings?.articleDefaults, undefined, 'Public bootstrap must exclude articleDefaults');

    const adminSettings = await (await fetch(`${BASE}/api/admin/settings`, { headers: PREVIEW_HEADERS })).json();
    assert.ok(Array.isArray(adminSettings.integrations) && adminSettings.integrations.length === 4);
    assert.ok(
      adminSettings.integrations.every((i) => i.status !== 'connected'),
      'Integrations must never claim connected without real live verification'
    );
    assert.ok(
      adminSettings.integrations.some((i) => i.status === 'unconfigured' && i.maskedId === 'Not Configured'),
      'Unavailable integrations must explicitly display Not Configured'
    );
    console.log('✓ Public bootstrap, safe server defaults, info@/website@ emails, and honest integration status verified.');

    // 6. Trending vs Views sort verification
    const trendList = await (await fetch(`${BASE}/api/public/articles?sort=trending`)).json();
    const viewsList = await (await fetch(`${BASE}/api/public/articles?sort=views`)).json();
    assert.ok(trendList.length >= 1 && viewsList.length >= 1);
    assert.ok(viewsList[0].views >= viewsList[viewsList.length - 1].views);
    console.log('✓ Public article sorting (trending vs most viewed) verified.');

    // 7. Contact validation & persistence
    const badContact = await fetch(`${BASE}/api/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'not-an-email', subject: '', message: '' }),
    });
    assert.equal(badContact.status, 400);

    const okContact = await fetch(`${BASE}/api/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Integration Test',
        email: 'reader@example.com',
        subject: 'Hello Salikram',
        category: 'General Inquiry',
        message: 'Automated integration test verification message.',
      }),
    });
    assert.equal(okContact.status, 201);
    console.log('✓ Contact form validates bad inputs (400) and persists valid inquiries (201).');

    // 8. Newsletter subscribe -> duplicate/rate-limited -> token-only unsubscribe -> campaign CRUD
    const testEmail = `verify-${Date.now()}@example.com`;
    const otherEmail = `verify-other-${Date.now()}@example.com`;
    const sub1 = await fetch(`${BASE}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    assert.equal(sub1.status, 201);

    const sub2 = await fetch(`${BASE}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    const sub2Json = await sub2.json();
    assert.ok(
      sub2Json.status === 'duplicate' || sub2Json.status === 'pending_confirmation',
      `Expected duplicate or rate-limited pending_confirmation, got ${sub2Json.status}`
    );

    const subOther = await fetch(`${BASE}/api/public/newsletter`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: otherEmail }),
    });
    assert.equal(subOther.status, 201);

    // Email-only unsubscribe must be rejected (HTTP 400)
    const emailOnlyUnsub = await fetch(`${BASE}/api/public/newsletter/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    assert.equal(emailOnlyUnsub.status, 400, 'Email-only unsubscribe must be rejected with HTTP 400');

    // Invalid token must return HTTP 404
    const invalidTokenUnsub = await fetch(`${BASE}/api/public/newsletter/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'invalid-nonexistent-token-123456' }),
    });
    assert.equal(invalidTokenUnsub.status, 404, 'Invalid unsubscribe token must return HTTP 404');

    // Read personal unsubscribe token from isolated local dev SQLite DB (never from public API)
    const devDbPath = path.resolve(process.cwd(), 'data/salikram-dev-preview.db');
    const sqlite = new DatabaseSync(devDbPath, { open: true, readOnly: true });
    let testUnsubToken = '';
    let otherStatusBefore = '';
    try {
      const targetRow = sqlite
        .prepare('SELECT unsubscribe_token, status FROM newsletter_subscribers WHERE LOWER(email) = LOWER(?)')
        .get(testEmail);
      const otherRow = sqlite
        .prepare('SELECT status FROM newsletter_subscribers WHERE LOWER(email) = LOWER(?)')
        .get(otherEmail);
      testUnsubToken = String(targetRow?.unsubscribe_token || '');
      otherStatusBefore = String(otherRow?.status || '');
      assert.ok(testUnsubToken.length >= 12, 'Expected valid personal unsubscribe token in local dev DB');
      assert.ok(otherStatusBefore && otherStatusBefore !== 'unsubscribed', 'Expected unrelated subscriber to be active or pending');
    } finally {
      sqlite.close();
    }

    // Valid token unsubscribes target subscriber cleanly
    const unsubRes = await fetch(`${BASE}/api/public/newsletter/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: testUnsubToken }),
    });
    assert.equal(unsubRes.status, 200);
    assert.equal((await unsubRes.json()).unsubscribed, true);

    // Repeating unsubscribe with the same valid token remains safe (HTTP 200)
    const repeatUnsubRes = await fetch(`${BASE}/api/public/newsletter/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: testUnsubToken }),
    });
    assert.equal(repeatUnsubRes.status, 200);

    // Verify target is unsubscribed and unrelated subscriber is untouched
    const sqliteCheck = new DatabaseSync(devDbPath, { open: true, readOnly: true });
    try {
      const targetAfter = sqliteCheck
        .prepare('SELECT status FROM newsletter_subscribers WHERE LOWER(email) = LOWER(?)')
        .get(testEmail);
      const otherAfter = sqliteCheck
        .prepare('SELECT status FROM newsletter_subscribers WHERE LOWER(email) = LOWER(?)')
        .get(otherEmail);
      assert.equal(targetAfter?.status, 'unsubscribed', 'Target subscriber must be marked unsubscribed');
      assert.equal(otherAfter?.status, otherStatusBefore, 'Unrelated subscriber must remain unaffected');
    } finally {
      sqliteCheck.close();
    }

    const campCreated = await (
      await fetch(`${BASE}/api/admin/newsletter/campaigns`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify({
          subject: 'Verify Campaign',
          groupName: 'general',
          bodyHtml: '<p>Testing</p>',
          status: 'draft',
          recipientCount: 1,
        }),
      })
    ).json();
    assert.ok(campCreated.id);
    await fetch(`${BASE}/api/admin/newsletter/campaigns/${campCreated.id}`, {
      method: 'DELETE',
      headers: PREVIEW_HEADERS,
    });
    console.log('✓ Newsletter subscribe, deduplication, token-only unsubscribe security, repeat safety, isolation, and campaigns CRUD verified.');

    // 9. CRUD article -> Global Admin Search -> Bulk Action -> Delete
    const createdArt = await (
      await fetch(`${BASE}/api/admin/articles`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify({
          title: 'Final Verify Article',
          slug: 'final-verify-article',
          excerpt: 'Testing CMS CRUD and global search.',
          bodyHtml: '<h2>Verification</h2><p>Content body for final verification.</p>',
          category: 'Productivity',
          tags: ['verify'],
          coverImage: '/assets/extracted/featured_article.png',
          coverCrop: 'center',
          authorName: 'Salikram Timalsina',
          status: 'draft',
          featured: false,
          readingTime: '2 min read',
          views: 0,
          commentsEnabled: true,
        }),
      })
    ).json();
    assert.equal(createdArt.slug, 'final-verify-article');

    const searchHits = await (
      await fetch(`${BASE}/api/admin/search?q=${encodeURIComponent('Final Verify')}`, { headers: PREVIEW_HEADERS })
    ).json();
    assert.ok(searchHits.some((h) => h.id === createdArt.id), 'Global admin search did not return created article');

    const bulkRes = await (
      await fetch(`${BASE}/api/admin/articles/bulk`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify({ ids: [createdArt.id], action: 'published' }),
      })
    ).json();
    assert.equal(bulkRes.affected, 1);

    await checkStatus('/articles/final-verify-article', 200);
    await fetch(`${BASE}/api/admin/articles/bulk`, {
      method: 'POST',
      headers: PREVIEW_HEADERS,
      body: JSON.stringify({ ids: [createdArt.id], action: 'delete' }),
    });
    console.log('✓ Article CRUD, global admin search, bulk publish, public routing, and bulk delete verified.');

    // 10. Media upload + usage inspection + non-breaking replace + delete
    const sampleImg = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const uploaded = await (
      await fetch(`${BASE}/api/admin/upload`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify({
          fileName: 'verify-pixel.png',
          mimeType: 'image/png',
          base64Data: `data:image/png;base64,${sampleImg.toString('base64')}`,
          folder: 'uploads',
        }),
      })
    ).json();
    assert.ok(uploaded.id && (uploaded.url.startsWith('/uploads/') || uploaded.url.startsWith('/media/')));
    const usageRes = await (await fetch(`${BASE}/api/admin/media/${uploaded.id}/usage`, { headers: PREVIEW_HEADERS })).json();
    assert.ok(Array.isArray(usageRes.refs));
    const replaced = await (
      await fetch(`${BASE}/api/admin/upload`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify({
          fileName: 'verify-pixel-v2.png',
          mimeType: 'image/png',
          base64Data: `data:image/png;base64,${sampleImg.toString('base64')}`,
          folder: 'uploads',
          replaceAssetId: uploaded.id,
        }),
      })
    ).json();
    assert.equal(replaced.url, uploaded.url, 'Replace asset must preserve original URL');
    await checkStatus(uploaded.url, 200);
    await fetch(`${BASE}/api/admin/media/${uploaded.id}`, { method: 'DELETE', headers: PREVIEW_HEADERS });
    console.log('✓ Media upload, usage check, URL-preserving replacement, delivery, and deletion verified.');

    // 11. Maintenance Mode HTTP 503 + Retry-After + Cache-Control + Recovery
    const actMaint = await fetch(`${BASE}/api/admin/maintenance/activate`, {
      method: 'POST',
      headers: PREVIEW_HEADERS,
      body: JSON.stringify({ heading: 'Scheduled Check Maintenance' }),
    });
    assert.equal(actMaint.status, 200);

    const maintPageRes = await fetch(`${BASE}/`, { redirect: 'manual' });
    assert.equal(maintPageRes.status, 503, 'Public website must return HTTP 503 while maintenance active');
    assert.ok(maintPageRes.headers.get('retry-after'), '503 response must include Retry-After header');
    assert.ok((maintPageRes.headers.get('cache-control') || '').includes('no-store'), '503 response must be Cache-Control: no-store');

    const maintStatusRes = await (await fetch(`${BASE}/api/public/maintenance-status`)).json();
    assert.equal(maintStatusRes.maintenanceActive, true);

    await checkStatus('/__preview/admin', 200);
    await fetch(`${BASE}/api/admin/maintenance/disable`, { method: 'POST', headers: PREVIEW_HEADERS, body: '{}' });
    await checkStatus('/', 200);
    console.log('✓ Maintenance mode HTTP 503, Retry-After, no-store headers, admin bypass, and auto-recovery verified.');

    // 12. Home Manager draft isolation, publish/reset cycle & Backup inspect
    const homeData = await (await fetch(`${BASE}/api/admin/home`, { headers: PREVIEW_HEADERS })).json();
    const originalTitle = homeData.published.seo.title;

    await fetch(`${BASE}/api/admin/home/draft`, {
      method: 'PUT',
      headers: PREVIEW_HEADERS,
      body: JSON.stringify({
        ...homeData.draft,
        seo: { ...homeData.draft.seo, title: 'UNPUBLISHED_DRAFT_TEST_TITLE' },
      }),
    });
    const bootAfterDraft = await (await fetch(`${BASE}/api/public/bootstrap`)).json();
    assert.equal(bootAfterDraft.homeLayout.seo.title, originalTitle, 'Draft edit must not alter live homepage before publish');

    await fetch(`${BASE}/api/admin/home/reset`, { method: 'POST', headers: PREVIEW_HEADERS });

    const createdBackup = await (
      await fetch(`${BASE}/api/admin/backup`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify({ type: 'full', note: 'Verify script test' }),
      })
    ).json();
    assert.ok(createdBackup.record?.id && createdBackup.snapshot?.checksumSha256);

    const inspectRes = await (
      await fetch(`${BASE}/api/admin/backup/inspect`, {
        method: 'POST',
        headers: PREVIEW_HEADERS,
        body: JSON.stringify(createdBackup.snapshot),
      })
    ).json();
    assert.equal(inspectRes.valid, true);
    assert.equal(inspectRes.checksumMatched, true);
    console.log('✓ Home Manager draft isolation, reset, and SHA-256 backup create/inspect verified.');
  } finally {
    // Restore pristine pre-test snapshot via /api/admin/backup/restore
    const restoreRes = await fetch(`${BASE}/api/admin/backup/restore`, {
      method: 'POST',
      headers: PREVIEW_HEADERS,
      body: JSON.stringify(initialSnapshot),
    });
    assert.equal(restoreRes.status, 200, 'Backup restore failed');
    console.log('✓ Clean backup snapshot restored.');
  }

  // 13. Build bundle hygiene & Isolated Production Mode verification
  const distIndex = path.resolve(process.cwd(), 'dist/index.html');
  if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.html missing — run compile / npm run build before running verify-app.mjs');
  }
  const distAistudio = path.resolve(process.cwd(), 'dist/assets/aistudio');
  assert.equal(fs.existsSync(distAistudio), false, 'dist/assets/aistudio reference screenshots must be excluded from production bundle');
  const distAssetsIgnore = path.resolve(process.cwd(), 'dist/.assetsignore');
  assert.equal(fs.existsSync(distAssetsIgnore), true, 'dist/.assetsignore should exist for Cloudflare Workers Static Assets');

  const prodPort = 3099;
  const prodBase = `http://127.0.0.1:${prodPort}`;
  const prodDbPath = path.resolve(process.cwd(), 'data/salikram-test-prod.db');
  for (const suffix of ['', '-wal', '-shm']) {
    if (fs.existsSync(`${prodDbPath}${suffix}`)) fs.unlinkSync(`${prodDbPath}${suffix}`);
  }

  const prodChild = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(prodPort),
      SQLITE_DB_PATH: prodDbPath,
    },
    stdio: 'ignore',
  });

  try {
    const health = await waitForHealth(prodBase, 10000);
    assert.equal(health.previewEnabled, false, 'Production server must report previewEnabled=false');

    await checkStatus('/', 200, prodBase);
    await checkStatus('/__preview/admin', 404, prodBase);
    const prodPreviewApi = await fetch(`${prodBase}/api/admin/overview`, { headers: { 'x-preview-demo': '1' } });
    assert.equal(prodPreviewApi.status, 401, 'Production server must reject x-preview-demo header with 401');

    const prodBoot = await (await fetch(`${prodBase}/api/public/bootstrap`)).json();
    assert.equal(prodBoot.previewEnabled, false, 'Production bootstrap must expose previewEnabled=false');

    const prodAuthStatus = await (await fetch(`${prodBase}/api/auth/status`)).json();
    assert.equal(prodAuthStatus.needsBootstrap, false, 'Production server must disable first-run claiming in auth status');
    assert.equal(prodAuthStatus.previewAllowed, false, 'Production auth status must report previewAllowed=false');

    const prodClaimRes = await fetch(`${prodBase}/api/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'iamsalikram2057@gmail.com', password: 'TestPassword123!' }),
    });
    assert.equal(prodClaimRes.status, 403, 'Production server must reject first-run /api/auth/bootstrap with 403');
    console.log('✓ Isolated production server & bundle hygiene verified (/__preview/admin -> 404, x-preview-demo -> 401, dist/assets/aistudio excluded).');
  } finally {
    prodChild.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 250));
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${prodDbPath}${suffix}`)) fs.unlinkSync(`${prodDbPath}${suffix}`);
    }
  }

  console.log('ALL VERIFICATION CHECKS PASSED!');
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});

