import { useEffect, useState } from 'react';
import {
  formatBsDate,
  formatTimeInTimezone,
  getZonedDateParts,
  gregorianToBs,
  inferCityFromTimezone,
  toNepaliDigits,
  type BsDate,
} from '../../shared/bikramSambat';
import type { PublicWeatherResponse, V2ClockWeatherConfig } from '../../shared/v2Types';
import { fetchPublicWeather } from '../v2Api';

export interface DeviceClockSnapshot {
  now: Date;
  timeZone: string;
  locationLabel: string;
  timeText: string;
  timeNoSecText: string;
  gregorianText: string;
  bsDate: BsDate | null;
  bsText: string;
  weather: PublicWeatherResponse | null;
}

const GREG_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function useDeviceClock(
  config: V2ClockWeatherConfig,
  locale: 'en' | 'ne',
  useNepaliDigits: boolean
): DeviceClockSnapshot {
  const [now, setNow] = useState<Date>(() => new Date());
  const [weather, setWeather] = useState<PublicWeatherResponse | null>(null);

  useEffect(() => {
    const intervalMs = config.showSeconds ? 1000 : 15_000;
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [config.showSeconds]);

  useEffect(() => {
    if (!config.weatherEnabled) {
      setWeather(null);
      return;
    }
    let cancelled = false;
    fetchPublicWeather({
      lat: config.weatherLat,
      lon: config.weatherLon,
      city: config.weatherCity,
    })
      .then((res) => {
        if (!cancelled) setWeather(res.available ? res : null);
      })
      .catch(() => {
        if (!cancelled) setWeather(null);
      });
    return () => {
      cancelled = true;
    };
  }, [config.weatherEnabled, config.weatherLat, config.weatherLon, config.weatherCity]);

  const targetTz =
    config.mode === 'fixed' && config.fixedTimezone
      ? config.fixedTimezone
      : typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';

  const parts = getZonedDateParts(now, targetTz);
  const bsDate = gregorianToBs(parts.year, parts.month, parts.day);
  const locationLabel =
    config.mode === 'fixed' && config.fixedLocationLabel
      ? config.fixedLocationLabel
      : inferCityFromTimezone(targetTz);

  const timeText = formatTimeInTimezone(now, targetTz, {
    showSeconds: config.showSeconds,
    hourFormat: config.hourFormat,
    locale,
    nepaliDigits: useNepaliDigits,
  });

  const timeNoSecText = formatTimeInTimezone(now, targetTz, {
    showSeconds: false,
    hourFormat: config.hourFormat,
    locale,
    nepaliDigits: useNepaliDigits,
  });

  const gregBase = `${parts.day} ${GREG_MONTHS[parts.month - 1]} ${parts.year}`;
  const gregorianText = locale === 'ne' && useNepaliDigits ? toNepaliDigits(gregBase) : gregBase;
  const bsText = bsDate ? formatBsDate(bsDate, locale, useNepaliDigits) : '';

  return {
    now,
    timeZone: targetTz,
    locationLabel,
    timeText,
    timeNoSecText,
    gregorianText,
    bsDate,
    bsText,
    weather,
  };
}
