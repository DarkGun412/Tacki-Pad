import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  getDocs,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, isStorageEnabled, storage } from '../config/firebase';
import {
  Board,
  BoardBackgroundPattern,
  BoardLayout,
  BoardMember,
  BoardMilestone,
  BoardTemplate,
  Post,
  PrivacyLevel,
  UserProfile,
} from '../types';
import { mockStore } from './mockStore';
import { cleanupBoardChat } from './boardChatService';
import {
  getPreferredImageDataUrl,
  isCloudinaryEnabled,
  optimizeImageToBlob,
  uploadToCloudinary,
} from './cloudinaryService';

export interface CreateBoardInput {
  title: string;
  description: string;
  icon: string;
  coverColor: string;
  backgroundColor: string;
  backgroundImage?: string;
  backgroundPattern?: BoardBackgroundPattern;
  backgroundOpacity?: number;
  backgroundTint?: string;
  backgroundTintIntensity?: number;
  layout: BoardLayout;
  privacy: PrivacyLevel;
  columns?: string[];
  folderId?: string | null;
  tags?: string[];
}

export function subscribeToUserBoards(
  userId: string,
  callback: (boards: Board[]) => void,
  onError?: (err: Error) => void,
  isSuperAdmin = false,
  onSuperAdminRuleBlocked?: (blocked: boolean) => void
) {
  if (!db || userId.startsWith('demo-')) {
    onSuperAdminRuleBlocked?.(false);
    const readMock = () => (isSuperAdmin ? mockStore.getBoards() : mockStore.getBoards(userId));
    callback(readMock());
    return mockStore.subscribe(() => callback(readMock()));
  }

  const startStandardSubscription = () => {
    // Firestore Security Rules require list queries to statically prove every returned board
    // satisfies canReadBoard(resource.data):
    // 1. ownerId == userId (all boards owned by the current user, including 'private')
    // 2. privacy == 'public' (all public boards)
    // 3. boardMembers where userId == userId -> single-doc listeners for 'link' ("เพื่อนกลุ่ม") boards
    //    (evaluates canReadBoard per document and requires zero composite indexes)
    const ownedQ = query(collection(db!, 'boards'), where('ownerId', '==', userId));
    const publicQ = query(collection(db!, 'boards'), where('privacy', '==', 'public'));
    const membershipsQ = query(collection(db!, 'boardMembers'), where('userId', '==', userId));

    let ownedBoards: Board[] = [];
    let publicBoards: Board[] = [];
    const groupBoardsMap = new Map<string, Board>();
    const groupBoardUnsubs = new Map<string, () => void>();
    let disposed = false;

    const emitMerged = () => {
      if (disposed) return;
      const map = new Map<string, Board>();
      publicBoards.forEach((b) => map.set(b.id, b));
      groupBoardsMap.forEach((b) => map.set(b.id, b));
      ownedBoards.forEach((b) => map.set(b.id, b));
      const merged = Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
      callback(merged);
    };

    const unsubOwned = onSnapshot(
      ownedQ,
      (snapshot) => {
        ownedBoards = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Board));
        emitMerged();
      },
      (err) => onError?.(err)
    );

    const unsubPublic = onSnapshot(
      publicQ,
      (snapshot) => {
        publicBoards = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Board));
        emitMerged();
      },
      (err) => onError?.(err)
    );

    const unsubMemberships = onSnapshot(
      membershipsQ,
      (snapshot) => {
        if (disposed) return;
        const activeGroupBoardIds = new Set<string>();
        snapshot.docs.forEach((d) => {
          const data = d.data() as Partial<BoardMember>;
          if (data.boardId && data.role !== 'owner' && !data.isSuspended) {
            activeGroupBoardIds.add(data.boardId);
          }
        });

        let removedAny = false;
        groupBoardUnsubs.forEach((unsub, bId) => {
          if (!activeGroupBoardIds.has(bId)) {
            unsub();
            groupBoardUnsubs.delete(bId);
            if (groupBoardsMap.delete(bId)) removedAny = true;
          }
        });
        if (removedAny) emitMerged();

        activeGroupBoardIds.forEach((bId) => {
          if (groupBoardUnsubs.has(bId)) return;
          const unsubBoard = onSnapshot(
            doc(db!, 'boards', bId),
            (boardSnap) => {
              if (disposed) return;
              if (boardSnap.exists()) {
                groupBoardsMap.set(bId, { id: boardSnap.id, ...boardSnap.data() } as Board);
              } else {
                groupBoardsMap.delete(bId);
              }
              emitMerged();
            },
            () => {
              // If the owner later switched this board to 'private' or revoked access,
              // drop it silently instead of showing a permissions error banner.
              if (groupBoardsMap.delete(bId)) {
                emitMerged();
              }
            }
          );
          groupBoardUnsubs.set(bId, unsubBoard);
        });
      },
      () => {
        // Ignore transient membership query errors
      }
    );

    return () => {
      disposed = true;
      unsubOwned();
      unsubPublic();
      unsubMemberships();
      groupBoardUnsubs.forEach((unsub) => unsub());
      groupBoardUnsubs.clear();
      groupBoardsMap.clear();
    };
  };

  // Exclusively for "กันต์" (workspace super admin): subscribe to ALL boards across every user
  if (isSuperAdmin) {
    let fallbackUnsub: (() => void) | null = null;
    const unsubAll = onSnapshot(
      collection(db, 'boards'),
      (snapshot) => {
        onSuperAdminRuleBlocked?.(false);
        const all = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() } as Board))
          .sort((a, b) => b.updatedAt - a.updatedAt);
        callback(all);
      },
      (err) => {
        // Updated firestore.rules hasn't been published on Firebase Console yet; fall back cleanly and signal UI
        onSuperAdminRuleBlocked?.(true);
        if (!fallbackUnsub) {
          fallbackUnsub = startStandardSubscription();
        } else {
          onError?.(err);
        }
      }
    );

    return () => {
      unsubAll();
      fallbackUnsub?.();
    };
  }

  onSuperAdminRuleBlocked?.(false);
  return startStandardSubscription();
}

export function subscribeToPublicBoards(
  callback: (boards: Board[]) => void,
  onError?: (err: Error) => void
) {
  if (!db) {
    const list = mockStore.getBoards().filter((b) => b.privacy === 'public' && !b.isTrashed);
    callback(list);
    return mockStore.subscribe(() => {
      callback(mockStore.getBoards().filter((b) => b.privacy === 'public' && !b.isTrashed));
    });
  }

  const q = query(collection(db, 'boards'), where('privacy', '==', 'public'));
  return onSnapshot(
    q,
    (snapshot) => {
      const boards = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() } as Board))
        .filter((b) => !b.isTrashed);
      boards.sort((a, b) => b.updatedAt - a.updatedAt);
      callback(boards);
    },
    (err) => onError?.(err)
  );
}

export function subscribeToBoard(
  boardId: string,
  callback: (board: Board | null) => void,
  onError?: (err: Error) => void
) {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    const b = mockStore.getBoard(boardId);
    if (b || !db) {
      callback(b);
      return mockStore.subscribe(() => callback(mockStore.getBoard(boardId)));
    }
  }

  const boardRef = doc(db, 'boards', boardId);
  return onSnapshot(
    boardRef,
    (snap) => {
      if (!snap.exists()) {
        callback(null);
      } else {
        callback({ id: snap.id, ...snap.data() } as Board);
      }
    },
    (err) => onError?.(err)
  );
}

export function subscribeToUserFavorites(
  userId: string,
  callback: (favoriteIds: string[]) => void
) {
  if (!db || userId.startsWith('demo-')) {
    callback(mockStore.getFavorites(userId));
    return mockStore.subscribe(() => callback(mockStore.getFavorites(userId)));
  }

  const favRef = doc(db, 'userFavorites', userId);
  return onSnapshot(favRef, (snap) => {
    if (!snap.exists()) {
      callback([]);
    } else {
      callback((snap.data().boardIds as string[]) || []);
    }
  });
}

export async function toggleFavoriteBoard(
  userId: string,
  boardId: string,
  currentFavorites: string[]
): Promise<void> {
  if (!db || userId.startsWith('demo-')) {
    mockStore.toggleFavorite(userId, boardId);
    return;
  }

  const favRef = doc(db, 'userFavorites', userId);
  const exists = currentFavorites.includes(boardId);
  const next = exists
    ? currentFavorites.filter((id) => id !== boardId)
    : [...currentFavorites, boardId];
  await setDoc(favRef, { boardIds: next, updatedAt: Date.now() }, { merge: true });
}

export async function createBoard(
  input: CreateBoardInput,
  user: UserProfile,
  template?: BoardTemplate
): Promise<string> {
  const resolvedPattern: BoardBackgroundPattern =
    input.backgroundPattern || (input.backgroundImage ? 'custom' : 'none');
  const resolvedOpacity =
    resolvedPattern === 'none' ? 0 : (input.backgroundOpacity ?? 18);
  const resolvedTint = input.backgroundTint || 'default';
  const resolvedTintIntensity =
    resolvedTint === 'default' ? 0 : (input.backgroundTintIntensity ?? 0);

  if (!db || user.uid.startsWith('demo-')) {
    const newId = mockStore.createBoard({
      title: input.title.trim() || 'กระดานไม่มีชื่อ',
      description: input.description.trim(),
      icon: input.icon || 'sparkles',
      coverColor: input.coverColor,
      backgroundColor: input.backgroundColor,
      backgroundImage: input.backgroundImage || '',
      backgroundPattern: resolvedPattern,
      backgroundOpacity: resolvedOpacity,
      backgroundTint: resolvedTint,
      backgroundTintIntensity: resolvedTintIntensity,
      layout: input.layout,
      privacy: input.privacy,
      ownerId: user.uid,
      ownerName: user.displayName,
      ownerPhoto: user.photoURL || '',
      columns:
        input.columns && input.columns.length > 0
          ? input.columns
          : input.layout === 'column'
          ? ['รอดำเนินการ', 'กำลังทำ', 'เสร็จสิ้น']
          : [],
      folderId: input.folderId ?? null,
      tags: input.tags ?? [],
    });

    if (template?.samplePosts) {
      const todayD = new Date();
      const todayKey = `${todayD.getFullYear()}-${String(todayD.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(todayD.getDate()).padStart(2, '0')}`;
      const isCalendarTemplate = input.layout === 'calendar';
      const isTimelineTemplate = input.layout === 'timeline';
      template.samplePosts.forEach((sample, idx) => {
        mockStore.createPost({
          boardId: newId,
          type: sample.type,
          title: sample.title,
          content: sample.content,
          color: sample.color,
          columnName: sample.columnName || '',
          isCalendarNote: isCalendarTemplate,
          isTimelineNote: isTimelineTemplate,
          milestoneId: isTimelineTemplate ? `ms-${idx + 1}` : '',
          scheduledDate: isCalendarTemplate || isTimelineTemplate ? todayKey : '',
          position: sample.position || { x: 60 + idx * 320, y: 60 },
          order: idx,
          authorId: user.uid,
          authorName: user.displayName,
          authorPhoto: user.photoURL || '',
        });
      });
    }

    return newId;
  }

  const now = Date.now();
  const sampleCount = template?.samplePosts?.length ?? 0;

  const boardPayload: Omit<Board, 'id'> = {
    title: input.title.trim(),
    description: input.description.trim(),
    icon: input.icon || 'sparkles',
    coverColor: input.coverColor,
    backgroundColor: input.backgroundColor,
    backgroundImage: input.backgroundImage || '',
    backgroundPattern: resolvedPattern,
    backgroundOpacity: resolvedOpacity,
    backgroundTint: resolvedTint,
    backgroundTintIntensity: resolvedTintIntensity,
    layout: input.layout,
    privacy: input.privacy,
    ownerId: user.uid,
    ownerName: user.displayName,
    ownerPhoto: user.photoURL || '',
    columns:
      input.columns && input.columns.length > 0
        ? input.columns
        : input.layout === 'column'
        ? ['รอดำเนินการ', 'กำลังทำ', 'เสร็จสิ้น']
        : [],
    milestones:
      input.layout === 'timeline'
        ? [
            {
              id: 'ms-1',
              title: 'ระยะที่ 1 — วางแผนและออกแบบ',
              status: 'active',
              color: 'sky',
              order: 0,
            },
            {
              id: 'ms-2',
              title: 'ระยะที่ 2 — พัฒนาและทดสอบ',
              status: 'upcoming',
              color: 'indigo',
              order: 1,
            },
          ]
        : [],
    folderId: input.folderId ?? null,
    tags: input.tags ?? [],
    isTrashed: false,
    memberIds: [user.uid],
    postCount: sampleCount,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await addDoc(collection(db, 'boards'), boardPayload);

  // Create owner membership record
  const memberId = `${docRef.id}_${user.uid}`;
  const memberPayload: BoardMember = {
    id: memberId,
    boardId: docRef.id,
    userId: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL || '',
    role: 'owner',
    joinedAt: now,
  };
  await setDoc(doc(db, 'boardMembers', memberId), memberPayload);

  // Create sample posts if created from a template
  const firestore = db;
  if (template?.samplePosts && template.samplePosts.length > 0) {
    const todayD = new Date();
    const todayKey = `${todayD.getFullYear()}-${String(todayD.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(todayD.getDate()).padStart(2, '0')}`;
    const isCalendarTemplate = input.layout === 'calendar';
    const isTimelineTemplate = input.layout === 'timeline';
    const batch = writeBatch(firestore);
    template.samplePosts.forEach((sample, idx) => {
      const postRef = doc(collection(firestore, 'posts'));
      batch.set(postRef, {
        boardId: docRef.id,
        type: sample.type,
        title: sample.title,
        content: sample.content,
        color: sample.color,
        columnName: sample.columnName || '',
        isCalendarNote: isCalendarTemplate,
        isTimelineNote: isTimelineTemplate,
        milestoneId: isTimelineTemplate ? `ms-${idx + 1}` : '',
        scheduledDate: isCalendarTemplate || isTimelineTemplate ? todayKey : '',
        position: sample.position || { x: 60 + idx * 320, y: 60 },
        order: idx,
        authorId: user.uid,
        authorName: user.displayName,
        authorPhoto: user.photoURL || '',
        reactionCounts: { like: 0, love: 0, idea: 0, celebrate: 0 },
        commentCount: 0,
        createdAt: now + idx,
        updatedAt: now + idx,
      });
    });
    await batch.commit();
  }

  return docRef.id;
}

export async function updateBoard(
  boardId: string,
  updates: Partial<Omit<Board, 'id' | 'ownerId' | 'createdAt'>>
): Promise<void> {
  const cleanUpdates = Object.fromEntries(
    Object.entries(updates).filter(([, value]) => value !== undefined)
  ) as Partial<Omit<Board, 'id' | 'ownerId' | 'createdAt'>>;

  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.updateBoard(boardId, cleanUpdates);
    return;
  }
  await updateDoc(doc(db, 'boards', boardId), {
    ...cleanUpdates,
    updatedAt: Date.now(),
  });
}

export async function trashBoard(boardId: string): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.trashBoard(boardId);
    return;
  }
  await updateDoc(doc(db, 'boards', boardId), {
    isTrashed: true,
    trashedAt: Date.now(),
    updatedAt: Date.now(),
  });
}

export async function restoreBoard(boardId: string): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.restoreBoard(boardId);
    return;
  }
  await updateDoc(doc(db, 'boards', boardId), {
    isTrashed: false,
    trashedAt: null,
    updatedAt: Date.now(),
  });
}

export async function deleteBoardPermanently(boardId: string): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.deleteBoardPermanent(boardId);
    void cleanupBoardChat(boardId);
    return;
  }
  const batch = writeBatch(db);

  const collectionsToClean = ['posts', 'comments', 'reactions', 'boardMembers', 'invitations'];
  for (const colName of collectionsToClean) {
    const snap = await getDocs(query(collection(db, colName), where('boardId', '==', boardId)));
    snap.docs.forEach((d) => batch.delete(d.ref));
  }

  batch.delete(doc(db, 'boards', boardId));
  await batch.commit();
  void cleanupBoardChat(boardId);
}

export interface DuplicateBoardOptions {
  /** New board title (defaults to `${source.title} (สำเนา)`) */
  title?: string;
  /** Copy regular board posts (masonry / column) */
  includeRegularPosts?: boolean;
  /** Copy timeline / signpost notes */
  includeTimelineNotes?: boolean;
  /** Copy calendar notes */
  includeCalendarNotes?: boolean;
  /** Privacy level for the duplicated board (defaults to 'private') */
  privacy?: PrivacyLevel;
  /** Destination folder ID owned by the current user (null = root) */
  folderId?: string | null;
  /** Optional already-loaded source posts to avoid an extra Firestore read */
  sourcePosts?: Post[];
}

export interface DuplicateBoardResult {
  boardId: string;
  copiedPostCount: number;
}

export async function duplicateBoard(
  source: Board,
  user: UserProfile,
  options: DuplicateBoardOptions = {}
): Promise<DuplicateBoardResult> {
  const nextTitle = (options.title || `${source.title} (สำเนา)`).trim() || `${source.title} (สำเนา)`;
  const includeRegular = Boolean(options.includeRegularPosts);
  const includeTimeline = Boolean(options.includeTimelineNotes);
  const includeCalendar = Boolean(options.includeCalendarNotes);
  const copyAnyPosts = includeRegular || includeTimeline || includeCalendar;
  const nextPrivacy: PrivacyLevel = options.privacy ?? 'private';
  const nextFolderId =
    options.folderId !== undefined
      ? options.folderId
      : source.ownerId === user.uid
      ? source.folderId ?? null
      : null;

  const copiedColumns = source.columns ? [...source.columns] : [];
  const copiedMilestones: BoardMilestone[] = (source.milestones || []).map((m, idx) => ({
    ...m,
    id: m.id || `ms-${idx + 1}`,
    order: m.order ?? idx,
  }));

  const filterPosts = (all: Post[]) =>
    all.filter((p) => {
      if (p.isCalendarNote) return includeCalendar;
      if (p.isTimelineNote) return includeTimeline;
      return includeRegular;
    });

  // Demo / offline mock store branch
  if (
    !db ||
    user.uid.startsWith('demo-') ||
    source.id.startsWith('board-demo') ||
    source.id.startsWith('board-')
  ) {
    const newId = mockStore.createBoard({
      title: nextTitle,
      description: source.description || '',
      icon: source.icon || 'sparkles',
      coverColor: source.coverColor,
      backgroundColor: source.backgroundColor,
      backgroundImage: source.backgroundImage || '',
      backgroundPattern: source.backgroundPattern || (source.backgroundImage ? 'custom' : 'none'),
      backgroundOpacity: source.backgroundOpacity ?? 18,
      backgroundTint: source.backgroundTint || 'default',
      backgroundTintIntensity: source.backgroundTintIntensity ?? 0,
      layout: source.layout,
      privacy: nextPrivacy,
      defaultRole: source.defaultRole,
      ...(source.allowComments !== undefined ? { allowComments: source.allowComments } : {}),
      ...(source.allowReactions !== undefined ? { allowReactions: source.allowReactions } : {}),
      ownerId: user.uid,
      ownerName: user.displayName,
      ownerPhoto: user.photoURL || '',
      columns: copiedColumns,
      milestones: copiedMilestones,
      ...(source.whiteboardElements?.length
        ? { whiteboardElements: source.whiteboardElements.map((el) => ({ ...el })) }
        : {}),
      folderId: nextFolderId,
      tags: source.tags ? [...source.tags] : [],
    });

    let copiedPostCount = 0;
    if (copyAnyPosts) {
      const rawPosts = options.sourcePosts ?? mockStore.getPosts(source.id);
      const selected = filterPosts(rawPosts);
      selected.forEach((op, idx) => {
        mockStore.createPost({
          boardId: newId,
          type: op.type,
          title: op.title || '',
          content: op.content || '',
          contentHtml: op.contentHtml || '',
          color: op.color || 'default',
          mediaUrl: op.mediaUrl || '',
          mediaName: op.mediaName || '',
          mediaSize: op.mediaSize || 0,
          linkUrl: op.linkUrl || '',
          linkDomain: op.linkDomain || '',
          codeContent: op.codeContent || '',
          codeLanguage: op.codeLanguage || 'typescript',
          columnName: op.columnName || '',
          isCalendarNote: Boolean(op.isCalendarNote),
          isTimelineNote: Boolean(op.isTimelineNote),
          milestoneId: op.milestoneId || '',
          scheduledDate: op.scheduledDate || '',
          scheduledEndDate: op.scheduledEndDate || '',
          scheduledTime: op.scheduledTime || '',
          scheduledEndTime: op.scheduledEndTime || '',
          location: op.location || '',
          position: op.position ? { x: op.position.x, y: op.position.y } : { x: 40 + idx * 24, y: 40 },
          order: op.order ?? idx,
          authorId: user.uid,
          authorName: user.displayName,
          authorPhoto: user.photoURL || '',
        });
      });
      copiedPostCount = selected.length;
    }

    return { boardId: newId, copiedPostCount };
  }

  // Gather source posts before writing board so postCount is exact on creation
  let selectedPosts: Post[] = [];
  if (copyAnyPosts) {
    const rawPosts =
      options.sourcePosts ??
      (await getDocs(query(collection(db, 'posts'), where('boardId', '==', source.id)))).docs.map(
        (d) => ({ id: d.id, ...d.data() } as Post)
      );
    selectedPosts = filterPosts(rawPosts).sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0)
    );
  }

  const now = Date.now();
  const boardPayload: Omit<Board, 'id'> = {
    title: nextTitle,
    description: source.description || '',
    icon: source.icon || 'sparkles',
    coverColor: source.coverColor,
    backgroundColor: source.backgroundColor,
    backgroundImage: source.backgroundImage || '',
    backgroundPattern: source.backgroundPattern || (source.backgroundImage ? 'custom' : 'none'),
    backgroundOpacity: source.backgroundOpacity ?? 18,
    backgroundTint: source.backgroundTint || 'default',
    backgroundTintIntensity: source.backgroundTintIntensity ?? 0,
    layout: source.layout,
    privacy: nextPrivacy,
    ...(source.defaultRole ? { defaultRole: source.defaultRole } : {}),
    ...(source.allowComments !== undefined ? { allowComments: source.allowComments } : {}),
    ...(source.allowReactions !== undefined ? { allowReactions: source.allowReactions } : {}),
    ownerId: user.uid,
    ownerName: user.displayName,
    ownerPhoto: user.photoURL || '',
    columns: copiedColumns,
    milestones: copiedMilestones,
    ...(source.whiteboardElements?.length
      ? { whiteboardElements: source.whiteboardElements.map((el) => ({ ...el })) }
      : {}),
    folderId: nextFolderId,
    tags: source.tags ? [...source.tags] : [],
    isTrashed: false,
    memberIds: [user.uid],
    postCount: selectedPosts.length,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await addDoc(collection(db, 'boards'), boardPayload);

  // Create owner membership doc (allowed by firestore.rules: userId == auth.uid && role == 'owner')
  const memberId = `${docRef.id}_${user.uid}`;
  const memberPayload: BoardMember = {
    id: memberId,
    boardId: docRef.id,
    userId: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL || '',
    role: 'owner',
    joinedAt: now,
  };
  await setDoc(doc(db, 'boardMembers', memberId), memberPayload);

  // Batch-write copied posts in safe chunks (< 500 Firestore batch op limit)
  // authorId MUST match request.auth.uid per firestore.rules posts create policy
  const BATCH_LIMIT = 400;
  for (let i = 0; i < selectedPosts.length; i += BATCH_LIMIT) {
    const chunk = selectedPosts.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((op, offset) => {
      const idx = i + offset;
      const postRef = doc(collection(db!, 'posts'));
      const payload: Omit<Post, 'id'> = {
        boardId: docRef.id,
        type: op.type,
        title: op.title || '',
        content: op.content || '',
        ...(op.contentHtml ? { contentHtml: op.contentHtml } : {}),
        color: op.color || 'default',
        mediaUrl: op.mediaUrl || '',
        mediaName: op.mediaName || '',
        mediaSize: op.mediaSize || 0,
        linkUrl: op.linkUrl || '',
        linkDomain: op.linkDomain || '',
        codeContent: op.codeContent || '',
        codeLanguage: op.codeLanguage || 'typescript',
        columnName: op.columnName || '',
        isCalendarNote: Boolean(op.isCalendarNote),
        isTimelineNote: Boolean(op.isTimelineNote),
        milestoneId: op.milestoneId || '',
        scheduledDate: op.scheduledDate || '',
        scheduledEndDate: op.scheduledEndDate || '',
        scheduledTime: op.scheduledTime || '',
        scheduledEndTime: op.scheduledEndTime || '',
        location: op.location || '',
        position: op.position
          ? { x: op.position.x, y: op.position.y }
          : { x: 40 + (idx % 6) * 40, y: 40 + Math.floor(idx / 6) * 40 },
        order: op.order ?? idx,
        authorId: user.uid,
        authorName: user.displayName,
        authorPhoto: user.photoURL || '',
        reactionCounts: { like: 0, love: 0, idea: 0, celebrate: 0 },
        commentCount: 0,
        createdAt: now + idx,
        updatedAt: now + idx,
      };
      batch.set(postRef, payload);
    });
    await batch.commit();
  }

  return { boardId: docRef.id, copiedPostCount: selectedPosts.length };
}

export async function bumpBoardPostCount(boardId: string, delta: number): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) return;
  await updateDoc(doc(db, 'boards', boardId), {
    postCount: increment(delta),
    updatedAt: Date.now(),
  });
}

function compressBackgroundImage(file: File, maxDim = 1440, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = getPreferredImageDataUrl(canvas, quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    };
    img.src = objectUrl;
  });
}

export async function uploadBoardBackground(boardId: string, file: File): Promise<string> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return compressBackgroundImage(file);
  }
  if (isCloudinaryEnabled) {
    try {
      const { blob, filename } = await optimizeImageToBlob(file, {
        maxDim: 1920,
        quality: 0.82,
      });
      const uploaded = await uploadToCloudinary(blob, {
        folder: 'tackipad/backgrounds',
        filename,
        resourceType: 'image',
      });
      return uploaded.url;
    } catch {
      // Fallback to compact inline Data URL if Cloudinary fails
    }
  }
  if (!isStorageEnabled || !storage) {
    let dataUrl = await compressBackgroundImage(file, 1440, 0.78);
    if (dataUrl.length > 720_000) {
      dataUrl = await compressBackgroundImage(file, 1024, 0.68);
    }
    return dataUrl;
  }
  try {
    const storageRef = ref(storage, `boards/${boardId}/bg_${Date.now()}_${file.name}`);
    await uploadBytes(storageRef, file);
    return getDownloadURL(storageRef);
  } catch {
    return compressBackgroundImage(file, 1024, 0.7);
  }
}
