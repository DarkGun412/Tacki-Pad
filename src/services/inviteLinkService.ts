import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { ALLOWED_CLASSMATES } from '../config/allowedClassmates';

const VALID_MEMBER_IDS = new Set(ALLOWED_CLASSMATES.map((m) => m.id));

function sanitizeJoinLogs(logs: unknown): ClassmateJoinLog[] {
  if (!Array.isArray(logs)) return [];
  return (logs as ClassmateJoinLog[]).filter(
    (entry) => entry && typeof entry.memberId === 'string' && VALID_MEMBER_IDS.has(entry.memberId)
  );
}

export type InviteExpiryPreset = '1h' | '24h' | '7d' | '30d' | 'never';

export interface ClassmateJoinLog {
  memberId: string;
  studentId: string;
  nickname: string;
  joinedAt: number;
}

export interface WorkspaceInviteLink {
  token: string;
  createdAt: number;
  expiresAt: number | null;
  expiryPreset: InviteExpiryPreset;
  isActive: boolean;
  joinLogs: ClassmateJoinLog[];
}

export const INVITE_EXPIRY_OPTIONS: Array<{
  value: InviteExpiryPreset;
  label: string;
  durationMs: number | null;
}> = [
  { value: '1h', label: '1 ชั่วโมง', durationMs: 60 * 60 * 1000 },
  { value: '24h', label: '24 ชั่วโมง', durationMs: 24 * 60 * 60 * 1000 },
  { value: '7d', label: '7 วัน', durationMs: 7 * 24 * 60 * 60 * 1000 },
  { value: '30d', label: '30 วัน', durationMs: 30 * 24 * 60 * 60 * 1000 },
  { value: 'never', label: 'ไม่มีวันหมดอายุ', durationMs: null },
];

const STORAGE_KEY = 'tackipad_workspace_invite_link_v1';
const FIRESTORE_COLLECTION = 'workspaceConfig';
const FIRESTORE_DOC_ID = 'inviteLink';
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function generateSecureToken(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(14);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `tp-${raw.slice(0, 6)}-${raw.slice(6)}`;
}

function computeExpiry(preset: InviteExpiryPreset, from = Date.now()): number | null {
  const found = INVITE_EXPIRY_OPTIONS.find((o) => o.value === preset);
  if (!found || found.durationMs == null) return null;
  return from + found.durationMs;
}

function createDefaultLink(): WorkspaceInviteLink {
  const now = Date.now();
  return {
    token: generateSecureToken(),
    createdAt: now,
    expiresAt: computeExpiry('never', now),
    expiryPreset: 'never',
    isActive: true,
    joinLogs: [],
  };
}

function saveLocalLink(link: WorkspaceInviteLink): WorkspaceInviteLink {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(link));
  } catch {
    // Ignore storage quota errors
  }
  notifyListeners();
  return link;
}

async function persistLink(link: WorkspaceInviteLink): Promise<WorkspaceInviteLink> {
  const clean: WorkspaceInviteLink = {
    ...link,
    joinLogs: sanitizeJoinLogs(link.joinLogs),
  };
  saveLocalLink(clean);
  if (db) {
    try {
      await setDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID), clean);
    } catch (err) {
      console.error('Failed to sync invite link to Firestore:', err);
    }
  }
  return clean;
}

export function getWorkspaceInviteLink(): WorkspaceInviteLink {
  if (typeof window === 'undefined') return createDefaultLink();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceInviteLink;
      if (parsed && typeof parsed.token === 'string' && parsed.token.length > 4) {
        return {
          ...parsed,
          joinLogs: sanitizeJoinLogs(parsed.joinLogs),
        };
      }
    }
  } catch {
    // Fall through to recreate default link
  }
  return saveLocalLink(createDefaultLink());
}

export function subscribeToWorkspaceInviteLink(
  callback: (link: WorkspaceInviteLink) => void
): () => void {
  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as WorkspaceInviteLink;
          const normalized: WorkspaceInviteLink = {
            ...data,
            joinLogs: sanitizeJoinLogs(data.joinLogs),
          };
          saveLocalLink(normalized);
          callback(normalized);
        } else {
          const initial = getWorkspaceInviteLink();
          callback(initial);
          void setDoc(ref, initial).catch(() => {});
        }
      },
      () => {
        callback(getWorkspaceInviteLink());
      }
    );
  }

  callback(getWorkspaceInviteLink());
  const handler = () => callback(getWorkspaceInviteLink());
  listeners.add(handler);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) handler();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(handler);
    window.removeEventListener('storage', onStorage);
  };
}

export async function updateInviteExpiry(
  preset: InviteExpiryPreset
): Promise<WorkspaceInviteLink> {
  const current = getWorkspaceInviteLink();
  const next: WorkspaceInviteLink = {
    ...current,
    expiryPreset: preset,
    expiresAt: computeExpiry(preset, Date.now()),
  };
  return persistLink(next);
}

export async function resetWorkspaceInviteLink(
  preset?: InviteExpiryPreset
): Promise<WorkspaceInviteLink> {
  const current = getWorkspaceInviteLink();
  const nextPreset = preset ?? current.expiryPreset;
  const now = Date.now();
  const next: WorkspaceInviteLink = {
    ...current,
    token: generateSecureToken(),
    createdAt: now,
    expiryPreset: nextPreset,
    expiresAt: computeExpiry(nextPreset, now),
    isActive: true,
  };
  return persistLink(next);
}

export async function toggleWorkspaceInviteActive(
  isActive: boolean
): Promise<WorkspaceInviteLink> {
  const current = getWorkspaceInviteLink();
  return persistLink({ ...current, isActive });
}

export async function getWorkspaceInviteLinkAsync(): Promise<WorkspaceInviteLink | null> {
  if (db) {
    try {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID));
      if (snap.exists()) {
        const data = snap.data() as WorkspaceInviteLink;
        const normalized: WorkspaceInviteLink = {
          ...data,
          joinLogs: sanitizeJoinLogs(data.joinLogs),
        };
        saveLocalLink(normalized);
        return normalized;
      }
      return null;
    } catch {
      return getWorkspaceInviteLink();
    }
  }
  return getWorkspaceInviteLink();
}

export async function ensureWorkspaceInviteLink(): Promise<WorkspaceInviteLink> {
  const remote = await getWorkspaceInviteLinkAsync();
  if (remote) return remote;
  const fresh = getWorkspaceInviteLink();
  return persistLink(fresh);
}

export async function recordClassmateJoin(
  entry: Omit<ClassmateJoinLog, 'joinedAt'>
): Promise<void> {
  const remote = await getWorkspaceInviteLinkAsync();
  const current = remote ?? getWorkspaceInviteLink();
  const nextLogs: ClassmateJoinLog[] = [
    { ...entry, joinedAt: Date.now() },
    ...current.joinLogs.filter((l) => l.memberId !== entry.memberId),
  ].slice(0, 50);
  await persistLink({ ...current, joinLogs: nextLogs });
}

export function buildInviteUrl(token: string): string {
  if (typeof window === 'undefined') return `/join/${token}`;
  return `${window.location.origin}/join/${token}`;
}

export type InviteTokenStatus = 'valid' | 'invalid' | 'expired' | 'inactive';

function evaluateToken(
  token: string | undefined,
  link: WorkspaceInviteLink
): { status: InviteTokenStatus; link: WorkspaceInviteLink } {
  if (!token || token.trim() !== link.token) {
    return { status: 'invalid', link };
  }
  if (!link.isActive) {
    return { status: 'inactive', link };
  }
  if (link.expiresAt !== null && Date.now() > link.expiresAt) {
    return { status: 'expired', link };
  }
  return { status: 'valid', link };
}

export function validateInviteToken(token: string | undefined): {
  status: InviteTokenStatus;
  link: WorkspaceInviteLink;
} {
  return evaluateToken(token, getWorkspaceInviteLink());
}

/** Validates invite token against cloud Firestore when configured, falling back to local storage */
export async function validateInviteTokenAsync(token: string | undefined): Promise<{
  status: InviteTokenStatus;
  link: WorkspaceInviteLink;
}> {
  if (db) {
    try {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID));
      if (snap.exists()) {
        const remote = snap.data() as WorkspaceInviteLink;
        const normalized: WorkspaceInviteLink = {
          ...remote,
          joinLogs: sanitizeJoinLogs(remote.joinLogs),
        };
        saveLocalLink(normalized);
        return evaluateToken(token, normalized);
      }
    } catch {
      // Fall back to local cache
    }
  }
  return evaluateToken(token, getWorkspaceInviteLink());
}
