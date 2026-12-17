import React, { useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Globe,
  Link2,
  Lock,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { Board, BoardMember, MemberRole, UserProfile } from '../../types';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Avatar } from '../ui/Avatar';
import { openUserProfile } from '../profile/UserProfileModal';
import { Badge } from '../ui/Badge';
import { Tooltip } from '../ui/Tooltip';
import {
  getMemberRoleLabel,
  inviteMemberByEmail,
  removeBoardMember,
  setBoardMemberSuspended,
  subscribeToWorkspaceUsers,
  updateMemberRole,
} from '../../services/collabService';
import { updateBoard } from '../../services/boardService';
import { useAuth } from '../../contexts/AuthContext';
import { isMatchingCurrentProfile, sanitizeDisplayEmail } from '../../services/authService';
import { useToast } from '../../contexts/ToastContext';

interface ShareBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  board: Board;
  members: BoardMember[];
  isOwner: boolean;
}

const ROLE_OPTIONS: Array<{ value: Exclude<MemberRole, 'owner'>; label: string }> = [
  { value: 'viewer', label: 'ดูอย่างเดียว' },
  { value: 'poster', label: 'เพิ่มโพสต์' },
  { value: 'editor', label: 'แก้ไขได้' },
];

export const ShareBoardModal: React.FC<ShareBoardModalProps> = ({
  isOpen,
  onClose,
  board,
  members,
  isOwner,
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<MemberRole, 'owner'>>('poster');
  const [inviting, setInviting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [workspaceUsers, setWorkspaceUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setMemberSearch('');
    return subscribeToWorkspaceUsers(setWorkspaceUsers);
  }, [isOpen]);

  const isPrivateBoard = board.privacy === 'private';
  const shareUrl = `${window.location.origin}/board/${board.id}`;
  const effectiveDefaultRole: Exclude<MemberRole, 'owner'> = board.defaultRole || 'poster';
  const removedSet = new Set(board.removedUserIds || []);
  const suspendedSet = new Set(board.suspendedUserIds || []);

  // Determine actual board creator identity keys once (do not confuse super-admin viewer with creator)
  const isActualBoardCreator = Boolean(
    profile?.uid &&
      (board.ownerId === profile.uid ||
        isMatchingCurrentProfile(profile, board.ownerId, board.ownerName, false))
  );
  const ownerUserDoc = workspaceUsers.find((u) => u.uid === board.ownerId);
  const ownerStudentId =
    ownerUserDoc?.studentId || (isActualBoardCreator ? profile?.studentId : undefined) || '';
  const ownerEmail = (ownerUserDoc?.email || '').trim().toLowerCase();

  const isSameAsOwner = (uid: string, name: string, emailStr?: string, studentId?: string) => {
    if (uid === board.ownerId) return true;
    if (ownerStudentId && studentId && studentId === ownerStudentId) return true;
    if (ownerStudentId && emailStr && emailStr.includes(ownerStudentId)) return true;
    if (ownerEmail && emailStr && emailStr.trim().toLowerCase() === ownerEmail) return true;
    if (isActualBoardCreator && isMatchingCurrentProfile(profile, uid, name, false)) return true;
    return false;
  };

  const uniqueMembers = (() => {
    const seen = new Map<string, BoardMember & { isExplicitMember?: boolean }>();

    for (const m of members) {
      const mIsOwner =
        m.role === 'owner' || isSameAsOwner(m.userId, m.displayName, m.email);
      // In private mode, ONLY the board owner is shown
      if (isPrivateBoard && !mIsOwner) continue;
      if (!mIsOwner && removedSet.has(m.userId)) continue;
      // In 'link' ("เพื่อนกลุ่ม") mode, only show members actually in memberIds (or owner)
      if (
        board.privacy === 'link' &&
        !mIsOwner &&
        !board.memberIds.includes(m.userId) &&
        !suspendedSet.has(m.userId)
      ) {
        continue;
      }

      const mEmail = (m.email || '').trim().toLowerCase();
      const mName = (m.displayName || '').trim().toLowerCase();
      const key = mIsOwner ? '__board_owner__' : mEmail || mName || m.userId;
      const prev = seen.get(key);
      const isSusp = !mIsOwner && (Boolean(m.isSuspended) || suspendedSet.has(m.userId));
      if (
        !prev ||
        m.userId === board.ownerId ||
        m.userId === profile?.uid ||
        (!prev.photoURL && m.photoURL) ||
        (m.joinedAt || 0) > (prev.joinedAt || 0)
      ) {
        seen.set(key, {
          ...m,
          role: mIsOwner ? 'owner' : m.role,
          isSuspended: isSusp,
          isExplicitMember: true,
        });
      }
    }

    // Ensure owner always appears even if boardMembers doc wasn't loaded yet
    if (!seen.has('__board_owner__')) {
      seen.set('__board_owner__', {
        id: `${board.id}_${board.ownerId}`,
        boardId: board.id,
        userId: board.ownerId,
        email: ownerUserDoc?.email || '',
        displayName: ownerUserDoc?.displayName || board.ownerName || 'เจ้าของกระดาน',
        photoURL: ownerUserDoc?.photoURL || board.ownerPhoto || '',
        role: 'owner',
        isSuspended: false,
        joinedAt: board.createdAt || 0,
        isExplicitMember: true,
      });
    }

    // Never list uninvited users from the system regardless of privacy mode ('private', 'link', or 'public').
    // Only enrich profiles for users who were explicitly added to board.memberIds (or suspended on this board).
    if (!isPrivateBoard) {
      for (const u of workspaceUsers) {
        if (!u.uid || !u.displayName) continue;
        if (removedSet.has(u.uid)) continue;
        const uIsOwner = isSameAsOwner(u.uid, u.displayName, u.email, u.studentId);
        if (uIsOwner) continue;
        if (!board.memberIds.includes(u.uid) && !suspendedSet.has(u.uid)) {
          continue;
        }

        const uEmail = (u.email || '').trim().toLowerCase();
        const uName = (u.displayName || '').trim().toLowerCase();
        const key = uEmail || uName || u.uid;
        const alreadyExists = Array.from(seen.values()).some(
          (existing) =>
            existing.userId === u.uid ||
            existing.displayName.trim().toLowerCase() === uName ||
            (u.studentId && existing.email && existing.email.includes(u.studentId))
        );
        if (alreadyExists) continue;

        seen.set(key, {
          id: `${board.id}_${u.uid}`,
          boardId: board.id,
          userId: u.uid,
          email: u.email || '',
          displayName: u.displayName,
          photoURL: u.photoURL || '',
          role: effectiveDefaultRole,
          isSuspended: suspendedSet.has(u.uid),
          joinedAt: u.createdAt || 0,
          isExplicitMember: true,
        });
      }
    }

    const list = Array.from(seen.values());
    const rank: Record<MemberRole, number> = {
      owner: 0,
      editor: 1,
      poster: 2,
      viewer: 3,
    };
    list.sort((a, b) => {
      if (a.role === 'owner') return -1;
      if (b.role === 'owner') return 1;
      if (Boolean(a.isSuspended) !== Boolean(b.isSuspended)) {
        return a.isSuspended ? 1 : -1;
      }
      return (rank[a.role] ?? 3) - (rank[b.role] ?? 3);
    });
    return list;
  })();

  const filteredMembers = memberSearch.trim()
    ? uniqueMembers.filter((m) => {
        const q = memberSearch.trim().toLowerCase();
        return (
          m.displayName.toLowerCase().includes(q) ||
          (m.email || '').toLowerCase().includes(q)
        );
      })
    : uniqueMembers;

  const suspendedCount = uniqueMembers.filter((m) => m.isSuspended).length;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถคัดลอกลิงก์ได้' });
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !email.trim() || isPrivateBoard) return;
    setInviting(true);
    try {
      const res = await inviteMemberByEmail(board, profile, email, role);
      const roleLabel = getMemberRoleLabel(role);
      showToast({
        type: 'success',
        title: res.status === 'added' ? 'เพิ่มเพื่อนเข้ากระดานเรียบร้อยแล้ว!' : 'ส่งคำเชิญเรียบร้อยแล้ว!',
        description:
          res.status === 'added'
            ? `${res.targetName || email} ได้รับสิทธิ์เป็น "${roleLabel}"`
            : `${email} จะได้รับสิทธิ์ "${roleLabel}" ทันทีที่เข้าสู่ระบบ`,
      });
      setEmail('');
    } catch (err) {
      showToast({
        type: 'error',
        title: 'เพิ่มสมาชิกไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (
    member: BoardMember,
    nextRole: Exclude<MemberRole, 'owner'>
  ) => {
    try {
      await updateMemberRole(board.id, member.userId, nextRole, {
        displayName: member.displayName,
        email: member.email,
        photoURL: member.photoURL,
      });
      showToast({
        type: 'success',
        title: `ตั้งสิทธิ์ของ ${member.displayName} เป็น "${getMemberRoleLabel(nextRole)}" แล้ว`,
      });
    } catch {
      showToast({ type: 'error', title: 'อัปเดตสิทธิ์ไม่สำเร็จ' });
    }
  };

  const handleToggleSuspend = async (member: BoardMember) => {
    const nextSuspended = !member.isSuspended;
    const roleForMeta: Exclude<MemberRole, 'owner'> =
      member.role === 'owner' ? 'viewer' : member.role;
    try {
      await setBoardMemberSuspended(board.id, member.userId, nextSuspended, {
        displayName: member.displayName,
        email: member.email,
        photoURL: member.photoURL,
        role: roleForMeta,
      });
      showToast({
        type: nextSuspended ? 'warning' : 'success',
        title: nextSuspended
          ? `ระงับสิทธิ์ของ ${member.displayName} ในกระดานนี้แล้ว`
          : `คืนสิทธิ์ให้ ${member.displayName} เรียบร้อยแล้ว`,
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถเปลี่ยนสถานะสมาชิกได้' });
    }
  };

  const handleDefaultRoleChange = async (nextDefaultRole: Exclude<MemberRole, 'owner'>) => {
    try {
      await updateBoard(board.id, { defaultRole: nextDefaultRole });
      showToast({
        type: 'success',
        title: `ตั้งสิทธิ์เริ่มต้นของสมาชิกเป็น "${getMemberRoleLabel(nextDefaultRole)}" แล้ว`,
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตสิทธิ์เริ่มต้นได้' });
    }
  };

  const handleRemove = async (member: BoardMember) => {
    try {
      await removeBoardMember(board.id, member.userId);
      showToast({
        type: 'info',
        title: `ลบ ${member.displayName} ออกจากกระดานแล้ว`,
      });
    } catch {
      showToast({ type: 'error', title: 'ลบสมาชิกไม่สำเร็จ' });
    }
  };

  const handleQuickPrivacy = async (privacy: Board['privacy']) => {
    try {
      await updateBoard(board.id, { privacy });
      const label =
        privacy === 'private'
          ? 'ส่วนตัว (เฉพาะฉันเท่านั้น)'
          : privacy === 'link'
          ? 'เพื่อนกลุ่ม (เพิ่มด้วยชื่อในระบบ)'
          : 'สาธารณะ (ทุกคนในระบบเข้าถึงได้)';
      showToast({ type: 'success', title: `เปลี่ยนความเป็นส่วนตัวเป็น: ${label}` });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตความเป็นส่วนตัวได้' });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="แชร์และการทำงานร่วมกัน"
      subtitle={`จัดการเพื่อนกลุ่ม สิทธิ์ดู เพิ่มโพสต์ แก้ไข หรือระงับสมาชิกใน "${board.title}"`}
      size="xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-[0.95fr_1.15fr] gap-6 items-start">
        {/* LEFT COLUMN: เพิ่มเพื่อนเข้ากระดาน + ความเป็นส่วนตัว & ลิงก์แชร์กระดาน */}
        <div className="space-y-4">
          {/* Private Mode Gate vs Active Invite Form (Owner only) */}
          {isOwner &&
            (isPrivateBoard ? (
              <div className="p-4 rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 space-y-3">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center shrink-0 text-ink shadow-soft">
                    <Lock className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink">
                      กระดานนี้ตั้งค่าเป็น “ส่วนตัว”
                    </p>
                    <p className="text-xs text-muted mt-1 leading-relaxed">
                      โหมดส่วนตัวจะเห็นได้เฉพาะคุณเท่านั้น หากต้องการเพิ่มเพื่อนเข้ากระดานหรือแชร์บอร์ด
                      กรุณาเปลี่ยนเป็น <strong className="text-ink">เพื่อนกลุ่ม</strong> หรือ{' '}
                      <strong className="text-ink">สาธารณะ</strong> ก่อน
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    icon={<Users className="w-3.5 h-3.5" />}
                    onClick={() => void handleQuickPrivacy('link')}
                  >
                    เปลี่ยนเป็นเพื่อนกลุ่ม
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    icon={<Globe className="w-3.5 h-3.5" />}
                    onClick={() => void handleQuickPrivacy('public')}
                  >
                    เปลี่ยนเป็นสาธารณะ
                  </Button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleInvite}
                className="p-4 rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-ink shrink-0" />
                    <label className="text-xs font-semibold text-ink">
                      {board.privacy === 'link'
                        ? 'เพิ่มเพื่อนกลุ่มด้วยชื่อในระบบ'
                        : 'เพิ่มหรือกำหนดสิทธิ์สมาชิกด้วยชื่อในระบบ'}
                    </label>
                  </div>
                </div>
                <Input
                  type="text"
                  placeholder="พิมพ์ชื่อผู้ใช้งานในระบบ เช่น เจมส์, พลอย"
                  leftIcon={<User className="w-4 h-4" />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <div className="flex items-center gap-2">
                  <Select
                    value={role}
                    onChange={setRole}
                    variant="field"
                    ariaLabel="บทบาทสมาชิก"
                    className="flex-1"
                    options={ROLE_OPTIONS}
                  />
                  <Button
                    type="submit"
                    loading={inviting}
                    icon={<UserPlus className="w-4 h-4" />}
                    className="shrink-0 px-5"
                  >
                    {board.privacy === 'link' ? 'เพิ่มเข้ากลุ่ม' : 'เชิญสมาชิก'}
                  </Button>
                </div>
              </form>
            ))}

          {/* Privacy & Share Link */}
          <div className="p-4 rounded-2xl field-3d space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-muted" />
                <span>ความเป็นส่วนตัว & ลิงก์กระดาน</span>
              </span>
              {isOwner && (
                <Select
                  value={board.privacy}
                  onChange={handleQuickPrivacy}
                  variant="button"
                  size="xs"
                  align="right"
                  ariaLabel="ความเป็นส่วนตัว"
                  menuClassName="min-w-[215px]"
                  options={[
                    { value: 'link', label: 'เพื่อนกลุ่ม (เพิ่มด้วยชื่อในระบบ)' },
                    { value: 'private', label: 'ส่วนตัว (เฉพาะฉันเท่านั้น)' },
                    { value: 'public', label: 'สาธารณะ (ทุกคนในระบบเข้าถึงได้)' },
                  ]}
                />
              )}
            </div>

            {isOwner && board.privacy === 'public' && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-line/60">
                <span className="text-xs text-muted">สิทธิ์เริ่มต้นของสมาชิกทั่วไป</span>
                <Select
                  value={effectiveDefaultRole}
                  onChange={handleDefaultRoleChange}
                  variant="button"
                  size="xs"
                  align="right"
                  ariaLabel="สิทธิ์เริ่มต้นของสมาชิก"
                  menuClassName="min-w-[140px]"
                  options={ROLE_OPTIONS}
                />
              </div>
            )}

            {isPrivateBoard ? (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-surface/70 border border-dashed border-line text-[11px] text-muted">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>เปลี่ยนเป็น “เพื่อนกลุ่ม” หรือ “สาธารณะ” เพื่อแชร์ลิงก์กระดานนี้</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0 pt-0.5">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 min-w-0 text-xs rounded-xl bg-surface px-3 py-2 text-muted select-all focus:outline-none shadow-soft"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={
                    copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )
                  }
                  onClick={handleCopyLink}
                  className="shrink-0"
                >
                  {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </Button>
              </div>
            )}
          </div>

          {/* Role Guide */}
          <div className="px-4 py-3 rounded-2xl bg-elevated/45 dark:bg-[#1a1a1a]/70 border border-line/60 space-y-1.5 text-[11px] text-muted">
            <p className="font-semibold text-ink text-xs mb-1">คำอธิบายบทบาทสมาชิก</p>
            <p>
              <strong className="text-ink">ดูอย่างเดียว:</strong> ดูโน้ต แสดงความรู้สึก และคอมเมนต์ได้
            </p>
            <p>
              <strong className="text-ink">เพิ่มโพสต์:</strong> เพิ่มโพสต์ใหม่และจัดการโพสต์ของตัวเองได้
            </p>
            <p>
              <strong className="text-ink">แก้ไขได้:</strong> เพิ่มโพสต์ จัดการคอลัมน์ และปรับการตั้งค่ากระดานได้
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: รายชื่อสมาชิกกระดาน (ปรับสิทธิ์ / ระงับ / ลบออกจากกระดาน) */}
        <div className="md:border-l md:border-line/70 md:pl-6 flex flex-col min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-muted" />
              <span>สมาชิกกระดาน ({uniqueMembers.length})</span>
            </span>
            {suspendedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 dark:text-rose-400 text-[10px] font-semibold">
                ระงับอยู่ {suspendedCount} คน
              </span>
            )}
          </div>

          {uniqueMembers.length > 4 && (
            <div className="relative mb-3">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="ค้นหาชื่อสมาชิก..."
                className="w-full h-9 rounded-xl field-3d pl-8 pr-3 text-xs text-ink placeholder:text-muted/65 focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {filteredMembers.length === 0 ? (
              <p className="text-xs text-muted text-center py-8">
                ไม่พบรายชื่อสมาชิกที่ตรงกับคำค้นหา
              </p>
            ) : (
              filteredMembers.map((m) => {
                const isMe = isMatchingCurrentProfile(
                  profile,
                  m.userId,
                  m.displayName,
                  false
                );
                const isBoardCreator = m.role === 'owner';
                const memberName = isMe && profile ? profile.displayName : m.displayName;
                const memberPhoto = isMe && profile ? profile.photoURL : m.photoURL;
                const effectiveMemberRole: Exclude<MemberRole, 'owner'> =
                  m.role === 'owner' ? 'editor' : m.role;
                const isSuspended = Boolean(m.isSuspended);

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border bg-surface transition-colors ${
                      isSuspended
                        ? 'border-rose-500/25 bg-rose-500/[0.03] dark:bg-rose-500/[0.05]'
                        : 'border-line'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() =>
                          openUserProfile({
                            userId: isMe && profile ? profile.uid : m.userId,
                            displayName: memberName,
                            photoURL: memberPhoto,
                          })
                        }
                        title={`ดูโปรไฟล์ของ ${memberName}`}
                        className="shrink-0 rounded-full hover:opacity-90 active:scale-95 transition-transform focus:outline-none"
                      >
                        <Avatar
                          name={memberName}
                          src={memberPhoto}
                          size="sm"
                          className={isSuspended ? 'opacity-50 grayscale' : ''}
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              openUserProfile({
                                userId: isMe && profile ? profile.uid : m.userId,
                                displayName: memberName,
                                photoURL: memberPhoto,
                              })
                            }
                            className={`text-sm font-medium truncate hover:underline text-left ${
                              isSuspended ? 'text-muted line-through' : 'text-ink'
                            }`}
                          >
                            {memberName}
                          </button>
                          {isSuspended && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-500 dark:text-rose-400 text-[10px] font-semibold shrink-0">
                              ถูกระงับ
                            </span>
                          )}
                        </div>
                        {sanitizeDisplayEmail(m.email) && (
                          <p className="text-[11px] text-muted truncate">
                            {sanitizeDisplayEmail(m.email)}
                          </p>
                        )}
                      </div>
                    </div>

                    {isBoardCreator ? (
                      <Badge variant="brand" className="shrink-0 self-start sm:self-center">
                        <Shield className="w-3 h-3" />
                        เจ้าของกระดาน
                      </Badge>
                    ) : isOwner ? (
                      <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                        {!isSuspended && (
                          <Select
                            value={effectiveMemberRole}
                            onChange={(next) => handleRoleChange(m, next)}
                            variant="button"
                            size="xs"
                            align="right"
                            ariaLabel="เปลี่ยนบทบาทสมาชิก"
                            menuClassName="min-w-[136px]"
                            options={ROLE_OPTIONS}
                          />
                        )}

                        <Tooltip
                          label={isSuspended ? 'คืนสิทธิ์เข้ากระดาน' : 'ระงับสิทธิ์ชั่วคราว'}
                          side="top"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(m)}
                            aria-label={
                              isSuspended ? 'คืนสิทธิ์เข้ากระดาน' : 'ระงับสิทธิ์ชั่วคราว'
                            }
                            className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                              isSuspended
                                ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                                : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                            }`}
                          >
                            {isSuspended ? (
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
                        </Tooltip>

                        <Tooltip label="ลบออกจากกระดาน" side="top">
                          <button
                            type="button"
                            onClick={() => handleRemove(m)}
                            aria-label="ลบออกจากกระดาน"
                            className="h-7 w-7 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10 inline-flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </Tooltip>
                      </div>
                    ) : (
                      <Badge className="shrink-0">
                        {isSuspended ? 'ถูกระงับ' : getMemberRoleLabel(effectiveMemberRole)}
                      </Badge>
                    )}
                  </div>
                );
              })
            )}
            {isPrivateBoard && (
              <p className="text-[11px] text-muted text-center px-3 py-3 rounded-xl bg-elevated/50 border border-dashed border-line">
                กระดานอยู่ในโหมดส่วนตัว (เฉพาะคุณเท่านั้น) · เปลี่ยนเป็น “เพื่อนกลุ่ม” หรือ “สาธารณะ” เพื่อเพิ่มเพื่อนเข้าร่วม
              </p>
            )}
            {board.privacy === 'link' && uniqueMembers.length === 1 && (
              <p className="text-[11px] text-muted text-center px-3 py-3 rounded-xl bg-elevated/50 border border-dashed border-line">
                ยังไม่มีเพื่อนในกลุ่มนี้ · พิมพ์ชื่อผู้ใช้งานในระบบทางฝั่งซ้ายเพื่อเพิ่มเข้ากระดาน
              </p>
            )}
            {board.privacy === 'public' && uniqueMembers.length === 1 && (
              <p className="text-[11px] text-muted text-center px-3 py-3 rounded-xl bg-elevated/50 border border-dashed border-line">
                โหมดสาธารณะทุกคนในระบบเข้าใช้งานได้ทันที · พิมพ์ชื่อทางฝั่งซ้ายเพื่อเชิญหรือกำหนดสิทธิ์เฉพาะบุคคลได้
              </p>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
