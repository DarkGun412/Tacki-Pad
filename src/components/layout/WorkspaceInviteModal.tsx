import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  History,
  KeyRound,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Tooltip } from '../ui/Tooltip';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ALLOWED_CLASSMATES,
  maskStudentId,
} from '../../config/allowedClassmates';
import {
  buildInviteUrl,
  INVITE_EXPIRY_OPTIONS,
  InviteExpiryPreset,
  resetWorkspaceInviteLink,
  subscribeToWorkspaceInviteLink,
  toggleWorkspaceInviteActive,
  updateInviteExpiry,
  WorkspaceInviteLink,
} from '../../services/inviteLinkService';
import {
  buildExternalInviteShareText,
  createExternalInviteLink,
  deleteExternalInviteLink,
  ExternalInviteLink,
  ExternalMember,
  getExternalInviteStatus,
  getExternalMemberDisplayName,
  getExternalMemberPasscode,
  maskPasscode,
  removeExternalMemberPermanently,
  revokeExternalInviteLink,
  setExternalMemberRevoked,
  subscribeToExternalInvites,
  subscribeToExternalMembers,
  updateExternalMemberByOwner,
} from '../../services/externalInviteService';
import { formatFullDateTime, formatRelativeTime } from '../../utils/format';

interface WorkspaceInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const WorkspaceInviteContent: React.FC<{ active?: boolean }> = ({
  active = true,
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'core' | 'external'>('core');
  const [link, setLink] = useState<WorkspaceInviteLink | null>(null);
  const [externalInvites, setExternalInvites] = useState<ExternalInviteLink[]>([]);
  const [externalMembers, setExternalMembers] = useState<ExternalMember[]>([]);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showRoster, setShowRoster] = useState(false);
  const [showPastLinks, setShowPastLinks] = useState(false);

  // Create external one-time invite form state
  const [extNote, setExtNote] = useState('');
  const [extExpiry, setExtExpiry] = useState<InviteExpiryPreset>('24h');
  const [creatingExt, setCreatingExt] = useState(false);

  // Edit registered external member state
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editNickname, setEditNickname] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPasscode, setEditPasscode] = useState('');
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);
  const [revealedPasscodeIds, setRevealedPasscodeIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!active) return;
    const unsubCore = subscribeToWorkspaceInviteLink(setLink);
    const unsubExtInv = subscribeToExternalInvites(setExternalInvites);
    const unsubExtMem = subscribeToExternalMembers(setExternalMembers);
    return () => {
      unsubCore();
      unsubExtInv();
      unsubExtMem();
    };
  }, [active]);

  if (!link) {
    return (
      <div className="py-10 text-center text-xs text-muted">
        กำลังโหลดข้อมูลลิงก์เชิญ...
      </div>
    );
  }

  const inviteUrl = buildInviteUrl(link.token);
  const isExpired = link.expiresAt !== null && Date.now() > link.expiresAt;

  const activeExternalInvites = externalInvites.filter(
    (inv) => getExternalInviteStatus(inv) === 'valid'
  );
  const pastExternalInvites = externalInvites.filter(
    (inv) => getExternalInviteStatus(inv) !== 'valid'
  );
  const activeExternalMemberCount = externalMembers.filter((m) => !m.isRevoked).length;

  const copyText = async (text: string, key: string, _toastTitle?: string, _toastDesc?: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถคัดลอกข้อความได้' });
    }
  };

  const handleChangeExpiry = async (preset: InviteExpiryPreset) => {
    await updateInviteExpiry(preset);
    const label = INVITE_EXPIRY_OPTIONS.find((o) => o.value === preset)?.label;
    showToast({
      type: 'info',
      title: `ตั้งอายุลิงก์เชิญเป็น "${label}" แล้ว`,
    });
  };

  const handleReset = async () => {
    await resetWorkspaceInviteLink();
    setCopiedKey(null);
    showToast({
      type: 'success',
      title: 'รีเซ็ตลิงก์เชิญใหม่เรียบร้อยแล้ว',
      description: 'ลิงก์เดิมถูกยกเลิกและไม่สามารถใช้เข้าสู่ระบบได้อีก',
    });
  };

  const handleToggleActive = async () => {
    const next = !link.isActive;
    await toggleWorkspaceInviteActive(next);
    showToast({
      type: 'info',
      title: next ? 'เปิดใช้งานลิงก์เชิญแล้ว' : 'ปิดใช้งานลิงก์เชิญชั่วคราวแล้ว',
    });
  };

  const handleCreateExternalInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingExt) return;
    setCreatingExt(true);
    try {
      const created = await createExternalInviteLink({
        note: extNote,
        expiryPreset: extExpiry,
        createdByUid: profile?.uid || '',
      });
      setExtNote('');
      showToast({
        type: 'success',
        title: `สร้างลิงก์ใช้ครั้งเดียวแล้ว (PIN: ${created.pin})`,
        description: 'คัดลอกลิงก์พร้อมรหัส PIN 4 หลักส่งให้เพื่อนทางแชทส่วนตัวได้เลย',
      });
    } catch {
      showToast({
        type: 'error',
        title: 'สร้างลิงก์เชิญไม่สำเร็จ',
        description: 'กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setCreatingExt(false);
    }
  };

  const handleRevokeExternalInvite = async (token: string) => {
    await revokeExternalInviteLink(token);
    showToast({
      type: 'info',
      title: 'ยกเลิกลิงก์เชิญนี้แล้ว',
      description: 'ไม่สามารถใช้ลิงก์และรหัส PIN นี้ลงทะเบียนได้อีก',
    });
  };

  const handleDeleteExternalInvite = async (token: string) => {
    await deleteExternalInviteLink(token);
  };

  const handleToggleMemberRevoke = async (member: ExternalMember) => {
    const nextRevoked = !member.isRevoked;
    await setExternalMemberRevoked(member.id, nextRevoked);
    showToast({
      type: nextRevoked ? 'warning' : 'success',
      title: nextRevoked
        ? `ระงับสิทธิ์ของ "${getExternalMemberDisplayName(member)}" แล้ว`
        : `คืนสิทธิ์ให้ "${getExternalMemberDisplayName(member)}" เรียบร้อยแล้ว`,
      description: nextRevoked
        ? 'บัญชีนี้จะไม่สามารถเข้าสู่ระบบพื้นที่ทำงานได้อีกจนกว่าจะคืนสิทธิ์'
        : 'สามารถเข้าสู่ระบบด้วยชื่อเล่นและรหัสผ่านได้ตามปกติ',
    });
  };

  const handleRemoveExternalMember = async (member: ExternalMember) => {
    await removeExternalMemberPermanently(member.id);
    if (editingMemberId === member.id) {
      setEditingMemberId(null);
    }
    showToast({
      type: 'info',
      title: `ลบผู้ใช้ "${getExternalMemberDisplayName(member)}" ออกจากระบบแล้ว`,
    });
  };

  const startEditMember = (member: ExternalMember) => {
    setEditingMemberId(member.id);
    setEditNickname(member.nickname);
    setEditDisplayName(getExternalMemberDisplayName(member));
    setEditPasscode(getExternalMemberPasscode(member));
  };

  const handleSaveMemberEdit = async (memberId: string) => {
    if (savingMemberEdit) return;
    setSavingMemberEdit(true);
    try {
      const res = await updateExternalMemberByOwner(memberId, {
        nickname: editNickname,
        displayName: editDisplayName,
        passcode: editPasscode,
      });
      if (!res.ok) {
        showToast({
          type: 'warning',
          title: res.error || 'ไม่สามารถบันทึกการแก้ไขได้',
        });
        return;
      }
      setEditingMemberId(null);
      showToast({
        type: 'success',
        title: 'อัปเดตข้อมูลผู้ใช้เรียบร้อยแล้ว',
      });
    } catch {
      showToast({
        type: 'error',
        title: 'เกิดข้อผิดพลาดในการบันทึกข้อมูลผู้ใช้',
      });
    } finally {
      setSavingMemberEdit(false);
    }
  };

  return (
    <div className="space-y-5">
        {/* Smooth 2-Tab Segmented Switcher */}
        <div
          className="relative p-1 rounded-xl field-3d grid grid-cols-2 gap-1"
          role="tablist"
          aria-label="ประเภทลิงก์เชิญ"
        >
          <span
            aria-hidden
            style={{
              transform:
                activeTab === 'core' ? 'translateX(0%)' : 'translateX(calc(100% + 4px))',
            }}
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-6px)] rounded-lg pill-3d transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'core'}
            onClick={() => setActiveTab('core')}
            className={`relative z-10 h-9 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'core'
                ? 'text-ink font-semibold'
                : 'text-muted hover:text-ink font-medium'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">เพื่อนในสาขา ({ALLOWED_CLASSMATES.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'external'}
            onClick={() => setActiveTab('external')}
            className={`relative z-10 h-9 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'external'
                ? 'text-ink font-semibold'
                : 'text-muted hover:text-ink font-medium'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">คนนอก / เพื่อนภายนอก (PIN 4 หลัก)</span>
            {activeExternalMemberCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-elevated text-[10px] font-bold text-ink tabular-nums">
                {activeExternalMemberCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'core' ? (
          <div key="core" className="space-y-5 tab-enter">
            {/* Live Invite Link Box */}
            <div className="p-4 rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <Link2 className="w-4 h-4 text-muted" />
                  <span>ลิงก์เชิญหลักของพื้นที่ทำงาน</span>
                </div>

                {/* Live Status Badge */}
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    !link.isActive
                      ? 'bg-neutral-500/15 text-muted'
                      : isExpired
                      ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      !link.isActive
                        ? 'bg-neutral-400'
                        : isExpired
                        ? 'bg-rose-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                  {!link.isActive
                    ? 'ปิดใช้งานชั่วคราว'
                    : isExpired
                    ? 'ลิงก์หมดอายุแล้ว'
                    : link.expiresAt
                    ? `ใช้ได้ถึง ${formatFullDateTime(link.expiresAt)}`
                    : 'เปิดใช้งาน · ไม่มีวันหมดอายุ'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 min-w-0 h-10 px-3.5 rounded-xl field-3d flex items-center">
                  <span className="font-code text-xs text-ink truncate select-all">
                    {inviteUrl}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      copyText(
                        inviteUrl,
                        'core-link',
                        'คัดลอกลิงก์เชิญเพื่อนแล้ว!',
                        'ส่งลิงก์นี้ให้เพื่อนในสาขาเพื่อยืนยันตัวตนเข้าใช้งานได้ทันที'
                      )
                    }
                    icon={
                      copiedKey === 'core-link' ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )
                    }
                    className="h-10 px-4 flex-1 sm:flex-initial"
                  >
                    {copiedKey === 'core-link' ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
                  </Button>

                  <Tooltip label="เปิดทดสอบหน้ายืนยันตัวตน" side="top">
                    <a
                      href={`/join/${link.token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="เปิดทดสอบหน้ายืนยันตัวตน"
                      className="w-10 h-10 rounded-xl btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </Tooltip>
                </div>
              </div>
            </div>

            {/* Link Expiry, Active Switch & Reset Controls */}
            <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 px-4 sm:px-5 py-1 divide-y divide-line/70">
              {/* Expiry Preset */}
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-muted shrink-0" />
                    <span>วันหมดอายุของลิงก์</span>
                  </p>
                  <p className="text-xs text-muted mt-0.5">
                    กำหนดระยะเวลาที่ลิงก์นี้ใช้งานได้ (เปลี่ยนใหม่ได้ตลอดเวลา)
                  </p>
                </div>
                <div className="w-full sm:w-auto shrink-0">
                  <Select
                    value={link.expiryPreset}
                    onChange={handleChangeExpiry}
                    variant="button"
                    size="sm"
                    align="right"
                    ariaLabel="วันหมดอายุของลิงก์"
                    className="w-full sm:w-auto sm:min-w-[144px]"
                    options={INVITE_EXPIRY_OPTIONS.map((o) => ({
                      value: o.value,
                      label: o.label,
                    }))}
                  />
                </div>
              </div>

              {/* Active Toggle */}
              <div className="py-3.5 flex items-center justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">เปิดใช้งานลิงก์เชิญ</p>
                  <p className="text-xs text-muted mt-0.5">
                    ปิดชั่วคราวได้ทันทีเมื่อยังไม่ต้องการให้ใครเข้าผ่านลิงก์นี้
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={link.isActive}
                  aria-label="เปิดใช้งานลิงก์เชิญ"
                  onClick={handleToggleActive}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-all duration-200 ${
                    link.isActive
                      ? 'bg-neutral-900 dark:bg-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]'
                      : 'field-3d'
                  }`}
                >
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      link.isActive
                        ? 'translate-x-5 bg-white text-neutral-900 dark:bg-neutral-900 dark:text-white'
                        : 'translate-x-0 bg-surface text-transparent dark:bg-neutral-500'
                    }`}
                  >
                    <Check
                      className={`w-3.5 h-3.5 stroke-[2.75] transition-opacity ${
                        link.isActive ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </span>
                </button>
              </div>

              {/* Reset / Regenerate Link */}
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">รีเซ็ตลิงก์เชิญใหม่</p>
                  <p className="text-xs text-muted mt-0.5">
                    สร้างรหัสลิงก์ใหม่และยกเลิกลิงก์เดิมทันที (กรณีลิงก์หลุดออกนอกกลุ่ม)
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleReset}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                  className="w-full sm:w-auto shrink-0"
                >
                  รีเซ็ตลิงก์
                </Button>
              </div>
            </div>

            {/* Screening Gate Summary & Approved Roster Preview */}
            <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl pill-3d flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      ระบบคัดกรองเพื่อนที่ได้รับอนุญาต ({ALLOWED_CLASSMATES.length} คน)
                    </p>
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">
                      ต้องกรอก <strong>ชื่อเล่น</strong> +{' '}
                      <strong>รหัสผ่าน</strong> ให้ตรงกับบัญชีสมาชิกในระบบจึงจะเข้าใช้งานได้
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowRoster((s) => !s)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl btn-3d btn-3d-light text-xs font-medium text-muted hover:text-ink shrink-0"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{showRoster ? 'ซ่อนรายชื่อ' : 'ดูรายชื่อ'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      showRoster ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {showRoster && (
                <div className="pt-2 border-t border-line/70 space-y-1.5 max-h-48 overflow-y-auto">
                  {ALLOWED_CLASSMATES.map((person) => (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-surface/80 dark:bg-[#232323] text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-ink shrink-0">
                          {person.nickname}
                        </span>
                        <span className="text-muted truncate font-code text-[11px]">
                          @{person.nickname}
                        </span>
                        {person.role === 'owner' && (
                          <span className="px-1.5 py-0.5 rounded-md bg-elevated text-[10px] font-semibold text-ink shrink-0">
                            เจ้าของ
                          </span>
                        )}
                      </div>
                      <span className="font-code text-[11px] text-muted tabular-nums shrink-0">
                        {maskStudentId(person.studentId)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {link.joinLogs.length > 0 && (
                <div className="pt-2.5 border-t border-line/70 space-y-1.5">
                  <p className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                    ประวัติการยืนยันตัวตนล่าสุด ({link.joinLogs.length})
                  </p>
                  <div className="space-y-1 max-h-28 overflow-y-auto">
                    {link.joinLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.memberId || log.studentId}
                        className="flex items-center justify-between gap-2 text-xs text-muted px-2 py-1"
                      >
                        <span className="text-ink font-medium truncate">
                          {log.nickname}{' '}
                          <span className="font-code text-[11px] text-muted font-normal">
                            ({maskStudentId(log.studentId)})
                          </span>
                        </span>
                        <span className="text-[11px] shrink-0">
                          {formatRelativeTime(log.joinedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div key="external" className="space-y-4 tab-enter">
            {/* Create One-Time External Invite + 4-Digit PIN */}
            <form
              onSubmit={handleCreateExternalInvite}
              className="p-4 rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl pill-3d flex items-center justify-center shrink-0 mt-0.5">
                  <KeyRound className="w-4 h-4 text-ink" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    สร้างลิงก์ลงทะเบียนเฉพาะ (ใช้ได้ 1 ครั้ง) + รหัส PIN 4 หลัก
                  </p>
                  <p className="text-xs text-muted mt-0.5 leading-relaxed">
                    ส่งลิงก์และรหัส PIN 4 หลักให้ทางแชทหรือช่องทางอื่น เมื่อผู้รับตั้งชื่อเล่น ชื่อแสดง และรหัสผ่านสำเร็จ ลิงก์จะปิดอัตโนมัติทันที
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={60}
                  value={extNote}
                  onChange={(e) => setExtNote(e.target.value)}
                  placeholder="โน้ตช่วยจำ (ไม่บังคับ) เช่น บีม วิศวะ"
                  className="flex-1 min-w-0 h-10 px-3.5 rounded-xl field-3d text-xs sm:text-sm text-ink placeholder:text-muted/65 focus:outline-none"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <Select
                    value={extExpiry}
                    onChange={setExtExpiry}
                    variant="button"
                    size="sm"
                    align="right"
                    ariaLabel="อายุลิงก์ใช้ครั้งเดียว"
                    className="flex-1 sm:flex-initial sm:min-w-[126px]"
                    options={INVITE_EXPIRY_OPTIONS.map((o) => ({
                      value: o.value,
                      label: o.label,
                    }))}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    loading={creatingExt}
                    icon={<Plus className="w-4 h-4" />}
                    className="h-10 px-4 shrink-0"
                  >
                    สร้างลิงก์
                  </Button>
                </div>
              </div>
            </form>

            {/* Active One-Time Links Waiting to Be Used */}
            <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-muted" />
                  <span>ลิงก์ที่รอใช้งาน ({activeExternalInvites.length})</span>
                </p>
                {pastExternalInvites.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPastLinks((p) => !p)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink transition-colors"
                  >
                    <History className="w-3 h-3" />
                    <span>
                      {showPastLinks ? 'ซ่อนประวัติ' : `ประวัติ (${pastExternalInvites.length})`}
                    </span>
                  </button>
                )}
              </div>

              {activeExternalInvites.length === 0 ? (
                <p className="text-xs text-muted text-center py-4">
                  ยังไม่มีลิงก์ที่รอใช้งาน กดปุ่ม <strong>“สร้างลิงก์”</strong> ด้านบนเพื่อสร้างลิงก์และรหัส PIN 4 หลักใหม่
                </p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-0.5">
                  {activeExternalInvites.map((inv) => {
                    const url = buildInviteUrl(inv.token);
                    const bundleKey = `bundle-${inv.token}`;
                    const pinKey = `pin-${inv.token}`;
                    return (
                      <div
                        key={inv.token}
                        className="p-3 rounded-xl bg-surface/90 dark:bg-[#222222] border border-line/70 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              ใช้ได้ 1 ครั้ง
                            </span>
                            {inv.note && (
                              <span className="text-xs font-semibold text-ink truncate">
                                {inv.note}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-muted shrink-0">
                            {inv.expiresAt
                              ? `หมดอายุ ${formatFullDateTime(inv.expiresAt)}`
                              : 'ไม่มีวันหมดอายุ'}
                          </span>
                        </div>

                        {/* PIN + URL Row */}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              copyText(inv.pin, pinKey, `คัดลอกรหัส PIN ${inv.pin} แล้ว!`)
                            }
                            title="คลิกเพื่อคัดลอกรหัส PIN"
                            className="h-9 px-3 rounded-xl pill-3d inline-flex items-center justify-between sm:justify-center gap-2 shrink-0 hover:opacity-90 transition-opacity"
                          >
                            <span className="text-[11px] font-medium text-muted">PIN</span>
                            <span className="font-code text-sm font-bold tracking-[0.25em] text-ink tabular-nums">
                              {inv.pin}
                            </span>
                            {copiedKey === pinKey ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3 text-muted" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0 h-9 px-3 rounded-xl field-3d flex items-center">
                            <span className="font-code text-[11px] text-muted truncate select-all">
                              {url}
                            </span>
                          </div>
                        </div>

                        {/* Actions Row */}
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1.5 flex-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() =>
                                copyText(
                                  buildExternalInviteShareText(inv),
                                  bundleKey,
                                  'คัดลอกลิงก์ + รหัส PIN แล้ว!',
                                  'นำไปวางส่งให้เพื่อนทางแชทส่วนตัวได้เลย'
                                )
                              }
                              icon={
                                copiedKey === bundleKey ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )
                              }
                              className="h-8 px-3 text-xs"
                            >
                              {copiedKey === bundleKey ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์ + PIN'}
                            </Button>

                            <Tooltip label="เปิดทดสอบหน้าลงทะเบียน" side="top">
                              <a
                                href={`/join/${inv.token}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="เปิดทดสอบหน้าลงทะเบียน"
                                className="w-8 h-8 rounded-xl btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </Tooltip>
                          </div>

                          <Tooltip label="ยกเลิกลิงก์เชิญนี้" side="top">
                            <button
                              type="button"
                              onClick={() => handleRevokeExternalInvite(inv.token)}
                              className="h-8 px-2.5 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-1 transition-colors shrink-0"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>ยกเลิก</span>
                            </button>
                          </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Past / Used / Expired / Revoked Links */}
              {showPastLinks && pastExternalInvites.length > 0 && (
                <div className="pt-2.5 border-t border-line/70 space-y-1.5 max-h-40 overflow-y-auto">
                  <p className="text-[11px] font-semibold text-muted">
                    ประวัติลิงก์ที่ปิดไปแล้ว
                  </p>
                  {pastExternalInvites.map((inv) => {
                    const st = getExternalInviteStatus(inv);
                    return (
                      <div
                        key={inv.token}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface/60 dark:bg-[#232323]/70 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                st === 'used'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-neutral-500/15 text-muted'
                              }`}
                            >
                              {st === 'used'
                                ? 'ใช้แล้ว'
                                : st === 'expired'
                                ? 'หมดอายุ'
                                : 'ยกเลิกแล้ว'}
                            </span>
                            {st === 'used' && inv.usedByNickname ? (
                              <span className="text-ink font-medium truncate">
                                {inv.usedByDisplayName || inv.usedByNickname}{' '}
                                <span className="font-code text-[11px] text-muted font-normal">
                                  (@{inv.usedByNickname})
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted truncate">
                                {inv.note || inv.token}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-muted">
                            {formatRelativeTime(inv.usedAt || inv.createdAt)}
                          </span>
                          <Tooltip label="ลบประวัตินี้" side="top">
                            <button
                              type="button"
                              onClick={() => handleDeleteExternalInvite(inv.token)}
                              aria-label="ลบประวัติลิงก์"
                              className="p-1 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Registered External Members Directory (View / Edit / Revoke / Delete) */}
            <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    รายชื่อผู้ลงทะเบียน ({activeExternalMemberCount} คนใช้งานอยู่)
                  </span>
                </p>
              </div>

              {externalMembers.length === 0 ? (
                <p className="text-xs text-muted py-2">
                  ยังไม่มีผู้ลงทะเบียน เมื่อมีคนสมัครผ่านลิงก์ + PIN 4 หลัก รายชื่อจะแสดงที่นี่โดยคุณสามารถแก้ไขชื่อ รหัสผ่าน หรือลบออกได้ตลอดเวลา
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {externalMembers.map((m) => {
                    const isEditing = editingMemberId === m.id;
                    const display = getExternalMemberDisplayName(m);
                    const code = getExternalMemberPasscode(m);
                    const isCodeRevealed = Boolean(revealedPasscodeIds[m.id]);

                    return (
                      <div
                        key={m.id}
                        className="px-3.5 py-3 rounded-xl bg-surface/90 dark:bg-[#232323] border border-line/60 text-xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`font-semibold text-[13px] ${
                                  m.isRevoked ? 'text-muted line-through' : 'text-ink'
                                }`}
                              >
                                {display}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-elevated font-code text-[11px] text-muted">
                                ชื่อเล่นเข้าสู่ระบบ: {m.nickname}
                              </span>
                              {m.invitedNote && (
                                <span className="px-1.5 py-0.5 rounded-md bg-elevated/70 text-[10px] text-muted">
                                  {m.invitedNote}
                                </span>
                              )}
                              {m.isRevoked && (
                                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-500 dark:text-rose-400 text-[10px] font-semibold">
                                  ถูกระงับสิทธิ์
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] text-muted">
                              <span className="inline-flex items-center gap-1 font-code tabular-nums">
                                <span>รหัสผ่าน:</span>
                                <strong className="text-ink font-semibold">
                                  {isCodeRevealed ? code : maskPasscode(code)}
                                </strong>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedPasscodeIds((prev) => ({
                                      ...prev,
                                      [m.id]: !prev[m.id],
                                    }))
                                  }
                                  title={isCodeRevealed ? 'ซ่อนรหัสผ่าน' : 'ดูรหัสผ่าน'}
                                  className="p-0.5 rounded text-muted hover:text-ink transition-colors"
                                >
                                  {isCodeRevealed ? (
                                    <EyeOff className="w-3 h-3" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                </button>
                              </span>
                              <span>·</span>
                              <span>เข้าร่วม {formatRelativeTime(m.joinedAt)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <Tooltip label="แก้ไขข้อมูลผู้ใช้" side="top">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing ? setEditingMemberId(null) : startEditMember(m)
                                }
                                aria-label="แก้ไขข้อมูลผู้ใช้"
                                className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                                  isEditing
                                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                                    : 'text-muted hover:text-ink hover:bg-elevated'
                                }`}
                              >
                                <Pencil className="w-3 h-3" />
                                <span>แก้ไข</span>
                              </button>
                            </Tooltip>

                            <button
                              type="button"
                              onClick={() => handleToggleMemberRevoke(m)}
                              className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                                m.isRevoked
                                  ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                                  : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                              }`}
                            >
                              {m.isRevoked ? (
                                <>
                                  <RotateCcw className="w-3 h-3" />
                                  <span>คืนสิทธิ์</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3 h-3" />
                                  <span>ระงับ</span>
                                </>
                              )}
                            </button>

                            <Tooltip label="ลบผู้ใช้นี้" side="top">
                              <button
                                type="button"
                                onClick={() => handleRemoveExternalMember(m)}
                                aria-label="ลบผู้ใช้นี้"
                                className="h-7 w-7 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </Tooltip>
                          </div>
                        </div>

                        {/* Inline Owner Edit Form for Nickname / Display Name / Passcode */}
                        {isEditing && (
                          <div className="pt-2.5 border-t border-line/70 space-y-2.5 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[10px] font-medium text-muted mb-1">
                                  ชื่อเล่น (ใช้เข้าสู่ระบบ)
                                </label>
                                <input
                                  type="text"
                                  maxLength={32}
                                  value={editNickname}
                                  onChange={(e) => setEditNickname(e.target.value)}
                                  placeholder="ชื่อเล่นเข้าสู่ระบบ"
                                  className="w-full h-8 px-2.5 rounded-lg field-3d text-xs text-ink focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-medium text-muted mb-1">
                                  ชื่อแสดง (ในโน้ต)
                                </label>
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={editDisplayName}
                                  onChange={(e) => setEditDisplayName(e.target.value)}
                                  placeholder="ชื่อที่แสดงในโน้ต"
                                  className="w-full h-8 px-2.5 rounded-lg field-3d text-xs text-ink focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-medium text-muted mb-1">
                                  รหัสผ่าน (6–32 ตัว)
                                </label>
                                <input
                                  type="text"
                                  maxLength={32}
                                  value={editPasscode}
                                  onChange={(e) => setEditPasscode(e.target.value.slice(0, 32))}
                                  placeholder="รหัสผ่าน 6–32 ตัว"
                                  className="w-full h-8 px-2.5 rounded-lg field-3d font-code text-xs text-ink focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingMemberId(null)}
                                className="h-7 px-2.5 rounded-lg text-[11px] font-medium text-muted hover:text-ink hover:bg-elevated inline-flex items-center gap-1 transition-colors"
                              >
                                <X className="w-3 h-3" />
                                <span>ยกเลิก</span>
                              </button>
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                loading={savingMemberEdit}
                                onClick={() => void handleSaveMemberEdit(m.id)}
                                icon={<Check className="w-3 h-3" />}
                                className="h-7 px-3 text-[11px]"
                              >
                                บันทึกการแก้ไข
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
  );
};

export const WorkspaceInviteModal: React.FC<WorkspaceInviteModalProps> = ({
  isOpen,
  onClose,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    size="lg"
    title="จัดการลิงก์เชิญเพื่อน"
    subtitle="แชร์ลิงก์หลักให้เพื่อนในสาขา หรือสร้างลิงก์ลงทะเบียนเฉพาะใช้ครั้งเดียวพร้อมรหัส PIN 4 หลักสำหรับคนนอก"
  >
    <WorkspaceInviteContent active={isOpen} />
  </Modal>
);
