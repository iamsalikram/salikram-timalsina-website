import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_V2_SITE_CONFIG, mergeV2SiteConfig } from '../../src/shared/v2Defaults';
import {
  applySiteIdentityPatch,
  extractSiteIdentityPatch,
  formatCopyrightText,
  resolveSiteIdentity,
} from '../../src/shared/v2Identity';
import { createSqliteSqlDb } from '../../src/server/db/communicationRepo';
import { ensureV2SqliteSchema, V2Repository } from '../../src/server/db/v2Repo';

test('formatCopyrightText replaces {year} dynamically and preserves custom text', () => {
  assert.equal(
    formatCopyrightText('© {year} Example Person. All rights reserved.', 'Example Person', 2029),
    '© 2029 Example Person. All rights reserved.'
  );
  assert.equal(
    formatCopyrightText('Copyright {YEAR} Custom Brand', 'Custom Brand', 2030),
    'Copyright 2030 Custom Brand'
  );
  assert.equal(
    formatCopyrightText('', 'Jane Doe', 2027),
    '© 2027 Jane Doe. All rights reserved.'
  );
  assert.equal(
    formatCopyrightText('All rights reserved — Static Notice', 'Jane Doe', 2027),
    'All rights reserved — Static Notice'
  );
});

test('resolveSiteIdentity connects every scalar field and branding asset in EN and NE', () => {
  const cfg = mergeV2SiteConfig({
    siteDisplayName: 'Aarav Nepal — Journal',
    personalName: 'Aarav Sharma',
    personalNameNe: 'आरव शर्मा',
    professionalTitle: 'Researcher & Essayist',
    tagline: 'Notes from the foothills.',
    introduction: 'Exploring history, mountains, and classrooms.',
    websiteDescription: 'Independent journal of essays and photographs from Pokhara.',
    publicContactEmail: 'hello@aarav.example',
    publicLocation: 'Pokhara, Nepal',
    copyrightText: '© {year} Aarav Sharma Studio',
    assets: {
      ...DEFAULT_V2_SITE_CONFIG.assets,
      primaryLogoUrl: '/uploads/primary-logo.svg',
      logoLightUrl: '/uploads/light-logo.svg',
      logoDarkUrl: '/uploads/dark-logo.svg',
      welcomeLogoUrl: '/uploads/welcome-logo.svg',
      mobileLogoUrl: '/uploads/mobile-logo.svg',
      footerLogoUrl: '/uploads/footer-logo.svg',
      adminLogoUrl: '/uploads/admin-logo.svg',
      emailLogoUrl: '/uploads/email-logo.svg',
      homepagePortrait: '/uploads/home-portrait.jpg',
      authorAvatar: '/uploads/author-avatar.jpg',
      contactPhoto: '/uploads/contact-photo.jpg',
      adminAvatar: '/uploads/admin-avatar.jpg',
      welcomeBackdrop: '/uploads/welcome-bg.jpg',
      homepageHero: '/uploads/home-hero.jpg',
      signatureSvgUrl: '/uploads/signature.svg',
      faviconUrl: '/uploads/favicon.ico',
      browserIconUrl: '/uploads/icon-192.png',
      appleTouchIconUrl: '/uploads/apple-180.png',
      valleyFooterStrip: '/uploads/valley.jpg',
      socialShareImageUrl: '/uploads/og.jpg',
    },
  });

  const en = resolveSiteIdentity(cfg, undefined, 'en', 2028);
  assert.equal(en.siteDisplayName, 'Aarav Nepal — Journal');
  assert.equal(en.personalName, 'Aarav Sharma');
  assert.equal(en.personalNameNe, 'आरव शर्मा');
  assert.equal(en.displayPersonalName, 'Aarav Sharma');
  assert.equal(en.firstName, 'Aarav');
  assert.equal(en.professionalTitle, 'Researcher & Essayist');
  assert.equal(en.tagline, 'Notes from the foothills.');
  assert.equal(en.introduction, 'Exploring history, mountains, and classrooms.');
  assert.equal(en.websiteDescription, 'Independent journal of essays and photographs from Pokhara.');
  assert.equal(en.publicContactEmail, 'hello@aarav.example');
  assert.equal(en.publicLocation, 'Pokhara, Nepal');
  assert.equal(en.copyrightText, '© 2028 Aarav Sharma Studio');
  assert.equal(en.welcomeHeadline, 'Aarav Sharma');
  assert.equal(en.welcomeSubtitle, 'Exploring history, mountains, and classrooms.');
  assert.equal(en.welcomeBackdropUrl, '/uploads/welcome-bg.jpg');
  assert.equal(en.welcomeLogoUrl, '/uploads/welcome-logo.svg');
  assert.equal(en.headerLogoLightUrl, '/uploads/light-logo.svg');
  assert.equal(en.headerLogoDarkUrl, '/uploads/dark-logo.svg');
  assert.equal(en.mobileLogoUrl, '/uploads/mobile-logo.svg');
  assert.equal(en.footerLogoUrl, '/uploads/footer-logo.svg');
  assert.equal(en.adminLogoUrl, '/uploads/admin-logo.svg');
  assert.equal(en.emailLogoUrl, '/uploads/email-logo.svg');
  assert.equal(en.homepagePortraitUrl, '/uploads/home-portrait.jpg');
  assert.equal(en.authorAvatarUrl, '/uploads/author-avatar.jpg');
  assert.equal(en.contactPhotoUrl, '/uploads/contact-photo.jpg');
  assert.equal(en.adminAvatarUrl, '/uploads/admin-avatar.jpg');
  assert.equal(en.signatureUrl, '/uploads/signature.svg');
  assert.equal(en.faviconUrl, '/uploads/favicon.ico');
  assert.equal(en.browserIconUrl, '/uploads/icon-192.png');
  assert.equal(en.appleTouchIconUrl, '/uploads/apple-180.png');
  assert.equal(en.valleyFooterStripUrl, '/uploads/valley.jpg');
  assert.equal(en.socialShareImageUrl, '/uploads/og.jpg');

  const ne = resolveSiteIdentity(cfg, undefined, 'ne', 2028);
  assert.equal(ne.displayPersonalName, 'आरव शर्मा');
  assert.equal(ne.welcomeHeadlineNe, 'आरव शर्मा');
  assert.equal(ne.firstName, 'आरव');
});

test('extractSiteIdentityPatch excludes unrelated sections and untouched banners', () => {
  const modified = mergeV2SiteConfig({
    siteDisplayName: 'Updated Site Name',
    tagline: 'Updated Tagline',
    welcome: { ...DEFAULT_V2_SITE_CONFIG.welcome, headline: 'UNPUBLISHED WELCOME DRAFT' },
    about: { ...DEFAULT_V2_SITE_CONFIG.about, bio: 'UNPUBLISHED ABOUT DRAFT' },
    assets: {
      ...DEFAULT_V2_SITE_CONFIG.assets,
      logoLightUrl: '/uploads/new-light.svg',
      travelBanner: '/uploads/draft-travel.jpg',
      socialBanner: '/uploads/edited-social.jpg',
    },
  });

  const patch = extractSiteIdentityPatch(modified, { touchedBannerKeys: ['socialBanner'] });
  assert.equal(patch.siteDisplayName, 'Updated Site Name');
  assert.equal(patch.tagline, 'Updated Tagline');
  assert.equal('welcome' in patch, false);
  assert.equal('about' in patch, false);
  assert.equal(patch.assets?.logoLightUrl, '/uploads/new-light.svg');
  assert.equal(patch.assets?.socialBanner, '/uploads/edited-social.jpg');
  assert.equal('travelBanner' in (patch.assets || {}), false);

  const applied = applySiteIdentityPatch(DEFAULT_V2_SITE_CONFIG, patch);
  assert.equal(applied.welcome.headline, DEFAULT_V2_SITE_CONFIG.welcome.headline);
  assert.equal(applied.about.bio, DEFAULT_V2_SITE_CONFIG.about.bio);
  assert.equal(applied.assets.travelBanner, DEFAULT_V2_SITE_CONFIG.assets.travelBanner);
  assert.equal(applied.assets.socialBanner, '/uploads/edited-social.jpg');
});

test('V2Repository.publishSiteIdentity publishes only Site Identity and leaves unrelated drafts unpublished', async () => {
  const sqlite = new DatabaseSync(':memory:');
  ensureV2SqliteSchema(sqlite);
  const repo = new V2Repository(createSqliteSqlDb(sqlite));

  // Save baseline live config
  await repo.publishSiteConfig(
    {
      ...DEFAULT_V2_SITE_CONFIG,
      personalName: 'Live Owner',
      tagline: 'Live Tagline',
      welcome: { ...DEFAULT_V2_SITE_CONFIG.welcome, headline: 'Live Welcome Headline' },
      about: { ...DEFAULT_V2_SITE_CONFIG.about, bio: 'Live Bio' },
      assets: { ...DEFAULT_V2_SITE_CONFIG.assets, travelBanner: '/live-travel.jpg' },
    },
    'owner@test.local',
    'Initial live baseline'
  );

  // Save unrelated draft changes in Welcome, About, and Travel Banner
  await repo.saveV2DraftConfig(
    {
      welcome: { ...DEFAULT_V2_SITE_CONFIG.welcome, headline: 'DRAFT Welcome Headline' },
      about: { ...DEFAULT_V2_SITE_CONFIG.about, bio: 'DRAFT Bio' },
      assets: { ...DEFAULT_V2_SITE_CONFIG.assets, travelBanner: '/draft-travel.jpg' },
    },
    'owner@test.local',
    'Unrelated drafts'
  );

  // Publish Site Identity ONLY
  const result = await repo.publishSiteIdentity(
    {
      siteDisplayName: 'New Live Site Name',
      personalName: 'Updated Public Name',
      personalNameNe: 'अद्यावधिक नाम',
      professionalTitle: 'Updated Title',
      tagline: 'Updated Tagline',
      introduction: 'Updated Introduction',
      websiteDescription: 'Updated Website Description',
      publicLocation: 'Lalitpur, Nepal',
      copyrightText: '© {year} Updated Public Name',
      assets: {
        ...DEFAULT_V2_SITE_CONFIG.assets,
        logoLightUrl: '/uploads/published-light.svg',
        socialShareImageUrl: '/uploads/published-og.jpg',
        travelBanner: undefined as unknown as string,
      },
    },
    'owner@test.local',
    'Publish identity only'
  );

  // Live gets ONLY the identity changes
  assert.equal(result.liveConfig.siteDisplayName, 'New Live Site Name');
  assert.equal(result.liveConfig.personalName, 'Updated Public Name');
  assert.equal(result.liveConfig.personalNameNe, 'अद्यावधिक नाम');
  assert.equal(result.liveConfig.professionalTitle, 'Updated Title');
  assert.equal(result.liveConfig.tagline, 'Updated Tagline');
  assert.equal(result.liveConfig.introduction, 'Updated Introduction');
  assert.equal(result.liveConfig.websiteDescription, 'Updated Website Description');
  assert.equal(result.liveConfig.publicLocation, 'Lalitpur, Nepal');
  assert.equal(result.liveConfig.copyrightText, '© {year} Updated Public Name');
  assert.equal(result.liveConfig.assets.logoLightUrl, '/uploads/published-light.svg');
  assert.equal(result.liveConfig.assets.socialShareImageUrl, '/uploads/published-og.jpg');
  // Unrelated live fields remain unchanged!
  assert.equal(result.liveConfig.welcome.headline, 'Live Welcome Headline');
  assert.equal(result.liveConfig.about.bio, 'Live Bio');
  assert.equal(result.liveConfig.assets.travelBanner, '/live-travel.jpg');

  // Draft gets the identity changes AND keeps all unrelated drafts intact!
  assert.equal(result.draftConfig.personalName, 'Updated Public Name');
  assert.equal(result.draftConfig.welcome.headline, 'DRAFT Welcome Headline');
  assert.equal(result.draftConfig.about.bio, 'DRAFT Bio');
  assert.equal(result.draftConfig.assets.travelBanner, '/draft-travel.jpg');

  // Saving an identity draft also preserves unrelated drafts
  const savedDraft = await repo.saveSiteIdentityDraft(
    { tagline: 'Draft Identity Tagline' },
    'owner@test.local',
    'Save identity draft'
  );
  assert.equal(savedDraft.tagline, 'Draft Identity Tagline');
  assert.equal(savedDraft.welcome.headline, 'DRAFT Welcome Headline');
  assert.equal(savedDraft.about.bio, 'DRAFT Bio');
  assert.equal(savedDraft.assets.travelBanner, '/draft-travel.jpg');

  // Verify live config was NOT affected by saveSiteIdentityDraft
  const liveAfterDraft = (await repo.getSiteConfigBundle()).liveConfig;
  assert.equal(liveAfterDraft.tagline, 'Updated Tagline');
});
