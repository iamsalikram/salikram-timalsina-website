import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SALIKRAM_BRAND_MANIFEST,
  SALIKRAM_FILM_MANIFEST,
  SALIKRAM_MISSING_OPTIONAL_FILES,
  SALIKRAM_PHOTO_MANIFEST,
  SALIKRAM_PORTRAIT_SOURCE_MASTER,
  buildDraftPatchFromManifestAssignments,
  normalizeSalikramRelativePath,
  resolveManifestTarget,
  validateMediaFileSignature,
} from '../../src/shared/salikramManifest';
import { DEFAULT_V2_SITE_CONFIG } from '../../src/shared/v2Defaults';
import { CMS_NAV_GROUPS, resolveCmsRouteAlias } from '../../src/shared/cmsNav';

test('salikram manifest maps exact 15 brand keys, 33 photos, 4 films, and master recrop portrait separately', () => {
  assert.equal(SALIKRAM_BRAND_MANIFEST.length, 15);
  assert.equal(SALIKRAM_PHOTO_MANIFEST.length, 33);
  assert.equal(SALIKRAM_FILM_MANIFEST.length, 4);
  assert.equal(SALIKRAM_PORTRAIT_SOURCE_MASTER.relativePath, 'brand/portrait-source.webp');
  assert.ok(SALIKRAM_MISSING_OPTIONAL_FILES.some((f) => f.relativePath === 'brand/favicon.ico'));

  const cloudTrail = SALIKRAM_FILM_MANIFEST.find((f) => f.relativePath === 'films/cloud-trail.mp4');
  assert.ok(cloudTrail);
  assert.equal(cloudTrail.orientation, 'vertical');

  // Strict provenance separation: Kalinchok vs Grade 12 tour on the way to Mustang
  const welcomeDesktop = SALIKRAM_PHOTO_MANIFEST.find((p) => p.relativePath === 'photos/welcome-ridges.webp');
  assert.equal(welcomeDesktop?.location, 'Kalinchok');
  assert.match(welcomeDesktop?.caption || '', /17–18 January 2026/);

  const homeHero = SALIKRAM_PHOTO_MANIFEST.find((p) => p.relativePath === 'photos/snowy-valley.webp');
  assert.equal(homeHero?.location, 'On the way to Mustang');
  assert.match(homeHero?.caption || '', /Grade 12 tour.*March 2020/);

  // Unnamed scenes use neutral labels only
  const temple = SALIKRAM_PHOTO_MANIFEST.find((p) => p.relativePath === 'photos/temple.webp');
  assert.equal(temple?.caption, 'Temple');
  assert.equal(temple?.location, undefined);

  const lake = SALIKRAM_PHOTO_MANIFEST.find((p) => p.relativePath === 'photos/paddle.webp');
  assert.equal(lake?.caption, 'Lake');
  assert.equal(lake?.location, undefined);
});

test('normalizeSalikramRelativePath rejects traversal, absolute paths, and non-manifest files', () => {
  assert.equal(normalizeSalikramRelativePath('salikram/brand/portrait.png'), 'brand/portrait.png');
  assert.equal(normalizeSalikramRelativePath('public/salikram/photos/welcome-ridges.webp'), 'photos/welcome-ridges.webp');
  assert.equal(normalizeSalikramRelativePath('films/valley-mist.mp4'), 'films/valley-mist.mp4');

  assert.equal(normalizeSalikramRelativePath('../secret.png'), null);
  assert.equal(normalizeSalikramRelativePath('/etc/passwd'), null);
  assert.equal(normalizeSalikramRelativePath('C:\\salikram\\brand\\portrait.png'), null);
  assert.equal(normalizeSalikramRelativePath('brand/portrait.png\0.jpg'), null);
  assert.equal(normalizeSalikramRelativePath('brand/shell.php'), null);
  assert.equal(normalizeSalikramRelativePath('other/photo.webp'), null);
});

test('validateMediaFileSignature accepts valid magic bytes and blocks spoofed files', () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(validateMediaFileSignature(pngBytes, 'image/png', 'portrait.png').ok, true);

  const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(validateMediaFileSignature(webpBytes, 'image/webp', 'welcome-ridges.webp').ok, true);

  const mp4Bytes = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
  assert.equal(validateMediaFileSignature(mp4Bytes, 'video/mp4', 'valley-mist.mp4').ok, true);

  const spoofed = new TextEncoder().encode('<script>alert(1)</script>');
  assert.equal(validateMediaFileSignature(spoofed, 'image/png', 'evil.png').ok, false);
  assert.equal(validateMediaFileSignature(pngBytes, 'video/mp4', 'fake.mp4').ok, false);
});

test('buildDraftPatchFromManifestAssignments stages drafts safely, preserves custom URLs, keeps main portrait off, and supports undo snapshot', () => {
  const base = JSON.parse(JSON.stringify(DEFAULT_V2_SITE_CONFIG));
  base.assets.primaryLogoUrl = 'https://media.salikramtimalsina.com.np/custom/my-logo.png';
  base.welcome.showMainPortrait = false;

  const res = buildDraftPatchFromManifestAssignments(base, [
    { relativePath: 'brand/portrait.png', mediaUrl: 'https://media.salikramtimalsina.com.np/branding/portrait.png' },
    { relativePath: 'brand/portrait-source.webp', mediaUrl: 'https://media.salikramtimalsina.com.np/branding/source.webp' },
    { relativePath: 'photos/welcome-ridges.webp', mediaUrl: 'https://media.salikramtimalsina.com.np/welcome/ridges.webp' },
    { relativePath: 'photos/grey-coat.webp', mediaUrl: 'https://media.salikramtimalsina.com.np/welcome/grey-coat.webp' },
    { relativePath: 'films/valley-mist.mp4', mediaUrl: 'https://media.salikramtimalsina.com.np/videos/valley-mist.mp4' },
    { relativePath: 'films/valley-mist.webp', mediaUrl: 'https://media.salikramtimalsina.com.np/videos/valley-mist.webp' },
  ]);

  // Custom primary logo preserved when forceOverwrite is not set
  assert.equal(res.nextDraft.assets.primaryLogoUrl, 'https://media.salikramtimalsina.com.np/custom/my-logo.png');
  assert.ok(res.skippedSlots.some((s) => s.slot === 'primaryLogoUrl'));
  // Master recrop portrait never auto-assigned (reported under unassignedOptional)
  assert.ok(res.unassignedOptional.some((s) => s.slot === 'portrait-source'));
  assert.equal(res.appliedSlots.some((s) => s.relativePath === 'brand/portrait-source.webp'), false);
  // Placeholder welcome backdrop updated in draft while snapshot holds previous value
  assert.equal(res.nextDraft.welcome.backgroundImage, 'https://media.salikramtimalsina.com.np/welcome/ridges.webp');
  assert.notEqual(res.previousSnapshot.welcome.backgroundImage, res.nextDraft.welcome.backgroundImage);
  // Explicit showMainPortrait=false is preserved when allowOverwriteExisting is not set
  assert.equal(res.nextDraft.welcome.showMainPortrait, false);
  // Film pair emitted for draft creation
  assert.equal(res.filmDrafts.length, 1);
  assert.equal(res.filmDrafts[0].thumbnailUrl, 'https://media.salikramtimalsina.com.np/videos/valley-mist.webp');

  // Force overwrite replaces custom logo when explicitly requested
  const forced = buildDraftPatchFromManifestAssignments(
    base,
    [{ relativePath: 'brand/portrait.png', mediaUrl: 'https://media.salikramtimalsina.com.np/branding/portrait.png', forceOverwrite: true }]
  );
  assert.equal(forced.nextDraft.assets.primaryLogoUrl, 'https://media.salikramtimalsina.com.np/branding/portrait.png');
});

test('DEFAULT_V2_SITE_CONFIG uses exact Welcome copy, personal portrait ON, no fake signature, no hardcoded Kathmandu, and 3s auto-entry', () => {
  const w = DEFAULT_V2_SITE_CONFIG.welcome;
  assert.equal(w.eyebrow, "NAMASTE, I'M");
  assert.equal(w.headline, 'Salikram Timalsina');
  assert.equal(w.subtitle, 'Words I write. Places I explore. Moments I capture.');
  assert.equal(w.ctaLabel, 'Enter Website');
  assert.equal(w.showSignature, false);
  assert.equal(w.showMainPortrait, true);
  assert.equal(w.autoEntryEnabled, true);
  assert.equal(w.autoEntrySeconds, 3);
  assert.equal(w.motionEnabled, true);
  assert.equal(w.transitionDurationMs, 900);
  assert.equal(DEFAULT_V2_SITE_CONFIG.clockWeather.fixedLocationLabel, '');
  assert.equal(DEFAULT_V2_SITE_CONFIG.clockWeather.weatherCity, '');
});

test('CMS navigation has no Simple/Advanced hidden items and keeps legacy route aliases working', () => {
  assert.equal(CMS_NAV_GROUPS.length, 11);
  for (const g of CMS_NAV_GROUPS) {
    for (const item of g.items) {
      assert.equal('advancedOnly' in item, false);
    }
  }
  assert.deepEqual(resolveCmsRouteAlias('designer'), { module: 'website-designer' });
  assert.deepEqual(resolveCmsRouteAlias('education'), { module: 'settings', defaultTab: 'archived' });
  assert.deepEqual(resolveCmsRouteAlias('security'), { module: 'account', defaultTab: 'security' });
  assert.ok(resolveManifestTarget('brand/portrait-source.webp')?.kind === 'brand');
});
