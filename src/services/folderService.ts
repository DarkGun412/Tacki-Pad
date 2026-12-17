import {
  collection,
  doc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { Board, Folder } from '../types';
import { mockStore } from './mockStore';

export function subscribeToFolders(
  userId: string,
  callback: (folders: Folder[]) => void,
  onError?: (err: Error) => void
) {
  if (!db || userId.startsWith('demo-')) {
    callback(mockStore.getFolders(userId));
    return mockStore.subscribe(() => callback(mockStore.getFolders(userId)));
  }

  const q = query(collection(db, 'folders'), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const folders = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Folder));
      folders.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
      callback(folders);
    },
    (err) => onError?.(err)
  );
}

export async function createFolder(
  name: string,
  parentId: string | null,
  ownerId: string,
  style?: { color?: string; icon?: string | null }
): Promise<string> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('กรุณาระบุชื่อโฟลเดอร์');

  if (!db || ownerId.startsWith('demo-')) {
    return mockStore.createFolder(trimmed, parentId, ownerId, style);
  }

  const now = Date.now();
  const payload: Omit<Folder, 'id'> = {
    name: trimmed,
    parentId,
    ownerId,
    order: now,
    color: style?.color || 'graphite',
    icon: style?.icon ?? null,
    createdAt: now,
    updatedAt: now,
  };
  const ref = await addDoc(collection(db, 'folders'), payload);
  return ref.id;
}

export async function updateFolder(
  folderId: string,
  updates: { name?: string; color?: string; icon?: string | null }
): Promise<void> {
  const clean: { name?: string; color?: string; icon?: string | null; updatedAt: number } = {
    updatedAt: Date.now(),
  };
  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) throw new Error('กรุณาระบุชื่อโฟลเดอร์');
    clean.name = trimmed;
  }
  if (updates.color !== undefined) clean.color = updates.color;
  if (updates.icon !== undefined) clean.icon = updates.icon;

  if (!db || folderId.startsWith('f-')) {
    mockStore.updateFolder(folderId, clean);
    return;
  }

  await updateDoc(doc(db, 'folders', folderId), clean);
}

export async function renameFolder(folderId: string, name: string): Promise<void> {
  return updateFolder(folderId, { name });
}

/** True if `candidateId` is the folder itself or one of its descendants. */
export function isFolderOrDescendant(
  folders: Folder[],
  folderId: string,
  candidateId: string | null
): boolean {
  let current = candidateId;
  const guard = new Set<string>();
  while (current) {
    if (current === folderId) return true;
    if (guard.has(current)) return false;
    guard.add(current);
    current = folders.find((f) => f.id === current)?.parentId ?? null;
  }
  return false;
}

export async function moveFolder(
  folders: Folder[],
  folderId: string,
  parentId: string | null
): Promise<void> {
  if (isFolderOrDescendant(folders, folderId, parentId)) {
    throw new Error('ไม่สามารถย้ายโฟลเดอร์เข้าไปในตัวเองได้');
  }

  if (!db || folderId.startsWith('f-')) {
    mockStore.moveFolder(folderId, parentId);
    return;
  }

  await updateDoc(doc(db, 'folders', folderId), { parentId, updatedAt: Date.now() });
}

/** Deletes a folder; its sub-folders and boards move up to the parent. */
export async function deleteFolder(
  folder: Folder,
  folders: Folder[],
  boards: Board[]
): Promise<void> {
  if (!db || folder.id.startsWith('f-')) {
    mockStore.deleteFolder(folder.id);
    return;
  }

  const batch = writeBatch(db);
  const now = Date.now();
  folders
    .filter((f) => f.parentId === folder.id)
    .forEach((f) =>
      batch.update(doc(db!, 'folders', f.id), { parentId: folder.parentId, updatedAt: now })
    );
  boards
    .filter((b) => b.folderId === folder.id && b.ownerId === folder.ownerId)
    .forEach((b) => batch.update(doc(db!, 'boards', b.id), { folderId: folder.parentId }));
  batch.delete(doc(db, 'folders', folder.id));
  await batch.commit();
}

export async function moveBoardToFolder(
  boardId: string,
  folderId: string | null
): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.moveBoardToFolder(boardId, folderId);
    return;
  }
  await updateDoc(doc(db, 'boards', boardId), { folderId });
}

export async function updateBoardTags(boardId: string, tags: string[]): Promise<void> {
  if (!db || boardId.startsWith('board-demo') || boardId.startsWith('board-')) {
    mockStore.updateBoard(boardId, { tags });
    return;
  }
  await updateDoc(doc(db, 'boards', boardId), { tags, updatedAt: Date.now() });
}
