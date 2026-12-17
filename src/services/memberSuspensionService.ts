import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

const FIRESTORE_COLLECTION = 'workspaceConfig';
const SUSPENDED_DOC_ID = 'suspendedMembers';
const STORAGE_KEY = 'tackipad_suspended_members_v1';

const localListeners = new Set<() => void>();

function notifyLocalListeners() {
  localListeners.forEach((fn) => fn());
}

function normalizeKeys(keys: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of keys) {
    const clean = (raw || '').trim().toLowerCase();
    // Never allow suspending the primary workspace owner account
    if (!clean || clean === 'gun') continue;
    out.add(clean);
  }
  return Array.from(out);
}

function readLocalSuspended(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? normalizeKeys(parsed as string[]) : [];
  } catch {
    return [];
  }
}

function saveLocalSuspended(ids: string[]): void {
  const clean = normalizeKeys(ids);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  notifyLocalListeners();
}

export async function fetchSuspendedMembersAsync(): Promise<string[]> {
  if (db) {
    try {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, SUSPENDED_DOC_ID));
      if (snap.exists()) {
        const data = snap.data() as { ids?: string[] };
        const clean = Array.isArray(data.ids) ? normalizeKeys(data.ids) : [];
        saveLocalSuspended(clean);
        return clean;
      }
      return [];
    } catch {
      return readLocalSuspended();
    }
  }
  return readLocalSuspended();
}

export function subscribeToSuspendedMembers(
  callback: (ids: string[]) => void
): () => void {
  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, SUSPENDED_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { ids?: string[] };
          const clean = Array.isArray(data.ids) ? normalizeKeys(data.ids) : [];
          saveLocalSuspended(clean);
          callback(clean);
        } else {
          saveLocalSuspended([]);
          callback([]);
        }
      },
      () => {
        callback(readLocalSuspended());
      }
    );
  }

  const emit = () => callback(readLocalSuspended());
  emit();
  localListeners.add(emit);
  return () => {
    localListeners.delete(emit);
  };
}

export function isMemberSuspended(
  suspendedIds: string[] | Set<string>,
  target: { uid?: string | null; memberId?: string | null; allUids?: string[] }
): boolean {
  const lookup =
    suspendedIds instanceof Set
      ? suspendedIds
      : new Set(suspendedIds.map((x) => x.toLowerCase()));
  if (lookup.size === 0) return false;
  const candidateKeys = normalizeKeys([
    target.uid,
    target.memberId,
    ...(target.allUids || []),
  ]);
  return candidateKeys.some((k) => lookup.has(k));
}

export async function setMemberSuspended(
  targetKeys: Array<string | null | undefined>,
  suspended: boolean
): Promise<string[]> {
  const cleanTargets = normalizeKeys(targetKeys);
  if (cleanTargets.length === 0) {
    return fetchSuspendedMembersAsync();
  }

  const current = await fetchSuspendedMembersAsync();
  const nextSet = new Set(current);
  if (suspended) {
    cleanTargets.forEach((k) => nextSet.add(k));
  } else {
    cleanTargets.forEach((k) => nextSet.delete(k));
  }

  const nextList = Array.from(nextSet);
  saveLocalSuspended(nextList);

  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, SUSPENDED_DOC_ID), {
      ids: nextList,
      updatedAt: Date.now(),
    });
  }

  return nextList;
}
