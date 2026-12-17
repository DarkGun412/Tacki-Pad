import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Clock,
  Crown,
  LayoutGrid,
  Link2,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { setExternalMemberRevoked } from '../../services/externalInviteService';
import { setMemberSuspended } from '../../services/memberSuspensionService';
import {
  buildDirectoryMembers,
  DirectoryMember,
} from '../../utils/memberDirectory';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { useToast } from '../../contexts/ToastContext';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { openUserProfile } from '../profile/UserProfileModal';
import { formatRelativeTime } from '../../utils/format';

type MemberFilter = 'all' | 'core' | 'invited' | 'active' | 'pending' | 'revoked';

export const AllMembersView: React.FC = () => {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<MemberFilter>('all');
  const [localQuery, setLocalQuery] = useState('');
  const [toggleTarget, setToggleTarget] = useState<DirectoryMember | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const members = useMemo(
    () =>
      buildDirectoryMembers(
        ws.allWorkspaceUsers,
        ws.externalMembers,
        ws.boards,
        ws.suspendedMemberIds
      ),
    [ws.allWorkspaceUsers, ws.externalMembers, ws.boards, ws.suspendedMemberIds]
  );

  const stats = useMemo(() => {
    const total = members.length;
    const signedIn = members.filter((m) => m.hasSignedIn && !m.isRevoked).length;
    const invited = members.filter((m) => m.kind === 'invited').length;
    const revoked = members.filter((m) => m.isRevoked).length;
    const totalBoards = ws.boards.filter((b) => !b.isTrashed).length;
    return { total, signedIn, invited, revoked, totalBoards };
  }, [members, ws.boards]);

  const effectiveQuery = (localQuery || ws.search).trim().toLowerCase();

  const visibleMembers = useMemo(() => {
    return members.filter((m) => {
      if (filter === 'core' && m.kind !== 'owner' && m.kind !== 'core') return false;
      if (filter === 'invited' && m.kind !== 'invited') return false;
      if (filter === 'active' && (!m.hasSignedIn || m.isRevoked)) return false;
      if (filter === 'pending' && (m.hasSignedIn || m.isRevoked)) return false;
      if (filter === 'revoked' && !m.isRevoked) return false;
      if (!effectiveQuery) return true;
      return (
        m.displayName.toLowerCase().includes(effectiveQuery) ||
        m.handle.toLowerCase().includes(effectiveQuery) ||
        m.bio.toLowerCase().includes(effectiveQuery)
      );
    });
  }, [members, filter, effectiveQuery]);

  const handleConfirmToggleRevoke = async () => {
    if (!toggleTarget || toggleTarget.kind === 'owner' || actionBusy) return;
    const nextRevoked = !toggleTarget.isRevoked;
    setActionBusy(true);
    try {
      const targetKeys = [
        toggleTarget.uid,
        toggleTarget.memberId,
        ...toggleTarget.allUids,
      ];
      await Promise.all([
        setMemberSuspended(targetKeys, nextRevoked),
        toggleTarget.externalMember
          ? setExternalMemberRevoked(toggleTarget.externalMember.id, nextRevoked)
          : Promise.resolve(),
      ]);
      showToast({
        type: nextRevoked ? 'info' : 'success',
        title: nextRevoked
          ? `ระงับสิทธิ์บัญชี "${toggleTarget.displayName}" แล้ว`
          : `คืนสิทธิ์การใช้งานให้ "${toggleTarget.displayName}" แล้ว`,
      });
      setToggleTarget(null);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตสถานะสมาชิกได้' });
    } finally {
      setActionBusy(false);
    }
  };

  const filterChips: Array<{ id: MemberFilter; label: string; count: number }> = [
    { id: 'all', label: 'ทั้งหมด', count: stats.total },
    {
      id: 'core',
      label: 'สมาชิกหลัก',
      count: members.filter((m) => m.kind === 'owner' || m.kind === 'core').length,
    },
    { id: 'invited', label: 'สมาชิกรับเชิญ', count: stats.invited },
    { id: 'active', label: 'เข้าใช้งานแล้ว', count: stats.signedIn },
    {
      id: 'pending',
      label: 'ยังไม่เคยเข้าใช้',
      count: members.filter((m) => !m.hasSignedIn && !m.isRevoked).length,
    },
    ...(stats.revoked > 0
      ? [{ id: 'revoked' as const, label: 'ถูกระงับสิทธิ์', count: stats.revoked }]
      : []),
  ];

  return (
    <div className="space-y-6 section-enter">
      {/* Admin Summary Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-xl bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#5B6799] dark:text-[#96A2D4] border border-[#5B6799]/20 dark:border-[#96A2D4]/25 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted truncate">สมาชิกทั้งหมด</p>
            <p className="text-xl font-display font-extrabold text-ink tabular-nums leading-tight mt-0.5">
              {stats.total}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-xl bg-[#4D7A61]/12 dark:bg-[#84B399]/15 text-[#3A634C] dark:text-[#96C2A9] border border-[#4D7A61]/20 dark:border-[#84B399]/25 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted truncate">เข้าใช้งานแล้ว</p>
            <p className="text-xl font-display font-extrabold text-ink tabular-nums leading-tight mt-0.5">
              {stats.signedIn}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-xl bg-[#A88332]/12 dark:bg-[#D6B466]/15 text-[#8A6A22] dark:text-[#DFC178] border border-[#A88332]/20 dark:border-[#D6B466]/25 flex items-center justify-center shrink-0">
            <Link2 className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted truncate">สมาชิกรับเชิญ</p>
            <p className="text-xl font-display font-extrabold text-ink tabular-nums leading-tight mt-0.5">
              {stats.invited}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl card-3d-static flex items-center gap-3.5">
          <span className="w-10 h-10 rounded-xl bg-elevated border border-line text-ink flex items-center justify-center shrink-0">
            <LayoutGrid className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted truncate">กระดานในระบบ</p>
            <p className="text-xl font-display font-extrabold text-ink tabular-nums leading-tight mt-0.5">
              {stats.totalBoards}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Pills + Inline Search + Manage Invites Shortcut */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {filterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`h-8 px-3 rounded-full text-xs font-semibold border transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-transparent shadow-soft'
                    : 'bg-surface text-muted border-line hover:text-ink hover:bg-elevated'
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`text-[10.5px] tabular-nums ${
                    active ? 'opacity-80' : 'text-muted/80'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="ค้นหาชื่อสมาชิก..."
              aria-label="ค้นหาชื่อสมาชิก"
              className="w-full h-9 pl-8 pr-7 rounded-xl field-3d text-xs text-ink placeholder:text-muted/75 focus:outline-none"
            />
            {localQuery && (
              <button
                type="button"
                onClick={() => setLocalQuery('')}
                aria-label="ล้างคำค้นหา"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-muted hover:text-ink"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={<Link2 className="w-3.5 h-3.5" />}
            onClick={() => navigate('/dashboard?tab=settings&sub=invite-links')}
            className="shrink-0"
          >
            จัดการลิงก์เชิญ
          </Button>
        </div>
      </div>

      {/* Member Cards Grid */}
      {visibleMembers.length === 0 ? (
        <div className="py-12 px-4 text-center rounded-3xl border border-dashed border-line space-y-2">
          <Users className="w-7 h-7 mx-auto text-muted/60" />
          <p className="text-sm font-semibold text-ink">ไม่พบสมาชิกที่ตรงกับตัวกรอง</p>
          <p className="text-xs text-muted">ลองเลือกตัวกรองทั้งหมดหรือเปลี่ยนคำค้นหา</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {visibleMembers.map((member) => {
            const canOpenProfile = Boolean(member.uid);
            return (
              <div
                key={member.key}
                className={`p-4 rounded-2xl card-3d-static flex flex-col justify-between gap-3.5 transition-opacity ${
                  member.isRevoked ? 'opacity-70' : ''
                }`}
              >
                {/* Top Identity Row */}
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    disabled={!canOpenProfile}
                    onClick={() => {
                      if (!member.uid) return;
                      openUserProfile({
                        userId: member.uid,
                        displayName: member.displayName,
                        photoURL: member.photoURL,
                      });
                    }}
                    className={`relative shrink-0 rounded-full focus:outline-none ${
                      canOpenProfile ? 'cursor-pointer hover:scale-105 transition-transform' : 'cursor-default'
                    }`}
                    aria-label={canOpenProfile ? `ดูโปรไฟล์ของ ${member.displayName}` : undefined}
                  >
                    <Avatar name={member.displayName} src={member.photoURL} size="md" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {canOpenProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!member.uid) return;
                            openUserProfile({
                              userId: member.uid,
                              displayName: member.displayName,
                              photoURL: member.photoURL,
                            });
                          }}
                          className="text-sm font-display font-bold text-ink hover:underline truncate max-w-full text-left"
                        >
                          {member.displayName}
                        </button>
                      ) : (
                        <span className="text-sm font-display font-bold text-ink truncate">
                          {member.displayName}
                        </span>
                      )}

                      {member.kind === 'owner' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#A88332]/14 dark:bg-[#D6B466]/16 text-[#8A6A22] dark:text-[#DFC178] border border-[#A88332]/25 whitespace-nowrap shrink-0">
                          <Crown className="w-2.5 h-2.5" />
                          ผู้ดูแลระบบ
                        </span>
                      ) : member.isRevoked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25 whitespace-nowrap shrink-0">
                          <Ban className="w-2.5 h-2.5" />
                          ระงับสิทธิ์แล้ว
                        </span>
                      ) : member.kind === 'invited' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] border border-[#5B6799]/25 whitespace-nowrap shrink-0">
                          สมาชิกรับเชิญ
                        </span>
                      ) : member.kind === 'core' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-elevated text-muted border border-line whitespace-nowrap shrink-0">
                          สมาชิกหลัก
                        </span>
                      ) : null}
                    </div>

                    {member.handle && member.handle !== member.displayName && (
                      <p className="text-xs text-muted truncate mt-0.5">{member.handle}</p>
                    )}

                    {member.bio &&
                      member.bio !== member.handle &&
                      member.bio !== member.displayName && (
                        <p className="text-xs text-muted/85 truncate mt-1">{member.bio}</p>
                      )}
                  </div>
                </div>

                {/* Bottom Meta & Quick Actions */}
                <div className="pt-2.5 border-t border-line/60 flex items-center justify-between gap-2 text-[11px] text-muted">
                  <div className="flex items-center gap-3 min-w-0 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-medium text-ink/85 tabular-nums whitespace-nowrap">
                      <LayoutGrid className="w-3 h-3 text-muted shrink-0" />
                      {member.boardCount} กระดาน
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      {member.hasSignedIn && member.lastActiveAt ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span className="truncate">
                            อัปเดต {formatRelativeTime(member.lastActiveAt)}
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3 h-3 text-muted/70 shrink-0" />
                          <span>ยังไม่เคยเข้าสู่ระบบ</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {canOpenProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!member.uid) return;
                          openUserProfile({
                            userId: member.uid,
                            displayName: member.displayName,
                            photoURL: member.photoURL,
                          });
                        }}
                        className="h-7 px-2.5 rounded-lg bg-elevated/80 hover:bg-elevated border border-line/70 text-[11px] font-semibold text-ink transition-colors whitespace-nowrap"
                      >
                        โปรไฟล์
                      </button>
                    )}

                    {member.kind !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => setToggleTarget(member)}
                        title={member.isRevoked ? 'คืนสิทธิ์การใช้งาน' : 'ระงับสิทธิ์ชั่วคราว'}
                        className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                          member.isRevoked
                            ? 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/25 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {member.isRevoked ? (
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
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Owner-only footer note */}
      <div className="flex items-center gap-2 text-xs text-muted px-1">
        <ShieldCheck className="w-3.5 h-3.5 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
        <span>หน้านี้มองเห็นและจัดการได้เฉพาะผู้ดูแลระบบ (กันต์) เท่านั้น</span>
      </div>

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => !actionBusy && setToggleTarget(null)}
        onConfirm={() => void handleConfirmToggleRevoke()}
        loading={actionBusy}
        title={
          toggleTarget?.isRevoked
            ? `คืนสิทธิ์การใช้งานให้ "${toggleTarget.displayName}"?`
            : `ระงับสิทธิ์บัญชี "${toggleTarget?.displayName || ''}" ชั่วคราว?`
        }
        message={
          toggleTarget?.isRevoked
            ? 'สมาชิกท่านนี้จะสามารถเข้าสู่ระบบและใช้งานพื้นที่ทำงานได้ตามปกติอีกครั้ง'
            : 'สมาชิกท่านนี้จะไม่สามารถเข้าสู่ระบบได้จนกว่าคุณจะกดคืนสิทธิ์ให้ในภายหลัง'
        }
        confirmLabel={toggleTarget?.isRevoked ? 'คืนสิทธิ์การใช้งาน' : 'ระงับสิทธิ์ชั่วคราว'}
      />
    </div>
  );
};
