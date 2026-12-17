import { Board, UserProfile } from '../types';
import { ALLOWED_CLASSMATES, normalizeStudentId } from '../config/allowedClassmates';
import {
  ExternalMember,
  getExternalMemberDisplayName,
} from '../services/externalInviteService';
import {
  isLegacyThaiFullName,
  resolveCleanMemberHandle,
  sanitizeLegacyBio,
} from '../services/authService';
import { isMemberSuspended } from '../services/memberSuspensionService';

export type DirectoryMemberKind = 'owner' | 'core' | 'invited' | 'other';

export interface DirectoryMember {
  key: string;
  kind: DirectoryMemberKind;
  displayName: string;
  handle: string;
  uid?: string;
  allUids: string[];
  memberId?: string;
  photoURL?: string;
  coverURL?: string;
  bio: string;
  hasSignedIn: boolean;
  isRevoked: boolean;
  boardCount: number;
  lastActiveAt: number | null;
  joinedAt: number | null;
  externalMember?: ExternalMember;
}

/**
 * Combines core permanent members, link-registered members, and any other Firestore user profiles
 * into a single deduplicated directory with accurate per-member board counts and privacy sanitization.
 */
export function buildDirectoryMembers(
  workspaceUsers: UserProfile[],
  externalMembers: ExternalMember[],
  boards: Board[],
  suspendedIds: string[] = []
): DirectoryMember[] {
  const suspendedSet = new Set(suspendedIds.map((id) => id.toLowerCase()));
  const activeBoards = boards.filter((b) => !b.isTrashed);
  const usedUids = new Set<string>();
  const result: DirectoryMember[] = [];

  const countOwnedBoards = (uids: Set<string>): number => {
    if (uids.size === 0) return 0;
    let total = 0;
    for (const b of activeBoards) {
      if (uids.has(b.ownerId)) total++;
    }
    return total;
  };

  // 1. Permanent core members (ALLOWED_CLASSMATES)
  for (const person of ALLOWED_CLASSMATES) {
    const idLower = person.id.toLowerCase();
    const normSid = normalizeStudentId(person.studentId);

    const matchedUsers = workspaceUsers.filter((u) => {
      if (usedUids.has(u.uid)) return false;
      if (u.memberId && u.memberId.toLowerCase() === idLower) return true;
      if (normSid && u.studentId && normalizeStudentId(u.studentId) === normSid) return true;
      if (u.email && u.email.toLowerCase().startsWith(`${idLower}.`)) return true;
      return false;
    });

    matchedUsers.sort(
      (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
    );
    const primary = matchedUsers[0];
    const matchedUids = matchedUsers.map((u) => u.uid);
    const matchedUidSet = new Set(matchedUids);
    matchedUsers.forEach((u) => usedUids.add(u.uid));

    const rawName = primary?.displayName?.trim() || person.displayName || person.nickname;
    const safeName = !isLegacyThaiFullName(rawName) ? rawName : person.nickname;
    const isOwner = person.role === 'owner' || idLower === 'gun';

    result.push({
      key: `core:${person.id}`,
      kind: isOwner ? 'owner' : 'core',
      displayName: safeName,
      handle: `@${person.nickname}`,
      uid: primary?.uid,
      allUids: matchedUids,
      memberId: person.id,
      photoURL: primary?.photoURL,
      coverURL: primary?.coverURL,
      bio: sanitizeLegacyBio(primary?.bio),
      hasSignedIn: Boolean(primary),
      isRevoked:
        !isOwner &&
        isMemberSuspended(suspendedSet, {
          uid: primary?.uid,
          allUids: matchedUids,
          memberId: person.id,
        }),
      boardCount: countOwnedBoards(matchedUidSet),
      lastActiveAt: primary ? primary.updatedAt || primary.createdAt || null : null,
      joinedAt: primary?.createdAt || null,
    });
  }

  // 2. Link-registered invited members
  for (const ext of externalMembers) {
    const idLower = ext.id.toLowerCase();
    const matchedUsers = workspaceUsers.filter((u) => {
      if (usedUids.has(u.uid)) return false;
      if (u.memberId && u.memberId.toLowerCase() === idLower) return true;
      if (u.email && u.email.toLowerCase().startsWith(`${idLower}.`)) return true;
      return false;
    });

    matchedUsers.sort(
      (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
    );
    const primary = matchedUsers[0];
    const matchedUids = matchedUsers.map((u) => u.uid);
    const matchedUidSet = new Set(matchedUids);
    matchedUsers.forEach((u) => usedUids.add(u.uid));

    const fallbackName = getExternalMemberDisplayName(ext) || ext.nickname;
    const rawName = primary?.displayName?.trim() || fallbackName;
    const safeName = !isLegacyThaiFullName(rawName) ? rawName : ext.nickname;

    result.push({
      key: `ext:${ext.id}`,
      kind: 'invited',
      displayName: safeName,
      handle: `@${ext.nickname}`,
      uid: primary?.uid,
      allUids: matchedUids,
      memberId: ext.id,
      photoURL: primary?.photoURL,
      coverURL: primary?.coverURL,
      bio: sanitizeLegacyBio(primary?.bio),
      hasSignedIn: Boolean(primary),
      isRevoked:
        Boolean(ext.isRevoked) ||
        isMemberSuspended(suspendedSet, {
          uid: primary?.uid,
          allUids: matchedUids,
          memberId: ext.id,
        }),
      boardCount: countOwnedBoards(matchedUidSet),
      lastActiveAt: primary?.updatedAt || primary?.createdAt || ext.joinedAt || null,
      joinedAt: ext.joinedAt || primary?.createdAt || null,
      externalMember: ext,
    });
  }

  // 3. Any additional Firestore user profiles not matched above
  for (const u of workspaceUsers) {
    if (usedUids.has(u.uid)) continue;
    usedUids.add(u.uid);
    const rawName = u.displayName?.trim() || '';
    const safeName = rawName && !isLegacyThaiFullName(rawName) ? rawName : 'ผู้ใช้งาน TackiPad';

    result.push({
      key: `user:${u.uid}`,
      kind: 'other',
      displayName: safeName,
      handle: resolveCleanMemberHandle(u),
      uid: u.uid,
      allUids: [u.uid],
      memberId: u.memberId,
      photoURL: u.photoURL,
      coverURL: u.coverURL,
      bio: sanitizeLegacyBio(u.bio),
      hasSignedIn: true,
      isRevoked: isMemberSuspended(suspendedSet, {
        uid: u.uid,
        memberId: u.memberId,
      }),
      boardCount: countOwnedBoards(new Set([u.uid])),
      lastActiveAt: u.updatedAt || u.createdAt || null,
      joinedAt: u.createdAt || null,
    });
  }

  // Sort: Owner first -> active signed-in -> never signed-in -> revoked last
  result.sort((a, b) => {
    if (a.kind === 'owner' && b.kind !== 'owner') return -1;
    if (b.kind === 'owner' && a.kind !== 'owner') return 1;
    if (a.isRevoked !== b.isRevoked) return a.isRevoked ? 1 : -1;
    if (a.hasSignedIn !== b.hasSignedIn) return a.hasSignedIn ? -1 : 1;
    return (b.lastActiveAt || 0) - (a.lastActiveAt || 0);
  });

  return result;
}
