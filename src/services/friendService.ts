import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { Board, UserProfile } from '../types';
import { resolveCleanMemberHandle, sanitizeLegacyBio } from './authService';

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

export interface FriendRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUserPhoto?: string;
  toUserId: string;
  toUserName: string;
  toUserPhoto?: string;
  status: FriendRequestStatus;
  createdAt: number;
  updatedAt: number;
}

export interface Friendship {
  id: string;
  userIds: [string, string];
  createdAt: number;
}

export interface SocialGraph {
  requests: Record<string, FriendRequest>;
  friendships: Record<string, Friendship>;
}

export type FriendRelationshipStatus =
  | 'self'
  | 'friends'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'none';

export interface FriendRelationshipInfo {
  status: FriendRelationshipStatus;
  request?: FriendRequest;
  friendship?: Friendship;
}

const FIRESTORE_COLLECTION = 'workspaceConfig';
const SOCIAL_DOC_ID = 'socialGraph';
const LOCAL_STORAGE_KEY = 'tackipad_social_graph_v1';

const EMPTY_GRAPH: SocialGraph = { requests: {}, friendships: {} };
const localListeners = new Set<() => void>();

function notifyLocal() {
  localListeners.forEach((fn) => fn());
}

function readLocalGraph(): SocialGraph {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return EMPTY_GRAPH;
    const parsed = JSON.parse(raw) as Partial<SocialGraph>;
    return {
      requests: parsed.requests || {},
      friendships: parsed.friendships || {},
    };
  } catch {
    return EMPTY_GRAPH;
  }
}

function writeLocalGraph(graph: SocialGraph): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(graph));
  } catch {
    // ignore storage quota errors
  }
  notifyLocal();
}

export function getFriendshipPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}__${uidB}` : `${uidB}__${uidA}`;
}

export function getFriendRequestId(fromUid: string, toUid: string): string {
  return `fr_${fromUid}__${toUid}`;
}

const SOCIAL_LISTENER_GRACE_MS = 30_000;
const socialGraphPool: {
  listeners: Set<(graph: SocialGraph) => void>;
  latest: SocialGraph;
  hasData: boolean;
  unsubFirestore: (() => void) | null;
  cleanupTimer: number | null;
} = {
  listeners: new Set(),
  latest: EMPTY_GRAPH,
  hasData: false,
  unsubFirestore: null,
  cleanupTimer: null,
};

export function subscribeToSocialGraph(
  callback: (graph: SocialGraph) => void
): () => void {
  if (!db) {
    callback(readLocalGraph());
    const listener = () => callback(readLocalGraph());
    localListeners.add(listener);
    return () => {
      localListeners.delete(listener);
    };
  }

  if (socialGraphPool.cleanupTimer !== null) {
    window.clearTimeout(socialGraphPool.cleanupTimer);
    socialGraphPool.cleanupTimer = null;
  }

  socialGraphPool.listeners.add(callback);
  if (socialGraphPool.hasData) {
    callback(socialGraphPool.latest);
  }

  if (!socialGraphPool.unsubFirestore) {
    const ref = doc(db, FIRESTORE_COLLECTION, SOCIAL_DOC_ID);
    socialGraphPool.unsubFirestore = onSnapshot(
      ref,
      (snap) => {
        const next: SocialGraph = !snap.exists()
          ? EMPTY_GRAPH
          : {
              requests: (snap.data() as Partial<SocialGraph>).requests || {},
              friendships: (snap.data() as Partial<SocialGraph>).friendships || {},
            };
        socialGraphPool.latest = next;
        socialGraphPool.hasData = true;
        socialGraphPool.listeners.forEach((fn) => fn(next));
      },
      () => {
        const fallback = readLocalGraph();
        if (!socialGraphPool.hasData) {
          socialGraphPool.listeners.forEach((fn) => fn(fallback));
        }
      }
    );
  }

  return () => {
    socialGraphPool.listeners.delete(callback);
    if (socialGraphPool.listeners.size === 0 && socialGraphPool.unsubFirestore) {
      socialGraphPool.cleanupTimer = window.setTimeout(() => {
        socialGraphPool.cleanupTimer = null;
        if (socialGraphPool.listeners.size === 0 && socialGraphPool.unsubFirestore) {
          socialGraphPool.unsubFirestore();
          socialGraphPool.unsubFirestore = null;
        }
      }, SOCIAL_LISTENER_GRACE_MS);
    }
  };
}

export function getRelationship(
  graph: SocialGraph,
  myUid: string | undefined,
  targetUid: string | undefined
): FriendRelationshipInfo {
  if (!myUid || !targetUid) return { status: 'none' };
  if (myUid === targetUid) return { status: 'self' };

  const pairId = getFriendshipPairId(myUid, targetUid);
  const friendship = graph.friendships[pairId];
  if (friendship) {
    return { status: 'friends', friendship };
  }

  const incomingId = getFriendRequestId(targetUid, myUid);
  const incoming = graph.requests[incomingId];
  if (incoming && incoming.status === 'pending') {
    return { status: 'incoming_pending', request: incoming };
  }

  const outgoingId = getFriendRequestId(myUid, targetUid);
  const outgoing = graph.requests[outgoingId];
  if (outgoing && outgoing.status === 'pending') {
    return { status: 'outgoing_pending', request: outgoing };
  }

  return { status: 'none' };
}

export function getUserFriendIds(graph: SocialGraph, uid: string | undefined): string[] {
  if (!uid) return [];
  const ids = new Set<string>();
  Object.values(graph.friendships).forEach((f) => {
    if (!Array.isArray(f?.userIds)) return;
    if (f.userIds[0] === uid && f.userIds[1]) ids.add(f.userIds[1]);
    else if (f.userIds[1] === uid && f.userIds[0]) ids.add(f.userIds[0]);
  });
  return Array.from(ids);
}

export interface ResolvedProfileDetails {
  uid: string;
  displayName: string;
  photoURL: string;
  coverURL: string;
  email: string;
  bio: string;
  role?: 'owner' | 'member';
  createdAt?: number;
  publicBoards: Board[];
}

export async function fetchUserProfileDetails(target: {
  userId?: string;
  displayName?: string;
  photoURL?: string;
}): Promise<ResolvedProfileDetails | null> {
  let profileDoc: UserProfile | null = null;

  if (db) {
    if (target.userId && !target.userId.startsWith('demo-')) {
      try {
        const snap = await getDoc(doc(db, 'users', target.userId));
        if (snap.exists()) {
          profileDoc = { uid: snap.id, ...snap.data() } as UserProfile;
        }
      } catch {
        // ignore read error
      }
    }

    if (!profileDoc && target.displayName) {
      try {
        const allUsers = await getDocs(collection(db, 'users'));
        const norm = target.displayName.trim().toLowerCase();
        const found = allUsers.docs.find((d) => {
          const data = d.data() as Partial<UserProfile>;
          return (data.displayName || '').trim().toLowerCase() === norm;
        });
        if (found) {
          profileDoc = { uid: found.id, ...found.data() } as UserProfile;
        }
      } catch {
        // ignore
      }
    }
  }

  const uid = profileDoc?.uid || target.userId || '';
  const displayName = profileDoc?.displayName || target.displayName || 'สมาชิก TackiPad';
  const photoURL =
    profileDoc?.photoURL !== undefined ? profileDoc.photoURL : target.photoURL || '';
  const coverURL = profileDoc?.coverURL || '';
  const email = resolveCleanMemberHandle(profileDoc);
  const bio = sanitizeLegacyBio(profileDoc?.bio);

  let publicBoards: Board[] = [];
  if (db && uid && !uid.startsWith('demo-')) {
    try {
      const boardsSnap = await getDocs(
        query(collection(db, 'boards'), where('privacy', '==', 'public'))
      );
      publicBoards = boardsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Board))
        .filter((b) => !b.isTrashed && b.ownerId === uid)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      publicBoards = [];
    }
  }

  return {
    uid,
    displayName,
    photoURL,
    coverURL,
    email,
    bio,
    role: profileDoc?.role,
    createdAt: profileDoc?.createdAt,
    publicBoards,
  };
}

export async function fetchUsersByIds(uids: string[]): Promise<UserProfile[]> {
  if (!db || uids.length === 0) return [];
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const results = await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db!, 'users', uid));
        if (snap.exists()) {
          return { uid: snap.id, ...snap.data() } as UserProfile;
        }
      } catch {
        // ignore
      }
      return null;
    })
  );
  return results.filter((u): u is UserProfile => Boolean(u));
}

export async function sendFriendRequest(
  fromUser: UserProfile,
  target: { uid: string; displayName: string; photoURL?: string }
): Promise<{ status: 'sent' | 'accepted_mutual' | 'already_friends' }> {
  if (!target.uid || fromUser.uid === target.uid) {
    throw new Error('ไม่สามารถเพิ่มตัวเองเป็นเพื่อนได้');
  }

  const now = Date.now();
  const pairId = getFriendshipPairId(fromUser.uid, target.uid);
  const outgoingId = getFriendRequestId(fromUser.uid, target.uid);
  const incomingId = getFriendRequestId(target.uid, fromUser.uid);

  if (!db || fromUser.uid.startsWith('demo-')) {
    const graph = readLocalGraph();
    if (graph.friendships[pairId]) return { status: 'already_friends' };
    const existingIncoming = graph.requests[incomingId];
    if (existingIncoming && existingIncoming.status === 'pending') {
      graph.requests[incomingId] = { ...existingIncoming, status: 'accepted', updatedAt: now };
      graph.friendships[pairId] = {
        id: pairId,
        userIds: fromUser.uid < target.uid ? [fromUser.uid, target.uid] : [target.uid, fromUser.uid],
        createdAt: now,
      };
      writeLocalGraph(graph);
      return { status: 'accepted_mutual' };
    }
    graph.requests[outgoingId] = {
      id: outgoingId,
      fromUserId: fromUser.uid,
      fromUserName: fromUser.displayName,
      fromUserPhoto: fromUser.photoURL || '',
      toUserId: target.uid,
      toUserName: target.displayName,
      toUserPhoto: target.photoURL || '',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    writeLocalGraph(graph);
    return { status: 'sent' };
  }

  const ref = doc(db, FIRESTORE_COLLECTION, SOCIAL_DOC_ID);
  const snap = await getDoc(ref);
  const data = (snap.exists() ? snap.data() : EMPTY_GRAPH) as Partial<SocialGraph>;
  const friendships = data.friendships || {};
  const requests = data.requests || {};

  if (friendships[pairId]) {
    return { status: 'already_friends' };
  }

  // If the target user already sent us a pending request, accept it immediately!
  const incoming = requests[incomingId];
  if (incoming && incoming.status === 'pending') {
    await acceptFriendRequest(incomingId, fromUser);
    return { status: 'accepted_mutual' };
  }

  const request: FriendRequest = {
    id: outgoingId,
    fromUserId: fromUser.uid,
    fromUserName: fromUser.displayName,
    fromUserPhoto: fromUser.photoURL || '',
    toUserId: target.uid,
    toUserName: target.displayName,
    toUserPhoto: target.photoURL || '',
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(
    ref,
    {
      requests: {
        [outgoingId]: request,
      },
      updatedAt: now,
    },
    { merge: true }
  );

  // Send real-time friend request notification to the recipient
  await addDoc(collection(db, 'notifications'), {
    userId: target.uid,
    type: 'friend_request',
    title: 'คำขอเป็นเพื่อนใหม่',
    message: `${fromUser.displayName} ส่งคำขอเป็นเพื่อนถึงคุณ`,
    actorId: fromUser.uid,
    actorName: fromUser.displayName,
    actorPhoto: fromUser.photoURL || '',
    friendRequestId: outgoingId,
    friendRequestStatus: 'pending',
    read: false,
    createdAt: now,
  });

  return { status: 'sent' };
}

export async function cancelFriendRequest(
  requestId: string,
  myUid?: string
): Promise<void> {
  if (!db || myUid?.startsWith('demo-')) {
    const graph = readLocalGraph();
    delete graph.requests[requestId];
    writeLocalGraph(graph);
    return;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, SOCIAL_DOC_ID);
  await updateDoc(ref, {
    [`requests.${requestId}`]: deleteField(),
    updatedAt: Date.now(),
  });
}

export async function acceptFriendRequest(
  requestId: string,
  currentUser: UserProfile,
  notificationId?: string,
  fallbackActor?: { actorId?: string; actorName?: string }
): Promise<void> {
  const now = Date.now();

  if (!db || currentUser.uid.startsWith('demo-')) {
    const graph = readLocalGraph();
    const req = graph.requests[requestId];
    const fromUid = req?.fromUserId || fallbackActor?.actorId;
    if (!fromUid) return;
    const pairId = getFriendshipPairId(currentUser.uid, fromUid);
    if (req) {
      graph.requests[requestId] = { ...req, status: 'accepted', updatedAt: now };
    }
    graph.friendships[pairId] = {
      id: pairId,
      userIds: currentUser.uid < fromUid ? [currentUser.uid, fromUid] : [fromUid, currentUser.uid],
      createdAt: now,
    };
    writeLocalGraph(graph);
    return;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, SOCIAL_DOC_ID);
  const snap = await getDoc(ref);
  const data = (snap.exists() ? snap.data() : EMPTY_GRAPH) as Partial<SocialGraph>;
  const req = data.requests?.[requestId];
  const fromUid = req?.fromUserId || fallbackActor?.actorId;
  const fromName = req?.fromUserName || fallbackActor?.actorName || 'สมาชิก';

  if (!fromUid) {
    if (notificationId) {
      await updateDoc(doc(db, 'notifications', notificationId), {
        read: true,
        friendRequestStatus: 'declined',
      }).catch(() => {});
    }
    throw new Error('คำขอเป็นเพื่อนนี้ถูกยกเลิกไปแล้ว');
  }

  const pairId = getFriendshipPairId(currentUser.uid, fromUid);
  const friendship: Friendship = {
    id: pairId,
    userIds: currentUser.uid < fromUid ? [currentUser.uid, fromUid] : [fromUid, currentUser.uid],
    createdAt: now,
  };

  await setDoc(
    ref,
    {
      friendships: {
        [pairId]: friendship,
      },
      ...(req
        ? {
            requests: {
              [requestId]: {
                ...req,
                status: 'accepted' as const,
                updatedAt: now,
              },
            },
          }
        : {}),
      updatedAt: now,
    },
    { merge: true }
  );

  // Update the recipient's notification so it reflects accepted state immediately
  if (notificationId) {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      friendRequestStatus: 'accepted',
      message: `คุณและ ${fromName} เป็นเพื่อนกันแล้ว`,
    }).catch(() => {});
  }

  // Notify the original requester that their friend request was accepted
  await addDoc(collection(db, 'notifications'), {
    userId: fromUid,
    type: 'friend_accepted',
    title: 'ตอบรับคำขอเป็นเพื่อนแล้ว',
    message: `${currentUser.displayName} ตอบรับคำขอเป็นเพื่อนของคุณแล้ว`,
    actorId: currentUser.uid,
    actorName: currentUser.displayName,
    actorPhoto: currentUser.photoURL || '',
    read: false,
    createdAt: now,
  }).catch(() => {});
}

export async function declineFriendRequest(
  requestId: string,
  currentUser: UserProfile,
  notificationId?: string,
  fallbackActorName?: string
): Promise<void> {
  const now = Date.now();

  if (!db || currentUser.uid.startsWith('demo-')) {
    const graph = readLocalGraph();
    if (graph.requests[requestId]) {
      graph.requests[requestId] = {
        ...graph.requests[requestId],
        status: 'declined',
        updatedAt: now,
      };
      writeLocalGraph(graph);
    }
    return;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, SOCIAL_DOC_ID);
  const snap = await getDoc(ref);
  const data = (snap.exists() ? snap.data() : EMPTY_GRAPH) as Partial<SocialGraph>;
  const req = data.requests?.[requestId];
  const fromName = req?.fromUserName || fallbackActorName || 'สมาชิก';

  if (req) {
    await setDoc(
      ref,
      {
        requests: {
          [requestId]: {
            ...req,
            status: 'declined' as const,
            updatedAt: now,
          },
        },
        updatedAt: now,
      },
      { merge: true }
    );
  }

  if (notificationId) {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      friendRequestStatus: 'declined',
      message: `คุณปฏิเสธคำขอเป็นเพื่อนจาก ${fromName}`,
    }).catch(() => {});
  }
}

export async function removeFriend(myUid: string, otherUid: string): Promise<void> {
  const pairId = getFriendshipPairId(myUid, otherUid);
  const reqAB = getFriendRequestId(myUid, otherUid);
  const reqBA = getFriendRequestId(otherUid, myUid);

  if (!db || myUid.startsWith('demo-')) {
    const graph = readLocalGraph();
    delete graph.friendships[pairId];
    delete graph.requests[reqAB];
    delete graph.requests[reqBA];
    writeLocalGraph(graph);
    return;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, SOCIAL_DOC_ID);
  await updateDoc(ref, {
    [`friendships.${pairId}`]: deleteField(),
    [`requests.${reqAB}`]: deleteField(),
    [`requests.${reqBA}`]: deleteField(),
    updatedAt: Date.now(),
  });
}
