import { useEffect, useState } from 'react';
import { Board } from '../types';
import {
  subscribeToUserBoards,
  subscribeToUserFavorites,
  toggleFavoriteBoard,
} from '../services/boardService';
import { isGunSuperAdmin } from '../services/authService';
import { useAuth } from '../contexts/AuthContext';

export function useBoards() {
  const { profile, firebaseUser } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allBoardsRuleBlocked, setAllBoardsRuleBlocked] = useState(false);

  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);

  useEffect(() => {
    if (!profile?.uid) {
      setBoards([]);
      setFavoriteIds([]);
      setAllBoardsRuleBlocked(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubBoards = subscribeToUserBoards(
      profile.uid,
      (data) => {
        setBoards(data);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
      isSuperAdmin,
      setAllBoardsRuleBlocked
    );

    const unsubFavs = subscribeToUserFavorites(profile.uid, setFavoriteIds);

    return () => {
      unsubBoards();
      unsubFavs();
    };
  }, [profile?.uid, isSuperAdmin]);

  const toggleFavorite = async (boardId: string) => {
    if (!profile?.uid) return;
    await toggleFavoriteBoard(profile.uid, boardId, favoriteIds);
  };

  const boardsWithFav = boards
    .filter((b) => {
      if (isSuperAdmin) return true;
      if (!profile?.uid || b.ownerId === profile.uid) return true;
      // 'private' boards are strictly visible to the owner only
      if (b.privacy === 'private') return false;
      if (b.removedUserIds?.includes(profile.uid)) return false;
      if (b.suspendedUserIds?.includes(profile.uid)) return false;
      // 'link' ("เพื่อนกลุ่ม") boards are visible ONLY to explicitly added group members
      if (b.privacy === 'link' && !b.memberIds.includes(profile.uid)) {
        return false;
      }
      return true;
    })
    .map((b) => ({
      ...b,
      isFavorite: favoriteIds.includes(b.id),
    }));

  return {
    boards: boardsWithFav,
    favoriteIds,
    loading,
    error,
    allBoardsRuleBlocked,
    toggleFavorite,
  };
}
