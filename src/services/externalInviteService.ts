import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  ALLOWED_CLASSMATES,
  AllowedClassmate,
  CLASSMATE_AUTH_DOMAIN,
  normalizeStudentId,
} from '../config/allowedClassmates';
import {
  buildInviteUrl,
  INVITE_EXPIRY_OPTIONS,
  InviteExpiryPreset,
} from './inviteLinkService';

export interface ExternalInviteLink {
  token: string;
  pin: string;
  note: string;
  createdAt: number;
  createdByUid: string;
  expiresAt: number | null;
  expiryPreset: InviteExpiryPreset;
  isRevoked: boolean;
  usedAt: number | null;
  usedByNickname?: string;
  usedByDisplayName?: string;
  usedByStudentId?: string;
  usedByFaculty?: string;
}

export interface ExternalMember {
  id: string;
  /** ชื่อเล่น (ใช้กรอกเข้าสู่ระบบที่หน้าหลัก) */
  nickname: string;
  /** ชื่อแสดง (ชื่อที่แสดงในโน้ตและคอมเมนต์ เปลี่ยนได้ตลอด) */
  displayName?: string;
  /** รหัสเข้าใช้งานส่วนตัว 6–12 ตัว (Passcode ที่ตั้งตอนลงทะเบียน) */
  passcode?: string;
  /** Legacy fields kept for backward compatibility */
  faculty?: string;
  studentId?: string;
  role: 'member';
  memberType: 'external';
  inviteToken: string;
  invitedNote?: string;
  joinedAt: number;
  updatedByOwnerAt?: number;
  isRevoked: boolean;
  revokedAt?: number | null;
}

export type ExternalInviteStatus =
  | 'valid'
  | 'used'
  | 'expired'
  | 'revoked'
  | 'not_found';

export interface ExternalRegistrationCheck {
  ok: boolean;
  error?: string;
  status?: ExternalInviteStatus;
  invite?: ExternalInviteLink;
  member?: ExternalMember;
}

const FIRESTORE_COLLECTION = 'workspaceConfig';
const INVITES_DOC_ID = 'externalInvites';
const MEMBERS_DOC_ID = 'externalMembers';
const INVITES_STORAGE_KEY = 'tackipad_external_invites_v1';
const MEMBERS_STORAGE_KEY = 'tackipad_external_members_v1';

const inviteListeners = new Set<() => void>();
const memberListeners = new Set<() => void>();

function notifyInviteListeners() {
  inviteListeners.forEach((fn) => fn());
}

function notifyMemberListeners() {
  memberListeners.forEach((fn) => fn());
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isExternalInviteToken(token?: string): boolean {
  return Boolean(token && token.trim().toLowerCase().startsWith('ext-'));
}

function generateExternalToken(): string {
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
  return `ext-${raw.slice(0, 6)}-${raw.slice(6)}`;
}

/** Generates a 4-digit numeric PIN avoiding trivial repeating patterns like 0000 or 1111 */
function generatePin4(): string {
  const randomDigit = (): number => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % 10;
    }
    return Math.floor(Math.random() * 10);
  };

  for (let attempt = 0; attempt < 20; attempt++) {
    const code = `${randomDigit()}${randomDigit()}${randomDigit()}${randomDigit()}`;
    if (!/^(\d)\1{3}$/.test(code) && code !== '1234' && code !== '4321') {
      return code;
    }
  }
  return '5839';
}

function computeExpiry(preset: InviteExpiryPreset, from = Date.now()): number | null {
  const found = INVITE_EXPIRY_OPTIONS.find((o) => o.value === preset);
  if (!found || found.durationMs == null) return null;
  return from + found.durationMs;
}

export function getExternalMemberPasscode(member: ExternalMember): string {
  return (member.passcode || member.studentId || '').trim();
}

export function getExternalMemberDisplayName(member: ExternalMember): string {
  return (member.displayName || member.nickname || '').trim();
}

export function maskPasscode(code?: string): string {
  const clean = (code || '').trim();
  if (!clean) return '••••••';
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 2)}${'•'.repeat(Math.max(3, clean.length - 4))}${clean.slice(-2)}`;
}

export function toExternalClassmate(member: ExternalMember): AllowedClassmate {
  const display = getExternalMemberDisplayName(member);
  const code = getExternalMemberPasscode(member);
  return {
    id: member.id,
    nickname: member.nickname,
    displayName: display,
    studentId: code,
    role: 'member',
    isExternal: true,
  };
}

export function getExternalInviteStatus(invite: ExternalInviteLink | undefined): ExternalInviteStatus {
  if (!invite) return 'not_found';
  if (invite.usedAt) return 'used';
  if (invite.isRevoked) return 'revoked';
  if (invite.expiresAt !== null && Date.now() > invite.expiresAt) return 'expired';
  return 'valid';
}

export function buildExternalInviteShareText(invite: ExternalInviteLink): string {
  const url = buildInviteUrl(invite.token);
  const noteLine = invite.note.trim() ? ` (${invite.note.trim()})` : '';
  return [
    `คำเชิญเข้าร่วมพื้นที่ทำงาน TackiPad${noteLine}`,
    `ลิงก์เชิญ: ${url}`,
    `รหัสยืนยัน 4 หลัก (PIN): ${invite.pin}`,
    `(ลิงก์นี้ใช้ลงทะเบียนได้ 1 คน / 1 ครั้ง)`,
  ].join('\n');
}

function readLocalInvites(): ExternalInviteLink[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(INVITES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ExternalInviteLink[]) : [];
  } catch {
    return [];
  }
}

function saveLocalInvites(invites: ExternalInviteLink[]): void {
  try {
    localStorage.setItem(INVITES_STORAGE_KEY, JSON.stringify(invites));
  } catch {
    // Ignore storage quota errors
  }
  notifyInviteListeners();
}

function readLocalMembers(): ExternalMember[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MEMBERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ExternalMember[]) : [];
  } catch {
    return [];
  }
}

function saveLocalMembers(members: ExternalMember[]): void {
  try {
    localStorage.setItem(MEMBERS_STORAGE_KEY, JSON.stringify(members));
  } catch {
    // Ignore storage quota errors
  }
  notifyMemberListeners();
}

async function fetchExternalInvitesAsync(): Promise<ExternalInviteLink[]> {
  if (db) {
    try {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, INVITES_DOC_ID));
      if (snap.exists()) {
        const data = snap.data() as { invites?: ExternalInviteLink[] };
        const list = Array.isArray(data.invites) ? data.invites : [];
        saveLocalInvites(list);
        return list;
      }
      return [];
    } catch {
      return readLocalInvites();
    }
  }
  return readLocalInvites();
}

function stripUndefinedDeep<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

async function persistExternalInvites(invites: ExternalInviteLink[]): Promise<ExternalInviteLink[]> {
  const sorted = stripUndefinedDeep([...invites].sort((a, b) => b.createdAt - a.createdAt));
  saveLocalInvites(sorted);
  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, INVITES_DOC_ID), {
      invites: sorted,
      updatedAt: Date.now(),
    });
  }
  return sorted;
}

async function fetchExternalMembersAsync(): Promise<ExternalMember[]> {
  if (db) {
    try {
      const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, MEMBERS_DOC_ID));
      if (snap.exists()) {
        const data = snap.data() as { members?: ExternalMember[] };
        const list = Array.isArray(data.members) ? data.members : [];
        saveLocalMembers(list);
        return list;
      }
      return [];
    } catch {
      return readLocalMembers();
    }
  }
  return readLocalMembers();
}

async function persistExternalMembers(members: ExternalMember[]): Promise<ExternalMember[]> {
  const sorted = stripUndefinedDeep([...members].sort((a, b) => b.joinedAt - a.joinedAt));
  saveLocalMembers(sorted);
  if (db) {
    await setDoc(doc(db, FIRESTORE_COLLECTION, MEMBERS_DOC_ID), {
      members: sorted,
      updatedAt: Date.now(),
    });
  }
  return sorted;
}

export function subscribeToExternalInvites(
  callback: (invites: ExternalInviteLink[]) => void
): () => void {
  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, INVITES_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { invites?: ExternalInviteLink[] };
          const list = Array.isArray(data.invites)
            ? [...data.invites].sort((a, b) => b.createdAt - a.createdAt)
            : [];
          saveLocalInvites(list);
          callback(list);
        } else {
          callback([]);
        }
      },
      () => {
        callback(readLocalInvites());
      }
    );
  }

  const emit = () => callback(readLocalInvites());
  emit();
  inviteListeners.add(emit);
  return () => {
    inviteListeners.delete(emit);
  };
}

export function subscribeToExternalMembers(
  callback: (members: ExternalMember[]) => void
): () => void {
  if (db) {
    const ref = doc(db, FIRESTORE_COLLECTION, MEMBERS_DOC_ID);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { members?: ExternalMember[] };
          const list = Array.isArray(data.members)
            ? [...data.members].sort((a, b) => b.joinedAt - a.joinedAt)
            : [];
          saveLocalMembers(list);
          callback(list);
        } else {
          callback([]);
        }
      },
      () => {
        callback(readLocalMembers());
      }
    );
  }

  const emit = () => callback(readLocalMembers());
  emit();
  memberListeners.add(emit);
  return () => {
    memberListeners.delete(emit);
  };
}

export async function createExternalInviteLink(params: {
  note?: string;
  expiryPreset: InviteExpiryPreset;
  createdByUid: string;
}): Promise<ExternalInviteLink> {
  const now = Date.now();
  const current = await fetchExternalInvitesAsync();
  const newInvite: ExternalInviteLink = {
    token: generateExternalToken(),
    pin: generatePin4(),
    note: (params.note || '').trim().slice(0, 60),
    createdAt: now,
    createdByUid: params.createdByUid,
    expiresAt: computeExpiry(params.expiryPreset, now),
    expiryPreset: params.expiryPreset,
    isRevoked: false,
    usedAt: null,
  };
  // Keep up to 50 most recent links so the config doc stays compact
  await persistExternalInvites([newInvite, ...current].slice(0, 50));
  return newInvite;
}

export async function revokeExternalInviteLink(token: string): Promise<void> {
  const current = await fetchExternalInvitesAsync();
  const next = current.map((inv) =>
    inv.token === token && !inv.usedAt ? { ...inv, isRevoked: true } : inv
  );
  await persistExternalInvites(next);
}

export async function deleteExternalInviteLink(token: string): Promise<void> {
  const current = await fetchExternalInvitesAsync();
  await persistExternalInvites(current.filter((inv) => inv.token !== token));
}

export async function validateExternalInviteTokenAsync(token?: string): Promise<{
  status: ExternalInviteStatus;
  invite?: ExternalInviteLink;
}> {
  const cleanToken = (token || '').trim().toLowerCase();
  if (!cleanToken) return { status: 'not_found' };
  const invites = await fetchExternalInvitesAsync();
  const found = invites.find((inv) => inv.token.toLowerCase() === cleanToken);
  return {
    status: getExternalInviteStatus(found),
    invite: found,
  };
}

function generateExternalMemberId(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `ext_${Date.now().toString(36)}_${suffix}`;
}

export async function checkExternalRegistrationEligibility(params: {
  token?: string;
  pin: string;
  nickname: string;
  displayName: string;
  passcode: string;
}): Promise<ExternalRegistrationCheck> {
  const { status, invite } = await validateExternalInviteTokenAsync(params.token);
  if (status !== 'valid' || !invite) {
    return {
      ok: false,
      status,
      invite,
      error:
        status === 'used'
          ? 'ลิงก์เชิญนี้ถูกใช้งานครบ 1 ครั้งแล้ว'
          : status === 'expired'
          ? 'ลิงก์เชิญนี้หมดอายุแล้ว'
          : status === 'revoked'
          ? 'ลิงก์เชิญนี้ถูกยกเลิกโดยเจ้าของพื้นที่ทำงานแล้ว'
          : 'ไม่พบลิงก์เชิญนี้ในระบบ',
    };
  }

  const cleanPin = params.pin.replace(/\D/g, '');
  if (cleanPin.length !== 4) {
    return { ok: false, error: 'กรุณากรอกรหัสยืนยัน 4 หลัก (PIN) ให้ครบถ้วน' };
  }
  if (cleanPin !== invite.pin) {
    return { ok: false, error: 'รหัสยืนยัน 4 หลัก (PIN) ไม่ถูกต้อง กรุณาตรวจสอบกับเจ้าของเว็บอีกครั้ง' };
  }

  const cleanNickname = params.nickname.trim().replace(/\s+/g, ' ');
  if (!cleanNickname) {
    return { ok: false, error: 'กรุณากรอกชื่อเล่นสำหรับใช้เข้าสู่ระบบ' };
  }
  if (cleanNickname.length > 32) {
    return { ok: false, error: 'ชื่อเล่นต้องยาวไม่เกิน 32 ตัวอักษร' };
  }

  const cleanDisplayName = (params.displayName || cleanNickname).trim().replace(/\s+/g, ' ');
  if (!cleanDisplayName) {
    return { ok: false, error: 'กรุณากรอกชื่อแสดงที่จะใช้ในโน้ต' };
  }
  if (cleanDisplayName.length > 40) {
    return { ok: false, error: 'ชื่อแสดงต้องยาวไม่เกิน 40 ตัวอักษร' };
  }

  const cleanPasscode = params.passcode.trim();
  if (cleanPasscode.length < 6 || cleanPasscode.length > 32) {
    return {
      ok: false,
      error: 'กรุณาตั้งรหัสผ่านความยาว 6–32 ตัวอักษรหรือตัวเลข',
    };
  }

  const normNick = normalizeName(cleanNickname);
  const isCoreNicknameTaken = ALLOWED_CLASSMATES.some((person) =>
    [person.nickname, ...(person.aliases || [])].map(normalizeName).includes(normNick)
  );
  if (isCoreNicknameTaken) {
    return {
      ok: false,
      error: 'ชื่อเล่นนี้ตรงกับสมาชิกหลักในระบบ กรุณาตั้งชื่อเล่นสำหรับเข้าสู่ระบบชื่ออื่น',
    };
  }

  const existingMembers = await fetchExternalMembersAsync();
  const duplicateNick = existingMembers.find(
    (m) => !m.isRevoked && normalizeName(m.nickname) === normNick
  );
  if (duplicateNick) {
    return {
      ok: false,
      error: 'มีผู้ลงทะเบียนด้วยชื่อเล่นนี้แล้ว กรุณาตั้งชื่อเล่นอื่นสำหรับใช้เข้าสู่ระบบ',
    };
  }

  const member: ExternalMember = {
    id: generateExternalMemberId(),
    nickname: cleanNickname,
    displayName: cleanDisplayName,
    passcode: cleanPasscode,
    studentId: cleanPasscode,
    faculty: '',
    role: 'member',
    memberType: 'external',
    inviteToken: invite.token,
    ...(invite.note ? { invitedNote: invite.note } : {}),
    joinedAt: Date.now(),
    isRevoked: false,
    revokedAt: null,
  };

  return { ok: true, status: 'valid', invite, member };
}

/**
 * Call immediately AFTER loginAsClassmate succeeds (so request.auth != null).
 * Persists the new external member, burns the one-time invite link permanently,
 * and sends a real-time bell notification to the workspace owner.
 */
export async function finalizeExternalMemberRegistration(
  invite: ExternalInviteLink,
  member: ExternalMember
): Promise<void> {
  const now = Date.now();

  // 1. Add external member in workspaceConfig/externalMembers
  const currentMembers = await fetchExternalMembersAsync();
  const filteredMembers = currentMembers.filter(
    (m) => m.id !== member.id && normalizeName(m.nickname) !== normalizeName(member.nickname)
  );
  await persistExternalMembers([{ ...member, joinedAt: now, isRevoked: false }, ...filteredMembers]);

  // 2. Permanently mark one-time invite as used in workspaceConfig/externalInvites
  const currentInvites = await fetchExternalInvitesAsync();
  const updatedInvites = currentInvites.map((inv) =>
    inv.token === invite.token
      ? {
          ...inv,
          usedAt: now,
          usedByNickname: member.nickname,
          usedByDisplayName: getExternalMemberDisplayName(member),
          usedByStudentId: getExternalMemberPasscode(member),
        }
      : inv
  );
  await persistExternalInvites(updatedInvites);

  // 3. Notify workspace owner via bell notification (best-effort)
  if (db && invite.createdByUid) {
    const display = getExternalMemberDisplayName(member);
    const nameLabel =
      display && display !== member.nickname
        ? `${display} (ชื่อเล่นเข้าสู่ระบบ: ${member.nickname})`
        : member.nickname;
    const noteText = invite.note ? ` ผ่านลิงก์ "${invite.note}"` : ' ผ่านลิงก์ใช้ครั้งเดียว';
    await addDoc(collection(db, 'notifications'), {
      userId: invite.createdByUid,
      type: 'invite',
      title: 'มีผู้ลงทะเบียนเข้าใช้งานใหม่',
      message: `${nameLabel} ลงทะเบียนเข้าร่วมพื้นที่ทำงาน${noteText}`,
      read: false,
      createdAt: now,
    }).catch(() => {});
  }
}

/** Used on Homepage login (AuthPage) for returning external members (Nickname + Passcode) */
export async function verifyExternalMemberAsync(
  nicknameInput: string,
  passcodeInput: string
): Promise<{ ok: boolean; member?: AllowedClassmate; error?: string; updatedByOwnerAt?: number }> {
  const cleanName = normalizeName(nicknameInput);
  const cleanPass = passcodeInput.trim();
  if (!cleanName || cleanPass.length < 4) {
    return { ok: false };
  }

  const members = await fetchExternalMembersAsync();
  const matched = members.find((m) => {
    const savedPass = getExternalMemberPasscode(m);
    const passMatch =
      savedPass === cleanPass ||
      (m.studentId ? normalizeStudentId(m.studentId) === normalizeStudentId(cleanPass) && normalizeStudentId(cleanPass).length === 12 : false);
    return normalizeName(m.nickname) === cleanName && passMatch;
  });

  if (!matched) {
    return { ok: false };
  }

  if (matched.isRevoked) {
    return {
      ok: false,
      error: 'สิทธิ์การเข้าถึงบัญชีนี้ถูกระงับโดยเจ้าของพื้นที่ทำงานแล้ว กรุณาติดต่อเจ้าของเว็บ',
    };
  }

  return {
    ok: true,
    member: toExternalClassmate(matched),
    updatedByOwnerAt: matched.updatedByOwnerAt,
  };
}

/** Used on AuthContext session restoration to hydrate external member metadata & enforce revocation */
export async function findExternalMemberByInternalEmailAsync(
  email: string | null | undefined
): Promise<
  | { status: 'active'; member: AllowedClassmate; rawMember: ExternalMember }
  | { status: 'revoked' }
  | { status: 'not_found' }
> {
  if (!email) return { status: 'not_found' };
  const lower = email.trim().toLowerCase();
  if (!lower.endsWith(`@${CLASSMATE_AUTH_DOMAIN}`)) return { status: 'not_found' };
  const localPart = lower.slice(0, lower.indexOf('@'));

  const members = await fetchExternalMembersAsync();

  // 1. Check modern ext_<id>.ext_<id>@member.tackipad.app format
  const dotIdx = localPart.indexOf('.');
  if (dotIdx > 0) {
    const first = localPart.slice(0, dotIdx);
    const second = localPart.slice(dotIdx + 1);
    if (first === second && first.startsWith('ext_')) {
      const foundById = members.find((m) => m.id.toLowerCase() === first);
      if (!foundById) return { status: 'not_found' };
      if (foundById.isRevoked) return { status: 'revoked' };
      return {
        status: 'active',
        member: toExternalClassmate(foundById),
        rawMember: foundById,
      };
    }
  }

  // 2. Fallback for legacy ext_<12digits>.<12digits>@member.tackipad.app format
  const legacyMatch = /^ext_(\d{12})\.(\d{12})$/.exec(localPart);
  if (legacyMatch && legacyMatch[1] === legacyMatch[2]) {
    const studentId = legacyMatch[1];
    const foundLegacy = members.find(
      (m) => m.id === `ext_${studentId}` || normalizeStudentId(m.studentId || '') === studentId
    );
    if (!foundLegacy) return { status: 'not_found' };
    if (foundLegacy.isRevoked) return { status: 'revoked' };
    return {
      status: 'active',
      member: toExternalClassmate(foundLegacy),
      rawMember: foundLegacy,
    };
  }

  return { status: 'not_found' };
}

/** Allows the workspace owner to edit a registered external member's login nickname, display name, or passcode */
export async function updateExternalMemberByOwner(
  memberId: string,
  updates: { nickname: string; displayName: string; passcode: string }
): Promise<{ ok: boolean; error?: string; member?: ExternalMember }> {
  const cleanNickname = updates.nickname.trim().replace(/\s+/g, ' ');
  const cleanDisplayName = (updates.displayName || cleanNickname).trim().replace(/\s+/g, ' ');
  const cleanPasscode = updates.passcode.trim();

  if (!cleanNickname) {
    return { ok: false, error: 'กรุณาระบุชื่อเล่นสำหรับเข้าสู่ระบบ' };
  }
  if (!cleanDisplayName) {
    return { ok: false, error: 'กรุณาระบุชื่อแสดงในโน้ต' };
  }
  if (cleanPasscode.length < 6 || cleanPasscode.length > 32) {
    return { ok: false, error: 'รหัสผ่านต้องมีความยาว 6–32 ตัวอักษรหรือตัวเลข' };
  }

  const normNick = normalizeName(cleanNickname);
  const isCoreTaken = ALLOWED_CLASSMATES.some((person) =>
    [person.nickname, ...(person.aliases || [])].map(normalizeName).includes(normNick)
  );
  if (isCoreTaken) {
    return { ok: false, error: 'ชื่อเล่นนี้ตรงกับสมาชิกหลักในสาขา กรุณาใช้ชื่อเล่นอื่น' };
  }

  const current = await fetchExternalMembersAsync();
  const conflict = current.find(
    (m) => m.id !== memberId && !m.isRevoked && normalizeName(m.nickname) === normNick
  );
  if (conflict) {
    return { ok: false, error: 'ชื่อเล่นนี้ถูกใช้โดยผู้ลงทะเบียนคนอื่นแล้ว' };
  }

  let updatedMember: ExternalMember | undefined;
  const now = Date.now();
  const next = current.map((m) => {
    if (m.id !== memberId) return m;
    updatedMember = {
      ...m,
      nickname: cleanNickname,
      displayName: cleanDisplayName,
      passcode: cleanPasscode,
      studentId: cleanPasscode,
      updatedByOwnerAt: now,
    };
    return updatedMember;
  });

  if (!updatedMember) {
    return { ok: false, error: 'ไม่พบข้อมูลผู้ใช้นี้ในระบบ' };
  }

  await persistExternalMembers(next);
  return { ok: true, member: updatedMember };
}

/** Verifies an external member's current login password */
export async function verifyOwnExternalPasscode(
  memberId: string,
  passcode: string
): Promise<{ ok: boolean; error?: string; member?: ExternalMember }> {
  const cleanCurrent = passcode.trim();
  const current = await fetchExternalMembersAsync();
  const existing = current.find((m) => m.id === memberId);
  if (!existing) {
    return { ok: false, error: 'ไม่พบข้อมูลบัญชีของคุณในระบบ' };
  }
  const expected = (existing.passcode || existing.studentId || '').trim();
  if (cleanCurrent !== expected) {
    return { ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
  }
  return { ok: true, member: existing };
}

/** Allows an external member to update their own login password after verifying their current password */
export async function updateOwnExternalPasscode(
  memberId: string,
  currentPasscode: string,
  newPasscode: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanCurrent = currentPasscode.trim();
  const cleanPasscode = newPasscode.trim();
  if (cleanPasscode.length < 6 || cleanPasscode.length > 32) {
    return { ok: false, error: 'รหัสผ่านใหม่ต้องมีความยาว 6–32 ตัวอักษร' };
  }
  const current = await fetchExternalMembersAsync();
  const existing = current.find((m) => m.id === memberId);
  if (!existing) {
    return { ok: false, error: 'ไม่พบข้อมูลบัญชีของคุณในระบบ' };
  }
  const expected = (existing.passcode || existing.studentId || '').trim();
  if (cleanCurrent !== expected) {
    return { ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
  }
  const next = current.map((m) => {
    if (m.id !== memberId) return m;
    return {
      ...m,
      passcode: cleanPasscode,
      studentId: cleanPasscode,
    };
  });
  await persistExternalMembers(next);
  return { ok: true };
}

/** Syncs displayName back to externalMembers directory when an external user edits their own profile name */
export async function syncExternalMemberDisplayName(
  memberId: string | undefined,
  newDisplayName: string
): Promise<void> {
  if (!memberId || !memberId.startsWith('ext_')) return;
  const cleanDisplay = newDisplayName.trim();
  if (!cleanDisplay) return;
  const current = await fetchExternalMembersAsync();
  let changed = false;
  const next = current.map((m) => {
    if (m.id !== memberId) return m;
    if (m.displayName === cleanDisplay) return m;
    changed = true;
    return { ...m, displayName: cleanDisplay };
  });
  if (changed) {
    await persistExternalMembers(next);
  }
}

export async function setExternalMemberRevoked(
  memberIdOrStudentId: string,
  revoked: boolean
): Promise<void> {
  const current = await fetchExternalMembersAsync();
  const next = current.map((m) =>
    m.id === memberIdOrStudentId || m.studentId === memberIdOrStudentId
      ? { ...m, isRevoked: revoked, revokedAt: revoked ? Date.now() : null }
      : m
  );
  await persistExternalMembers(next);
}

export async function removeExternalMemberPermanently(
  memberIdOrStudentId: string
): Promise<void> {
  const current = await fetchExternalMembersAsync();
  await persistExternalMembers(
    current.filter(
      (m) => m.id !== memberIdOrStudentId && m.studentId !== memberIdOrStudentId
    )
  );
}
