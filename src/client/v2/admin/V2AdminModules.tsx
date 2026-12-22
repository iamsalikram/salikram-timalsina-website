import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarClock,
  Check,
  Compass,
  ExternalLink,
  Eye,
  Globe,
  Languages,
  Layers,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AdminModuleKey } from '../../../shared/types';
import { V2_BASE_DICT } from '../../../shared/v2I18nDict';
import { mergeV2SiteConfig } from '../../../shared/v2Defaults';
import type {
  GuestbookEntryRecord,
  LifeLatelyItemRecord,
  LifeLatelyItemType,
  LiteratureWorkRecord,
  SocialPlatformKey,
  SocialPostRecord,
  TranslationOverrideRecord,
  TravelDestinationRecord,
  V2SiteConfig,
  WebsiteVersionRecord,
  WebsiteVersionRevisionRecord,
} from '../../../shared/v2Types';
import { createV2AdminClient } from '../../v2Api';

const INPUT_CLS =
  'w-full px-3 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-xs sm:text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40';
const BTN_PRIMARY =
  'inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold transition-colors disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] hover:border-[#FF7000] text-[#0B1930] dark:text-slate-200 text-xs font-semibold transition-colors disabled:opacity-50';
const CARD_CLS =
  'rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-4 sm:p-5 shadow-xs';

function SectionBanner({
  title,
  subtitle,
  icon: Icon,
  actions,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
}) {
  return (
    <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h1 className="font-v2-serif font-bold text-lg sm:text-xl text-[#0B1930] dark:text-white truncate">{title}</h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function V2AdminModuleView({
  moduleKey,
  previewDemo,
  token,
  onPreviewV2,
  onDataChanged,
}: {
  moduleKey: AdminModuleKey;
  previewDemo: boolean;
  token?: string | null;
  onPreviewV2: () => void;
  onDataChanged: () => void;
}) {
  const api = useMemo(() => createV2AdminClient({ previewDemo, token }), [previewDemo, token]);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    setTimeout(() => setNotice((cur) => (cur?.text === text ? null : cur)), 5000);
  }, []);

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between border ${
            notice.kind === 'err'
              ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}

      {moduleKey === 'version-manager' && (
        <VersionManagerPanel api={api} flash={flash} onPreviewV2={onPreviewV2} onDataChanged={onDataChanged} />
      )}
      {moduleKey === 'v2-welcome' && (
        <WelcomeClockPanel api={api} flash={flash} onPreviewV2={onPreviewV2} onDataChanged={onDataChanged} />
      )}
      {moduleKey === 'literature' && <LiteraturePanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'travel' && <TravelPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'social-wall' && <SocialWallPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'guestbook' && <GuestbookPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'life-lately' && <LifeLatelyPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
      {moduleKey === 'languages' && <LanguagesPanel api={api} flash={flash} onDataChanged={onDataChanged} />}
    </div>
  );
}

type V2Api = ReturnType<typeof createV2AdminClient>;
type FlashFn = (kind: 'ok' | 'err', text: string) => void;

/* ==================== 1. WEBSITE VERSION MANAGER ==================== */
function VersionManagerPanel({
  api,
  flash,
  onPreviewV2,
  onDataChanged,
}: {
  api: V2Api;
  flash: FlashFn;
  onPreviewV2: () => void;
  onDataChanged: () => void;
}) {
  const [versions, setVersions] = useState<WebsiteVersionRecord[]>([]);
  const [revisions, setRevisions] = useState<WebsiteVersionRevisionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmPub, setConfirmPub] = useState(false);
  const [schedInput, setSchedInput] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getVersions();
      setVersions(res.versions || []);
      setRevisions(res.revisions || []);
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api, flash]);

  useEffect(() => {
    load();
  }, [load]);

  const active = versions.find((v) => v.isActive)?.versionKey || 'v1';
  const v2 = versions.find((v) => v.versionKey === 'v2');

  const handlePublishV2 = async () => {
    if (!confirmPub) {
      flash('err', 'Please tick the confirmation checkbox before switching the live public site.');
      return;
    }
    setBusy(true);
    try {
      await api.publishVersion('v2', 'Published V2.0 Himalayan Editorial Edition from Version Manager');
      setConfirmPub(false);
      flash('ok', 'Version 2.0 is now active publicly. You can roll back to V1.0 anytime.');
      await load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRollbackV1 = async () => {
    setBusy(true);
    try {
      await api.rollbackVersion('v1', 'Rolled back to V1.0 Classic Website');
      flash('ok', 'Rolled back cleanly to Version 1.0 (Classic Website).');
      await load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSchedule = async () => {
    if (!schedInput) return;
    setBusy(true);
    try {
      // Convert local datetime input assuming Asia/Kathmandu (+05:45)
      const iso = schedInput.includes('+') || schedInput.endsWith('Z') ? schedInput : `${schedInput}:00+05:45`;
      await api.scheduleV2(iso, 'Scheduled V2.0 launch (Asia/Kathmandu)');
      flash('ok', 'Scheduled Version 2.0 launch.');
      setSchedInput('');
      await load();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelSchedule = async () => {
    setBusy(true);
    try {
      await api.cancelV2Schedule();
      flash('ok', 'Cancelled scheduled V2.0 launch.');
      await load();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Website Version Manager"
        subtitle="Switch safely between Version 1.0 (Classic) and Version 2.0 (Himalayan Editorial Edition) without deleting content."
        icon={Layers}
        actions={
          <button type="button" onClick={onPreviewV2} className={BTN_SECONDARY}>
            <Eye className="w-3.5 h-3.5 text-[#FF7000]" />
            <span>Preview V2.0</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        }
      />

      {loading ? (
        <div className={`${CARD_CLS} text-center text-xs text-[#64748B] py-10`}>Loading version status...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${CARD_CLS} space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white">Version 1.0 — Classic Website</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  active === 'v1'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {active === 'v1' ? 'Active Live' : 'Archived / Ready'}
              </span>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Your existing production website, Home Manager blocks, templates, and all 24 CMS modules remain fully preserved.
            </p>
            {active !== 'v1' && (
              <button type="button" disabled={busy} onClick={handleRollbackV1} className={BTN_SECONDARY}>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rollback to V1.0 Classic</span>
              </button>
            )}
          </div>

          <div className={`${CARD_CLS} space-y-4 border-[#FF7000]/40`}>
            <div className="flex items-center justify-between">
              <h2 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white">Version 2.0 — Himalayan Editorial</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  active === 'v2'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : v2?.status === 'scheduled'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    : 'bg-[#FFF1E5] text-[#DE5800] dark:bg-[#FF7000]/20 dark:text-[#FF9E44]'
                }`}
              >
                {active === 'v2' ? 'Active Live' : v2?.status === 'scheduled' ? 'Scheduled' : 'Draft'}
              </span>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Complete bilingual magazine redesign with Welcome cover, Bikram Sambat calendar, Literature, Travel, Social Wall, Guestbook, and Life Lately.
            </p>

            {v2?.scheduledAt && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs flex items-center justify-between gap-2">
                <span>Scheduled launch: <strong>{v2.scheduledAt}</strong></span>
                <button type="button" disabled={busy} onClick={handleCancelSchedule} className="text-red-600 font-semibold underline">
                  Cancel
                </button>
              </div>
            )}

            {active !== 'v2' && (
              <div className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#1C3554]">
                <label className="flex items-start gap-2 text-xs text-[#374151] dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmPub}
                    onChange={(e) => setConfirmPub(e.target.checked)}
                    className="mt-0.5 accent-[#FF7000]"
                  />
                  <span>I have previewed Version 2.0 and confirm switching the live public site (V1.0 stays saved for instant rollback).</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" disabled={busy || !confirmPub} onClick={handlePublishV2} className={BTN_PRIMARY}>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Publish V2.0 Live</span>
                  </button>
                  <button type="button" onClick={onPreviewV2} className={BTN_SECONDARY}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Open Preview</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#1C3554] flex flex-wrap items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#FF7000]" />
                  <input
                    type="datetime-local"
                    value={schedInput}
                    onChange={(e) => setSchedInput(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-xs"
                  />
                  <button type="button" disabled={busy || !schedInput} onClick={handleSchedule} className={BTN_SECONDARY}>
                    Schedule Launch (NPT)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className={CARD_CLS}>
        <h3 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white mb-3">Version Revision History</h3>
        {revisions.length === 0 ? (
          <p className="text-xs text-[#64748B]">No version transitions recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {revisions.slice(0, 10).map((r) => (
              <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold uppercase text-[#FF7000] mr-2">{r.versionKey}</span>
                  <span className="font-semibold text-[#0B1930] dark:text-white">{r.action}</span>
                  {r.note && <span className="text-[#64748B] ml-2">— {r.note}</span>}
                </div>
                <span className="text-[#64748B] tabular-nums">{r.createdAt.slice(0, 16).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 2. WELCOME, CLOCK & WEATHER SETTINGS ==================== */
function WelcomeClockPanel({
  api,
  flash,
  onPreviewV2,
  onDataChanged,
}: {
  api: V2Api;
  flash: FlashFn;
  onPreviewV2: () => void;
  onDataChanged: () => void;
}) {
  const [cfg, setCfg] = useState<V2SiteConfig>(() => mergeV2SiteConfig(null));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getVersions().then((res) => setCfg(mergeV2SiteConfig(res.draftConfig))).catch((e) => flash('err', (e as Error).message));
  }, [api, flash]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.saveV2Draft(cfg, 'Updated Welcome, Clock, Weather & Home Sections');
      flash('ok', 'Saved V2.0 draft configuration.');
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cfg.homeSections.length) return;
    const next = [...cfg.homeSections];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setCfg({ ...cfg, homeSections: next.map((s, i) => ({ ...s, order: i + 1 })) });
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Welcome Page, Clock & Weather"
        subtitle="Customize the V2.0 Welcome cover, device-local clock, Bikram Sambat display, weather coordinates, and homepage sections."
        icon={Globe}
        actions={
          <>
            <button type="button" onClick={onPreviewV2} className={BTN_SECONDARY}>
              <Eye className="w-3.5 h-3.5" />
              <span>Preview V2.0</span>
            </button>
            <button type="button" disabled={saving} onClick={handleSave} className={BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save V2 Draft'}</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${CARD_CLS} space-y-3`}>
          <h2 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white">Welcome Cover Copy</h2>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Headline (English)</span>
            <input className={INPUT_CLS} value={cfg.welcome.headline} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, headline: e.target.value } })} />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Headline (नेपाली)</span>
            <input className={INPUT_CLS} value={cfg.welcome.headlineNe} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, headlineNe: e.target.value } })} />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Subtitle (English)</span>
            <textarea rows={2} className={INPUT_CLS} value={cfg.welcome.subtitle} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, subtitle: e.target.value } })} />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Background Image URL</span>
            <input className={INPUT_CLS} value={cfg.welcome.backgroundImage} onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, backgroundImage: e.target.value } })} />
          </label>
          <div className="flex flex-wrap gap-4 pt-1 text-xs">
            {([
              ['showClock', 'Show Clock'],
              ['showBsDate', 'Show BS Date'],
              ['showWeather', 'Show Weather'],
              ['showSignature', 'Show Signature'],
            ] as const).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.welcome[key]}
                  onChange={(e) => setCfg({ ...cfg, welcome: { ...cfg.welcome, [key]: e.target.checked } })}
                  className="accent-[#FF7000]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className={`${CARD_CLS} space-y-3`}>
          <h2 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white">Universal Clock & Weather</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Timezone Mode</span>
              <select
                className={INPUT_CLS}
                value={cfg.clockWeather.mode}
                onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, mode: e.target.value as 'device' | 'fixed' } })}
              >
                <option value="device">Visitor Device Local (Recommended)</option>
                <option value="fixed">Fixed Timezone Override</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Fixed Timezone</span>
              <input className={INPUT_CLS} value={cfg.clockWeather.fixedTimezone} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, fixedTimezone: e.target.value } })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Weather City</span>
              <input className={INPUT_CLS} value={cfg.clockWeather.weatherCity} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, weatherCity: e.target.value } })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Unit</span>
              <select className={INPUT_CLS} value={cfg.clockWeather.weatherUnit} onChange={(e) => setCfg({ ...cfg, clockWeather: { ...cfg.clockWeather, weatherUnit: e.target.value as 'C' | 'F' } })}>
                <option value="C">Celsius (°C)</option>
                <option value="F">Fahrenheit (°F)</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Official Public Contact Email</span>
            <input className={INPUT_CLS} value={cfg.publicContactEmail} onChange={(e) => setCfg({ ...cfg, publicContactEmail: e.target.value })} />
          </label>
        </div>
      </div>

      <div className={CARD_CLS}>
        <h2 className="font-v2-serif font-bold text-sm text-[#0B1930] dark:text-white mb-3">V2 Homepage Section Order & Visibility</h2>
        <div className="space-y-2">
          {cfg.homeSections.map((sec, idx) => (
            <div key={sec.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] bg-[#FCFBF9] dark:bg-[#081B32]">
              <span className="text-xs font-semibold text-[#0B1930] dark:text-white">{sec.label}</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => moveSection(idx, -1)} className="p-1 text-[#64748B] hover:text-[#FF7000]" aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => moveSection(idx, 1)} className="p-1 text-[#64748B] hover:text-[#FF7000]" aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                <input
                  type="checkbox"
                  checked={sec.visible}
                  onChange={(e) => {
                    const next = cfg.homeSections.map((s) => (s.id === sec.id ? { ...s, visible: e.target.checked } : s));
                    setCfg({ ...cfg, homeSections: next });
                  }}
                  className="accent-[#FF7000]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== 3. LITERATURE MANAGER ==================== */
function LiteraturePanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<LiteratureWorkRecord[]>([]);
  const [editing, setEditing] = useState<Partial<LiteratureWorkRecord> | null>(null);

  const load = useCallback(() => api.listLiterature().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const startNew = () =>
    setEditing({
      title: '',
      titleNe: '',
      slug: '',
      genre: 'कविता',
      language: 'ne',
      excerpt: '',
      body: '',
      quoteHighlight: '',
      isPoetry: true,
      featured: false,
      status: 'draft',
      commentsEnabled: true,
      readingTime: '2 min read',
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveLiterature(editing);
      setEditing(null);
      flash('ok', 'Literature work saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteLiterature(id);
      flash('ok', 'Deleted literature work.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Nepali & English Literature Manager"
        subtitle="Manage poems (कविता), ghazals (गजल), muktak (मुक्तक), essays, and reflective prose."
        icon={BookOpen}
        actions={
          <button type="button" onClick={startNew} className={BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" />
            <span>New Work</span>
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Title (English)</span>
              <input required className={INPUT_CLS} value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Title (नेपाली)</span>
              <input className={INPUT_CLS} value={editing.titleNe || ''} onChange={(e) => setEditing({ ...editing, titleNe: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Genre</span>
              <select className={INPUT_CLS} value={editing.genre || 'कविता'} onChange={(e) => setEditing({ ...editing, genre: e.target.value })}>
                {['कविता', 'गजल', 'मुक्तक', 'कथा', 'निबन्ध', 'लघुकथा', 'संस्मरण', 'विचार', 'उद्धरण'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold">Body (Poetry line breaks preserved)</span>
            <textarea required rows={6} className={INPUT_CLS} value={editing.body || ''} onChange={(e) => setEditing({ ...editing, body: e.target.value })} />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Featured Quote Highlight</span>
              <input className={INPUT_CLS} value={editing.quoteHighlight || ''} onChange={(e) => setEditing({ ...editing, quoteHighlight: e.target.value })} />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Status</span>
              <select className={INPUT_CLS} value={editing.status || 'draft'} onChange={(e) => setEditing({ ...editing, status: e.target.value as LiteratureWorkRecord['status'] })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.isPoetry)} onChange={(e) => setEditing({ ...editing, isPoetry: e.target.checked })} className="accent-[#FF7000]" /> Poetry Formatting</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={Boolean(editing.featured)} onChange={(e) => setEditing({ ...editing, featured: e.target.checked })} className="accent-[#FF7000]" /> Featured</label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
              <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
            </div>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No literature works in the database yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((w) => (
              <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B1930] dark:text-white truncate">{w.titleNe || w.title}</p>
                  <p className="text-[#64748B]">{w.genre} · {w.status} · {w.readingTime}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => setEditing(w)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => handleDelete(w.id)} aria-label="Delete" className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 4. TRAVEL MANAGER ==================== */
function TravelPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<TravelDestinationRecord[]>([]);
  const [editing, setEditing] = useState<Partial<TravelDestinationRecord> | null>(null);

  const load = useCallback(() => api.listTravel().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const startNew = () =>
    setEditing({
      name: '',
      nameNe: '',
      region: 'Gandaki Province',
      country: 'Nepal',
      latitude: 28.2,
      longitude: 83.98,
      duration: '3 Days',
      difficulty: 'Moderate',
      altitude: '2,500 m',
      bestSeason: 'Oct – Apr',
      summary: '',
      status: 'draft',
      itinerary: [],
      budget: [],
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveTravel(editing);
      setEditing(null);
      flash('ok', 'Travel destination saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Travel Diaries Manager"
        subtitle="Manage interactive Nepal map markers, routes, altitudes, itineraries, and budgets."
        icon={Compass}
        actions={
          <button type="button" onClick={startNew} className={BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add Destination</span>
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1"><span className="font-semibold">Name (EN)</span><input required className={INPUT_CLS} value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Name (NE)</span><input className={INPUT_CLS} value={editing.nameNe || ''} onChange={(e) => setEditing({ ...editing, nameNe: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Status</span><select className={INPUT_CLS} value={editing.status || 'draft'} onChange={(e) => setEditing({ ...editing, status: e.target.value as TravelDestinationRecord['status'] })}><option value="draft">Draft</option><option value="published">Published</option></select></label>
            <label className="space-y-1"><span className="font-semibold">Latitude</span><input type="number" step="0.0001" className={INPUT_CLS} value={editing.latitude ?? 27.7} onChange={(e) => setEditing({ ...editing, latitude: Number(e.target.value) })} /></label>
            <label className="space-y-1"><span className="font-semibold">Longitude</span><input type="number" step="0.0001" className={INPUT_CLS} value={editing.longitude ?? 85.3} onChange={(e) => setEditing({ ...editing, longitude: Number(e.target.value) })} /></label>
            <label className="space-y-1"><span className="font-semibold">Duration</span><input className={INPUT_CLS} value={editing.duration || ''} onChange={(e) => setEditing({ ...editing, duration: e.target.value })} /></label>
          </div>
          <label className="block space-y-1 text-xs"><span className="font-semibold">Summary</span><textarea rows={3} className={INPUT_CLS} value={editing.summary || ''} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No travel destinations saved yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((d) => (
              <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0B1930] dark:text-white">{d.name} {d.nameNe ? `(${d.nameNe})` : ''}</p>
                  <p className="text-[#64748B]">{d.region} · {d.duration} · {d.status}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditing(d)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => api.deleteTravel(d.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 5. SOCIAL WALL MANAGER ==================== */
function SocialWallPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<SocialPostRecord[]>([]);
  const [editing, setEditing] = useState<Partial<SocialPostRecord> | null>(null);

  const load = useCallback(() => api.listSocialPosts().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveSocialPost(editing);
      setEditing(null);
      flash('ok', 'Social post saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Social Wall Manager"
        subtitle="Curate real updates from Instagram, YouTube, TikTok, X, Facebook, and LinkedIn."
        icon={Share2}
        actions={
          <button
            type="button"
            onClick={() => setEditing({ platform: 'instagram', handle: '@salikramtimalsina', postType: 'photo', caption: '', postUrl: '', status: 'published' })}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" /> Add Post
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3 text-xs`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1"><span className="font-semibold">Platform</span><select className={INPUT_CLS} value={editing.platform || 'instagram'} onChange={(e) => setEditing({ ...editing, platform: e.target.value as SocialPlatformKey })}>{['instagram', 'youtube', 'tiktok', 'x', 'facebook', 'linkedin'].map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
            <label className="space-y-1"><span className="font-semibold">Handle</span><input className={INPUT_CLS} value={editing.handle || ''} onChange={(e) => setEditing({ ...editing, handle: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Type</span><select className={INPUT_CLS} value={editing.postType || 'photo'} onChange={(e) => setEditing({ ...editing, postType: e.target.value as SocialPostRecord['postType'] })}><option value="photo">Photo</option><option value="video">Video</option><option value="quote">Quote</option><option value="link">Link</option></select></label>
          </div>
          <label className="block space-y-1"><span className="font-semibold">Caption</span><textarea rows={3} required className={INPUT_CLS} value={editing.caption || ''} onChange={(e) => setEditing({ ...editing, caption: e.target.value })} /></label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1"><span className="font-semibold">Post URL</span><input className={INPUT_CLS} value={editing.postUrl || ''} onChange={(e) => setEditing({ ...editing, postUrl: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Media Image URL</span><input className={INPUT_CLS} value={editing.mediaUrl || ''} onChange={(e) => setEditing({ ...editing, mediaUrl: e.target.value })} /></label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No curated social posts yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B1930] dark:text-white capitalize">{p.platform} · {p.handle}</p>
                  <p className="text-[#64748B] truncate">{p.caption}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => setEditing(p)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => api.deleteSocialPost(p.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 6. GUESTBOOK MODERATION ==================== */
function GuestbookPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<GuestbookEntryRecord[]>([]);
  const load = useCallback(() => api.listGuestbook().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const setStatus = async (id: string, status: GuestbookEntryRecord['status']) => {
    try {
      await api.updateGuestbook(id, { status });
      flash('ok', `Marked entry as ${status}.`);
      load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Guestbook Moderation"
        subtitle="Review visitor notes before they appear publicly. Reader emails remain private inside this admin panel."
        icon={MessageSquare}
      />
      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No guestbook notes submitted yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((g) => (
              <div key={g.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="font-semibold text-[#0B1930] dark:text-white">
                    {g.name} {g.location ? `· ${g.location}` : ''}
                    <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-bold">{g.status}</span>
                  </p>
                  <p className="text-[#374151] dark:text-slate-300">{g.message}</p>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {g.status !== 'approved' && (
                    <button type="button" onClick={() => setStatus(g.id, 'approved')} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"><Check className="w-3 h-3" /> Approve</button>
                  )}
                  {g.status !== 'rejected' && (
                    <button type="button" onClick={() => setStatus(g.id, 'rejected')} className={BTN_SECONDARY}>Reject</button>
                  )}
                  <button type="button" onClick={() => api.deleteGuestbook(g.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 7. LIFE LATELY MANAGER ==================== */
function LifeLatelyPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [items, setItems] = useState<LifeLatelyItemRecord[]>([]);
  const [editing, setEditing] = useState<Partial<LifeLatelyItemRecord> | null>(null);

  const load = useCallback(() => api.listLifeLately().then(setItems).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.saveLifeLately(editing);
      setEditing(null);
      flash('ok', 'Life Lately item saved.');
      load();
      onDataChanged();
    } catch (err) {
      flash('err', (err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Life Lately Manager"
        subtitle="Manage daily picture quotes, currently reading progress, listening picks, memories, and favourite places."
        icon={Sparkles}
        actions={
          <button
            type="button"
            onClick={() => setEditing({ itemType: 'quote', title: '', titleNe: '', subtitle: '', description: '', progressPercent: 0, status: 'published' })}
            className={BTN_PRIMARY}
          >
            <Plus className="w-3.5 h-3.5" /> Add Item
          </button>
        }
      />

      {editing && (
        <form onSubmit={handleSave} className={`${CARD_CLS} space-y-3 text-xs`}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1"><span className="font-semibold">Type</span><select className={INPUT_CLS} value={editing.itemType || 'quote'} onChange={(e) => setEditing({ ...editing, itemType: e.target.value as LifeLatelyItemType })}>{['quote', 'reading', 'listening', 'memory', 'place', 'saved_link'].map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
            <label className="space-y-1"><span className="font-semibold">Title (EN)</span><input required className={INPUT_CLS} value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Title (NE)</span><input className={INPUT_CLS} value={editing.titleNe || ''} onChange={(e) => setEditing({ ...editing, titleNe: e.target.value })} /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1"><span className="font-semibold">Image URL</span><input className={INPUT_CLS} value={editing.imageUrl || ''} onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })} /></label>
            <label className="space-y-1"><span className="font-semibold">Progress % (Reading)</span><input type="number" min={0} max={100} className={INPUT_CLS} value={editing.progressPercent || 0} onChange={(e) => setEditing({ ...editing, progressPercent: Number(e.target.value) })} /></label>
          </div>
          <label className="block space-y-1"><span className="font-semibold">Description</span><textarea rows={2} className={INPUT_CLS} value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className={BTN_SECONDARY}>Cancel</button>
            <button type="submit" className={BTN_PRIMARY}><Save className="w-3.5 h-3.5" /> Save</button>
          </div>
        </form>
      )}

      <div className={CARD_CLS}>
        {items.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">No Life Lately items saved yet.</p>
        ) : (
          <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
            {items.map((it) => (
              <div key={it.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0B1930] dark:text-white">{it.title} <span className="text-[#FF7000] uppercase text-[10px] ml-1">{it.itemType}</span></p>
                  <p className="text-[#64748B]">{it.subtitle || it.description.slice(0, 70)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setEditing(it)} className="text-[#FF7000] font-semibold">Edit</button>
                  <button type="button" onClick={() => api.deleteLifeLately(it.id).then(() => { flash('ok', 'Deleted.'); load(); })} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 8. LANGUAGES & TRANSLATIONS ==================== */
function LanguagesPanel({ api, flash, onDataChanged }: { api: V2Api; flash: FlashFn; onDataChanged: () => void }) {
  const [overrides, setOverrides] = useState<TranslationOverrideRecord[]>([]);
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(() => api.listTranslations().then(setOverrides).catch((e) => flash('err', (e as Error).message)), [api, flash]);
  useEffect(() => { load(); }, [load]);

  const overrideMap = useMemo(() => {
    const m = new Map<string, string>();
    overrides.forEach((o) => m.set(`${o.locale}:${o.translationKey}`, o.value));
    return m;
  }, [overrides]);

  const keys = useMemo(() => {
    const all = Object.keys(V2_BASE_DICT.en);
    if (!search.trim()) return all.slice(0, 24);
    const q = search.toLowerCase();
    return all.filter((k) => k.toLowerCase().includes(q) || V2_BASE_DICT.en[k].toLowerCase().includes(q));
  }, [search]);

  const saveKey = async (locale: 'en' | 'ne', key: string, fallback: string) => {
    const mapKey = `${locale}:${key}`;
    const value = drafts[mapKey] ?? overrideMap.get(mapKey) ?? fallback;
    try {
      await api.saveTranslation(locale, key, value);
      flash('ok', `Saved ${locale.toUpperCase()} override for "${key}".`);
      load();
      onDataChanged();
    } catch (e) {
      flash('err', (e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <SectionBanner
        title="Languages & Bilingual Translations"
        subtitle="Customize any English or नेपाली interface label used across Version 2.0."
        icon={Languages}
      />
      <div className={`${CARD_CLS} space-y-3`}>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter translation keys..."
          className={INPUT_CLS}
        />
        <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] text-xs">
          {keys.map((k) => {
            const enVal = drafts[`en:${k}`] ?? overrideMap.get(`en:${k}`) ?? V2_BASE_DICT.en[k];
            const neVal = drafts[`ne:${k}`] ?? overrideMap.get(`ne:${k}`) ?? V2_BASE_DICT.ne[k] ?? '';
            return (
              <div key={k} className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                <div className="lg:col-span-3 font-mono text-[11px] text-[#64748B] truncate">{k}</div>
                <div className="lg:col-span-4 flex gap-1.5">
                  <input
                    className={INPUT_CLS}
                    value={enVal}
                    onChange={(e) => setDrafts((d) => ({ ...d, [`en:${k}`]: e.target.value }))}
                  />
                  <button type="button" onClick={() => saveKey('en', k, enVal)} className="px-2.5 rounded-lg bg-[#081B32] text-white font-semibold shrink-0">EN</button>
                </div>
                <div className="lg:col-span-5 flex gap-1.5">
                  <input
                    className={INPUT_CLS}
                    value={neVal}
                    onChange={(e) => setDrafts((d) => ({ ...d, [`ne:${k}`]: e.target.value }))}
                  />
                  <button type="button" onClick={() => saveKey('ne', k, neVal)} className="px-2.5 rounded-lg bg-[#FF7000] text-white font-semibold shrink-0">NE</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
