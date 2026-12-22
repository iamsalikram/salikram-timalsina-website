import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  Database,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Languages,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Sun,
  UserCheck,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import type { AdminModuleKey } from '../../shared/types';
import { formatKathmanduTimestamp, type AdminNotificationRecord } from '../../shared/communication';
import { useTheme } from '../theme';
import { STLogoMark } from './BrandMark';
import { V2BrandLogo } from '../v2/components/V2BrandMark';
import { getPublicSiteUrl } from '../api';
import { NotificationCategoryIcon } from './admin/NotificationCenter';

export type { AdminModuleKey };

export type CreateActionKey =
  | 'article'
  | 'page'
  | 'video'
  | 'album'
  | 'document'
  | 'media'
  | 'announcement'
  | 'advertisement';

export const ADMIN_NAV_GROUPS: Array<{
  id: string;
  title: string;
  items: Array<{
    key: AdminModuleKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeKey?: 'pendingComments' | 'unreadMessages' | 'pendingReviewArticles';
  }>;
}> = [
  {
    id: 'core',
    title: 'Core',
    items: [
      { key: 'overview', label: 'Dashboard', icon: LayoutDashboard },
      { key: 'welcome-page', label: 'Welcome Page', icon: Globe },
      { key: 'home-manager', label: 'Home Manager', icon: Home },
      { key: 'template-editor', label: 'Template Editor', icon: Palette },
      { key: 'site-identity', label: 'Site Identity', icon: Sparkles },
      { key: 'about-manager', label: 'About Me', icon: UserCheck },
    ],
  },
  {
    id: 'content',
    title: 'Content',
    items: [
      { key: 'articles', label: 'Articles', icon: BookOpen, badgeKey: 'pendingReviewArticles' },
      { key: 'literature', label: 'Literature', icon: BookOpen },
      { key: 'travel', label: 'Travel Diaries', icon: Compass },
      { key: 'gallery', label: 'Photography', icon: ImageIcon },
      { key: 'videos', label: 'Videos', icon: Video },
      { key: 'documents', label: 'Resources & Downloads', icon: FolderOpen },
      { key: 'social-wall', label: 'Social Wall', icon: Share2 },
      { key: 'life-lately', label: 'Life Lately', icon: Sparkles },
      { key: 'comments', label: 'Comments', icon: MessageSquare, badgeKey: 'pendingComments' },
      { key: 'pages', label: 'Pages', icon: FileText },
      { key: 'media', label: 'Media Library', icon: Layers },
    ],
  },
  {
    id: 'audience',
    title: 'Audience & Comms',
    items: [
      { key: 'messages', label: 'Contact & Inbox', icon: Mail, badgeKey: 'unreadMessages' },
      { key: 'guestbook', label: 'Guestbook', icon: MessageSquare },
      { key: 'newsletter', label: 'Newsletter & Email', icon: Send },
      { key: 'announcements', label: 'Announcements', icon: Megaphone },
    ],
  },
  {
    id: 'growth',
    title: 'Growth & SEO',
    items: [
      { key: 'ads', label: 'Advertisements', icon: Activity },
      { key: 'analytics', label: 'Analytics', icon: BarChart3 },
      { key: 'seo', label: 'SEO & Redirects', icon: Globe },
      { key: 'languages', label: 'Languages', icon: Languages },
    ],
  },
  {
    id: 'system',
    title: 'System & Settings',
    items: [
      { key: 'maintenance', label: 'Maintenance', icon: Wrench },
      { key: 'security', label: 'Security', icon: Lock },
      { key: 'backup', label: 'Backup & Restore', icon: Database },
      { key: 'integrations', label: 'Integrations', icon: Layers },
      { key: 'users', label: 'Users & Roles', icon: Shield },
      { key: 'activity-logs', label: 'Activity Logs', icon: Activity },
      { key: 'settings', label: 'Settings', icon: Settings },
      { key: 'profile', label: 'My Profile', icon: UserCheck },
    ],
  },
];

export const VALID_ADMIN_MODULE_KEYS = new Set<AdminModuleKey>(
  ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.key))
);

export function resolveAdminRouteAlias(rawSegment: string): { module: AdminModuleKey; defaultTab?: string } | null {
  const seg = (rawSegment || '').trim().toLowerCase();
  if (!seg || seg === 'dashboard') return { module: 'overview' };
  if (seg === 'v2-welcome' || seg === 'welcome') return { module: 'welcome-page' };
  if (seg === 'version-manager') return { module: 'home-manager' };
  if (seg === 'about') return { module: 'about-manager' };
  if (seg === 'identity') return { module: 'site-identity' };
  if (seg === 'downloads' || seg === 'resources') return { module: 'documents' };
  if (seg === 'layout') return { module: 'template-editor', defaultTab: 'layout' };
  if (seg === 'appearance') return { module: 'template-editor', defaultTab: 'colors' };
  if (seg === 'header-nav') return { module: 'template-editor', defaultTab: 'navigation' };
  if (seg === 'footer') return { module: 'template-editor', defaultTab: 'footer' };
  if (seg === 'social') return { module: 'template-editor', defaultTab: 'social' };
  if (VALID_ADMIN_MODULE_KEYS.has(seg as AdminModuleKey)) {
    return { module: seg as AdminModuleKey };
  }
  return null;
}

const CREATE_NEW_OPTIONS: Array<{ key: CreateActionKey; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'article', label: 'New Article', hint: 'Open Visual Article Editor', icon: BookOpen },
  { key: 'page', label: 'New Page', hint: 'Create custom page route', icon: FileText },
  { key: 'video', label: 'Add Video', hint: 'YouTube or MP4 embed', icon: Video },
  { key: 'album', label: 'Add Gallery Album', hint: 'Photo collection', icon: ImageIcon },
  { key: 'document', label: 'Add Document', hint: 'PDF or downloadable file', icon: FolderOpen },
  { key: 'media', label: 'Upload Media', hint: 'Upload image to R2 / Library', icon: Layers },
  { key: 'announcement', label: 'New Announcement', hint: 'Top strip update', icon: Megaphone },
  { key: 'advertisement', label: 'New Advertisement', hint: 'Create banner or sponsor ad', icon: Activity },
];

export function AdminShell({
  activeModule,
  activeTabLabel,
  onSelectModule,
  onCreateAction,
  onSignOut,
  isDemoPreview,
  adminSearch,
  notifCounts,
  persistedNotifications,
  persistedUnreadCount,
  onOpenNotificationCenter,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  sidebarCollapsed,
  expandedGroups,
  onToggleCollapse,
  onToggleGroup,
  userName = 'Salikram Timalsina',
  userRole = 'Owner',
  children,
}: {
  activeModule: AdminModuleKey;
  activeTabLabel?: string;
  onSelectModule: (m: AdminModuleKey, opts?: { tab?: string }) => void;
  onCreateAction: (kind: CreateActionKey) => void;
  onSignOut: () => void;
  isDemoPreview: boolean;
  adminSearch?: (q: string) => Promise<Array<{ id: string; type: string; title: string; module: string; subtitle?: string }>>;
  notifCounts?: { pendingComments: number; unreadMessages: number; scheduledArticles: number; pendingReviewArticles?: number };
  persistedNotifications?: AdminNotificationRecord[];
  persistedUnreadCount?: number;
  onOpenNotificationCenter?: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  sidebarCollapsed: boolean;
  expandedGroups: string[];
  onToggleCollapse: () => void;
  onToggleGroup: (groupId: string) => void;
  userName?: string;
  userRole?: string;
  children: React.ReactNode;
}) {
  const { resolved, toggleLightDark } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchRecords, setSearchRecords] = useState<Array<{ id: string; type: string; title: string; module: string; subtitle?: string }>>([]);
  const [searchingRecords, setSearchingRecords] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const topControlsRef = useRef<HTMLDivElement | null>(null);

  const flatModules = ADMIN_NAV_GROUPS.flatMap((g) => g.items);
  const activeMeta = flatModules.find((m) => m.key === activeModule);
  const activeLabel = activeMeta?.label || 'Overview';

  const matchingModules = globalSearch.trim()
    ? flatModules.filter((m) => `${m.label} ${m.key}`.toLowerCase().includes(globalSearch.toLowerCase()))
    : [];

  const pendingComments = notifCounts?.pendingComments ?? 0;
  const unreadMessages = notifCounts?.unreadMessages ?? 0;
  const scheduledArticles = notifCounts?.scheduledArticles ?? 0;
  const pendingReviewArticles = notifCounts?.pendingReviewArticles ?? 0;
  const actionQueueCount = pendingComments + unreadMessages + pendingReviewArticles;
  const totalNotifications = typeof persistedUnreadCount === 'number' ? persistedUnreadCount : actionQueueCount;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
        setHelpOpen(false);
        setProfileOpen(false);
        setCreateOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (topControlsRef.current && !topControlsRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setHelpOpen(false);
        setProfileOpen(false);
        setCreateOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  useEffect(() => {
    const q = globalSearch.trim();
    if (!q || !adminSearch) {
      setSearchRecords([]);
      setSearchingRecords(false);
      return;
    }
    setSearchingRecords(true);
    const timer = setTimeout(() => {
      adminSearch(q)
        .then((res) => setSearchRecords(res || []))
        .catch(() => setSearchRecords([]))
        .finally(() => setSearchingRecords(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [globalSearch, adminSearch]);

  const handleSidebarButtonClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      onToggleCollapse();
    } else {
      setMobileOpen((v) => !v);
    }
  };

  const getBadgeValue = (badgeKey?: 'pendingComments' | 'unreadMessages' | 'pendingReviewArticles') => {
    if (!badgeKey) return 0;
    if (badgeKey === 'pendingComments') return pendingComments;
    if (badgeKey === 'unreadMessages') return unreadMessages;
    return pendingReviewArticles;
  };

  const renderSidebar = (compact: boolean, showMobileClose: boolean) => (
    <div
      className={`${
        compact ? 'w-[68px]' : 'w-[244px]'
      } bg-[#081B32] text-white h-full flex flex-col shrink-0 select-none transition-all duration-150 border-r border-white/10 relative overflow-hidden`}
    >
      {/* Subtle bottom Himalayan accent artwork matching reference 15 */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-44 opacity-40"
        aria-hidden="true"
      >
        <img
          src="/assets/v2/himalayan_sunset.jpg"
          alt=""
          className="w-full h-full object-cover object-bottom"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-transparent via-[#081B32]/75 to-[#081B32]" />
      </div>

      {/* Brand Lockup */}
      <div className={`relative z-10 px-3 py-3.5 border-b border-white/10 flex items-center ${compact ? 'justify-center' : 'justify-between gap-2'}`}>
        <button
          type="button"
          onClick={() => {
            onSelectModule('overview');
            setMobileOpen(false);
          }}
          className="flex flex-col items-start min-w-0 text-left gap-1"
          title="Dashboard"
        >
          {compact ? (
            <STLogoMark variant="white" size={32} />
          ) : (
            <>
              <V2BrandLogo variant="dark" compact name="Salikram Timalsina" />
              <div className="inline-flex items-center gap-1 text-[10px] text-amber-300/90 font-semibold tracking-wider uppercase pl-0.5">
                <Lock className="w-2.5 h-2.5" />
                <span>PRIVATE Admin Console</span>
              </div>
            </>
          )}
        </button>
        {showMobileClose && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Collapsible Nav Groups */}
      <nav aria-label="Administration Console navigation" className="relative z-10 flex-1 overflow-y-auto px-2 py-2.5 space-y-2">
        {ADMIN_NAV_GROUPS.map((grp, idx) => {
          const isOpen = compact || expandedGroups.includes(grp.id) || grp.items.some((i) => i.key === activeModule);
          return (
            <div key={grp.id} className={idx > 0 ? 'pt-2 border-t border-white/10' : ''}>
              {!compact && (
                <button
                  type="button"
                  onClick={() => onToggleGroup(grp.id)}
                  className="w-full px-2.5 pb-1 flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-400 hover:text-slate-200 uppercase"
                >
                  <span>{grp.title}</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                </button>
              )}
              {isOpen && (
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeModule === item.key;
                    const badge = getBadgeValue(item.badgeKey);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        title={compact ? item.label : undefined}
                        aria-label={item.label}
                        onClick={() => {
                          onSelectModule(item.key);
                          setMobileOpen(false);
                        }}
                        className={`w-full flex items-center ${
                          compact ? 'justify-center px-0' : 'justify-between gap-2 px-2.5'
                        } py-2 rounded-lg text-[12.5px] font-medium transition-colors text-left ${
                          active
                            ? 'bg-[#FF7000] text-white shadow-sm'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className={`flex items-center ${compact ? 'justify-center' : 'gap-2.5'} min-w-0`}>
                          <Icon className="w-4 h-4 shrink-0" />
                          {!compact && <span className="truncate">{item.label}</span>}
                        </span>
                        {!compact && badge > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums shrink-0 ${
                              active ? 'bg-white/25 text-white' : 'bg-[#FF7000]/25 text-[#FFAD66]'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Fixed Bottom Controls */}
      <div className="relative z-10 p-2 border-t border-white/15 bg-[#081B32]/85 backdrop-blur-sm space-y-1 text-[12px]">
        <button
          type="button"
          title={compact ? 'View Live Website' : undefined}
          aria-label="View Live Website"
          onClick={() => {
            window.open(getPublicSiteUrl('/'), '_blank', 'noopener');
          }}
          className={`w-full flex items-center ${
            compact ? 'justify-center px-0' : 'gap-2.5 px-2.5'
          } py-2 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white text-left`}
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          {!compact && <span className="truncate">View Live Website</span>}
        </button>
        <button
          type="button"
          title={compact ? 'Sign Out' : undefined}
          aria-label="Sign Out"
          onClick={onSignOut}
          className={`w-full flex items-center ${
            compact ? 'justify-center px-0' : 'gap-2.5 px-2.5'
          } py-2 rounded-lg text-slate-200 hover:bg-red-500/20 hover:text-red-200 text-left`}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!compact && <span className="truncate">Sign Out</span>}
        </button>
        {!compact && (
          <div className="pt-1.5 mt-1 border-t border-white/10 px-2.5 text-[10px] text-slate-400 tracking-wide">
            Salikram Timalsina · Digital Space v1.0.0
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FC] dark:bg-[#021226] text-[#101828] dark:text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {renderSidebar(sidebarCollapsed, false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation drawer">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full">{renderSidebar(false, true)}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-[56px] bg-white dark:bg-[#03162D] border-b border-[#E4E7EC] dark:border-[#123661] px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Toggle sidebar"
              onClick={handleSidebarButtonClick}
              className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] text-[#475467] dark:text-slate-300 flex items-center justify-center shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-[12px] text-[#667085] dark:text-slate-400 whitespace-nowrap min-w-0">
              <button
                type="button"
                onClick={() => onSelectModule('overview')}
                className="hover:text-[#101828] dark:hover:text-white font-medium"
              >
                Admin
              </button>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold text-[#101828] dark:text-white truncate">{activeLabel}</span>
              {activeTabLabel && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[#475467] dark:text-slate-300 truncate">{activeTabLabel}</span>
                </>
              )}
              {isDemoPreview && (
                <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10.5px] font-semibold">
                  Local Preview
                </span>
              )}
            </nav>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 max-w-[380px]">
            <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search modules, articles, pages, settings..."
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#F9FAFB] dark:bg-[#041F3E] border border-[#D0D5DD] dark:border-[#123661] text-[12.5px] focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
            />
            {globalSearch.trim() && (
              <div className="absolute left-0 right-0 mt-1 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E4E7EC] dark:border-[#123661] shadow-xl py-1.5 z-50 max-h-80 overflow-y-auto">
                {matchingModules.length > 0 && (
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Console Modules
                  </div>
                )}
                {matchingModules.slice(0, 6).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      onSelectModule(m.key);
                      setGlobalSearch('');
                    }}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-[#0A2547] flex items-center justify-between"
                  >
                    <span className="font-semibold">{m.label}</span>
                    <span className="text-[10.5px] text-[#155EEF] font-medium">Module</span>
                  </button>
                ))}
                {searchRecords.length > 0 && (
                  <div className="px-3 py-1 mt-1 border-t border-[#E4E7EC] dark:border-[#123661] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    CMS Content & Records
                  </div>
                )}
                {searchRecords.map((rec) => {
                  const resolved = resolveAdminRouteAlias(rec.module);
                  return (
                    <button
                      key={`${rec.type}-${rec.id}`}
                      type="button"
                      onClick={() => {
                        onSelectModule(resolved?.module || 'overview');
                        setGlobalSearch('');
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-[#0A2547] flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium">{rec.title}</span>
                      <span className="text-[10.5px] text-slate-400 shrink-0">{rec.type}</span>
                    </button>
                  );
                })}
                {!searchingRecords && matchingModules.length === 0 && searchRecords.length === 0 && (
                  <div className="px-3 py-3 text-xs text-slate-400 text-center">No matching modules or records.</div>
                )}
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div ref={topControlsRef} className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => window.open(getPublicSiteUrl('/'), '_blank', 'noopener')}
              className="hidden xl:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#FF7000] bg-white dark:bg-[#0D223B] text-[12px] font-semibold text-[#FF7000] hover:bg-[#FFF1E5] dark:hover:bg-[#FF7000]/15 whitespace-nowrap transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Site</span>
            </button>

            <button
              type="button"
              aria-label="Toggle theme"
              onClick={toggleLightDark}
              className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#123661] bg-[#F9FAFB] dark:bg-[#0A2547] flex items-center justify-center"
              title="Toggle Light / Dark theme"
            >
              {resolved === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#475467]" />
              )}
            </button>

            <button
              type="button"
              aria-label="Help"
              onClick={() => {
                setHelpOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
                setCreateOpen(false);
              }}
              className="hidden sm:flex w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] items-center justify-center text-[#475467] dark:text-slate-300"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              aria-label="Notifications"
              onClick={() => {
                setNotifOpen((v) => !v);
                setHelpOpen(false);
                setProfileOpen(false);
                setCreateOpen(false);
              }}
              className="relative w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center text-[#475467] dark:text-slate-300"
            >
              <Bell className="w-4 h-4" />
              {totalNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D92D20] text-white text-[9.5px] font-bold tabular-nums flex items-center justify-center">
                  {totalNotifications}
                </span>
              )}
            </button>

            {/* Create New 8-option Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen((v) => !v);
                  setNotifOpen(false);
                  setHelpOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#155EEF] hover:bg-[#124ED1] text-white text-[12px] font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Create New</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-85" />
              </button>

              {createOpen && (
                <div className="absolute right-0 top-11 w-64 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E4E7EC] dark:border-[#123661] shadow-xl py-1.5 z-50">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Quick Create
                  </div>
                  {CREATE_NEW_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setCreateOpen(false);
                          onCreateAction(opt.key);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-[#0A2547] flex items-start gap-2.5"
                      >
                        <Icon className="w-4 h-4 text-[#155EEF] mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#101828] dark:text-white">{opt.label}</div>
                          <div className="text-[10.5px] text-[#667085] dark:text-slate-400">{opt.hint}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Avatar Menu */}
            <button
              type="button"
              aria-label="Account menu"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
                setHelpOpen(false);
                setCreateOpen(false);
              }}
              className="flex items-center gap-1 rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-[#0A2547]"
            >
              <img
                src="/assets/extracted/admin_avatar.png"
                alt={userName}
                className="w-7 h-7 rounded-full object-cover border border-[#D0D5DD]"
              />
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 hidden sm:block" />
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E4E7EC] dark:border-[#123661] shadow-xl p-3 z-50 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold pb-1.5 border-b border-[#E4E7EC] dark:border-[#123661]">
                  <span>Notifications ({totalNotifications} unread)</span>
                  <div className="flex items-center gap-2">
                    {onMarkAllNotificationsRead && totalNotifications > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkAllNotificationsRead()}
                        className="text-[11px] font-semibold text-[#155EEF] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                    <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close notifications">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {persistedNotifications && persistedNotifications.length > 0 ? (
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                    {persistedNotifications.slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.readAt) onMarkNotificationRead?.(n.id);
                          const mod = (n.targetModule as AdminModuleKey) || 'overview';
                          onSelectModule(mod, n.targetTab ? { tab: n.targetTab } : undefined);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left py-2 px-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547] flex items-start gap-2.5 ${
                          !n.readAt ? 'bg-blue-50/40 dark:bg-[#07264D]/50' : ''
                        }`}
                      >
                        <div className="mt-0.5"><NotificationCategoryIcon category={n.category} /></div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="font-semibold text-[#101828] dark:text-white truncate">{n.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-300 line-clamp-2">{n.message}</div>
                          <div className="text-[10px] text-slate-400">{formatKathmanduTimestamp(n.createdAt)}</div>
                        </div>
                        {!n.readAt && <span className="w-2 h-2 rounded-full bg-[#155EEF] mt-1.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('articles', { tab: 'pending_review' });
                        setNotifOpen(false);
                      }}
                      className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547] flex justify-between"
                    >
                      <span>Articles pending review</span>
                      <span className="font-bold tabular-nums">{pendingReviewArticles}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('comments');
                        setNotifOpen(false);
                      }}
                      className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547] flex justify-between"
                    >
                      <span>Comments awaiting moderation</span>
                      <span className="font-bold tabular-nums">{pendingComments}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('messages');
                        setNotifOpen(false);
                      }}
                      className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547] flex justify-between"
                    >
                      <span>Unread contact messages</span>
                      <span className="font-bold tabular-nums">{unreadMessages}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('articles', { tab: 'scheduled' });
                        setNotifOpen(false);
                      }}
                      className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547] flex justify-between"
                    >
                      <span>Scheduled articles queued</span>
                      <span className="font-bold tabular-nums">{scheduledArticles}</span>
                    </button>
                  </div>
                )}

                {onOpenNotificationCenter && (
                  <div className="pt-1.5 border-t border-[#E4E7EC] dark:border-[#123661]">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onOpenNotificationCenter();
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#F1F5F9] dark:bg-[#0A2547] hover:bg-[#E2E8F0] dark:hover:bg-[#123661] text-[#155EEF] dark:text-sky-300 font-semibold text-center"
                    >
                      View All Notifications
                    </button>
                  </div>
                )}
              </div>
            )}

            {helpOpen && (
              <div className="absolute right-0 top-12 w-72 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E4E7EC] dark:border-[#123661] shadow-xl p-3.5 z-50 text-xs space-y-2">
                <div className="font-bold text-[#101828] dark:text-white">CMS Operations Guide</div>
                <p className="text-[#667085] dark:text-slate-300 leading-relaxed">
                  Use <strong>Articles Manager</strong> for the Visual Rich Editor, <strong>Template Editor</strong> for global typography/header/footer/colors, and <strong>Maintenance Centre</strong> for Asia/Kathmandu downtime windows.
                </p>
              </div>
            )}

            {profileOpen && (
              <div className="absolute right-0 top-12 w-52 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E4E7EC] dark:border-[#123661] shadow-xl py-1.5 z-50 text-xs">
                <div className="px-3 py-2 border-b border-[#E4E7EC] dark:border-[#123661]">
                  <div className="font-bold truncate">{userName}</div>
                  <div className="text-[11px] text-[#667085] dark:text-slate-400 capitalize">{userRole} · Asia/Kathmandu</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectModule('profile');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-[#0A2547]"
                >
                  My Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectModule('security');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-[#0A2547]"
                >
                  Security & Access
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectModule('settings');
                    setProfileOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-[#0A2547]"
                >
                  General Settings
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full px-3 py-2 text-left text-red-600 dark:text-red-400 hover:bg-slate-50 dark:hover:bg-[#0A2547] border-t border-[#E4E7EC] dark:border-[#123661]"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 space-y-3.5 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
