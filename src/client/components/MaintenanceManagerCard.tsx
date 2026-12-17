import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Eye,
  RotateCcw,
  Save,
  Wrench,
  X,
} from 'lucide-react';
import type { MaintenanceConfig, MaintenanceStatus, SiteSettings } from '../../shared/types';
import {
  formatKathmanduDateTime,
  getCurrentKathmanduDateAndTime,
  getDefaultMaintenanceConfig,
  validateScheduleWindow,
} from '../../shared/maintenance';
import type { createAdminClient } from '../api';
import { MaintenanceView } from './MaintenanceView';

type AdminApiClient = ReturnType<typeof createAdminClient>;

const INPUT_CLS =
  'w-full h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#155EEF]';
const TEXTAREA_CLS =
  'w-full px-3 py-2 rounded-lg border border-[#CBD5E1] dark:border-[#123661] bg-white dark:bg-[#03162D] text-xs text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#155EEF]';
const BTN_PRIMARY =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-xs font-semibold transition-colors disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] bg-white dark:bg-[#03162D] hover:bg-slate-50 dark:hover:bg-[#0A2547] text-xs font-semibold transition-colors disabled:opacity-50';

function statusBadgeCls(status: MaintenanceStatus): string {
  switch (status) {
    case 'Maintenance Active':
      return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700';
    case 'Maintenance Scheduled':
      return 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/70 dark:text-sky-200 dark:border-sky-700';
    case 'Maintenance Completed':
      return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700';
    case 'Maintenance Cancelled':
      return 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
    default:
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800';
  }
}

export function MaintenanceManagerCard({
  settings,
  setSettings,
  client,
  onChanged,
}: {
  settings: SiteSettings;
  setSettings: React.Dispatch<React.SetStateAction<SiteSettings | null>>;
  client: AdminApiClient;
  onChanged?: () => Promise<void> | void;
}) {
  const defaultMaint = getDefaultMaintenanceConfig(settings.contactEmail || 'info@salikramtimalsina.com.np');
  const maint: MaintenanceConfig = {
    ...defaultMaint,
    ...(settings.maintenance || {}),
    history: Array.isArray(settings.maintenance?.history) ? settings.maintenance.history : [],
  };

  const [busy, setBusy] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'activate' | 'schedule' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const updateMaint = (patch: Partial<MaintenanceConfig>) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const cur = {
        ...getDefaultMaintenanceConfig(prev.contactEmail || 'info@salikramtimalsina.com.np'),
        ...(prev.maintenance || {}),
      };
      return {
        ...prev,
        maintenance: {
          ...cur,
          ...patch,
        },
      };
    });
  };

  const applyServerResponse = async (res: { settings: SiteSettings }, message: string) => {
    setSettings(res.settings);
    setConfirmMode(null);
    setFeedback({ type: 'ok', text: message });
    await onChanged?.();
  };

  const handleSaveConfig = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await client.saveMaintenanceConfig(maint);
      await applyServerResponse(res, 'Maintenance appearance & configuration saved.');
    } catch (e) {
      setFeedback({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestActivate = () => {
    setFeedback(null);
    if (maint.endDate && maint.endTime) {
      const nowNpt = getCurrentKathmanduDateAndTime(0);
      const check = validateScheduleWindow(nowNpt.date, nowNpt.time, maint.endDate, maint.endTime);
      if (check.valid === false) {
        setFeedback({ type: 'err', text: 'If an ending date/time is set for immediate maintenance, it must be later than the current Asia/Kathmandu time.' });
        return;
      }
    }
    setConfirmMode('activate');
  };

  const handleConfirmActivate = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await client.activateMaintenance(maint);
      await applyServerResponse(res, 'Maintenance Mode activated immediately. Authorized admin tools remain accessible.');
    } catch (e) {
      setFeedback({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSchedule = () => {
    setFeedback(null);
    const check = validateScheduleWindow(maint.startDate, maint.startTime, maint.endDate, maint.endTime);
    if (check.valid === false) {
      setFeedback({ type: 'err', text: check.error });
      return;
    }
    setConfirmMode('schedule');
  };

  const handleConfirmSchedule = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await client.scheduleMaintenance(maint);
      await applyServerResponse(
        res,
        res.maintenanceMode
          ? 'Scheduled maintenance window is active now and will auto-restore at the ending time.'
          : `Maintenance scheduled (${maint.startDate} ${maint.startTime} → ${maint.endDate} ${maint.endTime} NPT).`
      );
    } catch (e) {
      setFeedback({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelScheduled = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await client.cancelMaintenance();
      await applyServerResponse(res, 'Scheduled maintenance cancelled. Website remains Online.');
    } catch (e) {
      setFeedback({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleEndImmediately = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await client.disableMaintenance();
      await applyServerResponse(res, 'Maintenance ended and original published website restored.');
    } catch (e) {
      setFeedback({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async (minutes: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await client.extendMaintenance(minutes);
      await applyServerResponse(res, `Maintenance window extended by +${minutes} minutes (Asia/Kathmandu).`);
    } catch (e) {
      setFeedback({ type: 'err', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const isActive = Boolean(settings.maintenanceMode || maint.status === 'Maintenance Active');
  const isScheduled = maint.status === 'Maintenance Scheduled';

  const scheduleCheck =
    maint.startDate && maint.startTime && maint.endDate && maint.endTime
      ? validateScheduleWindow(maint.startDate, maint.startTime, maint.endDate, maint.endTime)
      : null;

  return (
    <>
      <div className="bg-white dark:bg-[#041F3E] border border-[#E2E8F0] dark:border-[#123661] rounded-xl shadow-[0_2px_8px_rgba(15,23,42,0.03)] overflow-hidden">
        {/* Card Header */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#0A2547] text-[#155EEF] flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-bold text-sm text-[#0F172A] dark:text-white">
                  Maintenance Mode Management
                </h2>
                <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${statusBadgeCls(maint.status)}`}>
                  {maint.status}
                </span>
              </div>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                Schedule or trigger maintenance in Asia/Kathmandu timezone with automatic website restoration
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setPreviewOpen(true)} className={BTN_SECONDARY}>
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Maintenance Page</span>
            </button>
            <button type="button" disabled={busy} onClick={handleSaveConfig} className={BTN_PRIMARY}>
              <Save className="w-3.5 h-3.5" />
              <span>Save Maintenance Config</span>
            </button>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {feedback && (
            <div
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                  : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800'
              }`}
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Enable / Disable & Action Controls */}
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#03162D] border border-[#E2E8F0] dark:border-[#123661] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.checked) {
                      handleRequestActivate();
                    } else {
                      handleEndImmediately();
                    }
                  }}
                />
                <span>Enable Maintenance Mode Immediately</span>
              </label>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Current Public State:{' '}
                <strong className={isActive ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-300'}>
                  {isActive ? 'Website Under Maintenance' : 'Website Online'}
                </strong>
                {maint.endsAtIso && (isActive || isScheduled) && (
                  <span className="ml-2">· Ends {formatKathmanduDateTime(maint.endsAtIso)}</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isActive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRequestActivate}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Activate Immediately</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleRequestSchedule}
                className={BTN_PRIMARY}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule Maintenance</span>
              </button>

              {isScheduled && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCancelScheduled}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Scheduled Maintenance</span>
                </button>
              )}

              {isActive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleEndImmediately}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>End Maintenance Immediately</span>
                </button>
              )}

              {(isActive || isScheduled) && (
                <div className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] dark:border-[#1E497A] bg-white dark:bg-[#03162D] p-0.5">
                  <span className="px-2 text-[11px] font-semibold text-slate-500 dark:text-slate-300">Extend:</span>
                  {[15, 30, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={busy}
                      onClick={() => handleExtend(m)}
                      className="h-7 px-2 rounded text-[11px] font-semibold text-[#155EEF] dark:text-[#38BDF8] hover:bg-blue-50 dark:hover:bg-[#0A2547] transition-colors disabled:opacity-50"
                    >
                      +{m === 60 ? '1h' : `${m}m`}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Inline Confirmation Banner before Activating or Scheduling */}
          {confirmMode && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5 text-amber-950 dark:text-amber-100">
                <div className="font-bold">
                  {confirmMode === 'activate'
                    ? 'Confirm Immediate Maintenance Activation'
                    : 'Confirm Scheduled Maintenance Window'}
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-200">
                  {confirmMode === 'activate'
                    ? 'Public visitors will immediately see the maintenance screen. The Admin Console and all published CMS records stay safe.'
                    : `Maintenance will run from ${maint.startDate} ${maint.startTime} to ${maint.endDate} ${maint.endTime} (Asia/Kathmandu) and ${
                        maint.autoRestore ? 'automatically restore when ended.' : 'remain active until ended manually.'
                      }`}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={confirmMode === 'activate' ? handleConfirmActivate : handleConfirmSchedule}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#155EEF] hover:bg-[#0F4CD6] text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{confirmMode === 'activate' ? 'Confirm Activate' : 'Confirm Schedule'}</span>
                </button>
                <button type="button" onClick={() => setConfirmMode(null)} className={BTN_SECONDARY}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Schedule Window (Asia/Kathmandu) */}
          <div className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#123661] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Clock className="w-3.5 h-3.5 text-[#155EEF]" />
                <span>Maintenance Schedule Window (Asia/Kathmandu · UTC+05:45)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const s = getCurrentKathmanduDateAndTime(5);
                  const e = getCurrentKathmanduDateAndTime(35);
                  updateMaint({
                    startDate: s.date,
                    startTime: s.time,
                    endDate: e.date,
                    endTime: e.time,
                  });
                }}
                className="text-[11px] font-semibold text-[#155EEF] hover:underline"
              >
                Fill Current NPT (+5m → +35m)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="maint-start-date" className="block text-[11px] font-semibold mb-1">
                  Start Date (NPT)
                </label>
                <input
                  id="maint-start-date"
                  type="date"
                  value={maint.startDate}
                  onChange={(e) => updateMaint({ startDate: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="maint-start-time" className="block text-[11px] font-semibold mb-1">
                  Start Time (NPT)
                </label>
                <input
                  id="maint-start-time"
                  type="time"
                  value={maint.startTime}
                  onChange={(e) => updateMaint({ startTime: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="maint-end-date" className="block text-[11px] font-semibold mb-1">
                  End Date (NPT)
                </label>
                <input
                  id="maint-end-date"
                  type="date"
                  value={maint.endDate}
                  onChange={(e) => updateMaint({ endDate: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="maint-end-time" className="block text-[11px] font-semibold mb-1">
                  End Time (NPT)
                </label>
                <input
                  id="maint-end-time"
                  type="time"
                  value={maint.endTime}
                  onChange={(e) => updateMaint({ endTime: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            {scheduleCheck && scheduleCheck.valid === false && (
              <div className="text-[11px] font-medium text-red-600 dark:text-red-400">
                {scheduleCheck.error}
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={maint.autoRestore}
                onChange={(e) => updateMaint({ autoRestore: e.target.checked })}
              />
              <span>Automatic Restoration (automatically restore original website when ending date &amp; time arrive)</span>
            </label>
          </div>

          {/* Maintenance Page Content & Appearance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="maint-heading" className="block text-[11px] font-semibold mb-1">
                Maintenance Heading
              </label>
              <input
                id="maint-heading"
                value={maint.heading}
                onChange={(e) => updateMaint({ heading: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="maint-desc" className="block text-[11px] font-semibold mb-1">
                Maintenance Description
              </label>
              <textarea
                id="maint-desc"
                rows={3}
                value={maint.description}
                onChange={(e) => updateMaint({ description: e.target.value })}
                className={TEXTAREA_CLS}
              />
            </div>

            <div>
              <label htmlFor="maint-logo" className="block text-[11px] font-semibold mb-1">
                Custom Logo URL (leave empty for default ST monogram)
              </label>
              <input
                id="maint-logo"
                value={maint.customLogoUrl}
                onChange={(e) => updateMaint({ customLogoUrl: e.target.value })}
                placeholder="/assets/extracted/... or https://..."
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="maint-bg-img" className="block text-[11px] font-semibold mb-1">
                Background Image URL (optional)
              </label>
              <input
                id="maint-bg-img"
                value={maint.backgroundImageUrl}
                onChange={(e) => updateMaint({ backgroundImageUrl: e.target.value })}
                placeholder="https://... or /assets/..."
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="maint-bg-color" className="block text-[11px] font-semibold mb-1">
                Background Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="maint-bg-color"
                  type="color"
                  value={maint.backgroundColor || '#012040'}
                  onChange={(e) => updateMaint({ backgroundColor: e.target.value })}
                  className="h-9 w-12 rounded-lg border border-[#CBD5E1] cursor-pointer"
                />
                <input
                  value={maint.backgroundColor}
                  onChange={(e) => updateMaint({ backgroundColor: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="maint-return" className="block text-[11px] font-semibold mb-1">
                Expected Return Time Label
              </label>
              <input
                id="maint-return"
                value={maint.expectedReturnText}
                onChange={(e) => updateMaint({ expectedReturnText: e.target.value })}
                placeholder="Auto-formatted from End Time if left blank"
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label htmlFor="maint-email" className="block text-[11px] font-semibold mb-1">
                Contact Email
              </label>
              <input
                id="maint-email"
                type="email"
                value={maint.contactEmail}
                onChange={(e) => updateMaint({ contactEmail: e.target.value })}
                className={INPUT_CLS}
              />
            </div>

            <div className="flex flex-col justify-center gap-2 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={maint.showCountdown}
                  onChange={(e) => updateMaint({ showCountdown: e.target.checked })}
                />
                <span>Show Countdown Timer</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={maint.showSocialLinks}
                  onChange={(e) => updateMaint({ showSocialLinks: e.target.checked })}
                />
                <span>Show Social Media Links</span>
              </label>
            </div>
          </div>

          {/* Maintenance History Table */}
          <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#123661] space-y-2">
            <div className="text-xs font-bold">Maintenance Activity History</div>
            {maint.history.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">
                No maintenance windows or status transitions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10.5px] text-slate-400 border-b border-[#E2E8F0] dark:border-[#123661]">
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Administrator</th>
                      <th className="py-2 pr-3">Start Time</th>
                      <th className="py-2 pr-3">End Time</th>
                      <th className="py-2">Recorded</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#0F2F57]">
                    {maint.history.slice(0, 15).map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 pr-3 font-medium">
                          <div>{h.action}</div>
                          {h.note && <div className="text-[10.5px] text-slate-400">{h.note}</div>}
                        </td>
                        <td className="py-2 pr-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${statusBadgeCls(h.status)}`}>
                            {h.status}
                          </span>
                        </td>
                        <td className="py-2 pr-3">{h.actor}</td>
                        <td className="py-2 pr-3 tabular-nums text-[11px] text-slate-500">
                          {formatKathmanduDateTime(h.startsAt)}
                        </td>
                        <td className="py-2 pr-3 tabular-nums text-[11px] text-slate-500">
                          {formatKathmanduDateTime(h.endsAt)}
                        </td>
                        <td className="py-2 tabular-nums text-[11px] text-slate-400">
                          {formatKathmanduDateTime(h.timestamp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Maintenance Page Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex flex-col">
          <div className="bg-[#01132C] text-white px-4 py-2.5 flex items-center justify-between text-xs border-b border-white/15">
            <span className="font-semibold">Maintenance Page Live Preview (Current Draft Values)</span>
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="px-3 py-1 rounded bg-[#155EEF] hover:bg-[#0F4CD6] text-white font-semibold"
            >
              Close Preview
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <MaintenanceView settings={settings} maintenanceOverride={maint} isInlinePreview={true} />
          </div>
        </div>
      )}
    </>
  );
}
