import type {
  AdItemRecord,
  AdPlacementConfig,
  AdPlacementPageGroup,
  AdSlotRecord,
  AdvertisementSettings,
  ArticleRecord,
  SiteSettings,
} from './types';

function makePlacement(
  key: string,
  name: string,
  pageGroup: AdPlacementPageGroup,
  recommendedSize: string,
  description: string,
  enabled = false,
  mode: AdPlacementConfig['mode'] = 'inherit'
): AdPlacementConfig {
  return {
    key,
    name,
    pageGroup,
    recommendedSize,
    description,
    enabled,
    mode,
    desktop: true,
    tablet: true,
    mobile: true,
    showLabel: true,
    labelText: 'Advertisement',
    alignment: 'center',
    maxWidth: '100%',
    marginY: '16px',
    borderRadius: '12px',
  };
}

/**
 * Default placement catalog across Homepage, Listing, Individual Article, Videos, Gallery, Documents, and Search.
 * Existing live placements (header_banner, homepage_content, above_footer, article_sidebar_top) preserve live
 * homepage compatibility, while all newly added granular slots default to enabled: false so the existing live
 * site layout stays unchanged until explicitly enabled by the owner.
 */
export function getDefaultPlacementsMap(): Record<string, AdPlacementConfig> {
  const list: AdPlacementConfig[] = [
    // Homepage (9 positions)
    makePlacement('header_banner', 'Homepage Top Banner', 'homepage', '970 × 90 / 728 × 90', 'Existing header leaderboard below hero banner.', true, 'inherit'),
    makePlacement('home_below_hero', 'Homepage Below Hero Banner', 'homepage', '970 × 90', 'Directly beneath the Hero banner before categories.', false),
    makePlacement('home_after_categories', 'Homepage After Categories', 'homepage', '728 × 90', 'Between Browse by Category and Featured section.', false),
    makePlacement('home_between_rows', 'Homepage Between Content Rows', 'homepage', '728 × 90', 'Between Paired Content Rows 1 & 2.', false),
    makePlacement('homepage_content', 'Homepage Mid-Content Banner', 'homepage', '970 × 90 / 728 × 90', 'Existing mid-page banner before newsletter.', true, 'inherit'),
    makePlacement('home_sidebar', 'Homepage Sidebar Banner', 'homepage', '300 × 250', 'Sidebar slot when two-column homepage widget row is active.', false),
    makePlacement('home_before_newsletter', 'Homepage Before Newsletter', 'homepage', '728 × 90', 'Directly above the homepage newsletter block.', false),
    makePlacement('above_footer', 'Homepage Above Footer Banner', 'homepage', '728 × 90', 'Existing pre-footer banner.', true, 'inherit'),
    makePlacement('home_mobile_sticky', 'Homepage Mobile Sticky Banner', 'homepage', '320 × 50', 'Optional sticky mobile footer banner on Homepage.', false),

    // Articles Listing Page (6 positions)
    makePlacement('articles_top_banner', 'Articles Top Banner', 'articles_listing', '728 × 90', 'Top banner on Articles archive page.', false),
    makePlacement('articles_after_featured', 'After Featured Articles', 'articles_listing', '728 × 90', 'Below featured highlight on /articles.', false),
    makePlacement('articles_in_feed', 'In-Feed Between Article Cards', 'articles_listing', '728 × 90 / Native', 'Inserted between cards in articles grid.', false),
    makePlacement('articles_sidebar_top', 'Articles Listing Sidebar Top', 'articles_listing', '300 × 250', 'Top widget slot in /articles sidebar.', false),
    makePlacement('articles_sidebar_bottom', 'Articles Listing Sidebar Bottom', 'articles_listing', '300 × 600', 'Bottom sticky widget in /articles sidebar.', false),
    makePlacement('articles_before_footer', 'Articles Above Footer', 'articles_listing', '728 × 90', 'Bottom banner on /articles page.', false),

    // Individual Article Page (16 positions)
    makePlacement('article_above_header', 'Above Article Header', 'article_detail', '728 × 90', 'Leaderboard above article breadcrumb/title.', false),
    makePlacement('article_below_title', 'Below Article Title / Meta', 'article_detail', '728 × 90', 'Between article header meta and featured image.', false),
    makePlacement('article_below_cover', 'Below Featured Image', 'article_detail', '728 × 90', 'Directly below article hero photograph.', false),
    makePlacement('article_before_body', 'Before Article Body Start', 'article_detail', '728 × 90', 'Top of reading prose before paragraph 1.', false),
    makePlacement('article_auto_1', 'Automatic In-Article Position 1', 'article_detail', '728 × 90 / Fluid', 'Auto-inserted after early paragraphs when Automatic Ads ON.', false),
    makePlacement('article_auto_2', 'Automatic In-Article Position 2', 'article_detail', '728 × 90 / Fluid', 'Auto-inserted mid-article when Automatic Ads ON.', false),
    makePlacement('article_auto_3', 'Automatic In-Article Position 3', 'article_detail', '728 × 90 / Fluid', 'Auto-inserted late-article when Automatic Ads ON.', false),
    makePlacement('article_manual_inline', 'Manual In-Article Block ([+ Insert Ad])', 'article_detail', '728 × 90 / Responsive', 'Rendered wherever an editor placed an Ad block inside an article.', true, 'inherit'),
    makePlacement('article_end_of_body', 'End of Article Content', 'article_detail', '728 × 90 / 336 × 280', 'Immediately after the final paragraph of the article.', false),
    makePlacement('article_after_author', 'Below Author Bio Box', 'article_detail', '728 × 90', 'Between Author Bio Card and Related Articles.', false),
    makePlacement('article_before_comments', 'Above Comments Section', 'article_detail', '728 × 90', 'Between Related Articles and Comments.', false),
    makePlacement('article_sidebar_top', 'Article Sidebar Top', 'article_detail', '300 × 250', 'Top advertisement inside article detail sidebar.', true, 'inherit'),
    makePlacement('article_sidebar_middle', 'Article Sidebar Middle', 'article_detail', '300 × 250', 'Mid-sidebar slot inside article detail page.', false),
    makePlacement('article_sidebar_sticky', 'Article Sidebar Sticky Bottom', 'article_detail', '300 × 600', 'Sticky skyscraper/box at bottom of article sidebar.', false),
    makePlacement('article_bottom_banner', 'Article Bottom Pre-Footer Banner', 'article_detail', '728 × 90', 'Bottom banner above global footer on article pages.', false),
    makePlacement('article_mobile_sticky', 'Article Mobile Sticky Footer', 'article_detail', '320 × 50', 'Optional subtle sticky bar at bottom of mobile viewports.', false),

    // Videos, Gallery, Documents, Search
    makePlacement('videos_top_banner', 'Videos Page Top Banner', 'videos', '728 × 90', 'Top banner on /videos.', false),
    makePlacement('videos_below_player', 'Video Player Below Embed', 'videos', '728 × 90', 'Directly beneath the main video player.', false),
    makePlacement('videos_sidebar', 'Videos Page Sidebar', 'videos', '300 × 250', 'Sidebar rectangle on video pages.', false),
    makePlacement('gallery_top_banner', 'Gallery Page Top Banner', 'gallery', '728 × 90', 'Top banner on /gallery.', false),
    makePlacement('gallery_between_albums', 'Gallery Between Albums', 'gallery', '728 × 90', 'Between photo album rows.', false),
    makePlacement('documents_top_banner', 'Documents Top Banner', 'documents', '728 × 90', 'Top banner on /documents.', false),
    makePlacement('documents_sidebar', 'Documents Sidebar', 'documents', '300 × 250', 'Sidebar slot on documents & downloads pages.', false),
    makePlacement('search_top_banner', 'Search Page Top Banner', 'search', '728 × 90', 'Banner above search results.', false),
  ];

  return Object.fromEntries(list.map((p) => [p.key, p]));
}

export function getDefaultAdvertisementSettings(): AdvertisementSettings {
  return {
    masterEnabled: true,
    pageSwitches: {
      homepage: true,
      articlesListing: true,
      articleDetail: true,
      videos: true,
      gallery: true,
      documents: true,
      search: true,
    },
    deviceSwitches: {
      desktop: true,
      tablet: true,
      mobile: true,
    },
    showSponsoredLabels: true,
    defaultLabelText: 'Advertisement',
    showDemoPlaceholders: false,
    collapseEmptyContainers: true,
    autoInArticle: {
      enabled: false,
      firstAfterParagraph: 3,
      repeatEveryParagraphs: 4,
      maxAdsPerArticle: 3,
      minWordCount: 450,
      minParagraphSpacing: 2,
      skipManualAdSections: true,
      avoidHeadingsMediaTables: true,
      defaultAdId: '',
      excludedCategories: [],
      excludedTags: [],
      excludedSlugs: [],
    },
    adsense: {
      enabled: false,
      publisherId: '',
      autoAdsEnabled: false,
      adsTxtCustomLines: '',
      disableInAdminAndPreview: true,
    },
    placements: getDefaultPlacementsMap(),
  };
}

export function mergeAdvertisementSettings(raw?: Partial<AdvertisementSettings> | null): AdvertisementSettings {
  const defaults = getDefaultAdvertisementSettings();
  if (!raw) return defaults;
  return {
    ...defaults,
    ...raw,
    pageSwitches: { ...defaults.pageSwitches, ...(raw.pageSwitches || {}) },
    deviceSwitches: { ...defaults.deviceSwitches, ...(raw.deviceSwitches || {}) },
    autoInArticle: { ...defaults.autoInArticle, ...(raw.autoInArticle || {}) },
    adsense: { ...defaults.adsense, ...(raw.adsense || {}) },
    placements: Object.fromEntries(
      Object.entries({ ...defaults.placements, ...(raw.placements || {}) }).map(([key, cfg]) => [
        key,
        { ...(defaults.placements[key] || cfg), ...cfg },
      ])
    ),
  };
}

export function buildAdsTxt(settings: AdvertisementSettings): { configured: boolean; content: string } {
  const pubId = (settings.adsense?.publisherId || '').trim();
  const customLines = (settings.adsense?.adsTxtCustomLines || '').trim();
  const lines: string[] = [];

  if (pubId) {
    const cleanPub = pubId.startsWith('ca-pub-') ? pubId.slice(3) : pubId;
    if (/^pub-\d{10,20}$/i.test(cleanPub)) {
      lines.push(`google.com, ${cleanPub}, DIRECT, f08c47fec0942fa0`);
    }
  }
  if (customLines) {
    for (const line of customLines.split('\n')) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) lines.push(trimmed);
    }
  }

  return {
    configured: lines.length > 0,
    content: lines.join('\n'),
  };
}

export function isWithinScheduleWindow(startDate?: string | null, endDate?: string | null, nowMs: number = Date.now()): boolean {
  if (startDate) {
    const startMs = Date.parse(startDate);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (endDate) {
    const endMs = Date.parse(endDate);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export type ResolvedPlacementOutput =
  | { shouldRender: false; reason: string }
  | {
      shouldRender: true;
      placement: AdPlacementConfig;
      label: string;
      adItem?: AdItemRecord;
      legacySlot?: AdSlotRecord;
      adsenseSlotId?: string;
      renderMode: 'custom' | 'adsense' | 'placeholder';
    };

/**
 * 7-Level Advertisement Priority & Decision Engine:
 * 1. Global Master ON/OFF
 * 2. Page-Type Switch
 * 3. Per-Article Restriction Switch
 * 4. Placement Enabled & Mode
 * 5. Device Target
 * 6. Schedule Window (Asia/Kathmandu / ISO timestamps)
 * 7. Eligible Ad Item -> Legacy Slot -> AdSense -> Demo Placeholder
 */
export function resolvePlacementRenderState(params: {
  placementKey: string;
  pageGroup: AdPlacementPageGroup;
  device: 'desktop' | 'tablet' | 'mobile';
  siteSettings: SiteSettings;
  adSlots: AdSlotRecord[];
  adItems: AdItemRecord[];
  article?: ArticleRecord | null;
  preferredAdId?: string;
  nowMs?: number;
  isPreviewOrAdmin?: boolean;
}): ResolvedPlacementOutput {
  const { placementKey, pageGroup, device, siteSettings, adSlots, adItems, article, preferredAdId, nowMs = Date.now(), isPreviewOrAdmin } = params;
  const adsConfig = mergeAdvertisementSettings(siteSettings.adsConfig);

  // Level 1: Global Master Switch
  if (!adsConfig.masterEnabled) {
    return { shouldRender: false, reason: 'Global ads master switch is OFF' };
  }

  // Level 2: Page-type switches
  const pageMap: Record<AdPlacementPageGroup, boolean> = {
    homepage: adsConfig.pageSwitches.homepage,
    articles_listing: adsConfig.pageSwitches.articlesListing,
    article_detail: adsConfig.pageSwitches.articleDetail,
    videos: adsConfig.pageSwitches.videos,
    gallery: adsConfig.pageSwitches.gallery,
    documents: adsConfig.pageSwitches.documents,
    search: adsConfig.pageSwitches.search,
  };
  if (!pageMap[pageGroup]) {
    return { shouldRender: false, reason: `Ads disabled on page group ${pageGroup}` };
  }

  // Level 3: Article-level overrides
  if (article?.meta?.adSettings) {
    const artAds = article.meta.adSettings;
    if (artAds.mode === 'disabled' || artAds.disableAllAds) {
      return { shouldRender: false, reason: 'Disabled by article ad settings' };
    }
    if (placementKey.includes('sidebar') && artAds.disableSidebarAds) {
      return { shouldRender: false, reason: 'Sidebar ads disabled on this article' };
    }
    if ((placementKey === 'article_above_header' || placementKey === 'article_below_title') && artAds.disableTopAds) {
      return { shouldRender: false, reason: 'Top ads disabled on this article' };
    }
    if ((placementKey === 'article_bottom_banner' || placementKey === 'article_end_of_body' || placementKey === 'article_after_author') && artAds.disableBottomAds) {
      return { shouldRender: false, reason: 'Bottom ads disabled on this article' };
    }
  }

  // Level 4: Placement Config
  const placement = adsConfig.placements[placementKey];
  if (!placement || !placement.enabled || placement.mode === 'disabled') {
    return { shouldRender: false, reason: `Placement ${placementKey} is disabled` };
  }

  // Level 5: Device switches
  if (!adsConfig.deviceSwitches[device] || !placement[device]) {
    return { shouldRender: false, reason: `Device ${device} disabled for ${placementKey}` };
  }

  const label = adsConfig.showSponsoredLabels
    ? placement.showLabel
      ? placement.labelText || adsConfig.defaultLabelText || 'Advertisement'
      : ''
    : '';

  // Level 6 & 7: Ad Item match (Explicit ID -> Assigned ID -> Active Item targeting this slot)
  const targetId = preferredAdId || placement.assignedAdId;
  const activeAds = adItems.filter((item) => {
    if (item.status !== 'active' && item.status !== 'scheduled') return false;
    if (item.status === 'scheduled' && !item.startDate) return false;
    if (!isWithinScheduleWindow(item.startDate, item.endDate, nowMs)) return false;
    if (!item.deviceTargets.includes(device)) return false;
    if (article && item.categoryTargets.length > 0 && !item.categoryTargets.includes(article.category)) return false;
    return true;
  });

  if (targetId) {
    const exact = activeAds.find((a) => a.id === targetId);
    if (exact) {
      if (exact.adType === 'adsense' && !isPreviewOrAdmin && adsConfig.adsense.enabled && adsConfig.adsense.publisherId) {
        return { shouldRender: true, placement, label, adItem: exact, adsenseSlotId: exact.adsenseSlotId || placement.adsenseSlotId, renderMode: 'adsense' };
      }
      if (exact.imageUrl || exact.title || exact.bodyText) {
        return { shouldRender: true, placement, label, adItem: exact, renderMode: 'custom' };
      }
    }
  }

  const matchingSlotAds = activeAds
    .filter((a) => a.slotKey === placementKey || a.placements.includes(placementKey))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));

  if (matchingSlotAds.length > 0) {
    const chosen = matchingSlotAds[0];
    if (chosen.adType === 'adsense' && !isPreviewOrAdmin && adsConfig.adsense.enabled && adsConfig.adsense.publisherId) {
      return { shouldRender: true, placement, label, adItem: chosen, adsenseSlotId: chosen.adsenseSlotId || placement.adsenseSlotId, renderMode: 'adsense' };
    }
    return { shouldRender: true, placement, label, adItem: chosen, renderMode: 'custom' };
  }

  // Fallback to legacy `ad_slots` record (preserves existing homepage behavior seamlessly)
  const legacySlot = adSlots.find((s) => s.slotKey === placementKey);
  if (legacySlot) {
    if (!legacySlot.enabled || legacySlot.mode === 'disabled') {
      return { shouldRender: false, reason: 'Legacy ad slot is disabled' };
    }
    if (!isWithinScheduleWindow(legacySlot.startDate, legacySlot.expiryDate, nowMs)) {
      return { shouldRender: false, reason: 'Legacy ad slot outside schedule window' };
    }
    if (Array.isArray(legacySlot.devices) && legacySlot.devices.length > 0 && !legacySlot.devices.includes(device)) {
      return { shouldRender: false, reason: 'Legacy ad slot disabled for device' };
    }
    if (legacySlot.mode === 'custom' && legacySlot.customImageUrl) {
      return { shouldRender: true, placement, label: legacySlot.customLabel || label, legacySlot, renderMode: 'custom' };
    }
    if ((legacySlot.mode === 'adsense' || legacySlot.mode === 'provider') && legacySlot.adsenseSlotId && !isPreviewOrAdmin && adsConfig.adsense.enabled && adsConfig.adsense.publisherId) {
      return { shouldRender: true, placement, label, legacySlot, adsenseSlotId: legacySlot.adsenseSlotId, renderMode: 'adsense' };
    }
    if (legacySlot.mode === 'placeholder' && siteSettings.demoAdPlaceholders && adsConfig.showDemoPlaceholders) {
      return { shouldRender: true, placement, label, legacySlot, renderMode: 'placeholder' };
    }
  }

  // Placement-level AdSense or Demo Placeholder fallback
  if (placement.mode === 'adsense' && placement.adsenseSlotId && !isPreviewOrAdmin && adsConfig.adsense.enabled && adsConfig.adsense.publisherId) {
    return { shouldRender: true, placement, label, adsenseSlotId: placement.adsenseSlotId, renderMode: 'adsense' };
  }

  if (placement.mode === 'placeholder' && siteSettings.demoAdPlaceholders && adsConfig.showDemoPlaceholders) {
    return { shouldRender: true, placement, label, renderMode: 'placeholder' };
  }

  return { shouldRender: false, reason: 'No active ad configured for placement' };
}
