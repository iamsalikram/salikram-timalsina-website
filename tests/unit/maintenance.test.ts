import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_SETTINGS } from '../../src/shared/defaults';
import {
  computeRetryAfterSeconds,
  evaluateMaintenanceState,
  extendMaintenanceEndTime,
  getDefaultMaintenanceConfig,
  kathmanduDateTimeToIso,
  validateScheduleWindow,
} from '../../src/shared/maintenance';

describe('Maintenance Schedule & Recovery Engine (Asia/Kathmandu +05:45)', () => {
  it('converts Asia/Kathmandu local date & time accurately to UTC ISO', () => {
    const iso = kathmanduDateTimeToIso('2026-12-16', '05:45');
    assert.equal(iso, '2026-12-16T00:00:00.000Z');
  });

  it('rejects end timestamp equal to or earlier than start timestamp', () => {
    const invalid = validateScheduleWindow('2026-12-16', '10:00', '2026-12-16', '09:55');
    assert.equal(invalid.valid, false);
    const valid = validateScheduleWindow('2026-12-16', '10:00', '2026-12-16', '10:30');
    assert.equal(valid.valid, true);
  });

  it('transitions Scheduled -> Active -> Completed automatically across schedule window', () => {
    const cfg = getDefaultMaintenanceConfig('info@salikramtimalsina.com.np');
    const scheduledSettings = {
      ...DEFAULT_SITE_SETTINGS,
      maintenanceMode: false,
      maintenance: {
        ...cfg,
        enabled: true,
        mode: 'scheduled' as const,
        status: 'Maintenance Scheduled' as const,
        startsAtIso: '2026-12-20T04:00:00.000Z',
        endsAtIso: '2026-12-20T05:00:00.000Z',
        autoRestore: true,
      },
    };

    const beforeWindow = evaluateMaintenanceState(scheduledSettings, Date.parse('2026-12-20T03:50:00.000Z'));
    assert.equal(beforeWindow.maintenanceMode, false);
    assert.equal(beforeWindow.config.status, 'Maintenance Scheduled');

    const duringWindow = evaluateMaintenanceState(scheduledSettings, Date.parse('2026-12-20T04:30:00.000Z'));
    assert.equal(duringWindow.maintenanceMode, true);
    assert.equal(duringWindow.config.enabled, true);
    assert.equal(duringWindow.config.status, 'Maintenance Active');

    const afterWindow = evaluateMaintenanceState(
      { ...scheduledSettings, maintenanceMode: duringWindow.maintenanceMode, maintenance: duringWindow.config },
      Date.parse('2026-12-20T05:05:00.000Z')
    );
    assert.equal(afterWindow.maintenanceMode, false);
    assert.equal(afterWindow.config.enabled, false);
    assert.equal(afterWindow.config.status, 'Maintenance Completed');
    assert.equal(afterWindow.changed, true);
  });

  it('extends end time and computes bounded Retry-After header seconds', () => {
    const cfg = {
      ...getDefaultMaintenanceConfig(),
      enabled: true,
      mode: 'immediate' as const,
      status: 'Maintenance Active' as const,
      endsAtIso: '2026-12-20T04:30:00.000Z',
    };
    const extended = extendMaintenanceEndTime(cfg, 30, Date.parse('2026-12-20T04:15:00.000Z'));
    assert.equal(extended.endsAtIso, '2026-12-20T05:00:00.000Z');

    const retry = computeRetryAfterSeconds(extended.endsAtIso, Date.parse('2026-12-20T04:45:00.000Z'));
    assert.equal(retry, 900);
    assert.equal(computeRetryAfterSeconds(null), 900);
  });
});
