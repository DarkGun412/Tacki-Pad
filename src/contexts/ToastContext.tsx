import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAccessibility } from './AccessibilityContext';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export type ToastDismissReason = 'timeout' | 'manual' | 'action' | 'overflow';

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  action?: ToastAction;
  exiting?: boolean;
  duration: number;
  autoDismiss: boolean;
}

export type ShowToastInput = Omit<
  ToastItem,
  'id' | 'exiting' | 'duration' | 'autoDismiss'
> & {
  duration?: number;
  onDismiss?: (reason: ToastDismissReason) => void;
};

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (toast: ShowToastInput) => string;
  dismissToast: (id: string, reason?: ToastDismissReason) => void;
  triggerToastAction: (id: string) => void;
  pauseToast: (id: string) => void;
  resumeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const DEFAULT_DURATION = 4000;
const DEFAULT_ACTION_DURATION = 6000;
const EXIT_DURATION = 280;

interface TimerRecord {
  timeoutId: number | null;
  startedAt: number;
  remaining: number;
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useAccessibility();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, TimerRecord>>(new Map());
  const exitTimersRef = useRef<Map<string, number>>(new Map());
  const dismissCallbacksRef = useRef<Map<string, (reason: ToastDismissReason) => void>>(new Map());
  const actionCallbacksRef = useRef<Map<string, () => void | Promise<void>>>(new Map());
  const autoDismissRef = useRef(settings.autoDismissToasts);

  useEffect(() => {
    autoDismissRef.current = settings.autoDismissToasts;
  }, [settings.autoDismissToasts]);

  const clearAutoTimer = useCallback((id: string) => {
    const rec = timersRef.current.get(id);
    if (rec?.timeoutId != null) {
      window.clearTimeout(rec.timeoutId);
    }
    timersRef.current.delete(id);
  }, []);

  const dismissToast = useCallback(
    (id: string, reason: ToastDismissReason = 'manual') => {
      clearAutoTimer(id);
      actionCallbacksRef.current.delete(id);
      const cb = dismissCallbacksRef.current.get(id);
      if (cb) {
        dismissCallbacksRef.current.delete(id);
        try {
          cb(reason);
        } catch {
          // Swallow callback errors so toast dismissal never crashes UI
        }
      }
      if (exitTimersRef.current.has(id)) return;

      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, exiting: true } : t))
      );

      const exitId = window.setTimeout(() => {
        exitTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, EXIT_DURATION);
      exitTimersRef.current.set(id, exitId);
    },
    [clearAutoTimer]
  );

  const triggerToastAction = useCallback(
    (id: string) => {
      const actionFn = actionCallbacksRef.current.get(id);
      if (!actionFn) return;
      // Remove immediately to guarantee single execution even on rapid double-clicks
      actionCallbacksRef.current.delete(id);
      dismissToast(id, 'action');
      try {
        const res = actionFn();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          void (res as Promise<void>).catch(() => {});
        }
      } catch {
        // Callers handle their own user-facing error toasts
      }
    },
    [dismissToast]
  );

  const scheduleAutoDismiss = useCallback(
    (id: string, ms: number) => {
      const timeoutId = window.setTimeout(() => {
        dismissToast(id, 'timeout');
      }, ms);
      timersRef.current.set(id, {
        timeoutId,
        startedAt: Date.now(),
        remaining: ms,
      });
    },
    [dismissToast]
  );

  const pauseToast = useCallback((id: string) => {
    const rec = timersRef.current.get(id);
    if (!rec || rec.timeoutId == null) return;
    window.clearTimeout(rec.timeoutId);
    const elapsed = Date.now() - rec.startedAt;
    rec.remaining = Math.max(400, rec.remaining - elapsed);
    rec.timeoutId = null;
  }, []);

  const resumeToast = useCallback(
    (id: string) => {
      const rec = timersRef.current.get(id);
      if (!rec || rec.timeoutId != null || exitTimersRef.current.has(id)) return;
      scheduleAutoDismiss(id, rec.remaining);
    },
    [scheduleAutoDismiss]
  );

  const showToast = useCallback(
    (toast: ShowToastInput): string => {
      const { onDismiss, duration: customDuration, ...rest } = toast;
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const duration = customDuration ?? (rest.action ? DEFAULT_ACTION_DURATION : DEFAULT_DURATION);
      const autoDismiss = autoDismissRef.current;

      if (onDismiss) {
        dismissCallbacksRef.current.set(id, onDismiss);
      }
      if (rest.action?.onClick) {
        actionCallbacksRef.current.set(id, rest.action.onClick);
      }

      setToasts((prev) => {
        const active = prev.filter((t) => !t.exiting);
        // Smoothly dismiss oldest active toast if stack exceeds 4
        if (active.length >= 4) {
          const oldestId = active[0].id;
          window.setTimeout(() => dismissToast(oldestId, 'overflow'), 0);
        }
        return [...prev, { ...rest, id, duration, autoDismiss, exiting: false }];
      });

      if (autoDismiss) {
        scheduleAutoDismiss(id, duration);
      }
      return id;
    },
    [dismissToast, scheduleAutoDismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    const exitTimers = exitTimersRef.current;
    const dismissCbs = dismissCallbacksRef.current;
    const actionCbs = actionCallbacksRef.current;
    return () => {
      timers.forEach((rec) => {
        if (rec.timeoutId != null) window.clearTimeout(rec.timeoutId);
      });
      exitTimers.forEach((tid) => window.clearTimeout(tid));
      dismissCbs.clear();
      actionCbs.clear();
    };
  }, []);

  return (
    <ToastContext.Provider
      value={{ toasts, showToast, dismissToast, triggerToastAction, pauseToast, resumeToast }}
    >
      {children}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};
