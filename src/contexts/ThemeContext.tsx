import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type ThemeTransitionOrigin =
  | React.MouseEvent<HTMLElement>
  | MouseEvent
  | { x: number; y: number }
  | HTMLElement
  | null
  | undefined;

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

interface ThemeContextValue {
  /** Resolved theme currently applied to the UI */
  theme: ResolvedTheme;
  /** User preference (light, dark or follow system) */
  preference: ThemePreference;
  setTheme: (pref: ThemePreference, origin?: ThemeTransitionOrigin) => void;
  toggleTheme: (origin?: ThemeTransitionOrigin) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_STORAGE_KEY = 'tackipad_theme';
const THEME_META_COLOR: Record<ResolvedTheme, string> = {
  light: '#FAFAFB',
  dark: '#1D1D1D',
};

function syncThemeColorMeta(resolved: ResolvedTheme) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLOR[resolved]);
  }
}

function systemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return 'light'; // Light mode is the default
  });
  const [systemPref, setSystemPref] = useState<ResolvedTheme>(systemTheme);
  const firstRender = useRef(true);
  const skipEffectTransition = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPref(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const theme: ResolvedTheme = preference === 'system' ? systemPref : preference;

  useEffect(() => {
    const root = document.documentElement;
    if (!firstRender.current && !skipEffectTransition.current) {
      root.classList.add('theme-transition');
      window.setTimeout(() => root.classList.remove('theme-transition'), 400);
    }
    skipEffectTransition.current = false;
    firstRender.current = false;
    root.classList.toggle('dark', theme === 'dark');
    syncThemeColorMeta(theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  }, [preference]);

  const setTheme = useCallback(
    (nextPref: ThemePreference, _origin?: ThemeTransitionOrigin) => {
      const nextResolved: ResolvedTheme = nextPref === 'system' ? systemPref : nextPref;

      // No visual theme change needed (e.g., switching to 'system' when it matches current theme)
      if (nextResolved === theme) {
        setPreferenceState(nextPref);
        return;
      }

      const doc = document as DocumentWithViewTransition;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        (document.documentElement.dataset.reduceMotion === 'true' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      if (!doc.startViewTransition || prefersReducedMotion) {
        setPreferenceState(nextPref);
        return;
      }

      const root = document.documentElement;
      skipEffectTransition.current = true;

      const transition = doc.startViewTransition(() => {
        root.classList.add('no-theme-transitions');
        flushSync(() => {
          setPreferenceState(nextPref);
        });
        root.classList.toggle('dark', nextResolved === 'dark');
        syncThemeColorMeta(nextResolved);
      });

      transition.ready
        .then(() => {
          root.animate(
            {
              opacity: [0, 1],
            },
            {
              duration: 380,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {
          // Ignore aborted transitions (e.g., rapid repeated clicks)
        });

      transition.finished
        .finally(() => {
          root.classList.remove('no-theme-transitions');
        })
        .catch(() => {});
    },
    [systemPref, theme]
  );

  const toggleTheme = useCallback(
    (origin?: ThemeTransitionOrigin) => {
      setTheme(theme === 'light' ? 'dark' : 'light', origin);
    },
    [setTheme, theme]
  );

  return (
    <ThemeContext.Provider value={{ theme, preference, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
