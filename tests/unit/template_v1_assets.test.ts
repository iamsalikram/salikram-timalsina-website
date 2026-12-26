import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_PERMANENT_TEMPLATE_ASSET_URLS,
  SALIKRAM_ASSET_URLS,
  isLegacyTemplateAssetUrl,
  resolveTemplateAsset,
} from '../../src/shared/salikramTemplateAssets';
import {
  DEFAULT_SALIKRAM_V2_CONFIG,
  isGenericSocialUrl,
  getConfiguredVisibleSocialLinks,
  migrateLegacyConfigToTemplateV1,
} from '../../src/shared/salikramTemplate';
import {
  extractSiteIdentityPatch,
  applySiteIdentityPatch,
  resolveSiteIdentity,
} from '../../src/shared/v2Identity';

test('All 50 registered permanent template assets exist in public/assets/salikram/ with zero duplicates', () => {
  assert.equal(ALL_PERMANENT_TEMPLATE_ASSET_URLS.length, 50);
  const hashes = new Set<string>();
  for (const url of ALL_PERMANENT_TEMPLATE_ASSET_URLS) {
    assert.ok(url.startsWith('/assets/salikram/'), `Unexpected non-canonical URL: ${url}`);
    const filePath = path.resolve(process.cwd(), 'public', url.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(filePath), true, `Missing asset on disk: ${filePath}`);
    const buf = fs.readFileSync(filePath);
    assert.ok(buf.length > 0, `Empty asset file: ${filePath}`);
    const digest = crypto.createHash('sha256').update(buf).digest('hex');
    assert.equal(hashes.has(digest), false, `Duplicate binary detected for ${url}`);
    hashes.add(digest);
  }
  assert.equal(hashes.size, 50);
});

test('Obsolete legacy directories and devSuppliedAssets module are fully removed', () => {
  for (const removed of [
    'public/assets/aistudio',
    'public/assets/extracted',
    'public/assets/v2',
    'src/assets/images',
    'src/server/devSuppliedAssets.ts',
  ]) {
    assert.equal(fs.existsSync(path.resolve(process.cwd(), removed)), false, `Should be removed: ${removed}`);
  }
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public/files')), true, 'public/files must be preserved');
});

test('resolveTemplateAsset enforces hidden > custom > original precedence and ignores legacy URLs', () => {
  const original = SALIKRAM_ASSET_URLS.welcome.desktop;
  const custom = 'https://cdn.salikramtimalsina.com.np/custom/banner.webp';

  // Default -> original
  assert.deepEqual(resolveTemplateAsset(original, ''), {
    url: original,
    originalUrl: original,
    state: 'original',
    isHidden: false,
  });
  assert.deepEqual(resolveTemplateAsset(original, undefined), {
    url: original,
    originalUrl: original,
    state: 'original',
    isHidden: false,
  });

  // Legacy URLs -> ignored, fall back to original
  assert.equal(isLegacyTemplateAssetUrl('/assets/extracted/hero_right_scene.png'), true);
  assert.equal(isLegacyTemplateAssetUrl('/assets/v2/himalayan_sunset.jpg'), true);
  assert.equal(isLegacyTemplateAssetUrl('/assets/aistudio/portrait_b0832c2c.png'), true);
  assert.equal(isLegacyTemplateAssetUrl('/uploads/sk-123.webp'), true);
  assert.deepEqual(resolveTemplateAsset(original, '/assets/extracted/hero_right_scene.png'), {
    url: original,
    originalUrl: original,
    state: 'original',
    isHidden: false,
  });

  // Custom URL -> custom
  assert.deepEqual(resolveTemplateAsset(original, custom), {
    url: custom,
    originalUrl: original,
    state: 'custom',
    isHidden: false,
  });

  // Hidden overrides both custom and original
  assert.deepEqual(resolveTemplateAsset(original, custom, { hidden: true }), {
    url: '',
    originalUrl: original,
    state: 'hidden',
    isHidden: true,
  });
  assert.deepEqual(resolveTemplateAsset(original, original, { sourceState: 'hidden' }), {
    url: '',
    originalUrl: original,
    state: 'hidden',
    isHidden: true,
  });
});

test('migrateLegacyConfigToTemplateV1 replaces legacy URLs while preserving custom URLs and hidden flags', () => {
  const customHero = 'https://cdn.salikramtimalsina.com.np/custom/hero.webp';
  const migrated = migrateLegacyConfigToTemplateV1({
    ...DEFAULT_SALIKRAM_V2_CONFIG,
    assets: {
      ...DEFAULT_SALIKRAM_V2_CONFIG.assets,
      homepageHero: customHero,
      primaryLogoUrl: '/assets/extracted/st_badge_navy.png',
    },
    welcome: {
      ...DEFAULT_SALIKRAM_V2_CONFIG.welcome,
      backgroundImage: '/assets/v2/himalayan_sunset.jpg',
    },
    imageFraming: {
      literatureBanner: { hidden: true, sourceState: 'hidden' },
    },
  });

  assert.equal(migrated.assets.homepageHero, customHero);
  assert.equal(migrated.assets.primaryLogoUrl, SALIKRAM_ASSET_URLS.branding.logoPortrait);
  assert.equal(migrated.welcome.backgroundImage, SALIKRAM_ASSET_URLS.welcome.desktop);

  const identity = resolveSiteIdentity(migrated);
  assert.equal(identity.headerLogoLightUrl, SALIKRAM_ASSET_URLS.branding.logoPortrait);
  assert.equal(identity.welcomeDesktopBackdropUrl, SALIKRAM_ASSET_URLS.welcome.desktop);

  // extractSiteIdentityPatch + applySiteIdentityPatch preserve imageFraming hidden state
  const patch = extractSiteIdentityPatch(migrated);
  const applied = applySiteIdentityPatch(DEFAULT_SALIKRAM_V2_CONFIG, patch);
  assert.equal(applied.imageFraming?.literatureBanner?.hidden, true);
});

test('isGenericSocialUrl and getConfiguredVisibleSocialLinks hide unconfigured platform roots', () => {
  assert.equal(isGenericSocialUrl('https://facebook.com'), true);
  assert.equal(isGenericSocialUrl('https://www.instagram.com/'), true);
  assert.equal(isGenericSocialUrl('https://youtube.com'), true);
  assert.equal(isGenericSocialUrl('https://x.com/'), true);
  assert.equal(isGenericSocialUrl(''), true);
  assert.equal(isGenericSocialUrl('https://facebook.com/salikram.timalsina'), false);
  assert.equal(isGenericSocialUrl('https://github.com/salikram'), false);

  const filtered = getConfiguredVisibleSocialLinks([
    { id: 'soc-fb', platform: 'facebook', label: 'Facebook', url: 'https://facebook.com', color: '#1877F2', visible: true, order: 1 },
    { id: 'soc-yt', platform: 'youtube', label: 'YouTube', url: 'https://youtube.com/@salikram', color: '#FF0000', visible: true, order: 2 },
    { id: 'soc-x', platform: 'x', label: 'X', url: 'https://x.com/salikram', color: '#000000', visible: false, order: 3 },
  ]);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].platform, 'youtube');
});
