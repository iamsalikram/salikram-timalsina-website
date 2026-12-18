import React from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

export const CMS_INPUT_CLS =
  'w-full h-9 px-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-[13px] text-[#101828] dark:text-slate-100 placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#155EEF] focus:border-[#155EEF] transition-colors';

export const CMS_TEXTAREA_CLS =
  'w-full px-3 py-2 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-[13px] text-[#101828] dark:text-slate-100 placeholder:text-[#98A2B3] focus:outline-none focus:ring-2 focus:ring-[#155EEF] focus:border-[#155EEF] transition-colors';

export const CMS_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#155EEF] hover:bg-[#124ED1] text-white text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50';

export const CMS_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg border border-[#D0D5DD] dark:border-[#1E497A] bg-white dark:bg-[#03152D] hover:bg-[#F9FAFB] dark:hover:bg-[#0A2547] text-[#344054] dark:text-slate-200 text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50';

export const CMS_BTN_DANGER =
  'inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#D92D20] hover:bg-[#B42318] text-white text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50';

export const CMS_CARD_CLS =
  'bg-white dark:bg-[#041C3A] border border-[#E4E7EC] dark:border-[#123661] rounded-xl';

export function CmsPageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className={`${CMS_CARD_CLS} px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display font-bold text-[18px] text-[#101828] dark:text-white tracking-tight">
            {title}
          </h1>
          {meta && <div className="text-[12px] text-[#667085] dark:text-slate-400">{meta}</div>}
        </div>
        {subtitle && (
          <p className="text-[12.5px] text-[#667085] dark:text-slate-400 leading-snug">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export interface ModuleTabItem {
  id: string;
  label: string;
  count?: number;
}

export function ModuleTabs({
  tabs,
  activeTab,
  onChange,
}: {
  tabs: ModuleTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Module sections"
      className={`${CMS_CARD_CLS} px-2 py-1.5 flex flex-wrap items-center gap-1`}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-[#155EEF] text-white'
                : 'text-[#475467] dark:text-slate-300 hover:bg-[#F2F4F7] dark:hover:bg-[#0A2547] hover:text-[#101828] dark:hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-[11px] tabular-nums ${
                  active ? 'text-blue-100' : 'text-[#667085] dark:text-slate-400'
                }`}
              >
                ({tab.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CmsCard({
  title,
  subtitle,
  actions,
  noPadding,
  children,
}: {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  noPadding?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`${CMS_CARD_CLS} overflow-hidden`}>
      {(title || actions) && (
        <div className="px-4 py-3 border-b border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display font-bold text-[14px] text-[#101828] dark:text-white truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[12px] text-[#667085] dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4'}>{children}</div>
    </section>
  );
}

export function StatusText({
  status,
}: {
  status: string;
}) {
  const s = (status || '').toLowerCase();
  const color =
    s === 'published' || s === 'active' || s === 'approved' || s === 'connected' || s === 'verified' || s === 'online'
      ? 'text-[#027A48] dark:text-emerald-300'
      : s === 'pending_review' || s === 'pending' || s === 'scheduled' || s === 'unread' || s === 'paused' || s === 'maintenance active'
        ? 'text-[#B54708] dark:text-amber-300'
        : s === 'trashed' || s === 'spam' || s === 'expired' || s === 'revoked'
          ? 'text-[#B42318] dark:text-red-300'
          : 'text-[#475467] dark:text-slate-300';

  const label =
    s === 'pending_review'
      ? 'Pending Review'
      : status.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <span className={`inline-flex items-center text-[11.5px] font-semibold whitespace-nowrap ${color}`}>
      {label}
    </span>
  );
}

export function CmsFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  children,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="relative flex-1 min-w-[210px] max-w-sm">
        <Search className="w-3.5 h-3.5 text-[#98A2B3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#D0D5DD] dark:border-[#163B66] bg-white dark:bg-[#03152D] text-[12.5px] text-[#101828] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
        />
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function CmsPagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="pt-3 border-t border-[#E4E7EC] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#667085] dark:text-slate-400">
      <span className="tabular-nums">
        Page {page} of {totalPages} · {totalItems.toLocaleString()} item(s)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className={CMS_BTN_SECONDARY}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className={CMS_BTN_SECONDARY}
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function CmsEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-10 px-4 text-center space-y-2">
      <div className="font-display font-bold text-[14px] text-[#101828] dark:text-white">{title}</div>
      <p className="text-[12.5px] text-[#667085] dark:text-slate-400 max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2 flex justify-center">{action}</div>}
    </div>
  );
}

export function CmsToastBanner({
  msg,
  onClose,
}: {
  msg: { type: 'ok' | 'err'; text: string } | null;
  onClose: () => void;
}) {
  if (!msg) return null;
  return (
    <div
      role="status"
      className={`px-3.5 py-2.5 rounded-lg text-[12.5px] font-medium flex items-center justify-between gap-3 border ${
        msg.type === 'ok'
          ? 'bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6] dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
          : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA] dark:bg-red-950/60 dark:text-red-200 dark:border-red-800'
      }`}
    >
      <span>{msg.text}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss notice" className="opacity-70 hover:opacity-100">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function CmsDrawer({
  open,
  title,
  subtitle,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-slate-950/55" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#041C3A] border-l border-[#E4E7EC] dark:border-[#123661] shadow-2xl flex flex-col">
        <div className="px-4 py-3.5 border-b border-[#E4E7EC] dark:border-[#123661] flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-[15px] text-[#101828] dark:text-white">{title}</h3>
            {subtitle && <p className="text-[12px] text-[#667085] dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="Close drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0A2547] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">{children}</div>
        {footer && (
          <div className="px-4 py-3 border-t border-[#E4E7EC] dark:border-[#123661] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
