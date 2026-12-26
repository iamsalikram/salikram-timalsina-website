import type { ResolvedSeoMeta } from '../shared/seoServer';
import { SALIKRAM_ASSET_URLS, isLegacyTemplateAssetUrl } from '../shared/salikramTemplateAssets';

export interface SeoHeadConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  canonicalUrl?: string;
  domain?: string;
  robots?: string;
  ogType?: 'website' | 'article' | 'video.other';
  ogImage?: string;
  siteName?: string;
  twitterHandle?: string;
  faviconUrl?: string;
  rssUrl?: string;
  jsonLd?: Record<string, unknown>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attr: 'name' | 'property', key: string) {
  const el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (el) el.remove();
}

export function applyRouteSeo(cfg: SeoHeadConfig | ResolvedSeoMeta) {
  if (typeof document === 'undefined') return;
  document.title = cfg.title;

  const domain = ('domain' in cfg && cfg.domain) || 'salikramtimalsina.com.np';
  const baseUrl = `https://${domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`;
  const canonicalUrl = cfg.canonicalUrl
    ? cfg.canonicalUrl
    : 'canonicalPath' in cfg && cfg.canonicalPath
    ? cfg.canonicalPath.startsWith('http')
      ? cfg.canonicalPath
      : `${baseUrl}${cfg.canonicalPath.startsWith('/') ? cfg.canonicalPath : `/${cfg.canonicalPath}`}`
    : `${baseUrl}${window.location.pathname}`;

  const rawOg = cfg.ogImage && !isLegacyTemplateAssetUrl(cfg.ogImage) ? cfg.ogImage : '';
  const ogImg = rawOg
    ? rawOg.startsWith('http')
      ? rawOg
      : `${baseUrl}${rawOg.startsWith('/') ? rawOg : `/${rawOg}`}`
    : `${baseUrl}${SALIKRAM_ASSET_URLS.social.share}`;

  upsertMeta('name', 'description', cfg.description);
  upsertMeta('name', 'robots', cfg.robots || 'index, follow');
  upsertMeta('property', 'og:site_name', cfg.siteName || 'Salikram Timalsina — Digital Space');
  upsertMeta('property', 'og:title', cfg.title);
  upsertMeta('property', 'og:description', cfg.description);
  upsertMeta('property', 'og:type', cfg.ogType || 'website');
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImg);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', cfg.title);
  upsertMeta('name', 'twitter:description', cfg.description);
  upsertMeta('name', 'twitter:image', ogImg);

  if (cfg.twitterHandle) {
    upsertMeta('name', 'twitter:site', cfg.twitterHandle.startsWith('@') ? cfg.twitterHandle : `@${cfg.twitterHandle}`);
  } else {
    removeMeta('name', 'twitter:site');
  }

  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = canonicalUrl;

  if (cfg.faviconUrl) {
    let iconLink = document.head.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = cfg.faviconUrl;
  }

  if (cfg.rssUrl) {
    let rssLink = document.head.querySelector('link[rel="alternate"][type="application/rss+xml"]') as HTMLLinkElement | null;
    if (!rssLink) {
      rssLink = document.createElement('link');
      rssLink.rel = 'alternate';
      rssLink.type = 'application/rss+xml';
      document.head.appendChild(rssLink);
    }
    rssLink.title = `${cfg.siteName || 'Salikram Timalsina — Digital Space'} RSS Feed`;
    rssLink.href = cfg.rssUrl;
  }

  const existingScript = document.head.querySelector('script[data-cms-jsonld="1"]') as HTMLScriptElement | null;
  if (cfg.jsonLd) {
    const script = existingScript || document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-cms-jsonld', '1');
    script.textContent = JSON.stringify(cfg.jsonLd);
    if (!existingScript) document.head.appendChild(script);
  } else if (existingScript) {
    existingScript.remove();
  }
}
