import type { V2SiteConfig } from './v2Types';
import { SALIKRAM_ASSET_URLS } from './salikramTemplateAssets';
import {
  DEFAULT_SALIKRAM_V2_CONFIG,
  migrateLegacyConfigToTemplateV1,
} from './salikramTemplate';

/**
 * Canonical V2 asset shortcuts pointing directly to the permanent built-in
 * official template directory `/assets/salikram/`.
 */
export const V2_ASSETS = {
  himalayanSunset: SALIKRAM_ASSET_URLS.welcome.desktop,
  mustangBanner: SALIKRAM_ASSET_URLS.banners.travel,
  boudhanathSunset: SALIKRAM_ASSET_URLS.banners.contact,
  literatureWatercolor: SALIKRAM_ASSET_URLS.banners.literature,
  studyDesk: SALIKRAM_ASSET_URLS.banners.education,
  aboutPortrait: SALIKRAM_ASSET_URLS.about.main,
  adminAvatar: SALIKRAM_ASSET_URLS.branding.logoAdmin,
  heroScene: SALIKRAM_ASSET_URLS.homepage.hero,
  featuredArticle: SALIKRAM_ASSET_URLS.banners.articles,
  article1: SALIKRAM_ASSET_URLS.banners.articles,
  article2: SALIKRAM_ASSET_URLS.banners.education,
  article3: SALIKRAM_ASSET_URLS.banners.travel,
  gallery1: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
  gallery2: SALIKRAM_ASSET_URLS.travel.mustangSnowLine,
  gallery3: SALIKRAM_ASSET_URLS.photography.steps,
  gallery4: SALIKRAM_ASSET_URLS.travel.panorama,
} as const;

export const DEFAULT_V2_SITE_CONFIG: V2SiteConfig = DEFAULT_SALIKRAM_V2_CONFIG;

export function mergeV2SiteConfig(raw?: Partial<V2SiteConfig> | null): V2SiteConfig {
  return migrateLegacyConfigToTemplateV1(raw);
}
