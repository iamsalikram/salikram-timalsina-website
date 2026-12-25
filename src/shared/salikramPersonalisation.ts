import {
  SALIKRAM_FILM_MANIFEST,
  SALIKRAM_PHOTO_MANIFEST,
  type SalikramPhotoEntry,
} from './salikramManifest';
import type { ArticleRecord, GalleryAlbumRecord, GalleryPhotoRecord, VideoRecord } from './types';
import type {
  LifeLatelyItemRecord,
  LiteratureWorkRecord,
  TravelDestinationRecord,
} from './v2Types';

export const FIRST_DRAFT_PERSONALISATION_VERSION = 'v1-first-draft';

interface AlbumBlueprint {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  coverRelativePath: string;
  photoRelativePaths: readonly string[];
}

export const SALIKRAM_ALBUM_BLUEPRINTS: readonly AlbumBlueprint[] = [
  {
    id: 'alb-sk-kalinchok-2026',
    slug: 'kalinchok-january-2026',
    title: 'Kalinchok — January 2026',
    description: 'School visit to Kalinchok, 17–18 January 2026.',
    category: 'Kalinchok',
    coverRelativePath: 'photos/welcome-ridges.webp',
    photoRelativePaths: [
      'photos/welcome-ridges.webp',
      'photos/welcome-overlook.webp',
      'photos/last-light.webp',
      'photos/mountain-trail.webp',
      'photos/quiet-valley.webp',
      'photos/bell.webp',
      'photos/cliff-walk.webp',
      'photos/bronze-bell.webp',
      'photos/ridge-path.webp',
      'photos/share.webp',
    ],
  },
  {
    id: 'alb-sk-mustang-2020',
    slug: 'on-the-way-to-mustang-2020',
    title: 'On the Way to Mustang — March 2020',
    description: 'Grade 12 tour, on the way to Mustang, March 2020.',
    category: 'Mustang',
    coverRelativePath: 'photos/snowy-valley.webp',
    photoRelativePaths: [
      'photos/snowy-valley.webp',
      'photos/nepal-flag.webp',
      'photos/snow-shadow.webp',
      'photos/snow-line.webp',
    ],
  },
  {
    id: 'alb-sk-hills-moments',
    slug: 'hills-temples-quiet-moments',
    title: 'Hills, Temples & Quiet Moments',
    description: 'Hillsides, clouds, temples and peaceful horizons.',
    category: 'Landscape',
    coverRelativePath: 'photos/blue-peaks.webp',
    photoRelativePaths: [
      'photos/blue-peaks.webp',
      'photos/cloud-sea.webp',
      'photos/hillside.webp',
      'photos/city-sky.webp',
      'photos/green-ridges.webp',
      'photos/low-clouds.webp',
      'photos/temple.webp',
      'photos/tree-sky.webp',
      'photos/misty-village.webp',
      'photos/paddle.webp',
      'photos/steps.webp',
      'photos/panorama.webp',
    ],
  },
  {
    id: 'alb-sk-portraits-everyday',
    slug: 'portraits-and-everyday-moments',
    title: 'Portraits & Everyday Moments',
    description: 'Personal portraits and quiet moments gathered along the way.',
    category: 'Portraits',
    coverRelativePath: 'photos/navy-portrait.webp',
    photoRelativePaths: [
      'photos/grey-coat.webp',
      'photos/garden-bench.webp',
      'photos/navy-portrait.webp',
      'photos/garden-smile.webp',
      'photos/football.webp',
      'photos/puppy.webp',
      'photos/winter-chair.webp',
    ],
  },
] as const;

const photoMetaByPath = new Map<string, SalikramPhotoEntry>(
  SALIKRAM_PHOTO_MANIFEST.map((p) => [p.relativePath.toLowerCase(), p])
);

function resolveUrl(urlByRelative: Map<string, string>, relPath: string): string {
  return String(urlByRelative.get(relPath.toLowerCase()) || '').trim();
}

export function buildPersonalisedAlbumsAndPhotos(
  urlByRelative: Map<string, string>,
  options?: { status?: 'draft' | 'published'; nowIso?: string }
): {
  albums: GalleryAlbumRecord[];
  photos: GalleryPhotoRecord[];
} {
  const status = options?.status || 'published';
  const nowIso = options?.nowIso || new Date().toISOString();
  const albums: GalleryAlbumRecord[] = [];
  const photos: GalleryPhotoRecord[] = [];

  for (const bp of SALIKRAM_ALBUM_BLUEPRINTS) {
    const coverUrl = resolveUrl(urlByRelative, bp.coverRelativePath);
    const albumPhotos: GalleryPhotoRecord[] = [];

    bp.photoRelativePaths.forEach((relPath, idx) => {
      const imageUrl = resolveUrl(urlByRelative, relPath);
      if (!imageUrl) return;
      const meta = photoMetaByPath.get(relPath.toLowerCase());
      const title =
        meta?.caption && !meta.location
          ? meta.caption
          : meta?.slot || relPath.split('/').pop() || 'Photograph';
      const caption =
        meta?.caption && meta?.location
          ? `${meta.caption}`
          : meta?.caption || meta?.alt || '';
      const photoId = `ph-sk-${bp.id}-${meta?.id || idx}-${idx + 1}`;

      const photoRecord: GalleryPhotoRecord = {
        id: photoId,
        albumId: bp.id,
        title,
        caption,
        altText: meta?.alt || title,
        imageUrl,
        cropMode: 'landscape',
        sortOrder: idx + 1,
        createdAt: nowIso,
      };
      albumPhotos.push(photoRecord);
      photos.push(photoRecord);
    });

    if (albumPhotos.length === 0) continue;

    albums.push({
      id: bp.id,
      slug: bp.slug,
      title: bp.title,
      description: bp.description,
      category: bp.category,
      coverImage: coverUrl || albumPhotos[0].imageUrl,
      status,
      publishedAt: status === 'published' ? nowIso : '',
      createdAt: nowIso,
      photoCount: albumPhotos.length,
    });
  }

  return { albums, photos };
}

export function buildPersonalisedVideos(
  urlByRelative: Map<string, string>,
  options?: { status?: 'draft' | 'published'; nowIso?: string }
): VideoRecord[] {
  const status = options?.status || 'published';
  const nowIso = options?.nowIso || new Date().toISOString();
  const out: VideoRecord[] = [];

  for (const film of SALIKRAM_FILM_MANIFEST) {
    const sourceUrl = resolveUrl(urlByRelative, film.relativePath);
    if (!sourceUrl) continue;
    const thumbnailUrl = resolveUrl(urlByRelative, film.posterRelativePath);
    out.push({
      id: `vid-sk-${film.id}`,
      slug: `salikram-${film.id}`,
      title: film.title,
      description: `${film.title} (${film.orientation})`,
      category: 'Field Films',
      duration: `0:${String(film.seconds).padStart(2, '0')}`,
      thumbnailUrl,
      sourceType: 'mp4',
      sourceUrl,
      views: 0,
      status,
      sortOrder: film.id,
      publishedAt: status === 'published' ? nowIso : '',
      createdAt: nowIso,
    });
  }

  return out;
}

export function buildPersonalisedTravel(
  urlByRelative: Map<string, string>,
  options?: { status?: 'draft' | 'published'; nowIso?: string }
): TravelDestinationRecord[] {
  const status = options?.status || 'published';
  const nowIso = options?.nowIso || new Date().toISOString();
  const kalinchokCover =
    resolveUrl(urlByRelative, 'photos/mountain-trail.webp') ||
    resolveUrl(urlByRelative, 'photos/welcome-ridges.webp');
  const mustangCover =
    resolveUrl(urlByRelative, 'photos/snowy-valley.webp') ||
    resolveUrl(urlByRelative, 'photos/snow-line.webp');

  const items: TravelDestinationRecord[] = [];

  if (kalinchokCover) {
    items.push({
      id: 'trv-sk-kalinchok',
      slug: 'kalinchok-january-2026',
      name: 'Kalinchok',
      nameNe: 'कालिन्चोक',
      region: 'Dolakha District',
      country: 'Nepal',
      latitude: 27.758,
      longitude: 86.033,
      coverImage: kalinchokCover,
      summary: 'School visit to Kalinchok, 17–18 January 2026.',
      storyHtml:
        '<p>School visit to Kalinchok on 17–18 January 2026 — crisp winter mornings above layered ridges, temple bells against distant peaks, and mist moving across the valleys below.</p>',
      duration: '17–18 Jan 2026',
      difficulty: 'Moderate',
      altitude: '3,842 m',
      bestSeason: 'Winter / Clear Skies',
      estimatedBudget: '',
      distance: '',
      itinerary: [
        {
          day: 1,
          title: 'Arrival & Ridge Walk',
          description: 'Reached the ridge overlooking layered winter hills and late afternoon light.',
          elevation: '3,700 m',
        },
        {
          day: 2,
          title: 'Kalinchok Summit & Morning Light',
          description: 'Early climb to the summit temple under clear skies and thin golden mist.',
          elevation: '3,842 m',
        },
      ],
      budget: [],
      linkedGallerySlug: 'kalinchok-january-2026',
      linkedVideoSlug: 'salikram-163',
      linkedArticleSlug: '',
      featured: true,
      status,
      sortOrder: 1,
      publishedAt: status === 'published' ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (mustangCover) {
    items.push({
      id: 'trv-sk-mustang',
      slug: 'on-the-way-to-mustang-2020',
      name: 'On the Way to Mustang',
      nameNe: 'मुस्ताङ यात्रामा',
      region: 'Gandaki / Mustang Corridor',
      country: 'Nepal',
      latitude: 28.784,
      longitude: 83.72,
      coverImage: mustangCover,
      summary: 'Grade 12 tour, on the way to Mustang, March 2020.',
      storyHtml:
        '<p>Grade 12 tour, on the way to Mustang, March 2020 — sunlight spilling across snow-dusted valleys, crisp shadow lines on towering slopes, and the national flag raised against white peaks.</p>',
      duration: 'March 2020',
      difficulty: 'Tour',
      altitude: 'High Himalayan Valley',
      bestSeason: 'Spring',
      estimatedBudget: '',
      distance: '',
      itinerary: [
        {
          day: 1,
          title: 'Mountain Corridor',
          description: 'Travelling northward alongside river gorges toward snow-covered slopes.',
          elevation: '2,700 m+',
        },
        {
          day: 2,
          title: 'Snow Line Overlook',
          description: 'Bright sunlight over snow-draped ridges along the route to Mustang.',
          elevation: '3,500 m+',
        },
      ],
      budget: [],
      linkedGallerySlug: 'on-the-way-to-mustang-2020',
      linkedVideoSlug: 'salikram-166',
      linkedArticleSlug: '',
      featured: true,
      status,
      sortOrder: 2,
      publishedAt: status === 'published' ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return items;
}

export function buildPersonalisedLifeLately(
  urlByRelative: Map<string, string>,
  options?: { status?: 'draft' | 'published'; nowIso?: string }
): LifeLatelyItemRecord[] {
  const status = options?.status || 'published';
  const nowIso = options?.nowIso || new Date().toISOString();

  const kalinchokRidges = resolveUrl(urlByRelative, 'photos/welcome-ridges.webp');
  const cliffWalk = resolveUrl(urlByRelative, 'photos/cliff-walk.webp');
  const snowLine = resolveUrl(urlByRelative, 'photos/snow-line.webp');

  const items: LifeLatelyItemRecord[] = [
    {
      id: 'll-sk-quote-1',
      itemType: 'quote',
      title: 'Words I write. Places I explore. Moments I capture.',
      titleNe: 'म लेख्छु शब्दहरू। डुल्छु नयाँ ठाउँहरू। र कैद गर्छु पलहरू।',
      subtitle: 'Digital Space Motto',
      description: 'Personal guiding words behind this digital notebook and photography archive.',
      imageUrl: cliffWalk,
      mediaUrl: '',
      href: '/about',
      meta: { attribution: 'Salikram Timalsina' },
      progressPercent: 0,
      displayDate: nowIso.slice(0, 10),
      featured: true,
      sortOrder: 1,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  if (kalinchokRidges) {
    items.push({
      id: 'll-sk-memory-kalinchok',
      itemType: 'memory',
      title: 'School visit to Kalinchok',
      titleNe: 'कालिन्चोक शैक्षिक भ्रमण',
      subtitle: '17–18 January 2026',
      description: 'Morning mist and layered blue ridges photographed during the school visit to Kalinchok.',
      imageUrl: kalinchokRidges,
      mediaUrl: '',
      href: '/gallery/kalinchok-january-2026',
      meta: { date: '2026-01-17', location: 'Kalinchok' },
      progressPercent: 0,
      displayDate: '2026-01-17',
      featured: true,
      sortOrder: 2,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (cliffWalk) {
    items.push({
      id: 'll-sk-place-kalinchok',
      itemType: 'place',
      title: 'Kalinchok',
      titleNe: 'कालिन्चोक',
      subtitle: 'School visit · 17–18 January 2026',
      description: 'High winter ridges, bells and clear Himalayan morning horizons.',
      imageUrl: cliffWalk,
      mediaUrl: '',
      href: '/travel',
      meta: { location: 'Kalinchok' },
      progressPercent: 0,
      displayDate: '2026-01-18',
      featured: true,
      sortOrder: 3,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (snowLine) {
    items.push({
      id: 'll-sk-place-mustang',
      itemType: 'place',
      title: 'On the way to Mustang',
      titleNe: 'मुस्ताङ यात्रामा',
      subtitle: 'Grade 12 tour · March 2020',
      description: 'Snow-dusted peaks and sunlit valleys on the route north.',
      imageUrl: snowLine,
      mediaUrl: '',
      href: '/gallery/on-the-way-to-mustang-2020',
      meta: { location: 'On the way to Mustang' },
      progressPercent: 0,
      displayDate: '2020-03-15',
      featured: true,
      sortOrder: 4,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return items;
}

export function buildPersonalisedStarterContent(
  urlByRelative: Map<string, string>,
  options?: { status?: 'draft' | 'published'; nowIso?: string }
): {
  articles: ArticleRecord[];
  literature: LiteratureWorkRecord[];
} {
  const status = options?.status || 'published';
  const nowIso = options?.nowIso || new Date().toISOString();
  const templeImg = resolveUrl(urlByRelative, 'photos/temple.webp') || resolveUrl(urlByRelative, 'photos/snowy-valley.webp');
  const lastLightImg = resolveUrl(urlByRelative, 'photos/last-light.webp') || templeImg;

  const articles: ArticleRecord[] = [
    {
      id: 'art-sk-welcome-note',
      slug: 'welcome-to-my-digital-space',
      title: 'Welcome to My Digital Space',
      subtitle: 'A quiet home for writing, travel notes, photography and learning resources.',
      category: 'Notes',
      tags: ['Digital Space', 'Writing', 'Nepal'],
      excerpt: 'Words I write. Places I explore. Moments I capture. Full essays and reflections will be published and updated from the CMS.',
      bodyHtml:
        '<p>Words I write. Places I explore. Moments I capture.</p><p>This digital space brings together essays, Nepali literature, travel photographs from Kalinchok and the road to Mustang, short motion clips, and structured study resources. Every article and note here can be edited directly through the Administration Console.</p>',
      coverImage: templeImg,
      coverCrop: 'landscape',
      authorName: 'Salikram Timalsina',
      readingTime: '1 min read',
      featured: true,
      status,
      seoTitle: 'Welcome to My Digital Space — Salikram Timalsina',
      seoDescription: 'Words I write. Places I explore. Moments I capture.',
      commentsEnabled: true,
      views: 0,
      publishedAt: status === 'published' ? nowIso.slice(0, 10) : null,
      meta: {
        authorBio: 'Educator, writer, photographer and lifelong learner from Nepal.',
        authorAvatar: resolveUrl(urlByRelative, 'brand/author.png'),
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const literature: LiteratureWorkRecord[] = [
    {
      id: 'lit-sk-first-note',
      slug: 'mountain-light-note',
      title: 'In Mountain Light',
      titleNe: 'पहाडी उज्यालोमा संक्षिप्त टिपोट',
      subtitle: 'प्रारम्भिक सम्पादकीय टिपोट',
      genre: 'मुक्तक',
      language: 'bilingual',
      excerpt: 'शब्द, यात्रा र सम्झनाका पलहरू — जहाँ लेखन र तस्बिर एकै ठाउँमा भेटिन्छन्।',
      body:
        'शब्द, यात्रा र सम्झनाका पलहरू — जहाँ लेखन र तस्बिर एकै ठाउँमा भेटिन्छन्।\n\nयो रचनात्मक खण्ड एडमिन कन्सोलबाट जुनसुकै बेला सम्पादन वा विस्तार गर्न सकिन्छ।',
      quoteHighlight: 'Words I write. Places I explore. Moments I capture.',
      isPoetry: false,
      coverImage: lastLightImg,
      authorName: 'सालिकराम तिमल्सिना',
      readingTime: '1 min',
      featured: true,
      status,
      commentsEnabled: true,
      likesCount: 0,
      views: 0,
      seoTitle: 'In Mountain Light — Salikram Timalsina',
      seoDescription: 'शब्द, यात्रा र सम्झनाका पलहरू — Salikram Timalsina.',
      publishedAt: status === 'published' ? nowIso.slice(0, 10) : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return { articles, literature };
}
