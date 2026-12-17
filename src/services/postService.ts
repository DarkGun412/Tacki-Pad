import {
  collection,
  doc,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, isStorageEnabled, storage } from '../config/firebase';
import { Post, PostType, UserProfile } from '../types';
import { bumpBoardPostCount } from './boardService';
import {
  CLOUDINARY_MAX_FILE_BYTES,
  CLOUDINARY_MAX_IMAGE_BYTES,
  CLOUDINARY_MAX_VIDEO_BYTES,
  getPreferredImageDataUrl,
  isCloudinaryEnabled,
  optimizeImageToBlob,
  uploadToCloudinary,
} from './cloudinaryService';
import { mockStore } from './mockStore';

export interface CreatePostInput {
  boardId: string;
  type: PostType;
  title: string;
  content: string;
  contentHtml?: string;
  color: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  linkUrl?: string;
  codeContent?: string;
  codeLanguage?: string;
  columnName?: string;
  isCalendarNote?: boolean;
  isTimelineNote?: boolean;
  milestoneId?: string;
  scheduledDate?: string;
  scheduledEndDate?: string;
  scheduledTime?: string;
  scheduledEndTime?: string;
  location?: string;
  position?: { x: number; y: number };
  order?: number;
}

function extractDomain(url?: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function subscribeToBoardPosts(
  boardId: string,
  callback: (posts: Post[]) => void,
  onError?: (err: Error) => void
) {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    callback(mockStore.getPosts(boardId));
    return mockStore.subscribe(() => callback(mockStore.getPosts(boardId)));
  }

  const q = query(collection(db, 'posts'), where('boardId', '==', boardId));
  return onSnapshot(
    q,
    (snapshot) => {
      const posts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Post));
      posts.sort((a, b) => a.order - b.order || b.createdAt - a.createdAt);
      callback(posts);
    },
    (err) => onError?.(err)
  );
}

export async function fetchBoardPostsOnce(boardId: string): Promise<Post[]> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return mockStore.getPosts(boardId);
  }
  const q = query(collection(db, 'posts'), where('boardId', '==', boardId));
  const snapshot = await getDocs(q);
  const posts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Post));
  posts.sort((a, b) => a.order - b.order || b.createdAt - a.createdAt);
  return posts;
}

export async function createPost(
  input: CreatePostInput,
  user: UserProfile
): Promise<string> {
  const normalizedLink = input.linkUrl
    ? input.linkUrl.startsWith('http')
      ? input.linkUrl
      : `https://${input.linkUrl}`
    : '';

  if (!db || input.boardId.startsWith('board-demo') || input.boardId.startsWith('board-')) {
    return mockStore.createPost({
      boardId: input.boardId,
      type: input.type,
      title: input.title.trim(),
      content: input.content.trim(),
      contentHtml: input.contentHtml || '',
      color: input.color || 'default',
      mediaUrl: input.mediaUrl || '',
      mediaName: input.mediaName || '',
      mediaSize: input.mediaSize || 0,
      linkUrl: normalizedLink,
      linkDomain: extractDomain(normalizedLink),
      codeContent: input.codeContent ?? '',
      codeLanguage: input.codeLanguage || 'typescript',
      columnName: input.columnName || '',
      isCalendarNote: Boolean(input.isCalendarNote),
      isTimelineNote: Boolean(input.isTimelineNote),
      milestoneId: input.milestoneId || '',
      scheduledDate: input.scheduledDate || '',
      scheduledEndDate: input.scheduledEndDate || '',
      scheduledTime: input.scheduledTime || '',
      scheduledEndTime: input.scheduledEndTime || '',
      location: (input.location || '').trim(),
      position: input.position || {
        x: 40 + Math.floor(Math.random() * 240),
        y: 40 + Math.floor(Math.random() * 180),
      },
      order: input.order ?? Date.now(),
      authorId: user.uid,
      authorName: user.displayName,
      authorPhoto: user.photoURL || '',
    });
  }

  const now = Date.now();
  const payload: Omit<Post, 'id'> = {
    boardId: input.boardId,
    type: input.type,
    title: input.title.trim(),
    content: input.content.trim(),
    ...(input.contentHtml ? { contentHtml: input.contentHtml } : {}),
    color: input.color || 'default',
    mediaUrl: input.mediaUrl || '',
    mediaName: input.mediaName || '',
    mediaSize: input.mediaSize || 0,
    linkUrl: normalizedLink,
    linkDomain: extractDomain(normalizedLink),
    codeContent: input.codeContent ?? '',
    codeLanguage: input.codeLanguage || 'typescript',
    columnName: input.columnName || '',
    isCalendarNote: Boolean(input.isCalendarNote),
    isTimelineNote: Boolean(input.isTimelineNote),
    milestoneId: input.milestoneId || '',
    scheduledDate: input.scheduledDate || '',
    scheduledEndDate: input.scheduledEndDate || '',
    scheduledTime: input.scheduledTime || '',
    scheduledEndTime: input.scheduledEndTime || '',
    location: (input.location || '').trim(),
    position: input.position || {
      x: 40 + Math.floor(Math.random() * 240),
      y: 40 + Math.floor(Math.random() * 180),
    },
    order: input.order ?? now,
    authorId: user.uid,
    authorName: user.displayName,
    authorPhoto: user.photoURL || '',
    reactionCounts: { like: 0, love: 0, idea: 0, celebrate: 0 },
    commentCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await addDoc(collection(db, 'posts'), payload);
  void bumpBoardPostCount(input.boardId, 1).catch(() => {});
  return docRef.id;
}

export async function updatePost(
  postId: string,
  updates: Partial<Omit<Post, 'id' | 'boardId' | 'authorId' | 'createdAt'>>
): Promise<void> {
  const rawPatch: Partial<Post> = {
    ...updates,
    updatedAt: Date.now(),
  };
  if (typeof rawPatch.title === 'string') {
    rawPatch.title = rawPatch.title.trim();
  }
  if (typeof rawPatch.content === 'string') {
    rawPatch.content = rawPatch.content.trim();
  }
  if (typeof rawPatch.linkUrl === 'string') {
    const trimmedLink = rawPatch.linkUrl.trim();
    const normalizedLink = trimmedLink
      ? trimmedLink.startsWith('http')
        ? trimmedLink
        : `https://${trimmedLink}`
      : '';
    rawPatch.linkUrl = normalizedLink;
    rawPatch.linkDomain = extractDomain(normalizedLink);
  }
  const cleanPatch = Object.fromEntries(
    Object.entries(rawPatch).filter(([, value]) => value !== undefined)
  ) as Partial<Post>;

  if (!db || postId.startsWith('post-')) {
    mockStore.updatePost(postId, cleanPatch);
    return;
  }

  await updateDoc(doc(db, 'posts', postId), cleanPatch);
}

export async function deletePost(boardId: string, postId: string): Promise<void> {
  if (!db || postId.startsWith('post-')) {
    mockStore.deletePost(postId);
    return;
  }

  await deleteDoc(doc(db, 'posts', postId));
  void bumpBoardPostCount(boardId, -1).catch(() => {});
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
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
      reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
    };
    img.src = objectUrl;
  });
}

const MAX_INLINE_FILE_BYTES = 600 * 1024; // 600KB fits safely under Firestore's 1MB document limit after base64

async function encodeMediaInline(file: File): Promise<{ url: string; name: string; size: number }> {
  if (file.type.startsWith('image/')) {
    let dataUrl = await compressImageToDataUrl(file, 1280, 0.82);
    if (dataUrl.length > 750_000) {
      dataUrl = await compressImageToDataUrl(file, 900, 0.7);
    }
    if (dataUrl.length > 850_000) {
      dataUrl = await compressImageToDataUrl(file, 640, 0.6);
    }
    return { url: dataUrl, name: file.name, size: file.size };
  }

  if (file.size <= MAX_INLINE_FILE_BYTES) {
    const dataUrl = await readFileAsDataUrl(file);
    return { url: dataUrl, name: file.name, size: file.size };
  }

  const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
  if (file.type.startsWith('video/')) {
    throw new Error(
      `วิดีโอขนาด ${sizeMb}MB เกินโควตาฟรี (600KB) กรุณาวางลิงก์ YouTube หรือ Google Drive ในช่องลิงก์แทนครับ`
    );
  }
  throw new Error(
    `ไฟล์ขนาด ${sizeMb}MB เกิน 600KB สำหรับโควตาฟรี กรุณาฝากไฟล์บน Google Drive แล้ววางลิงก์ในช่องด้านบนแทนครับ`
  );
}

export async function uploadPostMedia(
  boardId: string,
  file: File
): Promise<{ url: string; name: string; size: number }> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    return {
      url: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    };
  }

  // Primary cloud media storage: Cloudinary (free tier, WebP-optimized, up to 10MB image/file & 25MB video)
  if (isCloudinaryEnabled) {
    if (file.type.startsWith('image/')) {
      if (file.size > CLOUDINARY_MAX_IMAGE_BYTES) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        throw new Error(`รูปภาพขนาด ${sizeMb}MB ใหญ่เกินกำหนด (ไม่เกิน 10MB)`);
      }
      try {
        const { blob, filename } = await optimizeImageToBlob(file, {
          maxDim: 1600,
          quality: 0.84,
        });
        const uploaded = await uploadToCloudinary(blob, {
          folder: 'tackipad/posts',
          filename,
          resourceType: 'image',
        });
        return {
          url: uploaded.url,
          name: file.name,
          size: uploaded.bytes || file.size,
        };
      } catch {
        // Fallback to inline compressed Data URL if Cloudinary is transiently unreachable
        return encodeMediaInline(file);
      }
    }

    if (file.type.startsWith('video/')) {
      if (file.size > CLOUDINARY_MAX_VIDEO_BYTES) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        throw new Error(
          `วิดีโอขนาด ${sizeMb}MB เกินกำหนด (ไม่เกิน 25MB) กรุณาวางลิงก์ YouTube หรือ Google Drive แทนครับ`
        );
      }
      const uploaded = await uploadToCloudinary(file, {
        folder: 'tackipad/videos',
        filename: file.name,
        resourceType: 'video',
      });
      return {
        url: uploaded.url,
        name: file.name,
        size: uploaded.bytes || file.size,
      };
    }

    if (file.size > CLOUDINARY_MAX_FILE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      throw new Error(
        `ไฟล์ขนาด ${sizeMb}MB เกินกำหนด (ไม่เกิน 10MB) กรุณาฝากไฟล์บน Google Drive แล้ววางลิงก์แทนครับ`
      );
    }
    const uploaded = await uploadToCloudinary(file, {
      folder: 'tackipad/files',
      filename: file.name,
      resourceType: 'raw',
    });
    return {
      url: uploaded.url,
      name: file.name,
      size: uploaded.bytes || file.size,
    };
  }

  // Skip Firebase Cloud Storage on Spark plan to avoid 10-minute SDK retry hangs
  if (!isStorageEnabled || !storage) {
    return encodeMediaInline(file);
  }

  try {
    const fileRef = ref(storage, `boards/${boardId}/posts/${Date.now()}_${file.name}`);
    await uploadBytes(fileRef, file);
    const url = await getDownloadURL(fileRef);
    return { url, name: file.name, size: file.size };
  } catch {
    return encodeMediaInline(file);
  }
}
