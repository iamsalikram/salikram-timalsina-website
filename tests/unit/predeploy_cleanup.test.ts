import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteCmsRepository, cleanupUntouchedDemoRecords } from '../../src/server/db/sqliteRepo';
import {
  PERSONAL_SITE_IDENTITY_PRESET,
  buildDraftPatchFromManifestAssignments,
  matchSuppliedHashedFilenameToManifestPath,
  parseAndValidateManifestJson,
  resolveManifestTarget,
} from '../../src/shared/salikramManifest';
import { importAndStageSuppliedAssets, scanSuppliedAssetsPack } from '../../src/server/devSuppliedAssets';
import { createSqliteSqlDb } from '../../src/server/db/communicationRepo';
import { V2Repository } from '../../src/server/db/v2Repo';
import { DEFAULT_V2_SITE_CONFIG } from '../../src/shared/v2Defaults';
import { DEFAULT_ADMIN_LOGIN_APPEARANCE } from '../../src/shared/adminAuth';
import { SEED_ARTICLES, SEED_DOCUMENTS, SEED_PHOTOS, SEED_VIDEOS } from '../../src/shared/defaults';

function withTempDb(fn: (dbPath: string) => void | Promise<void>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salikram-cleanup-test-'));
  const dbPath = path.join(dir, 'test.db');
  return Promise.resolve(fn(dbPath)).finally(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test('1. Fresh local SQLite DB starts free of fictional sample records without SEED_DEMO_DATA=1', async () => {
  await withTempDb(async (dbPath) => {
    const prevFlag = process.env.SEED_DEMO_DATA;
    delete process.env.SEED_DEMO_DATA;
    try {
      const repo = new SqliteCmsRepository(dbPath);
      assert.equal((await repo.listArticles()).length, 0);
      assert.equal((await repo.listVideos(true)).length, 0);
      assert.equal((await repo.listGalleryAlbums(true)).length, 0);
      assert.equal((await repo.listDocuments(true)).length, 0);
      assert.equal((await repo.listMedia()).length, 0);
      assert.equal((await repo.listComments()).length, 0);
      assert.equal((await repo.listMessages()).length, 0);
      assert.equal((await repo.listSubscribers()).length, 0);
      assert.equal((await repo.listAnnouncements()).length, 0);
      assert.equal((await repo.listAdSlots()).length, 0);
      assert.equal((await repo.listAuditLogs()).length, 0);
      // Structural owner record & core pages remain intact
      const users = await repo.listUsers();
      assert.ok(users.length >= 1 && users[0].role === 'owner');
      assert.ok((await repo.listPages()).length >= 2);
      repo.getRawDb().close();
    } finally {
      if (prevFlag !== undefined) process.env.SEED_DEMO_DATA = prevFlag;
    }
  });

  // Public app runtime must never import or fall back to V2_PREVIEW_* sample fixtures
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/v2/V2PublicApp.tsx'), 'utf8');
  assert.equal(/V2_PREVIEW_/.test(appSrc), false, 'V2PublicApp.tsx must not reference V2_PREVIEW_*');
  assert.equal(/allowSeedFallback/.test(appSrc), false, 'V2PublicApp.tsx must not contain seed fallback logic');
});

test('2. Genuine CMS content persists across reopen and cleanupUntouchedDemoRecords protects modified/user records', async () => {
  await withTempDb(async (dbPath) => {
    const prevFlag = process.env.SEED_DEMO_DATA;
    process.env.SEED_DEMO_DATA = '1';
    try {
      const repo1 = new SqliteCmsRepository(dbPath);
      // Modify one seeded article so cleanup must preserve it
      const seed0 = SEED_ARTICLES[0];
      await repo1.upsertArticle({
        ...seed0,
        title: 'My Genuine Edited Title',
      });
      // Add a brand new user article
      await repo1.upsertArticle({
        id: 'art-genuine-1',
        slug: 'my-real-essay',
        title: 'My Real Essay',
        excerpt: 'Genuine writing.',
        bodyHtml: '<p>Real content.</p>',
        category: 'Reflections',
        tags: [],
        coverImage: '',
        coverCrop: 'center',
        authorName: 'Salikram Timalsina',
        status: 'published',
        featured: false,
        readingTime: '1 min read',
        views: 0,
        commentsEnabled: true,
        publishedAt: '2026-12-25',
        createdAt: '2026-12-25T00:00:00Z',
        updatedAt: '2026-12-25T00:00:00Z',
      });
      repo1.getRawDb().close();

      // Run cleanup -> must create backup, remove untouched seed rows, keep modified + genuine articles & owner
      const res = cleanupUntouchedDemoRecords(dbPath);
      assert.ok(res.backupPath && fs.existsSync(res.backupPath), 'Backup DB file must be created before cleanup');
      assert.ok(res.totalRemoved > 0);
      assert.equal(res.removedByTable.articles, SEED_ARTICLES.length - 1);

      // Re-run cleanup -> must be idempotent
      const second = cleanupUntouchedDemoRecords(dbPath);
      assert.equal(second.totalRemoved, 0);

      // Reopen DB and verify genuine + modified content persisted
      const repo2 = new SqliteCmsRepository(dbPath);
      const arts = await repo2.listArticles();
      assert.equal(arts.length, 2);
      assert.ok(arts.some((a) => a.title === 'My Genuine Edited Title'));
      assert.ok(arts.some((a) => a.slug === 'my-real-essay'));
      assert.ok((await repo2.listUsers()).some((u) => u.role === 'owner'));
      repo2.getRawDb().close();
    } finally {
      if (prevFlag === undefined) delete process.env.SEED_DEMO_DATA;
      else process.env.SEED_DEMO_DATA = prevFlag;
    }
  });
});

test('3. Asset importer validates manifest.json and assigns all required destinations while keeping portrait-source and optional media separate', () => {
  const validManifest = {
    brand: { primary: 'brand/portrait.png', app: 'brand/app.png' },
    photos: [
      { url: '/salikram/photos/snow-shadow.webp', alt: 'Mountain valley', location: 'On the way to Mustang', caption: 'Grade 12 tour, on the way to Mustang, March 2020' },
      { url: '/salikram/photos/temple.webp', alt: 'Temple', caption: 'Temple' },
    ],
    films: [{ url: '/salikram/films/valley-mist.mp4', poster: '/salikram/films/valley-mist.webp' }],
    portraitSource: '/salikram/brand/portrait-source.webp',
  };
  const report = parseAndValidateManifestJson(validManifest);
  assert.equal(report.ok, true);
  assert.equal(report.brandCount, 2);
  assert.equal(report.photoCount, 2);
  assert.equal(report.filmCount, 1);
  assert.equal(report.portraitSource, 'brand/portrait-source.webp');

  const badReport = parseAndValidateManifestJson({ brand: { evil: '../../etc/passwd' } });
  assert.equal(badReport.ok, false);
  assert.ok(badReport.errors.length >= 1);

  const stage = buildDraftPatchFromManifestAssignments(DEFAULT_V2_SITE_CONFIG, [
    { relativePath: 'brand/admin.png', mediaUrl: 'https://media.example.com/admin.png' },
    { relativePath: 'brand/app.png', mediaUrl: 'https://media.example.com/app.png' },
    { relativePath: 'brand/favicon.png', mediaUrl: 'https://media.example.com/favicon.png' },
    { relativePath: 'brand/portrait-source.webp', mediaUrl: 'https://media.example.com/source.webp' },
    { relativePath: 'photos/snow-shadow.webp', mediaUrl: 'https://media.example.com/login-desktop.webp' },
    { relativePath: 'photos/tree-sky.webp', mediaUrl: 'https://media.example.com/login-mobile.webp' },
    { relativePath: 'photos/misty-village.webp', mediaUrl: 'https://media.example.com/newsletter.webp' },
    { relativePath: 'photos/temple.webp', mediaUrl: 'https://media.example.com/article-fallback.webp' },
    { relativePath: 'photos/paddle.webp', mediaUrl: 'https://media.example.com/lake.webp' },
  ]);

  // All newly fixed destinations assigned on draft
  assert.equal(stage.nextDraft.assets.loginLogoUrl, 'https://media.example.com/admin.png');
  assert.equal(stage.nextDraft.assets.appIconUrl, 'https://media.example.com/app.png');
  assert.equal(stage.nextDraft.assets.faviconUrl, 'https://media.example.com/favicon.png');
  assert.equal(stage.nextDraft.assets.loginBackgroundDesktopUrl, 'https://media.example.com/login-desktop.webp');
  assert.equal(stage.nextDraft.assets.loginBackgroundMobileUrl, 'https://media.example.com/login-mobile.webp');
  assert.equal(stage.nextDraft.assets.newsletterBanner, 'https://media.example.com/newsletter.webp');
  assert.equal(stage.nextDraft.assets.articlesFallbackUrl, 'https://media.example.com/article-fallback.webp');
  assert.equal(stage.nextDraft.assets.travelLakePhotoUrl, 'https://media.example.com/lake.webp');
  assert.equal(stage.loginAppearancePatch.logoUrl, 'https://media.example.com/admin.png');
  assert.equal(stage.loginAppearancePatch.desktopBackgroundUrl, 'https://media.example.com/login-desktop.webp');
  assert.equal(stage.loginAppearancePatch.mobileBackgroundUrl, 'https://media.example.com/login-mobile.webp');

  // Location & caption provenance preserved inside imageFraming (works on both SQLite & D1)
  assert.equal(stage.nextDraft.imageFraming?.loginBackgroundDesktop?.location, 'On the way to Mustang');
  assert.match(stage.nextDraft.imageFraming?.loginBackgroundDesktop?.caption || '', /Grade 12 tour.*March 2020/);

  // portrait-source master stays strictly unassigned (not counted in appliedSlots)
  assert.ok(stage.unassignedOptional.some((u) => u.relativePath === 'brand/portrait-source.webp'));
  assert.equal(stage.appliedSlots.some((s) => s.relativePath === 'brand/portrait-source.webp'), false);
  assert.equal(stage.appliedSlots.some((s) => s.relativePath === 'photos/paddle.webp'), true);
});

test('4. Draft video staging and undo protect published videos and remove only newly staged draft videos', () => {
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/workerApp.ts'), 'utf8');
  for (const [name, src] of [['server.ts', serverSrc], ['workerApp.ts', workerSrc]] as const) {
    assert.ok(src.includes("if (match.status === 'published')"), `${name} must never overwrite published videos during draft staging`);
    assert.ok(src.includes('createdVideoIds'), `${name} must track createdVideoIds for undo`);
    assert.ok(src.includes("if (found && found.status === 'draft')"), `${name} must only delete draft videos during undo`);
    assert.ok(src.includes('previousLoginAppearance'), `${name} must support login appearance undo`);
  }
});

test('5. Welcome auto-entry respects skipNext preference and performs no side effects inside state updaters', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'src/client/v2/pages/V2WelcomePage.tsx'), 'utf8');
  assert.ok(src.includes('skipNextRef.current'), 'Welcome timer must read skipNextRef.current');
  assert.ok(src.includes('elapsedRef.current'), 'Welcome timer must track elapsed time in ref');
  assert.equal(src.includes('handleEnter(false)'), false, 'Auto-entry must never hardcode handleEnter(false)');
  assert.equal(/setElapsedMs\s*\(\s*\([^)]*\)\s*=>/.test(src), false, 'setElapsedMs must receive pure numeric value, not side-effect updater');
});

test('6. Mobile & desktop branding has no ST monogram fallback and keeps circular portrait proportions', () => {
  assert.equal(DEFAULT_ADMIN_LOGIN_APPEARANCE.logoUrl, '');
  assert.equal(DEFAULT_V2_SITE_CONFIG.about.profileImage, '');
  assert.equal(DEFAULT_V2_SITE_CONFIG.assets.adminAvatar, '');

  const brandSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/v2/components/V2BrandMark.tsx'), 'utf8');
  assert.ok(brandSrc.includes('rounded-full aspect-square object-cover object-top'));
  assert.equal(brandSrc.includes('>ST<'), false);

  const emailSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/authEmails.ts'), 'utf8');
  assert.ok(emailSrc.includes('border-radius:50%'));
  assert.ok(emailSrc.includes('width="44" height="44"'));
});

test('7. Production and development isolation remains enforced', () => {
  const wranglerSrc = fs.readFileSync(path.resolve(process.cwd(), 'wrangler.toml'), 'utf8');
  assert.match(wranglerSrc, /ADMIN_AUTH_MODE\s*=\s*"native"/);

  const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/workerApp.ts'), 'utf8');
  assert.equal(workerSrc.includes('cleanupUntouchedDemoRecords'), false, 'Local SQLite cleanup must never run inside Worker/D1');

  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.ok(viteSrc.includes('assets/aistudio'), 'Production Vite build must exclude assets/aistudio reference media');

  const gitignoreSrc = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  assert.ok(gitignoreSrc.includes('public/salikram'));
});

test('8. Original supplied manifest.json validates with zero errors and brand/favicon.ico is supported without overwriting favicon.png', () => {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/aistudio/manifest_88132570.json');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const report = parseAndValidateManifestJson(raw);

  assert.equal(report.ok, true, `Expected zero errors, got: ${report.errors.join('; ')}`);
  assert.equal(report.errors.length, 0);
  assert.equal(report.warnings.length, 0);
  assert.equal(report.brandCount, 15);
  assert.equal(report.photoCount, 33);
  assert.equal(report.filmCount, 4);
  assert.equal(report.portraitSource, 'brand/portrait-source.webp');

  // Traversal attacks with /salikram/ prefix must still be rejected
  const traversal = parseAndValidateManifestJson({
    brand: { bad1: '/salikram/../secret.png', bad2: '/etc/passwd', bad3: 'salikram/brand/../../x.png' },
  });
  assert.equal(traversal.ok, false);
  assert.equal(traversal.errors.length, 3);

  // brand/favicon.ico is recognized as optional legacy fallback without overwriting PNG faviconUrl
  const icoTarget = resolveManifestTarget('brand/favicon.ico');
  assert.ok(icoTarget && icoTarget.kind === 'brand');
  const stage = buildDraftPatchFromManifestAssignments(DEFAULT_V2_SITE_CONFIG, [
    { relativePath: 'brand/favicon.png', mediaUrl: 'https://media.example.com/favicon.png' },
    { relativePath: 'brand/favicon.ico', mediaUrl: 'https://media.example.com/favicon.ico' },
  ]);
  assert.equal(stage.nextDraft.assets.faviconUrl, 'https://media.example.com/favicon.png');
  assert.equal(stage.nextDraft.assets.faviconIcoUrl, 'https://media.example.com/favicon.ico');
  assert.equal(stage.skippedSlots.length, 0);
});

test('9. Cleanup compares full editable fields across tables and dev endpoint is strictly blocked in production / Workers', async () => {
  await withTempDb(async (dbPath) => {
    const prevFlag = process.env.SEED_DEMO_DATA;
    process.env.SEED_DEMO_DATA = '1';
    try {
      const repo1 = new SqliteCmsRepository(dbPath);
      // Edit a non-title editable field on each type — cleanup must preserve all of them
      await repo1.upsertArticle({ ...SEED_ARTICLES[0], excerpt: 'Edited excerpt only.' });
      await repo1.upsertVideo({ ...SEED_VIDEOS[0], description: 'Edited video description.' });
      await repo1.upsertDocument({ ...SEED_DOCUMENTS[0], version: '2.0' });
      await repo1.upsertGalleryPhoto({ ...SEED_PHOTOS[0], caption: 'Edited caption text.' });
      repo1.getRawDb().close();

      const res = cleanupUntouchedDemoRecords(dbPath);
      assert.ok(res.backupPath && fs.existsSync(res.backupPath));
      assert.equal(res.removedByTable.articles, SEED_ARTICLES.length - 1);
      assert.equal(res.removedByTable.videos, SEED_VIDEOS.length - 1);
      assert.equal(res.removedByTable.documents, SEED_DOCUMENTS.length - 1);
      assert.equal(res.removedByTable.gallery_photos, SEED_PHOTOS.length - 1);

      // Re-run is idempotent
      const res2 = cleanupUntouchedDemoRecords(dbPath);
      assert.equal(res2.totalRemoved, 0);

      const repo2 = new SqliteCmsRepository(dbPath);
      assert.equal((await repo2.listArticles()).length, 1);
      assert.equal((await repo2.listVideos(true)).length, 1);
      assert.equal((await repo2.listDocuments(true)).length, 1);
      assert.equal((await repo2.listGalleryAlbums(true)).length, 1, 'Seed album holding modified photo must remain');
      repo2.getRawDb().close();
    } finally {
      if (prevFlag === undefined) delete process.env.SEED_DEMO_DATA;
      else process.env.SEED_DEMO_DATA = prevFlag;
    }
  });

  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes("'/api/admin/dev/cleanup-sample-data'"));
  assert.ok(serverSrc.includes('if (IS_PROD || !ALLOW_PREVIEW_ADMIN)'));
  const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/workerApp.ts'), 'utf8');
  assert.equal(workerSrc.includes('cleanup-sample-data'), false, 'Cleanup endpoint must never exist in Worker/D1');
  const modulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/pages/AdminModules.tsx'), 'utf8');
  assert.ok(modulesSrc.includes('Clean Preview Sample Data'));
  assert.ok(modulesSrc.includes('import.meta.env.DEV'));
});

test('10. Local preview uploads are isolated outside public/ and excluded from Git and production builds', () => {
  const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes("'data/preview-uploads'"), 'server.ts must store dev uploads in data/preview-uploads');
  assert.equal(serverSrc.includes("'public/uploads'"), false, 'server.ts must not store dev uploads in public/uploads');
  assert.ok(serverSrc.includes('if (!IS_PROD)'), 'server.ts must only serve /uploads in dev mode');

  const viteSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
  for (const excluded of ['assets/aistudio', 'uploads', 'salikram']) {
    assert.ok(viteSrc.includes(excluded), `vite.config.ts must exclude ${excluded} from dist/`);
  }

  const gitignoreSrc = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  assert.ok(gitignoreSrc.includes('public/uploads/'));
  assert.ok(gitignoreSrc.includes('preview-uploads/'));
  assert.ok(gitignoreSrc.includes('*.backup-*.db'));
});

test('11. Imported newsletter banner, login assets, Apply/Undo action, and metadata reload are connected', () => {
  const homeSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/v2/pages/V2HomePage.tsx'), 'utf8');
  assert.ok(homeSrc.includes('identity.newsletterBannerUrl'), 'V2HomePage must render newsletterBannerUrl');

  const authSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/admin/AdminAuthPages.tsx'), 'utf8');
  assert.ok(authSrc.includes('appearance.desktopBackgroundUrl'));
  assert.ok(authSrc.includes('appearance.mobileBackgroundUrl'));
  assert.ok(authSrc.includes('appearance.logoUrl'));

  const loginPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/admin/AdminLoginAppearancePage.tsx'), 'utf8');
  assert.ok(loginPageSrc.includes('Apply Staged Login Appearance'));
  assert.ok(loginPageSrc.includes('handleUndoApplied'));
  assert.ok(loginPageSrc.includes('loginBackgroundDesktopUrl'));
  assert.ok(loginPageSrc.includes('loginBackgroundMobileUrl'));
  assert.ok(loginPageSrc.includes('loginLogoUrl'));

  const importerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/admin/SalikramAssetImporter.tsx'), 'utf8');
  assert.ok(importerSrc.includes('savedFraming?.altText'));
  assert.ok(importerSrc.includes('savedFraming?.caption'));
  assert.ok(importerSrc.includes('savedFraming?.location'));
  assert.ok(importerSrc.includes('missingOptionalFiles'));
});

test('12. Supplied hashed asset matcher, isolated import/stage pipeline, Worker guard, and one-click CMS button', async () => {
  // Matcher maps real hashed assets accurately and rejects reference screenshots & traversal attempts
  assert.equal(matchSuppliedHashedFilenameToManifestPath('portrait_b0832c2c.png'), 'brand/portrait.png');
  assert.equal(matchSuppliedHashedFilenameToManifestPath('welcome-ridges_a1700641.webp'), 'photos/welcome-ridges.webp');
  assert.equal(matchSuppliedHashedFilenameToManifestPath('valley-mist_c21bbea3.mp4'), 'films/valley-mist.mp4');
  assert.equal(matchSuppliedHashedFilenameToManifestPath('portrait-source_1234abcd.webp'), 'brand/portrait-source.webp');
  assert.equal(matchSuppliedHashedFilenameToManifestPath('01-Welcome_245ca659.png'), null);
  assert.equal(matchSuppliedHashedFilenameToManifestPath('sample_admin_dashboard_ea140310.png'), null);
  assert.equal(matchSuppliedHashedFilenameToManifestPath('manifest_88132570.json'), null);
  assert.equal(matchSuppliedHashedFilenameToManifestPath('../portrait_b0832c2c.png'), null);

  // Scan verifies all 51 supplied manifest binaries are detected cleanly
  const scan = await scanSuppliedAssetsPack();
  assert.equal(scan.available, true);
  assert.equal(scan.manifestValid, true);
  assert.equal(scan.totalMatched, 51);
  assert.equal(scan.missingRequired.length, 0);
  assert.equal(scan.photoCount, 33);
  assert.equal(scan.filmCount, 4);
  assert.equal(scan.posterCount, 4);
  assert.equal(scan.masterCount, 1);

  // Run import/stage against isolated temp SQLite DB + temp uploads folder (draft-only mode)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salikram-supplied-import-'));
  const tmpDb = path.join(tmpDir, 'preview.db');
  const tmpUploads = path.join(tmpDir, 'uploads');
  try {
    const repo = new SqliteCmsRepository(tmpDb);
    const v2Repo = new V2Repository(createSqliteSqlDb(repo.getRawDb()));
    const initialLive = (await v2Repo.getSiteConfigBundle()).liveConfig;

    const first = await importAndStageSuppliedAssets({
      repo,
      uploadsDir: tmpUploads,
      dbFilePath: tmpDb,
      applyIdentityPreset: true,
      applyToLiveDevPreview: false,
    });
    assert.equal(first.ok, true);
    assert.ok(first.backupPath && fs.existsSync(path.resolve(process.cwd(), first.backupPath)));
    assert.equal(first.importedCount, 51);
    assert.equal(first.failedCount, 0);
    assert.equal(first.createdVideoIds.length, 4);
    assert.ok(first.unassignedOptional.some((u) => u.relativePath === 'brand/portrait-source.webp'));
    assert.equal(first.appliedSlots.some((s) => s.relativePath === 'brand/portrait-source.webp'), false);

    // Draft-only staging must apply Site Identity preset to draft without mutating live config
    const bundle = await v2Repo.getSiteConfigBundle();
    assert.equal(bundle.draftConfig.siteDisplayName, PERSONAL_SITE_IDENTITY_PRESET.siteDisplayName);
    assert.equal(bundle.draftConfig.tagline, PERSONAL_SITE_IDENTITY_PRESET.tagline);
    assert.equal(bundle.draftConfig.publicContactEmail, 'info@salikramtimalsina.com.np');
    assert.equal(bundle.draftConfig.welcome.autoEntrySeconds, 3);
    assert.equal(bundle.draftConfig.welcome.showMainPortrait, false);
    assert.equal(bundle.liveConfig.assets.primaryLogoUrl, initialLive.assets.primaryLogoUrl);

    // All 4 created videos are drafts
    const videos = await repo.listVideos(true);
    assert.equal(videos.length, 4);
    assert.ok(videos.every((v) => v.status === 'draft'));

    // Second run must deduplicate cleanly without re-importing or duplicating videos
    const second = await importAndStageSuppliedAssets({
      repo,
      uploadsDir: tmpUploads,
      dbFilePath: tmpDb,
      applyIdentityPreset: true,
      applyToLiveDevPreview: false,
    });
    assert.equal(second.importedCount, 0);
    assert.equal(second.alreadyExistingCount, 51);
    assert.equal(second.createdVideoIds.length, 0);
    repo.getRawDb().close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Worker must never expose dev-only supplied-assets endpoints
  const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/workerApp.ts'), 'utf8');
  assert.equal(workerSrc.includes('supplied-assets-status'), false);
  assert.equal(workerSrc.includes('import-supplied-assets'), false);

  // CMS UI exposes exact requested primary button label
  const importerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/admin/SalikramAssetImporter.tsx'), 'utf8');
  assert.ok(importerSrc.includes('Apply Complete Personalisation'));
});

test('13. Complete first-draft personalisation populates all 4 albums (33 photos), 4 films, Kalinchok & Mustang separation, and persists subsequent CMS edits', async () => {
  const { ensureInitialPersonalisedPreviewOnce } = await import('../../src/server/devSuppliedAssets');
  const { FIRST_DRAFT_PERSONALISATION_VERSION } = await import('../../src/shared/salikramPersonalisation');
  const { V2_BASE_DICT } = await import('../../src/shared/v2I18nDict');

  // Nepali name spelling and removal of ST monogram on learning resources & brand mark
  assert.equal(V2_BASE_DICT.ne['brand.name'], 'सालिकराम तिमल्सिना');
  const resourcesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/v2/pages/V2LearningResourcesPage.tsx'), 'utf8');
  assert.equal(resourcesSrc.includes('>ST<'), false);
  const maintSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/client/components/MaintenanceView.tsx'), 'utf8');
  assert.ok(maintSrc.includes('logoUrl={settings.templateDesign?.identity?.logoUrl}'));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salikram-first-draft-'));
  const tmpDb = path.join(tmpDir, 'preview.db');
  const tmpUploads = path.join(tmpDir, 'uploads');
  try {
    const repo = new SqliteCmsRepository(tmpDb);
    const firstRun = await ensureInitialPersonalisedPreviewOnce({
      repo,
      uploadsDir: tmpUploads,
      dbFilePath: tmpDb,
    });
    assert.equal(firstRun.ok, true);
    assert.equal(firstRun.skipped, false);

    const v2Repo = new V2Repository(createSqliteSqlDb(repo.getRawDb()));
    const bundle = await v2Repo.getSiteConfigBundle();
    assert.equal(bundle.liveConfig.personalisationVersion, FIRST_DRAFT_PERSONALISATION_VERSION);
    assert.equal(bundle.liveConfig.welcome.showMainPortrait, true);
    assert.ok(bundle.liveConfig.assets.travelPanoramaUrl);
    assert.ok(bundle.liveConfig.assets.travelCliffPhotoUrl);
    assert.ok(bundle.liveConfig.assets.travelLakePhotoUrl);
    assert.ok(bundle.liveConfig.assets.cultureGalleryPhotoUrl);
    assert.ok(bundle.liveConfig.assets.mountainGalleryPhotoUrl);
    assert.ok(bundle.liveConfig.assets.personalSpacePhotoUrl);
    assert.ok(bundle.liveConfig.assets.aboutStepsPhotoUrl);
    assert.ok(bundle.liveConfig.assets.literaturePortraitUrl);
    assert.equal(bundle.liveConfig.about.profileImage !== '', true);

    const albums = await repo.listGalleryAlbums(true);
    const photos = await repo.listGalleryPhotos();
    const videos = await repo.listVideos(true);
    const travel = await v2Repo.listTravel(true);
    const lifeLately = await v2Repo.listLifeLately(true);
    const articles = await repo.listArticles();
    const literature = await v2Repo.listLiterature(true);

    assert.equal(albums.length, 4);
    assert.equal(photos.length, 33);
    assert.equal(videos.length, 4);
    assert.equal(travel.length, 2);
    assert.ok(travel.some((t) => t.name === 'Kalinchok' && /17.*18 January 2026/.test(t.summary)));
    assert.ok(travel.some((t) => /Mustang/.test(t.name) && /March 2020/.test(t.summary)));
    assert.equal(lifeLately.length, 4);
    assert.equal(lifeLately.some((l) => l.itemType === 'reading' || l.itemType === 'listening'), false);
    assert.ok(articles.length >= 1);
    assert.ok(literature.length >= 1);

    // Simulate owner editing Site Identity tagline in CMS and restarting server -> must NOT overwrite
    const customTagline = 'My custom CMS tagline edited after draft';
    await v2Repo.publishSiteConfig({ ...bundle.liveConfig, tagline: customTagline }, 'iamsalikram2057@gmail.com', 'Owner edit');
    const secondRun = await ensureInitialPersonalisedPreviewOnce({
      repo,
      uploadsDir: tmpUploads,
      dbFilePath: tmpDb,
    });
    assert.equal(secondRun.skipped, true);
    const afterRestart = await v2Repo.getSiteConfigBundle();
    assert.equal(afterRestart.liveConfig.tagline, customTagline);

    repo.getRawDb().close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


