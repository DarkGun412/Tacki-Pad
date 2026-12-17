import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderInput, Move } from 'lucide-react';
import { Board } from '../../types';
import { BoardIcon } from '../ui/BoardIcon';

export const ROOT_DROP_FOLDER_TOKEN = '__root__';

export interface ActiveBoardDrag {
  board: Board;
  /** 'ready' = user held long enough and card lifted up ready to move; 'dragging' = actively moving toward a folder */
  phase: 'ready' | 'dragging';
  x: number;
  y: number;
  targetFolderId: string | null | undefined; // undefined = no target hovered; null = workspace root
  targetLabel: string | null;
  isSameFolder: boolean;
}

type Listener = (state: ActiveBoardDrag | null) => void;

const listeners = new Set<Listener>();
let currentDrag: ActiveBoardDrag | null = null;
let highlightedEl: HTMLElement | null = null;
let onDropHandler: ((boardId: string, targetFolderId: string | null) => void) | null = null;

function emit() {
  listeners.forEach((fn) => fn(currentDrag));
}

function setHighlightedElement(next: HTMLElement | null) {
  if (highlightedEl === next) return;
  if (highlightedEl) {
    highlightedEl.removeAttribute('data-board-drop-active');
  }
  highlightedEl = next;
  if (highlightedEl) {
    highlightedEl.setAttribute('data-board-drop-active', 'true');
  }
}

export function registerBoardDropHandler(
  handler: ((boardId: string, targetFolderId: string | null) => void) | null
) {
  onDropHandler = handler;
}

export function subscribeBoardDrag(listener: Listener): () => void {
  listeners.add(listener);
  listener(currentDrag);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveBoardDrag(): ActiveBoardDrag | null {
  return currentDrag;
}

function resolveDropTargetAt(
  clientX: number,
  clientY: number,
  board: Board
): {
  el: HTMLElement | null;
  folderId: string | null | undefined;
  label: string | null;
  isSameFolder: boolean;
} {
  if (typeof document === 'undefined') {
    return { el: null, folderId: undefined, label: null, isSameFolder: false };
  }
  const hit = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
  const targetEl = hit?.closest<HTMLElement>('[data-board-drop-folder]') ?? null;
  if (!targetEl) {
    return { el: null, folderId: undefined, label: null, isSameFolder: false };
  }
  const rawId = targetEl.getAttribute('data-board-drop-folder');
  if (!rawId) {
    return { el: null, folderId: undefined, label: null, isSameFolder: false };
  }
  const folderId = rawId === ROOT_DROP_FOLDER_TOKEN ? null : rawId;
  const label = targetEl.getAttribute('data-board-drop-label') || 'โฟลเดอร์';
  const isSameFolder = (board.folderId ?? null) === folderId;
  return { el: targetEl, folderId, label, isSameFolder };
}

export function beginBoardDragReady(board: Board, x: number, y: number) {
  currentDrag = {
    board,
    phase: 'ready',
    x,
    y,
    targetFolderId: undefined,
    targetLabel: null,
    isSameFolder: false,
  };
  document.body.classList.add('board-dragging-cursor');
  emit();
}

export function updateBoardDragPointer(x: number, y: number) {
  if (!currentDrag) return;
  const target = resolveDropTargetAt(x, y, currentDrag.board);
  setHighlightedElement(target.el && !target.isSameFolder ? target.el : null);
  currentDrag = {
    ...currentDrag,
    phase: 'dragging',
    x,
    y,
    targetFolderId: target.folderId,
    targetLabel: target.label,
    isSameFolder: target.isSameFolder,
  };
  emit();
}

export function finishBoardDrag(commit: boolean) {
  const drag = currentDrag;
  setHighlightedElement(null);
  document.body.classList.remove('board-dragging-cursor');
  currentDrag = null;
  emit();

  if (
    commit &&
    drag &&
    drag.phase === 'dragging' &&
    drag.targetFolderId !== undefined &&
    !drag.isSameFolder &&
    onDropHandler
  ) {
    onDropHandler(drag.board.id, drag.targetFolderId);
  }
}

/**
 * Renders the floating 60fps board drag ghost + live drop-destination pill
 * while a user holds and drags a board card into a folder.
 */
export const BoardDragOverlay: React.FC<{
  onDropBoard: (boardId: string, targetFolderId: string | null) => void;
}> = ({ onDropBoard }) => {
  const [drag, setDrag] = useState<ActiveBoardDrag | null>(currentDrag);

  useEffect(() => {
    registerBoardDropHandler(onDropBoard);
    return () => registerBoardDropHandler(null);
  }, [onDropBoard]);

  useEffect(() => subscribeBoardDrag(setDrag), []);

  // Gentle vertical edge auto-scroll on the dashboard main scroller while actively dragging
  useEffect(() => {
    if (!drag || drag.phase !== 'dragging') return;
    let rafId = 0;
    const tick = () => {
      const active = currentDrag;
      if (!active || active.phase !== 'dragging') return;
      const vh = window.innerHeight;
      let delta = 0;
      if (active.y < 92) {
        delta = -Math.max(4, Math.round(((92 - active.y) / 92) * 14));
      } else if (active.y > vh - 76) {
        delta = Math.max(4, Math.round(((active.y - (vh - 76)) / 76) * 14));
      }
      if (delta !== 0) {
        const scroller = document.querySelector<HTMLElement>('[data-dashboard-scroller="true"]');
        if (scroller) scroller.scrollTop += delta;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [drag?.phase]);

  if (!drag || drag.phase !== 'dragging' || typeof document === 'undefined') {
    return null;
  }

  const hasValidTarget = drag.targetFolderId !== undefined && !drag.isSameFolder;

  return createPortal(
    <div
      aria-hidden="true"
      style={{
        transform: `translate3d(${drag.x + 14}px, ${drag.y + 14}px, 0)`,
      }}
      className="fixed top-0 left-0 z-[130] pointer-events-none select-none will-change-transform"
    >
      <div
        className={`w-[236px] rounded-2xl surface-3d px-3 py-2.5 flex items-center gap-2.5 transition-all duration-150 ${
          hasValidTarget
            ? 'ring-2 ring-neutral-900 dark:ring-white scale-[1.03]'
            : 'rotate-[-1.2deg]'
        }`}
      >
        <span className="w-8 h-8 rounded-xl bg-elevated flex items-center justify-center shrink-0">
          <BoardIcon name={drag.board.icon} className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-display font-bold text-ink truncate">
            {drag.board.title}
          </p>
          <p
            className={`mt-0.5 flex items-center gap-1 text-[11px] truncate ${
              hasValidTarget
                ? 'text-ink font-semibold'
                : 'text-muted'
            }`}
          >
            {hasValidTarget ? (
              <>
                <FolderInput className="w-3 h-3 shrink-0" />
                <span className="truncate">ย้ายไปที่ &ldquo;{drag.targetLabel}&rdquo;</span>
              </>
            ) : drag.isSameFolder && drag.targetLabel ? (
              <span className="truncate">อยู่ใน &ldquo;{drag.targetLabel}&rdquo; แล้ว</span>
            ) : (
              <>
                <Move className="w-3 h-3 shrink-0" />
                <span className="truncate">ลากไปวางบนโฟลเดอร์</span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
};
