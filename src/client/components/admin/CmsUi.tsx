import React from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

export const CMS_INPUT_CLS =
  'w-full min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#08192E] text-[16px] md:text-[14px] text-[#1F2328] dark:text-slate-100 placeholder:text-[#6E7781] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7000]/25 focus:border-[#FF7000] transition-colors';

export const CMS_TEXTAREA_CLS =
  'w-full px-3 py-2 rounded-lg border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#08192E] text-[16px] md:text-[14px] leading-relaxed text-[#1F2328] dark:text-slate-100 placeholder:text-[#6E7781] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7000]/25 focus:border-[#FF7000] transition-colors';

export const CMS_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer';

export const CMS_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#0A203B] hover:bg-[#F6F8FA] dark:hover:bg-[#122D4F] hover:border-[#B8C2CC] text-[#1F2328] dark:text-slate-100 text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer';

export const CMS_BTN_DANGER =
  'inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#CF222E] hover:bg-[#A40E26] text-white text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer';

export const CMS_CARD_CLS =
  'bg-white dark:bg-[#0A203B] border border-[#D1D9E0]/80 dark:border-[#1B3657] rounded-xl';

export const CMS_LABEL_CLS =
  'block text-[14px] font-medium text-[#1F2328] dark:text-slate-100 mb-1';

export const CMS_HELPER_CLS =
  'text-[13px] text-[#59636E] dark:text-slate-400 leading-normal';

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
    <div className={`${CMS_CARD_CLS} px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3`}>
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-semibold text-[24px] leading-snug text-[#1F2328] dark:text-white tracking-[-0.015em]">
            {title}
          </h1>
          {meta && <div className="text-[12px] font-medium text-[#59636E] dark:text-slate-400">{meta}</div>}
        </div>
        {subtitle && (
          <p className="text-[13px] text-[#59636E] dark:text-slate-400 leading-normal max-w-3xl">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0 sm:shrink-0">{actions}</div>}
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
      className={`${CMS_CARD_CLS} p-1 flex flex-wrap items-center gap-1`}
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
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg text-[14px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[#081B32] dark:bg-[#FF7000] text-white font-medium'
                : 'text-[#59636E] dark:text-slate-300 font-normal hover:bg-[#F6F8FA] dark:hover:bg-[#122D4F] hover:text-[#1F2328] dark:hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-[12px] tabular-nums ${
                  active ? 'text-white/80' : 'text-[#59636E] dark:text-slate-400'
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
        <div className="px-4 py-3 border-b border-[#E5E9EE] dark:border-[#1B3657] flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            {title && (
              <h2 className="font-semibold text-[16px] leading-snug text-[#1F2328] dark:text-white truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[13px] text-[#59636E] dark:text-slate-400 mt-0.5 leading-normal">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4'}>{children}</div>
    </section>
  );
}

export function StatusText({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  const color =
    s === 'published' || s === 'active' || s === 'approved' || s === 'connected' || s === 'verified' || s === 'online'
      ? 'text-[#1A7F37] bg-[#DAFBE1]/60 border-[#ACEEBB] dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300'
      : s === 'pending_review' || s === 'pending' || s === 'scheduled' || s === 'unread' || s === 'paused' || s === 'maintenance active'
        ? 'text-[#9A6700] bg-[#FFF8C5]/70 border-[#FAE17D] dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-300'
        : s === 'trashed' || s === 'spam' || s === 'expired' || s === 'revoked'
          ? 'text-[#CF222E] bg-[#FFEBE9]/70 border-[#FFCECB] dark:bg-red-950/60 dark:border-red-800 dark:text-red-300'
          : 'text-[#59636E] bg-[#F6F8FA] border-[#D1D9E0] dark:bg-[#08192E] dark:border-[#1B3657] dark:text-slate-300';

  const label =
    s === 'pending_review'
      ? 'Pending Review'
      : status.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[12px] font-medium whitespace-nowrap ${color}`}>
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
      <div className="relative flex-1 min-w-[200px] max-w-sm">
        <Search className="w-4 h-4 text-[#6E7781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full min-h-[36px] pl-9 pr-3 rounded-lg border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#08192E] text-[16px] md:text-[14px] text-[#1F2328] dark:text-white placeholder:text-[#6E7781] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/25 focus:border-[#FF7000]"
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
    <div className="pt-3 border-t border-[#E5E9EE] dark:border-[#1B3657] flex flex-wrap items-center justify-between gap-2.5 text-[13px] text-[#59636E] dark:text-slate-400">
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
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className={CMS_BTN_SECONDARY}
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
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
    <div className="py-8 px-4 text-center space-y-1.5">
      <div className="font-semibold text-[16px] text-[#1F2328] dark:text-white">{title}</div>
      <p className="text-[13px] text-[#59636E] dark:text-slate-400 max-w-md mx-auto leading-normal">{description}</p>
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
      className={`px-3.5 py-2.5 rounded-lg text-[14px] font-medium flex items-center justify-between gap-2.5 border ${
        msg.type === 'ok'
          ? 'bg-[#DAFBE1]/60 text-[#1A7F37] border-[#ACEEBB] dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
          : 'bg-[#FFEBE9]/70 text-[#CF222E] border-[#FFCECB] dark:bg-red-950/60 dark:text-red-200 dark:border-red-800'
      }`}
    >
      <span>{msg.text}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notice"
        className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
      >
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
      <div className="fixed inset-0 bg-slate-950/50" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0A203B] border-l border-[#D1D9E0] dark:border-[#1B3657] shadow-xl flex flex-col">
        <div className="px-4 py-3 border-b border-[#E5E9EE] dark:border-[#1B3657] flex items-start justify-between gap-2.5">
          <div>
            <h3 className="font-semibold text-[16px] text-[#1F2328] dark:text-white">{title}</h3>
            {subtitle && <p className="text-[13px] text-[#59636E] dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="Close drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-[#F6F8FA] dark:hover:bg-[#122D4F] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">{children}</div>
        {footer && (
          <div className="px-4 py-3 border-t border-[#E5E9EE] dark:border-[#1B3657] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function CmsHelpHint({ text }: { text: string }) {
  return (
    <p className="text-[13px] text-[#59636E] dark:text-slate-400 leading-normal mt-1">
      {text}
    </p>
  );
}
