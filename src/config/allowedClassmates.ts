export interface AllowedClassmate {
  /** รหัสประจำตัวภายใน (ไม่ซ้ำกันสำหรับแต่ละคน) */
  id: string;
  /** ชื่อเล่นหลัก (ใช้ตรวจสอบตอนเข้าสู่ระบบ) */
  nickname: string;
  /** ชื่อที่แสดงในโน้ต/โพสต์ (เปลี่ยนได้ตลอด) */
  displayName?: string;
  /** ชื่อเล่นสำรองหรือสะกดแบบอื่น (ไม่บังคับ) */
  aliases?: string[];
  /** รหัสผ่านเริ่มต้น */
  studentId: string;
  /** บทบาทในพื้นที่ทำงาน ('owner' = เจ้าของห้องจัดการลิงก์ได้, 'member' = สมาชิก) */
  role: 'owner' | 'member';
  /** ระบุว่าเป็นบัญชีที่ลงทะเบียนผ่านลิงก์ใช้ครั้งเดียว + PIN 4 หลัก */
  isExternal?: boolean;
}

function parseAllowedClassmatesFromEnv(): AllowedClassmate[] {
  const raw = (import.meta.env.VITE_ALLOWED_CLASSMATES || '').trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AllowedClassmate =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.nickname === 'string' &&
            typeof item.studentId === 'string' &&
            (item.role === 'owner' || item.role === 'member')
        )
    );
  } catch {
    return [];
  }
}

/**
 * รายชื่อผู้ที่มีสิทธิ์เข้าถึงระบบ TackiPad (โหลดจาก environment variable VITE_ALLOWED_CLASSMATES)
 */
export const ALLOWED_CLASSMATES: AllowedClassmate[] = parseAllowedClassmatesFromEnv();

export interface ClassmateVerifyResult {
  ok: boolean;
  member?: AllowedClassmate;
  error?: string;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeStudentId(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * ตรวจสอบข้อมูลเพื่อนที่กรอกเข้ามากับรายชื่อถาวรใน ALLOWED_CLASSMATES
 * ต้องตรงกันครบทั้ง ชื่อเล่น + รหัสนักศึกษา 12 หลัก ของบุคคลเดียวกัน
 */
export function verifyClassmate(
  nicknameInput: string,
  studentIdInput: string
): ClassmateVerifyResult {
  const cleanName = normalizeName(nicknameInput);
  const cleanStudentId = normalizeStudentId(studentIdInput);

  if (!cleanName) {
    return { ok: false, error: 'กรุณากรอกชื่อเล่นของคุณ' };
  }

  if (!/^\d{12}$/.test(cleanStudentId)) {
    return { ok: false, error: 'ชื่อเล่นหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบข้อมูลอีกครั้ง' };
  }

  const matched = ALLOWED_CLASSMATES.find((person) => {
    const allowedNames = [person.nickname, ...(person.aliases || [])].map(normalizeName);
    const nameMatch = allowedNames.includes(cleanName);
    const idMatch = normalizeStudentId(person.studentId) === cleanStudentId;
    return nameMatch && idMatch;
  });

  if (!matched) {
    return {
      ok: false,
      error:
        'ข้อมูลไม่ตรงกับรายชื่อผู้ที่มีสิทธิ์เข้าถึงระบบ กรุณาตรวจสอบชื่อเล่นและรหัสผ่านอีกครั้ง',
    };
  }

  return { ok: true, member: matched };
}

export function maskStudentId(studentId: string): string {
  const digits = normalizeStudentId(studentId);
  if (digits.length !== 12) return studentId;
  return `${digits.slice(0, 4)}••••${digits.slice(8)}`;
}

export const CLASSMATE_AUTH_DOMAIN = 'member.tackipad.app';

/** Primary workspace owner internal auth email (from VITE_OWNER_EMAIL or owner entry in VITE_ALLOWED_CLASSMATES) */
export const PRIMARY_OWNER_AUTH_EMAIL: string = (() => {
  const explicit = (import.meta.env.VITE_OWNER_EMAIL || '').trim().toLowerCase();
  if (explicit) return explicit;
  const owner = ALLOWED_CLASSMATES.find((m) => m.role === 'owner');
  if (!owner) return '';
  const cleanId = normalizeStudentId(owner.studentId);
  return `${owner.id}.${cleanId}@${CLASSMATE_AUTH_DOMAIN}`.toLowerCase();
})();

/** Deterministic internal Firebase Auth credentials so each member keeps ONE permanent UID across logout/login and across devices */
export function getClassmateAuthCredentials(member: AllowedClassmate): {
  email: string;
  password: string;
} {
  if (member.isExternal || member.id.startsWith('ext_')) {
    // Legacy external accounts whose id was ext_<12digits>
    const legacyMatch = /^ext_(\d{12})$/.exec(member.id);
    if (legacyMatch) {
      const legacyDigits = legacyMatch[1];
      return {
        email: `${member.id}.${legacyDigits}@${CLASSMATE_AUTH_DOMAIN}`,
        password: `TP#${legacyDigits}:${member.id}:tackipad`,
      };
    }
    const safeId = member.id.toLowerCase().replace(/[^a-z0-9_-]/g, '');
    return {
      email: `${safeId}.${safeId}@${CLASSMATE_AUTH_DOMAIN}`,
      password: `TP#${safeId}:${member.id}:tackipad`,
    };
  }

  const cleanId = normalizeStudentId(member.studentId);
  return {
    email: `${member.id}.${cleanId}@${CLASSMATE_AUTH_DOMAIN}`,
    password: `TP#${cleanId}:${member.id}:tackipad`,
  };
}

/** Resolve permanent classmate record from an internal Firebase Auth email */
export function findClassmateByInternalEmail(
  email: string | null | undefined
): AllowedClassmate | null {
  if (!email) return null;
  const lower = email.trim().toLowerCase();
  if (!lower.endsWith(`@${CLASSMATE_AUTH_DOMAIN}`)) return null;
  return (
    ALLOWED_CLASSMATES.find(
      (person) => getClassmateAuthCredentials(person).email.toLowerCase() === lower
    ) || null
  );
}

/**
 * Returns true if the given user profile belongs to an external/non-core user
 * (registered via one-time link + 4-digit PIN) rather than one of the 8 core classmates.
 */
export function isExternalUserProfile(
  profile?: {
    memberId?: string;
    studentId?: string;
    email?: string;
    displayName?: string;
  } | null
): boolean {
  if (!profile) return true;
  if (profile.memberId?.startsWith('ext_')) return true;
  if (profile.memberId && ALLOWED_CLASSMATES.some((m) => m.id === profile.memberId)) {
    return false;
  }
  const cleanStudentId = profile.studentId ? normalizeStudentId(profile.studentId) : '';
  if (cleanStudentId && ALLOWED_CLASSMATES.some((m) => m.studentId === cleanStudentId)) {
    return false;
  }
  const emailLower = (profile.email || '').trim().toLowerCase();
  if (
    emailLower &&
    ALLOWED_CLASSMATES.some(
      (m) =>
        emailLower.includes(m.studentId) ||
        emailLower === `@${m.nickname.trim().toLowerCase()}`
    )
  ) {
    return false;
  }
  if (
    emailLower.startsWith('@') ||
    emailLower.includes('สมาชิกภายนอก') ||
    emailLower.includes('เพื่อนต่างสาขา')
  ) {
    return true;
  }
  // If user has a studentId/passcode or email that does not belong to any of the 8 core classmates
  if (profile.studentId || profile.memberId) {
    return true;
  }
  return false;
}
