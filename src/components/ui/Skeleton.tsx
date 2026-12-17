import React from 'react';

export const BoardCardSkeleton: React.FC = () => (
  <div className="rounded-2xl border border-line bg-surface overflow-hidden animate-pulse">
    <div className="h-24 bg-elevated" />
    <div className="p-4 space-y-3">
      <div className="h-4 w-2/3 bg-elevated rounded-lg" />
      <div className="h-3 w-full bg-elevated rounded-lg" />
      <div className="flex items-center justify-between pt-2">
        <div className="h-3 w-20 bg-elevated rounded-lg" />
        <div className="h-6 w-16 bg-elevated rounded-full" />
      </div>
    </div>
  </div>
);

export const PostCardSkeleton: React.FC = () => (
  <div className="rounded-2xl border border-line bg-surface p-4 space-y-3 animate-pulse">
    <div className="flex items-center gap-2.5">
      <div className="w-8 h-8 rounded-full bg-elevated" />
      <div className="space-y-1.5 flex-1">
        <div className="h-3 w-24 bg-elevated rounded" />
        <div className="h-2.5 w-16 bg-elevated rounded" />
      </div>
    </div>
    <div className="h-4 w-3/4 bg-elevated rounded" />
    <div className="h-16 w-full bg-elevated rounded-xl" />
  </div>
);
