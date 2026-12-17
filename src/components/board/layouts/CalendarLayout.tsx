import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Image as ImageIcon,
  Link2,
  MapPin,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  StickyNote,
  Video,
} from 'lucide-react';
import { Post, PostReaction, ReactionType } from '../../../types';
import { POST_COLORS } from '../../../config/constants';
import { resolveBoardCalendarTheme } from '../../../config/boardBackgrounds';
import { PostCard } from '../PostCard';
import { Modal } from '../../ui/Modal';
import { Tooltip } from '../../ui/Tooltip';
import {
  CalendarLivePreview,
  CalendarNoteModal,
  CalendarNotePayload,
} from './CalendarNoteModal';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../contexts/ThemeContext';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { canManagePost } from '../../../services/authService';
import {
  diffDateKeysInDays,
  getPostCalendarDate,
  getPostCalendarEndDate,
  parseDateKey,
  shiftDateKeyByDays,
  toLocalDateKey,
} from '../../../utils/calendarDates';

export {
  diffDateKeysInDays,
  getPostCalendarDate,
  getPostCalendarEndDate,
  shiftDateKeyByDays,
  toLocalDateKey,
};

const WEEKDAYS_TH = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const WEEKDAYS_MINI_TH = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const MONTHS_TH = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

function listDateKeysBetween(startKey: string, endKey: string, maxDays = 62): string[] {
  const start = parseDateKey(startKey);
  const end = parseDateKey(endKey >= startKey ? endKey : startKey);
  const keys: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor <= end && keys.length < maxDays) {
    keys.push(toLocalDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

function formatThaiFullDate(key: string): string {
  const d = parseDateKey(key);
  return d.toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatThaiShortDate(key: string): string {
  const d = parseDateKey(key);
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
  });
}

interface CalendarCell {
  dateKey: string;
  day: number;
  inCurrentMonth: boolean;
  isWeekend: boolean;
}

function buildMonthGrid(year: number, month: number, fixedSixRows = false): CalendarCell[] {
  const firstDay = new Date(year, month, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalSlots = fixedSixRows || startDow + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalSlots; i++) {
    const d = new Date(year, month, 1 - startDow + i);
    const dow = d.getDay();
    cells.push({
      dateKey: toLocalDateKey(d),
      day: d.getDate(),
      inCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return cells;
}

function getPostTypeIcon(type: Post['type']) {
  switch (type) {
    case 'image':
      return <ImageIcon className="w-3 h-3 shrink-0 opacity-75" />;
    case 'video':
      return <Video className="w-3 h-3 shrink-0 opacity-75" />;
    case 'code':
      return <Code2 className="w-3 h-3 shrink-0 opacity-75" />;
    case 'link':
      return <Link2 className="w-3 h-3 shrink-0 opacity-75" />;
    case 'file':
      return <FileText className="w-3 h-3 shrink-0 opacity-75" />;
    default:
      return null;
  }
}

interface CalendarLayoutProps {
  posts: Post[];
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  allowComments?: boolean;
  allowReactions?: boolean;
  searchQuery?: string;
  boardTint?: string;
  boardTintIntensity?: number;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
  onSaveCalendarNote: (payload: CalendarNotePayload, editingPost?: Post | null) => Promise<void>;
  onMovePostToDate: (postId: string, targetDateKey: string) => Promise<void>;
  /** Triggered by the bottom-right "+ เพิ่มโน๊ต" FAB or editing a calendar note from PostDetailModal */
  externalOpenRequest?: { nonce: number; dateKey?: string; editingPost?: Post | null } | null;
}

export const CalendarLayout: React.FC<CalendarLayoutProps> = ({
  posts,
  reactions,
  currentUserId,
  canEdit,
  allowComments = true,
  allowReactions = true,
  searchQuery = '',
  boardTint = 'default',
  boardTintIntensity = 0,
  onDelete,
  onColorChange,
  onToggleReaction,
  onOpenDetail,
  onSaveCalendarNote,
  onMovePostToDate,
  externalOpenRequest = null,
}) => {
  const { profile, firebaseUser } = useAuth();
  const { theme } = useTheme();
  const calTheme = useMemo(
    () => resolveBoardCalendarTheme(boardTint, boardTintIntensity, theme === 'dark'),
    [boardTint, boardTintIntensity, theme]
  );
  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const nowDate = useMemo(() => parseDateKey(todayKey), [todayKey]);

  const [viewYear, setViewYear] = useState(nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(nowDate.getMonth());
  const [miniYear, setMiniYear] = useState(nowDate.getFullYear());
  const [miniMonth, setMiniMonth] = useState(nowDate.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  // Keep mini calendar synced whenever main calendar month changes
  React.useEffect(() => {
    setMiniYear(viewYear);
    setMiniMonth(viewMonth);
  }, [viewYear, viewMonth]);

  // Dual-mode Calendar Note Panel state: Left Sidebar (default) or Modeless Draggable Floating Window
  const canSwitchNoteMode = useMediaQuery('(min-width: 768px)');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isNoteDockedLeft, setIsNoteDockedLeft] = useState(true);
  const [notePanelState, setNotePanelState] = useState<{
    open: boolean;
    dateKey: string;
    editingPost: Post | null;
  }>({
    open: false,
    dateKey: todayKey,
    editingPost: null,
  });

  const isNoteShowingInLeftSidebar =
    notePanelState.open && (!canSwitchNoteMode || isNoteDockedLeft);
  const showDesktopSidebarColumn =
    !sidebarCollapsed || (isNoteShowingInLeftSidebar && canSwitchNoteMode);

  // Live "(ไม่มีชื่อ)" draft preview bar displayed inside the target day cell(s) while side panel is open
  const [livePreview, setLivePreview] = useState<CalendarLivePreview | null>(null);

  // Day detail modal (desktop day number click / "+ อีก N โน้ต")
  const [dayModalDateKey, setDayModalDateKey] = useState<string | null>(null);

  // Drag-and-drop across dates
  const [draggingPostId, setDraggingPostId] = useState<string | null>(null);
  const [dragOverDateKey, setDragOverDateKey] = useState<string | null>(null);

  // Mobile horizontal swipe for changing months
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const leftSidebarSlotRef = useRef<HTMLDivElement>(null);
  const desktopGridRef = useRef<HTMLDivElement>(null);
  const lastHandledNonceRef = useRef<number>(0);

  // Handle "+ เพิ่มโน๊ต" FAB or edit request from PostDetailModal
  React.useEffect(() => {
    if (!externalOpenRequest || externalOpenRequest.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = externalOpenRequest.nonce;
    if (!canEdit) return;
    if (externalOpenRequest.editingPost) {
      const targetDate = getPostCalendarDate(externalOpenRequest.editingPost);
      const d = parseDateKey(targetDate);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
      setSelectedDateKey(targetDate);
      setNotePanelState({
        open: true,
        dateKey: targetDate,
        editingPost: externalOpenRequest.editingPost,
      });
      return;
    }
    const targetDate = externalOpenRequest.dateKey || selectedDateKey || todayKey;
    setSelectedDateKey(targetDate);
    setNotePanelState({
      open: true,
      dateKey: targetDate,
      editingPost: null,
    });
  }, [externalOpenRequest, canEdit, selectedDateKey, todayKey]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekRowCount = Math.ceil(cells.length / 7);
  const miniCells = useMemo(
    () => buildMonthGrid(miniYear, miniMonth, true),
    [miniYear, miniMonth]
  );

  const goPrevMiniMonth = () => {
    if (miniMonth === 0) {
      setMiniYear((y) => y - 1);
      setMiniMonth(11);
    } else {
      setMiniMonth((m) => m - 1);
    }
  };

  const goNextMiniMonth = () => {
    if (miniMonth === 11) {
      setMiniYear((y) => y + 1);
      setMiniMonth(0);
    } else {
      setMiniMonth((m) => m + 1);
    }
  };

  // Expand posts across their scheduledDate..scheduledEndDate range
  const postsByDate = useMemo(() => {
    const map = new Map<string, Post[]>();
    for (const post of posts) {
      const startKey = getPostCalendarDate(post);
      const endKey = getPostCalendarEndDate(post);
      const coveredKeys = listDateKeysBetween(startKey, endKey);
      for (const key of coveredKeys) {
        const list = map.get(key) || [];
        list.push(post);
        map.set(key, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        const ta = a.scheduledTime || '99:99';
        const tb = b.scheduledTime || '99:99';
        if (ta !== tb) return ta.localeCompare(tb);
        return a.createdAt - b.createdAt;
      });
    }
    return map;
  }, [posts]);

  // Live preview covered dates set
  const previewDateKeys = useMemo(() => {
    if (!livePreview || !livePreview.scheduledDate) return new Set<string>();
    return new Set(
      listDateKeysBetween(
        livePreview.scheduledDate,
        livePreview.scheduledEndDate || livePreview.scheduledDate
      )
    );
  }, [livePreview]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
  const monthPostCount = useMemo(() => {
    const uniqueIds = new Set<string>();
    for (const [k, list] of postsByDate.entries()) {
      if (k.startsWith(monthPrefix)) {
        list.forEach((p) => uniqueIds.add(p.id));
      }
    }
    return uniqueIds.size;
  }, [postsByDate, monthPrefix]);

  const isCurrentMonth =
    viewYear === nowDate.getFullYear() && viewMonth === nowDate.getMonth();

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(nowDate.getFullYear());
    setViewMonth(nowDate.getMonth());
    setSelectedDateKey(todayKey);
  };

  const openNoteCreator = (dateKey: string) => {
    if (!canEdit) return;
    setSelectedDateKey(dateKey);
    if (isNoteDockedLeft && sidebarCollapsed) {
      setSidebarCollapsed(false);
    }
    setNotePanelState({
      open: true,
      dateKey,
      editingPost: null,
    });
  };

  const handleEditCalendarPost = (post: Post) => {
    if (isNoteDockedLeft && sidebarCollapsed) {
      setSidebarCollapsed(false);
    }
    setNotePanelState({
      open: true,
      dateKey: getPostCalendarDate(post),
      editingPost: post,
    });
  };

  const handleDockedChange = (nextDocked: boolean) => {
    setIsNoteDockedLeft(nextDocked);
    if (nextDocked) {
      setSidebarCollapsed(false);
    }
  };

  const handleSelectCellDate = (cell: CalendarCell) => {
    setSelectedDateKey(cell.dateKey);
    if (!cell.inCurrentMonth) {
      const d = parseDateKey(cell.dateKey);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  };

  const handleDropOnDate = async (targetDateKey: string, e: React.DragEvent) => {
    e.preventDefault();
    const postId =
      e.dataTransfer.getData('text/tackipad-calendar-post') || draggingPostId;
    setDragOverDateKey(null);
    setDraggingPostId(null);
    if (!postId) return;
    const draggedPost = posts.find((p) => p.id === postId);
    if (!draggedPost) return;
    if (getPostCalendarDate(draggedPost) === targetDateKey) return;
    await onMovePostToDate(postId, targetDateKey);
  };

  const selectedDayPosts = postsByDate.get(selectedDateKey) || [];
  const modalDayPosts = dayModalDateKey ? postsByDate.get(dayModalDateKey) || [] : [];

  const getColorMeta = (colorId: string) =>
    POST_COLORS.find((c) => c.id === colorId) || POST_COLORS[0];

  const handleMobileTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleMobileTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNextMonth();
      else goPrevMonth();
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4 md:space-y-0 md:flex-1 md:min-h-0 md:flex md:flex-col">
      {/* ============================================================
          MAIN WORKSPACE ROW: Collapsible Left Sidebar (Mini Calendar <-> Note Form) + Viewport-Fitted Main Calendar Grid
          - Keeping CalendarNoteModal in index 0 of leftSidebarSlotRef preserves form state across Docked <-> Floating!
         ============================================================ */}
      <div className="md:flex md:flex-1 md:min-h-0 md:items-stretch">
        <div
          ref={leftSidebarSlotRef}
          className={`w-full shrink-0 md:h-full md:min-h-0 md:overflow-hidden md:transition-[width,margin] md:duration-[340ms] md:ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showDesktopSidebarColumn
              ? 'tablet-cal-sidebar-slot md:w-[236px] lg:w-[268px] xl:w-[316px] md:mr-3 xl:mr-4'
              : 'md:w-0 md:mr-0 md:pointer-events-none'
          } ${notePanelState.open ? 'mb-3 md:mb-0' : ''}`}
        >
          {/* Fixed-width layout box with NO transform/opacity/will-change so child backdrop-filter blur stays 100% live */}
          <div className="tablet-cal-sidebar-track w-full md:w-[236px] lg:w-[268px] xl:w-[316px] md:h-full md:min-h-0">
          {/* Note Form Panel (shows inside this sidebar when open & docked, or portals to a movable window when floated) */}
          <CalendarNoteModal
            isOpen={notePanelState.open}
            initialDateKey={notePanelState.dateKey}
            editingPost={notePanelState.editingPost}
            docked={isNoteDockedLeft}
            canSwitchMode={canSwitchNoteMode}
            dockTargetRef={showDesktopSidebarColumn ? leftSidebarSlotRef : desktopGridRef}
            onDockedChange={handleDockedChange}
            onClose={() =>
              setNotePanelState((prev) => ({ ...prev, open: false, editingPost: null }))
            }
            onSave={onSaveCalendarNote}
            onDraftPreviewChange={setLivePreview}
          />

          {/* Default Desktop Left Sidebar (opacity/slide lives directly on the glass element so backdrop-filter never breaks) */}
          {!isNoteShowingInLeftSidebar && (
            <aside
              aria-label="แถบข้างปฏิทิน"
              aria-hidden={!showDesktopSidebarColumn}
              inert={!showDesktopSidebarColumn ? true : undefined}
              className={`tablet-cal-sidebar hidden md:flex flex-col w-full h-full min-h-0 overflow-hidden rounded-2xl calendar-glass p-3.5 gap-3.5 transition-[opacity,margin-left] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                showDesktopSidebarColumn ? 'ml-0 opacity-100' : '-ml-5 opacity-0'
              }`}
            >
              {/* Brand Calendar Badge + Title + Collapse Sidebar Button */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-3 min-w-0">
                  <Tooltip label="กลับไปวันนี้" side="bottom">
                    <button
                      type="button"
                      onClick={goToday}
                      aria-label={`ปฏิทินวันนี้ ${nowDate.getDate()} ${MONTHS_TH[nowDate.getMonth()]}`}
                      className="group relative w-10 h-10 rounded-xl bg-gradient-to-b from-white to-[#F2F2F4] dark:from-[#2A2A2D] dark:to-[#1B1B1E] border border-black/[0.11] dark:border-white/[0.13] shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_2px_8px_-3px_rgba(0,0,0,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_4px_12px_-4px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col shrink-0 transition-transform active:scale-95"
                    >
                      <div
                        style={{
                          background: `linear-gradient(180deg, ${calTheme.iconBarTop} 0%, ${calTheme.iconBarBottom} 100%)`,
                          borderBottomColor: calTheme.iconBarBorder,
                          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.24)',
                        }}
                        className="h-[12px] px-2.5 border-b flex items-center justify-between shrink-0 transition-[background,border-color] duration-200"
                      >
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: calTheme.iconPinColor }}
                          className="w-[3.5px] h-[3.5px] rounded-full shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.2)] shrink-0"
                        />
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: calTheme.iconPinColor }}
                          className="w-[3.5px] h-[3.5px] rounded-full shadow-[inset_0_0.5px_1px_rgba(0,0,0,0.2)] shrink-0"
                        />
                      </div>
                      <div className="flex-1 flex items-center justify-center font-display font-extrabold text-[16px] tabular-nums tracking-tight text-ink leading-none transition-transform group-hover:scale-105">
                        {nowDate.getDate()}
                      </div>
                    </button>
                  </Tooltip>
                  <span className="text-lg font-display font-extrabold tracking-tight text-ink truncate">
                    ปฏิทิน
                  </span>
                </div>

                <Tooltip label="ย่อแถบข้างเพื่อดูปฏิทินเต็มจอ" side="right">
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(true)}
                    aria-label="ย่อแถบข้างปฏิทิน"
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors shrink-0"
                  >
                    <PanelLeftClose className="w-4 h-4" />
                  </button>
                </Tooltip>
              </div>

              {/* Full-Width Framed "+ สร้างโน้ต" Action Button */}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openNoteCreator(selectedDateKey)}
                  className="w-full h-10 px-4 rounded-xl border border-black/[0.12] dark:border-white/[0.16] bg-white/75 dark:bg-white/[0.06] hover:bg-white/95 dark:hover:bg-white/[0.11] hover:border-black/20 dark:hover:border-white/25 active:scale-[0.985] shadow-[0_2px_8px_-3px_rgba(0,0,0,0.08)] dark:shadow-[0_4px_12px_-4px_rgba(0,0,0,0.45)] flex items-center justify-center gap-2 text-[13.5px] font-display font-bold text-ink transition-all shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>สร้างโน้ต</span>
                </button>
              )}

              {/* Compact Mini Month Calendar */}
              <div className="space-y-1.5 select-none shrink-0">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[13px] font-display font-bold text-ink">
                    {MONTHS_TH[miniMonth]} {miniYear + 543}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={goPrevMiniMonth}
                      aria-label="เดือนก่อนหน้า (ปฏิทินย่อ)"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={goNextMiniMonth}
                      aria-label="เดือนถัดไป (ปฏิทินย่อ)"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 text-center">
                  {WEEKDAYS_MINI_TH.map((d) => (
                    <span
                      key={d}
                      className="text-[11px] font-medium text-muted py-0.5"
                    >
                      {d}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-0.5 text-center">
                  {miniCells.map((mc) => {
                    const isMiniToday = mc.dateKey === todayKey;
                    const isMiniSelected = mc.dateKey === selectedDateKey;
                    const miniDayPosts = postsByDate.get(mc.dateKey) || [];
                    const firstDotColor =
                      miniDayPosts.length > 0
                        ? getColorMeta(miniDayPosts[0].color).swatchTop
                        : null;

                    return (
                      <button
                        key={mc.dateKey}
                        type="button"
                        onClick={() => {
                          setSelectedDateKey(mc.dateKey);
                          const d = parseDateKey(mc.dateKey);
                          setViewYear(d.getFullYear());
                          setViewMonth(d.getMonth());
                        }}
                        className="tablet-cal-mini-btn relative h-7 flex items-center justify-center group/mini"
                      >
                        <span
                          style={
                            isMiniToday
                              ? {
                                  backgroundColor: calTheme.todayBg,
                                  color: calTheme.todayText,
                                }
                              : isMiniSelected
                              ? {
                                  backgroundColor: calTheme.selectedBg,
                                  color: calTheme.selectedText,
                                  boxShadow: `inset 0 0 0 1px ${calTheme.selectedRing}`,
                                }
                              : undefined
                          }
                          className={`w-[26px] h-[26px] rounded-full inline-flex items-center justify-center text-[11px] font-medium transition-colors ${
                            isMiniToday
                              ? 'font-bold shadow-sm'
                              : isMiniSelected
                              ? 'font-bold'
                              : mc.inCurrentMonth
                              ? 'text-ink/90 group-hover/mini:bg-elevated'
                              : 'text-muted/45 group-hover/mini:bg-elevated/60'
                          }`}
                        >
                          {mc.day}
                        </span>
                        {firstDotColor && !isMiniToday && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-[1px] w-1 h-1 rounded-full"
                            style={{ backgroundColor: firstDotColor }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Day Compact Notes Preview */}
              <div className="pt-4 border-t border-line/60 flex-1 min-h-0 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-xs font-display font-bold text-ink truncate">
                    {formatThaiShortDate(selectedDateKey)}
                  </span>
                  <span className="text-[11px] text-muted shrink-0">
                    {selectedDayPosts.length > 0
                      ? `${selectedDayPosts.length} โน้ต`
                      : 'ว่าง'}
                  </span>
                </div>

                {selectedDayPosts.length > 0 ? (
                  <div className="space-y-1.5 overflow-y-auto pr-0.5 flex-1">
                    {selectedDayPosts.map((post) => {
                      const c = getColorMeta(post.color);
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => onOpenDetail(post)}
                          className={`w-full text-left px-2.5 py-2 rounded-xl border border-black/[0.06] dark:border-white/[0.07] ${c.class} hover:brightness-[0.97] dark:hover:brightness-110 transition-all flex items-start gap-2`}
                        >
                          <span
                            className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                            style={{ backgroundColor: c.swatchTop }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-ink truncate">
                              {post.title.trim() || '(ไม่มีชื่อ)'}
                            </p>
                            {(post.scheduledTime || post.location) && (
                              <p className="text-[10.5px] text-muted truncate mt-0.5">
                                {[
                                  post.scheduledTime
                                    ? `${post.scheduledTime}${
                                        post.scheduledEndTime
                                          ? `–${post.scheduledEndTime}`
                                          : ''
                                      }`
                                    : '',
                                  post.location || '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11.5px] text-muted/80 px-0.5">
                    ยังไม่มีโน้ตในวันที่เลือก
                  </p>
                )}
              </div>
            </aside>
          )}
          </div>
        </div>

      {/* ============================================================
          DESKTOP MONTH CALENDAR GRID (md and up — frosted glass + exact viewport height fit)
         ============================================================ */}
      <div
        ref={desktopGridRef}
        className="hidden md:flex md:flex-col flex-1 min-w-0 min-h-0 rounded-2xl calendar-glass overflow-hidden"
      >
        {/* Minimal Inline Calendar Header (Sidebar Toggle + Month Nav) */}
        <div className="px-3.5 py-2 border-b border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2 bg-white/15 dark:bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div
              aria-hidden={showDesktopSidebarColumn}
              className={`shrink-0 overflow-hidden transition-[width,opacity,transform,margin] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                !showDesktopSidebarColumn
                  ? 'w-8 opacity-100 translate-x-0 scale-100'
                  : 'w-0 -mr-2 opacity-0 -translate-x-2 scale-90 pointer-events-none'
              }`}
            >
              <Tooltip label="แสดงแถบข้างปฏิทิน" side="bottom" disabled={showDesktopSidebarColumn}>
                <button
                  type="button"
                  tabIndex={showDesktopSidebarColumn ? -1 : 0}
                  onClick={() => setSidebarCollapsed(false)}
                  aria-label="แสดงแถบข้างปฏิทิน"
                  className="w-8 h-8 rounded-xl bg-elevated/80 border border-line/70 flex items-center justify-center text-muted hover:text-ink hover:bg-surface transition-colors active:scale-95 shrink-0"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>

            <div className="inline-flex items-center rounded-xl bg-elevated/75 border border-line/65 p-0.5">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="เดือนก่อนหน้า"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-surface transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                  isCurrentMonth && selectedDateKey === todayKey
                    ? 'text-muted hover:text-ink'
                    : 'text-ink hover:bg-surface'
                }`}
              >
                วันนี้
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="เดือนถัดไป"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-surface transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h2 className="text-base lg:text-lg font-display font-extrabold tracking-tight text-ink truncate ml-1">
              {MONTHS_TH[viewMonth]} {viewYear + 543}
            </h2>

            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-elevated/75 border border-line/60 text-[11px] font-medium text-muted shrink-0">
              <StickyNote className="w-3 h-3" />
              {monthPostCount} โน้ต
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {searchQuery.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-elevated border border-line/70 text-[11px] font-medium text-ink">
                ค้นหา: "{searchQuery.trim()}" ({posts.length})
              </span>
            )}
            {canEdit && (
              <div
                aria-hidden={showDesktopSidebarColumn}
                className={`overflow-hidden transition-[max-width,opacity,transform] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  !showDesktopSidebarColumn
                    ? 'max-w-[140px] opacity-100 translate-x-0 scale-100'
                    : 'max-w-0 opacity-0 translate-x-2 scale-95 pointer-events-none'
                }`}
              >
                <button
                  type="button"
                  tabIndex={showDesktopSidebarColumn ? -1 : 0}
                  onClick={() => openNoteCreator(selectedDateKey)}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl border border-black/[0.12] dark:border-white/[0.16] bg-white/75 dark:bg-white/[0.06] hover:bg-white/95 dark:hover:bg-white/[0.11] hover:border-black/20 dark:hover:border-white/25 active:scale-[0.985] text-xs font-display font-bold text-ink whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>สร้างโน้ต</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Weekday Header Row */}
        <div className="grid grid-cols-7 border-b border-black/[0.07] dark:border-white/[0.08] bg-white/10 dark:bg-white/[0.02] shrink-0">
          {WEEKDAYS_TH.map((label, idx) => {
            const isWeekend = idx === 0 || idx === 6;
            return (
              <div
                key={label}
                className={`py-2 px-3 text-xs font-display font-bold tracking-wide text-center ${
                  isWeekend ? 'text-muted/85' : 'text-ink/80'
                }`}
              >
                {label}
              </div>
            );
          })}
        </div>

        {/* 5 or 6 Week Matrix — evenly fills the exact remaining viewport height */}
        <div
          style={{ gridTemplateRows: `repeat(${weekRowCount}, minmax(0, 1fr))` }}
          className="flex-1 min-h-0 grid grid-cols-7 divide-x divide-black/[0.07] dark:divide-white/[0.08]"
        >
          {cells.map((cell, index) => {
            const dayPosts = postsByDate.get(cell.dateKey) || [];
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDateKey;
            const isDragOver = dragOverDateKey === cell.dateKey;
            const hasLivePreview = Boolean(livePreview && previewDateKeys.has(cell.dateKey));
            const baseCap = weekRowCount >= 6 ? 2 : 3;
            const maxVisible = hasLivePreview ? Math.max(1, baseCap - 1) : baseCap;
            const visiblePosts = dayPosts.slice(0, maxVisible);
            const overflowCount = dayPosts.length - visiblePosts.length;
            const isFirstRow = index < 7;

            return (
              <div
                key={cell.dateKey}
                onClick={() => {
                  handleSelectCellDate(cell);
                  if (canEdit) {
                    openNoteCreator(cell.dateKey);
                  }
                }}
                onDragOver={(e) => {
                  if (!draggingPostId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverDateKey !== cell.dateKey) {
                    setDragOverDateKey(cell.dateKey);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverDateKey === cell.dateKey) {
                    setDragOverDateKey(null);
                  }
                }}
                onDrop={(e) => void handleDropOnDate(cell.dateKey, e)}
                className={`group/day relative min-h-0 overflow-hidden p-1.5 lg:p-2 flex flex-col gap-0.5 transition-colors ${
                  canEdit ? 'cursor-pointer' : ''
                } ${!isFirstRow ? 'border-t border-black/[0.07] dark:border-white/[0.08]' : ''} ${
                  isDragOver
                    ? 'bg-white/45 dark:bg-white/[0.10] ring-2 ring-inset ring-ink/40'
                    : isToday
                    ? 'bg-white/35 dark:bg-white/[0.055]'
                    : cell.isWeekend
                    ? 'bg-black/[0.02] dark:bg-white/[0.015]'
                    : 'bg-transparent'
                } ${!cell.inCurrentMonth ? 'opacity-45 hover:opacity-75' : ''}`}
              >
                {/* Cell Day Header */}
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectCellDate(cell);
                      setDayModalDateKey(cell.dateKey);
                    }}
                    style={
                      isToday
                        ? {
                            backgroundColor: calTheme.todayBg,
                            color: calTheme.todayText,
                          }
                        : isSelected
                        ? {
                            backgroundColor: calTheme.selectedBg,
                            color: calTheme.selectedText,
                            boxShadow: `inset 0 0 0 1px ${calTheme.selectedRing}`,
                          }
                        : undefined
                    }
                    className={`min-w-[26px] h-[26px] px-1.5 rounded-full text-xs font-display font-bold inline-flex items-center justify-center transition-colors ${
                      isToday
                        ? 'shadow-sm'
                        : isSelected
                        ? ''
                        : 'text-ink/85 hover:bg-elevated'
                    }`}
                    title={`ดูโน้ตทั้งหมดของวันที่ ${formatThaiShortDate(cell.dateKey)}`}
                  >
                    {cell.day}
                  </button>

                  <div className="flex items-center gap-1">
                    {dayPosts.length > 0 && (
                      <span className="text-[10px] font-mono text-muted/75 group-hover/day:hidden">
                        {dayPosts.length}
                      </span>
                    )}
                    {canEdit && (
                      <Tooltip label="เพิ่มโน้ตในวันนี้" side="top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openNoteCreator(cell.dateKey);
                          }}
                          aria-label={`เพิ่มโน้ตวันที่ ${cell.day}`}
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-all ${
                            hasLivePreview || isSelected
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/day:opacity-100 focus:opacity-100'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {/* Live "(ไม่มีชื่อ)" Preview Pill while CalendarNoteModal is open */}
                {hasLivePreview && livePreview && (() => {
                  const previewColor = getColorMeta(livePreview.color);
                  return (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`w-full px-2 py-1 rounded-lg border border-ink/25 shadow-sm ${previewColor.class} flex items-center gap-1.5 min-w-0 animate-scale-in`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: previewColor.swatchTop }}
                      />
                      {livePreview.scheduledTime && (
                        <span className="font-mono text-[10px] font-semibold text-ink/80 shrink-0">
                          {livePreview.scheduledTime}
                        </span>
                      )}
                      <span className="text-[11.5px] font-semibold text-ink truncate flex-1 leading-snug">
                        {livePreview.title || '(ไม่มีชื่อ)'}
                      </span>
                    </div>
                  );
                })()}

                {/* Saved Note Pills */}
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  {visiblePosts.map((post) => {
                    const colorMeta = getColorMeta(post.color);
                    const canDrag =
                      canEdit &&
                      canManagePost(post, profile, currentUserId, firebaseUser?.email);
                    const label =
                      post.title.trim() ||
                      post.content.trim() ||
                      (post.type === 'image'
                        ? 'รูปภาพ'
                        : post.type === 'code'
                        ? 'โค้ด'
                        : '(ไม่มีชื่อ)');

                    return (
                      <button
                        key={post.id}
                        type="button"
                        draggable={canDrag}
                        onDragStart={(e) => {
                          if (!canDrag) return;
                          e.stopPropagation();
                          setDraggingPostId(post.id);
                          e.dataTransfer.setData('text/tackipad-calendar-post', post.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingPostId(null);
                          setDragOverDateKey(null);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDetail(post);
                        }}
                        className={`group/pill w-full text-left px-2 py-1 rounded-lg border border-black/[0.06] dark:border-white/[0.07] ${colorMeta.class} hover:brightness-[0.97] dark:hover:brightness-110 transition-all flex items-center gap-1.5 min-w-0 ${
                          draggingPostId === post.id ? 'opacity-40 scale-95' : ''
                        } ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: colorMeta.swatchTop }}
                        />
                        {post.scheduledTime && (
                          <span className="font-mono text-[10px] font-semibold text-muted shrink-0">
                            {post.scheduledTime}
                          </span>
                        )}
                        {getPostTypeIcon(post.type)}
                        <span className="text-[11.5px] font-medium text-ink truncate flex-1 leading-snug">
                          {label}
                        </span>
                        {post.location && (
                          <MapPin className="w-2.5 h-2.5 text-muted shrink-0 hidden xl:block" />
                        )}
                        {allowComments && post.commentCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[9.5px] text-muted shrink-0">
                            <MessageSquare className="w-2.5 h-2.5" />
                            {post.commentCount}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {overflowCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDateKey(cell.dateKey);
                        setDayModalDateKey(cell.dateKey);
                      }}
                      className="w-full text-left px-2 py-0.5 rounded-lg text-[11px] font-semibold text-muted hover:text-ink hover:bg-elevated/80 transition-colors"
                    >
                      + อีก {overflowCount} โน้ต
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ============================================================
          MOBILE SPLIT-VIEW CALENDAR (< md, Apple Calendar Style)
         ============================================================ */}
      <div className="md:hidden space-y-3 flex-1 min-w-0">
        {/* Top Compact Swipeable Month Grid */}
        <div
          onTouchStart={handleMobileTouchStart}
          onTouchEnd={handleMobileTouchEnd}
          className="rounded-2xl calendar-glass p-2.5 select-none"
        >
          {/* Compact Inline Month Nav on Mobile */}
          <div className="flex items-center justify-between gap-2 px-1 pb-2 mb-1.5 border-b border-line/60">
            <h2 className="text-sm font-display font-extrabold text-ink truncate">
              {MONTHS_TH[viewMonth]} {viewYear + 543}
            </h2>
            <div className="inline-flex items-center rounded-xl bg-elevated/80 border border-line/65 p-0.5 shrink-0">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="เดือนก่อนหน้า"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="h-7 px-2 rounded-lg text-[11px] font-semibold text-ink"
              >
                วันนี้
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="เดือนถัดไป"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS_TH.map((label, idx) => (
              <div
                key={label}
                className={`text-center text-[11px] font-display font-bold py-1 ${
                  idx === 0 || idx === 6 ? 'text-muted/80' : 'text-ink/75'
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((cell) => {
              const dayPosts = postsByDate.get(cell.dateKey) || [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => handleSelectCellDate(cell)}
                  className={`h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    !cell.inCurrentMonth ? 'opacity-35' : ''
                  } ${
                    isSelected
                      ? 'bg-white/45 dark:bg-white/[0.08]'
                      : 'text-ink hover:bg-elevated/70'
                  }`}
                >
                  <span
                    style={
                      isToday
                        ? {
                            backgroundColor: calTheme.todayBg,
                            color: calTheme.todayText,
                          }
                        : isSelected
                        ? {
                            backgroundColor: calTheme.selectedBg,
                            color: calTheme.selectedText,
                            boxShadow: `inset 0 0 0 1px ${calTheme.selectedRing}`,
                          }
                        : undefined
                    }
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-display font-bold leading-none transition-colors ${
                      isToday ? 'shadow-sm' : isSelected ? '' : 'text-ink'
                    }`}
                  >
                    {cell.day}
                  </span>
                  <div className="h-1.5 flex items-center justify-center gap-0.5">
                    {dayPosts.slice(0, 3).map((p) => {
                      const c = getColorMeta(p.color);
                      return (
                        <span
                          key={p.id}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor: c.swatchTop,
                          }}
                        />
                      );
                    })}
                    {dayPosts.length > 3 && (
                      <span className="text-[8px] font-bold leading-none opacity-75">
                        +
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Selected-Day Agenda */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <h3 className="text-sm font-display font-bold text-ink truncate">
                {formatThaiFullDate(selectedDateKey)}
              </h3>
              <p className="text-[11px] text-muted">
                {selectedDayPosts.length > 0
                  ? `${selectedDayPosts.length} โน้ตในวันนี้`
                  : 'ยังไม่มีโน้ตในวันนี้'}
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => openNoteCreator(selectedDateKey)}
                className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-xl btn-3d btn-3d-primary text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มโน้ต</span>
              </button>
            )}
          </div>

          {selectedDayPosts.length > 0 ? (
            <div className="space-y-3">
              {selectedDayPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  reactions={reactions}
                  currentUserId={currentUserId}
                  canEdit={canEdit}
                  allowComments={allowComments}
                  allowReactions={allowReactions}
                  onEdit={handleEditCalendarPost}
                  onDelete={onDelete}
                  onColorChange={onColorChange}
                  onToggleReaction={onToggleReaction}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </div>
          ) : (
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => openNoteCreator(selectedDateKey)}
              className="w-full rounded-2xl border border-dashed border-line/80 bg-surface/50 hover:bg-surface/80 py-8 px-4 text-center space-y-1.5 transition-colors disabled:cursor-default"
            >
              <CalendarDays className="w-6 h-6 mx-auto text-muted/60" />
              <p className="text-xs font-medium text-muted">
                ยังไม่มีโน้ตในวันที่ {formatThaiShortDate(selectedDateKey)}
              </p>
              {canEdit && (
                <p className="text-[11px] font-semibold text-ink/80">
                  แตะเพื่อเพิ่มโน้ตใหม่
                </p>
              )}
            </button>
          )}
        </div>
      </div>
      </div>

      {/* ============================================================
          DAY AGENDA MODAL (Desktop Day Click / Overflow "+ อีก N โน้ต")
         ============================================================ */}
      <Modal
        isOpen={Boolean(dayModalDateKey)}
        onClose={() => setDayModalDateKey(null)}
        title={dayModalDateKey ? formatThaiFullDate(dayModalDateKey) : ''}
        subtitle={
          modalDayPosts.length > 0
            ? `ทั้งหมด ${modalDayPosts.length} โน้ตในวันนี้`
            : 'ยังไม่มีโน้ตในวันนี้'
        }
        size="lg"
      >
        {dayModalDateKey && (
          <div className="space-y-4">
            {canEdit && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const target = dayModalDateKey;
                    setDayModalDateKey(null);
                    openNoteCreator(target);
                  }}
                  className="h-8 px-3.5 rounded-full btn-3d btn-3d-primary text-xs font-display font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มโน้ตในวันนี้</span>
                </button>
              </div>
            )}

            {modalDayPosts.length > 0 ? (
              <div className="space-y-3 max-h-[58dvh] overflow-y-auto pr-1">
                {modalDayPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    reactions={reactions}
                    currentUserId={currentUserId}
                    canEdit={canEdit}
                    allowComments={allowComments}
                    allowReactions={allowReactions}
                    onEdit={(p) => {
                      setDayModalDateKey(null);
                      handleEditCalendarPost(p);
                    }}
                    onDelete={(p) => {
                      setDayModalDateKey(null);
                      onDelete(p);
                    }}
                    onColorChange={onColorChange}
                    onToggleReaction={onToggleReaction}
                    onOpenDetail={(p) => {
                      setDayModalDateKey(null);
                      onOpenDetail(p);
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <Clock className="w-6 h-6 mx-auto text-muted/50" />
                <p className="text-sm text-muted">ยังไม่มีโน้ตในวันนี้</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
