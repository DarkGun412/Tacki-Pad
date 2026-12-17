import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, Trash2, RotateCcw, Lock, Globe, Users, MessageSquare, MoreHorizontal, Move } from 'lucide-react';
import { Board, normalizeBoardLayout } from '../../types';
import { formatRelativeTime } from '../../utils/format';
import {
  beginBoardDragReady,
  finishBoardDrag,
  updateBoardDragPointer,
} from './BoardDragController';
import { Avatar } from '../ui/Avatar';
import { openUserProfile } from '../profile/UserProfileModal';
import { BoardIcon } from '../ui/BoardIcon';
import { BoardBackgroundLayer } from './BoardBackgroundLayer';
import { resolveBoardBackground } from '../../config/boardBackgrounds';
import { useAuth } from '../../contexts/AuthContext';
import { isMatchingCurrentProfile } from '../../services/authService';

interface BoardCardProps {
  board: Board;
  currentUserId?: string;
  canManage?: boolean;
  onToggleFavorite?: (boardId: string) => void;
  onTrash?: (board: Board) => void;
  onRestore?: (board: Board) => void;
  onDeletePermanent?: (board: Board) => void;
  /** Opens the board menu at a screen position (right-click or options button) */
  onMenu?: (x: number, y: number, board: Board) => void;
}

/** Tiny layout thumbnail used when a board has no background image. */
const LayoutPreview: React.FC<{ layout: Board['layout'] }> = ({ layout }) => {
  const blk = 'rounded-md bg-surface border border-line shadow-soft';
  switch (normalizeBoardLayout(layout)) {
    case 'column':
      return (
        <div className="flex gap-1.5 w-28 h-14">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex-1 rounded-md bg-surface border border-line shadow-soft p-1 space-y-1">
              <div className="h-2.5 rounded bg-elevated border border-line/70" />
              {i !== 2 && <div className="h-2.5 rounded bg-elevated border border-line/70" />}
            </div>
          ))}
        </div>
      );
    case 'timeline':
      return (
        <div className="relative w-28 h-14 pl-4 flex flex-col justify-between py-0.5">
          <span className="absolute left-1.5 top-1 bottom-1 w-px bg-line" />
          <span className="absolute left-[3px] top-1.5 w-2 h-2 rounded-full bg-ink/70" />
          <span className="absolute left-[3px] bottom-2 w-2 h-2 rounded-full bg-ink/40" />
          <div className={`${blk} h-5 px-1.5 flex items-center gap-1`}>
            <span className="h-1.5 w-10 rounded-full bg-ink/35" />
          </div>
          <div className={`${blk} h-5 px-1.5 flex items-center gap-1`}>
            <span className="h-1.5 w-12 rounded-full bg-ink/25" />
          </div>
        </div>
      );
    case 'calendar':
      return (
        <div className="w-28 h-14 rounded-md bg-surface border border-line shadow-soft p-1.5 flex flex-col gap-1">
          <div className="flex items-center justify-between px-0.5">
            <div className="h-1.5 w-8 rounded-full bg-ink/25" />
            <div className="flex gap-0.5">
              <span className="w-1 h-1 rounded-full bg-ink/25" />
              <span className="w-1 h-1 rounded-full bg-ink/25" />
            </div>
          </div>
          <div className="grid grid-cols-7 gap-0.5 flex-1">
            {Array.from({ length: 14 }).map((_, i) => (
              <div
                key={i}
                className={`rounded-[2px] ${
                  i === 3 || i === 8 || i === 11
                    ? 'bg-ink/30'
                    : 'bg-elevated border border-line/50'
                }`}
              />
            ))}
          </div>
        </div>
      );
    case 'whiteboard':
      return (
        <div className="relative w-28 h-14 rounded-md bg-surface border border-line shadow-soft p-1.5 flex flex-col justify-between overflow-hidden">
          <svg
            viewBox="0 0 96 36"
            className="w-full h-9 text-ink/55"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 25 C 14 8, 26 8, 32 21 C 38 33, 48 11, 58 17"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <rect
              x="66"
              y="7"
              width="20"
              height="15"
              rx="3"
              stroke="currentColor"
              strokeWidth="2"
              className="opacity-70"
            />
            <circle cx="76" cy="28" r="3.5" stroke="currentColor" strokeWidth="1.8" className="opacity-55" />
          </svg>
          <div className="flex items-center justify-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-ink/55" />
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500/75" />
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/75" />
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500/75" />
          </div>
        </div>
      );
    case 'masonry':
    default:
      return (
        <div className="flex gap-1.5 w-28 h-14 items-start">
          <div className={`${blk} flex-1 h-9`} />
          <div className={`${blk} flex-1 h-14`} />
          <div className={`${blk} flex-1 h-7`} />
        </div>
      );
  }
};

export const BoardCard: React.FC<BoardCardProps> = ({
  board,
  currentUserId,
  canManage,
  onToggleFavorite,
  onTrash,
  onRestore,
  onDeletePermanent,
  onMenu,
}) => {
  const { profile } = useAuth();
  const isOwner = canManage ?? currentUserId === board.ownerId;
  const isMyBoard = isMatchingCurrentProfile(
    profile,
    board.ownerId,
    board.ownerName,
    false
  );
  const resolvedOwnerName =
    isMyBoard && profile ? profile.displayName : board.ownerName || 'เจ้าของ';
  const resolvedOwnerPhoto =
    isMyBoard && profile ? profile.photoURL : board.ownerPhoto;
  const extraMembers = Math.max(0, (board.memberIds?.length || 1) - 1);
  const PrivacyIcon = board.privacy === 'public' ? Globe : board.privacy === 'link' ? Users : Lock;
  const href = board.isTrashed ? undefined : `/board/${board.id}`;

  const resolvedBg = resolveBoardBackground(board);
  const showCustomCover = resolvedBg.pattern === 'custom' && Boolean(resolvedBg.imageUrl);

  const [dragPhase, setDragPhase] = useState<'idle' | 'ready' | 'dragging'>('idle');
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredAtRef = useRef<number>(0);
  const longPressActiveRef = useRef<boolean>(false);

  const holdDragTimerRef = useRef<number | null>(null);
  const pointerCleanupRef = useRef<(() => void) | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const suppressClickTimerRef = useRef<number | null>(null);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const clearHoldDragSession = (cancelActiveDrag = false) => {
    if (holdDragTimerRef.current !== null) {
      window.clearTimeout(holdDragTimerRef.current);
      holdDragTimerRef.current = null;
    }
    if (pointerCleanupRef.current) {
      pointerCleanupRef.current();
      pointerCleanupRef.current = null;
    }
    if (cancelActiveDrag) {
      finishBoardDrag(false);
    }
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      clearHoldDragSession(false);
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
    };
  }, []);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!onMenu || e.touches.length !== 1) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    const touch = e.touches[0];
    longPressStartRef.current = { x: touch.clientX, y: touch.clientY };
    longPressActiveRef.current = false;
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      const pt = longPressStartRef.current;
      if (!pt) return;
      longPressActiveRef.current = true;
      longPressTriggeredAtRef.current = Date.now();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
      onMenu(pt.x, pt.y, board);
    }, 460);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (longPressTimerRef.current === null || !longPressStartRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - longPressStartRef.current.x;
    const dy = touch.clientY - longPressStartRef.current.y;
    if (Math.hypot(dx, dy) > 10) {
      clearLongPressTimer();
      longPressStartRef.current = null;
    }
  };

  const handleTouchEnd = () => {
    clearLongPressTimer();
    longPressStartRef.current = null;
    if (longPressActiveRef.current) {
      longPressActiveRef.current = false;
      // Swallow only the immediate trailing synthetic click on the card/backdrop (never menu items)
      // so the board Link doesn't navigate and the newly opened ContextMenu stays open cleanly.
      const swallowClick = (ev: MouseEvent) => {
        if ((ev.target as HTMLElement | null)?.closest('[role="menu"]')) return;
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener('click', swallowClick, { capture: true, once: true });
      window.setTimeout(() => {
        window.removeEventListener('click', swallowClick, { capture: true });
      }, 180);
    }
  };

  const handleTouchCancel = () => {
    clearLongPressTimer();
    longPressStartRef.current = null;
    longPressActiveRef.current = false;
  };

  const canDragBoard = isOwner && !board.isTrashed;

  const armClickSuppression = () => {
    suppressNextClickRef.current = true;
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 160);
  };

  // Desktop hold-to-lift (~210ms) & pointer drag-to-move into any folder:
  // - Quick click (< 210ms, < 8px move): opens the board normally with zero delay
  // - Hold (>= 210ms): card visibly lifts up ("พร้อมย้าย"), ready to drag calmly without accidentally opening
  // - Fast drag (>= 8px): transitions immediately into smooth floating drag
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDragBoard) return;
    if (e.pointerType === 'touch') return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;

    clearHoldDragSession(false);

    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let phase: 'pending' | 'ready' | 'dragging' = 'pending';

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (phase === 'pending' && dist >= 8) {
        if (holdDragTimerRef.current !== null) {
          window.clearTimeout(holdDragTimerRef.current);
          holdDragTimerRef.current = null;
        }
        phase = 'dragging';
        setDragPhase('dragging');
        beginBoardDragReady(board, ev.clientX, ev.clientY);
        updateBoardDragPointer(ev.clientX, ev.clientY);
      } else if (phase === 'ready' && dist >= 4) {
        phase = 'dragging';
        setDragPhase('dragging');
        updateBoardDragPointer(ev.clientX, ev.clientY);
      } else if (phase === 'dragging') {
        updateBoardDragPointer(ev.clientX, ev.clientY);
      }
    };

    const endSession = (commit: boolean) => {
      const endedPhase = phase;
      phase = 'pending';
      clearHoldDragSession(false);
      if (endedPhase === 'ready' || endedPhase === 'dragging') {
        armClickSuppression();
        finishBoardDrag(commit && endedPhase === 'dragging');
      }
      setDragPhase('idle');
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endSession(true);
    };

    const onCancel = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      endSession(false);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') endSession(false);
    };

    const onBlur = () => endSession(false);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlur);

    pointerCleanupRef.current = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlur);
    };

    holdDragTimerRef.current = window.setTimeout(() => {
      holdDragTimerRef.current = null;
      if (phase !== 'pending') return;
      phase = 'ready';
      setDragPhase('ready');
      beginBoardDragReady(board, startX, startY);
    }, 210);
  };

  const preview = (
    <div className="relative h-28 flex items-center justify-center bg-elevated/70 overflow-hidden">
      <BoardBackgroundLayer
        pattern={resolvedBg.pattern}
        opacity={showCustomCover ? Math.max(45, resolvedBg.opacity) : Math.min(100, Math.round(resolvedBg.opacity * 1.4))}
        imageUrl={resolvedBg.imageUrl}
        tint={resolvedBg.tint}
        tintIntensity={resolvedBg.tintIntensity}
        positioning="absolute"
      />
      {!showCustomCover && (
        <div className="relative z-10">
          <LayoutPreview layout={board.layout} />
        </div>
      )}
      {dragPhase === 'ready' && (
        <span className="pointer-events-none absolute top-2 left-2 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-neutral-900/90 dark:bg-white/95 text-white dark:text-neutral-900 text-[10.5px] font-semibold shadow-md animate-scale-in">
          <Move className="w-3 h-3 shrink-0" />
          <span>พร้อมย้าย</span>
        </span>
      )}
      <span
        title={
          board.privacy === 'public'
            ? 'สาธารณะ (ทุกคนในระบบเข้าถึงได้)'
            : board.privacy === 'link'
            ? 'เพื่อนกลุ่ม (เฉพาะผู้ที่เพิ่มชื่อเข้ากระดาน)'
            : 'ส่วนตัว (เฉพาะฉันเท่านั้น)'
        }
        className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface border border-line shadow-soft text-[10px] font-medium text-muted"
      >
        <PrivacyIcon className="w-3 h-3" />
        {board.privacy === 'public'
          ? 'สาธารณะ'
          : board.privacy === 'link'
          ? 'เพื่อนกลุ่ม'
          : 'ส่วนตัว'}
      </span>
    </div>
  );

  return (
    <div
      draggable={false}
      onPointerDown={handlePointerDown}
      onClickCapture={(e) => {
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onContextMenu={(e) => {
        if (!onMenu) return;
        e.preventDefault();
        if (Date.now() - longPressTriggeredAtRef.current < 800) return;
        onMenu(e.clientX, e.clientY, board);
      }}
      className={`group relative flex flex-col rounded-2xl card-3d overflow-hidden select-none touch-callout-none transition-[opacity,transform,box-shadow] duration-200 ${
        dragPhase === 'ready'
          ? 'board-card-pickup-ready'
          : dragPhase === 'dragging'
          ? 'opacity-45 scale-[0.98]'
          : ''
      }`}
    >
      {href ? (
        <Link
          to={href}
          aria-label={`Open board ${board.title}`}
          draggable={false}
          className="touch-callout-none"
        >
          {preview}
        </Link>
      ) : (
        preview
      )}

      {/* Favorite */}
      {!board.isTrashed && onToggleFavorite && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(board.id);
          }}
          aria-label={board.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={board.isFavorite}
          className="group/fav absolute top-3 right-2 w-8 h-8 rounded-full btn-3d btn-3d-light flex items-center justify-center"
        >
          <Star
            className={`w-4 h-4 transition-colors ${
              board.isFavorite
                ? 'fill-amber-400 text-amber-400 stroke-amber-400'
                : 'text-muted group-hover/fav:text-amber-400'
            }`}
          />
        </button>
      )}

      <div className="p-3.5 flex-1 flex flex-col">
        <div className="flex items-start gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-elevated/80 flex items-center justify-center shrink-0">
            <BoardIcon name={board.icon} className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            {href ? (
              <Link to={href} draggable={false} className="touch-callout-none">
                <h3 className="font-display font-bold text-sm text-ink truncate hover:underline transition-all">
                  {board.title}
                </h3>
              </Link>
            ) : (
              <h3 className="font-display font-bold text-sm text-ink truncate">{board.title}</h3>
            )}
            <p className="text-xs text-muted truncate mt-0.5">
              {board.description || 'ไม่มีคำอธิบาย'}
            </p>
          </div>
          {!board.isTrashed && onMenu && (
            <button
              aria-label="ตัวเลือกกระดาน"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                onMenu(r.left + r.width / 2, r.bottom + 4, board);
              }}
              className="p-1 -mr-1 rounded-md text-muted hover:text-ink hover:bg-elevated transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="mt-3 pt-3 border-t border-line/60 flex items-center justify-between gap-2 text-[11px] text-muted">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center -space-x-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openUserProfile({
                    userId: isMyBoard && profile ? profile.uid : board.ownerId,
                    displayName: resolvedOwnerName,
                    photoURL: resolvedOwnerPhoto,
                  });
                }}
                title={`ดูโปรไฟล์ของ ${resolvedOwnerName}`}
                className="rounded-full transition-transform hover:scale-110 active:scale-95 focus:outline-none"
              >
                <Avatar name={resolvedOwnerName} src={resolvedOwnerPhoto} size="xs" />
              </button>
              {extraMembers > 0 && (
                <span className="w-6 h-6 rounded-full bg-elevated border border-line text-[10px] font-semibold text-ink flex items-center justify-center ring-2 ring-surface">
                  +{extraMembers}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 shrink-0">
              <MessageSquare className="w-3 h-3" />
              {board.postCount || 0}
            </span>
          </div>

          {board.isTrashed ? (
            <div className="flex items-center gap-1">
              {onRestore && (
                <button
                  onClick={() => onRestore(board)}
                  title="กู้คืนกระดาน"
                  aria-label="กู้คืนกระดาน"
                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/10 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              {isOwner && onDeletePermanent && (
                <button
                  onClick={() => onDeletePermanent(board)}
                  title="ลบถาวร"
                  aria-label="Delete permanently"
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-end min-w-0">
              <span className="truncate">{formatRelativeTime(board.updatedAt)}</span>
              {isOwner && onTrash && (
                <span className="board-card-trash-slot">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onTrash(board);
                    }}
                    title="ย้ายไปถังขยะ"
                    aria-label="ย้ายไปถังขยะ"
                    className="p-1 rounded-md text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

