import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translateV2, type V2Locale } from '../../shared/v2I18nDict';

interface V2I18nContextValue {
  locale: V2Locale;
  setLocale: (loc: V2Locale) => void;
  toggleLocale: () => void;
  t: (key: string) => string;
}

const V2I18nContext = createContext<V2I18nContextValue>({
  locale: 'en',
  setLocale: () => {},
  toggleLocale: () => {},
  t: (k) => translateV2(k, 'en'),
});

export function V2I18nProvider({
  defaultLocale = 'en',
  overrides,
  children,
}: {
  defaultLocale?: V2Locale;
  overrides?: Record<V2Locale, Record<string, string>>;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<V2Locale>(() => {
    if (typeof window === 'undefined') return defaultLocale;
    try {
      const saved = window.localStorage.getItem('st_v2_locale');
      return saved === 'ne' || saved === 'en' ? saved : defaultLocale;
    } catch {
      return defaultLocale;
    }
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: V2Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem('st_v2_locale', next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'ne' : 'en');
  }, [locale, setLocale]);

  const t = useCallback((key: string) => translateV2(key, locale, overrides), [locale, overrides]);

  return (
    <V2I18nContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </V2I18nContext.Provider>
  );
}

export function useV2I18n() {
  return useContext(V2I18nContext);
}
