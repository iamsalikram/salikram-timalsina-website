import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Monitor, RotateCcw, Save, Smartphone } from 'lucide-react';
import {
  DEFAULT_ADMIN_LOGIN_APPEARANCE,
  type AdminLoginAppearance,
} from '../../shared/adminAuth';
import { createAdminClient } from '../api';
import { createV2AdminClient } from '../v2Api';
import { VisualImageField } from './VisualImageField';
import {
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_LABEL_CLS,
  CmsCard,
  CmsPageHeader,
} from '../components/admin/CmsUi';

const FOCAL_OPTIONS = [
  { label: 'Center', value: '50% 50%' },
  { label: 'Upper Center (Peaks)', value: '50% 35%' },
  { label: 'Sky & Peaks', value: '50% 25%' },
  { label: 'Mid Horizon', value: '50% 42%' },
  { label: 'Lower Horizon', value: '50% 65%' },
  { label: 'Left Subject', value: '30% 45%' },
  { label: 'Right Subject', value: '70% 45%' },
];

export function AdminLoginAppearancePage({ previewDemo }: { previewDemo?: boolean }) {
  const [cfg, setCfg] = useState<AdminLoginAppearance>(DEFAULT_ADMIN_LOGIN_APPEARANCE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewLocale, setPreviewLocale] = useState<'en' | 'ne'>('en');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [stagedLoginAssets, setStagedLoginAssets] = useState<{
    logoUrl?: string;
    desktopBackgroundUrl?: string;
    mobileBackgroundUrl?: string;
  }>({});
  const [undoSnapshot, setUndoSnapshot] = useState<AdminLoginAppearance | null>(null);
  const imageApi = useMemo(() => createAdminClient({ previewDemo: Boolean(previewDemo), token: null }), [previewDemo]);
  const v2Api = useMemo(() => createV2AdminClient({ previewDemo: Boolean(previewDemo), token: null }), [previewDemo]);
  const flashImageMsg = useCallback((kind: 'err' | 'ok', text: string) => setNotice({ kind, text }), []);

  const reqHeaders = useCallback((): Record<string, string> => {
    return {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(previewDemo ? { 'x-preview-demo': '1' } : {}),
    };
  }, [previewDemo]);

  useEffect(() => {
    setLoading(true);
    fetch('/api/admin/login-appearance', {
      credentials: 'same-origin',
      headers: reqHeaders(),
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Failed to load login appearance.'))))
      .then((data: { appearance?: Partial<AdminLoginAppearance> }) => {
        if (data.appearance) {
          setCfg({ ...DEFAULT_ADMIN_LOGIN_APPEARANCE, ...data.appearance });
        }
      })
      .catch((e) => setNotice({ kind: 'err', text: (e as Error).message }))
      .finally(() => setLoading(false));
    v2Api
      .getSiteConfig()
      .then((res) => {
        const assets = res.draftConfig?.assets;
        if (!assets) return;
        setStagedLoginAssets({
          logoUrl: String(assets.loginLogoUrl || '').trim() || undefined,
          desktopBackgroundUrl: String(assets.loginBackgroundDesktopUrl || '').trim() || undefined,
          mobileBackgroundUrl: String(assets.loginBackgroundMobileUrl || '').trim() || undefined,
        });
      })
      .catch(() => {});
  }, [reqHeaders, v2Api]);

  const hasStagedLoginDiff = Boolean(
    (stagedLoginAssets.logoUrl && stagedLoginAssets.logoUrl !== cfg.logoUrl) ||
      (stagedLoginAssets.desktopBackgroundUrl && stagedLoginAssets.desktopBackgroundUrl !== cfg.desktopBackgroundUrl) ||
      (stagedLoginAssets.mobileBackgroundUrl && stagedLoginAssets.mobileBackgroundUrl !== cfg.mobileBackgroundUrl)
  );

  const persistAppearance = async (next: AdminLoginAppearance, successText: string) => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/login-appearance', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: reqHeaders(),
        body: JSON.stringify({ appearance: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Failed to save changes.');
      const saved = (json as { appearance?: AdminLoginAppearance }).appearance || next;
      setCfg(saved);
      setNotice({ kind: 'ok', text: successText });
      return true;
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleApplyStaged = async () => {
    const previous = { ...cfg };
    const next: AdminLoginAppearance = {
      ...cfg,
      ...(stagedLoginAssets.logoUrl ? { logoUrl: stagedLoginAssets.logoUrl } : {}),
      ...(stagedLoginAssets.desktopBackgroundUrl ? { desktopBackgroundUrl: stagedLoginAssets.desktopBackgroundUrl } : {}),
      ...(stagedLoginAssets.mobileBackgroundUrl ? { mobileBackgroundUrl: stagedLoginAssets.mobileBackgroundUrl } : {}),
    };
    const ok = await persistAppearance(next, 'Staged login portrait and backgrounds applied to the Administration Console sign-in page.');
    if (ok) setUndoSnapshot(previous);
  };

  const handleUndoApplied = async () => {
    if (!undoSnapshot) return;
    const ok = await persistAppearance(undoSnapshot, 'Reverted login appearance to the previous version.');
    if (ok) setUndoSnapshot(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/login-appearance', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: reqHeaders(),
        body: JSON.stringify({ appearance: cfg }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Failed to save changes.');
      if ((json as { appearance?: AdminLoginAppearance }).appearance) {
        setCfg((json as { appearance: AdminLoginAppearance }).appearance);
      }
      setNotice({ kind: 'ok', text: 'Admin login appearance saved.' });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/login-appearance/reset', {
        method: 'POST',
        credentials: 'same-origin',
        headers: reqHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error || 'Failed to restore defaults.');
      setCfg((json as { appearance?: AdminLoginAppearance }).appearance || DEFAULT_ADMIN_LOGIN_APPEARANCE);
      setNotice({
        kind: 'ok',
        text: 'Appearance defaults restored. Passwords, sessions, and authentication settings were not changed.',
      });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const displayName = previewLocale === 'ne' ? cfg.displayNameNe : cfg.displayName;
  const heading = previewLocale === 'ne' ? cfg.welcomeHeadingNe : cfg.welcomeHeading;
  const subtitle = previewLocale === 'ne' ? cfg.subtitleNe : cfg.subtitle;
  const quote = previewLocale === 'ne' ? cfg.quoteNe : cfg.quote;
  const overlayRgba = `rgba(8, 27, 50, ${Math.min(0.92, Math.max(0.15, cfg.overlayOpacity))})`;

  return (
    <div className="space-y-5 max-w-6xl">
      <CmsPageHeader
        title="Admin Login Appearance"
        subtitle="Customise the branded Administration Console sign-in experience without affecting passwords, sessions, or security settings."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleReset} disabled={saving || loading} className={CMS_BTN_SECONDARY}>
              <RotateCcw className="w-4 h-4" />
              <span>Restore Defaults</span>
            </button>
            <button type="button" onClick={handleSave} disabled={saving || loading} className={CMS_BTN_PRIMARY}>
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Appearance'}</span>
            </button>
          </div>
        }
      />

      {notice && (
        <div
          role={notice.kind === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded-lg border text-[14px] flex items-center gap-2 ${
            notice.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {(hasStagedLoginDiff || undoSnapshot) && (
        <CmsCard>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-[15px] font-semibold text-[#101828] dark:text-white">
                {hasStagedLoginDiff ? 'Staged Login Assets Ready' : 'Login Appearance Updated'}
              </h2>
              <p className="text-[13px] text-[#475467] dark:text-slate-300">
                {hasStagedLoginDiff
                  ? 'Imported portrait and desktop/mobile login backgrounds are staged safely in your draft. Review below and click Apply when ready.'
                  : 'You can undo the last applied login appearance to restore the previous portrait and backgrounds.'}
              </p>
              {hasStagedLoginDiff && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {stagedLoginAssets.logoUrl && (
                    <div className="flex items-center gap-1.5 text-[12px] text-[#475467] dark:text-slate-300">
                      <img src={stagedLoginAssets.logoUrl} alt="Staged login portrait" className="w-8 h-8 rounded-full object-cover object-top ring-1 ring-[#FF7000]/50" />
                      <span>Portrait</span>
                    </div>
                  )}
                  {stagedLoginAssets.desktopBackgroundUrl && (
                    <div className="flex items-center gap-1.5 text-[12px] text-[#475467] dark:text-slate-300">
                      <img src={stagedLoginAssets.desktopBackgroundUrl} alt="Staged desktop login background" className="w-14 h-8 rounded object-cover border border-[#D0D5DD]" />
                      <span>Desktop</span>
                    </div>
                  )}
                  {stagedLoginAssets.mobileBackgroundUrl && (
                    <div className="flex items-center gap-1.5 text-[12px] text-[#475467] dark:text-slate-300">
                      <img src={stagedLoginAssets.mobileBackgroundUrl} alt="Staged mobile login background" className="w-6 h-8 rounded object-cover border border-[#D0D5DD]" />
                      <span>Mobile</span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {undoSnapshot && (
                <button type="button" onClick={handleUndoApplied} disabled={saving} className={CMS_BTN_SECONDARY}>
                  <RotateCcw className="w-4 h-4" />
                  <span>Undo</span>
                </button>
              )}
              {hasStagedLoginDiff && (
                <button type="button" onClick={handleApplyStaged} disabled={saving} className={CMS_BTN_PRIMARY}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Apply Staged Login Appearance</span>
                </button>
              )}
            </div>
          </div>
        </CmsCard>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Live Preview Column */}
        <div className="lg:col-span-6 lg:sticky lg:top-20 space-y-3">
          <CmsCard>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#EAECF0] dark:border-[#1E3552]">
              <span className="text-[14px] font-semibold text-[#101828] dark:text-white">Live Preview</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewLocale(previewLocale === 'en' ? 'ne' : 'en')}
                  className="h-8 px-2.5 rounded border border-[#D0D5DD] text-[12px] font-medium"
                >
                  {previewLocale === 'en' ? 'EN' : 'नेपाली'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`h-8 px-2.5 rounded inline-flex items-center gap-1 text-[12px] font-medium ${
                    previewDevice === 'desktop' ? 'bg-[#081B32] text-white' : 'border border-[#D0D5DD] text-[#475467]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`h-8 px-2.5 rounded inline-flex items-center gap-1 text-[12px] font-medium ${
                    previewDevice === 'mobile' ? 'bg-[#081B32] text-white' : 'border border-[#D0D5DD] text-[#475467]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            {previewDevice === 'desktop' ? (
              <div className="rounded-lg overflow-hidden border border-[#D0D5DD] grid grid-cols-12 min-h-[290px] bg-white text-[#101828]">
                <div className="col-span-6 relative bg-[#081B32] text-white p-4 flex flex-col justify-between overflow-hidden">
                  {cfg.showBackground && cfg.desktopBackgroundUrl && (
                    <img
                      src={cfg.desktopBackgroundUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: cfg.backgroundFocalPoint }}
                    />
                  )}
                  <div
                    className="absolute inset-0"
                    style={{
                      background: cfg.showBackground
                        ? `linear-gradient(160deg, ${overlayRgba} 0%, rgba(8,27,50,0.9) 100%)`
                        : '#081B32',
                    }}
                  />
                  <div className="relative z-10 flex items-center gap-2">
                    {cfg.logoUrl && (
                      <img src={cfg.logoUrl} alt={displayName} className="w-6 h-6 rounded-full object-cover object-top ring-1 ring-[#FF7000]/50" />
                    )}
                    <span className="text-[11px] font-semibold truncate" style={{ fontFamily: 'Georgia, serif' }}>
                      {displayName}
                    </span>
                  </div>
                  <div className="relative z-10 space-y-1.5 my-auto">
                    <div className="w-6 h-0.5" style={{ backgroundColor: cfg.accentColor }} />
                    {quote && (
                      <p className="text-[11px] leading-snug line-clamp-3" style={{ fontFamily: 'Georgia, serif' }}>
                        “{quote}”
                      </p>
                    )}
                    {cfg.signatureUrl && (
                      <img src={cfg.signatureUrl} alt="" className="h-4 w-auto object-contain brightness-0 invert opacity-85" />
                    )}
                  </div>
                  {cfg.showClockDate && (
                    <div className="relative z-10 text-[10px] text-white/80 tabular-nums border-t border-white/15 pt-1.5">
                      10:24 AM · Tue, Dec 22
                    </div>
                  )}
                </div>
                <div className="col-span-6 p-4 flex flex-col justify-between bg-white">
                  <div className="flex justify-end text-[9px] text-[#475467]">
                    {cfg.showLanguageSelector ? 'EN | नेपाली' : ''}
                  </div>
                  <div className="space-y-2">
                    <div className="text-[13px] font-semibold text-[#081B32] leading-tight" style={{ fontFamily: 'Georgia, serif' }}>
                      {heading}
                    </div>
                    <div className="text-[9px] text-[#667085]">{subtitle}</div>
                    <div className="h-5 rounded border border-[#D0D5DD] bg-[#F9FAFB]" />
                    <div className="h-5 rounded border border-[#D0D5DD] bg-[#F9FAFB]" />
                    <div
                      className="h-5 rounded text-white text-[9px] font-semibold flex items-center justify-center"
                      style={{ backgroundColor: cfg.accentColor }}
                    >
                      Sign In
                    </div>
                  </div>
                  <div className="flex justify-between text-[8px] text-[#667085]">
                    <span>Private Console</span>
                    {cfg.showReturnLink && <span>← Return</span>}
                  </div>
                </div>
              </div>
            ) : (
              <div className="max-w-[240px] mx-auto rounded-lg overflow-hidden border border-[#D0D5DD] bg-white text-[#101828]">
                <div className="relative bg-[#081B32] text-white p-3 overflow-hidden">
                  {cfg.showBackground && (cfg.mobileBackgroundUrl || cfg.desktopBackgroundUrl) && (
                    <img
                      src={cfg.mobileBackgroundUrl || cfg.desktopBackgroundUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-cover"
                      style={{ objectPosition: cfg.backgroundFocalPoint }}
                    />
                  )}
                  <div className="absolute inset-0" style={{ background: overlayRgba }} />
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {cfg.logoUrl && <img src={cfg.logoUrl} alt={displayName} className="w-6 h-6 rounded-full object-cover object-top ring-1 ring-[#FF7000]/50" />}
                      <span className="text-[11px] font-semibold truncate">{displayName}</span>
                    </div>
                    {cfg.showLanguageSelector && <span className="text-[9px] border border-white/30 px-1 rounded">नेपाली</span>}
                  </div>
                  {cfg.showClockDate && (
                    <div className="relative z-10 mt-2 text-[9px] text-white/85">10:24 AM · Tue, Dec 22</div>
                  )}
                </div>
                <div className="p-3.5 space-y-2.5">
                  <div className="text-[13px] font-semibold text-[#081B32]" style={{ fontFamily: 'Georgia, serif' }}>
                    {heading}
                  </div>
                  <div className="text-[10px] text-[#667085]">{subtitle}</div>
                  <div className="h-6 rounded border border-[#D0D5DD] bg-[#F9FAFB]" />
                  <div className="h-6 rounded border border-[#D0D5DD] bg-[#F9FAFB]" />
                  <div
                    className="h-7 rounded text-white text-[10px] font-semibold flex items-center justify-center"
                    style={{ backgroundColor: cfg.accentColor }}
                  >
                    Sign In
                  </div>
                  {cfg.showReturnLink && (
                    <div className="text-[9px] text-[#667085] pt-1 text-center">← Return to website</div>
                  )}
                </div>
              </div>
            )}
          </CmsCard>
        </div>

        {/* Settings Column */}
        <div className="lg:col-span-6 space-y-4">
          <CmsCard>
            <div className="space-y-4">
              <h2 className="text-[15px] font-semibold text-[#101828] dark:text-white">Brand & Visuals</h2>
              <VisualImageField
                label="Login Logo"
                value={cfg.logoUrl}
                onChange={(v) => setCfg({ ...cfg, logoUrl: v })}
                recommendedDimensions="256 × 256 px"
                aspectRatio="1:1"
                api={imageApi}
                flash={flashImageMsg}
              />
              <VisualImageField
                label="Desktop Background"
                value={cfg.desktopBackgroundUrl}
                onChange={(v) => setCfg({ ...cfg, desktopBackgroundUrl: v })}
                recommendedDimensions="1920 × 1080 px"
                aspectRatio="16:9"
                api={imageApi}
                flash={flashImageMsg}
              />
              <VisualImageField
                label="Mobile Background"
                value={cfg.mobileBackgroundUrl}
                onChange={(v) => setCfg({ ...cfg, mobileBackgroundUrl: v })}
                recommendedDimensions="1080 × 1920 px"
                aspectRatio="9:16"
                api={imageApi}
                flash={flashImageMsg}
              />
              <VisualImageField
                label="Personal Signature (Optional)"
                value={cfg.signatureUrl}
                onChange={(v) => setCfg({ ...cfg, signatureUrl: v })}
                recommendedDimensions="600 × 180 px"
                aspectRatio="16:9"
                api={imageApi}
                flash={flashImageMsg}
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={CMS_LABEL_CLS}>Background Focal Point</label>
                  <select
                    value={cfg.backgroundFocalPoint}
                    onChange={(e) => setCfg({ ...cfg, backgroundFocalPoint: e.target.value })}
                    className={CMS_INPUT_CLS}
                  >
                    {FOCAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={CMS_LABEL_CLS}>Accent Colour</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={cfg.accentColor}
                      onChange={(e) => setCfg({ ...cfg, accentColor: e.target.value })}
                      className="w-10 h-9 rounded border border-[#D0D5DD] p-0.5 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={cfg.accentColor}
                      onChange={(e) => setCfg({ ...cfg, accentColor: e.target.value })}
                      className={CMS_INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className={CMS_LABEL_CLS}>
                  Background Overlay Darkness ({Math.round(cfg.overlayOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.15}
                  max={0.92}
                  step={0.02}
                  value={cfg.overlayOpacity}
                  onChange={(e) => setCfg({ ...cfg, overlayOpacity: Number(e.target.value) })}
                  className="w-full accent-[#FF7000]"
                />
              </div>
            </div>
          </CmsCard>

          <CmsCard>
            <div className="space-y-3">
              <h2 className="text-[15px] font-semibold text-[#101828] dark:text-white">Text Content (English & नेपाली)</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={CMS_LABEL_CLS}>Display Name (EN)</label>
                  <input
                    type="text"
                    value={cfg.displayName}
                    onChange={(e) => setCfg({ ...cfg, displayName: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={CMS_LABEL_CLS}>Display Name (नेपाली)</label>
                  <input
                    type="text"
                    value={cfg.displayNameNe}
                    onChange={(e) => setCfg({ ...cfg, displayNameNe: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={CMS_LABEL_CLS}>Welcome Heading (EN)</label>
                  <input
                    type="text"
                    value={cfg.welcomeHeading}
                    onChange={(e) => setCfg({ ...cfg, welcomeHeading: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={CMS_LABEL_CLS}>Welcome Heading (नेपाली)</label>
                  <input
                    type="text"
                    value={cfg.welcomeHeadingNe}
                    onChange={(e) => setCfg({ ...cfg, welcomeHeadingNe: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={CMS_LABEL_CLS}>Subtitle (EN)</label>
                  <input
                    type="text"
                    value={cfg.subtitle}
                    onChange={(e) => setCfg({ ...cfg, subtitle: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={CMS_LABEL_CLS}>Subtitle (नेपाली)</label>
                  <input
                    type="text"
                    value={cfg.subtitleNe}
                    onChange={(e) => setCfg({ ...cfg, subtitleNe: e.target.value })}
                    className={CMS_INPUT_CLS}
                  />
                </div>
              </div>
              <div>
                <label className={CMS_LABEL_CLS}>Personal Quotation (EN)</label>
                <input
                  type="text"
                  value={cfg.quote}
                  onChange={(e) => setCfg({ ...cfg, quote: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <div>
                <label className={CMS_LABEL_CLS}>Personal Quotation (नेपाली)</label>
                <input
                  type="text"
                  value={cfg.quoteNe}
                  onChange={(e) => setCfg({ ...cfg, quoteNe: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
            </div>
          </CmsCard>

          <CmsCard>
            <div className="space-y-2.5">
              <h2 className="text-[15px] font-semibold text-[#101828] dark:text-white">Visibility Toggles</h2>
              {(
                [
                  ['showLanguageSelector', 'Show English / नेपाली language selector'],
                  ['showClockDate', 'Show local device clock and date'],
                  ['showBackground', 'Show landscape background image'],
                  ['showReturnLink', 'Show “Return to website” link'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2.5 text-[14px] text-[#344054] dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg[key])}
                    onChange={(e) => setCfg({ ...cfg, [key]: e.target.checked })}
                    className="w-4 h-4 accent-[#081B32]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </CmsCard>
        </div>
      </div>
    </div>
  );
}
