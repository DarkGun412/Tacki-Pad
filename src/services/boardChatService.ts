import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldValue,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { PostType, UserProfile } from '../types';
import {
  getPreferredImageDataUrl,
  isCloudinaryEnabled,
  optimizeImageToBlob,
  uploadToCloudinary,
} from './cloudinaryService';

export interface BoardChatMention {
  userId: string;
  displayName: string;
}

export interface BoardChatReplyRef {
  id: string;
  userId: string;
  userName: string;
  text: string;
  hasImage?: boolean;
}

export interface BoardChatPostRef {
  id: string;
  title: string;
  type: PostType;
  color?: string;
}

export interface BoardChatMessage {
  id: string;
  boardId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  text: string;
  imageDataUrl?: string;
  replyTo?: BoardChatReplyRef;
  postRef?: BoardChatPostRef;
  mentions?: BoardChatMention[];
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  createdAt: number;
  editedAt?: number;
}

export interface BoardChatTypingUser {
  userId: string;
  displayName: string;
  updatedAt: number;
}

interface StoredBoardChatMessage {
  id: string;
  boardId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  text: string;
  imageDataUrl?: string;
  replyTo?: BoardChatReplyRef;
  postRef?: BoardChatPostRef;
  mentions?: BoardChatMention[];
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  serverCreatedAt?: Timestamp | number | null;
  clientCreatedAt?: number;
  editedAt?: Timestamp | number | null;
}

interface StoredTypingEntry {
  userId: string;
  displayName: string;
  lastTyped?: Timestamp | number | null;
}

const FIRESTORE_COLLECTION = 'workspaceConfig';
const MAX_MESSAGES = 180;
const MAX_IMAGE_MESSAGES = 12;
const MAX_TEXT_LENGTH = 1500;
const TYPING_TTL_MS = 6_500;
const TYPING_TICK_MS = 2_500;
const LOCAL_CHAT_EVENT = 'tackipad:board-chat-local';

// Track latest known per-board chat size so pruning only runs when actually near limits (avoids a wasted getDoc on every message)
const boardChatStats = new Map<string, { count: number; imageCount: number }>();

function isLocalBoard(boardId: string, userId?: string): boolean {
  return (
    !db ||
    boardId.startsWith('board-demo') ||
    boardId.startsWith('board-') ||
    Boolean(userId?.startsWith('demo-'))
  );
}

function localChatKey(boardId: string): string {
  return `tackipad_board_chat_${boardId}`;
}

function chatDocId(boardId: string): string {
  return `boardChat_${boardId}`;
}

function typingDocId(boardId: string): string {
  return `boardChatTyping_${boardId}`;
}

function toMillis(val: Timestamp | number | null | undefined): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return null;
}

function createMessageId(uid: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 10) || 'u';
  const rand = Math.random().toString(36).slice(2, 8);
  return `m_${Date.now().toString(36)}_${safeUid}_${rand}`;
}

function sanitizeReactions(
  raw: Record<string, string[]> | undefined
): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const cleaned: Record<string, string[]> = {};
  Object.entries(raw).forEach(([emoji, users]) => {
    if (!emoji || !Array.isArray(users)) return;
    const unique = Array.from(new Set(users.filter((u) => typeof u === 'string' && u)));
    if (unique.length > 0) cleaned[emoji] = unique;
  });
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function readLocalMessages(boardId: string): BoardChatMessage[] {
  try {
    const raw = localStorage.getItem(localChatKey(boardId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BoardChatMessage[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

function writeLocalMessages(boardId: string, messages: BoardChatMessage[]): void {
  const trimmed = messages.slice(-MAX_MESSAGES);
  try {
    localStorage.setItem(localChatKey(boardId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(
    new CustomEvent(LOCAL_CHAT_EVENT, { detail: { boardId } })
  );
}

/**
 * Compresses and uploads a chat image to Cloudinary when configured,
 * falling back to a lightweight WebP/JPEG Data URL safe for Firestore chat docs.
 */
export async function compressChatImage(file: File, boardId?: string): Promise<string> {
  if (isCloudinaryEnabled && (!boardId || !isLocalBoard(boardId))) {
    try {
      const { blob, filename } = await optimizeImageToBlob(file, {
        maxDim: 1200,
        quality: 0.82,
      });
      const uploaded = await uploadToCloudinary(blob, {
        folder: 'tackipad/chat',
        filename,
        resourceType: 'image',
      });
      return uploaded.url;
    } catch {
      // Fallback cleanly to compact inline Data URL if Cloudinary fails
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถประมวลผลรูปภาพได้'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.74;
        let output = getPreferredImageDataUrl(canvas, quality);
        while (output.length > 72_000 && quality > 0.35) {
          quality -= 0.1;
          output = getPreferredImageDataUrl(canvas, quality);
        }
        resolve(output);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Subscribe to real-time chat messages for a board.
 * Uses serverTimestamp()-backed ordering so messages stay strictly ordered even across mismatched device clocks.
 */
export function subscribeToBoardChat(
  boardId: string,
  onMessages: (messages: BoardChatMessage[]) => void
): () => void {
  if (!boardId) {
    onMessages([]);
    return () => {};
  }

  if (isLocalBoard(boardId)) {
    const emit = () => onMessages(readLocalMessages(boardId));
    emit();

    const onLocal = (e: Event) => {
      const detail = (e as CustomEvent<{ boardId?: string }>).detail;
      if (!detail?.boardId || detail.boardId === boardId) emit();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === localChatKey(boardId)) emit();
    };
    window.addEventListener(LOCAL_CHAT_EVENT, onLocal);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LOCAL_CHAT_EVENT, onLocal);
      window.removeEventListener('storage', onStorage);
    };
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  let maxResolvedMs = 0;

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onMessages([]);
        return;
      }
      const data = snap.data() as {
        messages?: Record<string, StoredBoardChatMessage>;
        updatedAt?: Timestamp | number | null;
      };
      const rawMap = data.messages || {};

      // Track highest authoritative server timestamp in document for optimistic pending writes
      const docUpdatedMs = toMillis(data.updatedAt);
      if (docUpdatedMs !== null && docUpdatedMs > maxResolvedMs) {
        maxResolvedMs = docUpdatedMs;
      }
      Object.values(rawMap).forEach((m) => {
        const sMs = toMillis(m?.serverCreatedAt);
        if (sMs !== null && sMs > maxResolvedMs) maxResolvedMs = sMs;
      });

      const list: BoardChatMessage[] = [];
      let pendingBump = 1;
      Object.entries(rawMap).forEach(([key, raw]) => {
        if (!raw || !raw.userId) return;
        const resolvedServerMs = toMillis(raw.serverCreatedAt);
        const createdAt =
          resolvedServerMs !== null
            ? resolvedServerMs
            : maxResolvedMs > 0
            ? maxResolvedMs + pendingBump++
            : typeof raw.clientCreatedAt === 'number'
            ? raw.clientCreatedAt
            : Date.now();
        const editedAt = toMillis(raw.editedAt) ?? undefined;

        list.push({
          id: raw.id || key,
          boardId: raw.boardId || boardId,
          userId: raw.userId,
          userName: raw.userName || 'สมาชิก',
          userPhoto: raw.userPhoto || '',
          text: raw.text || '',
          imageDataUrl: raw.imageDataUrl || undefined,
          replyTo: raw.replyTo || undefined,
          postRef: raw.postRef || undefined,
          mentions: Array.isArray(raw.mentions)
            ? raw.mentions.filter(
                (m): m is BoardChatMention =>
                  Boolean(m && typeof m.userId === 'string' && typeof m.displayName === 'string')
              )
            : undefined,
          reactions: sanitizeReactions(raw.reactions),
          pinned: Boolean(raw.pinned),
          createdAt,
          editedAt,
        });
      });

      list.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
      boardChatStats.set(boardId, {
        count: list.length,
        imageCount: list.reduce(
          (sum, item) => sum + (item.imageDataUrl?.startsWith('data:') ? 1 : 0),
          0
        ),
      });
      onMessages(list);
    },
    () => {
      // Keep previous state on transient network error
    }
  );
}

/**
 * Send a new message to a board's chat room.
 */
export async function sendBoardChatMessage(
  boardId: string,
  user: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'>,
  payload: {
    text: string;
    imageDataUrl?: string;
    replyTo?: BoardChatReplyRef;
    postRef?: BoardChatPostRef;
    mentions?: BoardChatMention[];
    notifyUserIds?: string[];
    chatNotifyUserIds?: string[];
    boardTitle?: string;
  }
): Promise<string> {
  const trimmed = payload.text.trim().slice(0, MAX_TEXT_LENGTH);
  if (!trimmed && !payload.imageDataUrl && !payload.postRef) {
    throw new Error('กรุณาพิมพ์ข้อความหรือแนบเนื้อหาก่อนส่ง');
  }

  // Deduplicate mentions cleanly
  const cleanMentions: BoardChatMention[] = [];
  if (Array.isArray(payload.mentions)) {
    const seenKeys = new Set<string>();
    for (const m of payload.mentions) {
      if (!m?.userId || !m?.displayName) continue;
      const key = `${m.userId}::${m.displayName}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      cleanMentions.push({ userId: m.userId, displayName: m.displayName });
    }
  }

  const msgId = createMessageId(user.uid);
  const now = Date.now();

  if (isLocalBoard(boardId, user.uid)) {
    const existing = readLocalMessages(boardId);
    const nextMsg: BoardChatMessage = {
      id: msgId,
      boardId,
      userId: user.uid,
      userName: user.displayName || 'สมาชิก',
      userPhoto: user.photoURL || '',
      text: trimmed,
      ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
      ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
      ...(payload.postRef ? { postRef: payload.postRef } : {}),
      ...(cleanMentions.length > 0 ? { mentions: cleanMentions } : {}),
      createdAt: now,
    };
    writeLocalMessages(boardId, [...existing, nextMsg]);
    return msgId;
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  const stored: StoredBoardChatMessage = {
    id: msgId,
    boardId,
    userId: user.uid,
    userName: user.displayName || 'สมาชิก',
    userPhoto: user.photoURL || '',
    text: trimmed,
    ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
    ...(payload.replyTo ? { replyTo: payload.replyTo } : {}),
    ...(payload.postRef ? { postRef: payload.postRef } : {}),
    ...(cleanMentions.length > 0 ? { mentions: cleanMentions } : {}),
    serverCreatedAt: serverTimestamp() as unknown as Timestamp,
    clientCreatedAt: now,
  };

  await setDoc(
    ref,
    {
      boardId,
      messages: {
        [msgId]: stored,
      },
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  // Send real-time bell & web notifications to tagged members, replied user, and other board participants (excluding self, deduplicated)
  const mentionRecipientSet = new Set<string>();
  cleanMentions.forEach((m) => {
    if (m.userId && m.userId !== '__everyone__' && m.userId !== user.uid) {
      mentionRecipientSet.add(m.userId);
    }
  });
  (payload.notifyUserIds || []).forEach((uid) => {
    if (uid && uid !== user.uid) mentionRecipientSet.add(uid);
  });

  const replyRecipientUid =
    payload.replyTo?.userId &&
    payload.replyTo.userId !== user.uid &&
    !mentionRecipientSet.has(payload.replyTo.userId)
      ? payload.replyTo.userId
      : null;

  const generalChatRecipientSet = new Set<string>();
  (payload.chatNotifyUserIds || []).forEach((uid) => {
    if (
      uid &&
      uid !== user.uid &&
      !mentionRecipientSet.has(uid) &&
      uid !== replyRecipientUid
    ) {
      generalChatRecipientSet.add(uid);
    }
  });

  if (
    db &&
    (mentionRecipientSet.size > 0 || replyRecipientUid || generalChatRecipientSet.size > 0)
  ) {
    const senderName = user.displayName || 'สมาชิก';
    const preview =
      trimmed.length > 100
        ? `${trimmed.slice(0, 100)}…`
        : trimmed || (payload.imageDataUrl ? 'ส่งรูปภาพ' : 'อ้างอิงโพสต์');
    const boardPrefix = payload.boardTitle ? `[${payload.boardTitle}] ` : '';

    const notificationTasks: Array<{
      targetUid: string;
      type: 'chat_mention' | 'chat_message';
      title: string;
    }> = [];

    mentionRecipientSet.forEach((targetUid) => {
      notificationTasks.push({
        targetUid,
        type: 'chat_mention',
        title: `${senderName} แท็กคุณในแชทกระดาน`,
      });
    });

    if (replyRecipientUid) {
      notificationTasks.push({
        targetUid: replyRecipientUid,
        type: 'chat_message',
        title: `${senderName} ตอบกลับข้อความคุณในแชท`,
      });
    }

    generalChatRecipientSet.forEach((targetUid) => {
      notificationTasks.push({
        targetUid,
        type: 'chat_message',
        title: `${senderName} ส่งข้อความใหม่ในแชท`,
      });
    });

    void Promise.allSettled(
      notificationTasks.slice(0, 25).map((task) =>
        addDoc(collection(db!, 'notifications'), {
          userId: task.targetUid,
          type: task.type,
          title: task.title,
          message: `${boardPrefix}${preview}`,
          boardId,
          chatMessageId: msgId,
          actorId: user.uid,
          actorName: senderName,
          actorPhoto: user.photoURL || '',
          read: false,
          createdAt: now,
        })
      )
    );
  }

  // Only fetch & prune when the board chat is actually at or above its retention caps
  const stats = boardChatStats.get(boardId);
  const needsPrune =
    !stats ||
    stats.count >= MAX_MESSAGES ||
    (Boolean(payload.imageDataUrl?.startsWith('data:')) &&
      stats.imageCount >= MAX_IMAGE_MESSAGES);
  if (needsPrune) {
    void pruneOldChatMessages(boardId).catch(() => {});
  }

  return msgId;
}

async function pruneOldChatMessages(boardId: string): Promise<void> {
  if (isLocalBoard(boardId)) return;
  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  const snap = await getDoc(ref);
  if (!snap.exists()) return;

  const data = snap.data() as {
    messages?: Record<string, StoredBoardChatMessage>;
  };
  const map = data.messages || {};
  const entries = Object.entries(map).map(([key, m]) => ({
    key,
    pinned: Boolean(m?.pinned),
    hasInlineImage: Boolean(m?.imageDataUrl?.startsWith('data:')),
    ts: toMillis(m?.serverCreatedAt) ?? m?.clientCreatedAt ?? 0,
  }));

  entries.sort((a, b) => a.ts - b.ts);

  const patch: Record<string, ReturnType<typeof deleteField>> = {};
  let hasPatch = false;

  // Prune excess messages beyond MAX_MESSAGES (preserve pinned messages)
  if (entries.length > MAX_MESSAGES) {
    let toRemove = entries.length - MAX_MESSAGES;
    for (const entry of entries) {
      if (toRemove <= 0) break;
      if (entry.pinned) continue;
      patch[`messages.${entry.key}`] = deleteField();
      hasPatch = true;
      toRemove -= 1;
    }
  }

  // Prune oldest inline Base64 images beyond MAX_IMAGE_MESSAGES (external Cloudinary URLs stay intact)
  const imageEntries = entries.filter(
    (e) => e.hasInlineImage && !(`messages.${e.key}` in patch)
  );
  if (imageEntries.length > MAX_IMAGE_MESSAGES) {
    const excess = imageEntries.length - MAX_IMAGE_MESSAGES;
    for (let i = 0; i < excess; i++) {
      patch[`messages.${imageEntries[i].key}.imageDataUrl`] = deleteField();
      hasPatch = true;
    }
  }

  if (hasPatch) {
    await updateDoc(ref, patch);
  }
}

/**
 * Edit an existing chat message's text (and optional mentions metadata).
 */
export async function editBoardChatMessage(
  boardId: string,
  messageId: string,
  nextText: string,
  mentions?: BoardChatMention[]
): Promise<void> {
  const trimmed = nextText.trim().slice(0, MAX_TEXT_LENGTH);
  if (!trimmed) return;

  const cleanMentions: BoardChatMention[] | undefined =
    mentions === undefined
      ? undefined
      : (() => {
          const out: BoardChatMention[] = [];
          const seen = new Set<string>();
          for (const m of mentions) {
            if (!m?.userId || !m?.displayName) continue;
            const key = `${m.userId}::${m.displayName}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ userId: m.userId, displayName: m.displayName });
          }
          return out;
        })();

  if (isLocalBoard(boardId)) {
    const list = readLocalMessages(boardId).map((m) => {
      if (m.id !== messageId) return m;
      const updated: BoardChatMessage = { ...m, text: trimmed, editedAt: Date.now() };
      if (cleanMentions !== undefined) {
        if (cleanMentions.length > 0) updated.mentions = cleanMentions;
        else delete updated.mentions;
      }
      return updated;
    });
    writeLocalMessages(boardId, list);
    return;
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  const patch: Record<string, FieldValue | string | BoardChatMention[]> = {
    [`messages.${messageId}.text`]: trimmed,
    [`messages.${messageId}.editedAt`]: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanMentions !== undefined) {
    patch[`messages.${messageId}.mentions`] =
      cleanMentions.length > 0 ? cleanMentions : deleteField();
  }
  await updateDoc(ref, patch);
}

/**
 * Delete a message from a board's chat.
 */
export async function deleteBoardChatMessage(
  boardId: string,
  messageId: string
): Promise<void> {
  if (isLocalBoard(boardId)) {
    const list = readLocalMessages(boardId).filter((m) => m.id !== messageId);
    writeLocalMessages(boardId, list);
    return;
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  await updateDoc(ref, {
    [`messages.${messageId}`]: deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Toggle an emoji reaction on a chat message atomically.
 */
export async function toggleBoardChatReaction(
  boardId: string,
  messageId: string,
  emoji: string,
  userId: string
): Promise<void> {
  if (!emoji || !userId) return;

  if (isLocalBoard(boardId, userId)) {
    const list = readLocalMessages(boardId).map((m) => {
      if (m.id !== messageId) return m;
      const nextReactions: Record<string, string[]> = { ...(m.reactions || {}) };
      const current = new Set(nextReactions[emoji] || []);
      if (current.has(userId)) {
        current.delete(userId);
      } else {
        current.add(userId);
      }
      if (current.size === 0) {
        delete nextReactions[emoji];
      } else {
        nextReactions[emoji] = Array.from(current);
      }
      return {
        ...m,
        reactions: Object.keys(nextReactions).length > 0 ? nextReactions : undefined,
      };
    });
    writeLocalMessages(boardId, list);
    return;
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  await runTransaction(db!, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as {
      messages?: Record<string, StoredBoardChatMessage>;
    };
    const msg = data.messages?.[messageId];
    if (!msg) return;

    const nextReactions: Record<string, string[]> = { ...(msg.reactions || {}) };
    const current = new Set(nextReactions[emoji] || []);
    if (current.has(userId)) {
      current.delete(userId);
    } else {
      current.add(userId);
    }
    if (current.size === 0) {
      delete nextReactions[emoji];
    } else {
      nextReactions[emoji] = Array.from(current);
    }

    tx.update(ref, {
      [`messages.${messageId}.reactions`]:
        Object.keys(nextReactions).length > 0 ? nextReactions : deleteField(),
    });
  });
}

/**
 * Pin or unpin a chat message (owner or super admin).
 * Pinning a message replaces any previously pinned message so the top banner stays focused.
 */
export async function toggleBoardChatPin(
  boardId: string,
  messageId: string,
  pinned: boolean
): Promise<void> {
  if (isLocalBoard(boardId)) {
    const list = readLocalMessages(boardId).map((m) => {
      if (m.id === messageId) return { ...m, pinned };
      if (pinned && m.pinned) return { ...m, pinned: false };
      return m;
    });
    writeLocalMessages(boardId, list);
    return;
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, chatDocId(boardId));
  await runTransaction(db!, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data() as {
      messages?: Record<string, StoredBoardChatMessage>;
    };
    const map = data.messages || {};
    if (!map[messageId]) return;

    const patch: Record<string, boolean | ReturnType<typeof deleteField>> = {
      [`messages.${messageId}.pinned`]: pinned ? true : deleteField(),
    };
    if (pinned) {
      Object.entries(map).forEach(([k, m]) => {
        if (k !== messageId && m?.pinned) {
          patch[`messages.${k}.pinned`] = deleteField();
        }
      });
    }
    tx.update(ref, patch);
  });
}

/**
 * Subscribe to real-time typing indicators for a board chat.
 */
export function subscribeToBoardChatTyping(
  boardId: string,
  currentUserId: string | undefined,
  onTyping: (users: BoardChatTypingUser[]) => void
): () => void {
  if (!boardId || isLocalBoard(boardId, currentUserId)) {
    onTyping([]);
    return () => {};
  }

  const ref = doc(db!, FIRESTORE_COLLECTION, typingDocId(boardId));
  let disposed = false;
  let latestMap: Record<string, StoredTypingEntry> = {};
  let serverOffsetMs: number | null = null;
  let lastSnapshotLocalMs = Date.now();
  let lastDocServerMs: number | null = null;

  const computeTyping = () => {
    const nowLocal = Date.now();
    const estimatedNow =
      serverOffsetMs !== null
        ? nowLocal + serverOffsetMs
        : lastDocServerMs !== null
        ? lastDocServerMs + (nowLocal - lastSnapshotLocalMs)
        : nowLocal;

    const active: BoardChatTypingUser[] = [];
    Object.values(latestMap).forEach((entry) => {
      if (!entry || !entry.userId) return;
      if (currentUserId && entry.userId === currentUserId) return;
      const ms = toMillis(entry.lastTyped);
      const effectiveMs = ms === null ? estimatedNow : ms;
      if (estimatedNow - effectiveMs <= TYPING_TTL_MS) {
        active.push({
          userId: entry.userId,
          displayName: entry.displayName || 'สมาชิก',
          updatedAt: effectiveMs,
        });
      }
    });
    active.sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
    onTyping(active);
  };

  const unsub = onSnapshot(
    ref,
    (snap) => {
      if (disposed) return;
      lastSnapshotLocalMs = Date.now();
      if (!snap.exists()) {
        latestMap = {};
        computeTyping();
        return;
      }
      const data = snap.data() as {
        typing?: Record<string, StoredTypingEntry>;
        updatedAt?: Timestamp | number | null;
      };
      latestMap = data.typing || {};

      if (currentUserId) {
        const ownMs = toMillis(latestMap[currentUserId]?.lastTyped);
        if (ownMs !== null) {
          serverOffsetMs = ownMs - lastSnapshotLocalMs;
        }
      }
      let maxMs = toMillis(data.updatedAt) ?? 0;
      Object.values(latestMap).forEach((e) => {
        const ms = toMillis(e?.lastTyped);
        if (ms !== null && ms > maxMs) maxMs = ms;
      });
      if (maxMs > 0) lastDocServerMs = maxMs;

      computeTyping();
    },
    () => {
      // Ignore transient typing read errors
    }
  );

  const timer = window.setInterval(computeTyping, TYPING_TICK_MS);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    unsub();
  };
}

/**
 * Broadcast typing start/stop state in lightweight typing doc.
 */
export async function setBoardChatTyping(
  boardId: string,
  user: Pick<UserProfile, 'uid' | 'displayName'> | null | undefined,
  isTyping: boolean
): Promise<void> {
  if (!boardId || !user || isLocalBoard(boardId, user.uid)) return;
  const ref = doc(db!, FIRESTORE_COLLECTION, typingDocId(boardId));
  try {
    if (isTyping) {
      await setDoc(
        ref,
        {
          boardId,
          typing: {
            [user.uid]: {
              userId: user.uid,
              displayName: user.displayName || 'สมาชิก',
              lastTyped: serverTimestamp(),
            },
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await updateDoc(ref, {
        [`typing.${user.uid}`]: deleteField(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Best-effort typing indicator
  }
}

/**
 * Best-effort cleanup when a board is permanently deleted.
 */
export async function cleanupBoardChat(boardId: string): Promise<void> {
  try {
    localStorage.removeItem(localChatKey(boardId));
    localStorage.removeItem(`tackipad_chat_read_${boardId}`);
  } catch {
    // ignore
  }
  if (!db || isLocalBoard(boardId)) return;
  await Promise.allSettled([
    deleteDoc(doc(db, FIRESTORE_COLLECTION, chatDocId(boardId))),
    deleteDoc(doc(db, FIRESTORE_COLLECTION, typingDocId(boardId))),
  ]);
}
