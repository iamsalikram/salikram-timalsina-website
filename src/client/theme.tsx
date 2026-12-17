import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ThemeChoice } from '../shared/types';

interface ThemeContextValue {
  choice: ThemeChoice;
  resolved: 'light' | 'dark';
  setChoice: (c: ThemeChoice) => void;
  toggleLightDark: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  choice: 'site-default',
  resolved: 'light',
  setChoice: () => {},
  toggleLightDark: () => {},
});

export function ThemeProvider({
  siteDefault = 'light',
  children,
}: {
  siteDefault?: 'light' | 'dark' | 'system';
  children: React.ReactNode;
}) {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => {
    try {
      const saved = localStorage.getItem('st_theme_preference') as ThemeChoice | null;
      return saved || 'site-default';
    } catch {
      return 'site-default';
    }
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const effectiveMode: 'light' | 'dark' = (() => {
    const base = choice === 'site-default' ? siteDefault : choice;
    if (base === 'system') return systemDark ? 'dark' : 'light';
    return base === 'dark' ? 'dark' : 'light';
  })();

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [effectiveMode]);

  const setChoice = useCallback((c: ThemeChoice) => {
    setChoiceState(c);
    try {
      localStorage.setItem('st_theme_preference', c);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLightDark = useCallback(() => {
    setChoice(effectiveMode === 'dark' ? 'light' : 'dark');
  }, [effectiveMode, setChoice]);

  return (
    <ThemeContext.Provider value={{ choice, resolved: effectiveMode, setChoice, toggleLightDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
