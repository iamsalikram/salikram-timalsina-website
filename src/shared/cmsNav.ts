import type { AdminModuleKey } from './types';

export interface CmsNavItem {
  id: string;
  key: AdminModuleKey;
  label: string;
  labelNe: string;
  tab?: string;
  badgeKey?: 'pendingComments' | 'unreadMessages' | 'pendingReviewArticles';
  action?: 'notifications' | 'create-article' | 'create-ad' | 'upload-media' | 'checklist';
}

export interface CmsNavGroup {
  id: string;
  title: string;
  titleNe: string;
  iconName:
    | 'dashboard'
    | 'website'
    | 'content'
    | 'media'
    | 'messages'
    | 'analytics'
    | 'settings';
  items: CmsNavItem[];
}

/**
 * Simplified 7 top-level CMS navigation groups.
 * Preserves every existing module and route without Simple/Advanced hiding.
 */
export const CMS_NAV_GROUPS: CmsNavGroup[] = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    titleNe: 'ड्यासबोर्ड',
    iconName: 'dashboard',
    items: [
      { id: 'dash-overview', key: 'overview', label: 'Overview', labelNe: 'सारांश', tab: 'overview' },
      { id: 'dash-activity', key: 'overview', label: 'Recent Activity', labelNe: 'हालैका गतिविधि', tab: 'recent-activity' },
      { id: 'dash-notifs', key: 'overview', label: 'Notifications', labelNe: 'सूचनाहरू', action: 'notifications' },
      { id: 'dash-checklist', key: 'overview', label: 'Setup Checklist', labelNe: 'सेटअप सूची', action: 'checklist' },
    ],
  },
  {
    id: 'website',
    title: 'Website',
    titleNe: 'वेबसाइट',
    iconName: 'website',
    items: [
      { id: 'web-identity', key: 'site-identity', label: 'Site Identity', labelNe: 'साइट पहिचान' },
      { id: 'web-welcome', key: 'welcome-page', label: 'Welcome Page', labelNe: 'स्वागत पृष्ठ' },
      { id: 'web-home', key: 'home-manager', label: 'Home', labelNe: 'गृहपृष्ठ' },
      { id: 'web-banners', key: 'site-identity', label: 'Page Banners', labelNe: 'पृष्ठ ब्यानरहरू', tab: 'banners' },
      { id: 'web-nav', key: 'template-editor', label: 'Navigation & Footer', labelNe: 'मेनु र फुटर', tab: 'navigation' },
      { id: 'web-footer', key: 'template-editor', label: 'Footer Links', labelNe: 'फुटर लिङ्क', tab: 'footer' },
      { id: 'web-designer', key: 'website-designer', label: 'Website Designer', labelNe: 'भिजुअल डिजाइनर' },
      { id: 'web-colors', key: 'template-editor', label: 'Colours & Typography', labelNe: 'रङ र फन्ट', tab: 'colors' },
      { id: 'web-layout', key: 'template-editor', label: 'Sidebar & Mobile Layout', labelNe: 'साइडबार र मोबाइल', tab: 'layout' },
      { id: 'web-langs', key: 'languages', label: 'Languages', labelNe: 'भाषाहरू' },
      { id: 'web-clock', key: 'welcome-page', label: 'Clock & Weather', labelNe: 'घडी र मौसम', tab: 'information' },
      { id: 'web-login-app', key: 'login-appearance', label: 'Login Appearance', labelNe: 'लगइन पृष्ठ डिजाइन' },
    ],
  },
  {
    id: 'content',
    title: 'Content',
    titleNe: 'सामग्री',
    iconName: 'content',
    items: [
      { id: 'cnt-articles', key: 'articles', label: 'Articles', labelNe: 'लेखहरू', tab: 'all', badgeKey: 'pendingReviewArticles' },
      { id: 'cnt-lit', key: 'literature', label: 'Nepali Literature', labelNe: 'नेपाली साहित्य' },
      { id: 'cnt-travel', key: 'travel', label: 'Travel Diaries', labelNe: 'यात्रा डायरी' },
      { id: 'cnt-pages', key: 'pages', label: 'Pages', labelNe: 'पृष्ठहरू' },
      { id: 'cnt-cats', key: 'articles', label: 'Categories & Tags', labelNe: 'श्रेणी र ट्याग', tab: 'categories' },
      { id: 'cnt-drafts', key: 'articles', label: 'Drafts & Scheduled', labelNe: 'ड्राफ्ट र तालिकाबद्ध', tab: 'drafts' },
      { id: 'cnt-arch', key: 'articles', label: 'Archived & Trash', labelNe: 'अभिलेख र रद्दी', tab: 'archived' },
      { id: 'cnt-edu', key: 'documents', label: 'Education & Downloads', labelNe: 'शिक्षा र डाउनलोड' },
      { id: 'cnt-about', key: 'about-manager', label: 'About Me', labelNe: 'मेरो बारेमा' },
      { id: 'cnt-profile', key: 'profile', label: 'Personal Profile', labelNe: 'व्यक्तिगत प्रोफाइल' },
      { id: 'cnt-life', key: 'life-lately', label: 'Personal Space / Life Lately', labelNe: 'हालैको जीवन' },
      { id: 'cnt-social', key: 'social-wall', label: 'Social Wall', labelNe: 'सामाजिक भित्ता' },
      { id: 'cnt-social-links', key: 'template-editor', label: 'Social Profiles', labelNe: 'सामाजिक प्रोफाइल', tab: 'social' },
    ],
  },
  {
    id: 'media',
    title: 'Media',
    titleNe: 'मिडिया',
    iconName: 'media',
    items: [
      { id: 'med-lib', key: 'media', label: 'Media Library', labelNe: 'मिडिया लाइब्रेरी' },
      { id: 'med-import', key: 'media', label: 'Bulk Asset Import', labelNe: 'बल्क इम्पोर्ट', tab: 'import' },
      { id: 'med-upload', key: 'media', label: 'Upload Media', labelNe: 'मिडिया अपलोड', action: 'upload-media' },
      { id: 'med-photos', key: 'gallery', label: 'Photography & Albums', labelNe: 'फोटोग्राफी र एल्बम' },
      { id: 'med-videos', key: 'videos', label: 'Videos & Playlists', labelNe: 'भिडियो र प्लेलिस्ट' },
    ],
  },
  {
    id: 'messages',
    title: 'Messages',
    titleNe: 'सन्देशहरू',
    iconName: 'messages',
    items: [
      { id: 'msg-inbox', key: 'messages', label: 'Inbox & Contact', labelNe: 'इनबक्स र सम्पर्क', badgeKey: 'unreadMessages' },
      { id: 'msg-guestbook', key: 'guestbook', label: 'Guestbook', labelNe: 'अतिथि पुस्तिका' },
      { id: 'msg-comments', key: 'comments', label: 'Comments & Moderation', labelNe: 'प्रतिक्रियाहरू', badgeKey: 'pendingComments' },
      { id: 'msg-news', key: 'newsletter', label: 'Newsletter & Subscribers', labelNe: 'न्यूजलेटर र सदस्यहरू' },
      { id: 'msg-camp', key: 'newsletter', label: 'Email Campaigns', labelNe: 'इमेल अभियान', tab: 'campaigns' },
      { id: 'msg-tpl', key: 'messages', label: 'Email Templates & Auto-Reply', labelNe: 'टेम्प्लेट र स्वचालित जवाफ', tab: 'templates' },
      { id: 'msg-logs', key: 'messages', label: 'Delivery Logs', labelNe: 'डेलिभरी लग', tab: 'outbox' },
      { id: 'msg-ann', key: 'announcements', label: 'Announcements', labelNe: 'घोषणाहरू' },
    ],
  },
  {
    id: 'analytics',
    title: 'Analytics',
    titleNe: 'विश्लेषण',
    iconName: 'analytics',
    items: [
      { id: 'an-ov', key: 'analytics', label: 'Traffic & Reports', labelNe: 'ट्राफिक र प्रतिवेदन' },
      { id: 'an-seo', key: 'seo', label: 'SEO & Sitemap', labelNe: 'SEO र साइटम्याप' },
      { id: 'an-ads', key: 'ads', label: 'Monetisation & Ads', labelNe: 'आम्दानी र विज्ञापन', tab: 'overview' },
      { id: 'an-spons', key: 'ads', label: 'Sponsors & Earnings', labelNe: 'प्रायोजक र आम्दानी', tab: 'earnings' },
      { id: 'an-adsense', key: 'ads', label: 'AdSense & Payments', labelNe: 'AdSense र भुक्तानी', tab: 'settings' },
    ],
  },
  {
    id: 'settings',
    title: 'Settings',
    titleNe: 'सेटिङहरू',
    iconName: 'settings',
    items: [
      { id: 'set-gen', key: 'settings', label: 'General Settings', labelNe: 'सामान्य सेटिङ' },
      { id: 'set-maint', key: 'maintenance', label: 'Maintenance Centre', labelNe: 'मर्मत केन्द्र' },
      { id: 'set-account', key: 'account', label: 'My Account & Security', labelNe: 'मेरो खाता र सुरक्षा' },
      { id: 'set-int', key: 'integrations', label: 'Integrations', labelNe: 'इन्टिग्रेसनहरू' },
      { id: 'set-bak', key: 'backup', label: 'Backup & Restore', labelNe: 'ब्याकअप र पुनर्स्थापना' },
      { id: 'set-logs', key: 'activity-logs', label: 'Activity Logs', labelNe: 'गतिविधि लग' },
      { id: 'set-health', key: 'overview', label: 'Website Health', labelNe: 'वेबसाइट स्वास्थ्य', tab: 'website-health' },
      { id: 'set-help', key: 'help', label: 'Help Centre', labelNe: 'सहायता केन्द्र' },
    ],
  },
];

export const ALL_VALID_ADMIN_MODULES = new Set<AdminModuleKey>([
  'overview',
  'website-designer',
  'home-manager',
  'articles',
  'pages',
  'videos',
  'gallery',
  'documents',
  'media',
  'comments',
  'template-editor',
  'announcements',
  'analytics',
  'ads',
  'seo',
  'messages',
  'newsletter',
  'users',
  'integrations',
  'maintenance',
  'backup',
  'security',
  'activity-logs',
  'settings',
  'profile',
  'welcome-page',
  'site-identity',
  'about-manager',
  'literature',
  'travel',
  'social-wall',
  'guestbook',
  'life-lately',
  'languages',
  'login-appearance',
  'account',
  'help',
]);

export function resolveCmsRouteAlias(rawSegment: string): { module: AdminModuleKey; defaultTab?: string } | null {
  const seg = (rawSegment || '').trim().toLowerCase();
  if (!seg || seg === 'dashboard') return { module: 'overview' };
  if (seg === 'designer' || seg === 'visual-designer' || seg === 'page-designer') return { module: 'website-designer' };
  if (seg === 'v2-welcome' || seg === 'welcome') return { module: 'welcome-page' };
  if (seg === 'version-manager' || seg === 'homepage') return { module: 'home-manager' };
  if (seg === 'about') return { module: 'about-manager' };
  if (seg === 'identity' || seg === 'branding') return { module: 'site-identity' };
  if (seg === 'downloads' || seg === 'resources' || seg === 'education') return { module: 'documents' };
  if (seg === 'layout') return { module: 'template-editor', defaultTab: 'layout' };
  if (seg === 'appearance' || seg === 'colors') return { module: 'template-editor', defaultTab: 'colors' };
  if (seg === 'header-nav' || seg === 'navigation') return { module: 'template-editor', defaultTab: 'navigation' };
  if (seg === 'footer') return { module: 'template-editor', defaultTab: 'footer' };
  if (seg === 'social') return { module: 'template-editor', defaultTab: 'social' };
  if (seg === 'docs' || seg === 'guide' || seg === 'documentation') return { module: 'help' };
  if (seg === 'my-account' || seg === 'users' || seg === 'roles' || seg === 'permissions') return { module: 'account' };
  if (seg === 'security') return { module: 'account', defaultTab: 'security' };
  if (seg === 'sessions') return { module: 'account', defaultTab: 'sessions' };
  if (seg === 'admin-login-appearance' || seg === 'login-design') return { module: 'login-appearance' };
  if (ALL_VALID_ADMIN_MODULES.has(seg as AdminModuleKey)) {
    return { module: seg as AdminModuleKey };
  }
  return null;
}

export function findGroupForModule(moduleKey: AdminModuleKey): string {
  for (const grp of CMS_NAV_GROUPS) {
    if (grp.items.some((i) => i.key === moduleKey)) return grp.id;
  }
  return 'dashboard';
}

export interface DesignerPageDefinition {
  id: string;
  number: string;
  name: string;
  path: string;
  editorKind: 'welcome' | 'home' | 'about' | 'banner';
  bannerAssetKey?:
    | 'homepageHero'
    | 'literatureBanner'
    | 'travelBanner'
    | 'photographyBanner'
    | 'videosBanner'
    | 'resourcesBanner'
    | 'downloadsBanner'
    | 'socialBanner'
    | 'contactBanner'
    | 'lifeLatelyBanner';
  description: string;
  previewLayout: 'welcome' | 'home' | 'about' | 'grid' | 'reader' | 'map' | 'video' | 'split';
  hasVisibilityToggle?: boolean;
  openModule?: AdminModuleKey;
}

export const DESIGNER_PAGES: DesignerPageDefinition[] = [
  { id: 'welcome', number: '01', name: 'Welcome Page', path: '/welcome', editorKind: 'welcome', description: 'Full-screen opening cover with greeting, portrait, clock, Nepali date and weather.', previewLayout: 'welcome', hasVisibilityToggle: true, openModule: 'welcome-page' },
  { id: 'homepage', number: '02', name: 'Homepage', path: '/', editorKind: 'home', description: 'Main magazine front page with hero, publications, literature, travel and newsletter.', previewLayout: 'home', hasVisibilityToggle: false, openModule: 'home-manager' },
  { id: 'about', number: '03', name: 'About Me', path: '/about', editorKind: 'about', description: 'Personal story, portrait, skills, passions, journey timeline and CV download.', previewLayout: 'about', hasVisibilityToggle: true, openModule: 'about-manager' },
  { id: 'articles', number: '04', name: 'Articles', path: '/articles', editorKind: 'banner', bannerAssetKey: 'homepageHero', description: 'Browse essays and blog articles with category filters and featured header.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'articles' },
  { id: 'article-reader', number: '05', name: 'Article Reader', path: '/articles', editorKind: 'banner', bannerAssetKey: 'homepageHero', description: 'Reading layout for individual articles with cover banner and related stories.', previewLayout: 'reader', hasVisibilityToggle: false, openModule: 'articles' },
  { id: 'literature', number: '06', name: 'Nepali Literature', path: '/literature', editorKind: 'banner', bannerAssetKey: 'literatureBanner', description: 'Poems, ghazals, stories, essays and reflections in Nepali and English.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'literature' },
  { id: 'travel', number: '07', name: 'Travel Diaries', path: '/travel', editorKind: 'banner', bannerAssetKey: 'travelBanner', description: 'Interactive destination map, Himalayan itineraries, budgets and field notes.', previewLayout: 'map', hasVisibilityToggle: true, openModule: 'travel' },
  { id: 'photography', number: '08', name: 'Photography', path: '/gallery', editorKind: 'banner', bannerAssetKey: 'photographyBanner', description: 'Curated photo albums and full-screen gallery viewer.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'gallery' },
  { id: 'videos', number: '09', name: 'Videos', path: '/videos', editorKind: 'banner', bannerAssetKey: 'videosBanner', description: 'Dark cinema-style video showcase and playlists.', previewLayout: 'video', hasVisibilityToggle: true, openModule: 'videos' },
  { id: 'resources', number: '10', name: 'Learning Resources', path: '/resources', editorKind: 'banner', bannerAssetKey: 'resourcesBanner', description: 'Grades, subjects, study notes, presentations and worksheets.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'documents' },
  { id: 'downloads', number: '11', name: 'Download Centre', path: '/downloads', editorKind: 'banner', bannerAssetKey: 'downloadsBanner', description: 'Public downloadable PDFs, guides and educational handouts.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'documents' },
  { id: 'social', number: '12', name: 'Social Wall', path: '/social', editorKind: 'banner', bannerAssetKey: 'socialBanner', description: 'Curated updates from Instagram, YouTube, TikTok, X, Facebook and LinkedIn.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'social-wall' },
  { id: 'contact', number: '13', name: 'Contact and Guestbook', path: '/contact', editorKind: 'banner', bannerAssetKey: 'contactBanner', description: 'Direct contact form, FAQs and moderated visitor guestbook notes.', previewLayout: 'split', hasVisibilityToggle: true, openModule: 'messages' },
  { id: 'life-lately', number: '14', name: 'Life Lately', path: '/life-lately', editorKind: 'banner', bannerAssetKey: 'lifeLatelyBanner', description: 'Reading desk, music, quotes, memories and favourite places.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'life-lately' },
];

export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function pushHistory<T>(state: HistoryState<T>, next: T, maxSize = 40): HistoryState<T> {
  return {
    past: [...state.past.slice(-(maxSize - 1)), state.present],
    present: next,
    future: [],
  };
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}

export function moveArrayItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export const MEDIA_COLLECTIONS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Files' },
  { id: 'branding', label: 'Branding' },
  { id: 'welcome', label: 'Welcome Page' },
  { id: 'backgrounds', label: 'Backgrounds' },
  { id: 'personal', label: 'Personal Photos' },
  { id: 'articles', label: 'Articles' },
  { id: 'literature', label: 'Literature' },
  { id: 'travel', label: 'Travel' },
  { id: 'photography', label: 'Photography' },
  { id: 'videos', label: 'Videos' },
  { id: 'education', label: 'Educational Resources' },
  { id: 'documents', label: 'Documents' },
  { id: 'email', label: 'Email Assets' },
];
