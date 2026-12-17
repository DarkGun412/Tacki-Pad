import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type TriMode = 'system' | 'on' | 'off';

export interface AccessibilitySettings {
  keyboardShortcuts: boolean;
  autoDismissToasts: boolean;
  highContrast: TriMode;
  reduceMotion: TriMode;
}

const DEFAULT_SETTINGS: AccessibilitySettings = {
  keyboardShortcuts: true,
  autoDismissToasts: true,
  highContrast: 'system',
  reduceMotion: 'system',
};

const STORAGE_KEY = 'tackipad_accessibility';

interface AccessibilityContextValue {
  settings: AccessibilitySettings;
  effectiveHighContrast: boolean;
  effectiveReduceMotion: boolean;
  updateSetting: <K extends keyof AccessibilitySettings>(
    key: K,
    value: AccessibilitySettings[K]
  ) => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);

function loadStoredSettings(): AccessibilitySettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AccessibilitySettings>;
    return {
      keyboardShortcuts:
        typeof parsed.keyboardShortcuts === 'boolean'
          ? parsed.keyboardShortcuts
          : DEFAULT_SETTINGS.keyboardShortcuts,
      autoDismissToasts:
        typeof parsed.autoDismissToasts === 'boolean'
          ? parsed.autoDismissToasts
          : DEFAULT_SETTINGS.autoDismissToasts,
      highContrast:
        parsed.highContrast === 'on' ||
        parsed.highContrast === 'off' ||
        parsed.highContrast === 'system'
          ? parsed.highContrast
          : DEFAULT_SETTINGS.highContrast,
      reduceMotion:
        parsed.reduceMotion === 'on' ||
        parsed.reduceMotion === 'off' ||
        parsed.reduceMotion === 'system'
          ? parsed.reduceMotion
          : DEFAULT_SETTINGS.reduceMotion,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const AccessibilityProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [settings, setSettings] = useState<AccessibilitySettings>(loadStoredSettings);
  const [systemContrast, setSystemContrast] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-contrast: more)').matches
      : false
  );
  const [systemReduceMotion, setSystemReduceMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    const contrastMq = window.matchMedia('(prefers-contrast: more)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onContrast = (e: MediaQueryListEvent) => setSystemContrast(e.matches);
    const onMotion = (e: MediaQueryListEvent) => setSystemReduceMotion(e.matches);
    contrastMq.addEventListener('change', onContrast);
    motionMq.addEventListener('change', onMotion);
    return () => {
      contrastMq.removeEventListener('change', onContrast);
      motionMq.removeEventListener('change', onMotion);
    };
  }, []);

  const effectiveHighContrast =
    settings.highContrast === 'on' ||
    (settings.highContrast === 'system' && systemContrast);

  const effectiveReduceMotion =
    settings.reduceMotion === 'on' ||
    (settings.reduceMotion === 'system' && systemReduceMotion);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveHighContrast) {
      root.dataset.contrast = 'high';
    } else {
      delete root.dataset.contrast;
    }
  }, [effectiveHighContrast]);

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveReduceMotion) {
      root.dataset.reduceMotion = 'true';
    } else {
      delete root.dataset.reduceMotion;
    }
  }, [effectiveReduceMotion]);

  const updateSetting = useCallback(
    <K extends keyof AccessibilitySettings>(key: K, value: AccessibilitySettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  return (
    <AccessibilityContext.Provider
      value={{
        settings,
        effectiveHighContrast,
        effectiveReduceMotion,
        updateSetting,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
};

export const useAccessibility = () => {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
};
