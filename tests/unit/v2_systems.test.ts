import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  bsToGregorian,
  buildBsMonthGrid,
  formatBsDate,
  formatTimeInTimezone,
  getDaysInBsMonth,
  getZonedDateParts,
  gregorianToBs,
  inferCityFromTimezone,
  toNepaliDigits,
} from '../../src/shared/bikramSambat';
import { translateV2 } from '../../src/shared/v2I18nDict';
import { createSqliteSqlDb } from '../../src/server/db/communicationRepo';
import { ensureV2SqliteSchema, V2Repository } from '../../src/server/db/v2Repo';
import { handleAdminV2Route, handlePublicV2Route } from '../../src/server/v2Handlers';
import { normalizeLegacyTitle, OFFICIAL_SITE_NAME } from '../../src/shared/seoServer';

test('Bikram Sambat: known landmarks and round-trip accuracy', () => {
  const landmark = gregorianToBs(2026, 12, 22);
  assert.ok(landmark);
  assert.equal(landmark.year, 2083);
  assert.equal(landmark.month, 9); // Poush
  assert.equal(landmark.day, 7);

  const ny2083 = gregorianToBs(2026, 4, 14);
  assert.ok(ny2083);
  assert.equal(ny2083.year, 2083);
  assert.equal(ny2083.month, 1);
  assert.equal(ny2083.day, 1);

  const back = bsToGregorian(2083, 9, 7);
  assert.ok(back);
  assert.equal(back.toISOString().slice(0, 10), '2026-12-22');

  // Out-of-range dates safely return null
  assert.equal(gregorianToBs(1999, 1, 1), null);
  assert.equal(bsToGregorian(2150, 1, 1), null);
});

test('Bikram Sambat: Nepali numerals, formatting, and month grid alignment', () => {
  assert.equal(toNepaliDigits('2083-09-07'), '२०८३-०९-०७');
  const bs = gregorianToBs(2026, 12, 22)!;
  assert.equal(formatBsDate(bs, 'ne', true), '७ पुस २०८३');
  assert.equal(formatBsDate(bs, 'en', false), '7 Poush 2083 BS');

  const dim = getDaysInBsMonth(2083, 9);
  assert.equal(dim, 29);

  const grid = buildBsMonthGrid(2083, 9, bs);
  assert.equal(grid.daysInMonth, 29);
  assert.equal(grid.cells.length % 7, 0);
  const todayCells = grid.cells.filter((c) => c.isToday);
  assert.equal(todayCells.length, 1);
  assert.equal(todayCells[0].day, 7);
});

test('Timezone & DST helpers: Kathmandu quarter-hour offset and city inference', () => {
  const sample = new Date('2026-12-22T03:56:00Z');
  const ktm = getZonedDateParts(sample, 'Asia/Kathmandu');
  assert.equal(ktm.year, 2026);
  assert.equal(ktm.month, 12);
  assert.equal(ktm.day, 22);
  assert.equal(ktm.hour, 9);
  assert.equal(ktm.minute, 41);

  const formatted = formatTimeInTimezone(sample, 'Asia/Kathmandu', { showSeconds: false, hourFormat: '24' });
  assert.equal(formatted, '09:41');
  assert.equal(inferCityFromTimezone('Asia/Kathmandu'), 'Kathmandu');
  assert.equal(inferCityFromTimezone('Asia/Katmandu'), 'Kathmandu');
  assert.equal(inferCityFromTimezone('America/New_York'), 'New York');
});

test('Bilingual dictionary: EN/NE lookup and admin overrides', () => {
  assert.equal(translateV2('nav.home', 'en'), 'Home');
  assert.equal(translateV2('nav.home', 'ne'), 'गृहपृष्ठ');
  assert.equal(translateV2('nav.home', 'en', { en: { 'nav.home': 'Start' }, ne: {} }), 'Start');
  assert.equal(translateV2('nonexistent.key', 'en'), 'nonexistent.key');
});

test('V2Repository: single-website draft save, publish live, revision history & CRUD', async () => {
  const sqlite = new DatabaseSync(':memory:');
  ensureV2SqliteSchema(sqlite);
  const repo = new V2Repository(createSqliteSqlDb(sqlite));

  // Save draft config without mutating live config_json
  await repo.saveV2DraftConfig(
    {
      publicContactEmail: 'info@salikramtimalsina.com.np',
      welcome: {
        enabled: true,
        eyebrow: "NAMASTE, I'M",
        eyebrowNe: 'नमस्ते, म हुँ',
        headline: 'Draft Headline Test',
        headlineNe: 'सालिकराम तिमल्सिना',
        subtitle: 'Draft subtitle',
        subtitleNe: 'ड्राफ्ट उपशीर्षक',
        ctaLabel: 'Enter Website',
        ctaLabelNe: 'वेबसाइट प्रवेश गर्नुहोस्',
        backgroundImage: '/assets/salikram/welcome/welcome-desktop.webp',
        portraitImage: '/assets/salikram/welcome/welcome-portrait.webp',
        signatureImage: '',
        showSignature: true,
        showClock: true,
        showBsDate: true,
        showWeather: true,
        showSkipOption: true,
        showSocials: true,
      },
    },
    'admin@test',
    'Draft welcome update'
  );
  const afterDraft = await repo.getSiteConfigBundle();
  assert.equal(afterDraft.siteName, 'Salikram Timalsina — Digital Space');
  assert.equal(afterDraft.version, '1.0.0');
  assert.equal(afterDraft.draftConfig.welcome.headline, 'Draft Headline Test');
  assert.notEqual(afterDraft.liveConfig.welcome.headline, 'Draft Headline Test');

  // Publish live promotes draft directly into live config_json
  const published = await repo.publishSiteConfig(afterDraft.draftConfig, 'admin@test', 'Publish welcome live');
  assert.equal(published.liveConfig.welcome.headline, 'Draft Headline Test');
  const afterPublish = await repo.getActiveVersionSummary();
  assert.equal(afterPublish.v2Config.welcome.headline, 'Draft Headline Test');
  assert.equal(afterPublish.v2Config.publicContactEmail, 'info@salikramtimalsina.com.np');

  const revisions = await repo.listVersionRevisions(10);
  assert.ok(revisions.length >= 2);
  assert.equal(revisions[0].action, 'publish');

  // Literature CRUD + like counter
  const lit = await repo.upsertLiterature({
    title: 'Test Poem',
    titleNe: 'परीक्षण कविता',
    genre: 'कविता',
    body: 'First line\nSecond line',
    status: 'published',
    isPoetry: true,
  });
  const pubLit = await repo.listLiterature(false);
  assert.equal(pubLit.length, 1);
  assert.equal(pubLit[0].slug, lit.slug);
  const likes = await repo.likeLiterature(lit.slug);
  assert.equal(likes, 1);

  // Travel CRUD
  await repo.upsertTravel({
    name: 'Mustang',
    nameNe: 'मुस्ताङ',
    latitude: 28.99,
    longitude: 83.85,
    status: 'published',
  });
  assert.equal((await repo.listTravel(false)).length, 1);

  // Social Post CRUD
  await repo.upsertSocialPost({
    platform: 'instagram',
    handle: '@salikramtimalsina',
    caption: 'Sunrise over Kathmandu',
    status: 'published',
  });
  assert.equal((await repo.listSocialPosts(false)).length, 1);

  // Guestbook moderation & email privacy
  const gb = await repo.createGuestbookEntry({
    name: 'Reader One',
    email: 'private-reader@example.com',
    location: 'Pokhara',
    message: 'Great essays!',
  });
  assert.equal((await repo.listGuestbook(true)).length, 0); // pending, not public
  await repo.updateGuestbookEntry(gb.id, { status: 'approved', adminReply: 'Thank you!' });
  const publicGb = await repo.listGuestbook(true);
  assert.equal(publicGb.length, 1);
  assert.equal(publicGb[0].email, undefined, 'Public guestbook must NEVER leak private reader email');
  assert.equal(publicGb[0].adminReply, 'Thank you!');

  // Life Lately CRUD + Translations
  await repo.upsertLifeLately({
    itemType: 'quote',
    title: 'Keep walking',
    status: 'published',
  });
  assert.equal((await repo.listLifeLately(false)).length, 1);

  await repo.upsertTranslation('ne', 'nav.home', 'मुख्य पृष्ठ', 'admin@test');
  const map = await repo.getTranslationsMap();
  assert.equal(map.ne['nav.home'], 'मुख्य पृष्ठ');
});

test('Audit cleanup: legacy version endpoints removed, draft preview isolated, legacy default titles normalized', async () => {
  const sqlite = new DatabaseSync(':memory:');
  ensureV2SqliteSchema(sqlite);
  const v2Repo = new V2Repository(createSqliteSqlDb(sqlite));

  // 1. Removed legacy version switching endpoints return null
  const pubVer = await handlePublicV2Route({
    pathname: '/api/public/version',
    method: 'GET',
    searchParams: new URLSearchParams(),
    v2Repo,
    readJson: async <T>() => ({} as T),
  });
  assert.equal(pubVer, null, '/api/public/version must be removed');

  for (const [method, p] of [
    ['GET', '/api/admin/versions'],
    ['PUT', '/api/admin/versions/draft'],
    ['POST', '/api/admin/versions/publish'],
    ['POST', '/api/admin/versions/rollback'],
    ['POST', '/api/admin/versions/schedule'],
    ['POST', '/api/admin/versions/cancel-schedule'],
  ] as const) {
    const res = await handleAdminV2Route({
      pathname: p,
      method,
      v2Repo,
      actorEmail: 'admin@test',
      readJson: async <T>() => ({} as T),
    });
    assert.equal(res, null, `${method} ${p} must be removed`);
  }

  // 2. Draft preview bundle serves unpublished draft config & content while public bundle stays published-only
  await v2Repo.publishSiteConfig({ publicContactEmail: 'live@salikramtimalsina.com.np' }, 'admin@test', 'Live');
  await v2Repo.saveV2DraftConfig({ publicContactEmail: 'draft@salikramtimalsina.com.np' }, 'admin@test', 'Draft');
  await v2Repo.upsertLiterature({ title: 'Draft Essay', titleNe: 'ड्राफ्ट निबन्ध', genre: 'निबन्ध', body: 'Secret draft', status: 'draft' });
  await v2Repo.createGuestbookEntry({ name: 'Visitor', email: 'secret@example.com', message: 'Pending note' });

  const pubBundleRes = await handlePublicV2Route({
    pathname: '/api/public/v2/bundle',
    method: 'GET',
    searchParams: new URLSearchParams(),
    v2Repo,
    readJson: async <T>() => ({} as T),
  });
  assert.equal(pubBundleRes?.status, 200);
  const pubBundle = pubBundleRes!.body as { config: { publicContactEmail: string }; literature: Array<{ title: string }> };
  assert.equal(pubBundle.config.publicContactEmail, 'live@salikramtimalsina.com.np');
  assert.equal(pubBundle.literature.some((w) => w.title === 'Draft Essay'), false);

  const previewRes = await handleAdminV2Route({
    pathname: '/api/admin/site/preview-bundle',
    method: 'GET',
    v2Repo,
    actorEmail: 'admin@test',
    readJson: async <T>() => ({} as T),
  });
  assert.equal(previewRes?.status, 200);
  assert.equal(previewRes?.headers?.['Cache-Control'], 'no-store');
  const preview = previewRes!.body as {
    isPreviewData: boolean;
    config: { publicContactEmail: string };
    literature: Array<{ title: string }>;
    guestbook: Array<{ email?: string }>;
  };
  assert.equal(preview.isPreviewData, true);
  assert.equal(preview.config.publicContactEmail, 'draft@salikramtimalsina.com.np');
  assert.equal(preview.literature.some((w) => w.title === 'Draft Essay'), true);
  assert.equal(preview.guestbook.every((g) => g.email === undefined), true);

  // 3. Safe legacy default title normalization preserves custom admin-entered titles
  assert.equal(normalizeLegacyTitle('Salikram Timalsina | Official Website'), OFFICIAL_SITE_NAME);
  assert.equal(normalizeLegacyTitle('Salikram Timalsina — Official Website'), OFFICIAL_SITE_NAME);
  assert.equal(normalizeLegacyTitle('Salikram Timalsina'), OFFICIAL_SITE_NAME);
  assert.equal(normalizeLegacyTitle(''), OFFICIAL_SITE_NAME);
  assert.equal(normalizeLegacyTitle('My Custom Brand Title'), 'My Custom Brand Title');
});

test('V2Repository: revision history ordering is deterministic when timestamps are identical', async () => {
  const sqlite = new DatabaseSync(':memory:');
  ensureV2SqliteSchema(sqlite);
  const repo = new V2Repository(createSqliteSqlDb(sqlite));

  // Insert three revisions with the exact same created_at timestamp
  const sharedTimestamp = '2026-12-25T12:00:00.000Z';
  const insertStmt = sqlite.prepare(
    `INSERT INTO website_version_revisions (id, version_key, revision_number, action, snapshot_json, actor_email, note, created_at)
     VALUES (?, 'v2', ?, ?, '{}', 'owner@test', ?, ?)`
  );
  insertStmt.run('rev-a', 101, 'save_draft', 'First in same ms', sharedTimestamp);
  insertStmt.run('rev-c', 103, 'publish', 'Third in same ms', sharedTimestamp);
  insertStmt.run('rev-b', 102, 'save_draft', 'Second in same ms', sharedTimestamp);

  const revisions = await repo.listVersionRevisions(10);
  const tied = revisions.filter((r) => r.createdAt === sharedTimestamp);
  assert.equal(tied.length, 3);
  assert.deepEqual(
    tied.map((r) => r.revisionNumber),
    [103, 102, 101]
  );
  assert.equal(tied[0].action, 'publish');
});

