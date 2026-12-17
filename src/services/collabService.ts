import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  getDoc,
  getDocs,
  arrayUnion,
  arrayRemove,
  increment,
  writeBatch,
  FieldPath,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  AppNotification,
  Board,
  BoardMember,
  Invitation,
  MemberRole,
  PostComment,
  PostReaction,
  ReactionType,
  UserProfile,
} from '../types';
import { ALLOWED_CLASSMATES } from '../config/allowedClassmates';
import { mockStore } from './mockStore';

// --- Board Members ---

export function getMemberRoleLabel(role: MemberRole): string {
  switch (role) {
    case 'owner':
      return 'เจ้าของกระดาน';
    case 'editor':
      return 'แก้ไขได้';
    case 'poster':
      return 'เพิ่มโพสต์';
    case 'viewer':
      return 'ดูอย่างเดียว';
  }
}

// Shared singleton pool for workspace users so opening multiple boards/modals reads `users` ONCE
const SHARED_LISTENER_GRACE_MS = 30_000;
const workspaceUsersPool: {
  listeners: Set<(users: UserProfile[]) => void>;
  latest: UserProfile[];
  hasData: boolean;
  unsubFirestore: (() => void) | null;
  cleanupTimer: number | null;
} = {
  listeners: new Set(),
  latest: [],
  hasData: false,
  unsubFirestore: null,
  cleanupTimer: null,
};

export function subscribeToWorkspaceUsers(
  callback: (users: UserProfile[]) => void
): () => void {
  if (!db) {
    callback([]);
    return () => {};
  }

  if (workspaceUsersPool.cleanupTimer !== null) {
    window.clearTimeout(workspaceUsersPool.cleanupTimer);
    workspaceUsersPool.cleanupTimer = null;
  }

  workspaceUsersPool.listeners.add(callback);
  if (workspaceUsersPool.hasData) {
    callback(workspaceUsersPool.latest);
  }

  if (!workspaceUsersPool.unsubFirestore) {
    workspaceUsersPool.unsubFirestore = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        workspaceUsersPool.latest = snap.docs.map(
          (d) => ({ uid: d.id, ...d.data() } as UserProfile)
        );
        workspaceUsersPool.hasData = true;
        workspaceUsersPool.listeners.forEach((fn) => fn(workspaceUsersPool.latest));
      },
      () => {
        if (!workspaceUsersPool.hasData) {
          workspaceUsersPool.listeners.forEach((fn) => fn([]));
        }
      }
    );
  }

  return () => {
    workspaceUsersPool.listeners.delete(callback);
    if (workspaceUsersPool.listeners.size === 0 && workspaceUsersPool.unsubFirestore) {
      workspaceUsersPool.cleanupTimer = window.setTimeout(() => {
        workspaceUsersPool.cleanupTimer = null;
        if (workspaceUsersPool.listeners.size === 0 && workspaceUsersPool.unsubFirestore) {
          workspaceUsersPool.unsubFirestore();
          workspaceUsersPool.unsubFirestore = null;
        }
      }, SHARED_LISTENER_GRACE_MS);
    }
  };
}

export function subscribeToBoardMembers(
  boardId: string,
  callback: (members: BoardMember[]) => void,
  onError?: (err: Error) => void
) {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    callback(mockStore.getMembers(boardId));
    return mockStore.subscribe(() => callback(mockStore.getMembers(boardId)));
  }

  const q = query(collection(db, 'boardMembers'), where('boardId', '==', boardId));
  return onSnapshot(
    q,
    (snapshot) => {
      const members = snapshot.docs.map((d) => d.data() as BoardMember);
      members.sort((a, b) => {
        const rank: Record<MemberRole, number> = {
          owner: 0,
          editor: 1,
          poster: 2,
          viewer: 3,
        };
        return (rank[a.role] ?? 3) - (rank[b.role] ?? 3);
      });
      callback(members);
    },
    (err) => onError?.(err)
  );
}

export async function updateMemberRole(
  boardId: string,
  userId: string,
  role: Exclude<MemberRole, 'owner'>,
  memberMeta?: { displayName?: string; email?: string; photoURL?: string }
): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return;
  }
  const memberId = `${boardId}_${userId}`;
  await setDoc(
    doc(db, 'boardMembers', memberId),
    {
      id: memberId,
      boardId,
      userId,
      ...(memberMeta?.displayName ? { displayName: memberMeta.displayName } : {}),
      ...(memberMeta?.email !== undefined ? { email: memberMeta.email } : {}),
      ...(memberMeta?.photoURL !== undefined ? { photoURL: memberMeta.photoURL } : {}),
      role,
    },
    { merge: true }
  );
}

export async function setBoardMemberSuspended(
  boardId: string,
  userId: string,
  suspended: boolean,
  memberMeta?: {
    displayName?: string;
    email?: string;
    photoURL?: string;
    role?: Exclude<MemberRole, 'owner'>;
  }
): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return;
  }
  const now = Date.now();
  const memberId = `${boardId}_${userId}`;
  await updateDoc(doc(db, 'boards', boardId), {
    suspendedUserIds: suspended ? arrayUnion(userId) : arrayRemove(userId),
    updatedAt: now,
  });
  await setDoc(
    doc(db, 'boardMembers', memberId),
    {
      id: memberId,
      boardId,
      userId,
      ...(memberMeta?.displayName ? { displayName: memberMeta.displayName } : {}),
      ...(memberMeta?.email !== undefined ? { email: memberMeta.email } : {}),
      ...(memberMeta?.photoURL !== undefined ? { photoURL: memberMeta.photoURL } : {}),
      ...(memberMeta?.role ? { role: memberMeta.role } : {}),
      isSuspended: suspended,
      joinedAt: now,
    },
    { merge: true }
  ).catch(() => {});
}

export async function removeBoardMember(boardId: string, userId: string): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return;
  }
  await updateDoc(doc(db, 'boards', boardId), {
    memberIds: arrayRemove(userId),
    suspendedUserIds: arrayRemove(userId),
    removedUserIds: arrayUnion(userId),
    updatedAt: Date.now(),
  });
  // Only delete the boardMembers doc if it actually exists (avoids Firestore rule null resource error)
  const memberRef = doc(db, 'boardMembers', `${boardId}_${userId}`);
  const snap = await getDoc(memberRef).catch(() => null);
  if (snap?.exists()) {
    await deleteDoc(memberRef).catch(() => {});
  }
}

// --- Invitations ---

export async function inviteMemberByEmail(
  board: Board,
  inviter: UserProfile,
  nameOrEmail: string,
  role: Exclude<MemberRole, 'owner'>,
  targetUid?: string
): Promise<{ status: 'added' | 'invited'; targetName?: string }> {
  if (board.privacy === 'private') {
    throw new Error('กระดานแบบส่วนตัวไม่สามารถเพิ่มสมาชิกได้ กรุณาเปลี่ยนเป็น "เพื่อนกลุ่ม" หรือ "สาธารณะ" ก่อน');
  }

  const cleanQuery = nameOrEmail.trim();
  const lowerQuery = cleanQuery.toLowerCase();
  if (!cleanQuery && !targetUid) throw new Error('กรุณาระบุชื่อผู้ใช้งานในระบบ');

  if (!db || board.id.startsWith('board-demo') || board.id.startsWith('board-')) {
    return { status: 'added', targetName: cleanQuery };
  }

  // Search registered users by uid, displayName, login nickname, memberId, studentId, or email
  const allUsersSnap = await getDocs(collection(db, 'users'));
  const allUsers = allUsersSnap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserProfile));

  const matchedClassmate = ALLOWED_CLASSMATES.find(
    (c) =>
      c.nickname.trim().toLowerCase() === lowerQuery ||
      (c.aliases || []).some((a) => a.trim().toLowerCase() === lowerQuery) ||
      c.studentId === cleanQuery
  );

  const targetUser = allUsers.find((u) => {
    if (u.uid === board.ownerId) return false;
    if (targetUid && u.uid === targetUid) return true;
    if (!lowerQuery) return false;
    const uName = (u.displayName || '').trim().toLowerCase();
    const uEmail = (u.email || '').trim().toLowerCase();
    const uBio = (u.bio || '').trim().toLowerCase();
    const uMemberId = (u.memberId || '').trim().toLowerCase();
    const uStudentId = (u.studentId || '').trim();
    return (
      uName === lowerQuery ||
      uEmail === lowerQuery ||
      uMemberId === lowerQuery ||
      (uStudentId && uStudentId === cleanQuery) ||
      (matchedClassmate && uMemberId === matchedClassmate.id.toLowerCase()) ||
      (uEmail && uEmail.includes(`@${lowerQuery})`)) ||
      (uBio && uBio.includes(`@${lowerQuery}`))
    );
  });

  const now = Date.now();
  const roleLabel = getMemberRoleLabel(role);

  if (targetUser) {
    const memberId = `${board.id}_${targetUser.uid}`;

    const memberPayload: BoardMember = {
      id: memberId,
      boardId: board.id,
      userId: targetUser.uid,
      email: targetUser.email || '',
      displayName: targetUser.displayName,
      photoURL: targetUser.photoURL || '',
      role,
      isSuspended: false,
      joinedAt: now,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'boardMembers', memberId), memberPayload);
    batch.update(doc(db, 'boards', board.id), {
      memberIds: arrayUnion(targetUser.uid),
      suspendedUserIds: arrayRemove(targetUser.uid),
      removedUserIds: arrayRemove(targetUser.uid),
      updatedAt: now,
    });
    batch.set(doc(collection(db, 'notifications')), {
      userId: targetUser.uid,
      type: 'invite',
      title: 'คุณถูกเพิ่มเข้ากระดานเพื่อนกลุ่ม',
      message: `${inviter.displayName} เพิ่มคุณเข้ากระดาน "${board.title}" (สิทธิ์: ${roleLabel})`,
      boardId: board.id,
      actorName: inviter.displayName,
      actorPhoto: inviter.photoURL || '',
      read: false,
      createdAt: now,
    });
    await batch.commit();

    return { status: 'added', targetName: targetUser.displayName };
  }

  if (!cleanQuery.includes('@')) {
    throw new Error(`ไม่พบชื่อผู้ใช้งาน "${cleanQuery}" ในระบบ กรุณาตรวจสอบตัวสะกดอีกครั้ง`);
  }

  // Email user not registered yet: create a pending invitation
  const invPayload: Omit<Invitation, 'id'> = {
    boardId: board.id,
    boardTitle: board.title,
    invitedBy: inviter.uid,
    invitedByName: inviter.displayName,
    invitedEmail: lowerQuery,
    role,
    status: 'pending',
    createdAt: now,
  };
  await addDoc(collection(db, 'invitations'), invPayload);

  return { status: 'invited', targetName: cleanQuery };
}

export async function acceptPendingInvitationsForUser(user: UserProfile): Promise<void> {
  if (!db || !user.email || !user.email.includes('@') || user.email.endsWith('@member.tackipad.app')) {
    return;
  }

  const invSnap = await getDocs(
    query(
      collection(db, 'invitations'),
      where('invitedEmail', '==', user.email.toLowerCase()),
      where('status', '==', 'pending')
    )
  );

  if (invSnap.empty) return;

  const now = Date.now();
  const batch = writeBatch(db);

  invSnap.docs.forEach((invDoc) => {
    const inv = invDoc.data() as Invitation;
    const memberId = `${inv.boardId}_${user.uid}`;
    batch.set(doc(db!, 'boardMembers', memberId), {
      id: memberId,
      boardId: inv.boardId,
      userId: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL || '',
      role: inv.role,
      joinedAt: now,
    });
    batch.update(doc(db!, 'boards', inv.boardId), {
      memberIds: arrayUnion(user.uid),
      updatedAt: now,
    });
    batch.update(invDoc.ref, { status: 'accepted' });
  });

  await batch.commit();
}

// --- Comments ---

// --- Comments (Shared per-board listener + 0ms instant optimistic updates) ---

interface BoardCommentPoolEntry {
  remoteMap: Map<string, PostComment>;
  optimisticPending: Map<string, PostComment>;
  optimisticDeleted: Set<string>;
  postListeners: Map<string, Set<(comments: PostComment[]) => void>>;
  unsubFirestore: (() => void) | null;
}

const boardCommentPools = new Map<string, BoardCommentPoolEntry>();

function emitPostCommentsForPool(pool: BoardCommentPoolEntry, targetPostId?: string) {
  const merged = new Map<string, PostComment>(pool.remoteMap);
  pool.optimisticPending.forEach((c, id) => merged.set(id, c));
  pool.optimisticDeleted.forEach((id) => merged.delete(id));

  const allComments = Array.from(merged.values());

  pool.postListeners.forEach((callbacks, pid) => {
    if (targetPostId && pid !== targetPostId) return;
    const list = allComments
      .filter((c) => c.postId === pid)
      .sort((a, b) => a.createdAt - b.createdAt);
    callbacks.forEach((cb) => cb(list));
  });
}

function getOrCreateBoardCommentPool(boardId: string): BoardCommentPoolEntry {
  let pool = boardCommentPools.get(boardId);
  if (pool) return pool;

  pool = {
    remoteMap: new Map(),
    optimisticPending: new Map(),
    optimisticDeleted: new Set(),
    postListeners: new Map(),
    unsubFirestore: null,
  };
  boardCommentPools.set(boardId, pool);

  if (db) {
    // Querying by boardId aligns 100% with firestore.rules canReadBoardById(resource.data.boardId)
    const q = query(collection(db, 'comments'), where('boardId', '==', boardId));
    pool.unsubFirestore = onSnapshot(
      q,
      (snapshot) => {
        const currentPool = boardCommentPools.get(boardId);
        if (!currentPool) return;
        const nextRemote = new Map<string, PostComment>();
        snapshot.docs.forEach((d) => {
          const item = { id: d.id, ...d.data() } as PostComment;
          nextRemote.set(item.id, item);
          // Once server confirms a pending optimistic comment, clear it from pending map
          currentPool.optimisticPending.delete(item.id);
        });
        // Clear deleted IDs that are now gone from remote
        Array.from(currentPool.optimisticDeleted).forEach((delId) => {
          if (!nextRemote.has(delId)) {
            currentPool.optimisticDeleted.delete(delId);
          }
        });
        currentPool.remoteMap = nextRemote;
        emitPostCommentsForPool(currentPool);
      },
      (err) => {
        console.warn('[TackiPad] Comments listener fallback:', err);
      }
    );
  }

  return pool;
}

export function subscribeToPostComments(
  postId: string,
  callback: (comments: PostComment[]) => void,
  boardId?: string
) {
  if (
    !db ||
    postId.startsWith('post-') ||
    (boardId && (boardId.startsWith('board-demo') || boardId.startsWith('board-')))
  ) {
    callback(mockStore.getComments(postId));
    return mockStore.subscribe(() => callback(mockStore.getComments(postId)));
  }

  if (boardId) {
    const pool = getOrCreateBoardCommentPool(boardId);
    let setForPost = pool.postListeners.get(postId);
    if (!setForPost) {
      setForPost = new Set();
      pool.postListeners.set(postId, setForPost);
    }
    setForPost.add(callback);

    // Emit current cached + optimistic comments immediately
    emitPostCommentsForPool(pool, postId);

    return () => {
      const currentPool = boardCommentPools.get(boardId);
      if (!currentPool) return;
      const listeners = currentPool.postListeners.get(postId);
      if (listeners) {
        listeners.delete(callback);
        if (listeners.size === 0) {
          currentPool.postListeners.delete(postId);
        }
      }
      if (currentPool.postListeners.size === 0) {
        currentPool.unsubFirestore?.();
        boardCommentPools.delete(boardId);
      }
    };
  }

  const q = query(collection(db, 'comments'), where('postId', '==', postId));
  return onSnapshot(
    q,
    (snapshot) => {
      const comments = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as PostComment));
      comments.sort((a, b) => a.createdAt - b.createdAt);
      callback(comments);
    },
    () => callback([])
  );
}

export interface AddCommentContext {
  parentId?: string;
  replyToUserId?: string;
  replyToUserName?: string;
  postAuthorId?: string;
  postAuthorName?: string;
  postTitle?: string;
}

async function resolveNotificationTargetUids(
  directUid?: string,
  targetName?: string,
  excludeUid?: string,
  excludeName?: string
): Promise<string[]> {
  if (!db) return [];
  const cleanTargetName = targetName?.trim() || '';
  const cleanExcludeName = excludeName?.trim() || '';

  if (cleanTargetName && cleanExcludeName && cleanTargetName === cleanExcludeName) {
    return [];
  }

  const uids = new Set<string>();
  if (directUid && directUid !== excludeUid) {
    uids.add(directUid);
  }

  if (cleanTargetName) {
    try {
      const snap = await getDocs(
        query(collection(db, 'users'), where('displayName', '==', cleanTargetName))
      );
      snap.docs.forEach((d) => {
        if (d.id && d.id !== excludeUid) {
          uids.add(d.id);
        }
      });
    } catch {
      // Ignore user lookup failure; directUid is still used
    }
  }

  return Array.from(uids);
}

async function dispatchCommentNotifications(params: {
  boardId: string;
  postId: string;
  commenter: UserProfile;
  content: string;
  context?: AddCommentContext;
  createdAt: number;
}): Promise<void> {
  const { boardId, postId, commenter, content, context, createdAt } = params;
  if (!db) return;

  let postAuthorId = context?.postAuthorId;
  let postAuthorName = context?.postAuthorName;
  let postTitle = context?.postTitle;

  if (!postAuthorId || !postTitle) {
    try {
      const postSnap = await getDoc(doc(db, 'posts', postId));
      if (postSnap.exists()) {
        const data = postSnap.data() as {
          authorId?: string;
          authorName?: string;
          title?: string;
          content?: string;
        };
        postAuthorId = postAuthorId || data.authorId;
        postAuthorName = postAuthorName || data.authorName;
        postTitle = postTitle || data.title || data.content?.slice(0, 40);
      }
    } catch {
      // Best-effort post lookup
    }
  }

  const postLabel = (postTitle || 'โพสต์').trim() || 'โพสต์';
  const snippet =
    content.length > 65 ? `${content.slice(0, 65).trim()}…` : content;
  const notifiedUids = new Set<string>();

  // 1. If replying to a specific comment, notify that comment's author first
  if (context?.parentId && (context.replyToUserId || context.replyToUserName)) {
    const replyTargetUids = await resolveNotificationTargetUids(
      context.replyToUserId,
      context.replyToUserName,
      commenter.uid,
      commenter.displayName
    );
    for (const targetUid of replyTargetUids) {
      notifiedUids.add(targetUid);
      await addDoc(collection(db, 'notifications'), {
        userId: targetUid,
        type: 'comment',
        title: `${commenter.displayName} ตอบกลับความคิดเห็นของคุณ`,
        message: `"${snippet}" ในโพสต์ "${postLabel}"`,
        boardId,
        postId,
        actorName: commenter.displayName,
        actorPhoto: commenter.photoURL || '',
        read: false,
        createdAt,
      }).catch(() => {});
    }
  }

  // 2. Notify the post author (if not the commenter and not already notified above)
  const postOwnerUids = await resolveNotificationTargetUids(
    postAuthorId,
    postAuthorName,
    commenter.uid,
    commenter.displayName
  );
  for (const ownerUid of postOwnerUids) {
    if (notifiedUids.has(ownerUid)) continue;
    notifiedUids.add(ownerUid);
    const isReply = Boolean(context?.parentId);
    await addDoc(collection(db, 'notifications'), {
      userId: ownerUid,
      type: 'comment',
      title: isReply
        ? `${commenter.displayName} ตอบกลับในโพสต์ของคุณ`
        : `${commenter.displayName} ตอบกลับโพสต์ของคุณ`,
      message:
        isReply && context?.replyToUserName
          ? `ตอบกลับ @${context.replyToUserName}: "${snippet}" ใน "${postLabel}"`
          : `"${snippet}" ในโพสต์ "${postLabel}"`,
      boardId,
      postId,
      actorName: commenter.displayName,
      actorPhoto: commenter.photoURL || '',
      read: false,
      createdAt,
    }).catch(() => {});
  }
}

export async function addComment(
  boardId: string,
  postId: string,
  user: UserProfile,
  content: string,
  replyTo?: AddCommentContext
): Promise<PostComment> {
  const cleanContent = content.trim();
  const now = Date.now();
  const replyFields =
    replyTo?.parentId
      ? {
          parentId: replyTo.parentId,
          replyToUserName: replyTo.replyToUserName || '',
        }
      : {};

  if (
    !db ||
    postId.startsWith('post-') ||
    boardId.startsWith('board-demo') ||
    boardId.startsWith('board-')
  ) {
    mockStore.addComment(boardId, postId, user.uid, user.displayName, cleanContent);
    if (replyTo?.postAuthorId && replyTo.postAuthorId !== user.uid) {
      const postLabel = (replyTo.postTitle || 'โพสต์').trim();
      const snippet = cleanContent.length > 65 ? `${cleanContent.slice(0, 65)}…` : cleanContent;
      mockStore.addNotification({
        userId: replyTo.postAuthorId,
        type: 'comment',
        title: `${user.displayName} ตอบกลับโพสต์ของคุณ`,
        message: `"${snippet}" ในโพสต์ "${postLabel}"`,
        boardId,
        postId,
        actorName: user.displayName,
        actorPhoto: user.photoURL || '',
      });
    }
    return {
      id: `comment-${now}`,
      boardId,
      postId,
      userId: user.uid,
      userName: user.displayName,
      userPhoto: user.photoURL || '',
      content: cleanContent,
      ...replyFields,
      createdAt: now,
      updatedAt: now,
    };
  }

  const commentRef = doc(collection(db, 'comments'));
  const newComment: PostComment = {
    id: commentRef.id,
    boardId,
    postId,
    userId: user.uid,
    userName: user.displayName,
    userPhoto: user.photoURL || '',
    content: cleanContent,
    ...replyFields,
    createdAt: now,
    updatedAt: now,
  };

  // 1. Emit 0ms instant optimistic update to all active UI subscribers
  const pool = getOrCreateBoardCommentPool(boardId);
  pool.optimisticPending.set(newComment.id, newComment);
  emitPostCommentsForPool(pool, postId);

  try {
    await setDoc(commentRef, {
      ...newComment,
      updatedAt: now,
    });
    await updateDoc(doc(db, 'posts', postId), {
      commentCount: increment(1),
      updatedAt: now,
    }).catch(() => {});

    // 2. Dispatch real-time bell & browser notification to post owner / comment author
    void dispatchCommentNotifications({
      boardId,
      postId,
      commenter: user,
      content: cleanContent,
      context: replyTo,
      createdAt: now,
    });

    return newComment;
  } catch (err) {
    // Rollback optimistic update if Firestore write fails
    pool.optimisticPending.delete(newComment.id);
    emitPostCommentsForPool(pool, postId);
    throw err;
  }
}

export async function deleteComment(
  postId: string,
  commentId: string,
  boardId?: string
): Promise<void> {
  if (!db || postId.startsWith('post-')) {
    return;
  }

  const pool = boardId ? boardCommentPools.get(boardId) : undefined;
  if (pool) {
    pool.optimisticDeleted.add(commentId);
    pool.optimisticPending.delete(commentId);
    emitPostCommentsForPool(pool, postId);
  }

  try {
    await deleteDoc(doc(db, 'comments', commentId));
    await updateDoc(doc(db, 'posts', postId), {
      commentCount: increment(-1),
      updatedAt: Date.now(),
    }).catch(() => {});
  } catch (err) {
    if (pool) {
      pool.optimisticDeleted.delete(commentId);
      emitPostCommentsForPool(pool, postId);
    }
    throw err;
  }
}

// --- Reactions ---

export function subscribeToBoardReactions(
  boardId: string,
  callback: (reactions: PostReaction[]) => void,
  onError?: (err: Error) => void
) {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    callback(mockStore.getReactions(boardId));
    return mockStore.subscribe(() => callback(mockStore.getReactions(boardId)));
  }

  const q = query(collection(db, 'reactions'), where('boardId', '==', boardId));
  return onSnapshot(
    q,
    (snapshot) => {
      const reactions = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as PostReaction));
      callback(reactions);
    },
    (err) => onError?.(err)
  );
}

function encodeReactionId(postId: string, userId: string, type: string): string {
  if (/^[a-zA-Z0-9_-]+$/.test(type)) {
    return `${postId}_${userId}_${type}`;
  }
  const hex = Array.from(type)
    .map((ch) => ch.codePointAt(0)?.toString(16) || '')
    .join('-');
  return `${postId}_${userId}_e_${hex}`;
}

export async function toggleReaction(
  boardId: string,
  postId: string,
  userId: string,
  type: ReactionType,
  existingReaction?: PostReaction,
  userName?: string
): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.toggleReaction(boardId, postId, userId, type);
    return;
  }

  const reactionId = existingReaction?.id || encodeReactionId(postId, userId, type);
  const reactionRef = doc(db, 'reactions', reactionId);
  const postRef = doc(db, 'posts', postId);
  const countField = new FieldPath('reactionCounts', type);
  const now = Date.now();

  if (existingReaction) {
    await deleteDoc(reactionRef);
    await updateDoc(postRef, countField, increment(-1), 'updatedAt', now);
  } else {
    await setDoc(reactionRef, {
      id: reactionId,
      boardId,
      postId,
      userId,
      ...(userName ? { userName } : {}),
      type,
      createdAt: now,
    });
    await updateDoc(postRef, countField, increment(1), 'updatedAt', now);
  }
}

export async function toggleCommentReaction(
  boardId: string,
  postId: string,
  commentId: string,
  user: UserProfile,
  type: ReactionType,
  existingReaction?: PostReaction
): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return;
  }

  const reactionId = existingReaction?.id || `cmt_${commentId}_${user.uid}`;
  const reactionRef = doc(db, 'reactions', reactionId);
  const now = Date.now();

  if (existingReaction && existingReaction.type === type) {
    await deleteDoc(reactionRef);
  } else {
    await setDoc(reactionRef, {
      id: reactionId,
      boardId,
      postId,
      commentId,
      userId: user.uid,
      userName: user.displayName,
      type,
      createdAt: now,
    });
  }
}

// --- Notifications (pooled per userId to eliminate duplicate reads across header/background watchers) ---

interface NotificationPoolEntry {
  listeners: Set<(items: AppNotification[]) => void>;
  latest: AppNotification[];
  hasData: boolean;
  unsubFirestore: (() => void) | null;
  cleanupTimer: number | null;
}

const notificationPools = new Map<string, NotificationPoolEntry>();

export function subscribeToNotifications(
  userId: string,
  callback: (items: AppNotification[]) => void
) {
  if (!db || userId.startsWith('demo-')) {
    callback(mockStore.getNotifications(userId));
    return mockStore.subscribe(() => callback(mockStore.getNotifications(userId)));
  }

  let pool = notificationPools.get(userId);
  if (!pool) {
    pool = {
      listeners: new Set(),
      latest: [],
      hasData: false,
      unsubFirestore: null,
      cleanupTimer: null,
    };
    notificationPools.set(userId, pool);
  }

  if (pool.cleanupTimer !== null) {
    window.clearTimeout(pool.cleanupTimer);
    pool.cleanupTimer = null;
  }

  pool.listeners.add(callback);
  if (pool.hasData) {
    callback(pool.latest);
  }

  if (!pool.unsubFirestore) {
    const activePool = pool;
    const q = query(collection(db, 'notifications'), where('userId', '==', userId));
    activePool.unsubFirestore = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as AppNotification));
      items.sort((a, b) => b.createdAt - a.createdAt);
      activePool.latest = items;
      activePool.hasData = true;
      activePool.listeners.forEach((fn) => fn(items));
    });
  }

  return () => {
    const entry = notificationPools.get(userId);
    if (!entry) return;
    entry.listeners.delete(callback);
    if (entry.listeners.size === 0 && entry.unsubFirestore) {
      entry.cleanupTimer = window.setTimeout(() => {
        entry.cleanupTimer = null;
        if (entry.listeners.size === 0) {
          entry.unsubFirestore?.();
          entry.unsubFirestore = null;
          notificationPools.delete(userId);
        }
      }, SHARED_LISTENER_GRACE_MS);
    }
  };
}

export async function markNotificationRead(id: string): Promise<void> {
  if (!db || id.startsWith('notif-')) {
    mockStore.markNotificationRead(id);
    return;
  }
  await updateDoc(doc(db, 'notifications', id), { read: true });
}

export async function markAllNotificationsRead(items: AppNotification[]): Promise<void> {
  if (!db || items.some((i) => i.id.startsWith('notif-'))) {
    mockStore.markAllNotificationsRead();
    return;
  }
  const firestore = db;
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  const batch = writeBatch(firestore);
  unread.forEach((n) => batch.update(doc(firestore, 'notifications', n.id), { read: true }));
  await batch.commit();
}

export async function deleteNotification(id: string): Promise<void> {
  if (!db || id.startsWith('notif-')) {
    mockStore.deleteNotification(id);
    return;
  }
  await deleteDoc(doc(db, 'notifications', id));
}

export async function deleteAllNotifications(items: AppNotification[]): Promise<void> {
  if (items.length === 0) return;
  if (!db || items.some((i) => i.id.startsWith('notif-'))) {
    mockStore.clearAllNotifications();
    return;
  }
  const firestore = db;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestore);
    chunk.forEach((n) => batch.delete(doc(firestore, 'notifications', n.id)));
    await batch.commit();
  }
}
