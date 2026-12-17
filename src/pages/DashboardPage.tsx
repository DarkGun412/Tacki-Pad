import React, { Suspense, lazy, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  CopyPlus,
  FileDown,
  FolderInput,
  FolderPlus,
  Globe,
  LayoutGrid,
  Plus,
  Palette,
  Star,
  StarOff,
  Trash2,
  Users,
  ExternalLink,
  FolderOpen,
  Clock,
  X,
  Tag,
} from 'lucide-react';
import firestoreRulesRaw from '../../firestore.rules?raw';
import { useAuth } from '../contexts/AuthContext';
import { isGunSuperAdmin, isMatchingCurrentProfile } from '../services/authService';
import { useToast } from '../contexts/ToastContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { Board, BoardLayout, Folder, PrivacyLevel, normalizeBoardLayout } from '../types';
import { BOARD_TEMPLATES } from '../config/constants';
import { BoardIcon } from '../components/ui/BoardIcon';
import { BoardCard } from '../components/board/BoardCard';
import { BoardTable } from '../components/board/BoardTable';
import { FolderCard } from '../components/board/FolderCard';
import {
  DashboardToolbar,
  SortOption,
  ViewMode,
} from '../components/board/DashboardToolbar';
import { clearDragPayload, readDragPayload, writeDragPayload } from '../components/layout/FolderTree';
import { WhatsNewModalHost } from '../components/dashboard/WhatsNewModal';
import { BoardCardSkeleton } from '../components/ui/Skeleton';

const SettingsHubView = lazy(() =>
  import('../components/dashboard/SettingsHubView').then((m) => ({
    default: m.SettingsHubView,
  }))
);
const FriendsSection = lazy(() =>
  import('../components/dashboard/FriendsSection').then((m) => ({
    default: m.FriendsSection,
  }))
);
const AllMembersView = lazy(() =>
  import('../components/dashboard/AllMembersView').then((m) => ({
    default: m.AllMembersView,
  }))
);

const DashboardSectionFallback: React.FC = () => (
  <div className="space-y-4 py-2 animate-pulse" aria-hidden="true">
    <div className="h-12 w-full rounded-2xl bg-elevated/70" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <div className="h-32 rounded-2xl bg-elevated/60" />
      <div className="h-32 rounded-2xl bg-elevated/60" />
      <div className="h-32 rounded-2xl bg-elevated/60 hidden lg:block" />
    </div>
  </div>
);
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { useContextMenu } from '../components/ui/ContextMenu';
import { MenuItemDef } from '../components/ui/Popover';
import { countBoardsInFolder } from '../utils/folders';

const SECTION_META: Record<string, { title: string; subtitle: string }> = {
  home: { title: 'หน้าแรก', subtitle: 'เริ่มต้นวันใหม่ สานต่อไอเดีย หรือสร้างสิ่งใหม่ได้ทันที' },
  'my-boards': { title: 'พื้นที่ทำงานของฉัน', subtitle: 'กระดานและโฟลเดอร์ทั้งหมดที่คุณเป็นเจ้าของ' },
  'all-members': { title: 'สมาชิกทั้งหมด', subtitle: 'รายชื่อสมาชิกทั้งหมดในระบบ TackiPad พร้อมสถานะการใช้งานและจำนวนกระดาน — เฉพาะสิทธิ์ผู้ดูแล' },
  'all-boards': { title: 'กระดานของทุกคน', subtitle: 'รวมกระดานทั้งหมดของสมาชิกทุกคนในระบบ (สาธารณะ เพื่อนกลุ่ม และส่วนตัว) — เฉพาะสิทธิ์ผู้ดูแล' },
  shared: { title: 'กระดานที่แชร์กับฉัน', subtitle: 'กระดานที่สมาชิกท่านอื่นเชิญคุณเข้าร่วม และรายชื่อเพื่อนของคุณ' },
  public: { title: 'กระดานสาธารณะ', subtitle: 'รวมเฉพาะกระดานที่เปิดการเข้าถึงแบบสาธารณะทั้งหมดในระบบ' },
  settings: { title: 'การตั้งค่า', subtitle: 'จัดการโปรไฟล์ ความปลอดภัย การอัปเดตของเว็บ ความคิดเห็น และคู่มือเบื้องต้น' },
  'whats-new': { title: 'การตั้งค่า', subtitle: 'จัดการโปรไฟล์ ความปลอดภัย การอัปเดตของเว็บ ความคิดเห็น และคู่มือเบื้องต้น' },
  feedback: { title: 'การตั้งค่า', subtitle: 'จัดการโปรไฟล์ ความปลอดภัย การอัปเดตของเว็บ ความคิดเห็น และคู่มือเบื้องต้น' },
  recent: { title: 'กิจกรรมล่าสุด', subtitle: 'กระดานที่มีการอัปเดตและใช้งานล่าสุด' },
  favorites: { title: 'รายการโปรด', subtitle: 'กระดานที่คุณติดดาวไว้เพื่อเข้าถึงอย่างรวดเร็ว' },
  trash: { title: 'ถังขยะ', subtitle: 'กู้คืนกระดานหรือลบออกจากระบบอย่างถาวร' },
};

const SectionTitle: React.FC<{
  children: React.ReactNode;
  count?: number;
  action?: React.ReactNode;
  stackActionOnMobile?: boolean;
}> = ({
  children,
  count,
  action,
  stackActionOnMobile = false,
}) => (
  <div
    className={`flex ${
      stackActionOnMobile ? 'flex-col sm:flex-row sm:items-center' : 'items-center'
    } justify-between gap-2.5 sm:gap-3 mb-3`}
  >
    <h2 className="text-lg sm:text-xl font-display font-semibold text-ink min-w-0 truncate">
      {children}
      {typeof count === 'number' && (
        <span className="ml-2 text-sm font-normal text-muted tabular-nums">{count}</span>
      )}
    </h2>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const DashboardPage: React.FC = () => {
  const { profile, firebaseUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ws = useWorkspace();
  const ctx = useContextMenu();

  const [layoutFilter, setLayoutFilter] = useState<BoardLayout | 'all'>('all');
  const [privacyFilter, setPrivacyFilter] = useState<PrivacyLevel | 'all'>('all');
  const [rulesCopied, setRulesCopied] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>(
    () => (localStorage.getItem('tackipad_view') as ViewMode) || 'grid'
  );
  const [dropFolderId, setDropFolderId] = useState<string | null>(null);

  const uid = profile?.uid;
  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);
  const canManageBoard = (b: Board) =>
    isSuperAdmin ||
    b.ownerId === uid ||
    isMatchingCurrentProfile(profile, b.ownerId, b.ownerName, false);
  const q = ws.search.trim().toLowerCase();
  const searching = Boolean(q || ws.tagFilter);
  const section = ws.section;
  const meta = SECTION_META[section] || SECTION_META.home;

  const currentFolder = ws.folders.find((f) => f.id === ws.selectedFolderId) || null;
  const title = section === 'my-boards' && currentFolder ? currentFolder.name : meta.title;

  const changeView = (v: ViewMode) => {
    setViewMode(v);
    localStorage.setItem('tackipad_view', v);
  };

  /* ---------- Filter & Sort Boards ---------- */
  const boards = useMemo(() => {
    let list = ws.boards;

    if (section === 'trash') {
      list = list.filter((b) => canManageBoard(b) && b.isTrashed);
    } else {
      list = list.filter((b) => !b.isTrashed);

      if (section === 'my-boards') {
        list = list.filter((b) => b.ownerId === uid);
        if (ws.selectedFolderId) {
          list = list.filter((b) => b.folderId === ws.selectedFolderId);
        }
      } else if (section === 'all-boards') {
        if (!isSuperAdmin) {
          list = list.filter((b) => b.ownerId === uid || b.privacy === 'public');
        } else if (privacyFilter !== 'all') {
          list = list.filter((b) => b.privacy === privacyFilter);
        }
      } else if (section === 'shared') {
        list = list.filter((b) => {
          if (b.ownerId === uid) return false;
          if (uid && b.removedUserIds?.includes(uid)) return false;
          if (uid && b.suspendedUserIds?.includes(uid)) return false;
          if (isSuperAdmin) return b.privacy !== 'private';
          return (
            b.privacy !== 'private' &&
            (b.privacy === 'public' || (b.privacy === 'link' && b.memberIds.includes(uid || '')))
          );
        });
      } else if (section === 'public') {
        list = list.filter((b) => b.privacy === 'public');
      } else if (section === 'favorites') {
        list = list.filter((b) => b.isFavorite);
      } else if (section === 'recent') {
        list = [...list].sort((a, b) => (b.lastViewedAt || b.updatedAt) - (a.lastViewedAt || a.updatedAt));
      }
    }

    if (ws.tagFilter) {
      list = list.filter((b) => (b.tags || []).includes(ws.tagFilter!));
    }
    if (layoutFilter !== 'all') {
      list = list.filter((b) => normalizeBoardLayout(b.layout) === layoutFilter);
    }
    if (q) {
      list = list.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q) ||
          (b.ownerName || '').toLowerCase().includes(q) ||
          (b.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    const sorted = [...list];
    if (sortBy === 'updated') sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    else if (sortBy === 'created') sorted.sort((a, b) => b.createdAt - a.createdAt);
    else if (sortBy === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === 'posts') sorted.sort((a, b) => (b.postCount || 0) - (a.postCount || 0));

    return sorted;
  }, [ws.boards, ws.tagFilter, ws.selectedFolderId, section, uid, isSuperAdmin, privacyFilter, layoutFilter, q, sortBy]);

  const visibleFolders = useMemo(() => {
    if (section !== 'home' && section !== 'my-boards') return [];
    if (ws.tagFilter) return [];
    if (q) return ws.folders.filter((f) => f.name.toLowerCase().includes(q));
    if (section === 'home') return ws.folders.filter((f) => !f.parentId || !ws.folders.some((p) => p.id === f.parentId));
    return ws.folders.filter((f) =>
      ws.selectedFolderId
        ? f.parentId === ws.selectedFolderId
        : !f.parentId || !ws.folders.some((p) => p.id === f.parentId)
    );
  }, [ws.folders, ws.selectedFolderId, ws.tagFilter, section, q]);

  /* ---------- Menus ---------- */
  const boardMenu = (x: number, y: number, board: Board) => {
    const owner = canManageBoard(board);
    const items: MenuItemDef[] = board.isTrashed
      ? [
          { label: 'กู้คืนกระดาน', icon: <Plus className="w-4 h-4" />, onClick: () => ws.restoreBoardFromTrash(board) },
          ...(owner
            ? ([
                { label: 'ลบออกจากระบบถาวร', icon: <Trash2 className="w-4 h-4" />, danger: true, onClick: () => ws.requestDeleteBoard(board) },
              ] as MenuItemDef[])
            : []),
        ]
      : [
          { label: 'เปิดกระดาน', icon: <ExternalLink className="w-4 h-4" />, onClick: () => navigate(`/board/${board.id}`) },
          {
            label: board.isFavorite ? 'ลบจากรายการโปรด' : 'เพิ่มในรายการโปรด',
            icon: board.isFavorite ? <StarOff className="w-4 h-4" /> : <Star className="w-4 h-4" />,
            onClick: () => ws.toggleFavorite(board.id),
          },
          {
            label: 'คัดลอกลิงก์',
            icon: <Copy className="w-4 h-4" />,
            onClick: async () => {
              try {
                await navigator.clipboard.writeText(`${window.location.origin}/board/${board.id}`);
                showToast({ type: 'success', title: 'คัดลอกลิงก์กระดานแล้ว', duration: 2200 });
              } catch {
                showToast({ type: 'error', title: 'ไม่สามารถคัดลอกลิงก์ได้' });
              }
            },
          },
          { label: '', divider: true },
          {
            label: 'ทำสำเนากระดาน…',
            icon: <CopyPlus className="w-4 h-4" />,
            onClick: () => ws.requestDuplicateExport(board, 'duplicate'),
          },
          {
            label: 'ส่งออก / พิมพ์ PDF…',
            icon: <FileDown className="w-4 h-4" />,
            onClick: () => ws.requestDuplicateExport(board, 'export'),
          },
          ...(owner
            ? ([
                { label: '', divider: true },
                { label: 'ย้ายไปโฟลเดอร์…', icon: <FolderInput className="w-4 h-4" />, onClick: () => ws.requestMoveBoard(board) },
                { label: 'ย้ายไปถังขยะ', icon: <Trash2 className="w-4 h-4" />, danger: true, onClick: () => ws.requestTrashBoard(board) },
              ] as MenuItemDef[])
            : []),
        ];
    ctx.openAt(x, y, items);
  };

  const folderMenu = (e: React.MouseEvent, folder: Folder) =>
    ctx.open(e, [
      { label: 'เปิดโฟลเดอร์', icon: <FolderOpen className="w-4 h-4" />, onClick: () => ws.goToFolder(folder.id) },
      { label: 'สร้างกระดานที่นี่', icon: <LayoutGrid className="w-4 h-4" />, onClick: () => ws.requestCreateBoard({ folderId: folder.id }) },
      { label: 'สร้างโฟลเดอร์ย่อย', icon: <FolderPlus className="w-4 h-4" />, onClick: () => ws.requestNewFolder(folder.id) },
      { label: '', divider: true },
      { label: 'ปรับแต่งสี & ไอคอน', icon: <Palette className="w-4 h-4" />, onClick: () => ws.requestRenameFolder(folder) },
      { label: 'ลบโฟลเดอร์', icon: <Trash2 className="w-4 h-4" />, danger: true, onClick: () => ws.requestDeleteFolder(folder) },
    ]);

  const delay = (ms: number): React.CSSProperties =>
    ({ '--delay': `${ms}ms` }) as React.CSSProperties;

  /* ---------- Renderers ---------- */
  const renderFolders = () => (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6 gap-3">
      {visibleFolders.map((f, idx) => (
        <div
          key={f.id}
          style={delay(Math.min(idx * 35, 210))}
          className="section-enter"
        >
          <FolderCard
            name={f.name}
            boardCount={countBoardsInFolder(ws.folders, ws.boards.filter((b) => b.ownerId === uid), f.id)}
            subfolderCount={ws.folders.filter((x) => x.parentId === f.id).length}
            color={f.color}
            icon={f.icon}
            dropActive={dropFolderId === f.id}
            onOpen={() => ws.goToFolder(f.id)}
            onCustomize={() => ws.requestRenameFolder(f)}
            onContextMenu={(e) => folderMenu(e, f)}
            draggableProps={{
              ...({
                'data-board-drop-folder': f.id,
                'data-board-drop-label': f.name,
              } as Record<string, string>),
              draggable: true,
              onDragStart: (e) => {
                writeDragPayload(e as unknown as React.DragEvent, { type: 'folder', id: f.id });
              },
              onDragEnd: () => {
                clearDragPayload();
                setDropFolderId(null);
              },
              onDragOver: (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDropFolderId(f.id);
              },
              onDragLeave: (e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDropFolderId((cur) => (cur === f.id ? null : cur));
                }
              },
              onDrop: (e) => {
                e.preventDefault();
                setDropFolderId(null);
                const payload = readDragPayload(e as unknown as React.DragEvent);
                clearDragPayload();
                if (payload) ws.moveItem(payload, f.id);
              },
            }}
          />
        </div>
      ))}
    </div>
  );

  const renderBoards = (list: Board[], mode: ViewMode = viewMode) =>
    mode === 'list' ? (
      <div key="list" className="tab-enter">
        <BoardTable boards={list} onMenu={boardMenu} />
      </div>
    ) : (
      <div
        key="grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 tab-enter"
      >
        {list.map((b, idx) => (
          <div
            key={b.id}
            style={delay(Math.min(idx * 40, 240))}
            className="section-enter"
          >
            <BoardCard
              board={b}
              currentUserId={uid}
              canManage={canManageBoard(b)}
              onToggleFavorite={ws.toggleFavorite}
              onTrash={ws.requestTrashBoard}
              onRestore={ws.restoreBoardFromTrash}
              onDeletePermanent={ws.requestDeleteBoard}
              onMenu={boardMenu}
            />
          </div>
        ))}
      </div>
    );

  const emptyState = () => {
    const map: Record<string, { icon: React.ReactNode; t: string; d: string }> = {
      home: { icon: <LayoutGrid className="w-7 h-7" />, t: 'สร้างกระดานแรกของคุณ', d: 'จัดระเบียบการระดมความคิด มูดบอร์ด แผนงาน และโน้ตของทีมในพื้นที่ภาพเดียว' },
      'my-boards': { icon: <LayoutGrid className="w-7 h-7" />, t: currentFolder ? 'โฟลเดอร์นี้ยังว่างอยู่' : 'ยังไม่มีกระดานในพื้นที่นี้', d: 'สร้างกระดานใหม่หรือลากกระดานที่มีอยู่เข้ามาในโฟลเดอร์นี้' },
      'all-boards': { icon: <LayoutGrid className="w-7 h-7" />, t: 'ไม่พบกระดานในหมวดนี้', d: 'กระดานทั้งหมดของสมาชิกทุกคนในระบบจะแสดงรวมไว้ที่นี่' },
      shared: { icon: <Users className="w-7 h-7" />, t: 'ยังไม่มีกระดานที่แชร์กับคุณ', d: 'เมื่อมีเพื่อนร่วมงานเชิญคุณเข้าร่วมบอร์ด กระดานจะปรากฏที่นี่' },
      public: { icon: <Globe className="w-7 h-7" />, t: 'ยังไม่มีกระดานสาธารณะ', d: 'กระดานที่เปิดความเป็นส่วนตัวเป็น "สาธารณะ" จะแสดงรวมไว้ที่นี่' },
      recent: { icon: <Clock className="w-7 h-7" />, t: 'ไม่มีกิจกรรมล่าสุด', d: 'กระดานที่คุณสร้างหรือเปิดดูจะแสดงที่นี่' },
      favorites: { icon: <Star className="w-7 h-7" />, t: 'ยังไม่มีกระดานในรายการโปรด', d: 'คลิกไอคอนรูปดาวบนการ์ดบอร์ดใดๆ เพื่อปักหมุดไว้ที่นี่' },
      trash: { icon: <Trash2 className="w-7 h-7" />, t: 'ถังขยะว่างเปล่า', d: 'กระดานที่คุณย้ายลงถังขยะจะแสดงที่นี่' },
    };
    const base = map[section] || { icon: <LayoutGrid className="w-7 h-7" />, t: 'ไม่มีข้อมูล', d: '' };

    if (searching) {
      return (
        <EmptyState
          icon={<LayoutGrid className="w-7 h-7" />}
          title="ไม่พบกระดานที่ตรงกับเงื่อนไข"
          description="ลองค้นหาด้วยคำอื่น แท็ก หรือเปลี่ยนตัวกรองเลย์เอาต์"
          actionLabel="ล้างตัวกรอง"
          onAction={() => {
            ws.setSearch('');
            ws.setTagFilter(null);
            setLayoutFilter('all');
          }}
        />
      );
    }
    return (
      <EmptyState
        icon={base.icon}
        title={base.t}
        description={base.d}
        actionLabel={
          section === 'trash' || section === 'shared' || section === 'public' || section === 'all-boards'
            ? undefined
            : 'สร้างกระดาน'
        }
        onAction={() => ws.requestCreateBoard({ folderId: ws.selectedFolderId })}
      />
    );
  };

  const showToolbar = section !== 'home' || searching;
  const canCreate = section === 'home' || section === 'my-boards';

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-[28px] font-display font-bold text-ink truncate">
            {section === 'home' && profile ? `ยินดีต้อนรับ ${profile.displayName.split(' ')[0]}` : title}
          </h1>
          <p className="text-sm text-muted mt-1">
            {section === 'my-boards' && currentFolder
              ? `${boards.length} กระดานในโฟลเดอร์นี้`
              : meta.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {canCreate && (
            <Button
              variant="outline"
              size="md"
              icon={<FolderPlus className="w-4 h-4" />}
              onClick={() => ws.requestNewFolder(ws.selectedFolderId)}
              className="flex-1 sm:flex-initial"
            >
              สร้างโฟลเดอร์
            </Button>
          )}
          {canCreate && (
            <Button
              size="md"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => ws.requestCreateBoard({ folderId: ws.selectedFolderId })}
              className="flex-1 sm:flex-initial"
            >
              สร้างกระดานใหม่
            </Button>
          )}
        </div>
      </div>

      {/* Active filters */}
      {(q || (ws.tagFilter && section !== 'settings' && section !== 'whats-new' && section !== 'feedback' && section !== 'all-members')) && (
        <div className="flex flex-wrap items-center gap-2 -mt-4">
          {q && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated border border-line text-xs text-ink">
              ค้นหา: “{ws.search}”
              <button aria-label="ล้างการค้นหา" onClick={() => ws.setSearch('')}>
                <X className="w-3 h-3 text-muted" />
              </button>
            </span>
          )}
          {ws.tagFilter && section !== 'settings' && section !== 'whats-new' && section !== 'feedback' && section !== 'all-members' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-elevated border border-line text-xs text-ink">
              <Tag className="w-3 h-3" /> {ws.tagFilter}
              <button aria-label="ล้างแท็ก" onClick={() => ws.setTagFilter(null)}>
                <X className="w-3 h-3 text-muted" />
              </button>
            </span>
          )}
        </div>
      )}

      {ws.error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-500">
          {ws.error}
        </div>
      )}

      {section === 'settings' || section === 'whats-new' || section === 'feedback' ? (
        <Suspense fallback={<DashboardSectionFallback />}>
          <SettingsHubView
            defaultSub={
              section === 'whats-new'
                ? 'updates'
                : section === 'feedback'
                ? 'feedback'
                : 'profile'
            }
          />
        </Suspense>
      ) : section === 'all-members' ? (
        isSuperAdmin ? (
          <Suspense fallback={<DashboardSectionFallback />}>
            <AllMembersView />
          </Suspense>
        ) : (
          <EmptyState
            icon={<Users className="w-6 h-6" />}
            title="เฉพาะผู้ดูแลระบบเท่านั้น"
            description="หน้านี้จำกัดสิทธิ์การเข้าถึงเฉพาะผู้ดูแลระบบของ TackiPad"
            actionLabel="กลับไปหน้าแรก"
            onAction={() => ws.goToSection('home')}
          />
        )
      ) : ws.loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <BoardCardSkeleton key={i} />
          ))}
        </div>
      ) : section === 'home' && !searching ? (
        /* ---------- Home ---------- */
        <>
          <section style={delay(45)} className="section-enter">
            <SectionTitle>เริ่มต้นด้วยแม่แบบยอดนิยม</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {BOARD_TEMPLATES.map((tpl, idx) => {
                const isBlank = tpl.id === 'blank' || idx === 0;
                return (
                  <div
                    key={tpl.id}
                    style={delay(60 + idx * 35)}
                    className={`section-enter ${isBlank ? 'col-span-2 md:col-span-1' : ''}`}
                  >
                    <button
                      onClick={() => ws.requestCreateBoard({ template: tpl })}
                      className={`group w-full h-full text-left p-3.5 rounded-2xl card-3d ${
                        isBlank ? 'flex items-center gap-3 md:block' : ''
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl bg-elevated/80 group-hover:bg-elevated flex items-center justify-center shrink-0 transition-colors ${
                          isBlank ? 'md:mb-2.5' : 'mb-2.5'
                        }`}
                      >
                        <BoardIcon name={tpl.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink truncate">{tpl.name}</p>
                        <p className="text-xs text-muted mt-0.5 line-clamp-2">{tpl.description}</p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {visibleFolders.length > 0 && (
            <section style={delay(110)} className="section-enter">
              <SectionTitle count={visibleFolders.length}>โฟลเดอร์</SectionTitle>
              {renderFolders()}
            </section>
          )}

          {boards.length === 0 ? (
            emptyState()
          ) : (
            <>
              <section style={delay(160)} className="section-enter">
                <SectionTitle
                  action={
                    <Button variant="ghost" size="sm" onClick={() => ws.goToSection('my-boards')}>
                      ดูทั้งหมด
                    </Button>
                  }
                >
                  กระดานล่าสุด
                </SectionTitle>
                {renderBoards(boards.slice(0, 4), 'grid')}
              </section>

              <section style={delay(210)} className="section-enter">
                <SectionTitle
                  action={
                    <Button variant="ghost" size="sm" onClick={() => ws.goToSection('recent')}>
                      ดูทั้งหมด
                    </Button>
                  }
                >
                  กิจกรรมล่าสุด
                </SectionTitle>
                <BoardTable boards={boards.slice(0, 8)} onMenu={boardMenu} />
              </section>
            </>
          )}
        </>
      ) : (
        /* ---------- Other sections ---------- */
        <>
          {section === 'shared' && (
            <Suspense fallback={<div className="h-24 rounded-2xl bg-elevated/60 animate-pulse" />}>
              <FriendsSection searchQuery={ws.search} />
            </Suspense>
          )}

          {section === 'all-boards' && isSuperAdmin && ws.allBoardsRuleBlocked && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#A67C37]/10 dark:bg-[#D4B06A]/12 border border-[#A67C37]/30 dark:border-[#D4B06A]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 -mt-2">
              <div className="flex items-start gap-3 min-w-0">
                <AlertTriangle className="w-5 h-5 text-[#8C6526] dark:text-[#D4B06A] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-display font-bold text-ink">
                    ต้องอัปเดต Firestore Rules บน Firebase Console เพื่อดูทุกกระดาน (รวมถึงกระดานส่วนตัวและกระดานที่ถูกลบสิทธิ์ออก)
                  </p>
                  <p className="text-xs text-muted leading-relaxed">
                    ขณะนี้ฐานข้อมูลยังใช้กฎเวอร์ชันเดิมอยู่ จึงซ่อนกระดานส่วนตัวและกระดานเพื่อนกลุ่มที่คุณถูกลบสิทธิ์ออก กดคัดลอก Rules ด้านขวาแล้วนำไปวางใน Firebase Console → Firestore Database → Rules → Publish แล้วรีเฟรชหน้าเว็บได้เลยครับ
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                icon={rulesCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(firestoreRulesRaw.replace(/^\uFEFF/, ''));
                    setRulesCopied(true);
                    showToast({
                      type: 'success',
                      title: 'คัดลอก Firestore Rules ล่าสุดแล้ว!',
                      description: 'นำไปวางใน Firebase Console → Firestore Database → Rules แล้วกด Publish',
                    });
                    window.setTimeout(() => setRulesCopied(false), 2500);
                  } catch {
                    showToast({ type: 'error', title: 'ไม่สามารถคัดลอกได้ กรุณาเปิดไฟล์ firestore.rules' });
                  }
                }}
                className="shrink-0 self-start sm:self-center"
              >
                {rulesCopied ? 'คัดลอกแล้ว' : 'คัดลอก Firestore Rules'}
              </Button>
            </div>
          )}

          {section === 'all-boards' && isSuperAdmin && (
            <div className="flex flex-wrap items-center gap-1.5 -mt-3">
              {(
                [
                  { id: 'all', label: 'ทั้งหมด' },
                  { id: 'public', label: 'สาธารณะ' },
                  { id: 'link', label: 'เพื่อนกลุ่ม' },
                  { id: 'private', label: 'ส่วนตัว' },
                ] as const
              ).map((chip) => {
                const active = privacyFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setPrivacyFilter(chip.id)}
                    className={`h-8 px-3.5 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-transparent shadow-soft'
                        : 'bg-surface text-muted border-line hover:text-ink hover:bg-elevated'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          )}

          {visibleFolders.length > 0 && (
            <section style={delay(45)} className="section-enter">
              <SectionTitle count={visibleFolders.length}>โฟลเดอร์</SectionTitle>
              {renderFolders()}
            </section>
          )}

          <section style={delay(visibleFolders.length > 0 || section === 'shared' ? 100 : 45)} className="section-enter">
            <SectionTitle
              count={boards.length}
              stackActionOnMobile={showToolbar}
              action={showToolbar ? (
                <DashboardToolbar
                  layoutFilter={layoutFilter}
                  onLayoutFilter={setLayoutFilter}
                  sortBy={sortBy}
                  onSort={setSortBy}
                  viewMode={viewMode}
                  onViewMode={changeView}
                />
              ) : undefined}
            >
              {section === 'my-boards' || searching ? 'กระดาน' : meta.title}
            </SectionTitle>
            {boards.length === 0 ? (
              visibleFolders.length > 0 && !searching ? (
                <p className="text-sm text-muted py-6">ยังไม่มีกระดานในตำแหน่งนี้</p>
              ) : (
                emptyState()
              )
            ) : (
              renderBoards(boards)
            )}
          </section>
        </>
      )}

      {ctx.element}
      <WhatsNewModalHost isHomeSection={section === 'home'} />
    </div>
  );
};
