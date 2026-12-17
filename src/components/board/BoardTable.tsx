import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Board, normalizeBoardLayout } from '../../types';
import { BOARD_LAYOUTS } from '../../config/constants';
import { formatRelativeTime } from '../../utils/format';
import { Avatar } from '../ui/Avatar';
import { BoardIcon } from '../ui/BoardIcon';
import { Star } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isMatchingCurrentProfile } from '../../services/authService';

interface BoardTableProps {
  boards: Board[];
  onMenu?: (x: number, y: number, board: Board) => void;
}

export const BoardTable: React.FC<BoardTableProps> = ({ boards, onMenu }) => {
  const navigate = useNavigate();
  const { profile } = useAuth();

  const resolveOwner = (b: Board) => {
    const isMyBoard = isMatchingCurrentProfile(
      profile,
      b.ownerId,
      b.ownerName,
      false
    );
    return {
      name: isMyBoard && profile ? profile.displayName : b.ownerName || 'ผู้ใช้งาน TackiPad',
      photo: isMyBoard && profile ? profile.photoURL : b.ownerPhoto,
    };
  };

  return (
    <div className="rounded-2xl card-3d-static overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-left text-xs text-muted/90 border-b border-line/60 bg-elevated/40">
              <th className="font-semibold px-4 py-3">ชื่อกระดาน</th>
              <th className="font-semibold px-4 py-3">เจ้าของบอร์ด</th>
              <th className="font-semibold px-4 py-3 hidden md:table-cell">มุมมอง</th>
              <th className="font-semibold px-4 py-3">โพสต์</th>
              <th className="font-semibold px-4 py-3 text-right">อัปเดตล่าสุด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {boards.map((b) => (
              <tr
                key={b.id}
                tabIndex={0}
                onClick={() => !b.isTrashed && navigate(`/board/${b.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !b.isTrashed) navigate(`/board/${b.id}`);
                }}
                onContextMenu={(e) => {
                  if (!onMenu) return;
                  e.preventDefault();
                  onMenu(e.clientX, e.clientY, b);
                }}
                className="hover:bg-elevated/60 cursor-pointer outline-none focus-visible:bg-elevated transition-colors group"
              >
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-elevated/80 flex items-center justify-center text-muted group-hover:text-ink shrink-0 transition-colors">
                      <BoardIcon name={b.icon} className="w-4 h-4" />
                    </span>
                    <span className="font-medium text-ink truncate group-hover:underline transition-all">
                      {b.title}
                    </span>
                    {b.isFavorite && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />}
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  {(() => {
                    const owner = resolveOwner(b);
                    return (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={owner.name} src={owner.photo} size="xs" />
                        <span className="text-muted text-xs truncate max-w-[160px]">
                          {owner.name}
                        </span>
                      </div>
                    );
                  })()}
                </td>
                <td className="px-4 py-3.5 text-muted text-xs hidden md:table-cell">
                  {BOARD_LAYOUTS.find((l) => l.id === normalizeBoardLayout(b.layout))?.name.replace(' Layout', '') || b.layout}
                </td>
                <td className="px-4 py-3.5 text-muted text-xs tabular-nums">{b.postCount || 0}</td>
                <td className="px-4 py-3.5 text-muted text-xs text-right whitespace-nowrap">
                  {formatRelativeTime(b.updatedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
