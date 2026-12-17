export interface SeoHeadConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  domain?: string;
  robots?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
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

export function applyRouteSeo(cfg: SeoHeadConfig) {
  if (typeof document === 'undefined') return;
  document.title = cfg.title;

  const domain = cfg.domain || 'salikramtimalsina.com.np';
  const baseUrl = `https://${domain}`;
  const canonicalUrl = cfg.canonicalPath
    ? cfg.canonicalPath.startsWith('http')
      ? cfg.canonicalPath
      : `${baseUrl}${cfg.canonicalPath.startsWith('/') ? cfg.canonicalPath : `/${cfg.canonicalPath}`}`
    : `${baseUrl}${window.location.pathname}`;

  const ogImg = cfg.ogImage
    ? cfg.ogImage.startsWith('http')
      ? cfg.ogImage
      : `${baseUrl}${cfg.ogImage}`
    : `${baseUrl}/assets/extracted/hero_right_scene.png`;

  upsertMeta('name', 'description', cfg.description);
  upsertMeta('name', 'robots', cfg.robots || 'index, follow');
  upsertMeta('property', 'og:title', cfg.title);
  upsertMeta('property', 'og:description', cfg.description);
  upsertMeta('property', 'og:type', cfg.ogType || 'website');
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImg);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', cfg.title);
  upsertMeta('name', 'twitter:description', cfg.description);

  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = canonicalUrl;

  if (cfg.jsonLd) {
    let script = document.head.querySelector('script[data-cms-jsonld="1"]') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-cms-jsonld', '1');
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(cfg.jsonLd);
  }
}
