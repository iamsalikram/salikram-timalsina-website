import {
  SALIKRAM_ASSET_URLS,
  SALIKRAM_TEMPLATE_PHOTO_MANIFEST,
  SALIKRAM_TEMPLATE_VIDEO_MANIFEST,
} from './salikramTemplateAssets';
import type { ArticleRecord, GalleryAlbumRecord, GalleryPhotoRecord, VideoRecord } from './types';
import type {
  LifeLatelyItemRecord,
  LiteratureWorkRecord,
  TravelDestinationRecord,
} from './v2Types';

const TEMPLATE_DATE = '2026-12-25T00:00:00.000Z';
const TEMPLATE_DAY = '2026-12-25';

interface TemplateAlbumDef {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  coverUrl: string;
  photoUrls: readonly string[];
}

const TEMPLATE_ALBUM_DEFS: readonly TemplateAlbumDef[] = [
  {
    id: 'alb-tpl-kalinchok',
    slug: 'kalinchok-january-2026',
    title: 'Kalinchok',
    description: 'School visit, January 17–18, 2026.',
    category: 'Kalinchok',
    coverUrl: SALIKRAM_ASSET_URLS.welcome.desktop,
    photoUrls: [
      SALIKRAM_ASSET_URLS.welcome.desktop,
      SALIKRAM_ASSET_URLS.welcome.mobile,
      SALIKRAM_ASSET_URLS.banners.literature,
      SALIKRAM_ASSET_URLS.banners.travel,
      SALIKRAM_ASSET_URLS.banners.downloads,
      SALIKRAM_ASSET_URLS.banners.contact,
      SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
      SALIKRAM_ASSET_URLS.travel.kalinchokBronzeBell,
      SALIKRAM_ASSET_URLS.footer.landscape,
      SALIKRAM_ASSET_URLS.social.share,
    ],
  },
  {
    id: 'alb-tpl-mustang',
    slug: 'on-the-way-to-mustang-2020',
    title: 'On the Way to Mustang',
    description: 'Grade 12 educational tour, March 2020, on the way to Mustang.',
    category: 'Mustang',
    coverUrl: SALIKRAM_ASSET_URLS.homepage.hero,
    photoUrls: [
      SALIKRAM_ASSET_URLS.homepage.hero,
      SALIKRAM_ASSET_URLS.about.journey,
      SALIKRAM_ASSET_URLS.admin.loginDesktop,
      SALIKRAM_ASSET_URLS.travel.mustangSnowLine,
    ],
  },
  {
    id: 'alb-tpl-mountains-landscapes',
    slug: 'mountains-and-landscapes',
    title: 'Mountains & Landscapes',
    description: 'Ridges, clouds, slopes and horizons.',
    category: 'Mountains',
    coverUrl: SALIKRAM_ASSET_URLS.banners.photography,
    photoUrls: [
      SALIKRAM_ASSET_URLS.banners.photography,
      SALIKRAM_ASSET_URLS.banners.videos,
      SALIKRAM_ASSET_URLS.admin.loginMobile,
      SALIKRAM_ASSET_URLS.banners.education,
      SALIKRAM_ASSET_URLS.banners.socialWall,
      SALIKRAM_ASSET_URLS.banners.about,
      SALIKRAM_ASSET_URLS.travel.panorama,
    ],
  },
  {
    id: 'alb-tpl-culture-nature',
    slug: 'culture-and-nature',
    title: 'Culture & Nature',
    description: 'Temples, mist, lakes and quiet outdoor moments.',
    category: 'Culture',
    coverUrl: SALIKRAM_ASSET_URLS.banners.articles,
    photoUrls: [
      SALIKRAM_ASSET_URLS.banners.articles,
      SALIKRAM_ASSET_URLS.banners.personalSpace,
      SALIKRAM_ASSET_URLS.homepage.newsletter,
      SALIKRAM_ASSET_URLS.travel.lake,
      SALIKRAM_ASSET_URLS.photography.steps,
    ],
  },
  {
    id: 'alb-tpl-personal-everyday',
    slug: 'personal-moments-everyday-life',
    title: 'Personal Moments & Everyday Life',
    description: 'Portraits and everyday photographs.',
    category: 'Personal Moments',
    coverUrl: SALIKRAM_ASSET_URLS.homepage.portrait,
    photoUrls: [
      SALIKRAM_ASSET_URLS.welcome.portrait,
      SALIKRAM_ASSET_URLS.about.main,
      SALIKRAM_ASSET_URLS.homepage.portrait,
      SALIKRAM_ASSET_URLS.about.contact,
      SALIKRAM_ASSET_URLS.about.interests,
      SALIKRAM_ASSET_URLS.photography.puppy,
      SALIKRAM_ASSET_URLS.photography.winterChair,
    ],
  },
] as const;

const photoByUrl = new Map(SALIKRAM_TEMPLATE_PHOTO_MANIFEST.map((p) => [p.url, p]));

export const SALIKRAM_BUILT_IN_PHOTOS: GalleryPhotoRecord[] = TEMPLATE_ALBUM_DEFS.flatMap((a) =>
  a.photoUrls.map((url, idx) => {
    const meta = photoByUrl.get(url);
    return {
      id: `ph-tpl-${a.id}-${idx + 1}`,
      albumId: a.id,
      title: meta?.location ? meta.slot : meta?.caption || meta?.slot || 'Photograph',
      caption: meta?.caption || '',
      altText: meta?.alt || meta?.caption || 'Photograph by Salikram Timalsina',
      imageUrl: url,
      cropMode: 'landscape',
      sortOrder: idx + 1,
      createdAt: TEMPLATE_DATE,
    };
  })
);

export const SALIKRAM_BUILT_IN_ALBUMS: GalleryAlbumRecord[] = TEMPLATE_ALBUM_DEFS.map((a) => {
  const photos = SALIKRAM_BUILT_IN_PHOTOS.filter((p) => p.albumId === a.id);
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    description: a.description,
    category: a.category,
    coverImage: a.coverUrl,
    status: 'published',
    publishedAt: TEMPLATE_DAY,
    createdAt: TEMPLATE_DATE,
    photos,
    photoCount: photos.length,
  };
});

export const SALIKRAM_BUILT_IN_VIDEOS: VideoRecord[] = SALIKRAM_TEMPLATE_VIDEO_MANIFEST.map((v, idx) => ({
  id: `vid-tpl-${v.id}`,
  slug: v.slug,
  title: v.title,
  description: v.description,
  category: v.category,
  duration: v.duration,
  thumbnailUrl: v.posterUrl,
  sourceType: 'mp4',
  sourceUrl: v.url,
  views: 0,
  status: 'published',
  sortOrder: idx + 1,
  publishedAt: TEMPLATE_DAY,
  createdAt: TEMPLATE_DATE,
}));

export const SALIKRAM_BUILT_IN_TRAVEL: TravelDestinationRecord[] = [
  {
    id: 'trv-tpl-kalinchok',
    slug: 'kalinchok-january-2026',
    name: 'Kalinchok',
    nameNe: 'कालिन्चोक',
    region: 'Dolakha District',
    country: 'Nepal',
    latitude: 27.758,
    longitude: 86.033,
    coverImage: SALIKRAM_ASSET_URLS.banners.travel,
    summary: 'School visit, January 17–18, 2026.',
    storyHtml:
      '<p>Photographs from the school visit to Kalinchok on January 17–18, 2026 — crisp winter skies over layered ridges, early mist drifting through the valleys, and temple bells echoing against distant peaks.</p>',
    duration: '17–18 Jan 2026',
    difficulty: 'School Visit',
    altitude: '',
    bestSeason: 'Winter',
    estimatedBudget: '',
    distance: '',
    itinerary: [
      {
        day: 1,
        title: 'January 17, 2026 — Ridges & Evening Light',
        description: 'Layered blue ridges and quiet evening glow across the valley.',
      },
      {
        day: 2,
        title: 'January 18, 2026 — Morning Horizon',
        description: 'Clear morning views overlooking the ridges, bells and mountain trails.',
      },
    ],
    budget: [],
    linkedGallerySlug: 'kalinchok-january-2026',
    linkedVideoSlug: 'mist-between-ridges',
    linkedArticleSlug: '',
    featured: true,
    status: 'published',
    sortOrder: 1,
    publishedAt: TEMPLATE_DAY,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
  {
    id: 'trv-tpl-mustang',
    slug: 'on-the-way-to-mustang-2020',
    name: 'On the Way to Mustang',
    nameNe: 'मुस्ताङ यात्रामा',
    region: 'Gandaki / Mustang Route',
    country: 'Nepal',
    latitude: 28.784,
    longitude: 83.72,
    coverImage: SALIKRAM_ASSET_URLS.homepage.hero,
    summary: 'Grade 12 educational tour, March 2020, on the way to Mustang.',
    storyHtml:
      '<p>Frames gathered during the Grade 12 educational tour in March 2020, on the way to Mustang — sunlight falling across snow-dusted valleys, deep mountain shadows, and the national flag raised against white slopes.</p>',
    duration: 'March 2020',
    difficulty: 'Educational Tour',
    altitude: '',
    bestSeason: 'Spring',
    estimatedBudget: '',
    distance: '',
    itinerary: [
      {
        day: 1,
        title: 'March 2020 — Snow-Dusted Valley',
        description: 'Travel along the mountain corridor surrounded by steep sunlit slopes.',
      },
      {
        day: 2,
        title: 'March 2020 — Along the Snow Line',
        description: 'Wide alpine horizons beneath drifting clouds and snow-covered ridges.',
      },
    ],
    budget: [],
    linkedGallerySlug: 'on-the-way-to-mustang-2020',
    linkedVideoSlug: 'above-the-clouds',
    linkedArticleSlug: '',
    featured: true,
    status: 'published',
    sortOrder: 2,
    publishedAt: TEMPLATE_DAY,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
];

export const SALIKRAM_BUILT_IN_LIFE_LATELY: LifeLatelyItemRecord[] = [
  {
    id: 'll-tpl-quote',
    itemType: 'quote',
    title: 'Words I write. Places I explore. Moments I capture.',
    titleNe: 'म लेख्ने शब्दहरू। म घुम्ने ठाउँहरू। म कैद गर्ने क्षणहरू।',
    subtitle: 'Digital Space',
    description: 'The guiding thought behind Salikram Timalsina — Digital Space.',
    imageUrl: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
    mediaUrl: '',
    href: '/about',
    meta: { attribution: 'Salikram Timalsina' },
    progressPercent: 0,
    displayDate: TEMPLATE_DAY,
    featured: true,
    status: 'published',
    sortOrder: 1,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
  {
    id: 'll-tpl-memory-kalinchok',
    itemType: 'memory',
    title: 'School visit to Kalinchok',
    titleNe: 'कालिन्चोक शैक्षिक भ्रमण',
    subtitle: 'January 17–18, 2026',
    description: 'Layered blue ridges and a glowing horizon during the school visit to Kalinchok.',
    imageUrl: SALIKRAM_ASSET_URLS.welcome.desktop,
    mediaUrl: '',
    href: '/gallery/kalinchok-january-2026',
    meta: { date: '2026-01-17', location: 'Kalinchok' },
    progressPercent: 0,
    displayDate: '2026-01-17',
    featured: true,
    status: 'published',
    sortOrder: 2,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
  {
    id: 'll-tpl-place-kalinchok',
    itemType: 'place',
    title: 'Kalinchok',
    titleNe: 'कालिन्चोक',
    subtitle: 'School visit · Jan 17–18, 2026',
    description: 'High winter ridges, bells and calm mountain air.',
    imageUrl: SALIKRAM_ASSET_URLS.travel.kalinchokCliffWalk,
    mediaUrl: '',
    href: '/travel',
    meta: { location: 'Kalinchok' },
    progressPercent: 0,
    displayDate: '2026-01-18',
    featured: true,
    status: 'published',
    sortOrder: 3,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
  {
    id: 'll-tpl-place-mustang',
    itemType: 'place',
    title: 'On the Way to Mustang',
    titleNe: 'मुस्ताङ यात्रामा',
    subtitle: 'Grade 12 tour · March 2020',
    description: 'Snow-covered valleys and clouds above wooded slopes.',
    imageUrl: SALIKRAM_ASSET_URLS.travel.mustangSnowLine,
    mediaUrl: '',
    href: '/gallery/on-the-way-to-mustang-2020',
    meta: { location: 'On the way to Mustang' },
    progressPercent: 0,
    displayDate: '2020-03-15',
    featured: true,
    status: 'published',
    sortOrder: 4,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
];

export const SALIKRAM_BUILT_IN_ARTICLES: ArticleRecord[] = [
  {
    id: 'art-tpl-welcome',
    slug: 'welcome-to-my-digital-space',
    title: 'Welcome to My Digital Space',
    subtitle: 'A quiet home for writing, travel notes, photography and learning.',
    category: 'Notes',
    tags: ['Digital Space', 'Writing', 'Nepal'],
    excerpt: 'Words I write. Places I explore. Moments I capture. Essays and reflections can be edited or added anytime from the Administration Console.',
    bodyHtml:
      '<p>Words I write. Places I explore. Moments I capture.</p><p>This space brings together essays, Nepali literature, travel photographs from Kalinchok and the road to Mustang, short motion clips, and learning resources. Every article and page can be updated directly through the Administration Console.</p>',
    coverImage: SALIKRAM_ASSET_URLS.banners.articles,
    coverCrop: 'landscape',
    authorName: 'Salikram Timalsina',
    readingTime: '1 min read',
    featured: true,
    status: 'published',
    seoTitle: 'Welcome to My Digital Space — Salikram Timalsina',
    seoDescription: 'Words I write. Places I explore. Moments I capture.',
    commentsEnabled: true,
    views: 0,
    publishedAt: TEMPLATE_DAY,
    meta: {
      authorBio: 'Educator, writer, photographer and lifelong learner from Nepal.',
      authorAvatar: SALIKRAM_ASSET_URLS.branding.authorAvatar,
    },
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
];

export const SALIKRAM_BUILT_IN_LITERATURE: LiteratureWorkRecord[] = [
  {
    id: 'lit-tpl-intro',
    slug: 'in-mountain-light',
    title: 'In Mountain Light',
    titleNe: 'पहाडी उज्यालोमा संक्षिप्त टिपोट',
    subtitle: 'सम्पादकीय टिपोट',
    genre: 'विचार',
    language: 'bilingual',
    excerpt: 'शब्द, यात्रा र सम्झनाका पलहरू — जहाँ लेखन र तस्बिर एकै ठाउँमा भेटिन्छन्।',
    body:
      'शब्द, यात्रा र सम्झनाका पलहरू — जहाँ लेखन र तस्बिर एकै ठाउँमा भेटिन्छन्।\n\nयो खण्ड एडमिन कन्सोलबाट जुनसुकै बेला सम्पादन वा विस्तार गर्न सकिन्छ।',
    quoteHighlight: 'Words I write. Places I explore. Moments I capture.',
    isPoetry: false,
    coverImage: SALIKRAM_ASSET_URLS.banners.literature,
    authorName: 'सालिकराम तिमल्सिना',
    readingTime: '1 min',
    featured: true,
    status: 'published',
    commentsEnabled: true,
    likesCount: 0,
    views: 0,
    seoTitle: 'In Mountain Light — Salikram Timalsina',
    seoDescription: 'शब्द, यात्रा र सम्झनाका पलहरू — Salikram Timalsina.',
    publishedAt: TEMPLATE_DAY,
    createdAt: TEMPLATE_DATE,
    updatedAt: TEMPLATE_DATE,
  },
];
