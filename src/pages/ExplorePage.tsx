import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Search, ArrowLeft } from 'lucide-react';
import { Board } from '../types';
import { subscribeToPublicBoards } from '../services/boardService';
import { BoardCard } from '../components/board/BoardCard';
import { BoardCardSkeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Logo } from '../components/ui/Logo';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';

export const ExplorePage: React.FC = () => {
  const { profile } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const unsub = subscribeToPublicBoards(
      (data) => {
        setBoards(data);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return boards;
    const q = search.toLowerCase();
    return boards.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
    );
  }, [boards, search]);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to={profile ? '/dashboard' : '/'}>
              <Logo size="md" />
            </Link>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {profile ? (
              <Link to="/dashboard">
                <Button size="sm" variant="outline" icon={<ArrowLeft className="w-4 h-4" />}>
                  แดชบอร์ด
                </Button>
              </Link>
            ) : (
              <Link to="/auth?mode=register">
                <Button size="sm">เริ่มต้นใช้งาน</Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink uppercase tracking-wider mb-1">
              <Compass className="w-4 h-4" />
              แกลเลอรีชุมชน (Community Gallery)
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ink">
              สำรวจกระดานสาธารณะ
            </h1>
            <p className="text-sm text-muted mt-1">
              ค้นพบไอเดีย มู้ดบอร์ด และทรัพยากรที่เปิดให้เข้าชมจากผู้ใช้งาน TackiPad ทั่วทุกมุมโลก
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหากระดานสาธารณะ..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-line bg-surface text-sm text-ink placeholder:text-muted focus:outline-none focus:border-neutral-900 dark:focus:border-white focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <BoardCardSkeleton key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Compass className="w-7 h-7" />}
            title="ยังไม่มีกระดานสาธารณะในขณะนี้"
            description="เมื่อผู้สร้างตั้งค่ากระดานเป็นสาธารณะ (Public) จะปรากฏให้เห็นในหน้านี้ทันที"
            actionLabel={profile ? 'สร้างกระดานสาธารณะ' : 'เริ่มต้นใช้งาน'}
            onAction={() => {
              window.location.href = profile ? '/dashboard' : '/auth?mode=register';
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((board) => (
              <BoardCard
                key={board.id}
                board={board}
                currentUserId={profile?.uid}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
