import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Coins,
  ExternalLink,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  User,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import type { AdminModuleKey } from '../../shared/types';
import {
  CMS_NAV_GROUPS,
  findGroupForModule,
  resolveCmsRouteAlias,
  type CmsNavGroup,
} from '../../shared/cmsNav';
import { formatKathmanduTimestamp, type AdminNotificationRecord } from '../../shared/communication';
import { useTheme } from '../theme';
import { STLogoMark } from './BrandMark';
import { getPublicSiteUrl } from '../api';
import { NotificationCategoryIcon } from './admin/NotificationCenter';

export type { AdminModuleKey };

export type CreateActionKey =
  | 'article'
  | 'literature'
  | 'page'
  | 'video'
  | 'album'
  | 'document'
  | 'media'
  | 'announcement'
  | 'advertisement';

export const resolveAdminRouteAlias = resolveCmsRouteAlias;

function GroupIcon({ name, className = 'w-5 h-5' }: { name: CmsNavGroup['iconName']; className?: string }) {
  switch (name) {
    case 'dashboard':
      return <LayoutDashboard className={className} />;
    case 'designer':
      return <Palette className={className} />;
    case 'publications':
      return <BookOpen className={className} />;
    case 'media':
      return <ImageIcon className={className} />;
    case 'education':
      return <GraduationCap className={className} />;
    case 'personal':
      return <User className={className} />;
    case 'communication':
      return <MessageSquare className={className} />;
    case 'analytics':
      return <BarChart3 className={className} />;
    case 'monetisation':
      return <Coins className={className} />;
    case 'settings':
      return <Settings className={className} />;
  }
}

const CREATE_NEW_OPTIONS: Array<{
  key: CreateActionKey;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'article', label: 'New Article', hint: 'Write a blog post or essay', icon: BookOpen },
  { key: 'literature', label: 'Add Literature', hint: 'Poem, ghazal, story or essay', icon: FileText },
  { key: 'page', label: 'New Page', hint: 'Create a custom page', icon: LayoutGrid },
  { key: 'media', label: 'Upload Photos / Media', hint: 'Add files to Media Library', icon: Layers },
  { key: 'video', label: 'Add Video', hint: 'Embed YouTube or MP4', icon: Video },
  { key: 'album', label: 'Add Photo Album', hint: 'Create photography gallery', icon: ImageIcon },
  { key: 'document', label: 'Upload Notes / PDF', hint: 'Add educational resource', icon: FolderOpen },
  { key: 'announcement', label: 'New Announcement', hint: 'Update notice ticker', icon: Megaphone },
  { key: 'advertisement', label: 'Create Advertisement', hint: 'Add sponsor or banner ad', icon: Coins },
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
  keepMultipleGroupsOpen = false,
  onToggleKeepMultipleGroups,
  onToggleCollapse,
  onToggleGroup,
  adminMode = 'simple',
  onChangeAdminMode,
  adminLocale = 'en',
  onChangeAdminLocale,
  onOpenTour,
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
  keepMultipleGroupsOpen?: boolean;
  onToggleKeepMultipleGroups?: () => void;
  onToggleCollapse: () => void;
  onToggleGroup: (groupId: string) => void;
  adminMode?: 'simple' | 'advanced';
  onChangeAdminMode?: (mode: 'simple' | 'advanced') => void;
  adminLocale?: 'en' | 'ne';
  onChangeAdminLocale?: (locale: 'en' | 'ne') => void;
  onOpenTour?: () => void;
  userName?: string;
  userRole?: string;
  children: React.ReactNode;
}) {
  const { resolved, toggleLightDark } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchRecords, setSearchRecords] = useState<Array<{ id: string; type: string; title: string; module: string; subtitle?: string }>>([]);
  const [searchingRecords, setSearchingRecords] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const topControlsRef = useRef<HTMLDivElement | null>(null);

  const isNe = adminLocale === 'ne';

  const activeGroupId = useMemo(() => findGroupForModule(activeModule), [activeModule]);

  const flatItems = useMemo(
    () =>
      CMS_NAV_GROUPS.flatMap((g) =>
        g.items.map((item) => ({ ...item, groupTitle: isNe ? g.titleNe : g.title }))
      ),
    [isNe]
  );

  const activeGroup = CMS_NAV_GROUPS.find((g) => g.id === activeGroupId);
  const activeItem =
    flatItems.find((i) => i.key === activeModule && (!activeTabLabel || i.label === activeTabLabel)) ||
    flatItems.find((i) => i.key === activeModule);
  const activeLabel =
    activeModule === 'website-designer'
      ? isNe ? 'वेबसाइट डिजाइनर' : 'Website Designer'
      : activeModule === 'help'
      ? isNe ? 'सहयोग र गाइड' : 'Help & Documentation'
      : activeItem
      ? isNe ? activeItem.labelNe : activeItem.label
      : isNe ? 'ड्यासबोर्ड' : 'Dashboard';

  const matchingItems = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    return flatItems.filter((item) => {
      const hay = `${item.label} ${item.labelNe} ${item.groupTitle} ${item.key}`.toLowerCase();
      const dedupe = `${item.key}-${item.label}`;
      if (!hay.includes(q) || seen.has(dedupe)) return false;
      seen.add(dedupe);
      return true;
    });
  }, [globalSearch, flatItems]);

  const pendingComments = notifCounts?.pendingComments ?? 0;
  const unreadMessages = notifCounts?.unreadMessages ?? 0;
  const scheduledArticles = notifCounts?.scheduledArticles ?? 0;
  const pendingReviewArticles = notifCounts?.pendingReviewArticles ?? 0;
  const totalNotifications =
    typeof persistedUnreadCount === 'number'
      ? persistedUnreadCount
      : pendingComments + unreadMessages + pendingReviewArticles;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setCreateOpen(false);
        setSearchFocused(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (topControlsRef.current && !topControlsRef.current.contains(target)) {
        setNotifOpen(false);
        setProfileOpen(false);
        setCreateOpen(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchFocused(false);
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

  const handleNavItemClick = (item: CmsNavGroup['items'][number]) => {
    if (item.action === 'notifications') {
      onOpenNotificationCenter?.();
    } else if (item.action === 'create-ad') {
      onCreateAction('advertisement');
    } else if (item.action === 'upload-media') {
      onCreateAction('media');
    } else if (item.action === 'checklist') {
      onSelectModule('overview', { tab: 'checklist' });
    } else {
      onSelectModule(item.key, item.tab ? { tab: item.tab } : undefined);
    }
    setMobileOpen(false);
  };

  const renderSidebar = (compact: boolean, showMobileClose: boolean) => (
    <div
      className={`${
        compact ? 'w-[76px]' : 'w-[260px]'
      } bg-[#081B32] text-white h-full flex flex-col shrink-0 select-none transition-all duration-150 border-r border-white/10`}
    >
      {/* Brand Header */}
      <div className={`px-4 py-4 border-b border-white/10 flex items-center ${compact ? 'justify-center' : 'justify-between gap-2'}`}>
        <button
          type="button"
          onClick={() => {
            onSelectModule('overview');
            setMobileOpen(false);
          }}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          title="Salikram Timalsina — Digital Space CMS"
        >
          <STLogoMark variant="white" size={34} />
          {!compact && (
            <div className="min-w-0 leading-tight">
              <div className="text-[16px] font-bold text-white truncate">Salikram Timalsina</div>
              <div className="text-[14px] text-[#FF9C4D] font-medium truncate">
                {isNe ? 'डिजिटल स्पेस CMS' : 'CMS Console v1.1'}
              </div>
            </div>
          )}
        </button>
        {showMobileClose && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Mode Indicator in Expanded Sidebar */}
      {!compact && onChangeAdminMode && (
        <div className="px-4 py-3 border-b border-white/10">
          <div className="grid grid-cols-2 rounded-xl bg-white/8 p-1 gap-1" role="group" aria-label="Administration mode">
            <button
              type="button"
              onClick={() => onChangeAdminMode('simple')}
              className={`min-h-[38px] rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
                adminMode === 'simple'
                  ? 'bg-[#FF7000] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {isNe ? 'सरल' : 'Simple'}
            </button>
            <button
              type="button"
              onClick={() => onChangeAdminMode('advanced')}
              className={`min-h-[38px] rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
                adminMode === 'advanced'
                  ? 'bg-[#FF7000] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {isNe ? 'उन्नत' : 'Advanced'}
            </button>
          </div>
        </div>
      )}

      {/* 10 Collapsible Navigation Groups */}
      <nav
        aria-label="Administration Console navigation"
        className="cms-sidebar-scroll flex-1 overflow-y-auto px-3 py-3 space-y-1.5"
      >
        {CMS_NAV_GROUPS.map((grp) => {
          const isGroupActive = grp.id === activeGroupId;
          const isOpen = !compact && expandedGroups.includes(grp.id);
          const visibleItems =
            adminMode === 'advanced'
              ? grp.items
              : grp.items.filter((i) => !i.advancedOnly);
          const groupBadge = grp.items.reduce((sum, item) => sum + getBadgeValue(item.badgeKey), 0);

          if (compact) {
            const defaultTarget = visibleItems[0] || grp.items[0];
            return (
              <button
                key={grp.id}
                type="button"
                title={isNe ? grp.titleNe : grp.title}
                aria-label={isNe ? grp.titleNe : grp.title}
                onClick={() => {
                  if (defaultTarget) handleNavItemClick(defaultTarget);
                }}
                className={`relative w-full min-h-[48px] rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  isGroupActive
                    ? 'bg-[#FF7000] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <GroupIcon name={grp.iconName} className="w-5 h-5" />
                {groupBadge > 0 && (
                  <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#FF7000] ring-2 ring-[#081B32]" />
                )}
              </button>
            );
          }

          return (
            <div key={grp.id} className="space-y-1">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => onToggleGroup(grp.id)}
                className={`w-full min-h-[46px] px-3 rounded-xl flex items-center justify-between gap-2 text-[16px] font-semibold transition-colors text-left cursor-pointer ${
                  isGroupActive
                    ? 'bg-white/12 text-white'
                    : 'text-slate-200 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <GroupIcon
                    name={grp.iconName}
                    className={`w-5 h-5 shrink-0 ${isGroupActive ? 'text-[#FF9C4D]' : 'text-slate-300'}`}
                  />
                  <span className="truncate">{isNe ? grp.titleNe : grp.title}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {groupBadge > 0 && (
                    <span className="cms-badge-count px-2 py-0.5 rounded-md bg-[#FF7000] text-white font-bold tabular-nums">
                      {groupBadge}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                      isOpen ? '' : '-rotate-90'
                    }`}
                  />
                </span>
              </button>

              {isOpen && (
                <div className="pl-4 ml-3 border-l border-white/15 space-y-0.5 pb-1">
                  {visibleItems.map((item, idx) => {
                    const normalizedTab = (activeTabLabel || '').toLowerCase();
                    const hasExactTabMatch = visibleItems.some(
                      (other) =>
                        other.key === activeModule &&
                        !other.action &&
                        other.tab &&
                        other.tab.toLowerCase() === normalizedTab
                    );
                    const isFirstForModule =
                      visibleItems.findIndex((other) => other.key === activeModule && !other.action) === idx;
                    const isActive =
                      item.key === activeModule &&
                      !item.action &&
                      (hasExactTabMatch
                        ? item.tab?.toLowerCase() === normalizedTab
                        : !normalizedTab || normalizedTab === 'overview'
                          ? isFirstForModule
                          : item.label.toLowerCase() === normalizedTab || (isFirstForModule && !visibleItems.some((o) => o.key === activeModule && o.label.toLowerCase() === normalizedTab)));
                    const badge = getBadgeValue(item.badgeKey);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavItemClick(item)}
                        className={`w-full min-h-[42px] px-3 rounded-lg flex items-center justify-between gap-2 text-[15px] font-medium transition-colors text-left cursor-pointer ${
                          isActive
                            ? 'bg-[#FF7000] text-white font-semibold'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{isNe ? item.labelNe : item.label}</span>
                        {badge > 0 && (
                          <span
                            className={`cms-badge-count px-1.5 py-0.5 rounded font-bold tabular-nums shrink-0 ${
                              isActive ? 'bg-white/25 text-white' : 'bg-[#FF7000]/30 text-[#FFB578]'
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

        {!compact && onToggleKeepMultipleGroups && (
          <div className="pt-3 px-2">
            <label className="flex items-center gap-2.5 text-[14px] text-slate-300 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={keepMultipleGroupsOpen}
                onChange={onToggleKeepMultipleGroups}
                className="w-4 h-4 accent-[#FF7000] rounded"
              />
              <span>{isNe ? 'धेरै समूह खुला राख्नुहोस्' : 'Keep multiple open'}</span>
            </label>
          </div>
        )}
      </nav>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-white/15 bg-[#081B32] space-y-1">
        <button
          type="button"
          title={compact ? 'View Website' : undefined}
          onClick={() => window.open(getPublicSiteUrl('/'), '_blank', 'noopener')}
          className={`w-full min-h-[44px] flex items-center ${
            compact ? 'justify-center px-0' : 'gap-3 px-3'
          } rounded-xl text-[15px] font-medium text-slate-200 hover:bg-white/10 hover:text-white text-left cursor-pointer`}
        >
          <ExternalLink className="w-5 h-5 shrink-0" />
          {!compact && <span className="truncate">{isNe ? 'वेबसाइट हेर्नुहोस्' : 'View Website'}</span>}
        </button>
        <button
          type="button"
          title={compact ? 'Administrator Profile' : undefined}
          onClick={() => {
            onSelectModule('profile');
            setMobileOpen(false);
          }}
          className={`w-full min-h-[44px] flex items-center ${
            compact ? 'justify-center px-0' : 'gap-3 px-3'
          } rounded-xl text-[15px] font-medium text-slate-200 hover:bg-white/10 hover:text-white text-left cursor-pointer`}
        >
          <UserCheck className="w-5 h-5 shrink-0" />
          {!compact && <span className="truncate">{isNe ? 'प्रशासक प्रोफाइल' : 'Administrator Profile'}</span>}
        </button>
        <button
          type="button"
          title={compact ? 'Help and Documentation' : undefined}
          onClick={() => {
            onSelectModule('help');
            setMobileOpen(false);
          }}
          className={`w-full min-h-[44px] flex items-center ${
            compact ? 'justify-center px-0' : 'gap-3 px-3'
          } rounded-xl text-[15px] font-medium text-slate-200 hover:bg-white/10 hover:text-white text-left cursor-pointer`}
        >
          <HelpCircle className="w-5 h-5 shrink-0" />
          {!compact && <span className="truncate">{isNe ? 'सहयोग र गाइड' : 'Help and Documentation'}</span>}
        </button>
        <button
          type="button"
          title={compact ? 'Sign Out' : undefined}
          onClick={onSignOut}
          className={`w-full min-h-[44px] flex items-center ${
            compact ? 'justify-center px-0' : 'gap-3 px-3'
          } rounded-xl text-[15px] font-medium text-slate-200 hover:bg-red-500/20 hover:text-red-200 text-left cursor-pointer`}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {!compact && <span className="truncate">{isNe ? 'साइन आउट' : 'Sign Out'}</span>}
        </button>
        {!compact && (
          <div className="pt-2 mt-1 border-t border-white/10 px-3 text-[14px] text-slate-400">
            IAMSALIKRAM · v1.1.0
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="cms-admin min-h-screen flex bg-[#F5F7FA] dark:bg-[#041224] text-[#101828] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {renderSidebar(sidebarCollapsed, false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Administration navigation drawer"
        >
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 h-full max-w-[85vw]">{renderSidebar(false, true)}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky 72px Top Navigation Bar */}
        <header className="min-h-[72px] bg-white dark:bg-[#0A203B] border-b border-[#E4E7EC] dark:border-[#1B3657] px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          {/* Left: Collapse Button + Breadcrumb / Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Toggle sidebar"
              onClick={handleSidebarButtonClick}
              className="w-11 h-11 rounded-xl border border-[#E4E7EC] dark:border-[#1B3657] hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] text-[#101828] dark:text-slate-100 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 text-[15px] min-w-0 whitespace-nowrap shrink-0">
              {activeGroup && (isNe ? activeGroup.titleNe : activeGroup.title) !== activeLabel && (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectModule('overview')}
                    className="text-[#475467] dark:text-slate-300 hover:text-[#101828] dark:hover:text-white font-medium cursor-pointer"
                  >
                    {isNe ? activeGroup.titleNe : activeGroup.title}
                  </button>
                  <ChevronRight className="w-4 h-4 text-[#98A2B3] shrink-0" />
                </>
              )}
              <span className="font-bold text-[#101828] dark:text-white">{activeLabel}</span>
              {isDemoPreview && (
                <span className="ml-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200 text-[14px] font-semibold">
                  Preview
                </span>
              )}
            </nav>
            <span className="lg:hidden font-bold text-[16px] text-[#101828] dark:text-white truncate">
              {activeLabel}
            </span>
          </div>

          {/* Center: Global CMS Search (Ctrl+K / Cmd+K) */}
          <div ref={searchWrapRef} className="relative flex-1 min-w-[200px] max-w-sm hidden sm:block">
            <Search className="w-5 h-5 text-[#667085] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setSearchFocused(true);
              }}
              placeholder={isNe ? 'खोज्नुहोस्...' : 'Search CMS...'}
              className="w-full min-h-[46px] pl-11 pr-16 rounded-xl bg-[#F5F7FA] dark:bg-[#08192E] border border-[#D0D5DD] dark:border-[#274870] text-[15px] text-[#101828] dark:text-white placeholder:text-[#667085] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/35 focus:border-[#FF7000]"
            />
            <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-md border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#0A203B] text-[14px] font-medium text-[#475467] dark:text-slate-300 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
              ⌘K
            </span>

            {searchFocused && globalSearch.trim() && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl py-2 z-50 max-h-96 overflow-y-auto">
                {matchingItems.length > 0 && (
                  <div className="px-4 py-1.5 text-[14px] font-bold text-[#475467] dark:text-slate-300">
                    Administration Tools
                  </div>
                )}
                {matchingItems.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleNavItemClick(item);
                      setGlobalSearch('');
                      setSearchFocused(false);
                    }}
                    className="w-full min-h-[44px] px-4 py-2 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-[15px] font-semibold text-[#101828] dark:text-white truncate">
                      {isNe ? item.labelNe : item.label}
                    </span>
                    <span className="text-[14px] text-[#475467] dark:text-slate-300 shrink-0">{item.groupTitle}</span>
                  </button>
                ))}

                {searchRecords.length > 0 && (
                  <div className="px-4 py-1.5 mt-1 border-t border-[#E4E7EC] dark:border-[#1B3657] text-[14px] font-bold text-[#475467] dark:text-slate-300">
                    Website Content
                  </div>
                )}
                {searchRecords.map((rec) => {
                  const target = resolveCmsRouteAlias(rec.module);
                  return (
                    <button
                      key={`${rec.type}-${rec.id}`}
                      type="button"
                      onClick={() => {
                        onSelectModule(target?.module || 'overview');
                        setGlobalSearch('');
                        setSearchFocused(false);
                      }}
                      className="w-full min-h-[44px] px-4 py-2 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <span className="text-[15px] font-medium truncate">{rec.title}</span>
                      <span className="text-[14px] text-[#475467] dark:text-slate-300 shrink-0">{rec.type}</span>
                    </button>
                  );
                })}

                {searchingRecords && (
                  <div className="px-4 py-3 text-[14px] text-[#475467] text-center">Searching...</div>
                )}
                {!searchingRecords && matchingItems.length === 0 && searchRecords.length === 0 && (
                  <div className="px-4 py-4 text-[15px] text-[#475467] text-center">
                    No matching content or tools found.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div ref={topControlsRef} className="flex items-center gap-2 shrink-0 relative">
            {/* Create New Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#FF7000] hover:bg-[#DE5800] text-white text-[15px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span className="hidden lg:inline">{isNe ? 'नयाँ बनाउनुहोस्' : 'Create New'}</span>
              </button>

              {createOpen && (
                <div className="absolute right-0 top-14 w-72 rounded-2xl bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl py-2 z-50">
                  <div className="px-4 py-2 text-[14px] font-bold text-[#475467] dark:text-slate-300 border-b border-[#E4E7EC] dark:border-[#1B3657]">
                    {isNe ? 'छिटो सिर्जना' : 'Create New'}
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
                        className="w-full min-h-[52px] px-4 py-2.5 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center gap-3 cursor-pointer"
                      >
                        <Icon className="w-5 h-5 text-[#FF7000] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[15px] font-semibold text-[#101828] dark:text-white leading-snug">{opt.label}</div>
                          <div className="text-[14px] text-[#475467] dark:text-slate-300 leading-snug">{opt.hint}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              title={isNe ? 'वेबसाइट हेर्नुहोस्' : 'View Website'}
              aria-label={isNe ? 'वेबसाइट हेर्नुहोस्' : 'View Website'}
              onClick={() => window.open(getPublicSiteUrl('/'), '_blank', 'noopener')}
              className="hidden xl:inline-flex items-center justify-center gap-2 min-h-[44px] px-3 2xl:px-4 rounded-xl border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#0A203B] hover:border-[#FF7000] text-[15px] font-semibold text-[#101828] dark:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-[#FF7000]" />
              <span className="hidden 2xl:inline">{isNe ? 'वेबसाइट हेर्नुहोस्' : 'View Website'}</span>
            </button>

            {onChangeAdminLocale && (
              <button
                type="button"
                aria-label="Switch CMS language"
                onClick={() => onChangeAdminLocale(adminLocale === 'en' ? 'ne' : 'en')}
                className="hidden md:inline-flex items-center min-h-[44px] px-3 rounded-xl border border-[#E4E7EC] dark:border-[#1B3657] hover:border-[#FF7000] text-[14px] font-semibold text-[#101828] dark:text-slate-100 cursor-pointer"
              >
                {adminLocale === 'en' ? 'नेपाली' : 'EN'}
              </button>
            )}

            <button
              type="button"
              aria-label="Toggle Light or Dark theme"
              onClick={toggleLightDark}
              className="w-11 h-11 rounded-xl border border-[#E4E7EC] dark:border-[#1B3657] hover:border-[#FF7000] bg-white dark:bg-[#08192E] flex items-center justify-center shrink-0 cursor-pointer"
              title="Toggle Light / Dark theme"
            >
              {resolved === 'dark' ? (
                <Sun className="w-5 h-5 text-amber-400" />
              ) : (
                <Moon className="w-5 h-5 text-[#475467]" />
              )}
            </button>

            <button
              type="button"
              aria-label="Notifications"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
                setCreateOpen(false);
              }}
              className="relative w-11 h-11 rounded-xl border border-[#E4E7EC] dark:border-[#1B3657] hover:border-[#FF7000] bg-white dark:bg-[#08192E] flex items-center justify-center text-[#475467] dark:text-slate-200 shrink-0 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {totalNotifications > 0 && (
                <span className="cms-badge-count absolute -top-1 -right-1 min-w-[20px] h-5 px-1.5 rounded-full bg-[#DC2626] text-white font-bold tabular-nums flex items-center justify-center">
                  {totalNotifications}
                </span>
              )}
            </button>

            {/* Profile Avatar Menu */}
            <button
              type="button"
              aria-label="Administrator profile menu"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
                setCreateOpen(false);
              }}
              className="flex items-center gap-2 min-h-[44px] rounded-xl pl-1 pr-2 hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] cursor-pointer"
            >
              <img
                src="/assets/extracted/admin_avatar.png"
                alt={userName}
                className="w-9 h-9 rounded-full object-cover border border-[#D0D5DD]"
              />
              <ChevronDown className="w-4 h-4 text-[#475467] dark:text-slate-300 hidden sm:block" />
            </button>

            {/* Notifications Dropdown */}
            {notifOpen && (
              <div className="absolute right-0 top-14 w-[calc(100vw-2rem)] sm:w-96 rounded-2xl bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl p-4 z-50 space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#E4E7EC] dark:border-[#1B3657]">
                  <span className="text-[16px] font-bold">Notifications ({totalNotifications})</span>
                  <div className="flex items-center gap-3">
                    {onMarkAllNotificationsRead && totalNotifications > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkAllNotificationsRead()}
                        className="text-[14px] font-semibold text-[#C24900] dark:text-[#FF9C4D] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Close notifications"
                      className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {persistedNotifications && persistedNotifications.length > 0 ? (
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#E4E7EC] dark:divide-[#1B3657]">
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
                        className="w-full text-left py-3 px-2 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-start gap-3 cursor-pointer"
                      >
                        <div className="mt-1"><NotificationCategoryIcon category={n.category} /></div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-[15px] font-semibold text-[#101828] dark:text-white truncate">{n.title}</div>
                          <div className="text-[14px] text-[#475467] dark:text-slate-300 line-clamp-2">{n.message}</div>
                          <div className="text-[14px] text-[#667085] dark:text-slate-400">{formatKathmanduTimestamp(n.createdAt)}</div>
                        </div>
                        {!n.readAt && <span className="w-2.5 h-2.5 rounded-full bg-[#FF7000] mt-2 shrink-0" />}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1 text-[15px]">
                    <button
                      type="button"
                      onClick={() => { onSelectModule('articles', { tab: 'pending_review' }); setNotifOpen(false); }}
                      className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex justify-between items-center"
                    >
                      <span>Articles pending review</span>
                      <span className="font-bold tabular-nums">{pendingReviewArticles}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { onSelectModule('comments'); setNotifOpen(false); }}
                      className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex justify-between items-center"
                    >
                      <span>Comments awaiting approval</span>
                      <span className="font-bold tabular-nums">{pendingComments}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { onSelectModule('messages'); setNotifOpen(false); }}
                      className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex justify-between items-center"
                    >
                      <span>Unread messages</span>
                      <span className="font-bold tabular-nums">{unreadMessages}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { onSelectModule('articles', { tab: 'scheduled' }); setNotifOpen(false); }}
                      className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex justify-between items-center"
                    >
                      <span>Scheduled publications</span>
                      <span className="font-bold tabular-nums">{scheduledArticles}</span>
                    </button>
                  </div>
                )}

                {onOpenNotificationCenter && (
                  <button
                    type="button"
                    onClick={() => { setNotifOpen(false); onOpenNotificationCenter(); }}
                    className="w-full min-h-[44px] rounded-xl bg-[#F5F7FA] dark:bg-[#122D4F] hover:bg-[#E4E7EC] text-[15px] font-semibold text-[#101828] dark:text-white cursor-pointer"
                  >
                    View All Notifications
                  </button>
                )}
              </div>
            )}

            {/* Profile Dropdown */}
            {profileOpen && (
              <div className="absolute right-0 top-14 w-64 rounded-2xl bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl py-2 z-50 text-[15px]">
                <div className="px-4 py-3 border-b border-[#E4E7EC] dark:border-[#1B3657]">
                  <div className="font-bold text-[#101828] dark:text-white truncate">{userName}</div>
                  <div className="text-[14px] text-[#475467] dark:text-slate-300 capitalize">{userRole} · {adminMode === 'simple' ? 'Simple Mode' : 'Advanced Mode'}</div>
                </div>
                {onChangeAdminMode && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeAdminMode(adminMode === 'simple' ? 'advanced' : 'simple');
                      setProfileOpen(false);
                    }}
                    className="w-full min-h-[44px] px-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center gap-2.5 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4 text-[#FF7000]" />
                    <span>Switch to {adminMode === 'simple' ? 'Advanced' : 'Simple'} Mode</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { onSelectModule('profile'); setProfileOpen(false); }}
                  className="w-full min-h-[44px] px-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] cursor-pointer"
                >
                  Administrator Profile
                </button>
                <button
                  type="button"
                  onClick={() => { onSelectModule('help'); setProfileOpen(false); }}
                  className="w-full min-h-[44px] px-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] cursor-pointer"
                >
                  Help and Documentation
                </button>
                {onOpenTour && (
                  <button
                    type="button"
                    onClick={() => { onOpenTour(); setProfileOpen(false); }}
                    className="w-full min-h-[44px] px-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] cursor-pointer"
                  >
                    Start Guided Tour
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { onSelectModule('settings'); setProfileOpen(false); }}
                  className="w-full min-h-[44px] px-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] cursor-pointer"
                >
                  General Settings
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full min-h-[44px] px-4 text-left text-[#DC2626] dark:text-red-300 font-semibold hover:bg-[#FEF2F2] dark:hover:bg-red-950/30 border-t border-[#E4E7EC] dark:border-[#1B3657] cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 w-full max-w-[1680px] mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
