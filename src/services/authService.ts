import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { User, updateProfile } from 'firebase/auth';
import { db, isStorageEnabled, storage } from '../config/firebase';
import {
  ALLOWED_CLASSMATES,
  CLASSMATE_AUTH_DOMAIN,
  PRIMARY_OWNER_AUTH_EMAIL,
} from '../config/allowedClassmates';
import { UserProfile } from '../types';
import { syncExternalMemberDisplayName } from './externalInviteService';
import {
  getPreferredImageDataUrl,
  isCloudinaryEnabled,
  optimizeImageToBlob,
  uploadToCloudinary,
} from './cloudinaryService';
import { DEMO_USER, mockStore } from './mockStore';

export function isLegacyThaiFullName(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^(?:นาย|นางสาว|นาง)\s+/.test(raw.trim());
}

export function sanitizeDisplayEmail(raw: string | null | undefined): string {
  if (!raw) return '';
  if (raw.toLowerCase().endsWith(`@${CLASSMATE_AUTH_DOMAIN}`)) return '';
  const cleaned = raw.replace(/\s*·\s*\d{12}\b/g, '').trim();
  const extLegacy = /^สมาชิกภายนอก\s*\(\s*@?(.+?)\s*\)$/.exec(cleaned);
  if (extLegacy) return `@${extLegacy[1].trim()}`;
  if (isLegacyThaiFullName(cleaned)) return '';
  return cleaned;
}

export function resolveCleanMemberHandle(
  profileLike: { email?: string; memberId?: string; studentId?: string } | null | undefined
): string {
  if (!profileLike) return '';
  const classmate = ALLOWED_CLASSMATES.find(
    (m) =>
      (profileLike.memberId && m.id === profileLike.memberId) ||
      (profileLike.studentId && m.studentId === profileLike.studentId)
  );
  if (classmate) return `@${classmate.nickname}`;
  return sanitizeDisplayEmail(profileLike.email);
}

export function sanitizeLegacyBio(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^สมาชิกภายนอก\s*·/.test(trimmed)) return '';
  const stripped = trimmed.replace(/\s*·\s*รหัสนักศึกษา\s*\d+/g, '').trim();
  if (isLegacyThaiFullName(stripped)) return '';
  return stripped;
}

/** Center-crop and compress an uploaded avatar image to a crisp 256×256 JPEG Data URL (~15–30KB) */
function compressAvatarToDataUrl(file: File, size = 256, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);

        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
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
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP'));
    };
    img.src = objectUrl;
  });
}

/** Center-crop and compress an uploaded profile cover banner to a crisp 768×240 JPEG Data URL (~30–55KB) */
function compressCoverToDataUrl(
  file: File,
  targetW = 768,
  targetH = 240,
  quality = 0.84
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const targetRatio = targetW / targetH;
        const srcRatio = img.width / img.height;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (srcRatio > targetRatio) {
          sw = img.height * targetRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / targetRatio;
          sy = (img.height - sh) / 2;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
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
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP'));
    };
    img.src = objectUrl;
  });
}

export async function syncUserProfile(
  firebaseUser: User,
  overrides?: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'email'
      | 'bio'
      | 'memberId'
      | 'studentId'
      | 'role'
      | 'acceptedTermsVersion'
      | 'acceptedTermsAt'
    >
  > & {
    forceDisplayName?: boolean;
  }
): Promise<UserProfile> {
  if (!db || firebaseUser.uid.startsWith('demo-')) {
    const existing = mockStore.getDemoProfile() || DEMO_USER;
    if (overrides?.acceptedTermsVersion) {
      const next: UserProfile = {
        ...existing,
        acceptedTermsVersion: overrides.acceptedTermsVersion,
        acceptedTermsAt: overrides.acceptedTermsAt || Date.now(),
      };
      mockStore.saveDemoProfile(next);
      return next;
    }
    return existing;
  }

  const userRef = doc(db, 'users', firebaseUser.uid);
  const snap = await getDoc(userRef);
  const now = Date.now();

  const safeAuthEmail = sanitizeDisplayEmail(firebaseUser.email);

  if (snap.exists()) {
    const existing = snap.data() as UserProfile;
    const existingSafeEmail = sanitizeDisplayEmail(existing.email);
    const existingSafeBio = sanitizeLegacyBio(existing.bio);
    const resolvedDisplayName =
      overrides?.forceDisplayName && overrides.displayName
        ? overrides.displayName
        : existing.displayName ||
          overrides?.displayName ||
          firebaseUser.displayName ||
          'ผู้ใช้งาน TackiPad';
    const hasManagedHandle = Boolean(
      overrides?.memberId || existing.memberId || overrides?.studentId || existing.studentId
    );
    const updated: Partial<UserProfile> = {
      email:
        hasManagedHandle && overrides?.email
          ? sanitizeDisplayEmail(overrides.email)
          : existingSafeEmail || overrides?.email || safeAuthEmail || '',
      displayName: resolvedDisplayName,
      photoURL: existing.photoURL || firebaseUser.photoURL || '',
      bio: existing.bio !== undefined ? existingSafeBio : overrides?.bio ?? '',
      updatedAt: now,
    };
    if (!existing.memberId && overrides?.memberId) updated.memberId = overrides.memberId;
    if (!existing.studentId && overrides?.studentId) updated.studentId = overrides.studentId;
    if (!existing.role && overrides?.role) updated.role = overrides.role;
    if (overrides?.acceptedTermsVersion) {
      updated.acceptedTermsVersion = overrides.acceptedTermsVersion;
      updated.acceptedTermsAt = overrides.acceptedTermsAt || now;
    }
    await setDoc(userRef, updated, { merge: true });
    return { ...existing, ...updated } as UserProfile;
  }

  const newProfile: UserProfile = {
    uid: firebaseUser.uid,
    email: overrides?.email ?? safeAuthEmail,
    displayName:
      overrides?.displayName ||
      firebaseUser.displayName ||
      safeAuthEmail.split('@')[0] ||
      'ผู้ใช้งาน TackiPad',
    photoURL: firebaseUser.photoURL || '',
    bio: overrides?.bio ?? '',
    ...(overrides?.memberId ? { memberId: overrides.memberId } : {}),
    ...(overrides?.studentId ? { studentId: overrides.studentId } : {}),
    ...(overrides?.role ? { role: overrides.role } : {}),
    ...(overrides?.acceptedTermsVersion
      ? {
          acceptedTermsVersion: overrides.acceptedTermsVersion,
          acceptedTermsAt: overrides.acceptedTermsAt || now,
        }
      : {}),
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(userRef, newProfile);
  return newProfile;
}

export async function recordUserTermsConsent(
  uid: string,
  version: string,
  acceptedAt = Date.now()
): Promise<{ acceptedTermsVersion: string; acceptedTermsAt: number }> {
  if (!db || uid.startsWith('demo-')) {
    const prev = mockStore.getDemoProfile();
    if (prev && prev.uid === uid) {
      mockStore.saveDemoProfile({
        ...prev,
        acceptedTermsVersion: version,
        acceptedTermsAt: acceptedAt,
        updatedAt: acceptedAt,
      });
    }
    return { acceptedTermsVersion: version, acceptedTermsAt: acceptedAt };
  }

  const userRef = doc(db, 'users', uid);
  await setDoc(
    userRef,
    {
      acceptedTermsVersion: version,
      acceptedTermsAt: acceptedAt,
      updatedAt: acceptedAt,
    },
    { merge: true }
  );
  return { acceptedTermsVersion: version, acceptedTermsAt: acceptedAt };
}

export async function updateUserProfileData(
  firebaseUser: User,
  updates: {
    displayName?: string;
    bio?: string;
    photoFile?: File;
    removePhoto?: boolean;
    coverFile?: File;
    removeCover?: boolean;
  }
): Promise<UserProfile> {
  if (!db || firebaseUser.uid.startsWith('demo-')) {
    const prev = mockStore.getDemoProfile() || DEMO_USER;
    let nextPhoto = prev.photoURL || '';
    if (updates.removePhoto) {
      nextPhoto = '';
    } else if (updates.photoFile) {
      nextPhoto = await compressAvatarToDataUrl(updates.photoFile);
    }
    let nextCover = prev.coverURL || '';
    if (updates.removeCover) {
      nextCover = '';
    } else if (updates.coverFile) {
      nextCover = await compressCoverToDataUrl(updates.coverFile);
    }
    const next: UserProfile = {
      ...prev,
      displayName: updates.displayName?.trim() || prev.displayName,
      bio: updates.bio !== undefined ? updates.bio.trim() : prev.bio,
      photoURL: nextPhoto,
      coverURL: nextCover,
      updatedAt: Date.now(),
    };
    mockStore.saveDemoProfile(next);
    return next;
  }

  const userRef = doc(db, 'users', firebaseUser.uid);
  const prevSnap = await getDoc(userRef);
  const prevData = prevSnap.exists() ? (prevSnap.data() as Partial<UserProfile>) : {};

  let photoURL: string | undefined = undefined;
  if (updates.removePhoto) {
    photoURL = '';
  } else if (updates.photoFile) {
    if (isCloudinaryEnabled) {
      try {
        const { blob, filename } = await optimizeImageToBlob(updates.photoFile, {
          cropWidth: 384,
          cropHeight: 384,
          quality: 0.86,
        });
        const uploaded = await uploadToCloudinary(blob, {
          folder: 'tackipad/avatars',
          filename,
          resourceType: 'image',
        });
        photoURL = uploaded.url;
      } catch {
        photoURL = await compressAvatarToDataUrl(updates.photoFile);
      }
    } else if (isStorageEnabled && storage) {
      try {
        const avatarRef = ref(storage, `avatars/${firebaseUser.uid}/profile_${Date.now()}`);
        await uploadBytes(avatarRef, updates.photoFile);
        photoURL = await getDownloadURL(avatarRef);
      } catch {
        photoURL = await compressAvatarToDataUrl(updates.photoFile);
      }
    } else {
      photoURL = await compressAvatarToDataUrl(updates.photoFile);
    }
  }

  let coverURL: string | undefined = undefined;
  if (updates.removeCover) {
    coverURL = '';
  } else if (updates.coverFile) {
    if (isCloudinaryEnabled) {
      try {
        const { blob, filename } = await optimizeImageToBlob(updates.coverFile, {
          cropWidth: 1200,
          cropHeight: 375,
          quality: 0.84,
        });
        const uploaded = await uploadToCloudinary(blob, {
          folder: 'tackipad/covers',
          filename,
          resourceType: 'image',
        });
        coverURL = uploaded.url;
      } catch {
        coverURL = await compressCoverToDataUrl(updates.coverFile);
      }
    } else if (isStorageEnabled && storage) {
      try {
        const coverRef = ref(storage, `avatars/${firebaseUser.uid}/cover_${Date.now()}`);
        await uploadBytes(coverRef, updates.coverFile);
        coverURL = await getDownloadURL(coverRef);
      } catch {
        coverURL = await compressCoverToDataUrl(updates.coverFile);
      }
    } else {
      coverURL = await compressCoverToDataUrl(updates.coverFile);
    }
  }

  const nextDisplayName =
    updates.displayName?.trim() ||
    prevData.displayName ||
    firebaseUser.displayName ||
    'ผู้ใช้งาน TackiPad';

  // Firebase Auth photoURL has a ~2KB limit, so only pass short http(s) URLs to Auth;
  // Data URL avatars are stored cleanly in Firestore users/{uid}.
  const authPhotoUpdate =
    photoURL === ''
      ? ''
      : photoURL && !photoURL.startsWith('data:')
      ? photoURL
      : undefined;

  await updateProfile(firebaseUser, {
    displayName: nextDisplayName,
    ...(authPhotoUpdate !== undefined ? { photoURL: authPhotoUpdate } : {}),
  });

  const now = Date.now();
  const patch: Partial<UserProfile> = {
    uid: firebaseUser.uid,
    displayName: nextDisplayName,
    updatedAt: now,
  };
  if (photoURL !== undefined) patch.photoURL = photoURL;
  if (coverURL !== undefined) patch.coverURL = coverURL;
  if (typeof updates.bio === 'string') patch.bio = updates.bio.trim();

  await setDoc(userRef, patch, { merge: true });

  // Best-effort sync updated avatar & displayName across boards, posts, comments & boardMembers
  const snap = await getDoc(userRef);
  const updatedProfile = snap.data() as UserProfile;
  void syncProfileAcrossContent(updatedProfile).catch(() => {});
  void syncExternalMemberDisplayName(updatedProfile.memberId, nextDisplayName).catch(() => {});
  return updatedProfile;
}

function normalizeIdentityName(value?: string | null): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Returns all normalized display names associated with a profile (current displayName plus
 * registered classmate nickname/aliases/fullName) so legacy records created under old UIDs
 * or previous names are still recognized cleanly.
 */
export function getKnownProfileNames(profile: UserProfile | null | undefined): Set<string> {
  const names = new Set<string>();
  if (!profile) return names;
  const add = (value?: string | null) => {
    const norm = normalizeIdentityName(value);
    if (norm) names.add(norm);
  };
  add(profile.displayName);
  const classmate = ALLOWED_CLASSMATES.find(
    (m) =>
      (profile.memberId && m.id === profile.memberId) ||
      (profile.studentId && m.studentId === profile.studentId)
  );
  if (classmate) {
    add(classmate.nickname);
    classmate.aliases?.forEach((alias) => add(alias));
  }
  return names;
}

/**
 * Returns true if a board/post/comment/member record belongs to the currently signed-in user,
 * including legacy shared records authored by the workspace owner before persistent accounts.
 */
export function isMatchingCurrentProfile(
  profile: UserProfile | null | undefined,
  recordUid?: string | null,
  recordName?: string | null,
  allowLegacyOwnerNameMatch = false
): boolean {
  if (!profile) return false;
  if (recordUid && recordUid === profile.uid) return true;
  if (!allowLegacyOwnerNameMatch || profile.role !== 'owner' || !recordName) return false;
  const norm = normalizeIdentityName(recordName);
  if (!norm) return false;
  return getKnownProfileNames(profile).has(norm);
}

/**
 * Strictly returns true ONLY for the primary workspace owner account ("กันต์" / id: 'gun').
 * Only this account has global visibility across all boards and full moderation privileges over posts/comments.
 */
export function isGunSuperAdmin(
  profile: UserProfile | null | undefined,
  authEmail?: string | null
): boolean {
  if (!profile && !authEmail) return false;
  if (
    PRIMARY_OWNER_AUTH_EMAIL &&
    authEmail?.trim().toLowerCase() === PRIMARY_OWNER_AUTH_EMAIL
  ) {
    return true;
  }
  if (!profile) return false;
  if (profile.memberId === 'gun') return true;
  if (profile.role === 'owner') return true;
  return false;
}

/**
 * Strictly checks whether a post belongs to the currently signed-in user (post author only).
 */
export function isPostOwnedByUser(
  post: { authorId?: string | null; authorName?: string | null } | null | undefined,
  profile: UserProfile | null | undefined,
  currentUserId?: string | null
): boolean {
  if (!post) return false;
  if (currentUserId && post.authorId && post.authorId === currentUserId) return true;
  return isMatchingCurrentProfile(profile, post.authorId, post.authorName, true);
}

/**
 * Returns true if the current user can edit, recolor, move, or delete a post:
 * - The original post author, OR
 * - Exclusively the primary workspace owner account ("กันต์").
 */
export function canManagePost(
  post: { authorId?: string | null; authorName?: string | null } | null | undefined,
  profile: UserProfile | null | undefined,
  currentUserId?: string | null,
  authEmail?: string | null
): boolean {
  if (!post) return false;
  if (isGunSuperAdmin(profile, authEmail)) return true;
  return isPostOwnedByUser(post, profile, currentUserId);
}

/**
 * Propagates the user's latest displayName & photoURL across their boards, posts, comments,
 * and boardMembers records (and heals legacy anonymous-UID shared boards owned by the workspace owner)
 * so every user & device always sees the current avatar. Only writes docs whose data actually changed.
 */
export async function syncProfileAcrossContent(profile: UserProfile): Promise<void> {
  if (!db || !profile.uid || profile.uid.startsWith('demo-')) return;

  const firestore = db;
  const nextName = profile.displayName || 'ผู้ใช้งาน TackiPad';
  const nextPhoto = profile.photoURL || '';
  const knownNames = getKnownProfileNames(profile);

  const pendingUpdates: Array<{
    ref: DocumentReference;
    data: Record<string, string | string[]>;
  }> = [];
  const seenBoardPaths = new Set<string>();
  const seenPostPaths = new Set<string>();
  const seenMemberPaths = new Set<string>();
  const seenCommentPaths = new Set<string>();
  const ownerBoardIds = new Set<string>();

  // 1. User's own boards (ownerId == uid)
  try {
    const ownBoardsSnap = await getDocs(
      query(collection(firestore, 'boards'), where('ownerId', '==', profile.uid))
    );
    ownBoardsSnap.docs.forEach((d) => {
      const data = d.data();
      seenBoardPaths.add(d.ref.path);
      ownerBoardIds.add(d.id);
      if (data.ownerName !== nextName || (data.ownerPhoto || '') !== nextPhoto) {
        pendingUpdates.push({
          ref: d.ref,
          data: { ownerName: nextName, ownerPhoto: nextPhoto },
        });
      }
    });
  } catch {
    // Ignore read errors
  }

  // 2. For workspace owner: heal legacy shared boards created under old anonymous UIDs
  if (profile.role === 'owner' && knownNames.size > 0) {
    try {
      const sharedBoardsSnap = await getDocs(
        query(collection(firestore, 'boards'), where('privacy', 'in', ['public', 'link']))
      );
      sharedBoardsSnap.docs.forEach((d) => {
        if (seenBoardPaths.has(d.ref.path)) return;
        const data = d.data();
        const ownerNameNorm = normalizeIdentityName(String(data.ownerName || ''));
        if (knownNames.has(ownerNameNorm)) {
          seenBoardPaths.add(d.ref.path);
          ownerBoardIds.add(d.id);
          const oldOwnerId = String(data.ownerId || '');
          const prevMembers = Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [];
          const nextMembers = Array.from(
            new Set(prevMembers.filter((id) => id !== oldOwnerId).concat(profile.uid))
          );
          if (
            oldOwnerId !== profile.uid ||
            data.ownerName !== nextName ||
            (data.ownerPhoto || '') !== nextPhoto
          ) {
            pendingUpdates.push({
              ref: d.ref,
              data: {
                ownerId: profile.uid,
                ownerName: nextName,
                ownerPhoto: nextPhoto,
                memberIds: nextMembers,
              },
            });
          }
        }
      });
    } catch {
      // Ignore read errors
    }
  }

  // 3. User's posts (authorId == uid)
  try {
    const ownPostsSnap = await getDocs(
      query(collection(firestore, 'posts'), where('authorId', '==', profile.uid))
    );
    ownPostsSnap.docs.forEach((d) => {
      const data = d.data();
      seenPostPaths.add(d.ref.path);
      if (data.authorName !== nextName || (data.authorPhoto || '') !== nextPhoto) {
        pendingUpdates.push({
          ref: d.ref,
          data: { authorName: nextName, authorPhoto: nextPhoto },
        });
      }
    });
  } catch {
    // Ignore read errors
  }

  // 4. User's boardMembers records (userId == uid)
  try {
    const cleanHandle = resolveCleanMemberHandle(profile);
    const membersSnap = await getDocs(
      query(collection(firestore, 'boardMembers'), where('userId', '==', profile.uid))
    );
    membersSnap.docs.forEach((d) => {
      const data = d.data();
      seenMemberPaths.add(d.ref.path);
      const currentEmail = String(data.email || '');
      const needsEmailCleanup =
        isLegacyThaiFullName(currentEmail) ||
        /\d{12}/.test(currentEmail) ||
        currentEmail.includes('สมาชิกภายนอก') ||
        (cleanHandle && currentEmail !== cleanHandle);
      if (
        data.displayName !== nextName ||
        (data.photoURL || '') !== nextPhoto ||
        needsEmailCleanup
      ) {
        pendingUpdates.push({
          ref: d.ref,
          data: {
            displayName: nextName,
            photoURL: nextPhoto,
            ...(needsEmailCleanup ? { email: cleanHandle } : {}),
          },
        });
      }
    });
  } catch {
    // Ignore read errors
  }

  // 5. User's comments (userId == uid)
  try {
    const commentsSnap = await getDocs(
      query(collection(firestore, 'comments'), where('userId', '==', profile.uid))
    );
    commentsSnap.docs.forEach((d) => {
      const data = d.data();
      seenCommentPaths.add(d.ref.path);
      if (data.userName !== nextName || (data.userPhoto || '') !== nextPhoto) {
        pendingUpdates.push({
          ref: d.ref,
          data: { userName: nextName, userPhoto: nextPhoto },
        });
      }
    });
  } catch {
    // Ignore read errors
  }

  // 6. For workspace owner: heal legacy posts, boardMembers & comments on owned/shared boards
  if (profile.role === 'owner' && knownNames.size > 0 && ownerBoardIds.size > 0) {
    await Promise.all(
      Array.from(ownerBoardIds).map(async (boardId) => {
        try {
          const [postsSnap, boardMembersSnap, boardCommentsSnap] = await Promise.all([
            getDocs(query(collection(firestore, 'posts'), where('boardId', '==', boardId))),
            getDocs(query(collection(firestore, 'boardMembers'), where('boardId', '==', boardId))),
            getDocs(query(collection(firestore, 'comments'), where('boardId', '==', boardId))),
          ]);

          postsSnap.docs.forEach((d) => {
            if (seenPostPaths.has(d.ref.path)) return;
            const data = d.data();
            const authorNorm = normalizeIdentityName(String(data.authorName || ''));
            if (knownNames.has(authorNorm)) {
              seenPostPaths.add(d.ref.path);
              if (
                data.authorId !== profile.uid ||
                data.authorName !== nextName ||
                (data.authorPhoto || '') !== nextPhoto
              ) {
                pendingUpdates.push({
                  ref: d.ref,
                  data: { authorId: profile.uid, authorName: nextName, authorPhoto: nextPhoto },
                });
              }
            }
          });

          boardMembersSnap.docs.forEach((d) => {
            if (seenMemberPaths.has(d.ref.path)) return;
            const data = d.data();
            const memberNorm = normalizeIdentityName(String(data.displayName || ''));
            if (data.role === 'owner' && knownNames.has(memberNorm)) {
              seenMemberPaths.add(d.ref.path);
              if (
                data.userId !== profile.uid ||
                data.displayName !== nextName ||
                (data.photoURL || '') !== nextPhoto
              ) {
                pendingUpdates.push({
                  ref: d.ref,
                  data: {
                    userId: profile.uid,
                    displayName: nextName,
                    photoURL: nextPhoto,
                    email: profile.email || data.email || '',
                  },
                });
              }
            }
          });

          boardCommentsSnap.docs.forEach((d) => {
            if (seenCommentPaths.has(d.ref.path)) return;
            const data = d.data();
            const commenterNorm = normalizeIdentityName(String(data.userName || ''));
            if (knownNames.has(commenterNorm)) {
              seenCommentPaths.add(d.ref.path);
              if (
                data.userId !== profile.uid ||
                data.userName !== nextName ||
                (data.userPhoto || '') !== nextPhoto
              ) {
                pendingUpdates.push({
                  ref: d.ref,
                  data: { userId: profile.uid, userName: nextName, userPhoto: nextPhoto },
                });
              }
            }
          });
        } catch {
          // Ignore per-board read errors
        }
      })
    );
  }

  if (pendingUpdates.length === 0) return;

  // Commit in chunks of 400 (safely below Firestore's 500-op batch limit)
  for (let i = 0; i < pendingUpdates.length; i += 400) {
    const chunk = pendingUpdates.slice(i, i + 400);
    const batch = writeBatch(firestore);
    chunk.forEach(({ ref: docRef, data }) => batch.update(docRef, data));
    await batch.commit().catch(() => {
      // Fallback: update individually so one restricted doc never blocks the rest
      return Promise.allSettled(
        chunk.map(({ ref: docRef, data }) => setDoc(docRef, data, { merge: true }))
      );
    });
  }
}
