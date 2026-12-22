import React from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

export const CMS_INPUT_CLS =
  'w-full min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#08192E] text-[16px] text-[#101828] dark:text-slate-100 placeholder:text-[#667085] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7000]/35 focus:border-[#FF7000] transition-colors';

export const CMS_TEXTAREA_CLS =
  'w-full px-4 py-3 rounded-xl border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#08192E] text-[16px] leading-relaxed text-[#101828] dark:text-slate-100 placeholder:text-[#667085] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7000]/35 focus:border-[#FF7000] transition-colors';

export const CMS_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#FF7000] hover:bg-[#DE5800] text-white text-[16px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer';

export const CMS_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#0A203B] hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] hover:border-[#FF7000] text-[#101828] dark:text-slate-100 text-[16px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer';

export const CMS_BTN_DANGER =
  'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[16px] font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer';

export const CMS_CARD_CLS =
  'bg-white dark:bg-[#0A203B] border border-[#E4E7EC] dark:border-[#1B3657] rounded-2xl';

export const CMS_LABEL_CLS =
  'block text-[16px] font-semibold text-[#101828] dark:text-slate-100 mb-1.5';

export const CMS_HELPER_CLS =
  'text-[14px] text-[#475467] dark:text-slate-300 leading-relaxed';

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
    <div className={`${CMS_CARD_CLS} px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-bold text-[28px] leading-tight text-[#101828] dark:text-white tracking-tight">
            {title}
          </h1>
          {meta && <div className="text-[14px] font-medium text-[#475467] dark:text-slate-300">{meta}</div>}
        </div>
        {subtitle && (
          <p className="text-[15px] text-[#475467] dark:text-slate-300 leading-relaxed max-w-3xl">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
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
      className={`${CMS_CARD_CLS} p-2 flex flex-wrap items-center gap-1.5`}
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
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-[#081B32] dark:bg-[#FF7000] text-white'
                : 'text-[#475467] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] hover:text-[#101828] dark:hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-[14px] tabular-nums ${
                  active ? 'text-white/80' : 'text-[#475467] dark:text-slate-400'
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
        <div className="px-6 py-4 border-b border-[#E4E7EC] dark:border-[#1B3657] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="font-bold text-[18px] leading-snug text-[#101828] dark:text-white truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-[14px] text-[#475467] dark:text-slate-300 mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-6'}>{children}</div>
    </section>
  );
}

export function StatusText({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  const color =
    s === 'published' || s === 'active' || s === 'approved' || s === 'connected' || s === 'verified' || s === 'online'
      ? 'text-[#15803D] bg-[#ECFDF3] border-[#BBF7D0] dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300'
      : s === 'pending_review' || s === 'pending' || s === 'scheduled' || s === 'unread' || s === 'paused' || s === 'maintenance active'
        ? 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A] dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-300'
        : s === 'trashed' || s === 'spam' || s === 'expired' || s === 'revoked'
          ? 'text-[#DC2626] bg-[#FEF2F2] border-[#FECACA] dark:bg-red-950/60 dark:border-red-800 dark:text-red-300'
          : 'text-[#475467] bg-[#F5F7FA] border-[#E4E7EC] dark:bg-[#08192E] dark:border-[#1B3657] dark:text-slate-200';

  const label =
    s === 'pending_review'
      ? 'Pending Review'
      : status.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[14px] font-semibold whitespace-nowrap ${color}`}>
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
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="relative flex-1 min-w-[240px] max-w-md">
        <Search className="w-5 h-5 text-[#667085] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full min-h-[46px] pl-11 pr-4 rounded-xl border border-[#D0D5DD] dark:border-[#274870] bg-white dark:bg-[#08192E] text-[16px] text-[#101828] dark:text-white placeholder:text-[#667085] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/35 focus:border-[#FF7000]"
        />
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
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
    <div className="pt-4 border-t border-[#E4E7EC] dark:border-[#1B3657] flex flex-wrap items-center justify-between gap-3 text-[15px] text-[#475467] dark:text-slate-300">
      <span className="tabular-nums font-medium">
        Page {page} of {totalPages} · {totalItems.toLocaleString()} item(s)
      </span>
      <div className="flex items-center gap-2">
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
    <div className="py-12 px-6 text-center space-y-2.5">
      <div className="font-bold text-[18px] text-[#101828] dark:text-white">{title}</div>
      <p className="text-[15px] text-[#475467] dark:text-slate-300 max-w-lg mx-auto leading-relaxed">{description}</p>
      {action && <div className="pt-3 flex justify-center">{action}</div>}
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
      className={`px-5 py-3.5 rounded-xl text-[15px] font-medium flex items-center justify-between gap-3 border ${
        msg.type === 'ok'
          ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0] dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
          : 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] dark:bg-red-950/60 dark:text-red-200 dark:border-red-800'
      }`}
    >
      <span>{msg.text}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notice"
        className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
      >
        <X className="w-5 h-5" />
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
      <div className="fixed inset-0 bg-slate-950/60" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg h-full bg-white dark:bg-[#0A203B] border-l border-[#E4E7EC] dark:border-[#1B3657] shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-[#E4E7EC] dark:border-[#1B3657] flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-[20px] text-[#101828] dark:text-white">{title}</h3>
            {subtitle && <p className="text-[14px] text-[#475467] dark:text-slate-300 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="Close drawer"
            onClick={onClose}
            className="w-11 h-11 rounded-xl hover:bg-[#F5F7FA] dark:hover:bg-[#122D4F] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-4">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-[#E4E7EC] dark:border-[#1B3657] flex items-center justify-end gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function CmsHelpHint({ text }: { text: string }) {
  return (
    <p className="text-[14px] text-[#475467] dark:text-slate-300 leading-relaxed mt-1">
      {text}
    </p>
  );
}
