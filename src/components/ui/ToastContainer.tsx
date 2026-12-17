import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, Undo2, X } from 'lucide-react';
import { useToast, ToastType } from '../../contexts/ToastContext';

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 className="w-5 h-5 text-emerald-500" />,
  error: <AlertCircle className="w-5 h-5 text-rose-500" />,
  info: <Info className="w-5 h-5 text-ink" />,
  warning: <AlertTriangle className="w-5 h-5 text-amber-500" />,
};

const BAR_COLORS: Record<ToastType, string> = {
  success: 'bg-emerald-500/45',
  error: 'bg-rose-500/50',
  info: 'bg-ink/25',
  warning: 'bg-amber-500/50',
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast, triggerToastAction, pauseToast, resumeToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-4 inset-x-3 sm:inset-x-auto sm:left-4 z-[110] flex flex-col sm:max-w-[420px] sm:w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast-slot ${toast.exiting ? 'is-exiting' : ''}`}
        >
          <div className="toast-slot-inner">
            <div
              onMouseEnter={() => pauseToast(toast.id)}
              onMouseLeave={() => resumeToast(toast.id)}
              onFocus={() => pauseToast(toast.id)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  resumeToast(toast.id);
                }
              }}
              className={`group/toast relative pointer-events-auto flex items-center gap-3 p-3.5 rounded-2xl menu-3d overflow-hidden ${
                toast.exiting ? 'toast-exit pointer-events-none' : 'toast-enter'
              }`}
            >
              <div className="shrink-0 self-start mt-0.5">{ICONS[toast.type]}</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-ink leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-xs text-muted mt-0.5 leading-relaxed line-clamp-2">
                    {toast.description}
                  </p>
                )}
              </div>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => triggerToastAction(toast.id)}
                  className="shrink-0 h-8 px-3 rounded-xl btn-3d btn-3d-light text-xs font-display font-semibold text-ink inline-flex items-center gap-1.5 hover:brightness-[0.98] dark:hover:brightness-110 active:scale-95 transition-all"
                >
                  <Undo2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{toast.action.label}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(toast.id, 'manual')}
                className="text-muted hover:text-ink hover:bg-elevated/70 p-1 rounded-lg transition-colors shrink-0 self-start"
                aria-label="ปิดการแจ้งเตือน"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Subtle bottom timer progress bar */}
              {!toast.exiting && toast.autoDismiss && (
                <span
                  aria-hidden
                  style={{ '--toast-duration': `${toast.duration}ms` } as React.CSSProperties}
                  className={`toast-progress-bar absolute inset-x-0 bottom-0 h-[2px] ${BAR_COLORS[toast.type]}`}
                />
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
