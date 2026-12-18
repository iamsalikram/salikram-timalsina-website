import type { MaintenanceConfig, MaintenanceStatus, SiteSettings } from './types';

export const NEPAL_TZ = 'Asia/Kathmandu';
export const NEPAL_UTC_OFFSET = '+05:45';

export function getDefaultMaintenanceConfig(contactEmail = 'info@salikramtimalsina.com.np'): MaintenanceConfig {
  return {
    enabled: false,
    mode: 'off',
    scope: 'full',
    partialPaths: [],
    templateStyle: 'professional',
    status: 'Online',
    startDate: '',
    startTime: '',
    endDate: '',
    endTime: '',
    startsAtIso: null,
    endsAtIso: null,
    autoRestore: true,
    heading: 'Scheduled Maintenance in Progress',
    description:
      'salikramtimalsina.com.np is currently undergoing scheduled maintenance and improvements. All published articles, videos, and resources remain safe and will return shortly.',
    customLogoUrl: '',
    backgroundColor: '#012040',
    backgroundImageUrl: '',
    showCountdown: true,
    expectedReturnText: '',
    contactEmail,
    showSocialLinks: true,
    lastCompletedAt: null,
    history: [],
  };
}

/**
 * Convert a date (YYYY-MM-DD) and time (HH:mm) in Asia/Kathmandu (+05:45) to an ISO-8601 string.
 * Nepal Standard Time is fixed at UTC+05:45 year-round with no DST.
 */
export function kathmanduDateTimeToIso(dateStr: string, timeStr: string): string | null {
  const d = (dateStr || '').trim();
  const t = (timeStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}(:\d{2})?$/.test(t)) {
    return null;
  }
  const normalizedTime = t.length === 5 ? `${t}:00` : t;
  const iso = `${d}T${normalizedTime}${NEPAL_UTC_OFFSET}`;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function formatKathmanduDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return (
    new Intl.DateTimeFormat('en-US', {
      timeZone: NEPAL_TZ,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms)) + ' NPT'
  );
}

export function getCurrentKathmanduDateAndTime(offsetMinutes = 0): { date: string; time: string } {
  const target = new Date(Date.now() + offsetMinutes * 60_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: NEPAL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(target);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute')}`,
  };
}

export function validateScheduleWindow(
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string
): { valid: true; startsAtIso: string; endsAtIso: string } | { valid: false; error: string } {
  const startsAtIso = kathmanduDateTimeToIso(startDate, startTime);
  if (!startsAtIso) {
    return { valid: false, error: 'Please provide a valid maintenance start date and start time (Asia/Kathmandu).' };
  }
  const endsAtIso = kathmanduDateTimeToIso(endDate, endTime);
  if (!endsAtIso) {
    return { valid: false, error: 'Please provide a valid maintenance end date and end time (Asia/Kathmandu).' };
  }
  if (Date.parse(endsAtIso) <= Date.parse(startsAtIso)) {
    return { valid: false, error: 'Ending date and time must be strictly later than starting date and time.' };
  }
  return { valid: true, startsAtIso, endsAtIso };
}

export interface EvaluatedMaintenanceResult {
  changed: boolean;
  maintenanceMode: boolean;
  status: MaintenanceStatus;
  config: MaintenanceConfig;
  transitionNote?: string;
}

/**
 * Pure deterministic evaluator using server timestamp (nowMs).
 * Handles automatic activation of scheduled maintenance, automatic restoration when end time arrives,
 * and ensures status stays consistent across server restarts.
 */
export function evaluateMaintenanceState(
  settings: SiteSettings,
  nowMs: number = Date.now()
): EvaluatedMaintenanceResult {
  const base = getDefaultMaintenanceConfig(settings.contactEmail || 'info@salikramtimalsina.com.np');
  const raw: MaintenanceConfig = {
    ...base,
    ...(settings.maintenance || {}),
    history: Array.isArray(settings.maintenance?.history) ? [...settings.maintenance.history] : [],
  };

  // Backwards compatibility if bare boolean maintenanceMode was toggled without config
  if (settings.maintenanceMode && !raw.enabled && raw.mode === 'off') {
    raw.enabled = true;
    raw.mode = 'immediate';
    raw.status = 'Maintenance Active';
    raw.startsAtIso = raw.startsAtIso || new Date(nowMs).toISOString();
  }

  let changed = false;
  let transitionNote: string | undefined;
  let maintenanceMode = false;
  let nextStatus: MaintenanceStatus = raw.status || 'Online';

  if (raw.enabled && raw.mode === 'immediate') {
    const endMs = raw.endsAtIso ? Date.parse(raw.endsAtIso) : NaN;
    if (raw.autoRestore && !Number.isNaN(endMs) && nowMs >= endMs) {
      // Auto-restore after scheduled end time
      nextStatus = 'Maintenance Completed';
      raw.enabled = false;
      raw.mode = 'off';
      raw.status = 'Maintenance Completed';
      raw.lastCompletedAt = new Date(nowMs).toISOString();
      raw.history.unshift({
        id: `mhist-${nowMs}`,
        action: 'Automatic restoration completed',
        status: 'Maintenance Completed',
        actor: 'System Scheduler',
        startsAt: raw.startsAtIso,
        endsAt: raw.endsAtIso,
        timestamp: new Date(nowMs).toISOString(),
        note: 'Website automatically restored at scheduled ending time.',
      });
      raw.history = raw.history.slice(0, 50);
      maintenanceMode = false;
      changed = true;
      transitionNote = 'Automatic maintenance restoration completed';
    } else {
      nextStatus = 'Maintenance Active';
      maintenanceMode = true;
      if (raw.status !== 'Maintenance Active') {
        raw.status = 'Maintenance Active';
        changed = true;
      }
    }
  } else if (raw.enabled && raw.mode === 'scheduled') {
    const startMs = raw.startsAtIso ? Date.parse(raw.startsAtIso) : NaN;
    const endMs = raw.endsAtIso ? Date.parse(raw.endsAtIso) : NaN;

    if (!Number.isNaN(endMs) && raw.autoRestore && nowMs >= endMs) {
      nextStatus = 'Maintenance Completed';
      raw.enabled = false;
      raw.mode = 'off';
      raw.status = 'Maintenance Completed';
      raw.lastCompletedAt = new Date(nowMs).toISOString();
      raw.history.unshift({
        id: `mhist-${nowMs}`,
        action: 'Automatic restoration completed',
        status: 'Maintenance Completed',
        actor: 'System Scheduler',
        startsAt: raw.startsAtIso,
        endsAt: raw.endsAtIso,
        timestamp: new Date(nowMs).toISOString(),
        note: 'Scheduled maintenance ended and website was automatically restored.',
      });
      raw.history = raw.history.slice(0, 50);
      maintenanceMode = false;
      changed = true;
      transitionNote = 'Scheduled maintenance automatically completed and restored';
    } else if (!Number.isNaN(startMs) && nowMs >= startMs && (Number.isNaN(endMs) || nowMs < endMs)) {
      nextStatus = 'Maintenance Active';
      maintenanceMode = true;
      if (raw.status !== 'Maintenance Active') {
        raw.status = 'Maintenance Active';
        raw.history.unshift({
          id: `mhist-${nowMs}`,
          action: 'Scheduled maintenance started automatically',
          status: 'Maintenance Active',
          actor: 'System Scheduler',
          startsAt: raw.startsAtIso,
          endsAt: raw.endsAtIso,
          timestamp: new Date(nowMs).toISOString(),
          note: 'Server reached scheduled start time (Asia/Kathmandu).',
        });
        raw.history = raw.history.slice(0, 50);
        changed = true;
        transitionNote = 'Scheduled maintenance automatically activated';
      }
    } else if (!Number.isNaN(startMs) && nowMs < startMs) {
      nextStatus = 'Maintenance Scheduled';
      maintenanceMode = false;
      if (raw.status !== 'Maintenance Scheduled') {
        raw.status = 'Maintenance Scheduled';
        changed = true;
      }
    } else {
      // Invalid or disabled schedule without autoRestore after end
      nextStatus = raw.status === 'Maintenance Active' ? 'Maintenance Active' : 'Online';
      maintenanceMode = nextStatus === 'Maintenance Active';
    }
  } else {
    // Not enabled
    maintenanceMode = false;
    if (
      raw.status !== 'Online' &&
      raw.status !== 'Maintenance Completed' &&
      raw.status !== 'Maintenance Cancelled'
    ) {
      raw.status = 'Online';
      changed = true;
    }
    nextStatus = raw.status || 'Online';
  }

  if (settings.maintenanceMode !== maintenanceMode) {
    changed = true;
  }

  return {
    changed,
    maintenanceMode,
    status: nextStatus,
    config: raw,
    transitionNote,
  };
}

export function isoToKathmanduDateAndTime(iso: string): { date: string; time: string } {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return getCurrentKathmanduDateAndTime(0);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: NEPAL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute')}`,
  };
}

export function extendMaintenanceEndTime(
  currentConfig: MaintenanceConfig,
  extraMinutes: number,
  nowMs: number = Date.now()
): { endsAtIso: string; endDate: string; endTime: string } {
  const baseMs = currentConfig.endsAtIso ? Math.max(nowMs, Date.parse(currentConfig.endsAtIso) || nowMs) : nowMs;
  const nextIso = new Date(baseMs + Math.max(1, extraMinutes) * 60_000).toISOString();
  const formatted = isoToKathmanduDateAndTime(nextIso);
  return {
    endsAtIso: nextIso,
    endDate: formatted.date,
    endTime: formatted.time,
  };
}

export function computeRetryAfterSeconds(endsAtIso: string | null | undefined, nowMs: number = Date.now()): number {
  if (!endsAtIso) return 900;
  const endMs = Date.parse(endsAtIso);
  if (Number.isNaN(endMs) || endMs <= nowMs) return 300;
  return Math.max(60, Math.min(86400, Math.ceil((endMs - nowMs) / 1000)));
}

export function isAnnouncementVisibleNow(
  ann: { active: boolean; startsAt?: string | null; endsAt?: string | null },
  nowMs: number = Date.now()
): boolean {
  if (!ann.active) return false;
  if (ann.startsAt) {
    const startMs = Date.parse(ann.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (ann.endsAt) {
    const endMs = Date.parse(ann.endsAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function evaluateMaintenanceForPath(
  settings: SiteSettings,
  pathname: string,
  nowMs: number = Date.now()
): { activeForPath: boolean; evaluated: EvaluatedMaintenanceResult } {
  const evaluated = evaluateMaintenanceState(settings, nowMs);
  if (!evaluated.maintenanceMode) {
    return { activeForPath: false, evaluated };
  }

  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  // Administration Console, preview bypasses, and health endpoints are NEVER blocked
  if (
    cleanPath === '/admin' ||
    cleanPath.startsWith('/admin/') ||
    cleanPath.startsWith('/__preview') ||
    cleanPath.startsWith('/api/admin/') ||
    cleanPath === '/api/health' ||
    cleanPath.startsWith('/api/public/maintenance-status')
  ) {
    return { activeForPath: false, evaluated };
  }

  const scope = evaluated.config.scope || 'full';
  if (scope !== 'partial') {
    return { activeForPath: true, evaluated };
  }

  const targets = Array.isArray(evaluated.config.partialPaths) ? evaluated.config.partialPaths : [];
  if (targets.length === 0) {
    return { activeForPath: false, evaluated };
  }

  const matched = targets.some((pattern) => {
    const p = (pattern || '').trim().replace(/\/+$/, '') || '/';
    if (p === '/') return cleanPath === '/';
    return cleanPath === p || cleanPath.startsWith(`${p}/`);
  });
  return { activeForPath: matched, evaluated };
}
