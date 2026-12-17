import { useEffect, useMemo, useState } from 'react';
import { Board, BoardMember, MemberRole, Post, PostReaction, UserProfile } from '../types';
import { subscribeToBoard } from '../services/boardService';
import { subscribeToBoardPosts } from '../services/postService';
import {
  subscribeToBoardMembers,
  subscribeToBoardReactions,
  subscribeToWorkspaceUsers,
} from '../services/collabService';
import {
  BoardPresenceUser,
  subscribeToBoardPresence,
} from '../services/presenceService';
import { isGunSuperAdmin, isMatchingCurrentProfile } from '../services/authService';
import { useAuth } from '../contexts/AuthContext';

export function useBoardWorkspace(boardId: string | undefined) {
  const { profile, firebaseUser } = useAuth();
  const [board, setBoard] = useState<Board | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [workspaceUsers, setWorkspaceUsers] = useState<UserProfile[]>([]);
  const [rawReactions, setRawReactions] = useState<PostReaction[]>([]);
  const [rawActiveViewers, setRawActiveViewers] = useState<BoardPresenceUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedBoardId, setLoadedBoardId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeToWorkspaceUsers(setWorkspaceUsers);
  }, []);

  useEffect(() => {
    if (!boardId) {
      setBoard(null);
      setPosts([]);
      setMembers([]);
      setRawReactions([]);
      setLoadedBoardId(null);
      setLoading(false);
      return;
    }

    let active = true;
    let boardSettled = false;
    let boardFound = false;
    let postsSettled = false;
    let membersSettled = false;
    let reactionsSettled = false;

    setBoard(null);
    setPosts([]);
    setMembers([]);
    setRawReactions([]);
    setLoading(true);
    setError(null);

    const markReady = () => {
      if (!active) return;
      setLoadedBoardId(boardId);
      setLoading(false);
    };

    const checkAllSettled = () => {
      if (!active) return;
      // If board doesn't exist or errored out, no need to wait for sub-collections
      if (boardSettled && !boardFound) {
        markReady();
        return;
      }
      if (boardSettled && postsSettled && membersSettled && reactionsSettled) {
        markReady();
      }
    };

    // Safety fallback so a flaky network never stalls the loader indefinitely
    const safetyTimer = window.setTimeout(() => {
      if (active && boardSettled) {
        markReady();
      }
    }, 4500);

    const unsubBoard = subscribeToBoard(
      boardId,
      (b) => {
        if (!active) return;
        setBoard(b);
        boardSettled = true;
        boardFound = Boolean(b);
        checkAllSettled();
      },
      (err) => {
        if (!active) return;
        setError(err.message);
        boardSettled = true;
        boardFound = false;
        checkAllSettled();
      }
    );

    const unsubPosts = subscribeToBoardPosts(
      boardId,
      (nextPosts) => {
        if (!active) return;
        setPosts(nextPosts);
        postsSettled = true;
        checkAllSettled();
      },
      () => {
        if (!active) return;
        postsSettled = true;
        checkAllSettled();
      }
    );

    const unsubMembers = subscribeToBoardMembers(
      boardId,
      (nextMembers) => {
        if (!active) return;
        setMembers(nextMembers);
        membersSettled = true;
        checkAllSettled();
      },
      () => {
        if (!active) return;
        membersSettled = true;
        checkAllSettled();
      }
    );

    const unsubReactions = subscribeToBoardReactions(
      boardId,
      (nextReactions) => {
        if (!active) return;
        setRawReactions(nextReactions);
        reactionsSettled = true;
        checkAllSettled();
      },
      () => {
        if (!active) return;
        reactionsSettled = true;
        checkAllSettled();
      }
    );

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      unsubBoard();
      unsubPosts();
      unsubMembers();
      unsubReactions();
    };
  }, [boardId]);

  const reactions = useMemo(() => {
    const nameByUid = new Map<string, string>();
    members.forEach((m) => {
      if (m.userId && m.displayName) nameByUid.set(m.userId, m.displayName);
    });
    workspaceUsers.forEach((u) => {
      if (u.uid && u.displayName) nameByUid.set(u.uid, u.displayName);
    });
    if (profile?.uid && profile.displayName) {
      nameByUid.set(profile.uid, profile.displayName);
    }
    return rawReactions.map((r) => {
      const resolvedName = nameByUid.get(r.userId) || r.userName;
      if (resolvedName && resolvedName !== r.userName) {
        return { ...r, userName: resolvedName };
      }
      return r;
    });
  }, [rawReactions, members, workspaceUsers, profile?.uid, profile?.displayName]);

  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);

  const isBoardOwner = useMemo(() => {
    if (!board || !profile) return false;
    if (isSuperAdmin) return true;
    return (
      board.ownerId === profile.uid ||
      isMatchingCurrentProfile(profile, board.ownerId, board.ownerName, false)
    );
  }, [board, profile, isSuperAdmin]);

  const accessDeniedReason: 'private' | 'suspended' | 'removed' | 'group_only' | null = useMemo(() => {
    if (!board || !profile || isBoardOwner) return null;
    // 'private' boards are strictly owner-only
    if (board.privacy === 'private') return 'private';
    if (board.removedUserIds?.includes(profile.uid)) return 'removed';
    if (board.suspendedUserIds?.includes(profile.uid)) return 'suspended';
    const found = members.find(
      (m) =>
        m.role !== 'owner' &&
        (m.userId === profile.uid ||
          isMatchingCurrentProfile(profile, m.userId, m.displayName, false))
    );
    if (found?.isSuspended) return 'suspended';
    // 'link' ("เพื่อนกลุ่ม") boards are restricted strictly to explicitly added members
    if (board.privacy === 'link' && !found && !board.memberIds.includes(profile.uid)) {
      return 'group_only';
    }
    return null;
  }, [board, members, profile, isBoardOwner]);

  const currentRole: MemberRole | null = useMemo(() => {
    if (!board || !profile) return null;
    if (isBoardOwner) return 'owner';
    if (accessDeniedReason) return null;
    const found = members.find(
      (m) =>
        m.role !== 'owner' &&
        (m.userId === profile.uid ||
          isMatchingCurrentProfile(profile, m.userId, m.displayName, false))
    );
    if (found) return found.role;
    if (board.privacy === 'public') {
      return board.defaultRole || 'poster';
    }
    if (board.privacy === 'link' && board.memberIds.includes(profile.uid)) {
      return board.defaultRole || 'poster';
    }
    return null;
  }, [board, members, profile, isBoardOwner, accessDeniedReason]);

  const isOwner = currentRole === 'owner';
  const canEdit =
    currentRole === 'owner' || currentRole === 'editor' || currentRole === 'poster';
  const canManageColumns = currentRole === 'owner' || currentRole === 'editor';
  const canManageSettings = currentRole === 'owner' || currentRole === 'editor';

  // Join real-time presence while the user has access to a shared/public board; skip on private boards to save quota
  useEffect(() => {
    if (!boardId || !board || accessDeniedReason || board.privacy === 'private') {
      setRawActiveViewers([]);
      return;
    }
    return subscribeToBoardPresence(
      boardId,
      profile
        ? {
            uid: profile.uid,
            displayName: profile.displayName,
            photoURL: profile.photoURL,
          }
        : null,
      setRawActiveViewers
    );
  }, [
    boardId,
    board?.id,
    board?.privacy,
    accessDeniedReason,
    profile?.uid,
    profile?.displayName,
    profile?.photoURL,
  ]);

  const activeViewers = useMemo(() => {
    const userByUid = new Map<string, UserProfile>();
    workspaceUsers.forEach((u) => {
      if (u.uid) userByUid.set(u.uid, u);
    });
    return rawActiveViewers.map((v) => {
      const latest = userByUid.get(v.userId);
      if (!latest) return v;
      return {
        ...v,
        displayName: latest.displayName || v.displayName,
        photoURL: latest.photoURL !== undefined ? latest.photoURL : v.photoURL,
      };
    });
  }, [rawActiveViewers, workspaceUsers]);

  const effectiveLoading = loading || (Boolean(boardId) && loadedBoardId !== boardId);

  return {
    board,
    posts,
    members,
    workspaceUsers,
    activeViewers,
    reactions,
    loading: effectiveLoading,
    error,
    currentRole,
    accessDeniedReason,
    canEdit,
    canManageColumns,
    canManageSettings,
    isOwner,
  };
}
