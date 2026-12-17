import React, {
  Suspense,
  createContext,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Board, BoardTemplate, DashboardSection, Folder, UserProfile } from '../types';
import { useAuth } from './AuthContext';
import { isGunSuperAdmin } from '../services/authService';
import { subscribeToWorkspaceUsers } from '../services/collabService';
import {
  ExternalMember,
  subscribeToExternalMembers,
} from '../services/externalInviteService';
import { subscribeToSuspendedMembers } from '../services/memberSuspensionService';
import { buildDirectoryMembers } from '../utils/memberDirectory';
import { useToast } from './ToastContext';
import { useBoards } from '../hooks/useBoards';
import {
  createFolder,
  deleteFolder,
  moveBoardToFolder,
  moveFolder,
  subscribeToFolders,
  updateFolder,
} from '../services/folderService';
import { deleteBoardPermanently, restoreBoard, trashBoard } from '../services/boardService';
import {
  FeedbackReport,
  subscribeToFeedbackReports,
} from '../services/feedbackService';
import { hasUnreadWhatsNew } from '../config/changelog';
import { CreateBoardModal } from '../components/board/CreateBoardModal';
import { FolderCustomizeModal } from '../components/board/FolderCustomizeModal';
import { MoveBoardDialog } from '../components/board/MoveBoardDialog';
import { BoardDragOverlay } from '../components/board/BoardDragController';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import type { DuplicateExportTab } from '../components/board/DuplicateExportModal';

const DuplicateExportModal = lazy(() =>
  import('../components/board/DuplicateExportModal').then((m) => ({
    default: m.DuplicateExportModal,
  }))
);

export interface DragPayload {
  type: 'folder' | 'board';
  id: string;
}

export const DRAG_MIME = 'application/x-tackipad-item';

interface WorkspaceContextValue {
  boards: Board[];
  folders: Folder[];
  loading: boolean;
  error: string | null;
  allBoardsRuleBlocked: boolean;
  favoriteIds: string[];
  toggleFavorite: (boardId: string) => Promise<void>;
  search: string;
  setSearch: (q: string) => void;
  tagFilter: string | null;
  setTagFilter: (tag: string | null) => void;
  allTags: Array<{ tag: string; count: number }>;
  section: DashboardSection;
  selectedFolderId: string | null;
  goToSection: (section: DashboardSection) => void;
  goToFolder: (folderId: string | null) => void;
  requestCreateBoard: (opts?: { folderId?: string | null; template?: BoardTemplate | null }) => void;
  requestNewFolder: (parentId: string | null) => void;
  requestRenameFolder: (folder: Folder) => void;
  requestDeleteFolder: (folder: Folder) => void;
  requestMoveBoard: (board: Board) => void;
  requestDuplicateExport: (board: Board, tab?: DuplicateExportTab) => void;
  requestTrashBoard: (board: Board) => void;
  requestDeleteBoard: (board: Board) => void;
  restoreBoardFromTrash: (board: Board) => Promise<void>;
  moveItem: (payload: DragPayload, targetFolderId: string | null) => Promise<void>;
  hasUnreadUpdates: boolean;
  markUpdatesSeen: () => void;
  feedbackReports: FeedbackReport[];
  openFeedbackCount: number;
  allWorkspaceUsers: UserProfile[];
  externalMembers: ExternalMember[];
  suspendedMemberIds: string[];
  allMembersCount: number;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

const SECTIONS: DashboardSection[] = [
  'home',
  'my-boards',
  'all-members',
  'all-boards',
  'shared',
  'public',
  'settings',
  'whats-new',
  'feedback',
  'recent',
  'favorites',
  'trash',
];

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, firebaseUser } = useAuth();
  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const { boards, favoriteIds, loading, error, allBoardsRuleBlocked, toggleFavorite } = useBoards();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // Dialog state
  const [createOpts, setCreateOpts] = useState<{
    folderId: string | null;
    template: BoardTemplate | null;
  } | null>(null);
  const [folderPrompt, setFolderPrompt] = useState<
    { mode: 'create'; parentId: string | null } | { mode: 'rename'; folder: Folder } | null
  >(null);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const [boardToMove, setBoardToMove] = useState<Board | null>(null);
  const [boardDupExport, setBoardDupExport] = useState<{
    board: Board;
    tab: DuplicateExportTab;
    open: boolean;
  } | null>(null);
  const [boardToTrash, setBoardToTrash] = useState<Board | null>(null);
  const [boardToDelete, setBoardToDelete] = useState<Board | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [hasUnreadUpdates, setHasUnreadUpdates] = useState(() => hasUnreadWhatsNew());
  const [feedbackReports, setFeedbackReports] = useState<FeedbackReport[]>([]);
  const [allWorkspaceUsers, setAllWorkspaceUsers] = useState<UserProfile[]>([]);
  const [externalMembers, setExternalMembers] = useState<ExternalMember[]>([]);
  const [suspendedMemberIds, setSuspendedMemberIds] = useState<string[]>([]);

  const markUpdatesSeen = useCallback(() => {
    setHasUnreadUpdates(false);
  }, []);

  // Only Gun (super-admin) subscribes to the full workspace member directory
  useEffect(() => {
    if (!isSuperAdmin) {
      setAllWorkspaceUsers([]);
      setExternalMembers([]);
      setSuspendedMemberIds([]);
      return;
    }
    const unsubUsers = subscribeToWorkspaceUsers(setAllWorkspaceUsers);
    const unsubExt = subscribeToExternalMembers(setExternalMembers);
    const unsubSuspended = subscribeToSuspendedMembers(setSuspendedMemberIds);
    return () => {
      unsubUsers();
      unsubExt();
      unsubSuspended();
    };
  }, [isSuperAdmin]);

  const allMembersCount = useMemo(() => {
    if (!isSuperAdmin) return 0;
    return buildDirectoryMembers(
      allWorkspaceUsers,
      externalMembers,
      boards,
      suspendedMemberIds
    ).length;
  }, [isSuperAdmin, allWorkspaceUsers, externalMembers, boards, suspendedMemberIds]);

  useEffect(() => {
    if (!profile?.uid) {
      setFeedbackReports([]);
      return;
    }
    return subscribeToFeedbackReports(setFeedbackReports);
  }, [profile?.uid]);

  const openFeedbackCount = useMemo(() => {
    if (profile?.role !== 'owner') return 0;
    return feedbackReports.filter((r) => r.status === 'open').length;
  }, [feedbackReports, profile?.role]);

  useEffect(() => {
    if (!profile?.uid) {
      setFolders([]);
      return;
    }
    return subscribeToFolders(profile.uid, setFolders, (err) =>
      showToast({ type: 'error', title: 'Could not load folders', description: err.message })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid]);

  const tabParam = searchParams.get('tab') as DashboardSection | null;
  const section: DashboardSection = tabParam && SECTIONS.includes(tabParam) ? tabParam : 'home';
  const folderParam = searchParams.get('folder');
  const selectedFolderId =
    folderParam && folders.some((f) => f.id === folderParam) ? folderParam : null;

  const goToSection = useCallback(
    (s: DashboardSection) => navigate(`/dashboard?tab=${s}`),
    [navigate]
  );
  const goToFolder = useCallback(
    (id: string | null) =>
      navigate(id ? `/dashboard?tab=my-boards&folder=${id}` : '/dashboard?tab=my-boards'),
    [navigate]
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    boards
      .filter((b) => !b.isTrashed)
      .forEach((b) => (b.tags || []).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [boards]);

  const fail = (title: string, err: unknown) =>
    showToast({
      type: 'error',
      title,
      description: err instanceof Error ? err.message : 'Please try again.',
    });

  const moveItem = useCallback(
    async (payload: DragPayload, targetFolderId: string | null) => {
      try {
        if (payload.type === 'board') {
          const board = boards.find((b) => b.id === payload.id);
          if (!board || (board.ownerId !== profile?.uid && !isSuperAdmin)) {
            showToast({ type: 'warning', title: 'เฉพาะเจ้าของกระดานเท่านั้นที่สามารถจัดระเบียบกระดานนี้ได้' });
            return;
          }
          if ((board.folderId ?? null) === targetFolderId) return;
          await moveBoardToFolder(board.id, targetFolderId);
          const targetName = targetFolderId
            ? folders.find((f) => f.id === targetFolderId)?.name || 'โฟลเดอร์'
            : 'พื้นที่ทำงานหลัก';
          showToast({
            type: 'success',
            title: `ย้าย "${board.title}" ไปที่ "${targetName}" แล้ว`,
            duration: 2400,
          });
        } else {
          const folder = folders.find((f) => f.id === payload.id);
          if (!folder || (folder.parentId ?? null) === targetFolderId) return;
          await moveFolder(folders, folder.id, targetFolderId);
          const targetName = targetFolderId
            ? folders.find((f) => f.id === targetFolderId)?.name || 'โฟลเดอร์'
            : 'พื้นที่ทำงานหลัก';
          showToast({
            type: 'success',
            title: `ย้ายโฟลเดอร์ "${folder.name}" ไปที่ "${targetName}" แล้ว`,
            duration: 2400,
          });
        }
      } catch (err) {
        fail('ไม่สามารถย้ายรายการได้', err);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boards, folders, profile?.uid, isSuperAdmin]
  );

  const restoreBoardFromTrash = useCallback(async (board: Board) => {
    try {
      await restoreBoard(board.id);
      showToast({ type: 'success', title: `กู้คืนกระดาน "${board.title}" แล้ว` });
    } catch (err) {
      fail('ไม่สามารถกู้คืนกระดานได้', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value: WorkspaceContextValue = {
    boards,
    folders,
    loading,
    error,
    allBoardsRuleBlocked,
    favoriteIds,
    toggleFavorite,
    search,
    setSearch,
    tagFilter,
    setTagFilter,
    allTags,
    section,
    selectedFolderId,
    goToSection,
    goToFolder,
    requestCreateBoard: (opts) =>
      setCreateOpts({ folderId: opts?.folderId ?? null, template: opts?.template ?? null }),
    requestNewFolder: (parentId) => setFolderPrompt({ mode: 'create', parentId }),
    requestRenameFolder: (folder) => setFolderPrompt({ mode: 'rename', folder }),
    requestDeleteFolder: setFolderToDelete,
    requestMoveBoard: setBoardToMove,
    requestDuplicateExport: (board, tab = 'duplicate') =>
      setBoardDupExport({ board, tab, open: true }),
    requestTrashBoard: setBoardToTrash,
    requestDeleteBoard: setBoardToDelete,
    restoreBoardFromTrash,
    moveItem,
    hasUnreadUpdates,
    markUpdatesSeen,
    feedbackReports,
    openFeedbackCount,
    allWorkspaceUsers,
    externalMembers,
    suspendedMemberIds,
    allMembersCount,
  };

  const runConfirm = async (fn: () => Promise<void>, ok: string, failTitle: string, done: () => void) => {
    setConfirmBusy(true);
    try {
      await fn();
      showToast({ type: 'info', title: ok });
      done();
    } catch (err) {
      fail(failTitle, err);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}

      {createOpts && (
        <CreateBoardModal
          isOpen
          onClose={() => setCreateOpts(null)}
          initialTemplate={createOpts.template}
          folderId={createOpts.folderId}
          onCreated={(id) => navigate(`/board/${id}`)}
        />
      )}

      <FolderCustomizeModal
        isOpen={folderPrompt !== null}
        mode={folderPrompt?.mode === 'rename' ? 'edit' : 'create'}
        initialName={folderPrompt?.mode === 'rename' ? folderPrompt.folder.name : ''}
        initialColor={folderPrompt?.mode === 'rename' ? folderPrompt.folder.color || 'graphite' : 'graphite'}
        initialIcon={folderPrompt?.mode === 'rename' ? folderPrompt.folder.icon ?? null : null}
        onClose={() => setFolderPrompt(null)}
        onSubmit={async ({ name, color, icon }) => {
          if (!folderPrompt || !profile) return;
          try {
            if (folderPrompt.mode === 'create') {
              await createFolder(name, folderPrompt.parentId, profile.uid, { color, icon });
              showToast({ type: 'success', title: 'สร้างโฟลเดอร์เรียบร้อยแล้ว' });
            } else {
              await updateFolder(folderPrompt.folder.id, { name, color, icon });
              showToast({ type: 'success', title: 'บันทึกการปรับแต่งโฟลเดอร์แล้ว' });
            }
            setFolderPrompt(null);
          } catch (err) {
            fail('ไม่สามารถบันทึกโฟลเดอร์ได้', err);
          }
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(folderToDelete)}
        onClose={() => setFolderToDelete(null)}
        loading={confirmBusy}
        title="ลบโฟลเดอร์นี้?"
        message={`โฟลเดอร์ "${folderToDelete?.name}" จะถูกลบ โดยกระดานและโฟลเดอร์ย่อยด้านในจะถูกย้ายขึ้นมา 1 ระดับและไม่ถูกลบ`}
        confirmLabel="ลบโฟลเดอร์"
        onConfirm={() =>
          folderToDelete &&
          runConfirm(
            async () => {
              await deleteFolder(folderToDelete, folders, boards);
              if (selectedFolderId === folderToDelete.id) goToFolder(folderToDelete.parentId);
            },
            'ลบโฟลเดอร์เรียบร้อยแล้ว',
            'ไม่สามารถลบโฟลเดอร์ได้',
            () => setFolderToDelete(null)
          )
        }
      />

      <BoardDragOverlay
        onDropBoard={(boardId, folderId) => {
          void moveItem({ type: 'board', id: boardId }, folderId);
        }}
      />

      <MoveBoardDialog
        key={boardToMove?.id}
        board={boardToMove}
        folders={folders}
        onClose={() => setBoardToMove(null)}
        onMove={async (board, folderId) => {
          try {
            await moveBoardToFolder(board.id, folderId);
          } catch (err) {
            fail('ไม่สามารถย้ายกระดานได้', err);
            throw err;
          }
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(boardToTrash)}
        onClose={() => setBoardToTrash(null)}
        loading={confirmBusy}
        title="ย้ายกระดานไปที่ถังขยะ?"
        message={`"${boardToTrash?.title}" จะถูกย้ายไปที่ถังขยะ คุณสามารถกด 'เลิกทำ' หรือกู้คืนได้ในภายหลัง`}
        confirmLabel="ย้ายไปถังขยะ"
        onConfirm={async () => {
          if (!boardToTrash) return;
          const target = boardToTrash;
          setConfirmBusy(true);
          try {
            await trashBoard(target.id);
            setBoardToTrash(null);
            showToast({
              type: 'info',
              title: 'ย้ายกระดานไปที่ถังขยะแล้ว',
              description: `"${target.title}"`,
              duration: 6500,
              action: {
                label: 'เลิกทำ',
                onClick: async () => {
                  try {
                    await restoreBoard(target.id);
                    showToast({
                      type: 'success',
                      title: `กู้คืนกระดาน "${target.title}" แล้ว`,
                      duration: 2400,
                    });
                  } catch (err) {
                    fail('ไม่สามารถกู้คืนกระดานได้', err);
                  }
                },
              },
            });
          } catch (err) {
            fail('ไม่สามารถย้ายกระดานไปถังขยะได้', err);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />

      {boardDupExport && (
        <Suspense fallback={null}>
          <DuplicateExportModal
            isOpen={boardDupExport.open}
            onClose={() => setBoardDupExport((prev) => (prev ? { ...prev, open: false } : null))}
            board={boardDupExport.board}
            folders={folders}
            initialTab={boardDupExport.tab}
            onDuplicated={(newId) => navigate(`/board/${newId}`)}
          />
        </Suspense>
      )}

      <ConfirmDialog
        isOpen={Boolean(boardToDelete)}
        onClose={() => setBoardToDelete(null)}
        loading={confirmBusy}
        title="ลบกระดานอย่างถาวร?"
        message={`"${boardToDelete?.title}" รวมถึงโพสต์และความคิดเห็นทั้งหมดในกระดานนี้จะถูกลบอย่างถาวร`}
        confirmLabel="ลบถาวร"
        onConfirm={() =>
          boardToDelete &&
          runConfirm(
            () => deleteBoardPermanently(boardToDelete.id),
            'ลบกระดานอย่างถาวรแล้ว',
            'ไม่สามารถลบกระดานได้',
            () => setBoardToDelete(null)
          )
        }
      />
    </WorkspaceContext.Provider>
  );
};

export const useWorkspace = () => {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
};
