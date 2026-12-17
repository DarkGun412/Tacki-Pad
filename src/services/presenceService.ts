import {
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { UserProfile } from '../types';

export interface BoardPresenceUser {
  userId: string;
  displayName: string;
  photoURL?: string;
  lastSeenMs: number;
}

interface StoredPresenceSession {
  sessionId: string;
  userId: string;
  displayName: string;
  photoURL?: string;
  lastSeen?: Timestamp | number | null;
}

const FIRESTORE_COLLECTION = 'workspaceConfig';
const HEARTBEAT_MS = 45_000;
const ACTIVE_TTL_MS = 115_000;
const STALE_PRUNE_MS = 240_000;
const TICK_MS = 15_000;
const HIDDEN_LEAVE_DELAY_MS = 20_000;

function createSessionId(uid: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'u';
  const rand = Math.random().toString(36).slice(2, 8);
  return `s_${safeUid}_${Date.now().toString(36)}_${rand}`;
}

function toMillis(val: Timestamp | number | null | undefined): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return null;
}

function localStorageKey(boardId: string): string {
  return `tackipad_presence_${boardId}`;
}

/**
 * Joins real-time presence for a board and subscribes to currently active users on this board.
 * - Immediately registers the current user when entering the board.
 * - Sends periodic heartbeats using Firestore serverTimestamp() (immune to client clock skew).
 * - Immediately removes the session when leaving the board, navigating away, or closing the tab.
 * - Automatically expires stale/crashed sessions after ACTIVE_TTL_MS.
 */
export function subscribeToBoardPresence(
  boardId: string,
  user: Pick<UserProfile, 'uid' | 'displayName' | 'photoURL'> | null | undefined,
  onChange: (activeUsers: BoardPresenceUser[]) => void
): () => void {
  if (!boardId) {
    onChange([]);
    return () => {};
  }

  // Demo / offline fallback via localStorage + cross-tab storage events
  if (!db || boardId.startsWith('board-demo') || user?.uid.startsWith('demo-')) {
    const key = localStorageKey(boardId);
    const sessionId = user ? createSessionId(user.uid) : null;

    const readMap = (): Record<string, StoredPresenceSession> => {
      try {
        const raw = localStorage.getItem(key);
        return raw ? (JSON.parse(raw) as Record<string, StoredPresenceSession>) : {};
      } catch {
        return {};
      }
    };

    const writeMap = (map: Record<string, StoredPresenceSession>) => {
      try {
        localStorage.setItem(key, JSON.stringify(map));
      } catch {
        // ignore storage errors
      }
    };

    const emitLocal = () => {
      const now = Date.now();
      const map = readMap();
      const byUser = new Map<string, BoardPresenceUser>();
      Object.values(map).forEach((s) => {
        const ms = toMillis(s.lastSeen);
        if (!s.userId || ms === null || now - ms > ACTIVE_TTL_MS) return;
        const prev = byUser.get(s.userId);
        if (!prev || ms > prev.lastSeenMs) {
          byUser.set(s.userId, {
            userId: s.userId,
            displayName: s.displayName || 'สมาชิก',
            photoURL: s.photoURL || '',
            lastSeenMs: ms,
          });
        }
      });
      onChange(Array.from(byUser.values()));
    };

    const beatLocal = () => {
      if (!user || !sessionId) return;
      const now = Date.now();
      const map = readMap();
      Object.keys(map).forEach((k) => {
        const ms = toMillis(map[k]?.lastSeen);
        if (ms !== null && now - ms > STALE_PRUNE_MS) delete map[k];
      });
      map[sessionId] = {
        sessionId,
        userId: user.uid,
        displayName: user.displayName || 'สมาชิก',
        photoURL: user.photoURL || '',
        lastSeen: now,
      };
      writeMap(map);
      emitLocal();
    };

    const leaveLocal = () => {
      if (!sessionId) return;
      const map = readMap();
      if (sessionId in map) {
        delete map[sessionId];
        writeMap(map);
      }
    };

    beatLocal();
    emitLocal();
    const hbTimer = window.setInterval(beatLocal, HEARTBEAT_MS);
    const tickTimer = window.setInterval(emitLocal, TICK_MS);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) emitLocal();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', leaveLocal);
    window.addEventListener('beforeunload', leaveLocal);

    return () => {
      window.clearInterval(hbTimer);
      window.clearInterval(tickTimer);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', leaveLocal);
      window.removeEventListener('beforeunload', leaveLocal);
      leaveLocal();
    };
  }

  const firestore = db;
  const presenceRef = doc(firestore, FIRESTORE_COLLECTION, `presence_${boardId}`);
  const sessionId = user ? createSessionId(user.uid) : null;

  let disposed = false;
  let latestSessions: Record<string, StoredPresenceSession> = {};
  let serverOffsetMs: number | null = null;
  let lastSnapshotLocalMs = Date.now();
  let lastDocServerMs: number | null = null;

  const computeActiveUsers = () => {
    const nowLocal = Date.now();
    const estimatedServerNow =
      serverOffsetMs !== null
        ? nowLocal + serverOffsetMs
        : lastDocServerMs !== null
        ? lastDocServerMs + (nowLocal - lastSnapshotLocalMs)
        : nowLocal;

    const byUser = new Map<string, BoardPresenceUser>();
    Object.values(latestSessions).forEach((session) => {
      if (!session || !session.userId) return;
      const resolvedMs = toMillis(session.lastSeen);
      // Pending local serverTimestamp write has null lastSeen -> treat as live right now
      const effectiveMs = resolvedMs === null ? estimatedServerNow : resolvedMs;
      const ageMs = estimatedServerNow - effectiveMs;

      if (ageMs > ACTIVE_TTL_MS) return;

      const existing = byUser.get(session.userId);
      if (!existing || effectiveMs > existing.lastSeenMs) {
        byUser.set(session.userId, {
          userId: session.userId,
          displayName: session.displayName || 'สมาชิก',
          photoURL: session.photoURL || '',
          lastSeenMs: effectiveMs,
        });
      }
    });

    const list = Array.from(byUser.values()).sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'th')
    );
    onChange(list);
  };

  let hasJoined = false;
  let hasLeft = false;
  let hiddenLeaveTimer: number | null = null;

  const clearHiddenLeaveTimer = () => {
    if (hiddenLeaveTimer !== null) {
      window.clearTimeout(hiddenLeaveTimer);
      hiddenLeaveTimer = null;
    }
  };

  const sendHeartbeat = async (pruneStale = false) => {
    if (disposed || !user || !sessionId) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
      hasJoined = true;
      hasLeft = false;
      await setDoc(
        presenceRef,
        {
          boardId,
          sessions: {
            [sessionId]: {
              sessionId,
              userId: user.uid,
              displayName: user.displayName || 'สมาชิก',
              photoURL: user.photoURL || '',
              lastSeen: serverTimestamp(),
            },
          },
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      if (pruneStale && serverOffsetMs !== null) {
        const estimatedNow = Date.now() + serverOffsetMs;
        const stalePatch: Record<string, ReturnType<typeof deleteField>> = {};
        let hasStale = false;
        Object.entries(latestSessions).forEach(([key, s]) => {
          if (key === sessionId) return;
          const ms = toMillis(s?.lastSeen);
          if (ms !== null && estimatedNow - ms > STALE_PRUNE_MS) {
            stalePatch[`sessions.${key}`] = deleteField();
            hasStale = true;
          }
        });
        if (hasStale) {
          void updateDoc(presenceRef, stalePatch).catch(() => {});
        }
      }
    } catch {
      // Ignore transient offline errors; next heartbeat will recover
    }
  };

  const sendLeave = () => {
    if (hasLeft || !hasJoined || !user || !sessionId) return;
    hasLeft = true;
    void updateDoc(presenceRef, {
      [`sessions.${sessionId}`]: deleteField(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  // Subscribe first so we see everyone immediately
  const unsubSnapshot = onSnapshot(
    presenceRef,
    (snap) => {
      if (disposed) return;
      lastSnapshotLocalMs = Date.now();
      if (!snap.exists()) {
        latestSessions = {};
        computeActiveUsers();
        return;
      }

      const data = snap.data() as {
        sessions?: Record<string, StoredPresenceSession>;
        updatedAt?: Timestamp | number | null;
      };
      latestSessions = data.sessions || {};

      // Calibrate exact server clock offset using our own resolved serverTimestamp
      if (sessionId) {
        const ownMs = toMillis(latestSessions[sessionId]?.lastSeen);
        if (ownMs !== null) {
          serverOffsetMs = ownMs - lastSnapshotLocalMs;
        }
      }

      // Also track freshest server timestamp in the document as fallback reference clock
      let maxMs = toMillis(data.updatedAt) ?? 0;
      Object.values(latestSessions).forEach((s) => {
        const ms = toMillis(s?.lastSeen);
        if (ms !== null && ms > maxMs) maxMs = ms;
      });
      if (maxMs > 0) {
        lastDocServerMs = maxMs;
      }

      computeActiveUsers();
    },
    () => {
      // Ignore snapshot read errors
    }
  );

  // Immediately announce presence on enter
  void sendHeartbeat(false);

  const heartbeatTimer = window.setInterval(() => {
    void sendHeartbeat(true);
  }, HEARTBEAT_MS);

  const expiryTicker = window.setInterval(() => {
    computeActiveUsers();
  }, TICK_MS);

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      clearHiddenLeaveTimer();
      hasLeft = false;
      void sendHeartbeat(false);
    } else if (document.visibilityState === 'hidden') {
      clearHiddenLeaveTimer();
      hiddenLeaveTimer = window.setTimeout(() => {
        hiddenLeaveTimer = null;
        if (!disposed && document.visibilityState === 'hidden') {
          sendLeave();
        }
      }, HIDDEN_LEAVE_DELAY_MS);
    }
  };

  const handlePageHide = () => {
    clearHiddenLeaveTimer();
    sendLeave();
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('beforeunload', handlePageHide);

  return () => {
    disposed = true;
    clearHiddenLeaveTimer();
    window.clearInterval(heartbeatTimer);
    window.clearInterval(expiryTicker);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('beforeunload', handlePageHide);
    unsubSnapshot();
    sendLeave();
  };
}
