import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlignLeft,
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Brush,
  CalendarDays,
  Check,
  ChevronLeft,
  Code2,
  Columns3,
  CopyPlus,
  FileDown,
  GripHorizontal,
  GripVertical,
  Image as ImageIcon,
  LayoutDashboard,
  Link2,
  ListOrdered,
  MessageCircle,
  Milestone,
  MoreHorizontal,
  PanelBottom,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  PanelRightClose,
  PanelRightOpen,
  PanelTop,
  PanelTopClose,
  PanelTopOpen,
  Paperclip,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import { Board, BoardLayout } from '../../types';
import { BoardPresenceUser } from '../../services/presenceService';
import { Avatar } from '../ui/Avatar';
import { Breadcrumbs, Crumb } from '../ui/Breadcrumbs';
import { BoardIcon } from '../ui/BoardIcon';
export type { Crumb };
import { Button } from '../ui/Button';
import { Popover } from '../ui/Popover';
import { Tooltip } from '../ui/Tooltip';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { Logo, TackiWordmark } from '../ui/Logo';
import { NotificationsMenu } from '../layout/NotificationsMenu';
import { ProfileMenu } from '../layout/ProfileMenu';
import { openUserProfile } from '../profile/UserProfileModal';
import { useAuth } from '../../contexts/AuthContext';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

export type ToolbarPosition = 'top' | 'bottom' | 'left' | 'right';
export type BoardPostSortOrder = 'default' | 'newest' | 'oldest' | 'title';
export type BoardPostTypeFilter = 'text' | 'link' | 'code' | 'image' | 'video' | 'file';

const SORT_OPTIONS: Array<{
  id: BoardPostSortOrder;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'default', label: 'ค่าเริ่มต้น', icon: ListOrdered },
  { id: 'newest', label: 'ใหม่ล่าสุด', icon: ArrowDownWideNarrow },
  { id: 'oldest', label: 'เก่าสุดก่อน', icon: ArrowUpNarrowWide },
  { id: 'title', label: 'ชื่อ ก-ฮ', icon: ArrowDownAZ },
];

const POST_TYPE_FILTER_OPTIONS: Array<{
  id: BoardPostTypeFilter;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'text', label: 'ข้อความ', icon: AlignLeft },
  { id: 'link', label: 'ลิงก์', icon: Link2 },
  { id: 'code', label: 'โค้ด', icon: Code2 },
  { id: 'image', label: 'รูปภาพ', icon: ImageIcon },
  { id: 'video', label: 'วิดีโอ', icon: Video },
  { id: 'file', label: 'ไฟล์', icon: Paperclip },
];

export const VERTICAL_TOOLBAR_COMPACT_WIDTH = 66;
export const VERTICAL_TOOLBAR_EXPANDED_WIDTH = 264;
/** Outer width including side padding (16px screen edge + inner width + 8px canvas gap) */
export const VERTICAL_TOOLBAR_COMPACT_OUTER = VERTICAL_TOOLBAR_COMPACT_WIDTH + 24;
export const VERTICAL_TOOLBAR_EXPANDED_OUTER = VERTICAL_TOOLBAR_EXPANDED_WIDTH + 24;

export const TABLET_VERTICAL_TOOLBAR_COMPACT_WIDTH = 58;
export const TABLET_VERTICAL_TOOLBAR_EXPANDED_WIDTH = 228;
/** Outer width on tablets (12px screen edge + inner width + 8px canvas gap) */
export const TABLET_VERTICAL_TOOLBAR_COMPACT_OUTER = TABLET_VERTICAL_TOOLBAR_COMPACT_WIDTH + 20;
export const TABLET_VERTICAL_TOOLBAR_EXPANDED_OUTER = TABLET_VERTICAL_TOOLBAR_EXPANDED_WIDTH + 20;

export const HORIZONTAL_TOOLBAR_COMPACT_HEIGHT = 56;
/** Outer height including vertical padding on sm+ (12px screen edge + 56px bar + 8px canvas gap) */
export const HORIZONTAL_TOOLBAR_COMPACT_OUTER = HORIZONTAL_TOOLBAR_COMPACT_HEIGHT + 20;

export const TABLET_HORIZONTAL_TOOLBAR_COMPACT_HEIGHT = 48;
export const TABLET_HORIZONTAL_TOOLBAR_COMPACT_OUTER = TABLET_HORIZONTAL_TOOLBAR_COMPACT_HEIGHT + 16;

export const MOBILE_HORIZONTAL_TOOLBAR_COMPACT_HEIGHT = 52;
/** Outer height including vertical padding on mobile (10px top + 52px bar + 8px bottom) */
export const MOBILE_HORIZONTAL_TOOLBAR_COMPACT_OUTER = MOBILE_HORIZONTAL_TOOLBAR_COMPACT_HEIGHT + 18;

export const TOOLBAR_POSITION_OPTIONS: Array<{
  id: ToolbarPosition;
  label: string;
  shortLabel: string;
  dropLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'top', label: 'ด้านบน', shortLabel: 'บน', dropLabel: 'วางแถบด้านบน', icon: PanelTop },
  { id: 'bottom', label: 'ด้านล่าง', shortLabel: 'ล่าง', dropLabel: 'วางแถบด้านล่าง', icon: PanelBottom },
  { id: 'left', label: 'ด้านซ้าย', shortLabel: 'ซ้าย', dropLabel: 'วางแถบด้านซ้าย', icon: PanelLeft },
  { id: 'right', label: 'ด้านขวา', shortLabel: 'ขวา', dropLabel: 'วางแถบด้านขวา', icon: PanelRight },
];

const VIEWS: Array<{
  id: BoardLayout;
  label: string;
  shortLabel: string;
  verticalLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'masonry', label: 'มุมมองแมสนารี', shortLabel: 'แมสนารี', verticalLabel: 'แมสนารี', icon: LayoutDashboard },
  { id: 'column', label: 'มุมมองคอลัมน์', shortLabel: 'คอลัมน์', verticalLabel: 'คอลัมน์', icon: Columns3 },
  { id: 'whiteboard', label: 'มุมมองกระดานวาดรูป', shortLabel: 'วาดรูป', verticalLabel: 'กระดานวาดรูป', icon: Brush },
  { id: 'timeline', label: 'มุมมองป้ายขั้นตอน', shortLabel: 'ขั้นตอน', verticalLabel: 'ป้ายขั้นตอน', icon: Milestone },
  { id: 'calendar', label: 'มุมมองปฏิทิน', shortLabel: 'ปฏิทิน', verticalLabel: 'ปฏิทิน', icon: CalendarDays },
];

interface BoardToolbarProps {
  board: Board;
  crumbs: Crumb[];
  activeViewers: BoardPresenceUser[];
  view: BoardLayout;
  onView: (v: BoardLayout) => void;
  search: string;
  onSearch: (q: string) => void;
  sortOrder?: BoardPostSortOrder;
  onSortOrderChange?: (next: BoardPostSortOrder) => void;
  typeFilters?: BoardPostTypeFilter[];
  onToggleTypeFilter?: (type: BoardPostTypeFilter) => void;
  onClearTypeFilters?: () => void;
  onResetFilters?: () => void;
  typeCounts?: Partial<Record<BoardPostTypeFilter, number>>;
  totalScopePosts?: number;
  isOwner: boolean;
  canManageSettings?: boolean;
  chatOpen?: boolean;
  unreadChatCount?: number;
  onToggleChat?: () => void;
  onShare: () => void;
  onSettings: () => void;
  onOpenDuplicateExport?: (tab: 'duplicate' | 'export') => void;
  position?: ToolbarPosition;
  canDock?: boolean;
  compactVertical?: boolean;
  onToggleCompactVertical?: () => void;
  compactHorizontal?: boolean;
  onToggleCompactHorizontal?: () => void;
  onHorizontalHeightChange?: (outerHeight: number) => void;
  onStartDragDock?: (e: React.PointerEvent<HTMLElement>) => void;
  isDraggingDock?: boolean;
  shouldAnimateDock?: boolean;
}

export const BoardToolbar: React.FC<BoardToolbarProps> = ({
  board,
  crumbs,
  activeViewers,
  view,
  onView,
  search,
  onSearch,
  sortOrder = 'default',
  onSortOrderChange,
  typeFilters = [],
  onToggleTypeFilter,
  onClearTypeFilters,
  onResetFilters,
  typeCounts = {},
  totalScopePosts = 0,
  isOwner,
  canManageSettings,
  chatOpen = false,
  unreadChatCount = 0,
  onToggleChat,
  onShare,
  onSettings,
  onOpenDuplicateExport,
  position = 'top',
  canDock = false,
  compactVertical = false,
  onToggleCompactVertical,
  compactHorizontal = false,
  onToggleCompactHorizontal,
  onHorizontalHeightChange,
  onStartDragDock,
  isDraggingDock = false,
  shouldAnimateDock = false,
}) => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const isSmUp = useMediaQuery('(min-width: 640px)');
  const isMdUp = useMediaQuery('(min-width: 768px)');
  const isXlUp = useMediaQuery('(min-width: 1280px)');
  const isTabletScale = isMdUp && !isXlUp;
  const hCompactHeight = !isMdUp
    ? MOBILE_HORIZONTAL_TOOLBAR_COMPACT_HEIGHT
    : isTabletScale
    ? TABLET_HORIZONTAL_TOOLBAR_COMPACT_HEIGHT
    : HORIZONTAL_TOOLBAR_COMPACT_HEIGHT;
  const vCompactWidth = isTabletScale
    ? TABLET_VERTICAL_TOOLBAR_COMPACT_WIDTH
    : VERTICAL_TOOLBAR_COMPACT_WIDTH;
  const vExpandedWidth = isTabletScale
    ? TABLET_VERTICAL_TOOLBAR_EXPANDED_WIDTH
    : VERTICAL_TOOLBAR_EXPANDED_WIDTH;
  const [searchOpen, setSearchOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const compactSearchBtnRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const expandedHorizRef = useRef<HTMLDivElement>(null);
  const mobileSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [expandedGlassHeight, setExpandedGlassHeight] = useState<number | null>(null);

  const isVertical = position === 'left' || position === 'right';
  const isRight = position === 'right';
  const isBottom = position === 'bottom';
  const effectiveCompactHorizontal =
    !isVertical && compactHorizontal && Boolean(onToggleCompactHorizontal);

  const prevCompactRef = useRef(compactVertical);
  const hasToggledCompactRef = useRef(false);
  if (prevCompactRef.current !== compactVertical) {
    prevCompactRef.current = compactVertical;
    hasToggledCompactRef.current = true;
  }
  const prevHCompactRef = useRef(effectiveCompactHorizontal);
  const hasToggledHCompactRef = useRef(false);
  if (prevHCompactRef.current !== effectiveCompactHorizontal) {
    prevHCompactRef.current = effectiveCompactHorizontal;
    hasToggledHCompactRef.current = true;
  }

  const compactPresence = useAnimatedPresence(isVertical && compactVertical, 165);
  const expandedPresence = useAnimatedPresence(isVertical && !compactVertical, 165);
  const hCompactPresence = useAnimatedPresence(!isVertical && effectiveCompactHorizontal, 165);
  const hExpandedPresence = useAnimatedPresence(!isVertical && !effectiveCompactHorizontal, 165);
  const tipSide: 'bottom' | 'top' | 'right' | 'left' =
    position === 'top'
      ? 'bottom'
      : position === 'bottom'
      ? 'top'
      : position === 'left'
      ? 'right'
      : 'left';

  const dockAnimClass = shouldAnimateDock
    ? position === 'top'
      ? 'toolbar-dock-top'
      : position === 'bottom'
      ? 'toolbar-dock-bottom'
      : position === 'left'
      ? 'toolbar-dock-left'
      : 'toolbar-dock-right'
    : '';

  const dragVisualClass = isDraggingDock
    ? 'opacity-55 scale-[0.985] ring-2 ring-neutral-900/25 dark:ring-white/30'
    : '';

  // Only show OTHER users who are actively inside this board right now
  const activeOtherViewers = activeViewers.filter(
    (v) => !profile?.uid || v.userId !== profile.uid
  );
  const isSearchExpanded = !isSmUp || searchOpen || search.length > 0;
  const showSearchClearBtn = isSmUp ? isSearchExpanded : search.length > 0;

  // Parent breadcrumb for clean 1-click back navigation inside vertical sidebar
  const parentCrumb =
    crumbs.length >= 2
      ? [...crumbs]
          .slice(0, -1)
          .reverse()
          .find((c) => Boolean(c.to)) || crumbs[0]
      : null;

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    const onFocusSearch = () => {
      if ((isVertical && compactVertical) || effectiveCompactHorizontal) {
        compactSearchBtnRef.current?.click();
        return;
      }
      setSearchOpen(true);
      requestAnimationFrame(() => searchInputRef.current?.focus());
    };
    window.addEventListener('tackipad:focus-board-search', onFocusSearch);
    return () => window.removeEventListener('tackipad:focus-board-search', onFocusSearch);
  }, [isVertical, compactVertical, effectiveCompactHorizontal]);

  // Reset cached expanded height when viewport breakpoint changes while collapsed so re-expanding measures freshly
  useEffect(() => {
    if (effectiveCompactHorizontal) {
      setExpandedGlassHeight(null);
    }
  }, [isSmUp, isMdUp, isXlUp, effectiveCompactHorizontal]);

  // Measure natural height of the expanded horizontal inner layer (immune to scale transforms & outer height transition)
  useLayoutEffect(() => {
    if (isVertical || effectiveCompactHorizontal || !hExpandedPresence.mounted) return;
    const el = expandedHorizRef.current;
    if (!el) return;
    const sync = () => {
      const h = Math.round(el.offsetHeight);
      if (h > 0) {
        setExpandedGlassHeight((prev) => (prev === h ? prev : h));
      }
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [
    isVertical,
    isSmUp,
    isMdUp,
    effectiveCompactHorizontal,
    hExpandedPresence.mounted,
    board.title,
    board.description,
    isOwner,
    canManageSettings,
    activeOtherViewers.length,
  ]);

  // Report deterministic target outer height (glass target height + header vertical padding) so blur curtain, content insets, FAB, chat & composer animate in 1:1 lockstep with zero ResizeObserver jitter
  useLayoutEffect(() => {
    if (isVertical || !onHorizontalHeightChange) return;
    const targetGlass = effectiveCompactHorizontal
      ? hCompactHeight
      : expandedGlassHeight;
    if (targetGlass === null) return;
    let padY = isSmUp ? 20 : 18;
    const headerEl = headerRef.current;
    if (headerEl && typeof window !== 'undefined') {
      const cs = window.getComputedStyle(headerEl);
      const parsed = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      if (parsed > 0) padY = parsed;
    }
    onHorizontalHeightChange(Math.round(targetGlass + padY));
  }, [
    isVertical,
    isSmUp,
    isMdUp,
    effectiveCompactHorizontal,
    hCompactHeight,
    expandedGlassHeight,
    onHorizontalHeightChange,
  ]);

  useEffect(() => {
    if (!isSearchExpanded && !isVertical) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"]')) return;
      if (search && (document.activeElement === searchInputRef.current || !isVertical)) {
        onSearch('');
        searchInputRef.current?.focus();
      } else if (!isVertical) {
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isSearchExpanded, isVertical, search, onSearch]);

  const handleSearchBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (searchWrapRef.current?.contains(e.relatedTarget as Node | null)) return;
    if (!search.trim()) {
      setSearchOpen(false);
    }
  };

  const handleCloseOrClear = () => {
    if (search) {
      onSearch('');
      searchInputRef.current?.focus();
    } else {
      setSearchOpen(false);
      searchInputRef.current?.blur();
    }
  };

  const handleGoBack = () => {
    const historyIdx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof (window.history.state as { idx?: unknown }).idx === 'number'
        ? (window.history.state as { idx: number }).idx
        : 0;
    if (historyIdx > 0) {
      navigate(-1);
      return;
    }
    navigate(parentCrumb?.to || (profile ? '/dashboard?tab=home' : '/'));
  };

  // Strip duplicate leading "TackiPad" crumb in horizontal row1 since logo + "TackiPad" wordmark is displayed directly
  const horizontalCrumbs =
    crumbs.length > 1 && crumbs[0].label === 'TackiPad' ? crumbs.slice(1) : crumbs;

  const renderHorizontalBrand = () => (
    <div className="flex items-center gap-2 shrink-0">
      <Logo size="sm" iconOnly tooltipSide={tipSide} />
      <Tooltip label="กลับหน้าก่อนหน้า" side={tipSide}>
        <button
          type="button"
          onClick={handleGoBack}
          aria-label="TackiPad — กลับหน้าก่อนหน้า"
          className="tacki-logo-group inline-flex items-center rounded-md px-0.5 py-1 -mx-0.5 transition-all hover:opacity-75 active:scale-[0.97] cursor-pointer"
        >
          <TackiWordmark className="text-[15.5px]" compact />
        </button>
      </Tooltip>
    </div>
  );

  const showFilterControl =
    view !== 'whiteboard' && Boolean(onSortOrderChange || onToggleTypeFilter);
  const hasActiveSort = sortOrder !== 'default';
  const hasActiveTypeFilter = typeFilters.length > 0;
  const hasActiveFilterOrSort = hasActiveSort || hasActiveTypeFilter;
  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.id === sortOrder)?.label || 'ค่าเริ่มต้น';
  const activeFilterTooltip = hasActiveFilterOrSort
    ? [
        hasActiveSort ? `เรียง: ${activeSortLabel}` : null,
        hasActiveTypeFilter
          ? `ประเภท: ${typeFilters
              .map(
                (t) =>
                  POST_TYPE_FILTER_OPTIONS.find((opt) => opt.id === t)?.label || t
              )
              .join(', ')}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'เรียงลำดับและกรองประเภทโพสต์';

  const renderFilterPopover = (
    variant:
      | 'horizontal'
      | 'horizontal-compact'
      | 'mobile-compact'
      | 'vertical-compact'
      | 'vertical-expanded'
  ) => {
    if (!showFilterControl) return null;
    const isFullVertical = variant === 'vertical-expanded';
    const popSide: 'bottom' | 'top' | 'right' | 'left' =
      variant === 'mobile-compact' ? 'bottom' : tipSide;
    const popAlign: 'left' | 'right' = position === 'left' ? 'left' : 'right';

    const iconBtnSize =
      variant === 'horizontal'
        ? 'w-9 h-9 xl:w-10 xl:h-10'
        : variant === 'horizontal-compact'
        ? 'w-8 h-8 lg:w-9 lg:h-9'
        : variant === 'mobile-compact'
        ? 'w-8 h-8'
        : 'w-9 h-9';
    const iconSize = variant === 'vertical-compact' ? 'w-[15px] h-[15px]' : 'w-4 h-4';

    return (
      <Popover
        side={popSide}
        align={popAlign}
        className={isFullVertical ? 'w-full' : undefined}
        panelClassName="w-[min(calc(100vw-24px),304px)] p-3.5"
        trigger={({ toggle, open }) =>
          isFullVertical ? (
            <button
              type="button"
              onClick={toggle}
              aria-label={activeFilterTooltip}
              aria-expanded={open}
              aria-pressed={hasActiveFilterOrSort}
              className={`relative w-full h-9 px-3 rounded-xl inline-flex items-center justify-between gap-2 text-xs font-medium btn-3d transition-all ${
                hasActiveFilterOrSort || open
                  ? 'btn-3d-primary'
                  : 'btn-3d-light text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">เรียงลำดับ &amp; ตัวกรอง</span>
              </span>
              {hasActiveFilterOrSort && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0 tabular-nums ${
                    hasActiveFilterOrSort || open
                      ? 'bg-white/20 text-white dark:bg-black/15 dark:text-neutral-950'
                      : 'bg-elevated text-ink'
                  }`}
                >
                  {hasActiveTypeFilter ? `${typeFilters.length}` : '1'}
                </span>
              )}
            </button>
          ) : (
            <Tooltip
              label={activeFilterTooltip}
              side={popSide}
              disabled={open || variant === 'mobile-compact'}
            >
              <button
                type="button"
                onClick={toggle}
                aria-label={activeFilterTooltip}
                aria-expanded={open}
                aria-pressed={hasActiveFilterOrSort}
                className={`relative ${iconBtnSize} rounded-xl shrink-0 flex items-center justify-center btn-3d transition-all active:scale-95 ${
                  hasActiveFilterOrSort || open
                    ? 'btn-3d-primary'
                    : 'btn-3d-light text-ink'
                }`}
              >
                <SlidersHorizontal className={iconSize} />
                {hasActiveFilterOrSort && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-[9.5px] font-bold tabular-nums leading-none flex items-center justify-center ring-[1.5px] ring-surface shadow-sm"
                  >
                    {(hasActiveSort ? 1 : 0) + typeFilters.length}
                  </span>
                )}
              </button>
            </Tooltip>
          )
        }
      >
        {() => (
          <div className="space-y-3 select-none">
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-muted shrink-0" />
                <span className="text-xs font-display font-bold text-ink truncate">
                  เรียงลำดับและตัวกรอง
                </span>
              </div>
              {hasActiveFilterOrSort && onResetFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-[11px] font-semibold text-muted hover:text-ink hover:underline transition-colors shrink-0"
                >
                  ล้างค่า
                </button>
              )}
            </div>

            {/* Section 1: Sort Order */}
            {onSortOrderChange && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-muted">เรียงลำดับ</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = sortOrder === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSortOrderChange(opt.id)}
                        aria-pressed={active}
                        className={`h-8 px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold shadow-sm'
                            : 'bg-elevated/60 text-ink/85 hover:bg-elevated border border-line/60'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section 2: Filter by Post Type */}
            {onToggleTypeFilter && (
              <>
                <div aria-hidden="true" className="h-px bg-line/70" />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-muted">
                      ประเภทโพสต์
                    </span>
                    <span className="text-[10.5px] text-muted/80">
                      {hasActiveTypeFilter
                        ? `เลือกอยู่ ${typeFilters.length} ประเภท`
                        : 'เลือกได้หลายประเภท'}
                    </span>
                  </div>

                  {/* All Types Pill */}
                  <button
                    type="button"
                    onClick={() => onClearTypeFilters?.()}
                    aria-pressed={!hasActiveTypeFilter}
                    className={`w-full h-8 px-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-all active:scale-[0.99] ${
                      !hasActiveTypeFilter
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold shadow-sm'
                        : 'bg-elevated/60 text-ink/85 hover:bg-elevated border border-line/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${
                          !hasActiveTypeFilter ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                      <span>แสดงทั้งหมด</span>
                    </span>
                    <span
                      className={`text-[10.5px] tabular-nums font-semibold ${
                        !hasActiveTypeFilter ? 'opacity-80' : 'text-muted'
                      }`}
                    >
                      {totalScopePosts}
                    </span>
                  </button>

                  {/* Individual Post Type Chips */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {POST_TYPE_FILTER_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = typeFilters.includes(opt.id);
                      const count = typeCounts[opt.id] ?? 0;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onToggleTypeFilter(opt.id)}
                          aria-pressed={active}
                          className={`h-8 px-2.5 rounded-xl text-xs font-medium flex items-center justify-between gap-1.5 transition-all active:scale-[0.98] ${
                            active
                              ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold shadow-sm'
                              : count === 0
                              ? 'bg-elevated/35 text-muted/75 hover:bg-elevated/70 hover:text-ink border border-line/50'
                              : 'bg-elevated/60 text-ink/85 hover:bg-elevated border border-line/60'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{opt.label}</span>
                          </span>
                          <span
                            className={`text-[10.5px] tabular-nums shrink-0 ${
                              active ? 'opacity-80 font-semibold' : 'text-muted'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Popover>
    );
  };

  const renderMoreActions = (btnSizeClass: string, iconSizeClass = 'w-4 h-4') => {
    if (!onOpenDuplicateExport) return null;
    return (
      <Popover
        side={tipSide}
        align={position === 'left' ? 'left' : 'right'}
        panelClassName="w-[228px] p-1.5"
        trigger={({ toggle, open }) => (
          <Tooltip label="ทำสำเนา / ส่งออกกระดาน" side={tipSide} disabled={open}>
            <button
              type="button"
              onClick={toggle}
              aria-label="ทำสำเนาหรือส่งออกกระดาน"
              aria-expanded={open}
              className={`${btnSizeClass} shrink-0 rounded-xl btn-3d btn-3d-light flex items-center justify-center transition-colors ${
                open ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <MoreHorizontal className={iconSizeClass} />
            </button>
          </Tooltip>
        )}
      >
        {(close) => (
          <div className="space-y-0.5 select-none">
            {profile && (
              <button
                type="button"
                onClick={() => {
                  close();
                  onOpenDuplicateExport('duplicate');
                }}
                className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors"
              >
                <CopyPlus className="w-4 h-4 text-muted shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold leading-tight">ทำสำเนากระดาน</div>
                  <div className="text-[10.5px] text-muted mt-0.5 leading-tight">
                    คัดลอกโครงสร้างหรือพร้อมเนื้อหา
                  </div>
                </div>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                close();
                onOpenDuplicateExport('export');
              }}
              className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors"
            >
              <FileDown className="w-4 h-4 text-muted shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold leading-tight">ส่งออก / พิมพ์ PDF</div>
                <div className="text-[10.5px] text-muted mt-0.5 leading-tight">
                  Markdown (.md) หรือสรุปอ่านสอบ
                </div>
              </div>
            </button>
          </div>
        )}
      </Popover>
    );
  };

  /* ==================== VERTICAL MODE: LEFT / RIGHT ==================== */
  if (isVertical) {
    const padClass = isTabletScale
      ? isRight
        ? 'py-2.5 pr-3 pl-2'
        : 'py-2.5 pl-3 pr-2'
      : isRight
      ? 'py-3 pr-4 pl-2'
      : 'py-3 pl-4 pr-2';
    const anchorEdgeClass = isRight ? 'right-0' : 'left-0';
    const layerInClass = hasToggledCompactRef.current
      ? isRight
        ? 'toolbar-vlayer-in-right'
        : 'toolbar-vlayer-in-left'
      : '';
    const layerOutClass = isRight ? 'toolbar-vlayer-out-right' : 'toolbar-vlayer-out-left';
    const targetGlassWidth = compactVertical ? vCompactWidth : vExpandedWidth;

    return (
      <header
        className={`relative z-30 h-full shrink-0 ${padClass} pointer-events-none`}
      >
        <div
          style={{ width: targetGlassWidth }}
          className={`pointer-events-auto relative h-full rounded-2xl toolbar-3d overflow-hidden transition-[width,opacity,transform,box-shadow] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] ${dockAnimClass} ${dragVisualClass}`}
        >
          {/* ---- Slim Compact Icon Dock Layer (58px tablet / 66px desktop) ---- */}
          {compactPresence.mounted && (
            <div
              style={{ width: vCompactWidth }}
              aria-hidden={compactPresence.exiting || undefined}
              inert={compactPresence.exiting ? true : undefined}
              className={`absolute inset-y-0 ${anchorEdgeClass} h-full flex flex-col items-center pt-2 pb-3 px-1.5 gap-1 overflow-hidden select-none ${
                compactPresence.exiting
                  ? `${layerOutClass} pointer-events-none z-0`
                  : `${layerInClass} z-10`
              }`}
            >
            {/* Drag Handle */}
            {canDock && onStartDragDock && (
              <Tooltip label="ลากเพื่อย้ายตำแหน่งแถบ" side={tipSide}>
                <button
                  type="button"
                  onPointerDown={onStartDragDock}
                  aria-label="ลากเพื่อย้ายตำแหน่งแถบเครื่องมือ"
                  className="w-8 h-4 rounded-md flex items-center justify-center text-muted/65 hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none transition-colors shrink-0"
                >
                  <GripHorizontal className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            )}

            {/* Brand Logo */}
            <Link
              to="/dashboard"
              aria-label="TackiPad dashboard"
              className="shrink-0 flex items-center justify-center my-0.5 transition-transform hover:scale-105 active:scale-95"
            >
              <Logo size="sm" iconOnly tooltipSide={tipSide} />
            </Link>

            {/* Expand Full Sidebar */}
            {onToggleCompactVertical && (
              <Tooltip label="ขยายแถบเครื่องมือ" side={tipSide}>
                <button
                  type="button"
                  onClick={onToggleCompactVertical}
                  aria-label="ขยายแถบเครื่องมือ"
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors active:scale-95 shrink-0"
                >
                  {position === 'left' ? (
                    <PanelLeftOpen className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </Tooltip>
            )}

            <div aria-hidden="true" className="toolbar-divider-h w-7 shrink-0" />

            {/* Board Icon (tooltip shows title + description) */}
            <Tooltip
              label={board.title}
              description={board.description}
              side={tipSide}
            >
              <span className="w-9 h-9 rounded-xl bg-white/60 dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none">
                <BoardIcon name={board.icon} className="w-4 h-4" />
              </span>
            </Tooltip>

            {/* Compact Search Popover */}
            <Popover
              side={tipSide}
              panelClassName="w-[260px] p-2"
              trigger={({ toggle, open }) => (
                <Tooltip
                  label={search ? `กำลังค้นหา: "${search}"` : 'ค้นหาโพสต์ในบอร์ด (/)'}
                  side={tipSide}
                  disabled={open}
                >
                  <button
                    ref={compactSearchBtnRef}
                    type="button"
                    onClick={toggle}
                    aria-label="ค้นหาโพสต์ในบอร์ด"
                    className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 ${
                      search || open
                        ? 'pill-3d text-ink'
                        : 'text-muted hover:text-ink hover:bg-elevated'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                    {search && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white"
                      />
                    )}
                  </button>
                </Tooltip>
              )}
            >
              {() => (
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={search}
                    onChange={(e) => onSearch(e.target.value)}
                    placeholder="ค้นหาโพสต์ในบอร์ด..."
                    aria-label="ค้นหาโพสต์ในบอร์ด"
                    className="w-full h-9 pl-8 pr-8 rounded-xl field-3d text-xs text-ink placeholder:text-muted/70 focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => onSearch('')}
                      aria-label="ล้างการค้นหา"
                      className="absolute right-2 w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </Popover>

            {/* Middle scrollable section (hidden scrollbar so icons stay dead-center on short screens) */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1 py-0.5 no-scrollbar w-full">
              {/* Vertical View Switcher Capsule */}
              <div
                role="group"
                aria-label="มุมมองบอร์ด"
                className="flex flex-col items-center p-1 rounded-xl field-3d gap-1 shrink-0"
              >
                {VIEWS.map((v) => {
                  const Icon = v.icon;
                  const active = view === v.id;
                  return (
                    <Tooltip key={v.id} label={v.label} side={tipSide} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => onView(v.id)}
                        aria-label={v.label}
                        aria-pressed={active}
                        className={`w-8 h-8 aspect-square shrink-0 rounded-lg flex items-center justify-center transition-all ${
                          active
                            ? 'pill-3d text-ink font-semibold'
                            : 'text-muted hover:text-ink hover:bg-surface/60'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  );
                })}
              </div>

              <div aria-hidden="true" className="toolbar-divider-h w-7 my-0.5 shrink-0" />

              {/* Filter & Sort Button (right after View Switcher, before Chat) */}
              {renderFilterPopover('vertical-compact')}

              {/* Action Icons */}
              {onToggleChat && (
                <Tooltip
                  label={chatOpen ? 'ปิดแชทในกระดาน' : 'เปิดแชทในกระดาน (M)'}
                  side={tipSide}
                >
                  <button
                    type="button"
                    onClick={onToggleChat}
                    aria-label="แชทในกระดาน"
                    aria-pressed={chatOpen}
                    className={`relative w-9 h-9 rounded-xl shrink-0 flex items-center justify-center btn-3d transition-all ${
                      chatOpen ? 'btn-3d-primary' : 'btn-3d-light text-ink'
                    }`}
                  >
                    <MessageCircle className="w-[15px] h-[15px]" />
                    {!chatOpen && unreadChatCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-[1.5px] ring-surface"
                      />
                    )}
                  </button>
                </Tooltip>
              )}

              <Tooltip label="แชร์บอร์ด" side={tipSide}>
                <button
                  type="button"
                  onClick={onShare}
                  aria-label="แชร์บอร์ด"
                  className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center btn-3d btn-3d-light text-ink"
                >
                  <Share2 className="w-[15px] h-[15px]" />
                </button>
              </Tooltip>

              {renderMoreActions('w-9 h-9', 'w-[15px] h-[15px]')}

              {(canManageSettings ?? isOwner) && (
                <Tooltip label="ตั้งค่าบอร์ด" side={tipSide}>
                  <button
                    type="button"
                    onClick={onSettings}
                    aria-label="ตั้งค่าบอร์ด"
                    className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center btn-3d btn-3d-light text-muted hover:text-ink"
                  >
                    <Settings className="w-[15px] h-[15px]" />
                  </button>
                </Tooltip>
              )}
            </div>

            <div aria-hidden="true" className="toolbar-divider-h w-7 shrink-0" />

            {/* Bottom Utility Stack */}
            <div className="flex flex-col items-center gap-0.5 shrink-0 pt-0.5">
              {profile && <NotificationsMenu side={tipSide} />}
              <ThemeSwitcher side={tipSide} className="!w-8 !h-8" />
              <div className="pt-0.5">
                <ProfileMenu variant="avatar" tooltipSide={tipSide} />
              </div>
            </div>
            </div>
          )}

          {/* ---- Full Floating Vertical Glass Sidebar Layer (228px tablet / 264px desktop) ---- */}
          {expandedPresence.mounted && (
            <div
              style={{ width: vExpandedWidth }}
              aria-hidden={expandedPresence.exiting || undefined}
              inert={expandedPresence.exiting ? true : undefined}
              className={`absolute inset-y-0 ${anchorEdgeClass} h-full flex flex-col overflow-hidden ${
                expandedPresence.exiting
                  ? `${layerOutClass} pointer-events-none z-0`
                  : `${layerInClass} z-10`
              }`}
            >
          {/* Top Brand & Controls Row */}
          <div className="h-12 px-3 flex items-center justify-between gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {canDock && onStartDragDock && (
                <Tooltip label="ลากเพื่อย้ายตำแหน่งแถบ" side={tipSide}>
                  <button
                    type="button"
                    onPointerDown={onStartDragDock}
                    aria-label="ลากเพื่อย้ายตำแหน่งแถบเครื่องมือ"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-muted/65 hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none transition-colors shrink-0"
                  >
                    <GripHorizontal className="w-4 h-4" />
                  </button>
                </Tooltip>
              )}
              <div className="tacki-logo-group flex items-center gap-2 min-w-0">
                <Logo size="sm" iconOnly tooltipSide={tipSide} />
                <Tooltip label="กลับหน้าก่อนหน้า" side={tipSide}>
                  <button
                    type="button"
                    onClick={handleGoBack}
                    aria-label="TackiPad — กลับหน้าก่อนหน้า"
                    className="inline-flex items-center rounded-md px-0.5 py-1 -mx-0.5 transition-all hover:opacity-75 active:scale-[0.97] cursor-pointer min-w-0"
                  >
                    <TackiWordmark className="text-[15.5px]" compact />
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {onToggleCompactVertical && (
                <Tooltip label="ย่อเป็นแถบไอคอน" side={tipSide}>
                  <button
                    type="button"
                    onClick={onToggleCompactVertical}
                    aria-label="ย่อเป็นแถบไอคอน"
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors active:scale-95"
                  >
                    {position === 'left' ? (
                      <PanelLeftClose className="w-4 h-4" />
                    ) : (
                      <PanelRightClose className="w-4 h-4" />
                    )}
                  </button>
                </Tooltip>
              )}
            </div>
          </div>

          <div aria-hidden="true" className="toolbar-divider-h mx-3.5 shrink-0" />

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 py-3 space-y-3.5 chat-scroll">
            {/* Board Identity */}
            <div className="space-y-2">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-white/60 dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none mt-0.5">
                  <BoardIcon name={board.icon} className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h1
                    title={board.title}
                    className="font-display font-bold text-[15px] text-ink leading-relaxed line-clamp-2"
                  >
                    {board.title}
                  </h1>
                </div>
              </div>
              {board.description && (
                <p className="text-xs text-muted leading-relaxed line-clamp-3">
                  {board.description}
                </p>
              )}
            </div>

            {/* Search Input */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="ค้นหาโพสต์ในบอร์ด..."
                aria-label="ค้นหาโพสต์ในบอร์ด"
                className="w-full h-9 pl-8 pr-8 rounded-xl field-3d text-xs text-ink placeholder:text-muted/70 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    onSearch('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="ล้างการค้นหา"
                  className="absolute right-2 w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* View Switcher (Vertical Full Labels) */}
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-semibold text-muted/85">
                มุมมองกระดาน
              </div>
              <div
                role="group"
                aria-label="มุมมองบอร์ด"
                className="flex flex-col p-1 rounded-xl field-3d gap-0.5"
              >
                {VIEWS.map((v) => {
                  const Icon = v.icon;
                  const active = view === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onView(v.id)}
                      aria-label={v.label}
                      aria-pressed={active}
                      className={`w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-xs transition-all text-left ${
                        active
                          ? 'pill-3d text-ink font-semibold'
                          : 'text-muted hover:text-ink hover:bg-surface/60 font-medium'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate flex-1">{v.verticalLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Collaborators */}
            {board.privacy !== 'private' && activeOtherViewers.length > 0 && (
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-semibold text-muted/85">
                  กำลังอยู่ในกระดาน ({activeOtherViewers.length})
                </div>
                <div className="flex items-center flex-wrap gap-1.5 px-1">
                  {activeOtherViewers.slice(0, 6).map((viewer) => (
                    <Tooltip
                      key={viewer.userId}
                      label={`${viewer.displayName} · คลิกดูโปรไฟล์`}
                      side={tipSide}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          openUserProfile({
                            userId: viewer.userId,
                            displayName: viewer.displayName,
                            photoURL: viewer.photoURL,
                          })
                        }
                        aria-label={`ดูโปรไฟล์ของ ${viewer.displayName}`}
                        className="relative inline-flex rounded-full transition-transform duration-150 hover:scale-110 active:scale-95 animate-scale-in"
                      >
                        <Avatar name={viewer.displayName} src={viewer.photoURL} size="xs" />
                      </button>
                    </Tooltip>
                  ))}
                  {activeOtherViewers.length > 6 && (
                    <span className="w-6 h-6 rounded-full bg-elevated text-[10px] font-bold text-ink flex items-center justify-center ring-1 ring-line tabular-nums">
                      +{activeOtherViewers.length - 6}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Primary Actions */}
            <div className="space-y-2 pt-0.5">
              {renderFilterPopover('vertical-expanded')}

              {onToggleChat && (
                <button
                  type="button"
                  onClick={onToggleChat}
                  aria-pressed={chatOpen}
                  className={`relative w-full h-10 px-3.5 rounded-xl inline-flex items-center justify-between gap-2 text-xs font-medium btn-3d transition-all ${
                    chatOpen ? 'btn-3d-primary' : 'btn-3d-light text-ink'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{chatOpen ? 'ปิดแชทกระดาน' : 'แชทในกระดาน'}</span>
                  </span>
                  {!chatOpen && unreadChatCount > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold tabular-nums leading-none">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  ) : (
                    <span className="text-[10px] opacity-60 font-mono">M</span>
                  )}
                </button>
              )}

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="แชร์บอร์ด"
                  icon={<Share2 className="w-3.5 h-3.5" />}
                  onClick={onShare}
                  className="flex-1 h-10 !px-3 text-xs font-medium rounded-xl justify-center"
                >
                  <span>แชร์บอร์ด</span>
                </Button>
                {renderMoreActions('w-10 h-10')}
                {(canManageSettings ?? isOwner) && (
                  <Tooltip label="ตั้งค่าบอร์ด" side={tipSide}>
                    <button
                      type="button"
                      onClick={onSettings}
                      aria-label="ตั้งค่าบอร์ด"
                      className="w-10 h-10 shrink-0 rounded-xl btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </Tooltip>
                )}
              </div>
            </div>
          </div>

          <div aria-hidden="true" className="toolbar-divider-h mx-3.5 shrink-0" />

          {/* Bottom User & Theme Footer */}
          <div className="px-3 pt-2.5 pb-3 flex items-center justify-between gap-1.5 shrink-0">
            <div className="min-w-0 flex-1 flex items-center">
              <ProfileMenu variant="pill" tooltipSide={tipSide} />
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {profile && <NotificationsMenu side={tipSide} />}
              <ThemeSwitcher side={tipSide} className="!w-9 !h-9" />
            </div>
          </div>
            </div>
          )}
        </div>
      </header>
    );
  }

  /* ==================== HORIZONTAL MODE: TOP / BOTTOM ==================== */
  const horizontalRowDivider = (
    <div aria-hidden="true" className="toolbar-divider-h mx-3.5 sm:mx-5 shrink-0" />
  );

  const row1 = (
    <div className="tablet-toolbar-row1 h-12 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        {canDock && onStartDragDock && (
          <Tooltip label="ลากเพื่อย้ายแถบไป บน / ล่าง / ซ้าย / ขวา" side={tipSide}>
            <button
              type="button"
              onPointerDown={onStartDragDock}
              aria-label="ลากเพื่อย้ายตำแหน่งแถบเครื่องมือ"
              className="hidden md:flex w-6 h-7 -ml-1.5 rounded-lg items-center justify-center text-muted/60 hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none transition-colors shrink-0"
            >
              <GripVertical className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
        {renderHorizontalBrand()}
        {horizontalCrumbs.length > 0 && (
          <>
            <span aria-hidden="true" className="hidden sm:inline-block h-4 toolbar-divider-v shrink-0" />
            <Breadcrumbs items={horizontalCrumbs} className="hidden sm:flex" />
          </>
        )}
      </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {board.privacy !== 'private' && activeOtherViewers.length > 0 && (
            <>
              <div
                aria-label={`กำลังอยู่ในกระดาน ${activeOtherViewers.length} คน`}
                className="flex items-center -space-x-1.5 mr-0.5 sm:mr-1"
              >
                {activeOtherViewers.slice(0, isSmUp ? 4 : 2).map((viewer) => (
                  <Tooltip
                    key={viewer.userId}
                    label={`${viewer.displayName} · กำลังอยู่ในกระดาน (คลิกดูโปรไฟล์)`}
                    side={tipSide}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openUserProfile({
                          userId: viewer.userId,
                          displayName: viewer.displayName,
                          photoURL: viewer.photoURL,
                        })
                      }
                      aria-label={`ดูโปรไฟล์ของ ${viewer.displayName}`}
                      className="relative inline-flex rounded-full transition-transform duration-150 hover:scale-110 hover:z-10 active:scale-95 animate-scale-in focus:outline-none"
                    >
                      <Avatar name={viewer.displayName} src={viewer.photoURL} size="xs" />
                    </button>
                  </Tooltip>
                ))}
                {activeOtherViewers.length > (isSmUp ? 4 : 2) && (
                  <Tooltip
                    label={activeOtherViewers
                      .slice(isSmUp ? 4 : 2)
                      .map((v) => v.displayName)
                      .join(', ')}
                    side={tipSide}
                  >
                    <span className="w-6 h-6 rounded-full bg-elevated text-[10px] font-bold text-ink flex items-center justify-center ring-2 ring-surface tabular-nums">
                      +{activeOtherViewers.length - (isSmUp ? 4 : 2)}
                    </span>
                  </Tooltip>
                )}
              </div>
              <span aria-hidden="true" className="h-4 toolbar-divider-v shrink-0" />
            </>
          )}

          {onToggleCompactHorizontal && (
            <Tooltip label="ย่อแถบเครื่องมือ" side={tipSide}>
              <button
                type="button"
                onClick={onToggleCompactHorizontal}
                aria-label="ย่อแถบเครื่องมือ"
                className="w-8 h-8 md:w-10 md:h-10 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors active:scale-95 shrink-0"
              >
                {isBottom ? (
                  <PanelBottomClose className="w-[17px] h-[17px]" />
                ) : (
                  <PanelTopClose className="w-[17px] h-[17px]" />
                )}
              </button>
            </Tooltip>
          )}
          {profile && (
            <NotificationsMenu side={tipSide} buttonClassName="!w-8 !h-8 md:!w-10 md:!h-10" />
          )}
          <ThemeSwitcher side={tipSide} className="!w-8 !h-8 md:!w-10 md:!h-10" />
          <ProfileMenu variant="pill" tooltipSide={tipSide} />
        </div>
    </div>
  );

  const row2 = (
    <div className="tablet-toolbar-row2 px-3 md:px-4 xl:px-5 py-2.5 xl:py-3 flex flex-col md:flex-row md:flex-nowrap md:items-center justify-between gap-2.5 md:gap-3 xl:gap-4">
      {/* Left: Board Icon & Title */}
      <div className="flex items-center gap-2.5 md:gap-3 xl:gap-3.5 min-w-0 w-full md:w-auto md:flex-1">
        <span className="w-9 h-9 xl:w-11 xl:h-11 rounded-xl bg-white/60 dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none">
          <BoardIcon name={board.icon} className="w-4 h-4 xl:w-5 xl:h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display font-bold text-sm md:text-base xl:text-lg text-ink truncate">
            {board.title}
          </h1>
          {board.description && (
            <p className="text-xs text-muted truncate mt-0.5">{board.description}</p>
          )}
        </div>
      </div>

      {/* Right: Controls & Actions */}
      <div className="flex flex-nowrap items-center gap-1.5 lg:gap-2 xl:gap-2.5 w-full md:w-auto md:shrink-0 min-w-0">
        {/* Post Filter Search (Always full-width bar on mobile, animated expandable pill on desktop/tablet) */}
        <div
          ref={searchWrapRef}
          onBlur={handleSearchBlur}
          className={`board-search-pill relative flex items-center overflow-hidden flex-1 min-w-0 md:flex-none ${
            isSearchExpanded ? 'is-expanded' : ''
          }`}
        >
          <Tooltip
            label="ค้นหาโพสต์ในบอร์ด"
            side={tipSide}
            disabled={isSearchExpanded}
            className="shrink-0"
          >
            <button
              type="button"
              onClick={() => {
                setSearchOpen(true);
                searchInputRef.current?.focus();
              }}
              aria-label="เปิดค้นหาโพสต์ในบอร์ด"
              aria-expanded={isSearchExpanded}
              className={`w-9 h-9 xl:w-10 xl:h-10 shrink-0 flex items-center justify-center rounded-xl transition-colors ${
                isSearchExpanded
                  ? 'text-ink/80 cursor-default'
                  : 'text-muted hover:text-ink cursor-pointer active:scale-95'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          </Tooltip>

          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onFocus={() => setSearchOpen(true)}
            placeholder="ค้นหาโพสต์ในบอร์ด..."
            aria-label="ค้นหาโพสต์ในบอร์ด"
            tabIndex={isSearchExpanded ? 0 : -1}
            className={`h-full bg-transparent text-xs sm:text-[13px] text-ink placeholder:text-muted/70 focus:outline-none transition-all duration-200 ${
              isSearchExpanded
                ? 'flex-1 min-w-0 pr-2 sm:pr-1 opacity-100 translate-x-0 delay-75'
                : 'w-0 p-0 opacity-0 -translate-x-2 pointer-events-none'
            }`}
          />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleCloseOrClear}
            aria-label={search ? 'ล้างการค้นหา' : 'ปิดช่องค้นหา'}
            tabIndex={showSearchClearBtn ? 0 : -1}
            className={`shrink-0 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-all duration-200 ${
              showSearchClearBtn
                ? 'w-6 h-6 mr-2 opacity-100 scale-100 delay-100'
                : 'w-0 h-6 mr-0 opacity-0 scale-75 pointer-events-none overflow-hidden'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* View Switcher Capsule — Available to all members independently (Desktop/Tablet) */}
        <div
          role="group"
          aria-label="มุมมองบอร์ด"
          className="hidden sm:inline-flex items-center p-1 rounded-xl field-3d gap-0.5 lg:gap-1 max-w-full overflow-x-auto"
        >
          {VIEWS.map((v) => {
            const Icon = v.icon;
            const active = view === v.id;
            return (
              <Tooltip key={v.id} label={v.label} side={tipSide} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onView(v.id)}
                  aria-label={v.label}
                  aria-pressed={active}
                  className={`w-7 h-7 lg:w-8 lg:h-8 aspect-square shrink-0 rounded-lg flex items-center justify-center transition-all ${
                    active
                      ? 'pill-3d text-ink font-semibold'
                      : 'text-muted hover:text-ink hover:bg-surface/60'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              </Tooltip>
            );
          })}
        </div>

        {/* Filter & Sort Button (right after View Switcher, before Chat) */}
        {renderFilterPopover('horizontal')}

        {/* Board Chat Toggle Button */}
        {onToggleChat && (
          <Tooltip
            label={chatOpen ? 'ปิดแชทในกระดาน' : 'เปิดแชทในกระดาน (M)'}
            side={tipSide}
          >
            <button
              type="button"
              onClick={onToggleChat}
              aria-label={
                !chatOpen && unreadChatCount > 0
                  ? `แชทในกระดาน (${unreadChatCount} ข้อความใหม่)`
                  : 'แชทในกระดาน'
              }
              aria-pressed={chatOpen}
              className={`relative w-9 h-9 lg:w-auto lg:h-9 lg:px-3 xl:h-10 xl:px-3.5 rounded-xl shrink-0 inline-flex items-center justify-center gap-1.5 text-xs font-medium btn-3d transition-all ${
                chatOpen ? 'btn-3d-primary' : 'btn-3d-light text-ink'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">แชท</span>
              {!chatOpen && unreadChatCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-[1.5px] ring-surface"
                />
              )}
            </button>
          </Tooltip>
        )}

        {/* Share Button */}
        <Tooltip label="แชร์บอร์ด" side={tipSide}>
          <Button
            size="sm"
            variant="outline"
            aria-label="แชร์บอร์ด"
            icon={<Share2 className="w-3.5 h-3.5" />}
            onClick={onShare}
            className="w-9 h-9 !px-0 lg:w-auto lg:h-9 lg:!px-3 xl:h-10 xl:!px-3.5 text-xs font-medium rounded-xl shrink-0"
          >
            <span className="hidden lg:inline">แชร์บอร์ด</span>
          </Button>
        </Tooltip>

        {/* Duplicate / Export Menu */}
        {renderMoreActions('w-9 h-9 xl:w-10 xl:h-10')}

        {/* Settings Button */}
        {(canManageSettings ?? isOwner) && (
          <Tooltip label="ตั้งค่าบอร์ด" side={tipSide}>
            <button
              onClick={onSettings}
              aria-label="ตั้งค่าบอร์ด"
              className="w-9 h-9 xl:w-10 xl:h-10 shrink-0 rounded-xl btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center"
            >
              <Settings className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
      </div>

      {/* Mobile View Switcher — Available to all members independently (< sm) */}
      <div
        role="group"
        aria-label="มุมมองบอร์ด"
        className="sm:hidden grid grid-cols-5 gap-1 p-1 rounded-xl field-3d w-full"
      >
        {VIEWS.map((v) => {
          const Icon = v.icon;
          const active = view === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onView(v.id)}
              aria-label={v.label}
              aria-pressed={active}
              className={`h-8 px-1 rounded-lg flex items-center justify-center gap-1 text-[10.5px] font-medium transition-all min-w-0 ${
                active ? 'pill-3d text-ink font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{v.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const hAnchorClass = isBottom ? 'bottom-0' : 'top-0';
  const hLayerInClass = hasToggledHCompactRef.current
    ? isBottom
      ? 'toolbar-hlayer-in-bottom'
      : 'toolbar-hlayer-in-top'
    : '';
  const hLayerOutClass = isBottom ? 'toolbar-hlayer-out-bottom' : 'toolbar-hlayer-out-top';
  const targetHorizGlassHeight = effectiveCompactHorizontal
    ? hCompactHeight
    : expandedGlassHeight !== null
    ? expandedGlassHeight
    : hCompactPresence.mounted
    ? hCompactHeight
    : null;
  const shouldPinExpandedAbsolute =
    effectiveCompactHorizontal || hCompactPresence.mounted || expandedGlassHeight !== null;

  const activeViewMeta = VIEWS.find((v) => v.id === view) || VIEWS[0];
  const ActiveViewIcon = activeViewMeta.icon;

  // Deliberate vertical swipe on mobile toolbar container: swipe up collapses, swipe down expands
  const handleMobileToolbarTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isMdUp || !onToggleCompactHorizontal || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select')) return;
    const t = e.touches[0];
    mobileSwipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleMobileToolbarTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = mobileSwipeStartRef.current;
    mobileSwipeStartRef.current = null;
    if (!start || isMdUp || !onToggleCompactHorizontal || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dy) < 34 || Math.abs(dy) < Math.abs(dx) * 1.35) return;
    if (dy < 0 && !effectiveCompactHorizontal) {
      onToggleCompactHorizontal();
    } else if (dy > 0 && effectiveCompactHorizontal) {
      onToggleCompactHorizontal();
    }
  };

  return (
    <header
      ref={headerRef}
      className={`tablet-board-header sticky ${
        isBottom
          ? 'bottom-0 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:pb-3 pt-2'
          : 'top-0 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:pt-3 pb-2'
      } z-30 shrink-0 px-2.5 sm:px-6 pointer-events-none`}
    >
      {/* Floating Inset Island Container (กระจกฝ้าไม่ติดขอบเว็บ รองรับการย่อ/ขยายอย่างนุ่มนวลทั้งบนมือถือ แท็บเล็ต และคอมพิวเตอร์) */}
      <div
        style={targetHorizGlassHeight !== null ? { height: targetHorizGlassHeight } : undefined}
        onTouchStart={!isMdUp ? handleMobileToolbarTouchStart : undefined}
        onTouchEnd={!isMdUp ? handleMobileToolbarTouchEnd : undefined}
        className={`pointer-events-auto relative w-full rounded-2xl toolbar-3d overflow-hidden transition-[height,opacity,transform,box-shadow] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[height] ${dockAnimClass} ${dragVisualClass}`}
      >
        {/* ---- Slim Compact Single-Row Horizontal Bar Layer (52px mobile / 48px tablet / 56px desktop) ---- */}
        {hCompactPresence.mounted && (
          <div
            style={{ height: hCompactHeight }}
            aria-hidden={hCompactPresence.exiting || undefined}
            inert={hCompactPresence.exiting ? true : undefined}
            className={`absolute inset-x-0 ${hAnchorClass} px-2.5 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2 select-none ${
              hCompactPresence.exiting
                ? `${hLayerOutClass} pointer-events-none z-0`
                : `${hLayerInClass} z-10`
            }`}
          >
            {isMdUp ? (
              <>
                {/* Desktop / Tablet Compact Bar */}
                <div className="flex items-center gap-1.5 lg:gap-2 min-w-0 flex-1">
                  {canDock && onStartDragDock && (
                    <Tooltip label="ลากเพื่อย้ายแถบไป บน / ล่าง / ซ้าย / ขวา" side={tipSide}>
                      <button
                        type="button"
                        onPointerDown={onStartDragDock}
                        aria-label="ลากเพื่อย้ายตำแหน่งแถบเครื่องมือ"
                        className="hidden md:flex w-6 h-7 -ml-1 rounded-lg items-center justify-center text-muted/60 hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-grab active:cursor-grabbing touch-none transition-colors shrink-0"
                      >
                        <GripVertical className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  )}

                  {renderHorizontalBrand()}

                  <span aria-hidden="true" className="h-4 toolbar-divider-v shrink-0" />

                  <Tooltip
                    label={board.title}
                    description={board.description}
                    side={tipSide}
                    className="min-w-0 max-w-full"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 xl:w-9 xl:h-9 rounded-xl bg-white/60 dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none">
                        <BoardIcon name={board.icon} className="w-4 h-4" />
                      </span>
                      <span className="hidden md:block font-display font-bold text-[13.5px] text-ink truncate">
                        {board.title}
                      </span>
                    </div>
                  </Tooltip>
                </div>

                {/* Right: Compact Search + Square View Switcher + Icon Actions + Utilities */}
                <div className="flex items-center gap-1 lg:gap-1.5 shrink-0">
                  <Popover
                    side={tipSide}
                    align="right"
                    panelClassName="w-[260px] p-2"
                    trigger={({ toggle, open }) => (
                      <Tooltip
                        label={search ? `กำลังค้นหา: "${search}"` : 'ค้นหาโพสต์ในบอร์ด (/)'}
                        side={tipSide}
                        disabled={open}
                      >
                        <button
                          ref={compactSearchBtnRef}
                          type="button"
                          onClick={toggle}
                          aria-label="ค้นหาโพสต์ในบอร์ด"
                          className={`relative w-8 h-8 lg:w-9 lg:h-9 rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 ${
                            search || open
                              ? 'pill-3d text-ink'
                              : 'text-muted hover:text-ink hover:bg-elevated'
                          }`}
                        >
                          <Search className="w-4 h-4" />
                          {search && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white"
                            />
                          )}
                        </button>
                      </Tooltip>
                    )}
                  >
                    {() => (
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-muted absolute left-3 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          value={search}
                          onChange={(e) => onSearch(e.target.value)}
                          placeholder="ค้นหาโพสต์ในบอร์ด..."
                          aria-label="ค้นหาโพสต์ในบอร์ด"
                          className="w-full h-9 pl-8 pr-8 rounded-xl field-3d text-xs text-ink placeholder:text-muted/70 focus:outline-none"
                        />
                        {search && (
                          <button
                            type="button"
                            onClick={() => onSearch('')}
                            aria-label="ล้างการค้นหา"
                            className="absolute right-2 w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </Popover>

                  <div
                    role="group"
                    aria-label="มุมมองบอร์ด"
                    className="inline-flex items-center p-1 rounded-xl field-3d gap-1 shrink-0"
                  >
                    {VIEWS.map((v) => {
                      const Icon = v.icon;
                      const active = view === v.id;
                      return (
                        <Tooltip key={v.id} label={v.label} side={tipSide} className="shrink-0">
                          <button
                            type="button"
                            onClick={() => onView(v.id)}
                            aria-label={v.label}
                            aria-pressed={active}
                            className={`w-8 h-8 aspect-square shrink-0 rounded-lg flex items-center justify-center transition-all ${
                              active
                                ? 'pill-3d text-ink font-semibold'
                                : 'text-muted hover:text-ink hover:bg-surface/60'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>

                  <span aria-hidden="true" className="h-5 toolbar-divider-v mx-0.5 shrink-0" />

                  {renderFilterPopover('horizontal-compact')}

                  {onToggleChat && (
                    <Tooltip
                      label={chatOpen ? 'ปิดแชทในกระดาน' : 'เปิดแชทในกระดาน (M)'}
                      side={tipSide}
                    >
                      <button
                        type="button"
                        onClick={onToggleChat}
                        aria-label={
                          !chatOpen && unreadChatCount > 0
                            ? `แชทในกระดาน (${unreadChatCount} ข้อความใหม่)`
                            : 'แชทในกระดาน'
                        }
                        aria-pressed={chatOpen}
                        className={`relative w-8 h-8 lg:w-9 lg:h-9 rounded-xl shrink-0 flex items-center justify-center btn-3d transition-all ${
                          chatOpen ? 'btn-3d-primary' : 'btn-3d-light text-ink'
                        }`}
                      >
                        <MessageCircle className="w-4 h-4" />
                        {!chatOpen && unreadChatCount > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-[1.5px] ring-surface"
                          />
                        )}
                      </button>
                    </Tooltip>
                  )}

                  <Tooltip label="แชร์บอร์ด" side={tipSide}>
                    <button
                      type="button"
                      onClick={onShare}
                      aria-label="แชร์บอร์ด"
                      className="w-8 h-8 lg:w-9 lg:h-9 rounded-xl shrink-0 flex items-center justify-center btn-3d btn-3d-light text-ink"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </Tooltip>

                  {renderMoreActions('w-8 h-8 lg:w-9 lg:h-9')}

                  {(canManageSettings ?? isOwner) && (
                    <Tooltip label="ตั้งค่าบอร์ด" side={tipSide}>
                      <button
                        type="button"
                        onClick={onSettings}
                        aria-label="ตั้งค่าบอร์ด"
                        className="w-8 h-8 lg:w-9 lg:h-9 rounded-xl shrink-0 flex items-center justify-center btn-3d btn-3d-light text-muted hover:text-ink"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  )}

                  <span aria-hidden="true" className="h-5 toolbar-divider-v mx-0.5 shrink-0" />

                  {onToggleCompactHorizontal && (
                    <Tooltip label="ขยายแถบเครื่องมือ" side={tipSide}>
                      <button
                        type="button"
                        onClick={onToggleCompactHorizontal}
                        aria-label="ขยายแถบเครื่องมือ"
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors active:scale-95 shrink-0"
                      >
                        {isBottom ? (
                          <PanelBottomOpen className="w-4 h-4" />
                        ) : (
                          <PanelTopOpen className="w-4 h-4" />
                        )}
                      </button>
                    </Tooltip>
                  )}
                  {profile && <NotificationsMenu side={tipSide} buttonClassName="!w-8 !h-8" />}
                  <ThemeSwitcher side={tipSide} className="!w-8 !h-8" />
                  <ProfileMenu variant="avatar" tooltipSide={tipSide} />
                </div>
              </>
            ) : (
              <>
                {/* Mobile Slim Compact Bar (< md, 52px): Back + Board Identity (tap to expand) + Quick View/Search/Chat/Expand */}
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {isSmUp ? (
                    <>
                      {renderHorizontalBrand()}
                      <span aria-hidden="true" className="h-4 toolbar-divider-v shrink-0" />
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGoBack}
                      aria-label="กลับหน้าก่อนหน้า"
                      className="w-7 h-7 -ml-0.5 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-[18px] h-[18px]" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onToggleCompactHorizontal}
                    aria-label={`ขยายแถบเครื่องมือ — ${board.title}`}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left py-1 rounded-xl active:opacity-75 transition-opacity focus:outline-none"
                  >
                    <span className="w-7 h-7 rounded-lg bg-white/60 dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none">
                      <BoardIcon name={board.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span className="font-display font-bold text-[13px] text-ink truncate">
                      {board.title}
                    </span>
                  </button>
                </div>

                {/* Mobile Compact Right Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  {/* Quick Search Popover */}
                  <Popover
                    side="bottom"
                    align="right"
                    panelClassName="w-[min(calc(100vw-24px),280px)] p-2"
                    trigger={({ toggle, open }) => (
                      <button
                        ref={compactSearchBtnRef}
                        type="button"
                        onClick={toggle}
                        aria-label={search ? `กำลังค้นหา: ${search}` : 'ค้นหาโพสต์ในบอร์ด'}
                        aria-expanded={open}
                        className={`relative w-8 h-8 rounded-xl flex items-center justify-center transition-all active:scale-95 shrink-0 ${
                          search || open
                            ? 'pill-3d text-ink'
                            : 'text-muted hover:text-ink hover:bg-elevated'
                        }`}
                      >
                        <Search className="w-4 h-4" />
                        {search && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white"
                          />
                        )}
                      </button>
                    )}
                  >
                    {() => (
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-muted absolute left-3 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          value={search}
                          onChange={(e) => onSearch(e.target.value)}
                          placeholder="ค้นหาโพสต์ในบอร์ด..."
                          aria-label="ค้นหาโพสต์ในบอร์ด"
                          className="w-full h-9 pl-8 pr-8 rounded-xl field-3d text-xs text-ink placeholder:text-muted/70 focus:outline-none"
                        />
                        {search && (
                          <button
                            type="button"
                            onClick={() => onSearch('')}
                            aria-label="ล้างการค้นหา"
                            className="absolute right-2 w-5 h-5 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </Popover>

                  {/* View Switcher: Inline capsule on sm (640-767px), crisp Popover menu on phones (< 640px) */}
                  {isSmUp ? (
                    <div
                      role="group"
                      aria-label="มุมมองบอร์ด"
                      className="inline-flex items-center p-0.5 rounded-xl field-3d gap-0.5 shrink-0"
                    >
                      {VIEWS.map((v) => {
                        const Icon = v.icon;
                        const active = view === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => onView(v.id)}
                            aria-label={v.label}
                            aria-pressed={active}
                            className={`w-7 h-7 aspect-square shrink-0 rounded-lg flex items-center justify-center transition-all ${
                              active
                                ? 'pill-3d text-ink font-semibold'
                                : 'text-muted hover:text-ink hover:bg-surface/60'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <Popover
                      side="bottom"
                      align="right"
                      panelClassName="w-[196px] p-1.5"
                      trigger={({ toggle, open }) => (
                        <button
                          type="button"
                          onClick={toggle}
                          aria-label={`เปลี่ยนมุมมองกระดาน (${activeViewMeta.label})`}
                          aria-expanded={open}
                          className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center transition-all active:scale-95 ${
                            open
                              ? 'pill-3d text-ink'
                              : 'btn-3d btn-3d-light text-ink'
                          }`}
                        >
                          <ActiveViewIcon className="w-4 h-4" />
                        </button>
                      )}
                    >
                      {(close) => (
                        <div className="space-y-0.5 select-none">
                          <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold text-muted">
                            มุมมองกระดาน
                          </div>
                          {VIEWS.map((v) => {
                            const Icon = v.icon;
                            const active = view === v.id;
                            return (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => {
                                  onView(v.id);
                                  close();
                                }}
                                aria-pressed={active}
                                className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                                  active
                                    ? 'pill-3d text-ink font-semibold'
                                    : 'text-ink/85 hover:bg-elevated'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <Icon className="w-4 h-4 shrink-0" />
                                  <span className="truncate">{v.verticalLabel}</span>
                                </span>
                                {active && <Check className="w-3.5 h-3.5 shrink-0 text-ink" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </Popover>
                  )}

                  {/* Filter & Sort Button (right after View Switcher, before Chat) */}
                  {renderFilterPopover('mobile-compact')}

                  {/* Board Chat Button */}
                  {onToggleChat && (
                    <button
                      type="button"
                      onClick={onToggleChat}
                      aria-label={
                        !chatOpen && unreadChatCount > 0
                          ? `แชทในกระดาน (${unreadChatCount} ข้อความใหม่)`
                          : 'แชทในกระดาน'
                      }
                      aria-pressed={chatOpen}
                      className={`relative w-8 h-8 rounded-xl shrink-0 flex items-center justify-center btn-3d transition-all active:scale-95 ${
                        chatOpen ? 'btn-3d-primary' : 'btn-3d-light text-ink'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      {!chatOpen && unreadChatCount > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-[1.5px] ring-surface"
                        />
                      )}
                    </button>
                  )}

                  {isSmUp && (
                    <button
                      type="button"
                      onClick={onShare}
                      aria-label="แชร์บอร์ด"
                      className="w-8 h-8 rounded-xl shrink-0 flex items-center justify-center btn-3d btn-3d-light text-ink active:scale-95 transition-all"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  )}

                  <span aria-hidden="true" className="h-4 toolbar-divider-v mx-0.5 shrink-0" />

                  {/* Expand Full Toolbar Button */}
                  {onToggleCompactHorizontal && (
                    <button
                      type="button"
                      onClick={onToggleCompactHorizontal}
                      aria-label="ขยายแถบเครื่องมือ"
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated active:scale-95 transition-all shrink-0"
                    >
                      <PanelTopOpen className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ---- Full Horizontal Glass Bar Layer (Mobile / Tablet / Desktop) ---- */}
        {hExpandedPresence.mounted && (
          <div
            ref={expandedHorizRef}
            aria-hidden={hExpandedPresence.exiting || undefined}
            inert={hExpandedPresence.exiting ? true : undefined}
            className={`${
              shouldPinExpandedAbsolute ? `absolute inset-x-0 ${hAnchorClass}` : 'relative w-full'
            } ${
              hExpandedPresence.exiting
                ? `${hLayerOutClass} pointer-events-none z-0`
                : `${hLayerInClass} z-10`
            }`}
          >
            {isBottom ? (
              <>
                {row2}
                {horizontalRowDivider}
                {row1}
              </>
            ) : (
              <>
                {row1}
                {horizontalRowDivider}
                {row2}
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
