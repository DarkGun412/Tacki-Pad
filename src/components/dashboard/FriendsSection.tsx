import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { resolveCleanMemberHandle } from '../../services/authService';
import {
  fetchUsersByIds,
  getUserFriendIds,
  SocialGraph,
  subscribeToSocialGraph,
} from '../../services/friendService';
import { UserProfile } from '../../types';
import { Avatar } from '../ui/Avatar';
import { openUserProfile } from '../profile/UserProfileModal';

interface FriendsSectionProps {
  searchQuery?: string;
}

export const FriendsSection: React.FC<FriendsSectionProps> = ({ searchQuery = '' }) => {
  const { profile } = useAuth();
  const [socialGraph, setSocialGraph] = useState<SocialGraph>({
    requests: {},
    friendships: {},
  });
  const [friendsProfiles, setFriendsProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!profile?.uid) return;
    return subscribeToSocialGraph(setSocialGraph);
  }, [profile?.uid]);

  const friendIds = useMemo(
    () => (profile?.uid ? getUserFriendIds(socialGraph, profile.uid) : []),
    [socialGraph, profile?.uid]
  );

  const friendIdsKey = friendIds.join(',');

  useEffect(() => {
    if (!profile?.uid || friendIds.length === 0) {
      setFriendsProfiles([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    void fetchUsersByIds(friendIds)
      .then((list) => {
        if (active) setFriendsProfiles(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [profile?.uid, friendIdsKey]);

  const q = searchQuery.trim().toLowerCase();
  const visibleFriends = useMemo(() => {
    if (!q) return friendsProfiles;
    return friendsProfiles.filter((f) => {
      const handle = resolveCleanMemberHandle(f).toLowerCase();
      return f.displayName.toLowerCase().includes(q) || handle.includes(q);
    });
  }, [friendsProfiles, q]);

  if (!profile) return null;

  return (
    <section
      style={{ '--delay': '45ms' } as React.CSSProperties}
      className="section-enter"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-3">
        <h2 className="text-lg sm:text-xl font-display font-semibold text-ink">
          รายชื่อเพื่อนของคุณ
          <span className="ml-2 text-sm font-normal text-muted tabular-nums">
            {q ? visibleFriends.length : friendIds.length}
          </span>
        </h2>
      </div>

      {loading && friendsProfiles.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {Array.from({ length: Math.min(friendIds.length || 2, 4) }).map((_, idx) => (
            <div
              key={idx}
              className="p-3 rounded-2xl card-3d-static flex items-center gap-3 animate-pulse"
            >
              <div className="w-10 h-10 rounded-full bg-elevated shrink-0" />
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="h-3.5 w-24 rounded bg-elevated" />
                <div className="h-2.5 w-16 rounded bg-elevated/70" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleFriends.length === 0 ? (
        <div className="px-4 py-4 rounded-2xl card-3d-static flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#5B6799]/10 dark:bg-[#96A2D4]/12 border border-[#5B6799]/20 dark:border-[#96A2D4]/20 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-[#5B6799] dark:text-[#96A2D4]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">
              {q ? 'ไม่พบเพื่อนที่ตรงกับคำค้นหา' : 'ยังไม่มีเพื่อนในรายชื่อ'}
            </p>
            <p className="text-xs text-muted mt-0.5">
              {q
                ? 'ลองเปลี่ยนคำค้นหาใหม่อีกครั้ง'
                : 'ลองคลิกที่รูปโปรไฟล์ของสมาชิกคนอื่นในกระดานเพื่อส่งคำขอเพิ่มเพื่อนได้เลย'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {visibleFriends.map((friend) => {
            const handle = resolveCleanMemberHandle(friend);
            return (
              <button
                key={friend.uid}
                type="button"
                onClick={() =>
                  openUserProfile({
                    userId: friend.uid,
                    displayName: friend.displayName,
                    photoURL: friend.photoURL,
                  })
                }
                className="group w-full p-3 rounded-2xl card-3d flex items-center gap-3 text-left focus:outline-none"
              >
                <Avatar name={friend.displayName} src={friend.photoURL} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-display font-bold text-ink truncate group-hover:underline">
                    {friend.displayName}
                  </p>
                  {handle && handle !== friend.displayName && (
                    <p className="text-xs text-muted truncate">{handle}</p>
                  )}
                </div>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-muted group-hover:text-ink transition-colors shrink-0">
                  <span className="hidden sm:inline">โปรไฟล์</span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
