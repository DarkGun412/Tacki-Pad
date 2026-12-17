import React, { useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => unknown;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  variant = 'danger',
  loading = false,
}) => {
  // Retain the last open snapshot so title, message & button labels stay visible
  // throughout Modal's exit animation even if the caller clears its target immediately.
  const retainedRef = useRef({
    title,
    message,
    confirmLabel,
    cancelLabel,
    variant,
  });

  if (isOpen) {
    retainedRef.current = {
      title,
      message,
      confirmLabel,
      cancelLabel,
      variant,
    };
  }

  const display = isOpen
    ? { title, message, confirmLabel, cancelLabel, variant }
    : retainedRef.current;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm">
      <div className="flex flex-col items-center text-center">
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${
            display.variant === 'danger'
              ? 'bg-rose-500/10 dark:bg-rose-500/15 text-rose-500 dark:text-rose-400 ring-1 ring-inset ring-rose-500/20 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]'
              : 'pill-3d text-ink'
          }`}
        >
          <AlertTriangle className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-display font-bold text-ink">{display.title}</h3>
        <p className="text-sm text-muted mt-2 leading-relaxed">{display.message}</p>
        <div className="flex items-center justify-center gap-3 w-full mt-6">
          <Button
            variant="outline"
            className="flex-1"
            onClick={onClose}
            disabled={loading}
          >
            {display.cancelLabel}
          </Button>
          <Button
            variant={display.variant === 'danger' ? 'danger' : 'primary'}
            className="flex-1"
            onClick={onConfirm}
            loading={loading}
          >
            {display.confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
