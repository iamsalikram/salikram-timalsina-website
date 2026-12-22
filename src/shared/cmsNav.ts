import type { AdminModuleKey } from './types';

export interface CmsNavItem {
  id: string;
  key: AdminModuleKey;
  label: string;
  labelNe: string;
  tab?: string;
  badgeKey?: 'pendingComments' | 'unreadMessages' | 'pendingReviewArticles';
  advancedOnly?: boolean;
  action?: 'notifications' | 'create-article' | 'create-ad' | 'upload-media' | 'checklist';
}

export interface CmsNavGroup {
  id: string;
  title: string;
  titleNe: string;
  iconName:
    | 'dashboard'
    | 'designer'
    | 'publications'
    | 'media'
    | 'education'
    | 'personal'
    | 'communication'
    | 'analytics'
    | 'monetisation'
    | 'settings';
  items: CmsNavItem[];
}

/**
 * Exact 10 primary CMS navigation groups for Administration Console v1.1.0.
 * Reuses all existing modules and routes without creating duplicate screens or tables.
 */
export const CMS_NAV_GROUPS: CmsNavGroup[] = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    titleNe: 'ड्यासबोर्ड',
    iconName: 'dashboard',
    items: [
      { id: 'dash-overview', key: 'overview', label: 'Overview', labelNe: 'सारांश', tab: 'overview' },
      { id: 'dash-quick', key: 'overview', label: 'Quick Actions', labelNe: 'छिटो कार्यहरू', tab: 'overview' },
      { id: 'dash-activity', key: 'overview', label: 'Recent Activity', labelNe: 'हालैका गतिविधि', tab: 'recent-activity' },
      { id: 'dash-notifs', key: 'overview', label: 'Notifications', labelNe: 'सूचनाहरू', action: 'notifications' },
      { id: 'dash-checklist', key: 'overview', label: 'Website Setup Checklist', labelNe: 'सेटअप सूची', action: 'checklist' },
    ],
  },
  {
    id: 'website-designer',
    title: 'Website Designer',
    titleNe: 'वेबसाइट डिजाइनर',
    iconName: 'designer',
    items: [
      { id: 'wd-visual', key: 'website-designer', label: 'Visual Page Designer', labelNe: 'भिजुअल पृष्ठ डिजाइनर' },
      { id: 'wd-identity', key: 'site-identity', label: 'Site Identity', labelNe: 'साइट पहिचान' },
      { id: 'wd-welcome', key: 'welcome-page', label: 'Welcome Page', labelNe: 'स्वागत पृष्ठ' },
      { id: 'wd-home', key: 'home-manager', label: 'Homepage', labelNe: 'गृहपृष्ठ' },
      { id: 'wd-header', key: 'template-editor', label: 'Header and Navigation', labelNe: 'हेडर र मेनु', tab: 'navigation' },
      { id: 'wd-footer', key: 'template-editor', label: 'Footer', labelNe: 'फुटर', tab: 'footer' },
      { id: 'wd-banners', key: 'site-identity', label: 'Page Banners', labelNe: 'पृष्ठ ब्यानरहरू', tab: 'banners' },
      { id: 'wd-colors', key: 'template-editor', label: 'Colours and Typography', labelNe: 'रङ र फन्ट', tab: 'colors' },
      { id: 'wd-sidebars', key: 'template-editor', label: 'Sidebar Layouts', labelNe: 'साइडबार लेआउट', tab: 'layout' },
      { id: 'wd-mobile', key: 'template-editor', label: 'Mobile Appearance', labelNe: 'मोबाइल रूप', tab: 'layout', advancedOnly: true },
      { id: 'wd-langs', key: 'languages', label: 'Languages', labelNe: 'भाषाहरू' },
      { id: 'wd-clock', key: 'welcome-page', label: 'Clock, Date and Weather', labelNe: 'घडी, मिति र मौसम', tab: 'information' },
      { id: 'wd-login-app', key: 'login-appearance', label: 'Admin Login Appearance', labelNe: 'लगइन पृष्ठ डिजाइन' },
    ],
  },
  {
    id: 'publications',
    title: 'Publications',
    titleNe: 'प्रकाशनहरू',
    iconName: 'publications',
    items: [
      { id: 'pub-all', key: 'articles', label: 'All Publications', labelNe: 'सबै प्रकाशनहरू', tab: 'all' },
      { id: 'pub-articles', key: 'articles', label: 'Articles', labelNe: 'लेखहरू', tab: 'all', badgeKey: 'pendingReviewArticles' },
      { id: 'pub-lit', key: 'literature', label: 'Nepali Literature', labelNe: 'नेपाली साहित्य' },
      { id: 'pub-travel', key: 'travel', label: 'Travel Diaries', labelNe: 'यात्रा डायरी' },
      { id: 'pub-pages', key: 'pages', label: 'Pages', labelNe: 'पृष्ठहरू' },
      { id: 'pub-cats', key: 'articles', label: 'Categories and Tags', labelNe: 'श्रेणी र ट्याग', tab: 'categories' },
      { id: 'pub-drafts', key: 'articles', label: 'Drafts', labelNe: 'ड्राफ्टहरू', tab: 'drafts' },
      { id: 'pub-sched', key: 'articles', label: 'Scheduled', labelNe: 'तालिकाबद्ध', tab: 'scheduled' },
      { id: 'pub-live', key: 'articles', label: 'Published', labelNe: 'प्रकाशित', tab: 'published' },
      { id: 'pub-arch', key: 'articles', label: 'Archived', labelNe: 'अभिलेख', tab: 'archived', advancedOnly: true },
      { id: 'pub-trash', key: 'articles', label: 'Trash', labelNe: 'रद्दीटोकरी', tab: 'trash', advancedOnly: true },
    ],
  },
  {
    id: 'media',
    title: 'Media',
    titleNe: 'मिडिया',
    iconName: 'media',
    items: [
      { id: 'med-lib', key: 'media', label: 'Media Library', labelNe: 'मिडिया लाइब्रेरी' },
      { id: 'med-upload', key: 'media', label: 'Upload Media', labelNe: 'मिडिया अपलोड', action: 'upload-media' },
      { id: 'med-photos', key: 'gallery', label: 'Photography', labelNe: 'फोटोग्राफी' },
      { id: 'med-albums', key: 'gallery', label: 'Photo Albums', labelNe: 'फोटो एल्बम' },
      { id: 'med-videos', key: 'videos', label: 'Videos', labelNe: 'भिडियोहरू' },
      { id: 'med-playlists', key: 'videos', label: 'Playlists', labelNe: 'प्लेलिस्टहरू' },
      { id: 'med-audio', key: 'media', label: 'Audio', labelNe: 'अडियो', advancedOnly: true },
      { id: 'med-usage', key: 'media', label: 'Media Usage', labelNe: 'मिडिया प्रयोग', advancedOnly: true },
    ],
  },
  {
    id: 'education',
    title: 'Education',
    titleNe: 'शिक्षा',
    iconName: 'education',
    items: [
      { id: 'edu-all', key: 'documents', label: 'Learning Resources', labelNe: 'सिकाइ सामग्री' },
      { id: 'edu-grades', key: 'documents', label: 'Grades and Classes', labelNe: 'कक्षा र तह', tab: 'grades' },
      { id: 'edu-subjects', key: 'documents', label: 'Subjects', labelNe: 'विषयहरू', tab: 'subjects' },
      { id: 'edu-units', key: 'documents', label: 'Units and Chapters', labelNe: 'एकाइ र पाठ', advancedOnly: true },
      { id: 'edu-notes', key: 'documents', label: 'Study Notes', labelNe: 'अध्ययन नोट्स' },
      { id: 'edu-qbank', key: 'documents', label: 'Question Banks', labelNe: 'प्रश्न बैंक' },
      { id: 'edu-model', key: 'documents', label: 'Model Questions', labelNe: 'नमुना प्रश्न' },
      { id: 'edu-slides', key: 'documents', label: 'Presentations', labelNe: 'प्रस्तुतीकरण' },
      { id: 'edu-sheets', key: 'documents', label: 'Worksheets', labelNe: 'कार्यपत्रक' },
      { id: 'edu-downloads', key: 'documents', label: 'Download Centre', labelNe: 'डाउनलोड केन्द्र' },
      { id: 'edu-versions', key: 'documents', label: 'File Versions', labelNe: 'फाइल संस्करण', advancedOnly: true },
    ],
  },
  {
    id: 'personal-space',
    title: 'Personal Space',
    titleNe: 'व्यक्तिगत संसार',
    iconName: 'personal',
    items: [
      { id: 'ps-profile', key: 'profile', label: 'Personal Profile', labelNe: 'व्यक्तिगत प्रोफाइल' },
      { id: 'ps-about', key: 'about-manager', label: 'About Me', labelNe: 'मेरो बारेमा' },
      { id: 'ps-edu-exp', key: 'about-manager', label: 'Education and Experience', labelNe: 'शिक्षा र अनुभव' },
      { id: 'ps-skills', key: 'about-manager', label: 'Skills and Achievements', labelNe: 'सीप र उपलब्धि' },
      { id: 'ps-journey', key: 'about-manager', label: 'Personal Journey', labelNe: 'व्यक्तिगत यात्रा' },
      { id: 'ps-life', key: 'life-lately', label: 'Life Lately', labelNe: 'हालैको जीवन' },
      { id: 'ps-reading', key: 'life-lately', label: 'Reading Desk', labelNe: 'पठन डेस्क' },
      { id: 'ps-music', key: 'life-lately', label: 'Music and Playlists', labelNe: 'संगीत र प्लेलिस्ट' },
      { id: 'ps-places', key: 'life-lately', label: 'Favourite Places', labelNe: 'मनपर्ने स्थानहरू' },
      { id: 'ps-memories', key: 'life-lately', label: 'Personal Memories', labelNe: 'व्यक्तिगत सम्झना' },
      { id: 'ps-quotes', key: 'life-lately', label: 'Quotes', labelNe: 'उद्धरणहरू' },
      { id: 'ps-socials', key: 'template-editor', label: 'Social Profiles', labelNe: 'सामाजिक प्रोफाइल', tab: 'social' },
      { id: 'ps-wall', key: 'social-wall', label: 'Social Wall', labelNe: 'सामाजिक भित्ता' },
    ],
  },
  {
    id: 'communication',
    title: 'Communication',
    titleNe: 'सञ्चार',
    iconName: 'communication',
    items: [
      { id: 'com-inbox', key: 'messages', label: 'Inbox', labelNe: 'इनबक्स', badgeKey: 'unreadMessages' },
      { id: 'com-contact', key: 'messages', label: 'Contact Messages', labelNe: 'सम्पर्क सन्देश' },
      { id: 'com-guestbook', key: 'guestbook', label: 'Guestbook', labelNe: 'अतिथि पुस्तिका' },
      { id: 'com-comments', key: 'comments', label: 'Comments', labelNe: 'प्रतिक्रियाहरू', badgeKey: 'pendingComments' },
      { id: 'com-mod', key: 'comments', label: 'Moderation', labelNe: 'समीक्षा' },
      { id: 'com-news', key: 'newsletter', label: 'Newsletter', labelNe: 'न्यूजलेटर' },
      { id: 'com-subs', key: 'newsletter', label: 'Subscribers', labelNe: 'सदस्यहरू', tab: 'subscribers' },
      { id: 'com-camp', key: 'newsletter', label: 'Email Campaigns', labelNe: 'इमेल अभियान', tab: 'campaigns' },
      { id: 'com-tpl', key: 'messages', label: 'Email Templates', labelNe: 'इमेल टेम्प्लेट', tab: 'templates', advancedOnly: true },
      { id: 'com-auto', key: 'messages', label: 'Automatic Replies', labelNe: 'स्वचालित जवाफ', tab: 'auto-reply' },
      { id: 'com-logs', key: 'messages', label: 'Delivery Logs', labelNe: 'डेलिभरी लग', tab: 'outbox', advancedOnly: true },
      { id: 'com-ann', key: 'announcements', label: 'Announcements', labelNe: 'घोषणाहरू' },
    ],
  },
  {
    id: 'analytics',
    title: 'Analytics',
    titleNe: 'विश्लेषण',
    iconName: 'analytics',
    items: [
      { id: 'an-ov', key: 'analytics', label: 'Overview', labelNe: 'सारांश' },
      { id: 'an-vis', key: 'analytics', label: 'Visitors', labelNe: 'आगन्तुकहरू' },
      { id: 'an-views', key: 'analytics', label: 'Page Views', labelNe: 'पृष्ठ दृश्यहरू' },
      { id: 'an-pop', key: 'analytics', label: 'Popular Content', labelNe: 'लोकप्रिय सामग्री' },
      { id: 'an-src', key: 'analytics', label: 'Traffic Sources', labelNe: 'ट्राफिक स्रोत' },
      { id: 'an-dl', key: 'analytics', label: 'Download Statistics', labelNe: 'डाउनलोड तथ्याङ्क' },
      { id: 'an-seo', key: 'seo', label: 'SEO Manager', labelNe: 'SEO प्रबन्धक' },
      { id: 'an-se', key: 'seo', label: 'Search Engine Settings', labelNe: 'खोज इन्जिन सेटिङ', advancedOnly: true },
      { id: 'an-map', key: 'seo', label: 'Sitemap and RSS', labelNe: 'साइटम्याप र RSS', advancedOnly: true },
    ],
  },
  {
    id: 'monetisation',
    title: 'Monetisation',
    titleNe: 'आम्दानी र विज्ञापन',
    iconName: 'monetisation',
    items: [
      { id: 'mon-ov', key: 'ads', label: 'Overview', labelNe: 'सारांश', tab: 'overview' },
      { id: 'mon-slots', key: 'ads', label: 'Advertisement Placements', labelNe: 'विज्ञापन स्थानहरू', tab: 'placements' },
      { id: 'mon-new', key: 'ads', label: 'Create Advertisement', labelNe: 'विज्ञापन सिर्जना', action: 'create-ad' },
      { id: 'mon-camp', key: 'ads', label: 'Campaigns', labelNe: 'अभियानहरू', tab: 'campaigns' },
      { id: 'mon-spons', key: 'ads', label: 'Sponsors', labelNe: 'प्रायोजकहरू', tab: 'sponsors' },
      { id: 'mon-pay', key: 'ads', label: 'Payments', labelNe: 'भुक्तानी', tab: 'payments', advancedOnly: true },
      { id: 'mon-earn', key: 'ads', label: 'Earnings', labelNe: 'आम्दानी', tab: 'earnings' },
      { id: 'mon-adsense', key: 'ads', label: 'AdSense Settings', labelNe: 'AdSense सेटिङ', tab: 'settings', advancedOnly: true },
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
      { id: 'set-account', key: 'account', label: 'My Account', labelNe: 'मेरो खाता' },
      { id: 'set-sec', key: 'account', label: 'Security', labelNe: 'सुरक्षा', tab: 'security', advancedOnly: true },
      { id: 'set-int', key: 'integrations', label: 'Integrations', labelNe: 'इन्टिग्रेसनहरू', advancedOnly: true },
      { id: 'set-bak', key: 'backup', label: 'Backup and Restore', labelNe: 'ब्याकअप र पुनर्स्थापना' },
      { id: 'set-logs', key: 'activity-logs', label: 'Activity Logs', labelNe: 'गतिविधि लग', advancedOnly: true },
      { id: 'set-health', key: 'overview', label: 'Website Health', labelNe: 'वेबसाइट स्वास्थ्य', tab: 'website-health' },
      { id: 'set-adv', key: 'settings', label: 'Advanced Settings', labelNe: 'उन्नत सेटिङ', advancedOnly: true },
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
