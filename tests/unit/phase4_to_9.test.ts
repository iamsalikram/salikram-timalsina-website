import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_SETTINGS, SEED_ARTICLES, SEED_DOCUMENTS, SEED_VIDEOS } from '../../src/shared/defaults';
import { mergeTemplateDesign } from '../../src/shared/templateDefaults';
import {
  documentMatchesSearch,
  extractDocumentMeta,
  resolveDocumentDownloadTarget,
  serializeDocumentMeta,
} from '../../src/shared/documentMeta';
import { buildRouteSeoData, injectSeoIntoHtml } from '../../src/shared/seoServer';
import { aggregateRealAnalytics, resolveKathmanduDateRange, type AnalyticsEventRow } from '../../src/shared/cmsLogic';
import { scanDemoCandidates } from '../../src/shared/demoCleanup';

test('Phase 4A: mergeTemplateDesign preserves identity defaults and supports overrides', () => {
  const merged = mergeTemplateDesign(
    {
      identity: {
        siteName: 'Salikram Official',
        personalName: 'Salikram Timalsina',
        shortName: 'Salikram',
        initials: 'ST',
        tagline: 'Small consistent wins.',
        logoUrl: '/media/brand-light.png',
        darkLogoUrl: '/media/brand-dark.png',
        faviconUrl: '/media/favicon.png',
        socialPreviewImage: '/media/og.png',
        authorPhotoUrl: '/media/portrait.png',
        authorRoleTitle: 'Writer & Educator',
        authorSignatureText: '— Salikram Timalsina',
      },
    },
    DEFAULT_SITE_SETTINGS
  );

  assert.equal(merged.identity.logoUrl, '/media/brand-light.png');
  assert.equal(merged.identity.darkLogoUrl, '/media/brand-dark.png');
  assert.equal(merged.footer.autoCopyrightYear, true);
  assert.equal(merged.header.showLogo, true);
});

test('Phase 4D: documentMeta serializes multi-file attachments, filters Nepali UTF-8 queries, and resolves attachment downloads', () => {
  const doc = {
    ...SEED_DOCUMENTS[0],
    educationLevel: 'Grade 10 (SEE)',
    grade: 'Grade 10',
    subject: 'नेपाली व्याकरण र रचना',
    topic: 'सामाजिक अध्ययन नोट्स',
    language: 'Nepali / English',
    files: [
      {
        id: 'att-1',
        title: 'Chapter 1 Summary',
        fileName: 'chapter-1.pdf',
        fileType: 'PDF' as const,
        fileSize: '1.2 MB',
        fileUrl: '/media/chapter-1.pdf',
        allowPreview: true,
        allowDownload: true,
        order: 1,
        visible: true,
      },
      {
        id: 'att-2',
        title: 'Teacher Key (Hidden Download)',
        fileName: 'teacher-key.docx',
        fileType: 'DOCX' as const,
        fileSize: '420 KB',
        fileUrl: '/media/teacher-key.docx',
        allowPreview: true,
        allowDownload: false,
        order: 2,
        visible: true,
      },
    ],
  };

  const json = serializeDocumentMeta(doc);
  const parsed = extractDocumentMeta(json);
  assert.equal(parsed.educationLevel, 'Grade 10 (SEE)');
  assert.equal(parsed.files?.length, 2);
  assert.equal(parsed.files?.[1].allowDownload, false);

  assert.equal(documentMatchesSearch(doc, 'नेपाली व्याकरण'), true);
  assert.equal(documentMatchesSearch(doc, 'सामाजिक अध्ययन'), true);
  assert.equal(documentMatchesSearch(doc, 'unrelated-query-xyz'), false);

  const firstTarget = resolveDocumentDownloadTarget(doc, 'att-1');
  assert.equal(firstTarget?.fileName, 'chapter-1.pdf');
  const blockedTarget = resolveDocumentDownloadTarget(doc, 'att-2');
  assert.equal(blockedTarget, null);
});

test('Phase 5: buildRouteSeoData + injectSeoIntoHtml emit canonical, verification tags, Article JSON-LD, and noindex rules', () => {
  const settings = {
    ...DEFAULT_SITE_SETTINGS,
    seoConfig: {
      defaultTitleSuffix: 'Salikram Timalsina',
      defaultDescription: 'Official personal website of Salikram Timalsina.',
      googleVerificationCode: 'g-verify-12345',
      bingVerificationCode: 'b-verify-67890',
      twitterHandle: '@salikram',
      enableJsonLd: true,
      noindexPaths: ['/private-draft'],
    },
  };

  const articleSeo = buildRouteSeoData({
    pathname: `/articles/${SEED_ARTICLES[0].slug}`,
    settings,
    article: SEED_ARTICLES[0],
  });

  assert.equal(articleSeo.robots, 'index, follow');
  assert.equal(articleSeo.googleVerificationCode, 'g-verify-12345');
  assert.equal(articleSeo.bingVerificationCode, 'b-verify-67890');
  const graph = (articleSeo.jsonLd?.['@graph'] as Array<Record<string, unknown>>) || [];
  assert.ok(graph.some((node) => node['@type'] === 'Article'));
  assert.ok(graph.some((node) => node['@type'] === 'Person'));

  const baseHtml = '<!doctype html><html><head><title>Placeholder</title></head><body><div id="root"></div></body></html>';
  const renderedHtml = injectSeoIntoHtml(baseHtml, articleSeo);
  assert.match(renderedHtml, /google-site-verification" content="g-verify-12345"/);
  assert.match(renderedHtml, /msvalidate\.01" content="b-verify-67890"/);
  assert.match(renderedHtml, /data-cms-jsonld="1"/);

  const adminSeo = buildRouteSeoData({ pathname: '/admin/articles', settings });
  assert.equal(adminSeo.robots, 'noindex, nofollow');

  const customNoindexSeo = buildRouteSeoData({ pathname: '/private-draft', settings });
  assert.equal(customNoindexSeo.robots, 'noindex, nofollow');
});

test('Phase 6: Kathmandu (+05:45) date ranges & real analytics separate pageviews from engagement events', () => {
  const fixedNowMs = Date.parse('2026-12-20T12:00:00+05:45');
  const today = resolveKathmanduDateRange({ range: 'today' }, fixedNowMs);
  assert.equal(today.startYmd, '2026-12-20');
  assert.equal(today.endYmd, '2026-12-20');

  const yesterday = resolveKathmanduDateRange({ range: 'yesterday' }, fixedNowMs);
  assert.equal(yesterday.startYmd, '2026-12-19');

  const custom = resolveKathmanduDateRange({ range: 'custom', start: '2026-12-18', end: '2026-12-10' }, fixedNowMs);
  assert.equal(custom.startYmd, '2026-12-10');
  assert.equal(custom.endYmd, '2026-12-18');

  const events: AnalyticsEventRow[] = [
    {
      id: 'ev-1',
      eventType: 'pageview',
      path: '/',
      visitorHash: 'v-a',
      referrerSource: 'Direct',
      deviceType: 'Desktop',
      durationSeconds: 45,
      createdAt: '2026-12-20T10:00:00+05:45',
    },
    {
      id: 'ev-2',
      eventType: 'video_play',
      path: `/videos/${SEED_VIDEOS[0].slug}`,
      entityType: 'video',
      entitySlug: SEED_VIDEOS[0].slug,
      visitorHash: 'v-a',
      referrerSource: 'Direct',
      deviceType: 'Desktop',
      durationSeconds: 0,
      createdAt: '2026-12-20T10:01:00+05:45',
    },
    {
      id: 'ev-3',
      eventType: 'document_download',
      path: `/documents/${SEED_DOCUMENTS[0].slug}`,
      entityType: 'document',
      entitySlug: SEED_DOCUMENTS[0].slug,
      visitorHash: 'v-a',
      referrerSource: 'Direct',
      deviceType: 'Desktop',
      durationSeconds: 0,
      createdAt: '2026-12-20T10:02:00+05:45',
    },
    {
      id: 'ev-4',
      eventType: 'pageview',
      path: '/about',
      visitorHash: 'v-b',
      referrerSource: 'Google Search',
      deviceType: 'Mobile',
      durationSeconds: 95,
      createdAt: '2026-12-18T11:00:00+05:45',
    },
  ];

  const todayReport = aggregateRealAnalytics(events, [], SEED_ARTICLES, [], fixedNowMs, { range: 'today' });
  assert.equal(todayReport.analytics.pageViews, '1');
  assert.equal(todayReport.analytics.uniqueVisitors, '1');
  assert.equal(todayReport.analytics.interactionCounts?.videoPlays, 1);
  assert.equal(todayReport.analytics.interactionCounts?.documentDownloads, 1);
});

test('Phase 9B: scanDemoCandidates flags seeded sample items without touching real custom content', () => {
  const customArticle = {
    ...SEED_ARTICLES[0],
    id: 'art-real-user-101',
    slug: 'my-real-essay-on-nepal',
    title: 'Original Personal Essay from Author',
  };

  const result = scanDemoCandidates({
    articles: [SEED_ARTICLES[0], customArticle],
    videos: [SEED_VIDEOS[0]],
    albums: [],
    documents: [SEED_DOCUMENTS[0]],
    announcements: [],
    comments: [],
    messages: [],
    subscribers: [],
    adItems: [],
    adSlots: [],
    adCampaigns: [],
    media: [],
  });

  assert.ok(result.candidates.some((c) => c.id === SEED_ARTICLES[0].id));
  assert.ok(!result.candidates.some((c) => c.id === customArticle.id));
  assert.ok(result.candidates.some((c) => c.id === SEED_VIDEOS[0].id));
  assert.ok(result.candidates.some((c) => c.id === SEED_DOCUMENTS[0].id));
});
