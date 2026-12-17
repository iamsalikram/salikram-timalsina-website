import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Database,
  DollarSign,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Navigation,
  Palette,
  PanelBottom,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  Shield,
  Sun,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { useRouter } from '../router';
import { useTheme } from '../theme';
import { STLogoMark } from './BrandMark';
import { getPublicSiteUrl } from '../api';

export type AdminModuleKey =
  | 'dashboard'
  | 'home-manager'
  | 'articles'
  | 'pages'
  | 'videos'
  | 'gallery'
  | 'documents'
  | 'media'
  | 'comments'
  | 'layout'
  | 'appearance'
  | 'header-nav'
  | 'footer'
  | 'announcements'
  | 'social'
  | 'analytics'
  | 'ads'
  | 'seo'
  | 'messages'
  | 'newsletter'
  | 'users'
  | 'integrations'
  | 'backup'
  | 'settings';

export const ADMIN_NAV_GROUPS: Array<{
  title: string;
  items: Array<{ key: AdminModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: 'OVERVIEW',
    items: [{ key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'CONTENT MANAGEMENT',
    items: [
      { key: 'home-manager', label: 'Home Manager', icon: Home },
      { key: 'articles', label: 'Articles', icon: BookOpen },
      { key: 'pages', label: 'Pages', icon: FileText },
      { key: 'videos', label: 'Videos', icon: Video },
      { key: 'gallery', label: 'Gallery', icon: ImageIcon },
      { key: 'documents', label: 'Documents', icon: FolderOpen },
      { key: 'media', label: 'Media Library', icon: Layers },
      { key: 'comments', label: 'Comments', icon: MessageSquare },
    ],
  },
  {
    title: 'WEBSITE CUSTOMIZATION',
    items: [
      { key: 'layout', label: 'Layout Manager', icon: LayoutDashboard },
      { key: 'appearance', label: 'Appearance & Theme', icon: Palette },
      { key: 'header-nav', label: 'Header & Navigation', icon: Navigation },
      { key: 'footer', label: 'Footer Manager', icon: PanelBottom },
      { key: 'announcements', label: 'Updates & Announcements', icon: Megaphone },
      { key: 'social', label: 'Social Media', icon: Share2 },
    ],
  },
  {
    title: 'GROWTH & MONETIZATION',
    items: [
      { key: 'analytics', label: 'Statistics & Analytics', icon: BarChart3 },
      { key: 'ads', label: 'Earnings & Ads', icon: DollarSign },
      { key: 'seo', label: 'SEO Management', icon: Globe },
    ],
  },
  {
    title: 'ADMINISTRATION',
    items: [
      { key: 'messages', label: 'Contact & Messages', icon: Mail },
      { key: 'newsletter', label: 'Newsletter', icon: Send },
      { key: 'users', label: 'Users & Permissions', icon: Shield },
      { key: 'integrations', label: 'Integrations', icon: Activity },
      { key: 'backup', label: 'Backup & Restore', icon: Database },
      { key: 'settings', label: 'General Settings', icon: Settings },
    ],
  },
];

export function AdminShell({
  activeModule,
  onSelectModule,
  onNewPost,
  onSignOut,
  isDemoPreview,
  adminSearch,
  notifCounts,
  children,
}: {
  activeModule: AdminModuleKey;
  onSelectModule: (m: AdminModuleKey) => void;
  onNewPost: () => void;
  onSignOut: () => void;
  isDemoPreview: boolean;
  adminSearch?: (q: string) => Promise<Array<{ id: string; type: string; title: string; module: string; meta?: string }>>;
  notifCounts?: { pendingComments: number; unreadMessages: number; scheduledArticles: number };
  children: React.ReactNode;
}) {
  const { navigate } = useRouter();
  const { resolved, toggleLightDark } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('st_admin_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchRecords, setSearchRecords] = useState<Array<{ id: string; type: string; title: string; module: string; meta?: string }>>([]);
  const [searchingRecords, setSearchingRecords] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const flatModules = ADMIN_NAV_GROUPS.flatMap((g) => g.items);
  const activeLabel = flatModules.find((m) => m.key === activeModule)?.label || 'Dashboard';

  const matchingModules = globalSearch.trim()
    ? flatModules.filter((m) => m.label.toLowerCase().includes(globalSearch.toLowerCase()))
    : [];

  const pendingComments = notifCounts?.pendingComments ?? 0;
  const unreadMessages = notifCounts?.unreadMessages ?? 0;
  const scheduledArticles = notifCounts?.scheduledArticles ?? 0;
  const totalNotifications = pendingComments + unreadMessages;

  // Escape closes drawer/popovers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setNotifOpen(false);
        setHelpOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounced CMS record global search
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

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setDesktopCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem('st_admin_sidebar_collapsed', next ? '1' : '0');
        } catch {
          // ignore
        }
        return next;
      });
    } else {
      setSidebarOpen((v) => !v);
    }
  };

  const renderSidebar = (compact: boolean, showMobileClose: boolean) => (
    <div
      className={`${
        compact ? 'w-[60px]' : 'w-[200px]'
      } bg-[#01132C] text-white h-full flex flex-col shrink-0 select-none transition-all duration-150`}
    >
      {/* Brand Header */}
      <div className="px-2.5 py-3 border-b border-white/10 text-center relative">
        {showMobileClose && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
            className="absolute right-2 top-2 w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <div className="flex justify-center mb-1">
          <STLogoMark variant="white" size={compact ? 32 : 44} />
        </div>
        {!compact && (
          <>
            <div className="font-display font-bold text-[12.5px] leading-tight text-white">Salikram Timalsina</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Administration Console</div>
          </>
        )}
      </div>

      {/* Navigation Groups */}
      <nav aria-label="Administration Console navigation" className="flex-1 overflow-y-auto px-2 py-2 space-y-2.5">
        {ADMIN_NAV_GROUPS.map((grp, idx) => (
          <div key={grp.title} className={idx > 0 ? 'pt-2 border-t border-white/10' : ''}>
            {!compact && (
              <div className="px-2 pb-1 text-[9.5px] font-bold tracking-wider text-slate-400 uppercase">
                {grp.title}
              </div>
            )}
            <div className="space-y-0.5">
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={compact ? item.label : undefined}
                    aria-label={item.label}
                    onClick={() => {
                      onSelectModule(item.key);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center ${compact ? 'justify-center px-0' : 'gap-2 px-2.5'} py-1.5 rounded-md text-[11.5px] font-medium transition-colors text-left ${
                      active
                        ? 'bg-[#1157FC] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom utility links */}
      <div className="p-2 border-t border-white/10 space-y-0.5 text-[11.5px]">
        <button
          type="button"
          title={compact ? 'View Website' : undefined}
          aria-label="View Website"
          onClick={() => {
            window.open(getPublicSiteUrl('/'), '_blank');
          }}
          className={`w-full flex items-center ${compact ? 'justify-center px-0' : 'gap-2 px-2.5'} py-1.5 rounded-md text-slate-300 hover:bg-white/10 hover:text-white text-left`}
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          {!compact && <span>View Website</span>}
        </button>
        <button
          type="button"
          title={compact ? 'Administrator Profile' : undefined}
          aria-label="Administrator Profile"
          onClick={() => {
            onSelectModule('users');
            setSidebarOpen(false);
          }}
          className={`w-full flex items-center ${compact ? 'justify-center px-0' : 'gap-2 px-2.5'} py-1.5 rounded-md text-slate-300 hover:bg-white/10 hover:text-white text-left`}
        >
          <UserCheck className="w-3.5 h-3.5 shrink-0" />
          {!compact && <span>Administrator Profile</span>}
        </button>
        <button
          type="button"
          title={compact ? 'Sign Out' : undefined}
          aria-label="Sign Out"
          onClick={onSignOut}
          className={`w-full flex items-center ${compact ? 'justify-center px-0' : 'gap-2 px-2.5'} py-1.5 rounded-md text-slate-300 hover:bg-white/10 hover:text-white text-left`}
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          {!compact && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] dark:bg-[#021226] text-[#0F172A] dark:text-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{renderSidebar(desktopCollapsed, false)}</aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Admin sidebar drawer">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <div className="relative z-10 h-full">{renderSidebar(false, true)}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (49px high) */}
        <header className="h-[49px] bg-[#FBFCFE] dark:bg-[#03162D] border-b border-[#E2E8F0] dark:border-[#123661] px-3 sm:px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Toggle sidebar"
              onClick={handleToggleSidebar}
              className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-[#0A2547] text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <ChevronRight className="w-3.5 h-3.5" />
              <button type="button" onClick={() => onSelectModule('dashboard')} className="hover:text-[#0F172A] dark:hover:text-white">
                {activeLabel}
              </button>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-[#0F172A] dark:text-white">Administration Console</span>
              {isDemoPreview && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-semibold">
                  Demo Mode
                </span>
              )}
            </div>
          </div>

          {/* Global Search across modules AND CMS records */}
          <div className="relative flex-1 max-w-[380px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search anything... (articles, pages, settings...)"
              className="w-full h-8 pl-8 pr-3 rounded-lg bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] text-[11.5px] focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
            />
            {globalSearch.trim() && (
              <div className="absolute left-0 right-0 mt-1 rounded-lg bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] shadow-xl py-1 z-50 max-h-80 overflow-y-auto">
                {matchingModules.length > 0 && (
                  <div className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">Console Modules</div>
                )}
                {matchingModules.slice(0, 5).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      onSelectModule(m.key);
                      setGlobalSearch('');
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-between"
                  >
                    <span className="font-medium">{m.label}</span>
                    <span className="text-[10px] text-[#155EEF]">Module</span>
                  </button>
                ))}
                {searchRecords.length > 0 && (
                  <div className="px-3 py-1 mt-1 border-t border-[#E2E8F0] dark:border-[#123661] text-[10px] font-bold uppercase text-slate-400">
                    CMS Records
                  </div>
                )}
                {searchRecords.map((rec) => (
                  <button
                    key={`${rec.type}-${rec.id}`}
                    type="button"
                    onClick={() => {
                      onSelectModule(rec.module as AdminModuleKey);
                      setGlobalSearch('');
                    }}
                    className="w-full px-3 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-between gap-2"
                  >
                    <span className="truncate font-medium">{rec.title}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">{rec.type}</span>
                  </button>
                ))}
                {!searchingRecords && matchingModules.length === 0 && searchRecords.length === 0 && (
                  <div className="px-3 py-2 text-xs text-slate-400">No matching modules or records found.</div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => {
                window.open(getPublicSiteUrl('/'), '_blank');
              }}
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] bg-white dark:bg-[#041F3E] text-[11.5px] font-semibold text-[#155EEF] dark:text-[#38BDF8] hover:border-[#155EEF]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Website</span>
            </button>

            <button
              type="button"
              aria-label="Toggle theme"
              onClick={toggleLightDark}
              className="h-8 px-2 rounded-full border border-[#E2E8F0] dark:border-[#123661] bg-[#F1F5F9] dark:bg-[#0A2547] flex items-center gap-1.5"
            >
              <Sun className={`w-3.5 h-3.5 ${resolved === 'light' ? 'text-amber-500' : 'text-slate-400'}`} />
              <Moon className={`w-3.5 h-3.5 ${resolved === 'dark' ? 'text-sky-400' : 'text-slate-400'}`} />
            </button>

            <button
              type="button"
              aria-label="Help"
              onClick={() => {
                setHelpOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center text-slate-600 dark:text-slate-300"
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
              }}
              className="relative w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center text-slate-600 dark:text-slate-300"
            >
              <Bell className="w-4 h-4" />
              {totalNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-bold flex items-center justify-center">
                  {totalNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
                setHelpOpen(false);
              }}
              className="flex items-center gap-1 rounded-full p-0.5 hover:bg-slate-100 dark:hover:bg-[#0A2547]"
            >
              <img
                src="/assets/extracted/admin_avatar.png"
                alt="Salikram Timalsina"
                className="w-7 h-7 rounded-full object-cover border border-[#CBD5E1]"
              />
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            <button
              type="button"
              onClick={onNewPost}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-[11.5px] font-semibold whitespace-nowrap shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Post</span>
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-11 w-72 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] shadow-xl p-3 z-50 text-xs space-y-2">
                <div className="flex items-center justify-between font-bold">
                  <span>Notifications ({totalNotifications})</span>
                  <button type="button" onClick={() => setNotifOpen(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
                <button type="button" onClick={() => { onSelectModule('comments'); setNotifOpen(false); }} className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547]">
                  {pendingComments} comment(s) pending moderation
                </button>
                <button type="button" onClick={() => { onSelectModule('messages'); setNotifOpen(false); }} className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547]">
                  {unreadMessages} unread contact message(s)
                </button>
                <button type="button" onClick={() => { onSelectModule('articles'); setNotifOpen(false); }} className="w-full text-left p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-[#0A2547]">
                  {scheduledArticles} scheduled article(s) in queue
                </button>
              </div>
            )}

            {helpOpen && (
              <div className="absolute right-0 top-11 w-64 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] shadow-xl p-3 z-50 text-xs space-y-1.5">
                <div className="font-bold">Administration Help</div>
                <p className="text-slate-500 dark:text-slate-300">
                  Use Home Manager to visually customize the 15 homepage blocks. Publish changes when ready to update the live site.
                </p>
              </div>
            )}

            {profileOpen && (
              <div className="absolute right-0 top-11 w-48 rounded-xl bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] shadow-xl py-1.5 z-50 text-xs">
                <div className="px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#123661]">
                  <div className="font-bold">Salikram Timalsina</div>
                  <div className="text-[10px] text-slate-400">Owner · Nepal</div>
                </div>
                <button type="button" onClick={() => { onSelectModule('users'); setProfileOpen(false); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-[#0A2547]">
                  Administrator Profile
                </button>
                <button type="button" onClick={() => { onSelectModule('settings'); setProfileOpen(false); }} className="w-full px-3 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-[#0A2547]">
                  General Settings
                </button>
                <button type="button" onClick={onSignOut} className="w-full px-3 py-1.5 text-left text-red-600 hover:bg-slate-50 dark:hover:bg-[#0A2547]">
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-2.5 sm:p-3 space-y-2.5">{children}</main>
      </div>
    </div>
  );
}
