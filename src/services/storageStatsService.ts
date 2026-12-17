import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';
import {
  CLOUDINARY_MAX_FILE_BYTES,
  CLOUDINARY_MAX_IMAGE_BYTES,
  CLOUDINARY_MAX_VIDEO_BYTES,
  isCloudinaryEnabled,
  isCloudinaryUrl,
} from './cloudinaryService';

/* ---------- Official Free-Tier Reference Quotas ---------- */
export const RESOURCE_QUOTAS = {
  firestoreStorageBytes: 1024 * 1024 * 1024, // 1 GiB (Firebase Spark Free)
  firestoreMaxDocBytes: 1024 * 1024, // 1 MiB hard limit per Firestore document
  firestoreDailyReads: 50_000,
  firestoreDailyWrites: 20_000,
  firestoreDailyDeletes: 20_000,
  cloudinaryStorageBytes: 25 * 1024 * 1024 * 1024, // 25 GB equiv. (25 credits/mo free tier)
  cloudinaryMaxImageBytes: CLOUDINARY_MAX_IMAGE_BYTES,
  cloudinaryMaxFileBytes: CLOUDINARY_MAX_FILE_BYTES,
  cloudinaryMaxVideoBytes: CLOUDINARY_MAX_VIDEO_BYTES,
  localStorageBytes: 5 * 1024 * 1024, // ~5 MB typical browser limit
} as const;

export type CollectionScope = 'all' | 'own-only' | 'restricted';

export interface CollectionStorageStat {
  id: string;
  label: string;
  subtitle: string;
  docCount: number;
  bytes: number;
  scope: CollectionScope;
  color: string;
  error?: string;
}

export interface HeavyDocStat {
  id: string;
  collection: string;
  label: string;
  bytes: number;
  ratioOfLimit: number;
  status: 'ok' | 'warn' | 'danger';
  boardId?: string;
}

export interface BoardStorageStat {
  boardId: string;
  title: string;
  icon: string;
  ownerName: string;
  privacy: string;
  isTrashed: boolean;
  trashedAt?: number;
  postCount: number;
  commentCount: number;
  reactionCount: number;
  chatMessageCount: number;
  mediaFileCount: number;
  firestoreBytes: number;
  cloudinaryBytes: number;
  inlineBase64Bytes: number;
  totalBytes: number;
  chatDocBytes: number;
}

export interface StorageUsageReport {
  scannedAt: number;
  durationMs: number;
  isLiveFirestore: boolean;
  isCloudinaryActive: boolean;
  approxReadsUsed: number;
  totalFirestoreBytes: number;
  totalFirestoreDocs: number;
  activeBoardCount: number;
  trashedBoardCount: number;
  totalUserCount: number;
  totalPostCount: number;
  totalChatMessages: number;
  largestDocBytes: number;
  collections: CollectionStorageStat[];
  heaviestDocs: HeavyDocStat[];
  topBoards: BoardStorageStat[];
  trashedBoards: BoardStorageStat[];
  cloudinary: {
    totalTrackedBytes: number;
    trackedFileCount: number;
    untrackedAssetCount: number;
    imagesBytes: number;
    imagesCount: number;
    videosBytes: number;
    videosCount: number;
    filesBytes: number;
    filesCount: number;
  };
  inlineBase64: {
    totalBytes: number;
    postMediaBytes: number;
    postMediaCount: number;
    boardBgBytes: number;
    boardBgCount: number;
    userImageBytes: number;
    userImageCount: number;
    chatImageBytes: number;
    chatImageCount: number;
  };
  localStorage: {
    usedBytes: number;
    tackiUsedBytes: number;
    totalKeys: number;
    tackiKeys: number;
    browserEstimateUsage?: number;
    browserEstimateQuota?: number;
  };
}

/* ---------- Accurate UTF-8 & Firestore Storage Size Estimator ---------- */
const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function utf8Bytes(str: string): number {
  if (!str) return 0;
  if (textEncoder) return textEncoder.encode(str).length;
  return unescape(encodeURIComponent(str)).length;
}

function estimateFirestoreValueBytes(value: unknown, depth = 0): number {
  if (depth > 16 || value === null || value === undefined) return 1;
  const t = typeof value;
  if (t === 'boolean') return 1;
  if (t === 'number') return 8;
  if (t === 'string') return utf8Bytes(value as string) + 1;
  if (Array.isArray(value)) {
    let sum = 0;
    for (let i = 0; i < value.length; i++) {
      sum += estimateFirestoreValueBytes(value[i], depth + 1);
    }
    return sum;
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>;
    // Firestore Timestamp-like object
    if (typeof obj.seconds === 'number' && typeof obj.nanoseconds === 'number') {
      return 8;
    }
    if (value instanceof Date) return 8;
    let sum = 0;
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      sum += utf8Bytes(k) + 1 + estimateFirestoreValueBytes(obj[k], depth + 1);
    }
    return sum;
  }
  return 8;
}

/** Matches Google Cloud Firestore's official document storage calculation formula */
function estimateFirestoreDocBytes(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>
): number {
  const docNameOverhead = 16 + utf8Bytes(collectionName) + 1 + utf8Bytes(docId) + 1;
  return 32 + docNameOverhead + estimateFirestoreValueBytes(data);
}

function isInlineDataUrl(val: unknown): val is string {
  return typeof val === 'string' && val.startsWith('data:');
}

export function formatStorageBytes(bytes: number, decimals?: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(decimals ?? (kb >= 100 ? 0 : 1))} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(decimals ?? (mb >= 100 ? 1 : 2))} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(decimals ?? 2)} GB`;
}

export function formatPercent(used: number, max: number): string {
  if (max <= 0 || used <= 0) return '0%';
  const pct = (used / max) * 100;
  if (pct < 0.01) return '<0.01%';
  if (pct < 1) return `${pct.toFixed(2)}%`;
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.min(999, Math.round(pct))}%`;
}

function measureLocalStorage(): StorageUsageReport['localStorage'] {
  let usedBytes = 0;
  let tackiUsedBytes = 0;
  let totalKeys = 0;
  let tackiKeys = 0;
  try {
    totalKeys = window.localStorage.length;
    for (let i = 0; i < totalKeys; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) || '';
      const entryBytes = (k.length + v.length) * 2; // UTF-16 code units
      usedBytes += entryBytes;
      if (k.startsWith('tackipad_')) {
        tackiKeys += 1;
        tackiUsedBytes += entryBytes;
      }
    }
  } catch {
    // Ignore storage restriction errors
  }
  return { usedBytes, tackiUsedBytes, totalKeys, tackiKeys };
}

interface RawDocItem {
  id: string;
  data: Record<string, unknown>;
  bytes: number;
}

async function safeScanCollection(
  collectionName: string,
  ownFilterField?: string,
  ownUid?: string
): Promise<{ docs: RawDocItem[]; scope: CollectionScope; error?: string }> {
  if (!db) return { docs: [], scope: 'restricted' };
  try {
    const q =
      ownFilterField && ownUid
        ? query(collection(db, collectionName), where(ownFilterField, '==', ownUid))
        : collection(db, collectionName);
    const snap = await getDocs(q);
    const docs: RawDocItem[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        data,
        bytes: estimateFirestoreDocBytes(collectionName, d.id, data),
      };
    });
    return { docs, scope: ownFilterField ? 'own-only' : 'all' };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    return {
      docs: [],
      scope: 'restricted',
      error: code === 'permission-denied' ? 'ติดสิทธิ์ Firestore Rules' : 'อ่านข้อมูลไม่สำเร็จ',
    };
  }
}

/* ---------- Session Memory Cache (saves Spark daily reads across tab switches) ---------- */
let cachedReport: StorageUsageReport | null = null;

export function getCachedStorageReport(): StorageUsageReport | null {
  return cachedReport;
}

export function clearCachedStorageReport(): void {
  cachedReport = null;
}

export async function scanWorkspaceStorage(
  currentUid?: string,
  forceRefresh = false
): Promise<StorageUsageReport> {
  if (cachedReport && !forceRefresh) return cachedReport;

  const startedAt = performance.now();
  const localStats = measureLocalStorage();

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') localStats.browserEstimateUsage = est.usage;
      if (typeof est.quota === 'number') localStats.browserEstimateQuota = est.quota;
    } catch {
      // Ignore browser estimate errors
    }
  }

  if (!isFirebaseConfigured || !db) {
    const fallback: StorageUsageReport = {
      scannedAt: Date.now(),
      durationMs: Math.round(performance.now() - startedAt),
      isLiveFirestore: false,
      isCloudinaryActive: isCloudinaryEnabled,
      approxReadsUsed: 0,
      totalFirestoreBytes: 0,
      totalFirestoreDocs: 0,
      activeBoardCount: 0,
      trashedBoardCount: 0,
      totalUserCount: 0,
      totalPostCount: 0,
      totalChatMessages: 0,
      largestDocBytes: 0,
      collections: [],
      heaviestDocs: [],
      topBoards: [],
      trashedBoards: [],
      cloudinary: {
        totalTrackedBytes: 0,
        trackedFileCount: 0,
        untrackedAssetCount: 0,
        imagesBytes: 0,
        imagesCount: 0,
        videosBytes: 0,
        videosCount: 0,
        filesBytes: 0,
        filesCount: 0,
      },
      inlineBase64: {
        totalBytes: 0,
        postMediaBytes: 0,
        postMediaCount: 0,
        boardBgBytes: 0,
        boardBgCount: 0,
        userImageBytes: 0,
        userImageCount: 0,
        chatImageBytes: 0,
        chatImageCount: 0,
      },
      localStorage: localStats,
    };
    cachedReport = fallback;
    return fallback;
  }

  const [
    boardsRes,
    postsRes,
    commentsRes,
    reactionsRes,
    usersRes,
    membersRes,
    invitesRes,
    configRes,
    foldersRes,
    notifsRes,
  ] = await Promise.all([
    safeScanCollection('boards'),
    safeScanCollection('posts'),
    safeScanCollection('comments'),
    safeScanCollection('reactions'),
    safeScanCollection('users'),
    safeScanCollection('boardMembers'),
    safeScanCollection('invitations'),
    safeScanCollection('workspaceConfig'),
    safeScanCollection('folders', 'ownerId', currentUid),
    safeScanCollection('notifications', 'userId', currentUid),
  ]);

  // Accumulators
  const boardMap = new Map<string, BoardStorageStat>();
  const ensureBoard = (id: string): BoardStorageStat => {
    let entry = boardMap.get(id);
    if (!entry) {
      entry = {
        boardId: id,
        title: `กระดาน (${id.slice(0, 8)})`,
        icon: 'layout',
        ownerName: '—',
        privacy: 'private',
        isTrashed: false,
        postCount: 0,
        commentCount: 0,
        reactionCount: 0,
        chatMessageCount: 0,
        mediaFileCount: 0,
        firestoreBytes: 0,
        cloudinaryBytes: 0,
        inlineBase64Bytes: 0,
        totalBytes: 0,
        chatDocBytes: 0,
      };
      boardMap.set(id, entry);
    }
    return entry;
  };

  const cloudinary = {
    totalTrackedBytes: 0,
    trackedFileCount: 0,
    untrackedAssetCount: 0,
    imagesBytes: 0,
    imagesCount: 0,
    videosBytes: 0,
    videosCount: 0,
    filesBytes: 0,
    filesCount: 0,
  };

  const inlineBase64 = {
    totalBytes: 0,
    postMediaBytes: 0,
    postMediaCount: 0,
    boardBgBytes: 0,
    boardBgCount: 0,
    userImageBytes: 0,
    userImageCount: 0,
    chatImageBytes: 0,
    chatImageCount: 0,
  };

  const allHeavyCandidates: Array<{
    id: string;
    collection: string;
    label: string;
    bytes: number;
    boardId?: string;
  }> = [];

  // 1. Boards
  let activeBoardCount = 0;
  let trashedBoardCount = 0;
  for (const d of boardsRes.docs) {
    const title = typeof d.data.title === 'string' && d.data.title.trim() ? d.data.title.trim() : 'กระดานไม่มีชื่อ';
    const isTrashed = Boolean(d.data.isTrashed);
    if (isTrashed) trashedBoardCount += 1;
    else activeBoardCount += 1;

    const entry = ensureBoard(d.id);
    entry.title = title;
    entry.icon = typeof d.data.icon === 'string' ? d.data.icon : 'layout';
    entry.ownerName = typeof d.data.ownerName === 'string' ? d.data.ownerName : '—';
    entry.privacy = typeof d.data.privacy === 'string' ? d.data.privacy : 'private';
    entry.isTrashed = isTrashed;
    entry.trashedAt = typeof d.data.trashedAt === 'number' ? d.data.trashedAt : undefined;
    entry.firestoreBytes += d.bytes;

    const bgImg = d.data.backgroundImage;
    if (isInlineDataUrl(bgImg)) {
      const b = utf8Bytes(bgImg);
      inlineBase64.boardBgBytes += b;
      inlineBase64.boardBgCount += 1;
      inlineBase64.totalBytes += b;
      entry.inlineBase64Bytes += b;
    } else if (typeof bgImg === 'string' && isCloudinaryUrl(bgImg)) {
      cloudinary.untrackedAssetCount += 1;
    }

    allHeavyCandidates.push({
      id: d.id,
      collection: 'boards',
      label: `กระดาน: ${title}`,
      bytes: d.bytes,
      boardId: d.id,
    });
  }

  // 2. Posts
  for (const d of postsRes.docs) {
    const boardId = typeof d.data.boardId === 'string' ? d.data.boardId : '';
    const title = typeof d.data.title === 'string' && d.data.title.trim() ? d.data.title.trim() : 'โพสต์ไม่มีหัวข้อ';
    const type = typeof d.data.type === 'string' ? d.data.type : 'text';
    const mediaUrl = d.data.mediaUrl;
    const mediaSize = typeof d.data.mediaSize === 'number' && d.data.mediaSize > 0 ? d.data.mediaSize : 0;

    if (boardId && boardMap.has(boardId)) {
      const entry = boardMap.get(boardId)!;
      entry.postCount += 1;
      entry.firestoreBytes += d.bytes;
    }

    if (isInlineDataUrl(mediaUrl)) {
      const b = utf8Bytes(mediaUrl);
      inlineBase64.postMediaBytes += b;
      inlineBase64.postMediaCount += 1;
      inlineBase64.totalBytes += b;
      if (boardId && boardMap.has(boardId)) {
        boardMap.get(boardId)!.inlineBase64Bytes += b;
      }
    } else if (typeof mediaUrl === 'string' && isCloudinaryUrl(mediaUrl)) {
      if (mediaSize > 0) {
        cloudinary.totalTrackedBytes += mediaSize;
        cloudinary.trackedFileCount += 1;
        if (type === 'image') {
          cloudinary.imagesBytes += mediaSize;
          cloudinary.imagesCount += 1;
        } else if (type === 'video') {
          cloudinary.videosBytes += mediaSize;
          cloudinary.videosCount += 1;
        } else {
          cloudinary.filesBytes += mediaSize;
          cloudinary.filesCount += 1;
        }
        if (boardId && boardMap.has(boardId)) {
          const entry = boardMap.get(boardId)!;
          entry.cloudinaryBytes += mediaSize;
          entry.mediaFileCount += 1;
        }
      } else {
        cloudinary.untrackedAssetCount += 1;
        if (boardId && boardMap.has(boardId)) {
          boardMap.get(boardId)!.mediaFileCount += 1;
        }
      }
    }

    allHeavyCandidates.push({
      id: d.id,
      collection: 'posts',
      label: `โพสต์: ${title}`,
      bytes: d.bytes,
      boardId: boardId || undefined,
    });
  }

  // 3. Comments
  for (const d of commentsRes.docs) {
    const boardId = typeof d.data.boardId === 'string' ? d.data.boardId : '';
    if (boardId && boardMap.has(boardId)) {
      const entry = boardMap.get(boardId)!;
      entry.commentCount += 1;
      entry.firestoreBytes += d.bytes;
    }
  }

  // 4. Reactions
  for (const d of reactionsRes.docs) {
    const boardId = typeof d.data.boardId === 'string' ? d.data.boardId : '';
    if (boardId && boardMap.has(boardId)) {
      const entry = boardMap.get(boardId)!;
      entry.reactionCount += 1;
      entry.firestoreBytes += d.bytes;
    }
  }

  // 5. Users (check inline Base64 avatar/cover vs Cloudinary URLs)
  for (const d of usersRes.docs) {
    const displayName =
      typeof d.data.displayName === 'string' && d.data.displayName.trim()
        ? d.data.displayName.trim()
        : d.id.slice(0, 8);
    for (const field of ['photoURL', 'coverURL']) {
      const val = d.data[field];
      if (isInlineDataUrl(val)) {
        const b = utf8Bytes(val);
        inlineBase64.userImageBytes += b;
        inlineBase64.userImageCount += 1;
        inlineBase64.totalBytes += b;
      } else if (typeof val === 'string' && isCloudinaryUrl(val)) {
        cloudinary.untrackedAssetCount += 1;
      }
    }
    allHeavyCandidates.push({
      id: d.id,
      collection: 'users',
      label: `โปรไฟล์: ${displayName}`,
      bytes: d.bytes,
    });
  }

  // 6. workspaceConfig (split boardChat_* vs system config docs)
  let chatDocsBytes = 0;
  let chatDocsCount = 0;
  let systemConfigBytes = 0;
  let systemConfigCount = 0;
  let totalChatMessages = 0;

  for (const d of configRes.docs) {
    if (d.id.startsWith('boardChat_')) {
      chatDocsCount += 1;
      chatDocsBytes += d.bytes;
      const bId = d.id.slice('boardChat_'.length);
      const messagesRaw = d.data.messages;
      const msgList: Array<Record<string, unknown>> = Array.isArray(messagesRaw)
        ? messagesRaw
        : messagesRaw && typeof messagesRaw === 'object'
        ? (Object.values(messagesRaw) as Array<Record<string, unknown>>)
        : [];
      totalChatMessages += msgList.length;

      let boardChatInlineBytes = 0;
      for (const m of msgList) {
        if (!m || typeof m !== 'object') continue;
        const img = m.imageDataUrl;
        if (isInlineDataUrl(img)) {
          const b = utf8Bytes(img);
          inlineBase64.chatImageBytes += b;
          inlineBase64.chatImageCount += 1;
          inlineBase64.totalBytes += b;
          boardChatInlineBytes += b;
        } else if (typeof img === 'string' && isCloudinaryUrl(img)) {
          cloudinary.untrackedAssetCount += 1;
        }
      }

      const bEntry = boardMap.get(bId);
      if (bEntry) {
        bEntry.chatMessageCount = msgList.length;
        bEntry.chatDocBytes = d.bytes;
        bEntry.firestoreBytes += d.bytes;
        bEntry.inlineBase64Bytes += boardChatInlineBytes;
      }

      allHeavyCandidates.push({
        id: d.id,
        collection: 'workspaceConfig',
        label: `แชทกระดาน: ${bEntry ? bEntry.title : bId.slice(0, 10)} (${msgList.length} ข้อความ)`,
        bytes: d.bytes,
        boardId: bEntry ? bId : undefined,
      });
    } else {
      systemConfigCount += 1;
      systemConfigBytes += d.bytes;
      const prettyMap: Record<string, string> = {
        feedbackReports: 'ข้อเสนอแนะ & รายงานปัญหา',
        friendGraph: 'ข้อมูลเพื่อนและคำขอเป็นเพื่อน',
        externalMembers: 'บัญชีสมาชิกเพิ่มเติม',
        suspendedMembers: 'รายชื่อบัญชีถูกระงับ',
        workspaceInvite: 'ตั้งค่าลิงก์เชิญเพื่อน',
      };
      allHeavyCandidates.push({
        id: d.id,
        collection: 'workspaceConfig',
        label: `ระบบ: ${prettyMap[d.id] || d.id}`,
        bytes: d.bytes,
      });
    }
  }

  const sumBytes = (list: RawDocItem[]) => list.reduce((acc, item) => acc + item.bytes, 0);

  const collections: CollectionStorageStat[] = [
    {
      id: 'posts',
      label: 'โพสต์ & โน้ตทั้งหมด',
      subtitle: 'posts (รวมโน้ตปฏิทิน/ขั้นตอน/โค้ด)',
      docCount: postsRes.docs.length,
      bytes: sumBytes(postsRes.docs),
      scope: postsRes.scope,
      color: '#5B6799',
      error: postsRes.error,
    },
    {
      id: 'boardChats',
      label: 'ห้องแชทในกระดาน',
      subtitle: `workspaceConfig/boardChat_* (${totalChatMessages.toLocaleString()} ข้อความ)`,
      docCount: chatDocsCount,
      bytes: chatDocsBytes,
      scope: configRes.scope,
      color: '#4D7A61',
      error: configRes.error,
    },
    {
      id: 'boards',
      label: 'กระดานทั้งหมด',
      subtitle: `boards (${activeBoardCount} ใช้งาน · ${trashedBoardCount} ในถังขยะ)`,
      docCount: boardsRes.docs.length,
      bytes: sumBytes(boardsRes.docs),
      scope: boardsRes.scope,
      color: '#A67C37',
      error: boardsRes.error,
    },
    {
      id: 'users',
      label: 'ข้อมูลบัญชีผู้ใช้',
      subtitle: 'users (โปรไฟล์, ปกหลัง, Bio)',
      docCount: usersRes.docs.length,
      bytes: sumBytes(usersRes.docs),
      scope: usersRes.scope,
      color: '#825B8C',
      error: usersRes.error,
    },
    {
      id: 'systemConfig',
      label: 'ข้อมูลระบบ & เพื่อน',
      subtitle: 'workspaceConfig (เพื่อน, ฟีดแบ็ก, ลิงก์เชิญ)',
      docCount: systemConfigCount,
      bytes: systemConfigBytes,
      scope: configRes.scope,
      color: '#5A7B8C',
      error: configRes.error,
    },
    {
      id: 'comments',
      label: 'ความคิดเห็น',
      subtitle: 'comments',
      docCount: commentsRes.docs.length,
      bytes: sumBytes(commentsRes.docs),
      scope: commentsRes.scope,
      color: '#73737B',
      error: commentsRes.error,
    },
    {
      id: 'reactions',
      label: 'ความรู้สึก (Reactions)',
      subtitle: 'reactions',
      docCount: reactionsRes.docs.length,
      bytes: sumBytes(reactionsRes.docs),
      scope: reactionsRes.scope,
      color: '#A35757',
      error: reactionsRes.error,
    },
    {
      id: 'membersInvites',
      label: 'สมาชิกกระดาน & คำเชิญ',
      subtitle: 'boardMembers + invitations',
      docCount: membersRes.docs.length + invitesRes.docs.length,
      bytes: sumBytes(membersRes.docs) + sumBytes(invitesRes.docs),
      scope: (
        membersRes.scope === 'restricted' && invitesRes.scope === 'restricted'
          ? 'restricted'
          : 'all'
      ) as CollectionScope,
      color: '#8A8A93',
      error: membersRes.error || invitesRes.error,
    },
    {
      id: 'folders',
      label: 'โฟลเดอร์ (เฉพาะบัญชีนี้)',
      subtitle: 'folders · อ่านได้เฉพาะของเจ้าของตามกฎความปลอดภัย',
      docCount: foldersRes.docs.length,
      bytes: sumBytes(foldersRes.docs),
      scope: foldersRes.scope,
      color: '#6C8A78',
      error: foldersRes.error,
    },
    {
      id: 'notifications',
      label: 'การแจ้งเตือน (เฉพาะบัญชีนี้)',
      subtitle: 'notifications · อ่านได้เฉพาะของเจ้าของตามกฎความปลอดภัย',
      docCount: notifsRes.docs.length,
      bytes: sumBytes(notifsRes.docs),
      scope: notifsRes.scope,
      color: '#8B7B6B',
      error: notifsRes.error,
    },
  ].sort((a, b) => b.bytes - a.bytes);

  const totalFirestoreBytes = collections.reduce((s, c) => s + c.bytes, 0);
  const totalFirestoreDocs = collections.reduce((s, c) => s + c.docCount, 0);
  // Firestore counts minimum 1 read per empty query; otherwise 1 read per doc returned
  const approxReadsUsed = [
    boardsRes,
    postsRes,
    commentsRes,
    reactionsRes,
    usersRes,
    membersRes,
    invitesRes,
    configRes,
    foldersRes,
    notifsRes,
  ].reduce((s, r) => s + Math.max(1, r.docs.length), 0);

  const heaviestDocs: HeavyDocStat[] = allHeavyCandidates
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8)
    .map((item) => {
      const ratio = item.bytes / RESOURCE_QUOTAS.firestoreMaxDocBytes;
      return {
        ...item,
        ratioOfLimit: ratio,
        status: ratio >= 0.8 ? 'danger' : ratio >= 0.5 ? 'warn' : 'ok',
      };
    });

  const allBoardsRanked = Array.from(boardMap.values())
    .map((b) => ({
      ...b,
      totalBytes: b.firestoreBytes + b.cloudinaryBytes,
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes);

  const trashedBoards = allBoardsRanked.filter((b) => b.isTrashed);

  const report: StorageUsageReport = {
    scannedAt: Date.now(),
    durationMs: Math.round(performance.now() - startedAt),
    isLiveFirestore: true,
    isCloudinaryActive: isCloudinaryEnabled,
    approxReadsUsed,
    totalFirestoreBytes,
    totalFirestoreDocs,
    activeBoardCount,
    trashedBoardCount,
    totalUserCount: usersRes.docs.length,
    totalPostCount: postsRes.docs.length,
    totalChatMessages,
    largestDocBytes: heaviestDocs[0]?.bytes || 0,
    collections,
    heaviestDocs,
    topBoards: allBoardsRanked,
    trashedBoards,
    cloudinary,
    inlineBase64,
    localStorage: localStats,
  };

  cachedReport = report;
  return report;
}
