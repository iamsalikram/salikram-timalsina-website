import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_VALID_ADMIN_MODULES,
  CMS_NAV_GROUPS,
  DESIGNER_PAGES,
  findGroupForModule,
  MEDIA_COLLECTIONS,
  moveArrayItem,
  pushHistory,
  redoHistory,
  resolveCmsRouteAlias,
  undoHistory,
} from '../../src/shared/cmsNav';
import { DEFAULT_V2_SITE_CONFIG, mergeV2SiteConfig } from '../../src/shared/v2Defaults';
import { getDefaultAdminUiPreferences } from '../../src/shared/templateDefaults';

test('CMS defines exactly 11 primary navigation groups with Site Identity first under Website', () => {
  assert.equal(CMS_NAV_GROUPS.length, 11);
  assert.deepEqual(
    CMS_NAV_GROUPS.map((g) => g.title),
    [
      'Dashboard',
      'Website',
      'Articles',
      'Literature',
      'Travel',
      'Photos',
      'Videos',
      'Media Library',
      'Social Media',
      'Inbox',
      'Settings',
    ]
  );
  const websiteGroup = CMS_NAV_GROUPS.find((g) => g.id === 'website');
  assert.ok(websiteGroup, 'Website group should exist');
  assert.equal(websiteGroup.items[0].key, 'site-identity');
  for (const grp of CMS_NAV_GROUPS) {
    assert.ok(grp.items.length > 0, `Group ${grp.title} should contain items`);
    assert.ok(grp.titleNe.length > 0, `Group ${grp.title} should have Nepali label`);
  }
});

test('CMS v1.1.0 resolves existing and new route aliases cleanly', () => {
  assert.deepEqual(resolveCmsRouteAlias(''), { module: 'overview' });
  assert.deepEqual(resolveCmsRouteAlias('dashboard'), { module: 'overview' });
  assert.deepEqual(resolveCmsRouteAlias('designer'), { module: 'website-designer' });
  assert.deepEqual(resolveCmsRouteAlias('welcome'), { module: 'welcome-page' });
  assert.deepEqual(resolveCmsRouteAlias('branding'), { module: 'site-identity' });
  assert.deepEqual(resolveCmsRouteAlias('identity'), { module: 'site-identity' });
  assert.deepEqual(resolveCmsRouteAlias('resources'), { module: 'settings', defaultTab: 'archived' });
  assert.deepEqual(resolveCmsRouteAlias('guide'), { module: 'help' });
  assert.equal(resolveCmsRouteAlias('nonexistent-xyz'), null);
  assert.ok(ALL_VALID_ADMIN_MODULES.has('website-designer'));
  assert.ok(ALL_VALID_ADMIN_MODULES.has('help'));
});

test('findGroupForModule maps modules correctly', () => {
  assert.equal(findGroupForModule('site-identity'), 'website');
  assert.equal(findGroupForModule('welcome-page'), 'website');
  assert.equal(findGroupForModule('website-designer'), 'website');
  assert.equal(findGroupForModule('articles'), 'articles');
  assert.equal(findGroupForModule('literature'), 'literature');
  assert.equal(findGroupForModule('travel'), 'travel');
  assert.equal(findGroupForModule('about-manager'), 'website');
  assert.equal(findGroupForModule('media'), 'media');
  assert.equal(findGroupForModule('messages'), 'messages');
  assert.equal(findGroupForModule('analytics'), 'settings');
  assert.equal(findGroupForModule('ads'), 'settings');
  assert.equal(findGroupForModule('backup'), 'settings');
  assert.equal(findGroupForModule('help'), 'settings');
});

test('Website Designer includes all 14 public pages', () => {
  assert.equal(DESIGNER_PAGES.length, 14);
  assert.equal(DESIGNER_PAGES[0].number, '01');
  assert.equal(DESIGNER_PAGES[0].id, 'welcome');
  assert.equal(DESIGNER_PAGES[13].number, '14');
  assert.equal(DESIGNER_PAGES[13].id, 'legal');
  const ids = new Set(DESIGNER_PAGES.map((p) => p.id));
  assert.equal(ids.size, 14);
});

test('Media Library includes All Files plus 11 collections', () => {
  assert.equal(MEDIA_COLLECTIONS.length, 12);
  assert.equal(MEDIA_COLLECTIONS[0].id, 'all');
  const colIds = MEDIA_COLLECTIONS.slice(1).map((c) => c.id);
  for (const required of ['branding', 'welcome', 'backgrounds', 'personal', 'articles', 'literature', 'travel', 'photography', 'videos', 'documents', 'email']) {
    assert.ok(colIds.includes(required), `Missing collection ${required}`);
  }
});

test('Visual Page Editor undo/redo history and moveArrayItem behave deterministically', () => {
  let state = { past: [] as number[], present: 1, future: [] as number[] };
  state = pushHistory(state, 2);
  state = pushHistory(state, 3);
  assert.equal(state.present, 3);
  assert.deepEqual(state.past, [1, 2]);
  state = undoHistory(state);
  assert.equal(state.present, 2);
  assert.deepEqual(state.future, [3]);
  state = redoHistory(state);
  assert.equal(state.present, 3);
  assert.deepEqual(state.future, []);

  assert.deepEqual(moveArrayItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(moveArrayItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moveArrayItem(['a', 'b', 'c'], -1, 1), ['a', 'b', 'c']);
});

test('mergeV2SiteConfig preserves additive v1.1.0 fields safely', () => {
  const merged = mergeV2SiteConfig({
    siteDisplayName: 'Custom Digital Space',
    pageVisibility: { travel: false },
    imageFraming: { homepageHero: { focalX: 40, focalY: 20, zoom: 1.1 } },
    assets: {
      ...DEFAULT_V2_SITE_CONFIG.assets,
      footerLogoUrl: '/uploads/footer-logo.svg',
      appleTouchIconUrl: '/uploads/apple-icon.png',
    },
  });
  assert.equal(merged.siteDisplayName, 'Custom Digital Space');
  assert.equal(merged.pageVisibility?.travel, false);
  assert.equal(merged.imageFraming?.homepageHero?.focalX, 40);
  assert.equal(merged.assets.footerLogoUrl, '/uploads/footer-logo.svg');
  assert.equal(merged.assets.appleTouchIconUrl, '/uploads/apple-icon.png');
  assert.ok(merged.homeSections.length >= 6);
});

test('Default Admin UI preferences start unified in English with Dashboard expanded', () => {
  const prefs = getDefaultAdminUiPreferences();
  assert.equal('adminMode' in prefs, false);
  assert.equal(prefs.adminLocale, 'en');
  assert.equal(prefs.keepMultipleGroupsOpen, false);
  assert.deepEqual(prefs.expandedGroups, ['dashboard']);
  assert.equal(prefs.tourCompleted, false);
});
