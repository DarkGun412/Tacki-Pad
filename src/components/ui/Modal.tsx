import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          document.querySelector('[role="listbox"]') ||
          document.querySelector('[data-color-popover="true"]') ||
          document.querySelector('[data-profile-modal="true"]')
        ) {
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const { mounted, exiting } = useAnimatedPresence(isOpen, 175);

  if (!mounted || typeof document === 'undefined') return null;

  const widths = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return createPortal(
    <div
      data-modal-dialog={exiting ? undefined : 'true'}
      className={`tablet-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/40 dark:bg-black/65 backdrop-blur-sm ${
        exiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
      }`}
      role={exiting ? undefined : 'dialog'}
      aria-modal={exiting ? undefined : 'true'}
      aria-hidden={exiting || undefined}
      onClick={(e) => {
        if (!exiting && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`tablet-modal-card relative w-full ${widths[size]} max-h-[90dvh] flex flex-col rounded-3xl sm:rounded-[28px] surface-3d overflow-hidden ${
          exiting ? 'animate-scale-out' : 'animate-scale-in'
        }`}
      >
        {title || subtitle ? (
          <div className="tablet-modal-header flex items-start justify-between gap-3 sm:gap-4 px-5 py-4 sm:px-8 sm:py-6 border-b border-line/60 shrink-0">
            <div className="min-w-0 pr-1 sm:pr-2">
              {title && (
                <h2 className="tablet-modal-title text-lg sm:text-2xl font-display font-bold tracking-tight text-ink leading-normal py-0.5 sm:truncate">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="w-9 h-9 rounded-full btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-10 w-9 h-9 rounded-full btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <div className="tablet-modal-body p-5 sm:p-8 overflow-y-auto overflow-x-hidden flex-1 text-ink">{children}</div>
      </div>
    </div>,
    document.body
  );
};
