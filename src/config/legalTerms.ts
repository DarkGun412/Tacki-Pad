import { UserProfile } from '../types';

/**
 * Current active Terms of Use & Privacy Disclosure version.
 * Bumping this string will prompt existing signed-in users to review and re-accept.
 */
export const LEGAL_TERMS_VERSION = '2026-12-v1';
export const LEGAL_TERMS_UPDATED_LABEL = '9 ธันวาคม 2569';

export const OPEN_TERMS_PREVIEW_EVENT = 'tackipad:open-terms-consent-preview';
export const OPEN_TERMS_VIEW_EVENT = 'tackipad:open-terms-view';

export interface LegalPolicySection {
  id: string;
  number: string;
  title: string;
  summary: string;
  bullets: string[];
}

export const DEVELOPER_ACCESS_HIGHLIGHT = {
  badge: 'ประกาศสำคัญเรื่องความเป็นส่วนตัว',
  title: 'ข้อมูลในระบบยังมีผู้พัฒนาและผู้ดูแลระบบสามารถมองเห็นได้',
  description:
    'แม้คุณจะตั้งค่ากระดานเป็น "ส่วนตัว (Private)" เพื่อซ่อนจากสมาชิกคนอื่น แต่ข้อมูลทั้งหมดที่บันทึกลงบน TackiPad ถูกจัดเก็บอยู่บนฐานข้อมูลคลาวด์ (Firebase และ Cloudinary) ซึ่งผู้พัฒนาและผู้ดูแลระบบมีสิทธิ์เข้าถึงเพื่อดูแลระบบ แก้ไขข้อผิดพลาด สำรองข้อมูล และจัดการพื้นที่จัดเก็บ',
  recommendation:
    'ไม่ควรจัดเก็บข้อมูลความลับขั้นสูงบนระบบนี้ เช่น รหัสผ่านบัญชีอื่น ข้อมูลบัตรเครดิต/บัญชีธนาคาร เอกสารราชการสำคัญ หรือข้อมูลส่วนตัวอ่อนไหวที่คุณไม่ต้องการให้ผู้ดูแลระบบเห็น',
};

export const LEGAL_POLICY_SECTIONS: LegalPolicySection[] = [
  {
    id: 'visibility',
    number: '01',
    title: 'ขอบเขตการมองเห็นและการเข้าถึงข้อมูล',
    summary: 'ทำความเข้าใจระดับความเป็นส่วนตัวของกระดานและบทบาทของผู้ดูแลระบบ',
    bullets: [
      'กระดานแบบ "ส่วนตัว" จะซ่อนจากสมาชิกคนอื่นบนหน้าเว็บ มีเพียงเจ้าของกระดาน (และสมาชิกที่ได้รับเชิญ) ที่มองเห็นในการใช้งานปกติ',
      'กระดานแบบ "เฉพาะผู้มีลิงก์" และ "สาธารณะ" จะเปิดให้ผู้ที่มีลิงก์หรือสมาชิกในพื้นที่ทำงานเข้าดูและโต้ตอบตามสิทธิ์ที่คุณตั้งไว้',
      'ในระดับระบบหลังบ้าน ผู้พัฒนาและผู้ดูแลระบบสามารถเข้าถึงฐานข้อมูลและไฟล์แนบทั้งหมด (รวมถึงกระดานส่วนตัว โพสต์ โค้ด ข้อความแชท และโปรไฟล์) เพื่อการบำรุงรักษา ตรวจสอบปัญหา ดูแลความปลอดภัย และจัดการโควต้าพื้นที่จัดเก็บ',
    ],
  },
  {
    id: 'data-storage',
    number: '02',
    title: 'ข้อมูลที่ระบบจัดเก็บและบริการคลาวด์ที่ใช้',
    summary: 'ระบบเก็บเฉพาะข้อมูลที่จำเป็นต่อการใช้งานกระดานร่วมกันเท่านั้น',
    bullets: [
      'ข้อมูลบัญชีและโปรไฟล์: ชื่อเล่น ชื่อที่แสดง รูปโปรไฟล์ รูปปก ประวัติย่อ และประวัติการเข้าใช้งานพื้นฐาน',
      'ข้อมูลเนื้อหาที่คุณสร้าง: กระดาน โฟลเดอร์ โพสต์ โน้ต ซอร์สโค้ด ความคิดเห็น ความรู้สึก (Reactions) แชทในกระดาน รวมถึงรูปภาพ วิดีโอ และไฟล์แนบที่อัปโหลด',
      'โครงสร้างพื้นฐาน: จัดเก็บผ่าน Firebase (Authentication / Firestore) และ Cloudinary (สื่อและไฟล์แนบ) และใช้ LocalStorage ในเบราว์เซอร์เพื่อจดจำธีมสี ตำแหน่งแถบเครื่องมือ และการตั้งค่าความสะดวกของคุณ',
      'ไม่มีการนำข้อมูลของคุณไปขาย ปล่อยเช่า หรือใช้เพื่อยิงโฆษณาแก่บุคคลภายนอก',
    ],
  },
  {
    id: 'acceptable-use',
    number: '03',
    title: 'ข้อกำหนดและมารยาทในการใช้งาน',
    summary: 'ใช้งานอย่างสร้างสรรค์และเคารพพื้นที่ทำงานร่วมกัน',
    bullets: [
      'TackiPad เป็นพื้นที่ทำงานสำหรับสมาชิกที่ได้รับเชิญ กรุณาเก็บรักษารหัสผ่านและลิงก์เชิญเป็นความลับ ไม่ส่งต่อให้บุคคลภายนอกโดยไม่ได้รับอนุญาต',
      'ห้ามโพสต์เนื้อหาที่ผิดกฎหมาย ละเมิดสิทธิผู้อื่น คุกคาม สแปม หรืออัปโหลดไฟล์อันตราย/มัลแวร์เข้าสู่ระบบ',
      'ห้ามกระทำการใดๆ ที่รบกวนการทำงานของระบบ พยายามเจาะระบบ หรือใช้พื้นที่จัดเก็บอย่างผิดวัตถุประสงค์',
      'ผู้พัฒนาและผู้ดูแลระบบขอสงวนสิทธิ์ในการลบเนื้อหาที่ไม่เหมาะสม จัดการไฟล์ที่เกินความจำเป็น หรือระงับสิทธิ์บัญชีที่ฝ่าฝืนข้อตกลงโดยไม่ต้องแจ้งล่วงหน้า',
    ],
  },
  {
    id: 'service-limits',
    number: '04',
    title: 'ลักษณะการให้บริการและการสำรองข้อมูล',
    summary: 'ข้อจำกัดของโปรเจกต์เพื่อการทำงานร่วมกันและการศึกษา',
    bullets: [
      'ระบบนี้พัฒนาขึ้นเพื่อสนับสนุนการเรียน การจดบันทึก และการทำงานกลุ่มร่วมกัน อาจมีการอัปเดต ปรับเปลี่ยนฟีเจอร์ หรือปิดปรับปรุงชั่วคราวเป็นระยะ',
      'แม้เราจะดูแลระบบอย่างเต็มที่ แต่ไม่สามารถรับประกันได้ 100% ว่าจะไม่เกิดเหตุขัดข้องหรือการสูญหายของข้อมูล',
      'แนะนำให้คุณสำรองไฟล์ งานสำคัญ หรือซอร์สโค้ดสำคัญเก็บไว้นอกระบบด้วยเสมอ (สามารถใช้เมนู "ส่งออกกระดาน" เพื่อเก็บสำเนาได้)',
    ],
  },
  {
    id: 'user-rights',
    number: '05',
    title: 'สิทธิ์ของผู้ใช้งานและการจัดการข้อมูลส่วนตัว',
    summary: 'คุณควบคุมเนื้อหาและบัญชีของตนเองได้ตลอดเวลา',
    bullets: [
      'คุณสามารถแก้ไข ลบโพสต์ ย้ายกระดานไปถังขยะ หรือส่งออกข้อมูลของตนเองได้ทุกเมื่อ',
      'คุณสามารถเปลี่ยนชื่อ รูปโปรไฟล์ เปลี่ยนรหัสผ่าน หรือขอลบบัญชีของตนเองได้จากเมนู "การตั้งค่า"',
      'หากมีการปรับปรุงข้อกำหนดและข้อตกลงสำคัญในอนาคต ระบบจะแจ้งให้คุณอ่านและกดยินยอมใหม่อีกครั้งก่อนใช้งานต่อ',
      'หากมีคำถาม ข้อกังวลเรื่องความเป็นส่วนตัว หรือต้องการให้ช่วยลบข้อมูล สามารถแจ้งผู้พัฒนาได้โดยตรงผ่านเมนู "ส่งความคิดเห็นในการพัฒนา"',
    ],
  },
];

const LOCAL_CONSENT_PREFIX = 'tackipad_legal_consent_v1_';

function getConsentStorageKey(uid?: string | null): string {
  return `${LOCAL_CONSENT_PREFIX}${uid || 'guest'}`;
}

export interface LocalConsentRecord {
  version: string;
  acceptedAt: number;
}

export function readLocalTermsConsent(uid?: string | null): LocalConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getConsentStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalConsentRecord>;
    if (typeof parsed.version === 'string' && typeof parsed.acceptedAt === 'number') {
      return { version: parsed.version, acceptedAt: parsed.acceptedAt };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLocalTermsConsent(
  uid: string | null | undefined,
  version = LEGAL_TERMS_VERSION,
  acceptedAt = Date.now()
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      getConsentStorageKey(uid),
      JSON.stringify({ version, acceptedAt })
    );
  } catch {
    // Ignore storage errors
  }
}

export function hasAcceptedCurrentTerms(profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (profile.acceptedTermsVersion === LEGAL_TERMS_VERSION) return true;
  // Local fallback (useful for demo mode or brief offline/sync window)
  const local = readLocalTermsConsent(profile.uid);
  return local?.version === LEGAL_TERMS_VERSION;
}

export function getAcceptedTermsTimestamp(profile: UserProfile | null): number | null {
  if (!profile) return null;
  if (profile.acceptedTermsVersion === LEGAL_TERMS_VERSION && profile.acceptedTermsAt) {
    return profile.acceptedTermsAt;
  }
  const local = readLocalTermsConsent(profile.uid);
  if (local?.version === LEGAL_TERMS_VERSION) return local.acceptedAt;
  return null;
}

/** Open the consent dialog in preview mode (e.g. from Settings on localhost/web) */
export function openTermsConsentPreview(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_TERMS_PREVIEW_EVENT));
}

/** Open the read-only Terms & Privacy viewer modal from anywhere */
export function openTermsViewer(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_TERMS_VIEW_EVENT));
}
