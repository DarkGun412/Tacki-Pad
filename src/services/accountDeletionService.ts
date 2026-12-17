import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  signOut,
  User,
} from 'firebase/auth';
import { auth, db } from '../config/firebase';
import {
  ALLOWED_CLASSMATES,
  findClassmateByInternalEmail,
  getClassmateAuthCredentials,
  normalizeStudentId,
} from '../config/allowedClassmates';
import {
  findExternalMemberByInternalEmailAsync,
  removeExternalMemberPermanently,
  toExternalClassmate,
  verifyOwnExternalPasscode,
} from './externalInviteService';
import {
  fetchPasswordOverridesAsync,
  hashMemberPassword,
  markCoreMemberDeleted,
} from './passwordService';
import { deleteBoardPermanently } from './boardService';
import { SocialGraph } from './friendService';
import { UserProfile } from '../types';

export interface DeleteAccountResult {
  ok: boolean;
  error?: string;
}

const SOCIAL_COLLECTION = 'workspaceConfig';
const SOCIAL_DOC_ID = 'socialGraph';

async function cleanupSocialGraphForUser(uid: string): Promise<void> {
  if (!db || !uid) return;
  try {
    const ref = doc(db, SOCIAL_COLLECTION, SOCIAL_DOC_ID);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;

    const data = snap.data() as Partial<SocialGraph>;
    const patch: Record<string, ReturnType<typeof deleteField> | number> = {};
    let hasChanges = false;

    for (const [pairId, friendship] of Object.entries(data.friendships || {})) {
      if (friendship?.userIds?.includes(uid)) {
        patch[`friendships.${pairId}`] = deleteField();
        hasChanges = true;
      }
    }

    for (const [reqId, req] of Object.entries(data.requests || {})) {
      if (req && (req.fromUserId === uid || req.toUserId === uid)) {
        patch[`requests.${reqId}`] = deleteField();
        hasChanges = true;
      }
    }

    if (hasChanges) {
      patch.updatedAt = Date.now();
      await updateDoc(ref, patch);
    }
  } catch {
    // non-fatal cleanup failure
  }
}

async function cleanupUserOwnedFirestoreData(uid: string): Promise<void> {
  if (!db || !uid || uid.startsWith('demo-')) return;

  // 1. Delete all boards owned by this user (plus their posts, comments, reactions, members & invites)
  try {
    const boardsSnap = await getDocs(
      query(collection(db, 'boards'), where('ownerId', '==', uid))
    );
    for (const boardDoc of boardsSnap.docs) {
      await deleteBoardPermanently(boardDoc.id).catch(() => {});
    }
  } catch {
    // non-fatal
  }

  // 2. Delete all private folders owned by this user
  try {
    const foldersSnap = await getDocs(
      query(collection(db, 'folders'), where('ownerId', '==', uid))
    );
    if (!foldersSnap.empty) {
      const batch = writeBatch(db);
      foldersSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // non-fatal
  }

  // 3. Delete user's favorites doc
  await deleteDoc(doc(db, 'userFavorites', uid)).catch(() => {});

  // 4. Delete all notifications addressed to this user
  try {
    const notifSnap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', uid))
    );
    if (!notifSnap.empty) {
      const batch = writeBatch(db);
      notifSnap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // non-fatal
  }

  // 5. Remove friendships & pending friend requests involving this user
  await cleanupSocialGraphForUser(uid);

  // 6. Scrub users/{uid} document (firestore.rules disallows direct delete on users/{uid}, allows self-update)
  const now = Date.now();
  await setDoc(
    doc(db, 'users', uid),
    {
      displayName: 'บัญชีที่ถูกลบ',
      email: '',
      photoURL: '',
      coverURL: '',
      bio: '',
      isDeleted: true,
      deletedAt: now,
      updatedAt: now,
    },
    { merge: true }
  ).catch(() => {});
}

/**
 * Permanently deletes the signed-in user's account after verifying their current password.
 * Protects the primary workspace owner account from accidental deletion.
 */
export async function deleteUserAccount(params: {
  profile: UserProfile | null;
  firebaseUser: User | null;
  currentPassword: string;
}): Promise<DeleteAccountResult> {
  const { profile, firebaseUser } = params;
  const currentPw = params.currentPassword.trim();

  if (!profile) {
    return { ok: false, error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการลบบัญชี' };
  }

  if (profile.role === 'owner') {
    return {
      ok: false,
      error: 'บัญชีเจ้าของพื้นที่ทำงานหลักได้รับการป้องกันการลบ เพื่อไม่ให้พื้นที่ทำงานขาดผู้ดูแลระบบ',
    };
  }

  const isDemo = profile.uid.startsWith('demo-');

  // 1. Identify account type and verify current password
  const coreMember =
    ALLOWED_CLASSMATES.find(
      (m) =>
        (profile.memberId && m.id === profile.memberId) ||
        (profile.studentId &&
          normalizeStudentId(m.studentId) === normalizeStudentId(profile.studentId))
    ) || findClassmateByInternalEmail(firebaseUser?.email);

  let extMemberId = profile.memberId?.startsWith('ext_') ? profile.memberId : undefined;
  let extClassmateCreds: { email: string; password: string } | null = null;

  if (!coreMember && !extMemberId && firebaseUser?.email) {
    const extLookup = await findExternalMemberByInternalEmailAsync(firebaseUser.email).catch(
      () => ({ status: 'not_found' as const })
    );
    if (extLookup.status === 'active') {
      extMemberId = extLookup.rawMember.id;
      extClassmateCreds = getClassmateAuthCredentials(extLookup.member);
    }
  }

  if (!isDemo) {
    if (!currentPw) {
      return { ok: false, error: 'กรุณากรอกรหัสผ่านปัจจุบันเพื่อยืนยันตัวตน' };
    }

    if (coreMember) {
      const overrides = await fetchPasswordOverridesAsync();
      const customEntry = overrides[coreMember.id];
      let matches = false;
      if (customEntry?.passwordHash) {
        const inputHash = await hashMemberPassword(coreMember.id, currentPw);
        matches = inputHash === customEntry.passwordHash;
      } else {
        matches = currentPw === normalizeStudentId(coreMember.studentId);
      }
      if (!matches) {
        return { ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
      }
    } else if (extMemberId) {
      const verify = await verifyOwnExternalPasscode(extMemberId, currentPw);
      if (!verify.ok) {
        return { ok: false, error: verify.error || 'รหัสผ่านปัจจุบันไม่ถูกต้อง' };
      }
      if (verify.member) {
        extClassmateCreds = getClassmateAuthCredentials(toExternalClassmate(verify.member));
      }
    } else if (firebaseUser && firebaseUser.email) {
      try {
        const cred = EmailAuthProvider.credential(firebaseUser.email, currentPw);
        await reauthenticateWithCredential(firebaseUser, cred);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (
          code === 'auth/wrong-password' ||
          code === 'auth/invalid-credential' ||
          code === 'auth/invalid-login-credentials'
        ) {
          return { ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
        }
        return { ok: false, error: 'ไม่สามารถยืนยันตัวตนได้ กรุณาลองใหม่อีกครั้ง' };
      }
    }
  }

  // 2. Clean up Firestore boards, folders, favorites, notifications, friends & profile doc
  await cleanupUserOwnedFirestoreData(profile.uid);

  // 3. Remove account from member registry / block future login
  if (extMemberId) {
    await removeExternalMemberPermanently(extMemberId).catch(() => {});
  } else if (coreMember) {
    await markCoreMemberDeleted(coreMember.id, profile.uid).catch(() => {});
  }

  // 4. Delete Firebase Auth account (reauthenticate managed accounts first so deleteUser succeeds cleanly)
  if (firebaseUser && !isDemo) {
    try {
      if (coreMember) {
        const creds = getClassmateAuthCredentials(coreMember);
        if (firebaseUser.email === creds.email) {
          await reauthenticateWithCredential(
            firebaseUser,
            EmailAuthProvider.credential(creds.email, creds.password)
          ).catch(() => {});
        }
      } else if (extClassmateCreds && firebaseUser.email === extClassmateCreds.email) {
        await reauthenticateWithCredential(
          firebaseUser,
          EmailAuthProvider.credential(extClassmateCreds.email, extClassmateCreds.password)
        ).catch(() => {});
      }
      await deleteUser(firebaseUser);
    } catch {
      // Fallback: sign out cleanly if Firebase Auth requires fresh login or provider token
      if (auth) {
        await signOut(auth).catch(() => {});
      }
    }
  } else if (auth) {
    await signOut(auth).catch(() => {});
  }

  return { ok: true };
}
