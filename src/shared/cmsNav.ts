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
    | 'articles'
    | 'literature'
    | 'travel'
    | 'photos'
    | 'videos'
    | 'media'
    | 'social'
    | 'inbox'
    | 'settings'
    | 'content'
    | 'messages'
    | 'analytics';
  standaloneKey?: AdminModuleKey;
  badgeKey?: 'pendingComments' | 'unreadMessages' | 'pendingReviewArticles';
  items: CmsNavItem[];
}

/**
 * Exact 11 clean primary CMS sidebar items:
 * 1. Dashboard
 * 2. Website (expandable: 11 subpages)
 * 3. Articles
 * 4. Literature
 * 5. Travel
 * 6. Photos
 * 7. Videos
 * 8. Media Library
 * 9. Social Media
 * 10. Inbox
 * 11. Settings
 */
export const CMS_NAV_GROUPS: CmsNavGroup[] = [
  {
    id: 'dashboard',
    title: 'Dashboard',
    titleNe: 'ड्यासबोर्ड',
    iconName: 'dashboard',
    standaloneKey: 'overview',
    items: [{ id: 'dash-overview', key: 'overview', label: 'Dashboard', labelNe: 'ड्यासबोर्ड' }],
  },
  {
    id: 'website',
    title: 'Website',
    titleNe: 'वेबसाइट',
    iconName: 'website',
    items: [
      { id: 'web-identity', key: 'site-identity', label: 'Site Identity', labelNe: 'साइट पहिचान' },
      { id: 'web-welcome', key: 'welcome-page', label: 'Welcome Screen', labelNe: 'स्वागत स्क्रिन' },
      { id: 'web-home', key: 'home-manager', label: 'Homepage', labelNe: 'गृहपृष्ठ' },
      { id: 'web-header', key: 'website-designer', label: 'Header & Menu', labelNe: 'हेडर र मेनु', tab: 'header-menu' },
      { id: 'web-left-sidebar', key: 'website-designer', label: 'Left Sidebar', labelNe: 'बायाँ साइडबार', tab: 'left-sidebar' },
      { id: 'web-right-sidebar', key: 'website-designer', label: 'Right Sidebar', labelNe: 'दायाँ साइडबार', tab: 'right-sidebar' },
      { id: 'web-about', key: 'about-manager', label: 'About Me', labelNe: 'मेरो बारेमा' },
      { id: 'web-contact', key: 'website-designer', label: 'Contact', labelNe: 'सम्पर्क', tab: 'contact' },
      { id: 'web-footer', key: 'website-designer', label: 'Footer', labelNe: 'फुटर', tab: 'footer' },
      { id: 'web-legal', key: 'website-designer', label: 'Legal Pages', labelNe: 'कानुनी पृष्ठहरू', tab: 'legal' },
      { id: 'web-colors', key: 'template-editor', label: 'Colours & Fonts', labelNe: 'रङ र फन्ट', tab: 'colors' },
    ],
  },
  {
    id: 'articles',
    title: 'Articles',
    titleNe: 'लेखहरू',
    iconName: 'articles',
    standaloneKey: 'articles',
    badgeKey: 'pendingReviewArticles',
    items: [{ id: 'cnt-articles', key: 'articles', label: 'Articles', labelNe: 'लेखहरू', badgeKey: 'pendingReviewArticles' }],
  },
  {
    id: 'literature',
    title: 'Literature',
    titleNe: 'साहित्य',
    iconName: 'literature',
    standaloneKey: 'literature',
    items: [{ id: 'cnt-lit', key: 'literature', label: 'Literature', labelNe: 'साहित्य' }],
  },
  {
    id: 'travel',
    title: 'Travel',
    titleNe: 'यात्रा',
    iconName: 'travel',
    standaloneKey: 'travel',
    items: [{ id: 'cnt-travel', key: 'travel', label: 'Travel', labelNe: 'यात्रा' }],
  },
  {
    id: 'gallery',
    title: 'Photos',
    titleNe: 'तस्बिरहरू',
    iconName: 'photos',
    standaloneKey: 'gallery',
    items: [{ id: 'med-photos', key: 'gallery', label: 'Photos', labelNe: 'तस्बिरहरू' }],
  },
  {
    id: 'videos',
    title: 'Videos',
    titleNe: 'भिडियोहरू',
    iconName: 'videos',
    standaloneKey: 'videos',
    items: [{ id: 'med-videos', key: 'videos', label: 'Videos', labelNe: 'भिडियोहरू' }],
  },
  {
    id: 'media',
    title: 'Media Library',
    titleNe: 'मिडिया लाइब्रेरी',
    iconName: 'media',
    standaloneKey: 'media',
    items: [{ id: 'med-lib', key: 'media', label: 'Media Library', labelNe: 'मिडिया लाइब्रेरी' }],
  },
  {
    id: 'social-wall',
    title: 'Social Media',
    titleNe: 'सामाजिक सञ्जाल',
    iconName: 'social',
    standaloneKey: 'social-wall',
    items: [{ id: 'cnt-social', key: 'social-wall', label: 'Social Media', labelNe: 'सामाजिक सञ्जाल' }],
  },
  {
    id: 'messages',
    title: 'Inbox',
    titleNe: 'इनबक्स',
    iconName: 'inbox',
    standaloneKey: 'messages',
    badgeKey: 'unreadMessages',
    items: [{ id: 'msg-inbox', key: 'messages', label: 'Inbox', labelNe: 'इनबक्स', badgeKey: 'unreadMessages' }],
  },
  {
    id: 'settings',
    title: 'Settings',
    titleNe: 'सेटिङहरू',
    iconName: 'settings',
    standaloneKey: 'settings',
    items: [{ id: 'set-gen', key: 'settings', label: 'Settings', labelNe: 'सेटिङहरू' }],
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
  if (seg === 'header-nav' || seg === 'navigation' || seg === 'header-menu') {
    return { module: 'website-designer', defaultTab: 'header-menu' };
  }
  if (seg === 'left-sidebar') return { module: 'website-designer', defaultTab: 'left-sidebar' };
  if (seg === 'right-sidebar') return { module: 'website-designer', defaultTab: 'right-sidebar' };
  if (seg === 'contact') return { module: 'website-designer', defaultTab: 'contact' };
  if (seg === 'footer') return { module: 'website-designer', defaultTab: 'footer' };
  if (seg === 'legal' || seg === 'legal-pages') return { module: 'website-designer', defaultTab: 'legal' };
  if (seg === 'v2-welcome' || seg === 'welcome' || seg === 'welcome-screen') return { module: 'welcome-page' };
  if (seg === 'version-manager' || seg === 'homepage') return { module: 'home-manager' };
  if (seg === 'about') return { module: 'about-manager' };
  if (seg === 'identity' || seg === 'branding') return { module: 'site-identity' };
  if (seg === 'photos') return { module: 'gallery' };
  if (seg === 'social' || seg === 'social-media') return { module: 'social-wall' };
  if (seg === 'inbox') return { module: 'messages', defaultTab: 'messages' };
  if (seg === 'comments') return { module: 'messages', defaultTab: 'comments' };
  if (seg === 'guestbook') return { module: 'messages', defaultTab: 'guestbook' };
  if (seg === 'newsletter') return { module: 'messages', defaultTab: 'newsletter' };
  if (seg === 'documents' || seg === 'downloads' || seg === 'resources' || seg === 'education' || seg === 'archived') {
    return { module: 'settings', defaultTab: 'archived' };
  }
  if (seg === 'maintenance') return { module: 'settings', defaultTab: 'maintenance' };
  if (seg === 'backup') return { module: 'settings', defaultTab: 'backup' };
  if (seg === 'layout') return { module: 'template-editor', defaultTab: 'layout' };
  if (seg === 'appearance' || seg === 'colors') return { module: 'template-editor', defaultTab: 'colors' };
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
    if (grp.standaloneKey === moduleKey || grp.items.some((i) => i.key === moduleKey)) {
      return grp.id;
    }
  }
  if (moduleKey === 'comments' || moduleKey === 'guestbook' || moduleKey === 'newsletter') {
    return 'messages';
  }
  if (
    moduleKey === 'documents' ||
    moduleKey === 'maintenance' ||
    moduleKey === 'backup' ||
    moduleKey === 'integrations' ||
    moduleKey === 'activity-logs' ||
    moduleKey === 'security' ||
    moduleKey === 'ads' ||
    moduleKey === 'analytics' ||
    moduleKey === 'seo' ||
    moduleKey === 'help'
  ) {
    return 'settings';
  }
  if (
    moduleKey === 'pages' ||
    moduleKey === 'languages' ||
    moduleKey === 'login-appearance' ||
    moduleKey === 'template-editor' ||
    moduleKey === 'website-designer'
  ) {
    return 'website';
  }
  return 'dashboard';
}

export interface DesignerPageDefinition {
  id: string;
  number: string;
  name: string;
  path: string;
  editorKind: 'welcome' | 'home' | 'about' | 'banner' | 'sidebar' | 'navigation' | 'footer' | 'legal' | 'contact';
  bannerAssetKey?:
    | 'homepageHero'
    | 'literatureBanner'
    | 'travelBanner'
    | 'photographyBanner'
    | 'videosBanner'
    | 'contactBanner';
  description: string;
  previewLayout: 'welcome' | 'home' | 'about' | 'grid' | 'reader' | 'video' | 'split';
  hasVisibilityToggle?: boolean;
  openModule?: AdminModuleKey;
  tab?: string;
}

export const DESIGNER_PAGES: DesignerPageDefinition[] = [
  { id: 'welcome', number: '01', name: 'Welcome Screen', path: '/welcome', editorKind: 'welcome', description: 'Seamless twilight opening screen with unframed portrait and visitor local clock.', previewLayout: 'welcome', hasVisibilityToggle: true, openModule: 'welcome-page' },
  { id: 'homepage', number: '02', name: 'Homepage', path: '/', editorKind: 'home', description: 'Three-column digital magazine with Personal Corner, Main Content, and Social Media.', previewLayout: 'home', hasVisibilityToggle: false, openModule: 'home-manager' },
  { id: 'header-menu', number: '03', name: 'Header & Menu', path: '/', editorKind: 'navigation', description: 'Configure the 6 top navigation links, order, and bilingual labels.', previewLayout: 'home', hasVisibilityToggle: false, openModule: 'website-designer', tab: 'header-menu' },
  { id: 'left-sidebar', number: '04', name: 'Left Sidebar', path: '/', editorKind: 'sidebar', description: 'Manage Author Box, Thought of the Day, Editor’s Picks, Photo of the Day, and Reading.', previewLayout: 'home', hasVisibilityToggle: false, openModule: 'website-designer', tab: 'left-sidebar' },
  { id: 'right-sidebar', number: '05', name: 'Right Sidebar', path: '/', editorKind: 'sidebar', description: 'Manage Connect With Me handles and curated Social Media embed feed.', previewLayout: 'home', hasVisibilityToggle: false, openModule: 'website-designer', tab: 'right-sidebar' },
  { id: 'about', number: '06', name: 'About Me', path: '/about', editorKind: 'about', description: 'Personal story, portrait, skills, passions, journey timeline and CV.', previewLayout: 'about', hasVisibilityToggle: true, openModule: 'about-manager' },
  { id: 'articles', number: '07', name: 'Articles', path: '/articles', editorKind: 'banner', bannerAssetKey: 'homepageHero', description: 'Essays and articles index with featured story and topic filters.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'articles' },
  { id: 'literature', number: '08', name: 'Literature', path: '/literature', editorKind: 'banner', bannerAssetKey: 'literatureBanner', description: 'Poems, ghazals, stories, essays and reflections in Nepali and English.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'literature' },
  { id: 'travel', number: '09', name: 'Travel', path: '/travel', editorKind: 'banner', bannerAssetKey: 'travelBanner', description: 'Photographic travel journal with itineraries, highlights, and field notes.', previewLayout: 'split', hasVisibilityToggle: true, openModule: 'travel' },
  { id: 'photography', number: '10', name: 'Photos', path: '/gallery', editorKind: 'banner', bannerAssetKey: 'photographyBanner', description: 'Curated photo albums and full-screen photography viewer.', previewLayout: 'grid', hasVisibilityToggle: true, openModule: 'gallery' },
  { id: 'videos', number: '11', name: 'Videos', path: '/videos', editorKind: 'banner', bannerAssetKey: 'videosBanner', description: 'Cinema-style video showcase and playlists.', previewLayout: 'video', hasVisibilityToggle: true, openModule: 'videos' },
  { id: 'contact', number: '12', name: 'Contact', path: '/contact', editorKind: 'contact', bannerAssetKey: 'contactBanner', description: 'Contact form, official email display, and moderated guestbook.', previewLayout: 'split', hasVisibilityToggle: true, openModule: 'website-designer', tab: 'contact' },
  { id: 'footer', number: '13', name: 'Footer', path: '/', editorKind: 'footer', description: 'Official identity, footer tagline, info links, and auto-updating copyright.', previewLayout: 'home', hasVisibilityToggle: false, openModule: 'website-designer', tab: 'footer' },
  { id: 'legal', number: '14', name: 'Legal Pages', path: '/privacy-policy', editorKind: 'legal', description: 'Privacy Policy, Terms of Use, and Disclaimer content.', previewLayout: 'reader', hasVisibilityToggle: false, openModule: 'website-designer', tab: 'legal' },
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
  { id: 'welcome', label: 'Welcome Screen' },
  { id: 'backgrounds', label: 'Backgrounds' },
  { id: 'personal', label: 'Personal Photos' },
  { id: 'articles', label: 'Articles' },
  { id: 'literature', label: 'Literature' },
  { id: 'travel', label: 'Travel' },
  { id: 'photography', label: 'Photography' },
  { id: 'videos', label: 'Videos' },
  { id: 'documents', label: 'Documents' },
  { id: 'email', label: 'Email Assets' },
];
