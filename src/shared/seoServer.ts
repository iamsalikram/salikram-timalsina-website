import type { CmsRepository } from '../server/db/repository';
import { SALIKRAM_ASSET_URLS, isLegacyTemplateAssetUrl } from './salikramTemplateAssets';
import { getConfiguredVisibleSocialLinks } from './salikramTemplate';
import type {
  ArticleRecord,
  DocumentRecord,
  GalleryAlbumRecord,
  HomeLayoutDocument,
  PageRecord,
  SiteSettings,
  VideoRecord,
} from './types';

export const OFFICIAL_SITE_NAME = 'Salikram Timalsina — Digital Space';

const LEGACY_DEFAULT_TITLES = new Set([
  'salikram timalsina | official website',
  'salikram timalsina — official website',
  'salikram timalsina - official website',
  'salikram timalsina',
  'official website',
]);

/**
 * Safely upgrades exact legacy default titles to the official Digital Space name
 * without overwriting custom administrator-entered titles.
 */
export function normalizeLegacyTitle(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return OFFICIAL_SITE_NAME;
  if (LEGACY_DEFAULT_TITLES.has(trimmed.toLowerCase())) {
    return OFFICIAL_SITE_NAME;
  }
  return trimmed;
}

export interface RouteSeoInput {
  pathname: string;
  settings: SiteSettings;
  homeLayout?: HomeLayoutDocument;
  article?: ArticleRecord | null;
  video?: VideoRecord | null;
  album?: GalleryAlbumRecord | null;
  documentRecord?: DocumentRecord | null;
  page?: (Partial<Omit<PageRecord, 'template'>> & { template?: string }) | null;
  statusCode?: number;
}

export interface ResolvedSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  robots: string;
  ogType: 'website' | 'article' | 'video.other';
  ogImage: string;
  siteName: string;
  twitterCard: 'summary_large_image';
  twitterHandle?: string;
  googleVerificationCode?: string;
  bingVerificationCode?: string;
  faviconUrl?: string;
  rssUrl: string;
  jsonLd?: Record<string, unknown>;
}

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function toAbsoluteUrl(baseUrl: string, candidate?: string | null): string {
  const raw = String(candidate || '').trim();
  if (!raw || isLegacyTemplateAssetUrl(raw)) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${baseUrl}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

export function isNoindexPath(pathname: string, settings: SiteSettings, statusCode = 200): boolean {
  if (statusCode >= 400) return true;
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  if (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/__preview' ||
    clean.startsWith('/__preview/') ||
    clean === '/home-manager' ||
    clean === '/search' ||
    clean.startsWith('/newsletter/')
  ) {
    return true;
  }
  const customNoindex = settings.seoConfig?.noindexPaths || [];
  return customNoindex.some((entry) => {
    const norm = String(entry || '').trim().replace(/\/+$/, '');
    if (!norm) return false;
    return clean === norm || clean.startsWith(`${norm}/`);
  });
}

function buildPersonEntity(baseUrl: string, settings: SiteSettings) {
  const personName = settings.templateDesign?.identity?.personalName || settings.siteName || 'Salikram Timalsina';
  const sameAs = getConfiguredVisibleSocialLinks(settings.socialLinks)
    .filter((s) => /^https?:\/\//i.test(s.url))
    .map((s) => s.url);

  return {
    '@type': 'Person',
    '@id': `${baseUrl}/#person`,
    name: personName,
    url: baseUrl,
    description: settings.templateDesign?.identity?.shortIntro || settings.bio,
    ...(settings.location
      ? {
          homeLocation: {
            '@type': 'Place',
            name: settings.location,
          },
        }
      : {}),
    ...(settings.contactEmail ? { email: settings.contactEmail } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

function buildBreadcrumbs(baseUrl: string, items: Array<{ name: string; path: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${baseUrl}${item.path}`,
    })),
  };
}

export function buildRouteSeoData(input: RouteSeoInput): ResolvedSeoMeta {
  const { settings, homeLayout, article, video, album, documentRecord, page, statusCode = 200 } = input;
  const cleanPath = (input.pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const domain = (settings.domain || 'salikramtimalsina.com.np').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const baseUrl = `https://${domain}`;
  const siteName = normalizeLegacyTitle(settings.siteName);
  const titleSuffix = normalizeLegacyTitle(settings.seoConfig?.defaultTitleSuffix?.trim() || siteName);
  const defaultDesc =
    settings.seoConfig?.defaultDescription?.trim() ||
    settings.bio ||
    settings.tagline ||
    `${siteName} — Educator, writer, photographer and lifelong learner from Nepal.`;
  const defaultOgImage =
    toAbsoluteUrl(baseUrl, settings.seoConfig?.defaultOgImage) ||
    toAbsoluteUrl(baseUrl, settings.templateDesign?.identity?.socialPreviewImage) ||
    `${baseUrl}${SALIKRAM_ASSET_URLS.social.share}`;
  const canonicalUrl = `${baseUrl}${cleanPath === '/' ? '/' : cleanPath}`;
  const noindex = isNoindexPath(cleanPath, settings, statusCode);
  const enableJsonLd = settings.seoConfig?.enableJsonLd !== false && !noindex;
  const personName = settings.templateDesign?.identity?.personalName || siteName;

  let title = `${siteName}${settings.tagline ? ` — "${settings.tagline}"` : ''}`;
  let description = defaultDesc;
  let ogType: 'website' | 'article' | 'video.other' = 'website';
  let ogImage = defaultOgImage;
  let robots = noindex ? 'noindex, nofollow' : 'index, follow';

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'WebSite',
      '@id': `${baseUrl}/#website`,
      name: siteName,
      url: baseUrl,
      description: defaultDesc,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${baseUrl}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];

  if (cleanPath === '/') {
    title = homeLayout?.seo?.title?.trim() ? normalizeLegacyTitle(homeLayout.seo.title) : OFFICIAL_SITE_NAME;
    description = homeLayout?.seo?.description?.trim() || defaultDesc;
    if (!noindex && homeLayout?.seo?.robots) {
      robots = homeLayout.seo.robots;
    }
    if (homeLayout?.seo?.ogImage) {
      ogImage = toAbsoluteUrl(baseUrl, homeLayout.seo.ogImage) || ogImage;
    }
    graph.push(buildPersonEntity(baseUrl, settings));
  } else if (cleanPath === '/articles') {
    title = `Articles | ${titleSuffix}`;
    description = `Browse published articles, essays, and reflections by ${personName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Articles', path: '/articles' }]));
  } else if (cleanPath.startsWith('/articles/') && article) {
    title = `${article.seoTitle || article.title} | ${titleSuffix}`;
    description = article.seoDescription || article.excerpt || defaultDesc;
    ogType = 'article';
    ogImage = toAbsoluteUrl(baseUrl, article.coverImage) || ogImage;
    graph.push(
      buildPersonEntity(baseUrl, settings),
      buildBreadcrumbs(baseUrl, [
        { name: 'Home', path: '/' },
        { name: 'Articles', path: '/articles' },
        { name: article.title, path: cleanPath },
      ]),
      {
        '@type': 'Article',
        headline: article.title,
        description,
        url: canonicalUrl,
        mainEntityOfPage: canonicalUrl,
        image: ogImage,
        datePublished: article.publishedAt || article.createdAt,
        dateModified: article.updatedAt || article.publishedAt || article.createdAt,
        author: {
          '@type': 'Person',
          name: article.authorName || personName,
        },
        publisher: {
          '@id': `${baseUrl}/#person`,
        },
        ...(article.category ? { articleSection: article.category } : {}),
      }
    );
  } else if (cleanPath === '/videos') {
    title = `Videos | ${titleSuffix}`;
    description = `Watch educational and informational videos curated by ${personName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Videos', path: '/videos' }]));
  } else if (cleanPath.startsWith('/videos/') && video) {
    title = `${video.title} | Videos | ${titleSuffix}`;
    description = video.description || defaultDesc;
    ogType = 'video.other';
    ogImage = toAbsoluteUrl(baseUrl, video.thumbnailUrl) || ogImage;
    graph.push(
      buildBreadcrumbs(baseUrl, [
        { name: 'Home', path: '/' },
        { name: 'Videos', path: '/videos' },
        { name: video.title, path: cleanPath },
      ]),
      {
        '@type': 'VideoObject',
        name: video.title,
        description,
        thumbnailUrl: ogImage,
        uploadDate: video.publishedAt || video.createdAt,
        embedUrl: video.sourceUrl,
        contentUrl: canonicalUrl,
      }
    );
  } else if (cleanPath === '/gallery') {
    title = `Gallery | ${titleSuffix}`;
    description = `Explore curated photography albums and visual stories from ${personName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Gallery', path: '/gallery' }]));
  } else if (cleanPath.startsWith('/gallery/') && album) {
    title = `${album.title} | Gallery | ${titleSuffix}`;
    description = album.description || defaultDesc;
    ogImage = toAbsoluteUrl(baseUrl, album.coverImage) || ogImage;
    graph.push(
      buildBreadcrumbs(baseUrl, [
        { name: 'Home', path: '/' },
        { name: 'Gallery', path: '/gallery' },
        { name: album.title, path: cleanPath },
      ]),
      {
        '@type': 'ImageGallery',
        name: album.title,
        description,
        url: canonicalUrl,
        image: ogImage,
      }
    );
  } else if (cleanPath === '/documents') {
    title = `Educational Resources & Documents | ${titleSuffix}`;
    description = `Download study notes, presentations, worksheets, and guides shared by ${personName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Documents', path: '/documents' }]));
  } else if (cleanPath.startsWith('/documents/') && documentRecord) {
    title = `${documentRecord.title} | Documents | ${titleSuffix}`;
    description = documentRecord.description || defaultDesc;
    graph.push(
      buildBreadcrumbs(baseUrl, [
        { name: 'Home', path: '/' },
        { name: 'Documents', path: '/documents' },
        { name: documentRecord.title, path: cleanPath },
      ]),
      {
        '@type': 'LearningResource',
        name: documentRecord.title,
        description,
        url: canonicalUrl,
        ...(documentRecord.educationLevel ? { educationalLevel: documentRecord.educationLevel } : {}),
        ...(documentRecord.resourceType || documentRecord.category
          ? { learningResourceType: documentRecord.resourceType || documentRecord.category }
          : {}),
        ...(documentRecord.language ? { inLanguage: documentRecord.language } : {}),
        ...(documentRecord.fileType ? { encodingFormat: documentRecord.fileType } : {}),
      }
    );
  } else if (cleanPath === '/about') {
    title = `${page?.seoTitle || page?.title || 'About'} | ${titleSuffix}`;
    description = page?.seoDescription || settings.templateDesign?.identity?.shortIntro || defaultDesc;
    graph.push(
      buildPersonEntity(baseUrl, settings),
      buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'About', path: '/about' }])
    );
  } else if (cleanPath === '/contact') {
    title = `${page?.seoTitle || page?.title || 'Contact'} | ${titleSuffix}`;
    description = page?.seoDescription || `Send a direct inquiry or message to ${personName}.`;
    graph.push(
      buildPersonEntity(baseUrl, settings),
      buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Contact', path: '/contact' }])
    );
  } else if (cleanPath === '/literature') {
    title = `Literature | ${titleSuffix}`;
    description = `Nepali poems, ghazals, stories, essays and literary reflections by ${personName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Literature', path: '/literature' }]));
  } else if (cleanPath === '/travel') {
    title = `Travel Diaries | ${titleSuffix}`;
    description = `Photographic travel stories, mountain routes and field notes by ${personName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Travel', path: '/travel' }]));
  } else if (cleanPath === '/disclaimer') {
    title = `${page?.seoTitle || page?.title || 'Disclaimer'} | ${titleSuffix}`;
    description = page?.seoDescription || `Editorial disclaimer and content notice for ${siteName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Disclaimer', path: '/disclaimer' }]));
  } else if (cleanPath === '/privacy-policy') {
    title = `${page?.seoTitle || page?.title || 'Privacy Policy'} | ${titleSuffix}`;
    description = page?.seoDescription || `Privacy policy for ${siteName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Privacy Policy', path: '/privacy-policy' }]));
  } else if (cleanPath === '/terms-of-service') {
    title = `${page?.seoTitle || page?.title || 'Terms of Use'} | ${titleSuffix}`;
    description = page?.seoDescription || `Terms of use for ${siteName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Terms of Use', path: '/terms-of-service' }]));
  } else if (cleanPath === '/rss') {
    title = `RSS Feed | ${titleSuffix}`;
    description = `Subscribe to updates and articles from ${siteName} via RSS 2.0.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'RSS Feed', path: '/rss' }]));
  } else if (cleanPath === '/sitemap') {
    title = `Sitemap | ${titleSuffix}`;
    description = `Full HTML sitemap of pages, articles, videos, gallery albums, and resources on ${siteName}.`;
    graph.push(buildBreadcrumbs(baseUrl, [{ name: 'Home', path: '/' }, { name: 'Sitemap', path: '/sitemap' }]));
  } else if (cleanPath === '/search') {
    title = `Search | ${titleSuffix}`;
    description = `Search articles, literature, travel stories, photos, and videos on ${siteName}.`;
  } else if (page) {
    const safePageTitle = page.title || siteName;
    title = `${page.seoTitle || safePageTitle} | ${titleSuffix}`;
    description = page.seoDescription || defaultDesc;
    graph.push(
      buildBreadcrumbs(baseUrl, [
        { name: 'Home', path: '/' },
        { name: safePageTitle, path: cleanPath },
      ])
    );
  } else if (statusCode === 404) {
    title = `Page Not Found | ${titleSuffix}`;
    description = `The requested page could not be found on ${siteName}.`;
  } else {
    const label = cleanPath.replace(/^\//, '').replace(/[-/]+/g, ' ').trim();
    title = label ? `${label.replace(/\b\w/g, (c) => c.toUpperCase())} | ${titleSuffix}` : title;
  }

  return {
    title,
    description,
    canonicalUrl,
    robots,
    ogType,
    ogImage,
    siteName,
    twitterCard: 'summary_large_image',
    twitterHandle: settings.seoConfig?.twitterHandle?.trim() || undefined,
    googleVerificationCode: settings.seoConfig?.googleVerificationCode?.trim() || undefined,
    bingVerificationCode: settings.seoConfig?.bingVerificationCode?.trim() || undefined,
    faviconUrl: toAbsoluteUrl(baseUrl, settings.templateDesign?.identity?.faviconUrl) || undefined,
    rssUrl: `${baseUrl}/rss.xml`,
    jsonLd: enableJsonLd
      ? {
          '@context': 'https://schema.org',
          '@graph': graph,
        }
      : undefined,
  };
}

export function renderSeoHeadTags(meta: ResolvedSeoMeta): string {
  const tags: string[] = [
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `<link rel="alternate" type="application/rss+xml" title="${escapeHtmlAttr(meta.siteName)} RSS Feed" href="${escapeHtmlAttr(meta.rssUrl)}" />`,
  ];

  if (meta.faviconUrl) {
    tags.push(`<link rel="icon" href="${escapeHtmlAttr(meta.faviconUrl)}" />`);
  }
  if (meta.googleVerificationCode) {
    tags.push(`<meta name="google-site-verification" content="${escapeHtmlAttr(meta.googleVerificationCode)}" />`);
  }
  if (meta.bingVerificationCode) {
    tags.push(`<meta name="msvalidate.01" content="${escapeHtmlAttr(meta.bingVerificationCode)}" />`);
  }

  tags.push(
    `<meta property="og:site_name" content="${escapeHtmlAttr(meta.siteName)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(meta.ogType)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />`,
    `<meta name="twitter:card" content="${escapeHtmlAttr(meta.twitterCard)}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImage)}" />`
  );

  if (meta.twitterHandle) {
    const handle = meta.twitterHandle.startsWith('@') ? meta.twitterHandle : `@${meta.twitterHandle}`;
    tags.push(`<meta name="twitter:site" content="${escapeHtmlAttr(handle)}" />`);
  }

  if (meta.jsonLd) {
    const safeJson = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
    tags.push(`<script type="application/ld+json" data-cms-jsonld="1">${safeJson}</script>`);
  }

  return tags.join('\n    ');
}

export function injectSeoIntoHtml(html: string, meta: ResolvedSeoMeta): string {
  const cleaned = html
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\s+name=["'](?:description|robots|google-site-verification|msvalidate\.01|twitter:[^"']+)["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\s*/gi, '')
    .replace(/<link\s+rel=["'](?:canonical|alternate|icon)["'][^>]*>\s*/gi, '')
    .replace(/<script[^>]*data-cms-jsonld=["']1["'][^>]*>[\s\S]*?<\/script>\s*/gi, '');

  const headBlock = `    ${renderSeoHeadTags(meta)}\n`;
  if (cleaned.includes('</head>')) {
    return cleaned.replace('</head>', `${headBlock}  </head>`);
  }
  return cleaned;
}

export async function resolveServerRouteSeoMeta(
  repo: CmsRepository,
  pathname: string,
  settings: SiteSettings,
  statusCode = 200
): Promise<ResolvedSeoMeta> {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  if (isNoindexPath(clean, settings, statusCode)) {
    return buildRouteSeoData({ pathname: clean, settings, statusCode });
  }

  let homeLayout: HomeLayoutDocument | undefined;
  let article: ArticleRecord | null = null;
  let video: VideoRecord | null = null;
  let album: GalleryAlbumRecord | null = null;
  let documentRecord: DocumentRecord | null = null;
  let page: PageRecord | null = null;

  try {
    if (clean === '/') {
      homeLayout = await repo.getPublishedHomeLayout();
    } else if (clean === '/about' || clean === '/contact') {
      page = await repo.getPageBySlug(clean.slice(1), false);
    } else {
      const segs = clean.slice(1).split('/');
      if (segs.length === 2 && segs[0] === 'articles') {
        article = await repo.getArticleBySlug(segs[1], false);
      } else if (segs.length === 2 && segs[0] === 'videos') {
        video = await repo.getVideoBySlug(segs[1], false);
      } else if (segs.length === 2 && segs[0] === 'gallery') {
        album = await repo.getGalleryAlbumBySlug(segs[1], false);
      } else if (segs.length === 2 && segs[0] === 'documents') {
        documentRecord = await repo.getDocumentBySlug(segs[1], false);
      } else if (
        segs.length === 1 &&
        !['articles', 'videos', 'gallery', 'documents', 'sitemap', 'rss', 'search'].includes(segs[0])
      ) {
        page = await repo.getPageBySlug(segs[0], false);
      }
    }
  } catch {
    // Fallback gracefully to site-level metadata on transient DB lookup failure
  }

  return buildRouteSeoData({
    pathname: clean,
    settings,
    homeLayout,
    article,
    video,
    album,
    documentRecord,
    page,
    statusCode,
  });
}
