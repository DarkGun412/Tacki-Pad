import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Crop,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  ImagePlus,
  KeyRound,
  Keyboard,
  LayoutGrid,
  Link2,
  Lock,
  MessageSquarePlus,
  Palette,
  Play,
  Save,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  isGunSuperAdmin,
  resolveCleanMemberHandle,
  sanitizeLegacyBio,
} from '../../services/authService';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../../services/passwordService';
import { openWelcomeOnboardingPreview } from '../../services/welcomeOnboarding';
import { SettingsSubSection } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Input, Textarea } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { openUserProfile } from '../profile/UserProfileModal';
import { ImageCropModal, ImageCropMode } from '../profile/ImageCropModal';
import { WorkspaceInviteContent } from '../layout/WorkspaceInviteModal';
import { WhatsNewView } from './WhatsNewView';
import { FeedbackView } from './FeedbackView';
import { TermsPolicyContent } from '../legal/TermsPrivacyModal';
import {
  getAcceptedTermsTimestamp,
  LEGAL_TERMS_UPDATED_LABEL,
  LEGAL_TERMS_VERSION,
  openTermsConsentPreview,
} from '../../config/legalTerms';
import { formatFullDateTime } from '../../utils/format';

const StorageResourcesView = lazy(() =>
  import('./StorageResourcesView').then((m) => ({
    default: m.StorageResourcesView,
  }))
);

export const SETTINGS_SUB_ITEMS: Array<{
  id: SettingsSubSection;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
  ownerOnly?: boolean;
  superAdminOnly?: boolean;
}> = [
  {
    id: 'profile',
    label: 'โปรไฟล์ของฉัน',
    shortDesc: 'รูปโปรไฟล์ ปกหลัง และประวัติย่อ',
    icon: User,
  },
  {
    id: 'security',
    label: 'รหัสผ่าน และความปลอดภัย',
    shortDesc: 'เปลี่ยนรหัสผ่านและดูแลบัญชี',
    icon: ShieldCheck,
  },
  {
    id: 'invite-links',
    label: 'ลิงก์เชิญเพื่อน',
    shortDesc: 'จัดการลิงก์เชิญเข้าพื้นที่ทำงานและรหัส PIN',
    icon: Link2,
    ownerOnly: true,
  },
  {
    id: 'storage',
    label: 'พื้นที่จัดเก็บ',
    shortDesc: 'ตรวจสอบข้อมูลที่ใช้ โควต้าสูงสุด และจัดการทรัพยากร',
    icon: HardDrive,
    superAdminOnly: true,
  },
  {
    id: 'updates',
    label: 'การอัปเดตของเว็บ',
    shortDesc: 'ฟีเจอร์ใหม่และการปรับปรุงล่าสุด',
    icon: Sparkles,
  },
  {
    id: 'feedback',
    label: 'ส่งความคิดเห็นในการพัฒนา',
    shortDesc: 'เสนอไอเดียหรือแจ้งปัญหาการใช้งาน',
    icon: MessageSquarePlus,
  },
  {
    id: 'guide',
    label: 'คู่มือเบื้องต้น',
    shortDesc: 'วิธีใช้งานหลักและคีย์ลัด',
    icon: BookOpen,
  },
  {
    id: 'legal',
    label: 'ข้อกำหนดและข้อตกลง',
    shortDesc: 'นโยบายความเป็นส่วนตัวและการเข้าถึงข้อมูล',
    icon: FileText,
  },
];

const VALID_SUBS = new Set<SettingsSubSection>([
  'profile',
  'security',
  'invite-links',
  'storage',
  'updates',
  'feedback',
  'guide',
  'legal',
  'delete-account',
]);

const DELETE_CONFIRM_PHRASE = 'ลบบัญชี';

const QUICK_GUIDE_CARDS: Array<{
  title: string;
  desc: string;
  tips: string[];
  icon: React.FC<{ className?: string }>;
  iconClass: string;
}> = [
  {
    title: 'สร้างกระดาน โฟลเดอร์ และ 5 มุมมอง',
    desc: 'จัดระเบียบงานและไอเดียได้หลากหลายสไตล์ รวมถึงวาดรูปบนกระดานได้ทันที',
    tips: [
      'กด "สร้างกระดานใหม่" หรือเลือกจากแม่แบบยอดนิยมในหน้าแรก',
      'สลับมุมมองได้ 5 แบบ: แมสนารี, คอลัมน์, กระดานวาดรูป, ป้ายขั้นตอน และปฏิทิน',
      'ลากกระดานไปวางในโฟลเดอร์ หรือติดแท็กเพื่อกรองค้นหาได้ทันที',
    ],
    icon: LayoutGrid,
    iconClass:
      'bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] ring-1 ring-inset ring-[#5B6799]/20 dark:ring-[#96A2D4]/25',
  },
  {
    title: 'โพสต์โน็ต รูปภาพ โค้ด และไฟล์แนบ',
    desc: 'แชร์เนื้อหาได้ครบทั้งข้อความ ภาพ วิดีโอ ลิงก์ และบล็อกโค้ด',
    tips: [
      'คลิกปุ่ม "+ เพิ่มการ์ด" หรือปุ่มสร้างโพสต์ในกระดานเพื่อโพสต์เนื้อหาใหม่',
      'เปลี่ยนสีพื้นหลังการ์ดได้ 12 โทนสีจากไอคอนจานสีบนมุมขวาของการ์ด',
      'คลิกที่การ์ดเพื่อเปิดอ่านแบบเต็มจอ พร้อมลูกศรซ้าย-ขวาเลื่อนดูโพสต์ถัดไป',
    ],
    icon: StickyNote,
    iconClass:
      'bg-[#A67C37]/12 dark:bg-[#D4B06A]/14 text-[#8C6526] dark:text-[#DFC178] ring-1 ring-inset ring-[#A67C37]/20 dark:ring-[#D4B06A]/25',
  },
  {
    title: 'แชร์บอร์ดและทำงานแบบเรียลไทม์',
    desc: 'เชิญเพื่อนหรือสมาชิกเข้ามาร่วมโพสต์ แสดงความรู้สึก และคอมเมนต์พร้อมกัน',
    tips: [
      'กด "แชร์บอร์ด" เพื่อตั้งความเป็นส่วนตัว: ส่วนตัว, เฉพาะลิงก์ หรือสาธารณะ',
      'กำหนดสิทธิ์สมาชิกได้ทั้ง ดูอย่างเดียว, โพสต์ได้ หรือแก้ไขร่วมกัน',
      'ดูรูปโปรไฟล์ของสมาชิกที่กำลังเปิดกระดานอยู่พร้อมกันแบบเรียลไทม์ที่แถบบน',
    ],
    icon: Users,
    iconClass:
      'bg-[#4D7A61]/12 dark:bg-[#84B399]/14 text-[#3A634C] dark:text-[#96C2A9] ring-1 ring-inset ring-[#4D7A61]/20 dark:ring-[#84B399]/25',
  },
  {
    title: 'กรอบโปรไฟล์ ปกหลัง และระบบเพื่อน',
    desc: 'ทำความรู้จักสมาชิกในพื้นที่ทำงานและจัดการรายชื่อเพื่อนได้ง่ายๆ',
    tips: [
      'คลิกที่รูปโปรไฟล์หรือชื่อของสมาชิกคนไหนก็ได้เพื่อเปิดกรอบโปรไฟล์และกดเพิ่มเพื่อน',
      'ตอบรับหรือปฏิเสธคำขอเป็นเพื่อนได้โดยตรงจากเมนูการแจ้งเตือนมุมบนขวา',
      'ดูรายชื่อเพื่อนทั้งหมดของคุณได้ในหน้า "กระดานที่แชร์"',
    ],
    icon: UserPlus,
    iconClass:
      'bg-[#825B8C]/12 dark:bg-[#BA94C4]/14 text-[#6B4875] dark:text-[#CFAED8] ring-1 ring-inset ring-[#825B8C]/20 dark:ring-[#BA94C4]/25',
  },
  {
    title: 'ตกแต่งพื้นหลังกระดานและธีมมืด / สว่าง',
    desc: 'ปรับบรรยากาศการทำงานให้สบายตาและเข้ากับสไตล์ของแต่ละกระดาน',
    tips: [
      'กดปุ่มฟันเฟือง "ตั้งค่าบอร์ด" เพื่อเลือกสี ลวดลาย หรืออัปโหลดภาพพื้นหลังเอง',
      'สลับธีมมืด-สว่างได้ตลอดเวลาจากไอคอนพระอาทิตย์ / พระจันทร์',
      'ปรับขนาดตัวอักษร ลดการเคลื่อนไหว หรือเพิ่มคอนทราสต์ได้ที่ปุ่มการเข้าถึงในเมนูบัญชี',
    ],
    icon: Palette,
    iconClass:
      'bg-[#4F6D8F]/12 dark:bg-[#8AA8CA]/14 text-[#3C5878] dark:text-[#A5C0DE] ring-1 ring-inset ring-[#4F6D8F]/20 dark:ring-[#8AA8CA]/25',
  },
  {
    title: 'คีย์ลัดและทิปส์ใช้งานรวดเร็ว',
    desc: 'ประหยัดเวลาด้วยปุ่มลัดและการจัดการแบบลากวาง',
    tips: [
      'กด Esc เพื่อปิดกรอบโปรไฟล์ หน้าต่างดูโพสต์ หรือช่องค้นหาอย่างรวดเร็ว',
      'กดปุ่มลูกศร ← / → เพื่อเลื่อนดูโพสต์ก่อนหน้าและถัดไปขณะเปิดดูโพสต์',
      'คลิกขวาที่การ์ดกระดานหรือโฟลเดอร์เพื่อเปิดเมนูลัดสำหรับย้าย ทำซ้ำ หรือลบ',
    ],
    icon: Keyboard,
    iconClass:
      'bg-[#9E604A]/12 dark:bg-[#CF937D]/14 text-[#824B38] dark:text-[#DFAC99] ring-1 ring-inset ring-[#9E604A]/20 dark:ring-[#CF937D]/25',
  },
];

interface SettingsHubViewProps {
  defaultSub?: SettingsSubSection;
}

export const SettingsHubView: React.FC<SettingsHubViewProps> = ({
  defaultSub = 'profile',
}) => {
  const {
    profile,
    firebaseUser,
    isClassmateSession,
    updateProfileInfo,
    changePassword,
    deleteAccount,
  } = useAuth();
  const { showToast } = useToast();
  const ws = useWorkspace();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);

  const visibleSubItems = SETTINGS_SUB_ITEMS.filter(
    (item) =>
      (!item.ownerOnly || !isClassmateSession) &&
      (!item.superAdminOnly || isSuperAdmin)
  );

  const rawSub = searchParams.get('sub') as SettingsSubSection | null;
  const resolvedSub: SettingsSubSection =
    rawSub && VALID_SUBS.has(rawSub) ? rawSub : defaultSub;
  const activeSub: SettingsSubSection =
    (resolvedSub === 'invite-links' && isClassmateSession) ||
    (resolvedSub === 'storage' && !isSuperAdmin)
      ? 'profile'
      : resolvedSub;

  const selectSub = (next: SettingsSubSection) => {
    setSearchParams({ tab: 'settings', sub: next }, { replace: true });
  };

  // Profile editing state
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(sanitizeLegacyBio(profile?.bio));
  const [photoFile, setPhotoFile] = useState<File | undefined>(undefined);
  const [rawPhotoFile, setRawPhotoFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(profile?.photoURL || '');
  const [coverFile, setCoverFile] = useState<File | undefined>(undefined);
  const [rawCoverFile, setRawCoverFile] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState(profile?.coverURL || '');
  const [cropState, setCropState] = useState<{ mode: ImageCropMode; file: File } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  // Delete account modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePw, setShowDeletePw] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName || '');
    setBio(sanitizeLegacyBio(profile?.bio));
  }, [profile?.displayName, profile?.bio]);

  useEffect(() => {
    if (!photoFile && !removePhoto) {
      setPreviewUrl(profile?.photoURL || '');
    }
  }, [profile?.photoURL, photoFile, removePhoto]);

  useEffect(() => {
    if (!coverFile && !removeCover) {
      setCoverPreviewUrl(profile?.coverURL || '');
    }
  }, [profile?.coverURL, coverFile, removeCover]);

  useEffect(() => {
    if (!previewUrl || !previewUrl.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!coverPreviewUrl || !coverPreviewUrl.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(coverPreviewUrl);
  }, [coverPreviewUrl]);

  const validateImageFile = (file: File): boolean => {
    if (!file.type.startsWith('image/')) {
      showToast({
        type: 'warning',
        title: 'กรุณาเลือกไฟล์รูปภาพเท่านั้น (PNG, JPG หรือ WebP)',
      });
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast({
        type: 'warning',
        title: 'ไฟล์รูปภาพใหญ่เกิน 10MB กรุณาเลือกไฟล์ที่เล็กลง',
      });
      return false;
    }
    return true;
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !validateImageFile(file)) return;
    setCropState({ mode: 'avatar', file });
  };

  const handleRemovePhoto = () => {
    setPhotoFile(undefined);
    setRawPhotoFile(null);
    setRemovePhoto(true);
    setPreviewUrl('');
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !validateImageFile(file)) return;
    setCropState({ mode: 'cover', file });
  };

  const handleRemoveCover = () => {
    setCoverFile(undefined);
    setRawCoverFile(null);
    setRemoveCover(true);
    setCoverPreviewUrl('');
  };

  const handleCropConfirm = (croppedFile: File) => {
    if (!cropState) return;
    if (cropState.mode === 'avatar') {
      setRemovePhoto(false);
      setRawPhotoFile(cropState.file);
      setPhotoFile(croppedFile);
      setPreviewUrl(URL.createObjectURL(croppedFile));
    } else {
      setRemoveCover(false);
      setRawCoverFile(cropState.file);
      setCoverFile(croppedFile);
      setCoverPreviewUrl(URL.createObjectURL(croppedFile));
    }
    setCropState(null);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      showToast({ type: 'warning', title: 'กรุณากรอกชื่อที่ต้องการแสดง' });
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfileInfo({
        displayName,
        bio,
        photoFile,
        removePhoto,
        coverFile,
        removeCover,
      });
      setPhotoFile(undefined);
      setRawPhotoFile(null);
      setRemovePhoto(false);
      setCoverFile(undefined);
      setRawCoverFile(null);
      setRemoveCover(false);
      showToast({ type: 'success', title: 'อัปเดตข้อมูลโปรไฟล์สำเร็จ!' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'อัปเดตโปรไฟล์ไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setSavingPw(true);
    try {
      const res = await changePassword(currentPassword, newPassword, confirmPassword);
      if (!res.ok) {
        setPwError(res.error || 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast({
        type: 'success',
        title: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว!',
        description: 'ครั้งถัดไปกรุณาใช้รหัสผ่านใหม่ในการเข้าสู่ระบบ',
      });
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setSavingPw(false);
    }
  };

  const openDeleteWarningModal = () => {
    setDeletePassword('');
    setShowDeletePw(false);
    setDeleteConfirmText('');
    setDeleteError('');
    setDeleteModalOpen(true);
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deletingAccount) return;
    setDeleteError('');
    if (deleteConfirmText.trim() !== DELETE_CONFIRM_PHRASE) {
      setDeleteError(`กรุณาพิมพ์คำว่า "${DELETE_CONFIRM_PHRASE}" ให้ถูกต้องเพื่อยืนยัน`);
      return;
    }
    setDeletingAccount(true);
    try {
      const res = await deleteAccount(deletePassword);
      if (!res.ok) {
        setDeleteError(res.error || 'ไม่สามารถลบบัญชีได้ กรุณาลองใหม่อีกครั้ง');
        return;
      }
      setDeleteModalOpen(false);
      showToast({
        type: 'info',
        title: 'ลบบัญชีออกจากระบบเรียบร้อยแล้ว',
        description: 'ข้อมูลบัญชีและกระดานส่วนตัวของคุณถูกลบออกอย่างถาวรแล้ว',
      });
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'ไม่สามารถลบบัญชีได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const isDemoAccount = Boolean(profile?.uid.startsWith('demo-'));
  const isOwnerAccount = profile?.role === 'owner';
  const canConfirmDelete =
    deleteConfirmText.trim() === DELETE_CONFIRM_PHRASE &&
    (isDemoAccount || deletePassword.trim().length > 0);

  const memberInfoValue = resolveCleanMemberHandle(profile);
  const isRealEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberInfoValue);
  const memberInfoLabel = isRealEmail
    ? 'อีเมล'
    : memberInfoValue.startsWith('@')
    ? 'ชื่อเล่นเข้าสู่ระบบ'
    : 'ข้อมูลสมาชิก';

  const newPwTrimmed = newPassword.trim();
  const hasValidLength =
    newPwTrimmed.length >= PASSWORD_MIN_LENGTH &&
    newPwTrimmed.length <= PASSWORD_MAX_LENGTH;
  const hasNoSpaces = newPwTrimmed.length > 0 && !/\s/.test(newPwTrimmed);
  const isConfirmMatch = Boolean(confirmPassword) && newPwTrimmed === confirmPassword.trim();

  return (
    <div className="grid grid-cols-1 md:grid-cols-[196px_minmax(0,1fr)] lg:grid-cols-[224px_minmax(0,1fr)] xl:grid-cols-[248px_minmax(0,1fr)] gap-4 lg:gap-6 items-start section-enter">
      {/* Left Settings Sub-Menu (Sticky Vertical Card on Desktop & Tablets >= 768px, Scrollable Pill Bar on Phones) */}
      <nav
        aria-label="เมนูย่อยการตั้งค่า"
        className="md:sticky md:top-16 xl:top-20"
      >
        {/* Mobile horizontal tabs */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {visibleSubItems.map((item) => {
            const Icon = item.icon;
            const active = activeSub === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSub(item.id)}
                className={`shrink-0 inline-flex items-center gap-2 h-9 px-3.5 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-soft'
                    : 'bg-surface border border-line text-muted hover:text-ink hover:bg-elevated'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'updates' && ws.hasUnreadUpdates && (
                  <span className="w-2 h-2 rounded-full bg-current opacity-85" />
                )}
                {item.id === 'feedback' && ws.openFeedbackCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-black/10 dark:bg-white/15 tabular-nums leading-none">
                    {ws.openFeedbackCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => selectSub('delete-account')}
            className={`shrink-0 inline-flex items-center gap-2 h-9 px-3.5 rounded-xl text-xs font-semibold transition-all ${
              activeSub === 'delete-account'
                ? 'bg-[#A35757] text-white dark:bg-[#D48A8A] dark:text-neutral-950 shadow-soft'
                : 'bg-surface border border-[#A35757]/30 dark:border-[#D48A8A]/30 text-[#A35757] dark:text-[#D48A8A] hover:bg-[#A35757]/10 dark:hover:bg-[#D48A8A]/12'
            }`}
          >
            <UserX className="w-3.5 h-3.5 shrink-0" />
            <span>ลบบัญชี</span>
          </button>
        </div>

        {/* Desktop & Tablet vertical submenu card */}
        <div className="hidden md:block p-2 rounded-2xl card-3d-static space-y-1">
          {visibleSubItems.map((item) => {
            const Icon = item.icon;
            const active = activeSub === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSub(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all ${
                  active
                    ? 'bg-elevated text-ink font-semibold shadow-[inset_0_0_0_1px_rgba(0,0,0,0.05)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]'
                    : 'text-ink/80 hover:bg-elevated/60 hover:text-ink font-medium'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active ? 'text-ink' : 'text-muted group-hover:text-ink'
                  }`}
                />
                <span className="flex-1 text-sm truncate">{item.label}</span>
                {item.id === 'updates' && ws.hasUnreadUpdates && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 leading-none shrink-0">
                    ใหม่
                  </span>
                )}
                {item.id === 'feedback' && ws.openFeedbackCount > 0 && (
                  <span className="min-w-[20px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-surface border border-line/70 text-muted tabular-nums shrink-0">
                    {ws.openFeedbackCount}
                  </span>
                )}
              </button>
            );
          })}

          <div className="my-1.5 mx-2 h-px bg-line/60" />

          <button
            type="button"
            onClick={() => selectSub('delete-account')}
            aria-current={activeSub === 'delete-account' ? 'page' : undefined}
            className={`group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all ${
              activeSub === 'delete-account'
                ? 'bg-[#A35757]/12 dark:bg-[#D48A8A]/14 text-[#8E4343] dark:text-[#E2A1A1] font-semibold shadow-[inset_0_0_0_1px_rgba(163,87,87,0.22)] dark:shadow-[inset_0_0_0_1px_rgba(212,138,138,0.24)]'
                : 'text-[#A35757] dark:text-[#D48A8A] hover:bg-[#A35757]/10 dark:hover:bg-[#D48A8A]/10 font-medium'
            }`}
          >
            <UserX className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-sm truncate">ลบบัญชี</span>
          </button>
        </div>
      </nav>

      {/* Right Content Panel */}
      <div key={activeSub} className="min-w-0 tab-enter">
        {/* 1. โปรไฟล์ของฉัน */}
        {activeSub === 'profile' && (
          <form
            onSubmit={handleProfileSubmit}
            className="max-w-3xl p-5 sm:p-6 rounded-3xl card-3d-static space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line/60">
              <div>
                <h2 className="text-base sm:text-lg font-display font-bold text-ink">
                  โปรไฟล์ของฉัน
                </h2>
                <p className="text-xs sm:text-sm text-muted mt-0.5">
                  ปรับแต่งรูปโปรไฟล์ รูปปกหลัง ชื่อที่แสดง และประวัติย่อของคุณ
                </p>
              </div>
              {profile && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<Eye className="w-3.5 h-3.5" />}
                  onClick={(e) =>
                    openUserProfile({
                      userId: profile.uid,
                      displayName: displayName || profile.displayName,
                      photoURL: previewUrl,
                      coverURL: coverPreviewUrl,
                      anchorEl: e.currentTarget,
                    })
                  }
                  className="self-start sm:self-center shrink-0"
                >
                  ดูตัวอย่างการ์ดโปรไฟล์
                </Button>
              )}
            </div>

            {/* Live Cover Banner + Overlapping Avatar Preview */}
            <div className="rounded-2xl border border-line/70 bg-surface/70 dark:bg-[#222222] overflow-hidden">
              <div className="relative h-28 sm:h-32 bg-elevated/80 dark:bg-[#161616] overflow-hidden">
                {coverPreviewUrl ? (
                  <>
                    <img
                      src={coverPreviewUrl}
                      alt="ตัวอย่างรูปปกหลังโปรไฟล์"
                      className="w-full h-full object-cover object-center"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/30"
                    />
                  </>
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-dot-grid opacity-70 dark:opacity-45"
                  />
                )}

                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface/90 dark:bg-[#262626]/90 backdrop-blur-md border border-black/10 dark:border-white/15 text-xs font-medium text-ink hover:bg-surface dark:hover:bg-[#303030] shadow-sm transition-colors">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{coverPreviewUrl ? 'เปลี่ยนปกหลัง' : 'ตั้งรูปปกหลัง'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCoverChange}
                    />
                  </label>
                  {rawCoverFile && (
                    <button
                      type="button"
                      onClick={() => setCropState({ mode: 'cover', file: rawCoverFile })}
                      title="ปรับตำแหน่งรูปปกหลัง"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface/90 dark:bg-[#262626]/90 backdrop-blur-md border border-black/10 dark:border-white/15 text-xs font-medium text-ink hover:bg-surface dark:hover:bg-[#303030] shadow-sm transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">ปรับตำแหน่ง</span>
                    </button>
                  )}
                  {coverPreviewUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveCover}
                      title="ลบรูปปกหลัง"
                      aria-label="ลบรูปปกหลัง"
                      className="w-8 h-8 rounded-xl bg-surface/90 dark:bg-[#262626]/90 backdrop-blur-md border border-black/10 dark:border-white/15 text-muted hover:text-rose-500 flex items-center justify-center shadow-sm transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="px-4 sm:px-5 pb-4 flex flex-wrap items-end justify-between gap-3">
                <div className="-mt-8 relative z-10 rounded-full p-1 bg-surface dark:bg-[#222222] ring-1 ring-line/70 shadow-soft shrink-0">
                  <Avatar
                    name={displayName || profile?.displayName || 'U'}
                    src={previewUrl}
                    size="xl"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl btn-3d btn-3d-light text-xs font-medium text-ink">
                    <Upload className="w-3.5 h-3.5" />
                    <span>เปลี่ยนรูปโปรไฟล์</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePhotoChange}
                    />
                  </label>
                  {rawPhotoFile && (
                    <button
                      type="button"
                      onClick={() => setCropState({ mode: 'avatar', file: rawPhotoFile })}
                      title="ปรับตำแหน่งรูปโปรไฟล์"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line bg-surface text-xs font-medium text-ink hover:bg-elevated transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span>ปรับตำแหน่ง</span>
                    </button>
                  )}
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line text-xs font-medium text-muted hover:text-rose-500 hover:border-rose-500/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบรูป</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="ชื่อที่แสดง"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
              <Input
                label={memberInfoLabel}
                value={memberInfoValue}
                disabled
                className="opacity-70 cursor-not-allowed"
              />
            </div>

            <Textarea
              label="ประวัติย่อ (Bio)"
              placeholder="แนะนำตัวสั้นๆ หรือบอกเกี่ยวกับสิ่งที่คุณกำลังทำงานอยู่..."
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-line/60">
              <p className="text-[11px] text-muted">
                รองรับไฟล์ PNG, JPG หรือ WebP (ปรับขนาดและบีบอัดให้อัตโนมัติเมื่อบันทึก)
              </p>
              <Button
                type="submit"
                loading={savingProfile}
                icon={<Save className="w-4 h-4" />}
                className="self-end sm:self-auto"
              >
                บันทึกโปรไฟล์
              </Button>
            </div>
          </form>
        )}

        {/* 2. รหัสผ่าน และความปลอดภัย */}
        {activeSub === 'security' && (
          <div className="max-w-2xl space-y-5">
            <form
              onSubmit={handlePasswordSubmit}
              className="p-5 sm:p-6 rounded-3xl card-3d-static space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line/60">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] ring-1 ring-inset ring-[#5B6799]/20 dark:ring-[#96A2D4]/25 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-display font-bold text-ink">
                      เปลี่ยนรหัสผ่าน
                    </h2>
                    <p className="text-xs text-muted">
                      กรอกรหัสผ่านปัจจุบันและตั้งรหัสผ่านใหม่ที่ต้องการ
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-elevated border border-line/70 text-muted">
                  {PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} ตัวอักษร
                </span>
              </div>

              {pwError && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400 animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pwError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="hub-current-pw"
                  className="block text-xs font-medium text-ink mb-1.5"
                >
                  รหัสผ่านปัจจุบัน
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="hub-current-pw"
                    type={showCurrentPw ? 'text' : 'password'}
                    maxLength={PASSWORD_MAX_LENGTH}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (pwError) setPwError('');
                    }}
                    placeholder="กรอกรหัสผ่านปัจจุบัน"
                    autoComplete="current-password"
                    required
                    className="w-full h-10 pl-10 pr-10 rounded-xl field-3d text-sm text-ink placeholder:text-muted/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    aria-label={showCurrentPw ? 'ซ่อนรหัสผ่านปัจจุบัน' : 'แสดงรหัสผ่านปัจจุบัน'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-muted hover:text-ink hover:bg-elevated/80 flex items-center justify-center transition-colors"
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="hub-new-pw"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    รหัสผ่านใหม่
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="hub-new-pw"
                      type={showNewPw ? 'text' : 'password'}
                      maxLength={PASSWORD_MAX_LENGTH}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (pwError) setPwError('');
                      }}
                      placeholder={`อย่างน้อย ${PASSWORD_MIN_LENGTH} ตัวอักษร`}
                      autoComplete="new-password"
                      required
                      className="w-full h-10 pl-10 pr-10 rounded-xl field-3d text-sm text-ink placeholder:text-muted/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      aria-label={showNewPw ? 'ซ่อนรหัสผ่านใหม่' : 'แสดงรหัสผ่านใหม่'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-muted hover:text-ink hover:bg-elevated/80 flex items-center justify-center transition-colors"
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="hub-confirm-pw"
                    className="block text-xs font-medium text-ink mb-1.5"
                  >
                    ยืนยันรหัสผ่านใหม่
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="hub-confirm-pw"
                      type={showConfirmPw ? 'text' : 'password'}
                      maxLength={PASSWORD_MAX_LENGTH}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (pwError) setPwError('');
                      }}
                      placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                      autoComplete="new-password"
                      required
                      className="w-full h-10 pl-10 pr-10 rounded-xl field-3d text-sm text-ink placeholder:text-muted/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? 'ซ่อนยืนยันรหัสผ่าน' : 'แสดงยืนยันรหัสผ่าน'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-muted hover:text-ink hover:bg-elevated/80 flex items-center justify-center transition-colors"
                    >
                      {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Validation checklist */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    hasValidLength
                      ? 'bg-[#4D7A61]/12 dark:bg-[#84B399]/15 text-[#3A634C] dark:text-[#96C2A9] border-[#4D7A61]/25 dark:border-[#84B399]/25'
                      : 'bg-elevated/70 text-muted border-line/70'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  ความยาว {PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} ตัวอักษร
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    hasNoSpaces
                      ? 'bg-[#4D7A61]/12 dark:bg-[#84B399]/15 text-[#3A634C] dark:text-[#96C2A9] border-[#4D7A61]/25 dark:border-[#84B399]/25'
                      : 'bg-elevated/70 text-muted border-line/70'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  ไม่มีช่องว่าง
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    isConfirmMatch
                      ? 'bg-[#4D7A61]/12 dark:bg-[#84B399]/15 text-[#3A634C] dark:text-[#96C2A9] border-[#4D7A61]/25 dark:border-[#84B399]/25'
                      : 'bg-elevated/70 text-muted border-line/70'
                  }`}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  รหัสผ่านใหม่ตรงกัน
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-line/60">
                <p className="text-[11px] text-muted">
                  ครั้งถัดไปกรุณาใช้รหัสผ่านใหม่ในการเข้าสู่ระบบ
                </p>
                <Button
                  type="submit"
                  loading={savingPw}
                  disabled={!currentPassword || !hasValidLength || !hasNoSpaces || !isConfirmMatch}
                  icon={<KeyRound className="w-4 h-4" />}
                  className="self-end sm:self-auto"
                >
                  บันทึกรหัสผ่านใหม่
                </Button>
              </div>
            </form>

            {/* Account Security Summary Card */}
            <div className="p-4 sm:p-5 rounded-2xl card-3d-static flex items-start gap-3.5">
              <span className="w-9 h-9 rounded-xl bg-[#4D7A61]/12 dark:bg-[#84B399]/14 text-[#3A634C] dark:text-[#96C2A9] ring-1 ring-inset ring-[#4D7A61]/20 dark:ring-[#84B399]/25 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-display font-bold text-ink">
                  ข้อมูลความปลอดภัยของบัญชี
                </p>
                <p className="text-xs text-muted leading-relaxed">
                  บัญชีของคุณ ({memberInfoValue || profile?.displayName}) ได้รับการปกป้องด้วยการเข้ารหัสรหัสผ่านแบบ Salted SHA-256 และข้อมูลกระดานทั้งหมดจะถูกเก็บเชื่อมกับบัญชีเดิมเสมอแม้เปลี่ยนรหัสผ่านหรือชื่อที่แสดง
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 2.5 ลิงก์เชิญเพื่อน (เฉพาะเจ้าของพื้นที่ทำงาน) */}
        {activeSub === 'invite-links' && !isClassmateSession && (
          <div className="max-w-3xl p-5 sm:p-6 rounded-3xl card-3d-static space-y-5">
            <div className="pb-4 border-b border-line/60">
              <h2 className="text-base sm:text-lg font-display font-bold text-ink">
                จัดการลิงก์เชิญเพื่อน
              </h2>
              <p className="text-xs sm:text-sm text-muted mt-0.5">
                แชร์ลิงก์หลักให้เพื่อนในสาขา หรือสร้างลิงก์ลงทะเบียนเฉพาะใช้ครั้งเดียวพร้อมรหัส PIN 4 หลักสำหรับคนนอก
              </p>
            </div>
            <WorkspaceInviteContent active />
          </div>
        )}

        {/* 2.6 พื้นที่จัดเก็บ & ทรัพยากร (เฉพาะกันต์ / Super Admin) */}
        {activeSub === 'storage' && isSuperAdmin && (
          <Suspense
            fallback={
              <div className="max-w-5xl space-y-4 animate-pulse" aria-hidden="true">
                <div className="h-28 rounded-3xl card-3d-static" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="h-40 rounded-3xl card-3d-static" />
                  <div className="h-40 rounded-3xl card-3d-static" />
                </div>
              </div>
            }
          >
            <StorageResourcesView />
          </Suspense>
        )}

        {/* 3. การอัปเดตของเว็บ */}
        {activeSub === 'updates' && (
          <WhatsNewView onOpenFeedback={() => selectSub('feedback')} />
        )}

        {/* 4. ส่งความคิดเห็นในการพัฒนา */}
        {activeSub === 'feedback' && <FeedbackView />}

        {/* 5. คู่มือเบื้องต้น */}
        {activeSub === 'guide' && (
          <div className="space-y-5">
            {/* Hero banner with interactive tour launcher */}
            <div className="p-5 sm:p-6 rounded-3xl card-3d-static flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#5B6799] dark:text-[#96A2D4] ring-1 ring-inset ring-[#5B6799]/20 dark:ring-[#96A2D4]/25 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-display font-bold text-ink">
                    คู่มือการใช้งาน TackiPad เบื้องต้น
                  </h2>
                  <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
                    สรุปวิธีใช้งานหลักทั้งหมดตั้งแต่การสร้างกระดาน แชร์ทำงานร่วมกัน ระบบเพื่อน ไปจนถึงคีย์ลัดที่ใช้บ่อย
                  </p>
                </div>
              </div>

              <Button
                type="button"
                size="md"
                icon={<Play className="w-4 h-4" />}
                onClick={() => openWelcomeOnboardingPreview(profile)}
                className="shrink-0 self-start sm:self-center"
              >
                เปิดทัวร์แนะนำการใช้งาน
              </Button>
            </div>

            {/* 6 Quick-Start Guide Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {QUICK_GUIDE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="p-5 rounded-2xl card-3d-static space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-display font-bold text-ink leading-snug">
                          {card.title}
                        </h3>
                        <p className="text-xs text-muted mt-0.5 leading-relaxed">
                          {card.desc}
                        </p>
                      </div>
                    </div>

                    <ul className="space-y-1.5 pt-2 border-t border-line/60">
                      {card.tips.map((tip) => (
                        <li
                          key={tip}
                          className="flex items-start gap-2 text-xs text-ink/85 leading-relaxed"
                        >
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-muted/60 mt-1.5 shrink-0"
                          />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5.5 ข้อกำหนดและข้อตกลง */}
        {activeSub === 'legal' && (() => {
          const acceptedAt = getAcceptedTermsTimestamp(profile);
          return (
            <div className="max-w-3xl space-y-5">
              <div className="p-5 sm:p-6 rounded-3xl card-3d-static flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-display font-bold text-ink">
                      ข้อกำหนดและข้อตกลงการใช้งาน
                    </h2>
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">
                      อัปเดตล่าสุด {LEGAL_TERMS_UPDATED_LABEL} · เวอร์ชัน{' '}
                      <span className="font-code">{LEGAL_TERMS_VERSION}</span>
                    </p>
                    {acceptedAt && (
                      <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>ยินยอมแล้วเมื่อ {formatFullDateTime(acceptedAt)}</span>
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openTermsConsentPreview()}
                  icon={<Play className="w-3.5 h-3.5" />}
                  className="shrink-0 self-start sm:self-center"
                >
                  ดูตัวอย่างหน้าต่างกดยินยอม
                </Button>
              </div>

              <div className="p-5 sm:p-6 rounded-3xl card-3d-static">
                <TermsPolicyContent />
              </div>
            </div>
          );
        })()}

        {/* 6. ลบบัญชี */}
        {activeSub === 'delete-account' && (
          <div className="max-w-2xl space-y-5">
            <div className="p-5 sm:p-6 rounded-3xl card-3d-static space-y-5 border border-[#A35757]/20 dark:border-[#D48A8A]/20">
              <div className="flex items-start gap-3.5 pb-4 border-b border-line/60">
                <span className="w-10 h-10 rounded-2xl bg-[#A35757]/12 dark:bg-[#D48A8A]/15 text-[#A35757] dark:text-[#D48A8A] ring-1 ring-inset ring-[#A35757]/25 dark:ring-[#D48A8A]/25 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-display font-bold text-ink">
                    ลบบัญชีถาวร
                  </h2>
                  <p className="text-xs sm:text-sm text-muted mt-0.5 leading-relaxed">
                    เมื่อลบบัญชีแล้ว ข้อมูลทั้งหมดที่เชื่อมกับบัญชีนี้จะถูกลบออกจากระบบอย่างถาวรและไม่สามารถกู้คืนได้
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/60 space-y-2.5">
                <p className="text-xs font-semibold text-ink">
                  สิ่งที่จะถูกลบออกอย่างถาวรเมื่อยืนยัน:
                </p>
                <ul className="space-y-1.5 text-xs text-ink/85 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A35757] dark:bg-[#D48A8A] mt-1.5 shrink-0" />
                    <span>ข้อมูลโปรไฟล์ รูปโปรไฟล์ รูปปกหลัง และประวัติย่อของคุณ</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A35757] dark:bg-[#D48A8A] mt-1.5 shrink-0" />
                    <span>กระดาน โฟลเดอร์ และโพสต์ในกระดานที่คุณเป็นเจ้าของทั้งหมด</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A35757] dark:bg-[#D48A8A] mt-1.5 shrink-0" />
                    <span>รายชื่อเพื่อน คำขอเป็นเพื่อน รายการโปรด และการแจ้งเตือนทั้งหมด</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A35757] dark:bg-[#D48A8A] mt-1.5 shrink-0" />
                    <span>สิทธิ์ในการเข้าสู่ระบบด้วยบัญชีนี้ ({memberInfoValue || profile?.displayName})</span>
                  </li>
                </ul>
              </div>

              {isOwnerAccount ? (
                <div className="p-4 rounded-2xl bg-[#A67C37]/10 dark:bg-[#D4B06A]/12 border border-[#A67C37]/25 dark:border-[#D4B06A]/25 flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#8C6526] dark:text-[#D4B06A] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-xs">
                    <p className="font-semibold text-ink">
                      บัญชีเจ้าของพื้นที่ทำงานได้รับการป้องกันการลบ
                    </p>
                    <p className="text-muted leading-relaxed">
                      เพื่อป้องกันไม่ให้พื้นที่ทำงานขาดผู้ดูแลระบบหลัก บัญชีเจ้าของพื้นที่ทำงานจึงไม่สามารถลบตัวเองออกได้
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-line/60">
                  <p className="text-[11px] text-muted">
                    ระบบจะแสดงหน้าต่างคำเตือนและให้ยืนยันรหัสผ่านอีกครั้งก่อนลบบัญชี
                  </p>
                  <Button
                    type="button"
                    variant="danger"
                    icon={<UserX className="w-4 h-4" />}
                    onClick={openDeleteWarningModal}
                    className="self-start sm:self-auto shrink-0"
                  >
                    ลบบัญชีของฉัน
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Warning Confirmation Modal before Permanent Account Deletion */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => {
          if (!deletingAccount) setDeleteModalOpen(false);
        }}
        size="md"
        title="คำเตือน: ยืนยันการลบบัญชีถาวร"
        subtitle="โปรดตรวจสอบให้แน่ใจก่อนดำเนินการ ข้อมูลที่ลบไปแล้วไม่สามารถกู้คืนได้"
      >
        <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-400">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-semibold">
                การลบบัญชีนี้ไม่สามารถย้อนกลับได้!
              </p>
              <p>
                โปรไฟล์ กระดานส่วนตัว โฟลเดอร์ รายชื่อเพื่อน และการเข้าสู่ระบบของ{' '}
                <strong className="font-semibold">{profile?.displayName}</strong>{' '}
                จะถูกลบออกจากระบบอย่างถาวรทันที
              </p>
            </div>
          </div>

          {deleteError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400 animate-fade-in"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{deleteError}</span>
            </div>
          )}

          {!isDemoAccount && (
            <div>
              <label
                htmlFor="delete-account-pw"
                className="block text-xs font-medium text-ink mb-1.5"
              >
                กรอกรหัสผ่านปัจจุบันเพื่อยืนยันตัวตน
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="delete-account-pw"
                  type={showDeletePw ? 'text' : 'password'}
                  maxLength={PASSWORD_MAX_LENGTH}
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    if (deleteError) setDeleteError('');
                  }}
                  placeholder="กรอกรหัสผ่านปัจจุบันของคุณ"
                  autoComplete="current-password"
                  required
                  className="w-full h-10 pl-10 pr-10 rounded-xl field-3d text-sm text-ink placeholder:text-muted/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowDeletePw((v) => !v)}
                  aria-label={showDeletePw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-muted hover:text-ink hover:bg-elevated/80 flex items-center justify-center transition-colors"
                >
                  {showDeletePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="delete-account-confirm"
              className="block text-xs font-medium text-ink mb-1.5"
            >
              พิมพ์คำว่า{' '}
              <span className="px-1.5 py-0.5 rounded bg-elevated border border-line font-semibold text-rose-600 dark:text-rose-400">
                {DELETE_CONFIRM_PHRASE}
              </span>{' '}
              เพื่อยืนยัน
            </label>
            <input
              id="delete-account-confirm"
              type="text"
              value={deleteConfirmText}
              onChange={(e) => {
                setDeleteConfirmText(e.target.value);
                if (deleteError) setDeleteError('');
              }}
              placeholder={DELETE_CONFIRM_PHRASE}
              autoComplete="off"
              required
              className="w-full h-10 px-3.5 rounded-xl field-3d text-sm text-ink placeholder:text-muted/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-line/60">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deletingAccount}
              onClick={() => setDeleteModalOpen(false)}
            >
              ยกเลิก
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="danger"
              loading={deletingAccount}
              disabled={!canConfirmDelete}
              icon={<Trash2 className="w-3.5 h-3.5" />}
            >
              ยืนยันลบบัญชีถาวร
            </Button>
          </div>
        </form>
      </Modal>

      {/* Interactive Image Crop & Reposition Modal (Avatar & Cover Banner) */}
      <ImageCropModal
        isOpen={Boolean(cropState)}
        file={cropState?.file ?? null}
        mode={cropState?.mode ?? 'avatar'}
        onCancel={() => setCropState(null)}
        onConfirm={handleCropConfirm}
      />
    </div>
  );
};
