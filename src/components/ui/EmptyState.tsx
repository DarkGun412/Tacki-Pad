import React from 'react';
import { Button } from './Button';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-3xl border empty-glass">
      <div className="w-16 h-16 rounded-2xl bg-elevated/90 dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] text-ink flex items-center justify-center mb-4 shadow-soft">
        {icon}
      </div>
      <h3 className="text-lg font-display font-bold text-ink">{title}</h3>
      <p className="text-sm text-muted max-w-sm mt-1.5 leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
