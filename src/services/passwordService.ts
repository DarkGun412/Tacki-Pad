import { deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  User,
} from 'firebase/auth';
import { db } from '../config/firebase';
import {
  ALLOWED_CLASSMATES,
  AllowedClassmate,
  findClassmateByInternalEmail,
  normalizeStudentId,
} from '../config/allowedClassmates';
import {
  findExternalMemberByInternalEmailAsync,
  updateOwnExternalPasscode,
} from './externalInviteService';
import { UserProfile } from '../types';

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 32;

const FIRESTORE_COLLECTION = 'workspaceConfig';
const PASSWORDS_DOC_ID = 'memberPasswords';
const DELETED_ACCOUNTS_DOC_ID = 'deletedAccounts';
const LOCAL_STORAGE_KEY = 'tackipad_member_passwords_v1';
const DELETED_LOCAL_KEY = 'tackipad_deleted_accounts_v1';

interface DeletedAccountEntry {
  deletedAt: number;
  uid?: string;
}

type DeletedAccountsMap = Record<string, DeletedAccountEntry>;

function readLocalDeletedAccounts(): DeletedAccountsMap {
  try {
    const raw = localStorage.getItem(DELETED_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as DeletedAccountsMap) : {};
  } catch {
    return {};
  }
}

function writeLocalDeletedAccounts(map: DeletedAccountsMap): void {
  try {
    localStorage.setItem(DELETED_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export async function fetchDeletedAccountsAsync(): Promise<DeletedAccountsMap> {
  const local = readLocalDeletedAccounts();
  if (!db) return local;
  try {
    const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, DELETED_ACCOUNTS_DOC_ID));
    if (!snap.exists()) return local;
    const data = snap.data() as { deleted?: DeletedAccountsMap };
    const merged: DeletedAccountsMap = { ...local, ...(data.deleted || {}) };
    writeLocalDeletedAccounts(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function markCoreMemberDeleted(memberId: string, uid?: string): Promise<void> {
  const now = Date.now();
  const entry: DeletedAccountEntry = { deletedAt: now, ...(uid ? { uid } : {}) };
  const localDeleted = readLocalDeletedAccounts();
  localDeleted[memberId] = entry;
  writeLocalDeletedAccounts(localDeleted);

  const localPw = readLocalOverrides();
  delete localPw[memberId];
  writeLocalOverrides(localPw);

  if (!db) return;
  await setDoc(
    doc(db, FIRESTORE_COLLECTION, DELETED_ACCOUNTS_DOC_ID),
    {
      deleted: {
        [memberId]: entry,
      },
      updatedAt: now,
    },
    { merge: true }
  );
  await updateDoc(doc(db, FIRESTORE_COLLECTION, PASSWORDS_DOC_ID), {
    [`overrides.${memberId}`]: deleteField(),
    updatedAt: now,
  }).catch(() => {});
}

interface PasswordOverrideEntry {
  passwordHash: string;
  updatedAt: number;
}

type PasswordOverrideMap = Record<string, PasswordOverrideEntry>;

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function readLocalOverrides(): PasswordOverrideMap {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PasswordOverrideMap) : {};
  } catch {
    return {};
  }
}

function writeLocalOverrides(map: PasswordOverrideMap): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/** Pure-JS SHA-256 fallback when Web Crypto subtle API is unavailable (e.g. non-HTTPS LAN) */
function sha256Fallback(ascii: string): string {
  const bytes = new TextEncoder().encode(ascii);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((v) => v.toString(16).padStart(8, '0')).join('');
}

export async function hashMemberPassword(memberId: string, rawPassword: string): Promise<string> {
  const payload = `tackipad-pw-v1:${memberId}:${rawPassword}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const encoded = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fall through to JS implementation
    }
  }
  return sha256Fallback(payload);
}

export async function fetchPasswordOverridesAsync(): Promise<PasswordOverrideMap> {
  const local = readLocalOverrides();
  if (!db) return local;
  try {
    const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, PASSWORDS_DOC_ID));
    if (!snap.exists()) return local;
    const data = snap.data() as { overrides?: PasswordOverrideMap };
    const merged: PasswordOverrideMap = { ...local, ...(data.overrides || {}) };
    writeLocalOverrides(merged);
    return merged;
  } catch {
    return local;
  }
}

async function savePasswordOverride(memberId: string, passwordHash: string): Promise<void> {
  const now = Date.now();
  const entry: PasswordOverrideEntry = { passwordHash, updatedAt: now };
  const local = readLocalOverrides();
  local[memberId] = entry;
  writeLocalOverrides(local);

  if (!db) return;
  await setDoc(
    doc(db, FIRESTORE_COLLECTION, PASSWORDS_DOC_ID),
    {
      overrides: {
        [memberId]: entry,
      },
      updatedAt: now,
    },
    { merge: true }
  );
}

export interface VerifyClassmatePasswordResult {
  ok: boolean;
  member?: AllowedClassmate;
  error?: string;
}

/**
 * Verifies a core classmate's nickname + password:
 * - If the classmate has previously changed their password, checks the salted SHA-256 hash stored in Firestore.
 * - Otherwise, keeps their existing default password (their original 12-digit code in ALLOWED_CLASSMATES).
 */
export async function verifyClassmateWithPasswordAsync(
  nicknameInput: string,
  passwordInput: string
): Promise<VerifyClassmatePasswordResult> {
  const cleanName = normalizeName(nicknameInput);
  const rawPassword = passwordInput.trim();

  if (!cleanName) {
    return { ok: false, error: 'กรุณากรอกชื่อเล่นของคุณ' };
  }
  if (!rawPassword) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่านของคุณ' };
  }

  const matchedByName = ALLOWED_CLASSMATES.find((person) => {
    const allowedNames = [person.nickname, ...(person.aliases || [])].map(normalizeName);
    return allowedNames.includes(cleanName);
  });

  if (!matchedByName) {
    return { ok: false };
  }

  const deletedMap = await fetchDeletedAccountsAsync();
  if (deletedMap[matchedByName.id]) {
    return {
      ok: false,
      error: 'บัญชีนี้ถูกลบออกจากระบบแล้ว',
    };
  }

  const overrides = await fetchPasswordOverridesAsync();
  const customEntry = overrides[matchedByName.id];

  if (customEntry?.passwordHash) {
    const inputHash = await hashMemberPassword(matchedByName.id, rawPassword);
    if (inputHash === customEntry.passwordHash) {
      return { ok: true, member: matchedByName };
    }
    return {
      ok: false,
      error: 'ชื่อเล่นหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบข้อมูลอีกครั้ง',
    };
  }

  // No custom password set yet: verify against the original default password
  const defaultCode = normalizeStudentId(matchedByName.studentId);
  if (rawPassword === defaultCode) {
    return { ok: true, member: matchedByName };
  }

  return {
    ok: false,
    error: 'ชื่อเล่นหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบข้อมูลอีกครั้ง',
  };
}

export interface ChangePasswordResult {
  ok: boolean;
  error?: string;
}

/**
 * Allows any signed-in user (core classmate, external member, standard email user, or demo)
 * to change their password after verifying their current password.
 */
export async function changeUserPassword(params: {
  profile: UserProfile | null;
  firebaseUser: User | null;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ChangePasswordResult> {
  const { profile, firebaseUser } = params;
  const currentPw = params.currentPassword.trim();
  const nextPw = params.newPassword.trim();
  const confirmPw = params.confirmPassword.trim();

  if (!profile) {
    return { ok: false, error: 'กรุณาเข้าสู่ระบบก่อนเปลี่ยนรหัสผ่าน' };
  }
  if (!currentPw) {
    return { ok: false, error: 'กรุณากรอกรหัสผ่านปัจจุบัน' };
  }
  if (nextPw.length < PASSWORD_MIN_LENGTH || nextPw.length > PASSWORD_MAX_LENGTH) {
    return {
      ok: false,
      error: `รหัสผ่านใหม่ต้องมีความยาว ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} ตัวอักษร`,
    };
  }
  if (/\s/.test(nextPw)) {
    return { ok: false, error: 'รหัสผ่านใหม่ต้องไม่มีช่องว่าง' };
  }
  if (nextPw !== confirmPw) {
    return { ok: false, error: 'รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน' };
  }
  if (nextPw === currentPw) {
    return { ok: false, error: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน' };
  }

  // 1. Resolve core classmate account
  const coreMember =
    ALLOWED_CLASSMATES.find(
      (m) =>
        (profile.memberId && m.id === profile.memberId) ||
        (profile.studentId && normalizeStudentId(m.studentId) === normalizeStudentId(profile.studentId))
    ) || findClassmateByInternalEmail(firebaseUser?.email);

  if (coreMember) {
    const overrides = await fetchPasswordOverridesAsync();
    const customEntry = overrides[coreMember.id];
    let currentMatches = false;

    if (customEntry?.passwordHash) {
      const currentHash = await hashMemberPassword(coreMember.id, currentPw);
      currentMatches = currentHash === customEntry.passwordHash;
    } else {
      currentMatches = currentPw === normalizeStudentId(coreMember.studentId);
    }

    if (!currentMatches) {
      return { ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
    }

    const nextHash = await hashMemberPassword(coreMember.id, nextPw);
    await savePasswordOverride(coreMember.id, nextHash);
    return { ok: true };
  }

  // 2. Resolve external member account (ext_...)
  let extMemberId = profile.memberId?.startsWith('ext_') ? profile.memberId : undefined;
  if (!extMemberId && firebaseUser?.email) {
    const extLookup = await findExternalMemberByInternalEmailAsync(firebaseUser.email).catch(
      () => ({ status: 'not_found' as const })
    );
    if (extLookup.status === 'active') {
      extMemberId = extLookup.rawMember.id;
    }
  }
  if (extMemberId) {
    return updateOwnExternalPasscode(extMemberId, currentPw, nextPw);
  }

  // 3. Standard Firebase Email/Password account
  if (firebaseUser && firebaseUser.email) {
    try {
      const cred = EmailAuthProvider.credential(firebaseUser.email, currentPw);
      await reauthenticateWithCredential(firebaseUser, cred);
      await updatePassword(firebaseUser, nextPw);
      return { ok: true };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        return { ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
      }
      if (code === 'auth/weak-password') {
        return { ok: false, error: 'รหัสผ่านใหม่คาดเดาง่ายเกินไป กรุณาตั้งรหัสผ่านที่ปลอดภัยขึ้น' };
      }
      return { ok: false, error: 'ไม่สามารถเปลี่ยนรหัสผ่านได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง' };
    }
  }

  return { ok: false, error: 'บัญชีนี้ไม่รองรับการเปลี่ยนรหัสผ่าน' };
}
