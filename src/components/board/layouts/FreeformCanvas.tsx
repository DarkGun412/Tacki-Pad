import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Post, PostReaction, ReactionType } from '../../../types';
import { PostCard } from '../PostCard';
import { useAuth } from '../../../contexts/AuthContext';
import { canManagePost } from '../../../services/authService';

interface FreeformCanvasProps {
  posts: Post[];
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
  onMovePost: (
    postId: string,
    position: { x: number; y: number },
    options?: { live?: boolean }
  ) => void;
  hasCustomBackground?: boolean;
}

const CANVAS_PADDING = 14;
const DEFAULT_CARD_W = 320;
const DEFAULT_CARD_H = 180;
const DRAG_THRESHOLD = 4;
/** Live Firestore broadcast interval during drag (ms) so classmates see cards move in real time */
const LIVE_SYNC_INTERVAL_MS = 110;
const LIVE_SYNC_MIN_DELTA_PX = 4;

export const FreeformCanvas: React.FC<FreeformCanvasProps> = ({
  posts,
  reactions,
  currentUserId,
  canEdit,
  onEdit,
  onDelete,
  onColorChange,
  onToggleReaction,
  onOpenDetail,
  onMovePost,
  hasCustomBackground = false,
}) => {
  const { profile, firebaseUser } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [cardSizes, setCardSizes] = useState<Record<string, { width: number; height: number }>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [tempPositions, setTempPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});

  const didMove = useRef(false);
  const onMovePostRef = useRef(onMovePost);
  onMovePostRef.current = onMovePost;

  const activeDragRef = useRef<{
    postId: string;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    cardW: number;
    cardH: number;
    latestPos: { x: number; y: number };
    lastSyncedPos: { x: number; y: number };
    lastSyncAt: number;
    pendingTimer: number | null;
    dragging: boolean;
  } | null>(null);

  // Track exact live dimensions of the Freeform Canvas box so cards stay strictly inside
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextW = el.clientWidth;
      const nextH = el.clientHeight;
      setCanvasSize((prev) =>
        prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
      );
    };

    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Measure rendered card widths/heights whenever posts change so bottom/right clamping is pixel-accurate
  useLayoutEffect(() => {
    const next: Record<string, { width: number; height: number }> = {};
    let changed = false;
    cardRefs.current.forEach((node, id) => {
      const w = node.offsetWidth || DEFAULT_CARD_W;
      const h = node.offsetHeight || DEFAULT_CARD_H;
      next[id] = { width: w, height: h };
      if (!cardSizes[id] || cardSizes[id].width !== w || cardSizes[id].height !== h) {
        changed = true;
      }
    });
    if (changed || Object.keys(next).length !== Object.keys(cardSizes).length) {
      setCardSizes(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posts, canvasSize.width, canvasSize.height]);

  const clampPosition = useCallback(
    (
      rawX: number,
      rawY: number,
      cardW = DEFAULT_CARD_W,
      cardH = DEFAULT_CARD_H
    ): { x: number; y: number } => {
      const container = containerRef.current;
      const cw = container?.clientWidth || canvasSize.width;
      const ch = container?.clientHeight || canvasSize.height;
      const maxX = cw > 0 ? Math.max(CANVAS_PADDING, cw - cardW - CANVAS_PADDING) : rawX;
      const maxY = ch > 0 ? Math.max(CANVAS_PADDING, ch - cardH - CANVAS_PADDING) : rawY;
      return {
        x: Math.round(Math.max(CANVAS_PADDING, Math.min(rawX, maxX))),
        y: Math.round(Math.max(CANVAS_PADDING, Math.min(rawY, maxY))),
      };
    },
    [canvasSize.width, canvasSize.height]
  );

  // Clear local optimistic position once Firestore echoes back the updated coordinate,
  // so subsequent remote moves by other classmates are ALWAYS reflected live!
  useEffect(() => {
    setTempPositions((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const id of keys) {
        if (id === draggingId) continue;
        const post = posts.find((p) => p.id === id);
        if (
          !post ||
          (post.position &&
            Math.abs(post.position.x - prev[id].x) <= 2 &&
            Math.abs(post.position.y - prev[id].y) <= 2)
        ) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [posts, draggingId]);

  useEffect(() => {
    const flushLivePosition = (
      drag: NonNullable<typeof activeDragRef.current>,
      force = false
    ) => {
      const movedEnough =
        Math.abs(drag.latestPos.x - drag.lastSyncedPos.x) >= LIVE_SYNC_MIN_DELTA_PX ||
        Math.abs(drag.latestPos.y - drag.lastSyncedPos.y) >= LIVE_SYNC_MIN_DELTA_PX;
      if (!force && !movedEnough) return;
      drag.lastSyncedPos = { ...drag.latestPos };
      drag.lastSyncAt = Date.now();
      onMovePostRef.current(drag.postId, drag.latestPos, { live: !force });
    };

    const handleWindowPointerMove = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag) return;

      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;

      if (!drag.dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        drag.dragging = true;
        didMove.current = true;
        setDraggingId(drag.postId);
      }

      const nextPos = clampPosition(
        drag.startX + dx,
        drag.startY + dy,
        drag.cardW,
        drag.cardH
      );
      drag.latestPos = nextPos;
      setTempPositions((prev) => ({
        ...prev,
        [drag.postId]: nextPos,
      }));

      // Throttled live sync to Firestore while dragging so every classmate watches it move live
      const elapsed = Date.now() - drag.lastSyncAt;
      if (elapsed >= LIVE_SYNC_INTERVAL_MS) {
        if (drag.pendingTimer !== null) {
          window.clearTimeout(drag.pendingTimer);
          drag.pendingTimer = null;
        }
        flushLivePosition(drag, false);
      } else if (drag.pendingTimer === null) {
        drag.pendingTimer = window.setTimeout(() => {
          const cur = activeDragRef.current;
          if (!cur || cur.postId !== drag.postId) return;
          cur.pendingTimer = null;
          flushLivePosition(cur, false);
        }, LIVE_SYNC_INTERVAL_MS - elapsed);
      }
    };

    const handleWindowPointerUp = () => {
      const drag = activeDragRef.current;
      if (!drag) return;
      if (drag.pendingTimer !== null) {
        window.clearTimeout(drag.pendingTimer);
        drag.pendingTimer = null;
      }
      activeDragRef.current = null;

      if (drag.dragging) {
        const finishedId = drag.postId;
        const finalPos = { ...drag.latestPos };
        setDraggingId(null);
        onMovePostRef.current(finishedId, finalPos, { live: false });

        window.setTimeout(() => {
          setTempPositions((prev) => {
            if (!prev[finishedId]) return prev;
            if (activeDragRef.current?.postId === finishedId) return prev;
            const next = { ...prev };
            delete next[finishedId];
            return next;
          });
        }, 650);

        window.setTimeout(() => {
          didMove.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
  }, [clampPosition]);

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    post: Post,
    currentPos: { x: number; y: number }
  ) => {
    if (!canEdit || !canManagePost(post, profile, currentUserId, firebaseUser?.email)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, iframe, video')) return;

    const cardEl = cardRefs.current.get(post.id);
    const cardW = cardEl?.offsetWidth || cardSizes[post.id]?.width || DEFAULT_CARD_W;
    const cardH = cardEl?.offsetHeight || cardSizes[post.id]?.height || DEFAULT_CARD_H;

    didMove.current = false;
    activeDragRef.current = {
      postId: post.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: currentPos.x,
      startY: currentPos.y,
      cardW,
      cardH,
      latestPos: currentPos,
      lastSyncedPos: currentPos,
      lastSyncAt: 0,
      pendingTimer: null,
      dragging: false,
    };
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 min-h-0 w-full h-full rounded-2xl border-2 border-dashed border-neutral-400/80 dark:border-neutral-500/80 overflow-hidden ${
        hasCustomBackground ? 'bg-transparent' : 'bg-dot-grid'
      }`}
    >
      {posts.map((post, idx) => {
        const rawPos = tempPositions[post.id] || post.position || {
          x: 24 + (idx % 3) * 320,
          y: 24 + Math.floor(idx / 3) * 210,
        };
        const measured = cardSizes[post.id];
        const pos = clampPosition(
          rawPos.x,
          rawPos.y,
          measured?.width || DEFAULT_CARD_W,
          measured?.height || DEFAULT_CARD_H
        );
        const isDragging = draggingId === post.id;
        const canModifyThisPost =
          canEdit && canManagePost(post, profile, currentUserId, firebaseUser?.email);

        return (
          <div
            key={post.id}
            ref={(el) => {
              if (el) cardRefs.current.set(post.id, el);
              else cardRefs.current.delete(post.id);
            }}
            onPointerDown={(e) => handlePointerDown(e, post, pos)}
            onClick={(e) => {
              if (didMove.current) return;
              const target = e.target as HTMLElement;
              if (target.closest('button, a, input, textarea, iframe, video')) return;
              onOpenDetail(post);
            }}
            style={{
              transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
            }}
            className={`absolute top-0 left-0 w-72 sm:w-80 rounded-2xl touch-none select-none will-change-transform ${
              canModifyThisPost ? 'cursor-grab' : ''
            } ${
              isDragging
                ? 'z-30 cursor-grabbing dragging-card'
                : 'z-10 transition-transform duration-150 ease-out'
            }`}
          >
            <PostCard
              post={post}
              reactions={reactions}
              currentUserId={currentUserId}
              canEdit={canEdit}
              isDraggable={canModifyThisPost}
              onEdit={onEdit}
              onDelete={onDelete}
              onColorChange={onColorChange}
              onToggleReaction={onToggleReaction}
              onOpenDetail={(p) => {
                if (!didMove.current) onOpenDetail(p);
              }}
            />
          </div>
        );
      })}
    </div>
  );
};
