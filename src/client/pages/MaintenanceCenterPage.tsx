import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  RotateCcw,
  Save,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { MaintenanceConfig, SiteSettings } from '../../shared/types';
import {
  formatKathmanduDateTime,
  getDefaultMaintenanceConfig,
} from '../../shared/maintenance';
import type { createAdminClient } from '../api';
import { MaintenanceManagerCard } from '../components/MaintenanceManagerCard';
import { MaintenanceView } from '../components/MaintenanceView';
import { MediaPickerModal } from '../components/admin/MediaPickerModal';
import {
  CMS_BTN_DANGER,
  CMS_BTN_PRIMARY,
  CMS_BTN_SECONDARY,
  CMS_INPUT_CLS,
  CMS_TEXTAREA_CLS,
  CmsCard,
  CmsPageHeader,
  CmsToastBanner,
  ModuleTabs,
  StatusText,
} from '../components/admin/CmsUi';

type AdminClient = ReturnType<typeof createAdminClient>;

const MAINT_TABS = [
  { id: 'overview', label: 'Status Overview' },
  { id: 'mode', label: 'Full / Partial Scope' },
  { id: 'schedule', label: 'Schedule & Timing (NPT)' },
  { id: 'editor', label: 'Page Content & Branding' },
  { id: 'countdown', label: 'Countdown & Auto-Restore' },
  { id: 'preview', label: 'Live Preview' },
  { id: 'history', label: 'Activity History' },
  { id: 'recovery', label: 'Emergency Recovery' },
] as const;

const PARTIAL_ROUTE_OPTIONS = [
  { path: '/', label: 'Homepage (/)' },
  { path: '/articles', label: 'Articles Archive & Articles (/articles)' },
  { path: '/videos', label: 'Videos (/videos)' },
  { path: '/gallery', label: 'Photo Gallery (/gallery)' },
  { path: '/documents', label: 'Documents & Downloads (/documents)' },
  { path: '/about', label: 'About Page (/about)' },
  { path: '/contact', label: 'Contact Page (/contact)' },
];

export function MaintenanceCenterPage({
  client,
  activeTab,
  onTabChange,
  onSettingsSynced,
}: {
  client: AdminClient;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  onSettingsSynced?: () => void;
}) {
  const tab = MAINT_TABS.some((t) => t.id === activeTab) ? (activeTab as string) : 'overview';
  const setTab = (next: string) => onTabChange?.(next);

  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [mediaTarget, setMediaTarget] = useState<'customLogoUrl' | 'backgroundImageUrl' | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const s = await client.getSettings();
      setSettings(s);
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings().catch(() => {});
  }, []);

  if (loading || !settings) {
    return <div className="p-10 text-center text-xs text-slate-500">Loading Maintenance Centre...</div>;
  }

  const maint: MaintenanceConfig = {
    ...getDefaultMaintenanceConfig(settings.contactEmail || 'info@salikramtimalsina.com.np'),
    ...(settings.maintenance || {}),
    history: Array.isArray(settings.maintenance?.history) ? settings.maintenance.history : [],
  };

  const updateMaint = (patch: Partial<MaintenanceConfig>) => {
    setSettings((prev) =>
      prev
        ? {
            ...prev,
            maintenance: { ...maint, ...patch },
          }
        : prev
    );
  };

  const saveMaintConfig = async (message = 'Maintenance settings saved.') => {
    setBusy(true);
    try {
      const res = await client.saveMaintenanceConfig(maint);
      setSettings(res.settings);
      setToast({ type: 'ok', text: message });
      onSettingsSynced?.();
    } catch (e) {
      setToast({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const isActive = Boolean(settings.maintenanceMode || maint.status === 'Maintenance Active');

  return (
    <div className="space-y-4">
      <CmsPageHeader
        title="Website Maintenance Centre"
        subtitle="Manage full or route-scoped maintenance windows in Asia/Kathmandu timezone with HTTP 503 Retry-After and automatic restoration."
        meta={
          <span className="inline-flex items-center gap-2">
            <StatusText status={maint.status} />
            <span>· Scope: {maint.scope === 'partial' ? 'Partial Routes' : 'Full Public Website'}</span>
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isActive ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await client.disableMaintenance();
                    setSettings(res.settings);
                    setToast({ type: 'ok', text: 'Normal website restored immediately.' });
                    onSettingsSynced?.();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#027A48] hover:bg-[#05603A] text-white text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Normal Website</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await client.activateMaintenance(maint);
                    setSettings(res.settings);
                    setToast({ type: 'ok', text: 'Maintenance mode activated.' });
                    onSettingsSynced?.();
                  } finally {
                    setBusy(false);
                  }
                }}
                className={CMS_BTN_DANGER}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Activate Maintenance Now</span>
              </button>
            )}
            <button type="button" onClick={() => setTab('preview')} className={CMS_BTN_SECONDARY}>
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Page</span>
            </button>
          </div>
        }
      />

      <ModuleTabs
        activeTab={tab}
        onChange={setTab}
        tabs={MAINT_TABS.map((t) => ({
          id: t.id,
          label: t.label,
          count: t.id === 'history' ? maint.history.length : undefined,
        }))}
      />

      {toast && <CmsToastBanner msg={toast} onClose={() => setToast(null)} />}

      {/* Tab 1: Overview & Tab 3: Schedule (wraps existing full-featured MaintenanceManagerCard) */}
      {(tab === 'overview' || tab === 'schedule') && (
        <MaintenanceManagerCard
          settings={settings}
          setSettings={setSettings}
          client={client}
          onChanged={onSettingsSynced}
        />
      )}

      {/* Tab 2: Full vs Partial Scope */}
      {tab === 'mode' && (
        <CmsCard
          title="Maintenance Scope & Admin Protection"
          subtitle="Choose whether maintenance covers the entire public website or only specific public sections. Admin routes always stay online."
          actions={
            <button type="button" disabled={busy} onClick={() => saveMaintConfig('Scope saved.')} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Scope</span>
            </button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="p-3.5 rounded-xl border border-[#E4E7EC] dark:border-[#123661] flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="maint-scope"
                  checked={(maint.scope || 'full') === 'full'}
                  onChange={() => updateMaint({ scope: 'full' })}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold">Full Public Website Maintenance</div>
                  <p className="text-[#667085] mt-0.5">All public URLs display the maintenance screen with HTTP 503 status.</p>
                </div>
              </label>
              <label className="p-3.5 rounded-xl border border-[#E4E7EC] dark:border-[#123661] flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="maint-scope"
                  checked={maint.scope === 'partial'}
                  onChange={() => updateMaint({ scope: 'partial' })}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold">Partial Route-Scoped Maintenance</div>
                  <p className="text-[#667085] mt-0.5">Only selected public sections show maintenance; all other public pages stay live.</p>
                </div>
              </label>
            </div>

            {maint.scope === 'partial' && (
              <div className="space-y-2 p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03152D] border border-[#E4E7EC] dark:border-[#123661]">
                <div className="font-bold">Select Public Routes Placed Under Maintenance:</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {PARTIAL_ROUTE_OPTIONS.map((rt) => {
                    const checked = (maint.partialPaths || []).includes(rt.path);
                    return (
                      <label key={rt.path} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const curr = maint.partialPaths || [];
                            updateMaint({
                              partialPaths: e.target.checked
                                ? Array.from(new Set([...curr, rt.path]))
                                : curr.filter((x) => x !== rt.path),
                            });
                          }}
                        />
                        <span>{rt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#ECFDF3] dark:bg-emerald-950/50 border border-[#ABEFC6] dark:border-emerald-800 flex items-center gap-2.5 text-[#027A48] dark:text-emerald-200">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Protection Guaranteed: <strong>admin.salikramtimalsina.com.np</strong>, health probes, and preview bypasses can never be locked out by maintenance mode.
              </span>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Tab 4: Page Content & Visual Style */}
      {tab === 'editor' && (
        <CmsCard
          title="Maintenance Page Content, Template & Branding"
          actions={
            <button type="button" disabled={busy} onClick={() => saveMaintConfig('Maintenance appearance saved.')} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Appearance</span>
            </button>
          }
        >
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Template Theme</label>
              <select
                value={maint.templateStyle || 'professional'}
                onChange={(e) =>
                  updateMaint({
                    templateStyle: e.target.value as MaintenanceConfig['templateStyle'],
                  })
                }
                className={CMS_INPUT_CLS}
              >
                <option value="professional">Professional Navy</option>
                <option value="minimal">Clean Minimal</option>
                <option value="mountain">Himalayan Editorial</option>
                <option value="dark">Deep Slate Dark</option>
                <option value="custom">Custom Colors & Media</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Contact Email</label>
              <input
                type="email"
                value={maint.contactEmail}
                onChange={(e) => updateMaint({ contactEmail: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Heading</label>
              <input
                type="text"
                value={maint.heading}
                onChange={(e) => updateMaint({ heading: e.target.value })}
                className={CMS_INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Visitor Message</label>
              <textarea
                rows={3}
                value={maint.description}
                onChange={(e) => updateMaint({ description: e.target.value })}
                className={CMS_TEXTAREA_CLS}
              />
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block font-semibold mb-1">Custom Logo URL</label>
                <input
                  type="text"
                  value={maint.customLogoUrl}
                  onChange={(e) => updateMaint({ customLogoUrl: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <button type="button" onClick={() => setMediaTarget('customLogoUrl')} className={CMS_BTN_SECONDARY}>
                <ImageIcon className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block font-semibold mb-1">Background Image URL</label>
                <input
                  type="text"
                  value={maint.backgroundImageUrl}
                  onChange={(e) => updateMaint({ backgroundImageUrl: e.target.value })}
                  className={CMS_INPUT_CLS}
                />
              </div>
              <button type="button" onClick={() => setMediaTarget('backgroundImageUrl')} className={CMS_BTN_SECONDARY}>
                <ImageIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </CmsCard>
      )}

      {/* Tab 5: Countdown & Auto Restore */}
      {tab === 'countdown' && (
        <CmsCard
          title="Countdown Timer & Automatic Restoration"
          actions={
            <button type="button" disabled={busy} onClick={() => saveMaintConfig('Countdown settings saved.')} className={CMS_BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Settings</span>
            </button>
          }
        >
          <div className="space-y-3 text-xs max-w-xl">
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={maint.showCountdown}
                onChange={(e) => updateMaint({ showCountdown: e.target.checked })}
              />
              <span>Show live countdown timer to expected return time (Asia/Kathmandu)</span>
            </label>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={maint.autoRestore}
                onChange={(e) => updateMaint({ autoRestore: e.target.checked })}
              />
              <span>Automatically restore live website when scheduled ending time arrives (via Cloudflare Cron + request check)</span>
            </label>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={maint.showSocialLinks}
                onChange={(e) => updateMaint({ showSocialLinks: e.target.checked })}
              />
              <span>Display official social links on the maintenance screen</span>
            </label>
            <div>
              <label className="block font-semibold mb-1">Custom Return Text Override</label>
              <input
                type="text"
                value={maint.expectedReturnText}
                onChange={(e) => updateMaint({ expectedReturnText: e.target.value })}
                placeholder="Leave blank to auto-format from scheduled NPT end time"
                className={CMS_INPUT_CLS}
              />
            </div>
          </div>
        </CmsCard>
      )}

      {/* Tab 6: Live Preview */}
      {tab === 'preview' && (
        <CmsCard title="Full Maintenance Screen Preview">
          <div className="rounded-xl overflow-hidden border border-[#E4E7EC] dark:border-[#123661]">
            <MaintenanceView settings={settings} maintenanceOverride={maint} isInlinePreview />
          </div>
        </CmsCard>
      )}

      {/* Tab 7: History */}
      {tab === 'history' && (
        <CmsCard title="Maintenance Audit & Schedule History" noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] dark:bg-[#03152D] border-b border-[#E4E7EC] dark:border-[#123661]">
                <tr>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Window</th>
                  <th className="py-2.5 px-4">Recorded (NPT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-[#123661]">
                {maint.history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 px-4 font-semibold">{h.action}</td>
                    <td className="py-2.5 px-3"><StatusText status={h.status} /></td>
                    <td className="py-2.5 px-3">{h.actor}</td>
                    <td className="py-2.5 px-3 text-[11px]">{formatKathmanduDateTime(h.startsAt)} → {formatKathmanduDateTime(h.endsAt)}</td>
                    <td className="py-2.5 px-4 text-[11px]">{formatKathmanduDateTime(h.timestamp)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CmsCard>
      )}

      {/* Tab 8: Emergency Recovery */}
      {tab === 'recovery' && (
        <CmsCard title="Emergency Website Restoration">
          <div className="space-y-3 text-xs max-w-2xl">
            <p className="text-[#475467] dark:text-slate-300">
              Use this single-click emergency action to immediately turn off maintenance mode, cancel any pending maintenance window, and bring the entire public website back online without altering any content or database records.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await client.disableMaintenance();
                    setSettings(res.settings);
                    setToast({ type: 'ok', text: 'Emergency restore succeeded. Website is live.' });
                    onSettingsSynced?.();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#027A48] hover:bg-[#05603A] text-white font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Restore Normal Website Immediately</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await client.cancelMaintenance();
                    setSettings(res.settings);
                    setToast({ type: 'ok', text: 'Scheduled maintenance cancelled.' });
                    onSettingsSynced?.();
                  } finally {
                    setBusy(false);
                  }
                }}
                className={CMS_BTN_SECONDARY}
              >
                <Wrench className="w-4 h-4" />
                <span>Cancel Scheduled Window</span>
              </button>
            </div>
          </div>
        </CmsCard>
      )}

      <MediaPickerModal
        open={Boolean(mediaTarget)}
        title="Select Maintenance Media Asset"
        folder="branding"
        client={client}
        onClose={() => setMediaTarget(null)}
        onSelect={(asset) => {
          if (mediaTarget) updateMaint({ [mediaTarget]: asset.url });
        }}
      />
    </div>
  );
}
export default MaintenanceCenterPage;
