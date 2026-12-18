import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { useAccessibility } from '../contexts/AccessibilityContext';
import {
  BoardLayout,
  BoardMilestone,
  Folder,
  Post,
  ReactionType,
  WhiteboardElement,
  normalizeBoardLayout,
} from '../types';
import {
  getBoardAccentButtonVars,
  resolveBackgroundTintHex,
  resolveBoardAccentTheme,
  resolveBoardBackground,
} from '../config/boardBackgrounds';
import { updateBoard } from '../services/boardService';
import {
  createPost,
  deletePost,
  updatePost,
} from '../services/postService';
import { canManagePost } from '../services/authService';
import { subscribeToFolders } from '../services/folderService';
import { toggleReaction } from '../services/collabService';
import {
  BoardChatMessage,
  subscribeToBoardChat,
} from '../services/boardChatService';
import {
  playNotificationSound,
  setActiveOpenBoardChat,
} from '../utils/notificationSound';
import { useBoardWorkspace } from '../hooks/useBoardWorkspace';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
  BoardPostSortOrder,
  BoardPostTypeFilter,
  BoardToolbar,
  Crumb,
  HORIZONTAL_TOOLBAR_COMPACT_OUTER,
  MOBILE_HORIZONTAL_TOOLBAR_COMPACT_OUTER,
  TABLET_HORIZONTAL_TOOLBAR_COMPACT_OUTER,
  TABLET_VERTICAL_TOOLBAR_COMPACT_OUTER,
  TABLET_VERTICAL_TOOLBAR_EXPANDED_OUTER,
  TOOLBAR_POSITION_OPTIONS,
  ToolbarPosition,
  VERTICAL_TOOLBAR_COMPACT_OUTER,
  VERTICAL_TOOLBAR_EXPANDED_OUTER,
} from '../components/board/BoardToolbar';
import { MasonryLayout } from '../components/board/layouts/MasonryLayout';
import { ColumnLayout } from '../components/board/layouts/ColumnLayout';
import type { TimelineNotePayload } from '../components/board/layouts/TimelineLayout';
import type { CalendarNotePayload } from '../components/board/layouts/CalendarNoteModal';
import type { BoardBackgroundPreviewState } from '../components/board/BoardSettingsModal';
import type { DuplicateExportTab } from '../components/board/DuplicateExportModal';
import {
  diffDateKeysInDays,
  getPostCalendarDate,
  getPostCalendarEndDate,
  shiftDateKeyByDays,
  toLocalDateKey,
} from '../utils/calendarDates';
import {
  CalendarDraftPrefill,
  MAX_POST_DRAFTS,
  PostDraft,
  createDraftFromPost,
  createEmptyDraft,
} from '../utils/postDrafts';
import { BoardBackgroundLayer } from '../components/board/BoardBackgroundLayer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Tooltip } from '../components/ui/Tooltip';
import { TackiPageLoader } from '../components/ui/Logo';
import { getFolderPath } from '../utils/folders';

const WhiteboardCanvas = lazy(() =>
  import('../components/board/layouts/WhiteboardCanvas').then((m) => ({
    default: m.WhiteboardCanvas,
  }))
);
const TimelineLayout = lazy(() =>
  import('../components/board/layouts/TimelineLayout').then((m) => ({
    default: m.TimelineLayout,
  }))
);
const CalendarLayout = lazy(() =>
  import('../components/board/layouts/CalendarLayout').then((m) => ({
    default: m.CalendarLayout,
  }))
);
const BoardChatPanel = lazy(() =>
  import('../components/board/BoardChatPanel').then((m) => ({
    default: m.BoardChatPanel,
  }))
);
const CreatePostModal = lazy(() =>
  import('../components/board/CreatePostModal').then((m) => ({
    default: m.CreatePostModal,
  }))
);
const PostDetailModal = lazy(() =>
  import('../components/board/PostDetailModal').then((m) => ({
    default: m.PostDetailModal,
  }))
);
const ShareBoardModal = lazy(() =>
  import('../components/board/ShareBoardModal').then((m) => ({
    default: m.ShareBoardModal,
  }))
);
const BoardSettingsModal = lazy(() =>
  import('../components/board/BoardSettingsModal').then((m) => ({
    default: m.BoardSettingsModal,
  }))
);
const DuplicateExportModal = lazy(() =>
  import('../components/board/DuplicateExportModal').then((m) => ({
    default: m.DuplicateExportModal,
  }))
);

const BoardViewFallback: React.FC = () => (
  <div className="flex-1 min-h-[240px] flex items-center justify-center p-8" aria-hidden="true">
    <div className="w-7 h-7 rounded-full border-2 border-ink/15 border-t-ink/60 animate-spin" />
  </div>
);

const DEFAULT_COLUMNS = ['รอดำเนินการ', 'กำลังทำ', 'เสร็จสิ้น'];
const BOARD_MIN_LOADER_MS = 600;
const BOARD_ASSET_PRELOAD_CAP_MS = 650;

const VALID_BOARD_LAYOUTS: ReadonlySet<BoardLayout> = new Set([
  'masonry',
  'column',
  'whiteboard',
  'timeline',
  'calendar',
]);

function getUserBoardViewKey(userId: string | undefined, boardId: string): string {
  return `tackipad_board_view_${userId || 'guest'}_${boardId}`;
}

function readSavedUserBoardView(
  userId: string | undefined,
  boardId: string
): BoardLayout | null {
  try {
    const raw = localStorage.getItem(getUserBoardViewKey(userId, boardId));
    if (raw === 'freeform') return 'whiteboard';
    if (raw && VALID_BOARD_LAYOUTS.has(raw as BoardLayout)) {
      return raw as BoardLayout;
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

function writeSavedUserBoardView(
  userId: string | undefined,
  boardId: string,
  layout: BoardLayout
): void {
  try {
    localStorage.setItem(getUserBoardViewKey(userId, boardId), layout);
  } catch {
    // ignore storage quota errors
  }
}

const VALID_POST_SORT_ORDERS: ReadonlySet<BoardPostSortOrder> = new Set([
  'default',
  'newest',
  'oldest',
  'title',
]);

const VALID_POST_TYPE_FILTERS: ReadonlySet<BoardPostTypeFilter> = new Set([
  'text',
  'link',
  'code',
  'image',
  'video',
  'file',
]);

interface SavedUserBoardFilter {
  sort: BoardPostSortOrder;
  types: BoardPostTypeFilter[];
}

function getUserBoardFilterKey(userId: string | undefined, boardId: string): string {
  return `tackipad_board_filter_${userId || 'guest'}_${boardId}`;
}

function readSavedUserBoardFilter(
  userId: string | undefined,
  boardId: string
): SavedUserBoardFilter {
  if (!boardId) return { sort: 'default', types: [] };
  try {
    const raw = localStorage.getItem(getUserBoardFilterKey(userId, boardId));
    if (!raw) return { sort: 'default', types: [] };
    const parsed = JSON.parse(raw) as { sort?: unknown; types?: unknown };
    const sort: BoardPostSortOrder =
      typeof parsed.sort === 'string' &&
      VALID_POST_SORT_ORDERS.has(parsed.sort as BoardPostSortOrder)
        ? (parsed.sort as BoardPostSortOrder)
        : 'default';
    const types: BoardPostTypeFilter[] = Array.isArray(parsed.types)
      ? Array.from(
          new Set(
            parsed.types.filter(
              (t): t is BoardPostTypeFilter =>
                typeof t === 'string' &&
                VALID_POST_TYPE_FILTERS.has(t as BoardPostTypeFilter)
            )
          )
        )
      : [];
    return { sort, types };
  } catch {
    return { sort: 'default', types: [] };
  }
}

function writeSavedUserBoardFilter(
  userId: string | undefined,
  boardId: string,
  filter: SavedUserBoardFilter
): void {
  if (!boardId) return;
  try {
    const key = getUserBoardFilterKey(userId, boardId);
    if (filter.sort === 'default' && filter.types.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(filter));
    }
  } catch {
    // ignore storage quota errors
  }
}

const VALID_TOOLBAR_POSITIONS: ReadonlySet<ToolbarPosition> = new Set([
  'top',
  'bottom',
  'left',
  'right',
]);

function readSavedToolbarPosition(userId: string | undefined): ToolbarPosition {
  try {
    const raw = localStorage.getItem(`tackipad_board_toolbar_pos_${userId || 'guest'}`);
    if (raw && VALID_TOOLBAR_POSITIONS.has(raw as ToolbarPosition)) {
      return raw as ToolbarPosition;
    }
  } catch {
    // ignore storage read issues
  }
  return 'top';
}

function writeSavedToolbarPosition(userId: string | undefined, pos: ToolbarPosition): void {
  try {
    localStorage.setItem(`tackipad_board_toolbar_pos_${userId || 'guest'}`, pos);
  } catch {
    // ignore storage quota errors
  }
}

function readSavedToolbarCompact(userId: string | undefined): boolean {
  try {
    return localStorage.getItem(`tackipad_board_toolbar_compact_${userId || 'guest'}`) === '1';
  } catch {
    return false;
  }
}

function writeSavedToolbarCompact(userId: string | undefined, compact: boolean): void {
  try {
    localStorage.setItem(
      `tackipad_board_toolbar_compact_${userId || 'guest'}`,
      compact ? '1' : '0'
    );
  } catch {
    // ignore storage quota errors
  }
}

function readSavedToolbarCompactHorizontal(userId: string | undefined): boolean {
  try {
    return (
      localStorage.getItem(`tackipad_board_toolbar_compact_h_${userId || 'guest'}`) === '1'
    );
  } catch {
    return false;
  }
}

function writeSavedToolbarCompactHorizontal(
  userId: string | undefined,
  compact: boolean
): void {
  try {
    localStorage.setItem(
      `tackipad_board_toolbar_compact_h_${userId || 'guest'}`,
      compact ? '1' : '0'
    );
  } catch {
    // ignore storage quota errors
  }
}

function readSavedToolbarCompactMobile(userId: string | undefined): boolean {
  try {
    return (
      localStorage.getItem(`tackipad_board_toolbar_compact_m_${userId || 'guest'}`) === '1'
    );
  } catch {
    return false;
  }
}

function writeSavedToolbarCompactMobile(
  userId: string | undefined,
  compact: boolean
): void {
  try {
    localStorage.setItem(
      `tackipad_board_toolbar_compact_m_${userId || 'guest'}`,
      compact ? '1' : '0'
    );
  } catch {
    // ignore storage quota errors
  }
}

function resolveNearestDockEdge(clientX: number, clientY: number): ToolbarPosition {
  const vw = Math.max(1, window.innerWidth);
  const vh = Math.max(1, window.innerHeight);
  const nx = Math.max(0, Math.min(1, clientX / vw));
  const ny = Math.max(0, Math.min(1, clientY / vh));

  const distances: Array<{ pos: ToolbarPosition; d: number }> = [
    { pos: 'top', d: ny },
    { pos: 'bottom', d: 1 - ny },
    { pos: 'left', d: nx },
    { pos: 'right', d: 1 - nx },
  ];
  distances.sort((a, b) => a.d - b.d);
  return distances[0].pos;
}

type BoardLoaderPhase = 'loading' | 'revealing' | 'done';

function preloadImageWithTimeout(src: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    const img = new Image();
    img.onload = done;
    img.onerror = done;
    img.src = src;
    if (img.complete) done();
  });
}

export const BoardWorkspacePage: React.FC = () => {
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, firebaseUser } = useAuth();
  const { theme } = useTheme();
  const { showToast, dismissToast } = useToast();
  const { settings: a11y } = useAccessibility();

  const {
    board,
    posts,
    members,
    workspaceUsers,
    activeViewers,
    reactions,
    loading,
    error,
    accessDeniedReason,
    canEdit,
    canManageColumns,
    canManageSettings,
    isOwner,
  } = useBoardWorkspace(boardId);

  const allowComments = board ? board.allowComments !== false : true;
  const allowReactions = board ? board.allowReactions !== false : true;

  const [postSearch, setPostSearch] = useState('');
  const [postSort, setPostSort] = useState<BoardPostSortOrder>(() =>
    readSavedUserBoardFilter(profile?.uid, boardId || '').sort
  );
  const [postTypeFilters, setPostTypeFilters] = useState<BoardPostTypeFilter[]>(() =>
    readSavedUserBoardFilter(profile?.uid, boardId || '').types
  );
  const [drafts, setDrafts] = useState<PostDraft[]>([]);
  const draftsRef = useRef<PostDraft[]>(drafts);
  draftsRef.current = drafts;
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const draftCounterRef = useRef(0);
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dupExportState, setDupExportState] = useState<{
    open: boolean;
    tab: DuplicateExportTab;
  }>({ open: false, tab: 'duplicate' });
  const [chatOpen, setChatOpen] = useState(false);

  // One-way mount latches: lazy-load heavy modals/drawers on first open, then keep mounted so exit animations finish cleanly
  const [everOpenedChat, setEverOpenedChat] = useState(false);
  const [everOpenedComposer, setEverOpenedComposer] = useState(false);
  const [everOpenedDetail, setEverOpenedDetail] = useState(false);
  const [everOpenedShare, setEverOpenedShare] = useState(false);
  const [everOpenedSettings, setEverOpenedSettings] = useState(false);
  const [everOpenedDupExport, setEverOpenedDupExport] = useState(false);

  useEffect(() => {
    if (chatOpen) setEverOpenedChat(true);
  }, [chatOpen]);
  useEffect(() => {
    if (drafts.length > 0) setEverOpenedComposer(true);
  }, [drafts.length]);
  useEffect(() => {
    if (detailPostId) setEverOpenedDetail(true);
  }, [detailPostId]);
  useEffect(() => {
    if (shareOpen) setEverOpenedShare(true);
  }, [shareOpen]);
  useEffect(() => {
    if (settingsOpen) setEverOpenedSettings(true);
  }, [settingsOpen]);
  useEffect(() => {
    if (dupExportState.open) setEverOpenedDupExport(true);
  }, [dupExportState.open]);

  const openDuplicateExport = useCallback((tab: DuplicateExportTab) => {
    setDupExportState({ open: true, tab });
  }, []);
  const [chatMessages, setChatMessages] = useState<BoardChatMessage[]>([]);
  const [lastReadChatAt, setLastReadChatAt] = useState<number>(0);
  const [bgPreview, setBgPreview] = useState<BoardBackgroundPreviewState | null>(null);
  const [deletingPost, setDeletingPost] = useState<Post | null>(null);
  // Optimistic delayed deletion store so "เลิกทำ (Undo)" restores the exact original post without Firestore rule conflicts (even when owner/admin deletes another user's post)
  const [pendingDeletedPostIds, setPendingDeletedPostIds] = useState<Set<string>>(() => new Set());
  const pendingDeletesRef = useRef<Map<string, { boardId: string; title: string; toastId?: string }>>(new Map());
  const [deletingColumn, setDeletingColumn] = useState<string | null>(null);
  const [deleteColLoading, setDeleteColLoading] = useState(false);

  const commitPendingDelete = useCallback(
    (postId: string) => {
      const entry = pendingDeletesRef.current.get(postId);
      if (!entry) return;
      pendingDeletesRef.current.delete(postId);
      void deletePost(entry.boardId, postId)
        .then(() => {
          setPendingDeletedPostIds((prev) => {
            if (!prev.has(postId)) return prev;
            const next = new Set(prev);
            next.delete(postId);
            return next;
          });
        })
        .catch(() => {
          setPendingDeletedPostIds((prev) => {
            if (!prev.has(postId)) return prev;
            const next = new Set(prev);
            next.delete(postId);
            return next;
          });
          showToast({
            type: 'error',
            title: 'เกิดข้อผิดพลาดในการลบโพสต์',
            description: entry.title ? `"${entry.title}" ถูกนำกลับมาแล้ว` : undefined,
          });
        });
    },
    [showToast]
  );

  // Flush any uncommitted optimistic post deletions when leaving/switching boards or closing tab
  useEffect(() => {
    const flushAll = () => {
      const entries = Array.from(pendingDeletesRef.current.entries());
      pendingDeletesRef.current.clear();
      entries.forEach(([postId, entry]) => {
        if (entry.toastId) dismissToast(entry.toastId, 'manual');
        void deletePost(entry.boardId, postId).catch(() => {});
      });
    };
    window.addEventListener('pagehide', flushAll);
    return () => {
      window.removeEventListener('pagehide', flushAll);
      flushAll();
    };
  }, [boardId, dismissToast]);
  const [localView, setLocalView] = useState<{ boardId: string; layout: BoardLayout } | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [calendarOpenReq, setCalendarOpenReq] = useState<{
    nonce: number;
    dateKey?: string;
    editingPost?: Post | null;
  } | null>(null);
  const [timelineEditReq, setTimelineEditReq] = useState<{
    nonce: number;
    post: Post;
  } | null>(null);
  const [loaderPhase, setLoaderPhase] = useState<BoardLoaderPhase>('loading');
  const loaderStartedAtRef = useRef<number>(Date.now());
  const isMultiDraftViewport = useMediaQuery('(min-width: 640px)');
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const isXlDesktop = useMediaQuery('(min-width: 1280px)');
  const isTabletViewport = isDesktop && !isXlDesktop;
  const canDockToolbar = isDesktop;
  const isDraftLimitReached = isMultiDraftViewport && drafts.length >= MAX_POST_DRAFTS;
  const [toolbarPos, setToolbarPos] = useState<ToolbarPosition>(() =>
    readSavedToolbarPosition(profile?.uid)
  );
  const [compactVerticalToolbar, setCompactVerticalToolbar] = useState<boolean>(() =>
    readSavedToolbarCompact(profile?.uid)
  );
  const [compactHorizontalToolbar, setCompactHorizontalToolbar] = useState<boolean>(() =>
    readSavedToolbarCompactHorizontal(profile?.uid)
  );
  const [compactMobileToolbar, setCompactMobileToolbar] = useState<boolean>(() =>
    readSavedToolbarCompactMobile(profile?.uid)
  );
  const [dockAnimKey, setDockAnimKey] = useState(0);
  const [dragDockTarget, setDragDockTarget] = useState<ToolbarPosition | null>(null);
  const dragDockTargetRef = useRef<ToolbarPosition | null>(null);
  dragDockTargetRef.current = dragDockTarget;

  useEffect(() => {
    setToolbarPos(readSavedToolbarPosition(profile?.uid));
    setCompactVerticalToolbar(readSavedToolbarCompact(profile?.uid));
    setCompactHorizontalToolbar(readSavedToolbarCompactHorizontal(profile?.uid));
    setCompactMobileToolbar(readSavedToolbarCompactMobile(profile?.uid));
  }, [profile?.uid]);

  const handleToolbarPositionChange = useCallback(
    (next: ToolbarPosition) => {
      setToolbarPos((prev) => {
        if (prev !== next) {
          setDockAnimKey((k) => k + 1);
        }
        return next;
      });
      writeSavedToolbarPosition(profile?.uid, next);
    },
    [profile?.uid]
  );

  const handleToggleCompactVertical = useCallback(() => {
    setCompactVerticalToolbar((prev) => {
      const next = !prev;
      writeSavedToolbarCompact(profile?.uid, next);
      return next;
    });
  }, [profile?.uid]);

  const handleToggleCompactHorizontal = useCallback(() => {
    setCompactHorizontalToolbar((prev) => {
      const next = !prev;
      writeSavedToolbarCompactHorizontal(profile?.uid, next);
      return next;
    });
  }, [profile?.uid]);

  const handleToggleCompactMobile = useCallback(() => {
    setCompactMobileToolbar((prev) => {
      const next = !prev;
      writeSavedToolbarCompactMobile(profile?.uid, next);
      return next;
    });
  }, [profile?.uid]);

  const handleStartDragDock = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!canDockToolbar || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      let dragging = false;
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;

      const cleanup = () => {
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('blur', onCancel);
        setDragDockTarget(null);
      };

      const onMove = (ev: PointerEvent) => {
        if (!dragging) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 10) return;
          dragging = true;
          document.body.style.cursor = 'grabbing';
          document.body.style.userSelect = 'none';
        }
        const edge = resolveNearestDockEdge(ev.clientX, ev.clientY);
        setDragDockTarget((prev) => (prev === edge ? prev : edge));
      };

      const onUp = () => {
        const chosen = dragging ? dragDockTargetRef.current : null;
        cleanup();
        if (chosen) {
          handleToolbarPositionChange(chosen);
        }
      };

      const onCancel = () => {
        cleanup();
      };

      const onKeyDown = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          cleanup();
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      window.addEventListener('keydown', onKeyDown, true);
      window.addEventListener('blur', onCancel);
    },
    [canDockToolbar, handleToolbarPositionChange]
  );

  const effectiveToolbarPos: ToolbarPosition = canDockToolbar ? toolbarPos : 'top';
  const isVerticalToolbar = effectiveToolbarPos === 'left' || effectiveToolbarPos === 'right';
  const isBottomToolbar = effectiveToolbarPos === 'bottom';
  const isRightToolbar = effectiveToolbarPos === 'right';
  const view: BoardLayout =
    localView && localView.boardId === boardId
      ? localView.layout
      : normalizeBoardLayout(board?.layout);
  // All 5 views (including Whiteboard) work cleanly across desktop, tablet, and mobile
  const activeView: BoardLayout = view;

  // Load each user's own saved personal view and filter/sort for this board (strictly independent per user & per board)
  useEffect(() => {
    if (!boardId) {
      setLocalView(null);
      setPostSort('default');
      setPostTypeFilters([]);
      return;
    }
    const saved = readSavedUserBoardView(profile?.uid, boardId);
    setLocalView(saved ? { boardId, layout: saved } : null);
    const savedFilter = readSavedUserBoardFilter(profile?.uid, boardId);
    setPostSort(savedFilter.sort);
    setPostTypeFilters(savedFilter.types);
  }, [boardId, profile?.uid]);

  // Clear drafts, reset chat & arm entry loader whenever navigating to a different board
  useEffect(() => {
    loaderStartedAtRef.current = Date.now();
    setLoaderPhase('loading');
    draftsRef.current = [];
    setDrafts([]);
    setActiveDraftId(null);
    draftCounterRef.current = 0;
    setChatOpen(false);
    setChatMessages([]);
    if (!boardId) {
      setLastReadChatAt(0);
      return;
    }
    try {
      const saved = Number(localStorage.getItem(`tackipad_chat_read_${boardId}`) || '0');
      setLastReadChatAt(Number.isFinite(saved) ? saved : 0);
    } catch {
      setLastReadChatAt(0);
    }
  }, [boardId]);

  // Wait until full board data (board + posts + members + reactions) & key visuals are ready before revealing
  useEffect(() => {
    if (loaderPhase !== 'loading' || loading) return;

    // Show error / access denied screens immediately without artificial wait
    if (error || !board || accessDeniedReason) {
      setLoaderPhase('done');
      return;
    }

    let cancelled = false;
    const resolved = resolveBoardBackground(board);
    const urlsToPreload: string[] = [];
    if (resolved.pattern === 'custom' && resolved.imageUrl) {
      urlsToPreload.push(resolved.imageUrl);
    }
    for (const p of posts) {
      if (p.type === 'image' && p.mediaUrl) {
        urlsToPreload.push(p.mediaUrl);
        if (urlsToPreload.length >= 6) break;
      }
    }

    const elapsed = Date.now() - loaderStartedAtRef.current;
    const minDwellMs = a11y.reduceMotion ? 0 : BOARD_MIN_LOADER_MS;
    const remainingDwell = Math.max(0, minDwellMs - elapsed);

    const dwellPromise =
      remainingDwell > 0
        ? new Promise<void>((resolve) => {
            window.setTimeout(resolve, remainingDwell);
          })
        : Promise.resolve();

    const assetsPromise =
      urlsToPreload.length > 0
        ? Promise.all(
            urlsToPreload.map((url) =>
              preloadImageWithTimeout(url, BOARD_ASSET_PRELOAD_CAP_MS)
            )
          ).then(() => undefined)
        : Promise.resolve();

    void Promise.all([dwellPromise, assetsPromise]).then(() => {
      if (cancelled) return;
      setLoaderPhase(a11y.reduceMotion ? 'done' : 'revealing');
    });

    return () => {
      cancelled = true;
    };
  }, [loaderPhase, loading, error, board, accessDeniedReason, posts, a11y.reduceMotion]);

  // Finish loader fade-out overlay smoothly after revealing the populated board
  useEffect(() => {
    if (loaderPhase !== 'revealing') return;
    const timer = window.setTimeout(() => {
      setLoaderPhase('done');
    }, 230);
    return () => window.clearTimeout(timer);
  }, [loaderPhase]);

  // Keep global notification watcher aware of whether this board's chat drawer is open
  useEffect(() => {
    setActiveOpenBoardChat(chatOpen && boardId ? boardId : null);
    return () => setActiveOpenBoardChat(null);
  }, [chatOpen, boardId]);

  // Subscribe to real-time board chat while user has access to this board and chime on newly arrived messages from others
  useEffect(() => {
    if (!boardId || !board || accessDeniedReason) {
      setChatMessages([]);
      return;
    }
    let initialized = false;
    const seenIds = new Set<string>();
    return subscribeToBoardChat(boardId, (nextMessages) => {
      if (!initialized) {
        nextMessages.forEach((m) => seenIds.add(m.id));
        initialized = true;
      } else {
        let hasIncomingFromOther = false;
        for (const m of nextMessages) {
          if (!seenIds.has(m.id)) {
            seenIds.add(m.id);
            if (!profile?.uid || m.userId !== profile.uid) {
              hasIncomingFromOther = true;
            }
          }
        }
        if (hasIncomingFromOther) {
          playNotificationSound('chat');
        }
      }
      setChatMessages(nextMessages);
    });
  }, [boardId, board?.id, accessDeniedReason, profile?.uid]);

  // Mark board chat messages as read whenever the chat drawer is open
  useEffect(() => {
    if (!chatOpen || !boardId || chatMessages.length === 0) return;
    const latestTs = chatMessages[chatMessages.length - 1].createdAt;
    if (latestTs > lastReadChatAt) {
      setLastReadChatAt(latestTs);
      try {
        localStorage.setItem(`tackipad_chat_read_${boardId}`, String(latestTs));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [chatOpen, boardId, chatMessages, lastReadChatAt]);

  const unreadChatCount = useMemo(() => {
    if (chatOpen) return 0;
    return chatMessages.filter(
      (m) => m.createdAt > lastReadChatAt && (!profile?.uid || m.userId !== profile.uid)
    ).length;
  }, [chatOpen, chatMessages, lastReadChatAt, profile?.uid]);

  // Open floating post detail modal or board chat automatically when arriving via notification (?post=<postId> or ?chat=1)
  useEffect(() => {
    const openChatParam = searchParams.get('chat');
    if (openChatParam === '1') {
      setChatOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('chat');
      setSearchParams(next, { replace: true });
      return;
    }
    const targetPostId = searchParams.get('post');
    if (!targetPostId || posts.length === 0) return;
    if (posts.some((p) => p.id === targetPostId)) {
      setDetailPostId(targetPostId);
      const next = new URLSearchParams(searchParams);
      next.delete('post');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, posts, setSearchParams]);

  const openNewDraft = useCallback(
    (col?: string, prefill?: CalendarDraftPrefill) => {
      const isMobileViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      if (!isMobileViewport && draftsRef.current.length >= MAX_POST_DRAFTS) {
        showToast({
          type: 'warning',
          title: `เปิดหน้าเพิ่มโพสต์ได้สูงสุด ${MAX_POST_DRAFTS} หน้าพร้อมกัน`,
          description: 'กรุณาเผยแพร่หรือปิดฉบับร่างเดิมก่อนเปิดหน้าใหม่',
        });
        return;
      }
      const fallbackCol =
        col ||
        (board?.columns && board.columns.length > 0
          ? board.columns[0]
          : DEFAULT_COLUMNS[0]);
      const resolvedPrefill: CalendarDraftPrefill | undefined =
        prefill ||
        (activeView === 'calendar'
          ? { scheduledDate: toLocalDateKey(new Date()) }
          : undefined);
      draftCounterRef.current = isMobileViewport ? 1 : draftCounterRef.current + 1;
      const next = createEmptyDraft(
        fallbackCol,
        draftCounterRef.current,
        resolvedPrefill
      );
      const nextList = isMobileViewport
        ? [next]
        : [
            ...draftsRef.current.map((d) =>
              d.viewMode === 'floating' ? { ...d, viewMode: 'docked' as const } : d
            ),
            next,
          ];
      draftsRef.current = nextList;
      setDrafts((prev) => {
        if (isMobileViewport) return [next];
        if (prev.length >= MAX_POST_DRAFTS) return prev;
        return [
          ...prev.map((d) =>
            d.viewMode === 'floating' ? { ...d, viewMode: 'docked' as const } : d
          ),
          next,
        ];
      });
      setActiveDraftId(next.id);
    },
    [board?.columns, activeView, showToast]
  );

  const openEditDraft = useCallback(
    (post: Post) => {
      if (!canManagePost(post, profile, profile?.uid, firebaseUser?.email)) return;
      const existingId = `edit-${post.id}`;
      const isMobileViewport =
        typeof window !== 'undefined' && window.innerWidth < 640;
      const alreadyOpen = draftsRef.current.some((d) => d.id === existingId);
      if (!isMobileViewport && !alreadyOpen && draftsRef.current.length >= MAX_POST_DRAFTS) {
        showToast({
          type: 'warning',
          title: `เปิดหน้าเพิ่มโพสต์ได้สูงสุด ${MAX_POST_DRAFTS} หน้าพร้อมกัน`,
          description: 'กรุณาเผยแพร่หรือปิดฉบับร่างเดิมก่อนแก้ไขโพสต์อื่น',
        });
        return;
      }
      const fallbackCol =
        board?.columns && board.columns.length > 0
          ? board.columns[0]
          : DEFAULT_COLUMNS[0];
      const draftFromPost = createDraftFromPost(post, fallbackCol);
      if (isMobileViewport) {
        draftsRef.current = [draftFromPost];
      } else if (!alreadyOpen) {
        draftsRef.current = [
          ...draftsRef.current.map((d) =>
            d.viewMode === 'floating' ? { ...d, viewMode: 'docked' as const } : d
          ),
          draftFromPost,
        ];
      }
      setDrafts((prev) => {
        if (isMobileViewport) {
          return [draftFromPost];
        }
        const normalized = prev.map((d) =>
          d.viewMode === 'floating' ? { ...d, viewMode: 'docked' as const } : d
        );
        if (normalized.some((d) => d.id === existingId)) return normalized;
        if (normalized.length >= MAX_POST_DRAFTS) return normalized;
        return [...normalized, draftFromPost];
      });
      setActiveDraftId(existingId);
    },
    [board?.columns, profile, firebaseUser?.email, showToast]
  );

  const updateDraft = useCallback((draftId: string, patch: Partial<PostDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.id === draftId ? { ...d, ...patch } : d))
    );
  }, []);

  const activateDraft = useCallback((draftId: string) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.id !== draftId && d.viewMode === 'floating'
          ? { ...d, viewMode: 'docked' as const }
          : d
      )
    );
    setActiveDraftId(draftId);
  }, []);

  const minimizeActiveDraft = useCallback(() => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.viewMode === 'floating' ? { ...d, viewMode: 'docked' as const } : d
      )
    );
    setActiveDraftId(null);
  }, []);

  const closeDraft = useCallback((draftId: string) => {
    draftsRef.current = draftsRef.current.filter((d) => d.id !== draftId);
    setDrafts((prev) => {
      const next = prev.filter((d) => d.id !== draftId);
      if (next.length === 0) draftCounterRef.current = 0;
      return next;
    });
    setActiveDraftId((curr) => (curr === draftId ? null : curr));
  }, []);

  const closeAllDrafts = useCallback(() => {
    draftsRef.current = [];
    setDrafts([]);
    setActiveDraftId(null);
    draftCounterRef.current = 0;
  }, []);

  // Board keyboard shortcuts (controlled by Accessibility settings)
  useEffect(() => {
    if (!a11y.keyboardShortcuts || !board) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('tackipad:focus-board-search'));
      } else if ((e.key === 'c' || e.key === 'C') && canEdit) {
        if (activeView === 'timeline') return;
        e.preventDefault();
        if (activeView === 'calendar') {
          setCalendarOpenReq({ nonce: Date.now() });
        } else {
          openNewDraft();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setChatOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [a11y.keyboardShortcuts, board, canEdit, activeView, openNewDraft]);

  useEffect(() => {
    if (!profile?.uid) return;
    return subscribeToFolders(profile.uid, setFolders);
  }, [profile?.uid]);

  const crumbs: Crumb[] = useMemo(() => {
    if (!board) return [];
    if (!profile) {
      return [
        { label: 'TackiPad', to: '/' },
        { label: board.title },
      ];
    }
    const path = isOwner ? getFolderPath(folders, board.folderId ?? null) : [];
    return [
      { label: 'TackiPad', to: '/dashboard?tab=home' },
      { label: isOwner ? 'พื้นที่ทำงานของฉัน' : 'กระดานที่แชร์', to: isOwner ? '/dashboard?tab=my-boards' : '/dashboard?tab=shared' },
      ...path.map((f) => ({ label: f.name, to: '/dashboard?tab=my-boards&folder=' + f.id })),
      { label: board.title },
    ];
  }, [board, profile, folders, isOwner]);

  // Strictly separate Calendar Notes, Roadmap/Timeline Notes, and Regular Board Posts across views
  const isCalendarItem = useCallback(
    (p: Post) => Boolean(p.isCalendarNote),
    []
  );
  const isTimelineItem = useCallback(
    (p: Post) => Boolean(p.isTimelineNote),
    []
  );

  const visiblePosts = useMemo(
    () =>
      pendingDeletedPostIds.size === 0
        ? posts
        : posts.filter((p) => !pendingDeletedPostIds.has(p.id)),
    [posts, pendingDeletedPostIds]
  );

  const scopePosts = useMemo(
    () =>
      activeView === 'calendar'
        ? visiblePosts.filter(isCalendarItem)
        : activeView === 'timeline'
        ? visiblePosts.filter(isTimelineItem)
        : visiblePosts.filter((p) => !isCalendarItem(p) && !isTimelineItem(p)),
    [visiblePosts, activeView, isCalendarItem, isTimelineItem]
  );

  const postTypeCounts = useMemo(() => {
    const counts: Record<BoardPostTypeFilter, number> = {
      text: 0,
      link: 0,
      code: 0,
      image: 0,
      video: 0,
      file: 0,
    };
    scopePosts.forEach((p) => {
      if (p.type === 'text' || p.type === 'note') counts.text += 1;
      else if (p.type === 'link') counts.link += 1;
      else if (p.type === 'code') counts.code += 1;
      else if (p.type === 'image') counts.image += 1;
      else if (p.type === 'video') counts.video += 1;
      else if (p.type === 'file') counts.file += 1;
    });
    return counts;
  }, [scopePosts]);

  const handleSortOrderChange = useCallback(
    (nextSort: BoardPostSortOrder) => {
      setPostSort(nextSort);
      if (boardId) {
        writeSavedUserBoardFilter(profile?.uid, boardId, {
          sort: nextSort,
          types: postTypeFilters,
        });
      }
    },
    [boardId, profile?.uid, postTypeFilters]
  );

  const handleToggleTypeFilter = useCallback(
    (type: BoardPostTypeFilter) => {
      setPostTypeFilters((prev) => {
        const nextTypes = prev.includes(type)
          ? prev.filter((item) => item !== type)
          : [...prev, type];
        if (boardId) {
          writeSavedUserBoardFilter(profile?.uid, boardId, {
            sort: postSort,
            types: nextTypes,
          });
        }
        return nextTypes;
      });
    },
    [boardId, profile?.uid, postSort]
  );

  const handleClearTypeFilters = useCallback(() => {
    setPostTypeFilters([]);
    if (boardId) {
      writeSavedUserBoardFilter(profile?.uid, boardId, {
        sort: postSort,
        types: [],
      });
    }
  }, [boardId, profile?.uid, postSort]);

  const handleResetFilters = useCallback(() => {
    setPostSort('default');
    setPostTypeFilters([]);
    if (boardId) {
      writeSavedUserBoardFilter(profile?.uid, boardId, {
        sort: 'default',
        types: [],
      });
    }
  }, [boardId, profile?.uid]);

  const filteredPosts = useMemo(() => {
    let list = scopePosts;
    if (postTypeFilters.length > 0) {
      const selected = new Set(postTypeFilters);
      list = list.filter((p) => {
        if (p.type === 'text' || p.type === 'note') return selected.has('text');
        return selected.has(p.type as BoardPostTypeFilter);
      });
    }
    if (postSearch.trim()) {
      const q = postSearch.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q) ||
          (p.codeContent || '').toLowerCase().includes(q) ||
          (p.codeLanguage || '').toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q)
      );
    }
    if (postSort === 'newest') {
      return [...list].sort((a, b) => b.createdAt - a.createdAt);
    }
    if (postSort === 'oldest') {
      return [...list].sort((a, b) => a.createdAt - b.createdAt);
    }
    if (postSort === 'title') {
      return [...list].sort((a, b) =>
        (a.title || a.content || '').localeCompare(b.title || b.content || '', 'th')
      );
    }
    return list;
  }, [scopePosts, postSearch, postTypeFilters, postSort]);

  const detailPost = useMemo(
    () => visiblePosts.find((p) => p.id === detailPostId) || null,
    [visiblePosts, detailPostId]
  );

  const orderedDetailPosts = useMemo(() => {
    const base =
      detailPostId && filteredPosts.some((p) => p.id === detailPostId)
        ? filteredPosts
        : scopePosts;
    if (activeView === 'timeline') {
      return [...base].sort((a, b) => a.createdAt - b.createdAt);
    }
    if (activeView === 'calendar') {
      return [...base].sort((a, b) => {
        const da = getPostCalendarDate(a);
        const db = getPostCalendarDate(b);
        if (da !== db) return da.localeCompare(db);
        const ta = a.scheduledTime || '99:99';
        const tb = b.scheduledTime || '99:99';
        if (ta !== tb) return ta.localeCompare(tb);
        return a.createdAt - b.createdAt;
      });
    }
    if (activeView === 'column') {
      const cols =
        board?.columns && board.columns.length > 0 ? board.columns : DEFAULT_COLUMNS;
      const firstCol = cols[0];
      const byCol = new Map<string, Post[]>();
      cols.forEach((c) => byCol.set(c, []));
      base.forEach((p) => {
        const targetCol = p.columnName && byCol.has(p.columnName) ? p.columnName : firstCol;
        byCol.get(targetCol)?.push(p);
      });
      return cols.flatMap((c) => byCol.get(c) || []);
    }
    return base;
  }, [detailPostId, filteredPosts, posts, activeView, board?.columns]);

  const detailPostIndex = useMemo(
    () => (detailPostId ? orderedDetailPosts.findIndex((p) => p.id === detailPostId) : -1),
    [orderedDetailPosts, detailPostId]
  );

  const handleNavigateDetailPost = useCallback(
    (direction: -1 | 1) => {
      if (orderedDetailPosts.length <= 1 || detailPostIndex < 0) return;
      const nextIndex =
        (detailPostIndex + direction + orderedDetailPosts.length) %
        orderedDetailPosts.length;
      setDetailPostId(orderedDetailPosts[nextIndex].id);
    },
    [orderedDetailPosts, detailPostIndex]
  );

  const handlePrevDetailPost = useCallback(
    () => handleNavigateDetailPost(-1),
    [handleNavigateDetailPost]
  );

  const handleNextDetailPost = useCallback(
    () => handleNavigateDetailPost(1),
    [handleNavigateDetailPost]
  );

  const handleLayoutChange = (nextLayout: BoardLayout) => {
    if (!board) return;
    setLocalView({ boardId: board.id, layout: nextLayout });
    writeSavedUserBoardView(profile?.uid, board.id, nextLayout);
  };

  const handleColorChange = async (post: Post, color: string) => {
    if (!canManagePost(post, profile, profile?.uid, firebaseUser?.email)) return;
    try {
      await updatePost(post.id, { color });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถเปลี่ยนสีโพสต์ได้' });
    }
  };

  const handleSaveWhiteboardElements = useCallback(
    async (nextElements: WhiteboardElement[]) => {
      if (!board || !canEdit) return;
      await updateBoard(board.id, { whiteboardElements: nextElements });
    },
    [board, canEdit]
  );

  const handleMoveColumn = async (postId: string, columnName: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !canManagePost(target, profile, profile?.uid, firebaseUser?.email)) return;
    const cols = getBoardColumns();
    const prevColLabel =
      target.columnName && cols.includes(target.columnName) ? target.columnName : cols[0];
    const prevRawCol = target.columnName || cols[0];
    if (prevColLabel === columnName) return;

    try {
      await updatePost(postId, { columnName });
      showToast({
        type: 'info',
        title: `ย้ายไปยัง "${columnName}" แล้ว`,
        description: target.title?.trim() ? `"${target.title.trim()}"` : undefined,
        duration: 5500,
        action: {
          label: 'เลิกทำ',
          onClick: async () => {
            try {
              await updatePost(postId, { columnName: prevRawCol });
              showToast({
                type: 'success',
                title: `ย้ายกลับไป "${prevColLabel}" แล้ว`,
                duration: 2200,
              });
            } catch {
              showToast({ type: 'error', title: 'ไม่สามารถเลิกทำการย้ายได้' });
            }
          },
        },
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถย้ายการ์ดได้' });
    }
  };

  const handleSaveCalendarNote = async (
    payload: CalendarNotePayload,
    editingPost?: Post | null
  ) => {
    if (!board || !profile || !canEdit) return;
    try {
      if (editingPost) {
        await updatePost(editingPost.id, {
          title: payload.title,
          content: payload.content,
          color: payload.color,
          isCalendarNote: true,
          scheduledDate: payload.scheduledDate,
          scheduledEndDate: payload.scheduledEndDate,
          scheduledTime: payload.scheduledTime,
          scheduledEndTime: payload.scheduledEndTime,
          location: payload.location,
        });
        showToast({ type: 'success', title: 'อัปเดตโน้ตในปฏิทินแล้ว!' });
      } else {
        await createPost(
          {
            boardId: board.id,
            type: 'note',
            title: payload.title,
            content: payload.content,
            color: payload.color || 'sky',
            isCalendarNote: true,
            scheduledDate: payload.scheduledDate,
            scheduledEndDate: payload.scheduledEndDate,
            scheduledTime: payload.scheduledTime,
            scheduledEndTime: payload.scheduledEndTime,
            location: payload.location,
          },
          profile
        );
        showToast({ type: 'success', title: 'เพิ่มโน้ตลงปฏิทินแล้ว!' });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถบันทึกโน้ตได้',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
      throw err;
    }
  };

  const handleMovePostToDate = async (postId: string, targetDateKey: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !canManagePost(target, profile, profile?.uid, firebaseUser?.email)) return;
    const origStart = getPostCalendarDate(target);
    if (origStart === targetDateKey) return;
    const prevScheduledDate = target.scheduledDate || origStart;
    const prevScheduledEndDate = target.scheduledEndDate || '';
    try {
      const origEnd = getPostCalendarEndDate(target);
      const deltaDays = diffDateKeysInDays(origStart, targetDateKey);
      const nextEndDate =
        origEnd > origStart ? shiftDateKeyByDays(origEnd, deltaDays) : '';
      await updatePost(postId, {
        scheduledDate: targetDateKey,
        scheduledEndDate: nextEndDate,
      });
      const [y, m, d] = targetDateKey.split('-').map(Number);
      const label =
        y && m && d
          ? new Date(y, m - 1, d).toLocaleDateString('th-TH', {
              day: 'numeric',
              month: 'short',
            })
          : targetDateKey;
      showToast({
        type: 'info',
        title: `ย้ายโน้ตไปยังวันที่ ${label} แล้ว`,
        duration: 5500,
        action: {
          label: 'เลิกทำ',
          onClick: async () => {
            try {
              await updatePost(postId, {
                scheduledDate: prevScheduledDate,
                scheduledEndDate: prevScheduledEndDate,
              });
              showToast({ type: 'success', title: 'ย้ายโน้ตกลับวันเดิมแล้ว', duration: 2200 });
            } catch {
              showToast({ type: 'error', title: 'ไม่สามารถย้ายโน้ตกลับวันเดิมได้' });
            }
          },
        },
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถย้ายวันที่ของโน้ตได้' });
    }
  };

  const handleSaveMilestones = async (nextMilestones: BoardMilestone[]) => {
    if (!board) return;
    try {
      await updateBoard(board.id, { milestones: nextMilestones });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถบันทึกป้ายขั้นตอนได้' });
      throw new Error('Failed to save milestones');
    }
  };

  const handleSaveTimelineNote = async (
    payload: TimelineNotePayload,
    editingPost?: Post | null
  ) => {
    if (!board || !profile || !canEdit) return;
    try {
      if (editingPost) {
        await updatePost(editingPost.id, {
          title: payload.title,
          content: payload.content,
          color: payload.color,
          isTimelineNote: true,
          milestoneId: payload.milestoneId,
          scheduledDate: payload.scheduledDate,
          scheduledTime: payload.scheduledTime,
        });
        showToast({ type: 'success', title: 'อัปเดตโน้ตขั้นตอนแล้ว!' });
      } else {
        await createPost(
          {
            boardId: board.id,
            type: 'note',
            title: payload.title,
            content: payload.content,
            color: payload.color || 'default',
            isTimelineNote: true,
            milestoneId: payload.milestoneId,
            scheduledDate: payload.scheduledDate,
            scheduledTime: payload.scheduledTime,
          },
          profile
        );
        showToast({ type: 'success', title: 'เพิ่มโน้ตในขั้นตอนแล้ว!' });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถบันทึกโน้ตได้',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
      throw err;
    }
  };

  const handleMoveNoteToMilestone = async (
    postId: string,
    targetMilestoneId: string
  ) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !canManagePost(target, profile, profile?.uid, firebaseUser?.email)) return;
    const prevMilestoneId = target.milestoneId || '';
    if (prevMilestoneId === targetMilestoneId) return;
    try {
      await updatePost(postId, { milestoneId: targetMilestoneId, isTimelineNote: true });
      const msName =
        board?.milestones?.find((m) => m.id === targetMilestoneId)?.title || 'ขั้นตอนอื่น';
      showToast({
        type: 'info',
        title: `ย้ายโน้ตไปยัง "${msName}" แล้ว`,
        duration: 5500,
        action: {
          label: 'เลิกทำ',
          onClick: async () => {
            try {
              await updatePost(postId, { milestoneId: prevMilestoneId, isTimelineNote: true });
              showToast({ type: 'success', title: 'ย้ายโน้ตกลับขั้นตอนเดิมแล้ว', duration: 2200 });
            } catch {
              showToast({ type: 'error', title: 'ไม่สามารถย้ายโน้ตกลับได้' });
            }
          },
        },
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถย้ายโน้ตข้ามขั้นตอนได้' });
    }
  };

  const getBoardColumns = () =>
    board?.columns && board.columns.length > 0 ? board.columns : DEFAULT_COLUMNS;

  const handleAddColumn = async (columnName: string) => {
    if (!board) return;
    const trimmed = columnName.trim();
    if (!trimmed) return;
    const currentCols = getBoardColumns();
    if (currentCols.includes(trimmed)) {
      showToast({ type: 'warning', title: `มีคอลัมน์ "${trimmed}" อยู่แล้ว` });
      return;
    }
    const nextCols = [...currentCols, trimmed];
    try {
      await updateBoard(board.id, { columns: nextCols });
      showToast({ type: 'success', title: `เพิ่มคอลัมน์ "${trimmed}" เรียบร้อยแล้ว` });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถเพิ่มคอลัมน์ได้' });
    }
  };

  const handleRenameColumn = async (oldName: string, newName: string) => {
    if (!board) return false;
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return false;
    const currentCols = getBoardColumns();
    if (currentCols.includes(trimmed)) {
      showToast({ type: 'warning', title: `มีคอลัมน์ "${trimmed}" อยู่แล้ว` });
      return false;
    }
    const isFirstCol = currentCols[0] === oldName;
    const nextCols = currentCols.map((c) => (c === oldName ? trimmed : c));
    const affectedPosts = posts.filter((p) =>
      p.columnName
        ? p.columnName === oldName || (isFirstCol && !currentCols.includes(p.columnName))
        : isFirstCol
    );
    try {
      await updateBoard(board.id, { columns: nextCols });
      if (affectedPosts.length > 0) {
        await Promise.all(
          affectedPosts.map((p) => updatePost(p.id, { columnName: trimmed }))
        );
      }
      showToast({ type: 'success', title: `เปลี่ยนชื่อคอลัมน์เป็น "${trimmed}" แล้ว` });
      return true;
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถเปลี่ยนชื่อคอลัมน์ได้' });
      return false;
    }
  };

  const handleReorderColumns = async (nextCols: string[]) => {
    if (!board) return;
    const currentCols = getBoardColumns();
    if (
      nextCols.length === currentCols.length &&
      nextCols.every((c, i) => c === currentCols[i])
    ) {
      return;
    }
    try {
      // Pin unassigned posts to the original first column so cards travel with their column
      if (currentCols[0] !== nextCols[0]) {
        const orphanPosts = posts.filter(
          (p) => !p.columnName || !currentCols.includes(p.columnName)
        );
        if (orphanPosts.length > 0) {
          await Promise.all(
            orphanPosts.map((p) => updatePost(p.id, { columnName: currentCols[0] }))
          );
        }
      }
      await updateBoard(board.id, { columns: nextCols });
      const prevColsSnapshot = [...currentCols];
      const boardIdSnapshot = board.id;
      showToast({
        type: 'info',
        title: 'เปลี่ยนลำดับคอลัมน์แล้ว',
        duration: 5000,
        action: {
          label: 'เลิกทำ',
          onClick: async () => {
            try {
              await updateBoard(boardIdSnapshot, { columns: prevColsSnapshot });
              showToast({ type: 'success', title: 'คืนลำดับคอลัมน์เดิมแล้ว', duration: 2200 });
            } catch {
              showToast({ type: 'error', title: 'ไม่สามารถคืนลำดับคอลัมน์ได้' });
            }
          },
        },
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถเปลี่ยนตำแหน่งคอลัมน์ได้' });
    }
  };

  const handleConfirmDeleteColumn = async () => {
    if (!board || !deletingColumn) return;
    const currentCols = getBoardColumns();
    if (currentCols.length <= 1) {
      setDeletingColumn(null);
      return;
    }
    const deletedColName = deletingColumn;
    const boardIdSnapshot = board.id;
    const prevColsSnapshot = [...currentCols];
    const isFirstCol = currentCols[0] === deletedColName;
    const nextCols = currentCols.filter((c) => c !== deletedColName);
    const fallbackCol = nextCols[0];
    const affectedPosts = visiblePosts.filter((p) =>
      p.columnName
        ? p.columnName === deletedColName || (isFirstCol && !currentCols.includes(p.columnName))
        : isFirstCol
    );
    const affectedSnapshots = affectedPosts.map((p) => ({
      id: p.id,
      prevCol: p.columnName || deletedColName,
    }));
    setDeleteColLoading(true);
    try {
      if (affectedPosts.length > 0) {
        await Promise.all(
          affectedPosts.map((p) => updatePost(p.id, { columnName: fallbackCol }))
        );
      }
      await updateBoard(boardIdSnapshot, { columns: nextCols });
      showToast({
        type: 'info',
        title: `ลบคอลัมน์ "${deletedColName}" แล้ว`,
        description:
          affectedSnapshots.length > 0
            ? `ย้าย ${affectedSnapshots.length} โพสต์ไปที่ "${fallbackCol}"`
            : undefined,
        duration: 7000,
        action: {
          label: 'เลิกทำ',
          onClick: async () => {
            try {
              await updateBoard(boardIdSnapshot, { columns: prevColsSnapshot });
              if (affectedSnapshots.length > 0) {
                await Promise.all(
                  affectedSnapshots.map((item) =>
                    updatePost(item.id, { columnName: item.prevCol })
                  )
                );
              }
              showToast({
                type: 'success',
                title: `กู้คืนคอลัมน์ "${deletedColName}" แล้ว`,
                duration: 2400,
              });
            } catch {
              showToast({ type: 'error', title: 'ไม่สามารถกู้คืนคอลัมน์ได้' });
            }
          },
        },
      });
      setDeletingColumn(null);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถลบคอลัมน์ได้' });
    } finally {
      setDeleteColLoading(false);
    }
  };

  const handleToggleReaction = async (post: Post, type: ReactionType) => {
    if (!allowReactions) return;
    if (!profile) {
      showToast({ type: 'info', title: 'กรุณาเข้าสู่ระบบก่อนแสดงความรู้สึก' });
      return;
    }
    const existing = reactions.find(
      (r) => r.postId === post.id && !r.commentId && r.userId === profile.uid && r.type === type
    );
    try {
      await toggleReaction(post.boardId, post.id, profile.uid, type, existing, profile.displayName);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตความรู้สึกได้' });
    }
  };

  const handleConfirmDeletePost = () => {
    if (!deletingPost || !board) return;
    if (!canManagePost(deletingPost, profile, profile?.uid, firebaseUser?.email)) {
      setDeletingPost(null);
      return;
    }
    const postToDelete = deletingPost;
    const postTitle = postToDelete.title?.trim() || '';
    const targetBoardId = board.id;

    setDeletingPost(null);
    if (detailPostId === postToDelete.id) {
      setDetailPostId(null);
    }

    pendingDeletesRef.current.set(postToDelete.id, {
      boardId: targetBoardId,
      title: postTitle,
    });
    setPendingDeletedPostIds((prev) => {
      const next = new Set(prev);
      next.add(postToDelete.id);
      return next;
    });

    const toastId = showToast({
      type: 'info',
      title: 'ลบโพสต์เรียบร้อยแล้ว',
      description: postTitle ? `"${postTitle}"` : 'กดเลิกทำเพื่อกู้คืนโพสต์นี้',
      duration: 6000,
      action: {
        label: 'เลิกทำ',
        onClick: () => {
          if (!pendingDeletesRef.current.has(postToDelete.id)) return;
          pendingDeletesRef.current.delete(postToDelete.id);
          setPendingDeletedPostIds((prev) => {
            if (!prev.has(postToDelete.id)) return prev;
            const next = new Set(prev);
            next.delete(postToDelete.id);
            return next;
          });
          showToast({
            type: 'success',
            title: 'กู้คืนโพสต์เรียบร้อยแล้ว',
            duration: 2400,
          });
        },
      },
      onDismiss: (reason) => {
        if (reason !== 'action') {
          commitPendingDelete(postToDelete.id);
        }
      },
    });
    const rec = pendingDeletesRef.current.get(postToDelete.id);
    if (rec) rec.toastId = toastId;
  };

  const showLoaderOverlay = loading || loaderPhase !== 'done';
  const showErrorState = !loading && (Boolean(error) || !board || Boolean(accessDeniedReason));
  const shouldMountWorkspace =
    !loading && !showErrorState && Boolean(board) && loaderPhase !== 'loading';

  const resolvedBg = board ? resolveBoardBackground(board) : null;
  const activeBg = bgPreview || resolvedBg;
  const boardAccent = useMemo(
    () =>
      resolveBoardAccentTheme(
        activeBg?.tint,
        activeBg?.tintIntensity,
        theme === 'dark'
      ),
    [activeBg?.tint, activeBg?.tintIntensity, theme]
  );
  const fabAccentVars = useMemo(
    () =>
      boardAccent.hasTint
        ? (getBoardAccentButtonVars(boardAccent, theme === 'dark') as React.CSSProperties)
        : undefined,
    [boardAccent, theme]
  );
  const hasCustomBackground = Boolean(
    activeBg &&
      ((activeBg.tint !== 'default' && activeBg.tintIntensity > 0) ||
        (activeBg.pattern !== 'none' &&
          activeBg.opacity > 0 &&
          (activeBg.pattern !== 'custom' || Boolean(activeBg.imageUrl))))
  );

  const isMasonryView = activeView === 'masonry';
  const isTimelineView = activeView === 'timeline';
  const isColumnView = activeView === 'column';
  const isWhiteboardView = activeView === 'whiteboard';
  const isCalendarView = activeView === 'calendar';
  const isMobileCalendarScroll = isCalendarView && !isDesktop;
  const isDesktopCalendarView = isCalendarView && !isMobileCalendarScroll;
  const isFloatingUnderToolbarView =
    isMasonryView || isTimelineView || isColumnView || isMobileCalendarScroll;
  const useAbsoluteToolbar =
    isFloatingUnderToolbarView || isDesktopCalendarView || isWhiteboardView;
  const isFullViewportView =
    isMasonryView || isTimelineView || isColumnView || isWhiteboardView || isCalendarView;
  const effectiveColumns = getBoardColumns();

  // Horizontal floating toolbar target outer height:
  // BoardToolbar reports the exact deterministic target outer height across mobile, tablet, and desktop so blur curtain, content insets, FAB, chat & composer glide smoothly in 1:1 lockstep during collapse/expand with zero ResizeObserver feedback loop.
  const [floatingToolbarHeight, setFloatingToolbarHeight] = useState(() => {
    if (isDesktop) {
      return compactHorizontalToolbar
        ? isTabletViewport
          ? TABLET_HORIZONTAL_TOOLBAR_COMPACT_OUTER
          : HORIZONTAL_TOOLBAR_COMPACT_OUTER
        : isTabletViewport
        ? 110
        : 134;
    }
    return compactMobileToolbar ? MOBILE_HORIZONTAL_TOOLBAR_COMPACT_OUTER : 196;
  });
  const handleHorizontalToolbarHeightChange = useCallback((h: number) => {
    if (h > 0) {
      setFloatingToolbarHeight((prev) => (prev === h ? prev : h));
    }
  }, []);
  const floatingToolbarWidth = compactVerticalToolbar
    ? isTabletViewport
      ? TABLET_VERTICAL_TOOLBAR_COMPACT_OUTER
      : VERTICAL_TOOLBAR_COMPACT_OUTER
    : isTabletViewport
    ? TABLET_VERTICAL_TOOLBAR_EXPANDED_OUTER
    : VERTICAL_TOOLBAR_EXPANDED_OUTER;

  return (
    <>
      {showErrorState ? (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
          <EmptyState
            icon={<Sparkles className="w-7 h-7" />}
            title={
              accessDeniedReason === 'private'
                ? 'กระดานนี้เป็นแบบส่วนตัว'
                : accessDeniedReason === 'suspended'
                ? 'บัญชีของคุณถูกระงับสิทธิ์ในกระดานนี้'
                : accessDeniedReason === 'removed'
                ? 'คุณไม่มีสิทธิ์เข้าถึงกระดานนี้'
                : accessDeniedReason === 'group_only'
                ? 'กระดานนี้เฉพาะเพื่อนกลุ่มที่ได้รับเชิญเท่านั้น'
                : 'ไม่พบบอร์ดหรือบอร์ดนี้เป็นส่วนตัว'
            }
            description={
              accessDeniedReason === 'private'
                ? 'เจ้าของกระดานตั้งค่าความเป็นส่วนตัวเป็น "ส่วนตัว" จึงเข้าดูได้เฉพาะเจ้าของกระดานเท่านั้น'
                : accessDeniedReason === 'suspended'
                ? 'เจ้าของกระดานได้ระงับสิทธิ์การเข้าถึงของคุณชั่วคราว กรุณาติดต่อเจ้าของกระดาน'
                : accessDeniedReason === 'removed'
                ? 'คุณถูกลบออกจากรายชื่อสมาชิกของกระดานนี้แล้ว หากต้องการเข้าใช้งานกรุณาให้เจ้าของกระดานเพิ่มชื่อใหม่อีกครั้ง'
                : accessDeniedReason === 'group_only'
                ? 'กระดานนี้ตั้งค่าเป็น "เพื่อนกลุ่ม" เฉพาะผู้ที่เจ้าของกระดานเพิ่มชื่อเข้ากระดานแล้วเท่านั้นจึงจะเข้าถึงได้'
                : error ||
                  'บอร์ดนี้อาจถูกลบไปแล้ว หรือคุณยังไม่ได้รับสิทธิ์ให้เข้าถึงเนื้อหา'
            }
            actionLabel="กลับสู่หน้าแดชบอร์ด"
            onAction={() => {
              window.location.href = profile ? '/dashboard' : '/';
            }}
          />
        </div>
      ) : shouldMountWorkspace && board && activeBg ? (
        <div
          className={`relative ${
            isFullViewportView
              ? 'h-[100dvh] overflow-hidden'
              : 'min-h-[100dvh] overflow-x-hidden'
          } flex ${
            useAbsoluteToolbar || !isVerticalToolbar ? 'flex-col' : 'flex-row'
          } bg-canvas text-ink transition-colors`}
        >
          <BoardBackgroundLayer
        pattern={activeBg.pattern}
        opacity={activeBg.opacity}
        imageUrl={activeBg.imageUrl}
        tint={activeBg.tint}
        tintIntensity={activeBg.tintIntensity}
        positioning="fixed"
      />

      <div
        className={
          isVerticalToolbar
            ? useAbsoluteToolbar
              ? `absolute ${
                  isRightToolbar ? 'right-0' : 'left-0'
                } inset-y-0 z-30 pointer-events-none`
              : `relative z-30 h-full shrink-0 pointer-events-none ${
                  isRightToolbar ? 'order-2' : 'order-1'
                }`
            : useAbsoluteToolbar
            ? `absolute ${
                isBottomToolbar ? 'bottom-0' : 'top-0'
              } inset-x-0 z-30 pointer-events-none`
            : `relative z-30 shrink-0 pointer-events-none ${
                isBottomToolbar ? 'order-2' : 'order-1'
              }`
        }
      >
        <BoardToolbar
          key={`${effectiveToolbarPos}-${dockAnimKey}`}
          board={board}
          crumbs={crumbs}
          activeViewers={activeViewers}
          view={activeView}
          onView={handleLayoutChange}
          search={postSearch}
          onSearch={setPostSearch}
          sortOrder={postSort}
          onSortOrderChange={handleSortOrderChange}
          typeFilters={postTypeFilters}
          onToggleTypeFilter={handleToggleTypeFilter}
          onClearTypeFilters={handleClearTypeFilters}
          onResetFilters={handleResetFilters}
          typeCounts={postTypeCounts}
          totalScopePosts={scopePosts.length}
          isOwner={isOwner}
          canManageSettings={canManageSettings}
          chatOpen={chatOpen}
          unreadChatCount={unreadChatCount}
          onToggleChat={() => setChatOpen((prev) => !prev)}
          onShare={() => setShareOpen(true)}
          onSettings={() => setSettingsOpen(true)}
          position={effectiveToolbarPos}
          canDock={canDockToolbar}
          compactVertical={compactVerticalToolbar}
          onToggleCompactVertical={handleToggleCompactVertical}
          compactHorizontal={isDesktop ? compactHorizontalToolbar : compactMobileToolbar}
          onToggleCompactHorizontal={
            isDesktop ? handleToggleCompactHorizontal : handleToggleCompactMobile
          }
          onHorizontalHeightChange={handleHorizontalToolbarHeightChange}
          onStartDragDock={handleStartDragDock}
          isDraggingDock={dragDockTarget !== null}
          shouldAnimateDock={dockAnimKey > 0}
        />
      </div>
      {/* Progressive Frosted Blur Curtain beside & behind floating toolbar across all 4 edges (sibling of <main> so card backdrop-filter stays live) */}
      {isFloatingUnderToolbarView && (() => {
        const clampedTint = Math.max(0, Math.min(100, activeBg.tintIntensity));
        const tintHex = clampedTint > 0 ? resolveBackgroundTintHex(activeBg.tint) : null;
        const isCustomPhotoBg = activeBg.pattern === 'custom' && Boolean(activeBg.imageUrl);
        const blurClasses =
          effectiveToolbarPos === 'bottom'
            ? {
                l1: 'toolbar-blur-bottom-layer-1',
                l2: 'toolbar-blur-bottom-layer-2',
                l3: 'toolbar-blur-bottom-layer-3',
                veil: 'toolbar-blur-bottom-veil',
              }
            : effectiveToolbarPos === 'left'
            ? {
                l1: 'toolbar-blur-left-layer-1',
                l2: 'toolbar-blur-left-layer-2',
                l3: 'toolbar-blur-left-layer-3',
                veil: 'toolbar-blur-left-veil',
              }
            : effectiveToolbarPos === 'right'
            ? {
                l1: 'toolbar-blur-right-layer-1',
                l2: 'toolbar-blur-right-layer-2',
                l3: 'toolbar-blur-right-layer-3',
                veil: 'toolbar-blur-right-veil',
              }
            : {
                l1: 'toolbar-blur-layer-1',
                l2: 'toolbar-blur-layer-2',
                l3: 'toolbar-blur-layer-3',
                veil: 'toolbar-blur-veil',
              };
        const curtainStyle: React.CSSProperties = isVerticalToolbar
          ? { width: floatingToolbarWidth + 16 }
          : { height: floatingToolbarHeight + 12 };
        const curtainPosClass = isVerticalToolbar
          ? `${isRightToolbar ? 'right-0' : 'left-0'} inset-y-0`
          : `${isBottomToolbar ? 'bottom-0' : 'top-0'} inset-x-0`;
        return (
          <div
            aria-hidden="true"
            style={curtainStyle}
            className={`absolute ${curtainPosClass} z-20 pointer-events-none select-none overflow-hidden transition-[width,height] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]`}
          >
            <div className={`absolute inset-0 ${blurClasses.l1}`} />
            <div className={`absolute inset-0 ${blurClasses.l2}`} />
            <div className={`absolute inset-0 ${blurClasses.l3}`} />
            {!isCustomPhotoBg && (
              <div className={`absolute inset-0 ${blurClasses.veil}`}>
                <div className="absolute inset-0 bg-canvas" />
                {tintHex && (
                  <>
                    <div
                      className="absolute inset-0 dark:hidden"
                      style={{
                        backgroundColor: tintHex,
                        opacity: (clampedTint / 100) * 0.72,
                      }}
                    />
                    <div
                      className="absolute inset-0 hidden dark:block"
                      style={{
                        backgroundColor: tintHex,
                        opacity: (clampedTint / 100) * 0.46,
                      }}
                    />
                  </>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Workspace Body — full height under the progressive blur curtain so cards blur smoothly without a hard cut-off line */}
      <main
        style={
          isDesktopCalendarView
            ? isVerticalToolbar
              ? {
                  paddingTop: 12,
                  paddingBottom: 12,
                  paddingLeft: isRightToolbar ? 20 : floatingToolbarWidth + 6,
                  paddingRight: isRightToolbar ? floatingToolbarWidth + 6 : 20,
                }
              : isBottomToolbar
              ? {
                  paddingTop: 14,
                  paddingBottom: floatingToolbarHeight + 6,
                  paddingLeft: 24,
                  paddingRight: 24,
                }
              : {
                  paddingTop: floatingToolbarHeight + 6,
                  paddingBottom: 14,
                  paddingLeft: 24,
                  paddingRight: 24,
                }
            : isWhiteboardView
            ? !isDesktop
              ? {
                  paddingTop: floatingToolbarHeight + 4,
                  paddingBottom: 10,
                  paddingLeft: 10,
                  paddingRight: 10,
                }
              : isVerticalToolbar
              ? {
                  paddingTop: 12,
                  paddingBottom: 12,
                  paddingLeft: isRightToolbar ? 20 : floatingToolbarWidth + 6,
                  paddingRight: isRightToolbar ? floatingToolbarWidth + 6 : 20,
                }
              : isBottomToolbar
              ? {
                  paddingTop: 16,
                  paddingBottom: floatingToolbarHeight + 4,
                  paddingLeft: 24,
                  paddingRight: 24,
                }
              : {
                  paddingTop: floatingToolbarHeight + 4,
                  paddingBottom: 16,
                  paddingLeft: 24,
                  paddingRight: 24,
                }
            : undefined
        }
        className={`${
          useAbsoluteToolbar ? '' : isRightToolbar || isBottomToolbar ? 'order-1' : 'order-2'
        } ${
          isColumnView
            ? 'relative z-10 flex-1 min-h-0 min-w-0 w-full flex flex-col pb-0 px-0'
            : isWhiteboardView
            ? 'relative z-10 flex-1 min-h-0 min-w-0 w-full flex flex-col transition-[padding] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
            : isMasonryView
            ? 'relative z-10 flex-1 min-h-0 min-w-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain'
            : isTimelineView
            ? 'relative z-10 flex-1 min-h-0 min-w-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain'
            : isMobileCalendarScroll
            ? 'relative z-10 flex-1 min-h-0 min-w-0 w-full overflow-y-auto overflow-x-hidden overscroll-contain'
            : isCalendarView
            ? 'relative z-10 flex-1 min-h-0 min-w-0 flex flex-col w-full transition-[padding] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
            : 'relative z-10 flex-1 min-w-0 px-3 sm:px-6 pt-2 pb-16 w-full'
        }`}
      >
        <div
          key={activeView}
          style={
            isMasonryView || isTimelineView || isMobileCalendarScroll
              ? isVerticalToolbar
                ? {
                    paddingTop: 18,
                    ...(isRightToolbar
                      ? { paddingRight: floatingToolbarWidth + 14 }
                      : { paddingLeft: floatingToolbarWidth + 14 }),
                  }
                : isBottomToolbar
                ? {
                    paddingTop: 20,
                    paddingBottom: Math.max(96, floatingToolbarHeight + 36),
                  }
                : { paddingTop: Math.max(0, floatingToolbarHeight + 10) }
              : undefined
          }
          className={
            isColumnView || isWhiteboardView
              ? 'page-enter flex-1 min-h-0 flex flex-col'
              : isMasonryView
              ? 'page-enter w-full px-3 sm:px-6 pb-24 transition-[padding] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
              : isTimelineView
              ? 'page-enter w-full px-3 sm:px-6 pb-16 transition-[padding] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
              : isMobileCalendarScroll
              ? 'page-enter w-full px-3 sm:px-6 pb-12 transition-[padding] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
              : isCalendarView
              ? 'page-enter flex-1 min-h-0 flex flex-col'
              : 'page-enter'
          }
        >
        {filteredPosts.length === 0 &&
        activeView !== 'column' &&
        activeView !== 'whiteboard' &&
        activeView !== 'calendar' &&
        activeView !== 'timeline' ? (
          <EmptyState
            icon={<Sparkles className="w-7 h-7" />}
            title={
              postSearch || postTypeFilters.length > 0
                ? 'ไม่พบโพสต์ที่ตรงกับตัวกรองหรือคำค้นหา'
                : 'กระดานนี้พร้อมสำหรับไอเดียของคุณแล้ว'
            }
            description={
              postSearch || postTypeFilters.length > 0
                ? 'ลองล้างตัวกรองประเภทโพสต์หรือคำค้นหาของคุณ'
                : canEdit
                ? 'เริ่มต้นเพิ่มโน้ตข้อความ รูปภาพ วิดีโอ ลิงก์ หรือไฟล์เอกสารแรกได้เลย'
                : 'ยังไม่มีโพสต์ที่เผยแพร่บนกระดานนี้'
            }
            actionLabel={
              postSearch || postTypeFilters.length > 0
                ? 'ล้างตัวกรองทั้งหมด'
                : canEdit
                ? 'เพิ่มโพสต์แรก'
                : undefined
            }
            onAction={() => {
              if (postSearch || postTypeFilters.length > 0) {
                setPostSearch('');
                handleResetFilters();
              } else {
                openNewDraft();
              }
            }}
          />
        ) : activeView === 'whiteboard' ? (
          <Suspense fallback={<BoardViewFallback />}>
            <WhiteboardCanvas
              boardTitle={board.title}
              elements={board.whiteboardElements || []}
              canEdit={canEdit}
              currentUserId={profile?.uid}
              currentUserName={profile?.displayName}
              hasCustomBackground={hasCustomBackground}
              placeDockTop={isBottomToolbar}
              onSaveElements={handleSaveWhiteboardElements}
            />
          </Suspense>
        ) : activeView === 'column' ? (
          <ColumnLayout
            columns={effectiveColumns}
            posts={filteredPosts}
            reactions={reactions}
            currentUserId={profile?.uid}
            canEdit={canEdit}
            allowComments={allowComments}
            allowReactions={allowReactions}
            topInset={
              !isVerticalToolbar && !isBottomToolbar
                ? Math.max(0, floatingToolbarHeight + 10)
                : 0
            }
            bottomInset={
              isBottomToolbar ? Math.max(96, floatingToolbarHeight + 28) : 0
            }
            leftInset={
              effectiveToolbarPos === 'left'
                ? Math.max(0, floatingToolbarWidth + 10)
                : 0
            }
            rightInset={
              effectiveToolbarPos === 'right'
                ? Math.max(0, floatingToolbarWidth + 10)
                : 0
            }
            onEdit={openEditDraft}
            onDelete={setDeletingPost}
            onColorChange={handleColorChange}
            onToggleReaction={handleToggleReaction}
            onOpenDetail={(p) => setDetailPostId(p.id)}
            onAddPostInColumn={(col) => openNewDraft(col)}
            onMovePostToColumn={handleMoveColumn}
            onAddColumn={canManageColumns ? handleAddColumn : undefined}
            onRenameColumn={canManageColumns ? handleRenameColumn : undefined}
            onReorderColumns={canManageColumns ? handleReorderColumns : undefined}
            onDeleteColumn={
              canManageColumns ? (col) => setDeletingColumn(col) : undefined
            }
          />
        ) : activeView === 'timeline' ? (
          <Suspense fallback={<BoardViewFallback />}>
            <TimelineLayout
              milestones={board.milestones || []}
              posts={filteredPosts}
              reactions={reactions}
              currentUserId={profile?.uid}
              canEdit={canEdit}
              canManageMilestones={canEdit}
              allowComments={allowComments}
              allowReactions={allowReactions}
              preserveOrder={postSort !== 'default'}
              searchQuery={postSearch}
              boardTint={activeBg?.tint}
              boardTintIntensity={activeBg?.tintIntensity}
              onDelete={setDeletingPost}
              onColorChange={handleColorChange}
              onToggleReaction={handleToggleReaction}
              onOpenDetail={(p) => setDetailPostId(p.id)}
              onSaveMilestones={handleSaveMilestones}
              onSaveTimelineNote={handleSaveTimelineNote}
              onMoveNoteToMilestone={handleMoveNoteToMilestone}
              externalEditPost={timelineEditReq}
            />
          </Suspense>
        ) : activeView === 'calendar' ? (
          <Suspense fallback={<BoardViewFallback />}>
            <CalendarLayout
              posts={filteredPosts}
              reactions={reactions}
              currentUserId={profile?.uid}
              canEdit={canEdit}
              allowComments={allowComments}
              allowReactions={allowReactions}
              searchQuery={postSearch}
              boardTint={activeBg?.tint}
              boardTintIntensity={activeBg?.tintIntensity}
              onDelete={setDeletingPost}
              onColorChange={handleColorChange}
              onToggleReaction={handleToggleReaction}
              onOpenDetail={(p) => setDetailPostId(p.id)}
              onSaveCalendarNote={handleSaveCalendarNote}
              onMovePostToDate={handleMovePostToDate}
              externalOpenRequest={calendarOpenReq}
            />
          </Suspense>
        ) : (
          <MasonryLayout
            posts={filteredPosts}
            reactions={reactions}
            currentUserId={profile?.uid}
            canEdit={canEdit}
            allowComments={allowComments}
            allowReactions={allowReactions}
            onEdit={openEditDraft}
            onDelete={setDeletingPost}
            onColorChange={handleColorChange}
            onToggleReaction={handleToggleReaction}
            onOpenDetail={(p) => setDetailPostId(p.id)}
          />
        )}
        </div>
      </main>

      {/* Floating Bottom-Right "+ โพสต์" FAB — shifts cleanly away from bottom/right docked toolbar & matches board color theme */}
      {canEdit &&
        activeView !== 'calendar' &&
        activeView !== 'timeline' &&
        activeView !== 'whiteboard' && (
        <div
          style={
            isBottomToolbar
              ? { bottom: floatingToolbarHeight + 14 }
              : isRightToolbar
              ? { right: floatingToolbarWidth + 16 }
              : undefined
          }
          className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-[60] transition-[bottom,right] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          <Tooltip
            label={`เปิดหน้าเพิ่มโพสต์ครบ ${MAX_POST_DRAFTS} หน้าแล้ว`}
            description="เผยแพร่หรือปิดฉบับร่างเดิมก่อนเปิดหน้าใหม่"
            side="top"
            disabled={!isDraftLimitReached}
          >
            <button
              type="button"
              onClick={() => openNewDraft()}
              aria-label={
                isDraftLimitReached
                  ? `เปิดหน้าเพิ่มโพสต์ครบสูงสุด ${MAX_POST_DRAFTS} หน้าแล้ว`
                  : 'เพิ่มโพสต์ใหม่'
              }
              aria-disabled={isDraftLimitReached}
              style={fabAccentVars}
              className={`h-12 px-5 rounded-2xl btn-3d text-sm font-display font-bold inline-flex items-center gap-2 transition-[transform,filter,opacity,box-shadow] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isDraftLimitReached
                  ? 'opacity-60 cursor-not-allowed'
                  : 'hover:scale-[1.03] active:scale-[0.97]'
              } ${
                boardAccent.hasTint
                  ? 'btn-3d-board-accent'
                  : 'btn-3d-primary shadow-[0_12px_28px_-8px_rgba(0,0,0,0.45)] dark:shadow-[0_12px_30px_-6px_rgba(0,0,0,0.75)]'
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>โพสต์</span>
            </button>
          </Tooltip>
        </div>
      )}

      {/* Live 4-Edge Drag-to-Dock Preview Overlay */}
      {dragDockTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            className="fixed inset-0 z-[120] pointer-events-none select-none bg-black/[0.08] dark:bg-black/[0.26] backdrop-blur-[1px] animate-fade-in"
          >
            {TOOLBAR_POSITION_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isActive = dragDockTarget === opt.id;
              const sideW = compactVerticalToolbar
                ? isTabletViewport
                  ? 'w-[58px]'
                  : 'w-[66px]'
                : isTabletViewport
                ? 'w-[228px]'
                : 'w-[264px]';
              const horizH = compactHorizontalToolbar
                ? isTabletViewport
                  ? 'h-[48px]'
                  : 'h-[56px]'
                : isTabletViewport
                ? 'h-[98px]'
                : 'h-[112px]';
              const boxClass =
                opt.id === 'top'
                  ? `top-3 inset-x-6 ${isActive ? horizH : 'h-12'}`
                  : opt.id === 'bottom'
                  ? `bottom-3 inset-x-6 ${isActive ? horizH : 'h-12'}`
                  : opt.id === 'left'
                  ? `left-4 inset-y-3 ${isActive ? sideW : 'w-12'}`
                  : `right-4 inset-y-3 ${isActive ? sideW : 'w-12'}`;

              return (
                <div
                  key={opt.id}
                  className={`fixed ${boxClass} rounded-2xl flex items-center justify-center transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? 'bg-white/75 dark:bg-neutral-900/75 backdrop-blur-xl border-2 border-neutral-900/80 dark:border-white/85 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.35)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]'
                      : 'bg-white/25 dark:bg-white/[0.05] border border-dashed border-neutral-900/25 dark:border-white/20 opacity-65'
                  }`}
                >
                  {isActive && (
                    <div
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-display font-bold shadow-lg ${
                        compactVerticalToolbar && (opt.id === 'left' || opt.id === 'right')
                          ? 'flex-col px-1.5 py-2.5 text-[10px] gap-1 text-center'
                          : ''
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>
                        {compactVerticalToolbar && (opt.id === 'left' || opt.id === 'right')
                          ? opt.shortLabel
                          : opt.dropLabel}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-3.5 py-2 rounded-full surface-3d text-xs font-medium text-ink shadow-xl">
              ปล่อยเมาส์เพื่อวาง · กด Esc เพื่อยกเลิก
            </div>
          </div>,
          document.body
        )}

      {/* Board Real-Time Chat Drawer (lazy-loaded on first open; kept mounted for smooth close animation) */}
      {(chatOpen || everOpenedChat) && (() => {
        const showPostFab =
          canEdit &&
          activeView !== 'calendar' &&
          activeView !== 'timeline' &&
          activeView !== 'whiteboard';
        const chatDockTop =
          !isVerticalToolbar && !isBottomToolbar
            ? Math.max(72, floatingToolbarHeight + 4)
            : 16;
        const chatDockBottom = isBottomToolbar
          ? showPostFab
            ? floatingToolbarHeight + 74
            : floatingToolbarHeight + 6
          : showPostFab
          ? 86
          : 20;
        const chatDockRight = isRightToolbar ? floatingToolbarWidth + 16 : 24;
        const chatDockLeft = effectiveToolbarPos === 'left' ? floatingToolbarWidth : 0;
        return (
          <Suspense fallback={null}>
            <BoardChatPanel
              isOpen={chatOpen}
              onClose={() => setChatOpen(false)}
              board={board}
              posts={visiblePosts.filter((p) => !isCalendarItem(p) && !isTimelineItem(p))}
              members={members}
              workspaceUsers={workspaceUsers}
              activeViewers={activeViewers}
              messages={chatMessages}
              isOwner={isOwner}
              onOpenPost={(postId) => setDetailPostId(postId)}
              dockTop={chatDockTop}
              dockBottom={chatDockBottom}
              dockRight={chatDockRight}
              dockLeft={chatDockLeft}
            />
          </Suspense>
        );
      })()}

      {/* Modals & Bottom-Right Multi-Draft Post Composer (for non-calendar/timeline views) */}
      {(drafts.length > 0 || everOpenedComposer) && (
        <Suspense fallback={null}>
          <CreatePostModal
            boardId={board.id}
            columns={activeView === 'column' ? effectiveColumns : []}
            showDatePicker={false}
            drafts={drafts}
            activeDraftId={activeDraftId}
            onUpdateDraft={updateDraft}
            onActivateDraft={activateDraft}
            onMinimizeActive={minimizeActiveDraft}
            onCloseDraft={closeDraft}
            onCloseAllDrafts={closeAllDrafts}
            dockRightOffset={isRightToolbar ? floatingToolbarWidth : 0}
            dockBottomOffset={isBottomToolbar ? Math.max(0, floatingToolbarHeight - 8) : 0}
            dockLeftOffset={effectiveToolbarPos === 'left' ? floatingToolbarWidth : 0}
          />
        </Suspense>
      )}

      {(Boolean(detailPostId) || everOpenedDetail) && (
        <Suspense fallback={null}>
          <PostDetailModal
            post={detailPost}
            onClose={() => setDetailPostId(null)}
            reactions={reactions}
            isBoardOwner={isOwner}
            allowComments={allowComments}
            allowReactions={allowReactions}
            onToggleReaction={handleToggleReaction}
            onEditPost={(p) => {
              setDetailPostId(null);
              if (activeView === 'calendar' && isCalendarItem(p)) {
                setCalendarOpenReq({ nonce: Date.now(), editingPost: p });
              } else if (activeView === 'timeline' && isTimelineItem(p)) {
                setTimelineEditReq({ nonce: Date.now(), post: p });
              } else {
                openEditDraft(p);
              }
            }}
            onDeletePost={(p) => {
              setDetailPostId(null);
              setDeletingPost(p);
            }}
            currentIndex={detailPostIndex >= 0 ? detailPostIndex : undefined}
            totalPosts={orderedDetailPosts.length}
            onPrev={orderedDetailPosts.length > 1 ? handlePrevDetailPost : undefined}
            onNext={orderedDetailPosts.length > 1 ? handleNextDetailPost : undefined}
          />
        </Suspense>
      )}

      {(shareOpen || everOpenedShare) && (
        <Suspense fallback={null}>
          <ShareBoardModal
            isOpen={shareOpen}
            onClose={() => setShareOpen(false)}
            board={board}
            members={members}
            isOwner={isOwner}
          />
        </Suspense>
      )}

      {canManageSettings && (settingsOpen || everOpenedSettings) && (
        <Suspense fallback={null}>
          <BoardSettingsModal
            isOpen={settingsOpen}
            onClose={() => {
              setBgPreview(null);
              setSettingsOpen(false);
            }}
            board={board}
            isOwner={isOwner}
            onPreviewBackground={setBgPreview}
            onDefaultLayoutSaved={handleLayoutChange}
            onOpenDuplicateExport={openDuplicateExport}
          />
        </Suspense>
      )}

      {(dupExportState.open || everOpenedDupExport) && (
        <Suspense fallback={null}>
          <DuplicateExportModal
            isOpen={dupExportState.open}
            onClose={() => setDupExportState((s) => ({ ...s, open: false }))}
            board={board}
            posts={visiblePosts}
            folders={folders}
            initialTab={dupExportState.tab}
            onDuplicated={(newBoardId) => navigate(`/board/${newBoardId}`)}
          />
        </Suspense>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingPost)}
        onClose={() => setDeletingPost(null)}
        onConfirm={handleConfirmDeletePost}
        title="ยืนยันการลบโพสต์นี้หรือไม่?"
        message="หลังกดลบ คุณยังสามารถกดปุ่ม 'เลิกทำ' บนแถบแจ้งเตือนเพื่อกู้คืนโพสต์ได้ภายใน 6 วินาที"
        confirmLabel="ลบโพสต์"
      />

      <ConfirmDialog
        isOpen={Boolean(deletingColumn)}
        onClose={() => setDeletingColumn(null)}
        onConfirm={handleConfirmDeleteColumn}
        loading={deleteColLoading}
        title={`ยืนยันการลบคอลัมน์ "${deletingColumn || ''}" หรือไม่?`}
        message="การ์ดทั้งหมดในคอลัมน์นี้จะถูกย้ายไปยังคอลัมน์แรกโดยอัตโนมัติ"
        confirmLabel="ลบคอลัมน์"
      />
        </div>
      ) : null}

      {showLoaderOverlay && (
        <TackiPageLoader
          key={`board-loader-${boardId || 'none'}`}
          overlay
          exiting={!loading && loaderPhase === 'revealing'}
          label="กำลังเปิดกระดาน"
        />
      )}
    </>
  );
};
