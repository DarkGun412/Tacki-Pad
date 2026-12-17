import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, FolderTree, Layers, MessageSquare, Share2, Star } from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import { BOARD_LAYOUTS } from '../config/constants';
import { normalizeBoardLayout } from '../types';
import { BoardIcon } from '../components/ui/BoardIcon';
import { EmptyState } from '../components/ui/EmptyState';
import { BoardCardSkeleton } from '../components/ui/Skeleton';

const StatCard: React.FC<{ icon: React.ReactNode; label: string; value: number; delayMs?: number }> = ({
  icon,
  label,
  value,
  delayMs = 0,
}) => (
  <div
    style={{ '--delay': `${delayMs}ms` } as React.CSSProperties}
    className="p-4 rounded-2xl card-3d-static section-enter"
  >
    <div className="flex items-center gap-2 text-muted text-xs font-medium">
      <span className="w-7 h-7 rounded-lg bg-elevated flex items-center justify-center text-ink">{icon}</span>
      {label}
    </div>
    <p className="mt-3 text-3xl font-display font-bold text-ink tabular-nums">{value}</p>
  </div>
);

export const AnalyticsPage: React.FC = () => {
  const { boards, folders, loading } = useWorkspace();
  const { profile } = useAuth();

  const stats = useMemo(() => {
    const active = boards.filter((b) => !b.isTrashed);
    const owned = active.filter((b) => b.ownerId === profile?.uid);
    const posts = active.reduce((s, b) => s + (b.postCount || 0), 0);
    const byLayout = BOARD_LAYOUTS.map((l) => ({
      ...l,
      count: active.filter((b) => normalizeBoardLayout(b.layout) === l.id).length,
    }));
    const top = [...active].sort((a, b) => (b.postCount || 0) - (a.postCount || 0)).slice(0, 5);
    return {
      total: active.length,
      owned: owned.length,
      shared: active.length - owned.length,
      favorites: active.filter((b) => b.isFavorite).length,
      posts,
      byLayout,
      top,
    };
  }, [boards, profile?.uid]);

  const max = Math.max(1, ...stats.byLayout.map((l) => l.count));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-display font-bold text-ink">สถิติการใช้งาน</h1>
        <p className="text-sm text-muted mt-1">ภาพรวมกระดานและการทำงานร่วมกันของคุณทั้งหมด</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 xl:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <BoardCardSkeleton key={i} />
          ))}
        </div>
      ) : stats.total === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-7 h-7" />}
          title="ยังไม่มีข้อมูลสถิติ"
          description="สร้างกระดานและโพสต์เนื้อหา สถิติการใช้งานจะแสดงขึ้นที่นี่โดยอัตโนมัติ"
        />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 xl:gap-4">
            <StatCard icon={<Layers className="w-4 h-4" />} label="กระดานทั้งหมด" value={stats.total} delayMs={40} />
            <StatCard icon={<MessageSquare className="w-4 h-4" />} label="โพสต์ทั้งหมด" value={stats.posts} delayMs={80} />
            <StatCard icon={<FolderTree className="w-4 h-4" />} label="โฟลเดอร์" value={folders.length} delayMs={120} />
            <StatCard icon={<Share2 className="w-4 h-4" />} label="แชร์กับฉัน" value={stats.shared} delayMs={160} />
            <StatCard icon={<Star className="w-4 h-4" />} label="รายการโปรด" value={stats.favorites} delayMs={200} />
          </div>

          <div className="grid md:grid-cols-2 gap-4 xl:gap-6">
            <section
              style={{ '--delay': '180ms' } as React.CSSProperties}
              className="p-5 rounded-2xl card-3d-static section-enter"
            >
              <h2 className="text-base font-display font-semibold text-ink mb-4">กระดานแบ่งตามรูปแบบมุมมอง</h2>
              <div className="space-y-3">
                {stats.byLayout.map((l) => (
                  <div key={l.id} className="flex items-center gap-3 text-sm">
                    <span className="w-32 text-muted shrink-0 truncate">{l.name}</span>
                    <div className="flex-1 h-2 rounded-full bg-elevated overflow-hidden">
                      <div
                        className="h-full rounded-full bg-neutral-900 dark:bg-white transition-all duration-500"
                        style={{ width: `${(l.count / max) * 100}%` }}
                      />
                    </div>
                    <span className="w-6 text-right text-ink tabular-nums">{l.count}</span>
                  </div>
                ))}
              </div>
            </section>

            <section
              style={{ '--delay': '240ms' } as React.CSSProperties}
              className="p-5 rounded-2xl card-3d-static section-enter"
            >
              <h2 className="text-base font-display font-semibold text-ink mb-4">กระดานที่มีความเคลื่อนไหวสูงสุด</h2>
              <ul className="divide-y divide-line/60">
                {stats.top.map((b) => (
                  <li key={b.id}>
                    <Link
                      to={`/board/${b.id}`}
                      className="flex items-center gap-3 py-2.5 text-muted hover:text-ink transition-colors"
                    >
                      <span className="w-8 h-8 rounded-lg bg-elevated/80 flex items-center justify-center shrink-0">
                        <BoardIcon name={b.icon} className="w-4 h-4" />
                      </span>
                      <span className="flex-1 truncate text-sm font-medium">{b.title}</span>
                      <span className="text-xs text-muted tabular-nums">{b.postCount || 0} โพสต์</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
