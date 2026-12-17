import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getReactionDisplay } from '../../config/constants';

export type FbReactionKey =
  | 'like'
  | 'love'
  | 'care'
  | 'haha'
  | 'wow'
  | 'sad'
  | 'angry';

export interface FbReactionMeta {
  id: FbReactionKey;
  label: string;
  textClass: string;
  pillActiveClass: string;
}

export const FB_REACTIONS: FbReactionMeta[] = [
  {
    id: 'like',
    label: 'ถูกใจ',
    textClass: 'text-[#2078F4] dark:text-[#4599FF]',
    pillActiveClass:
      'bg-[#2078F4]/12 text-[#2078F4] ring-1 ring-inset ring-[#2078F4]/35 dark:bg-[#2078F4]/20 dark:text-[#5CA7FF] dark:ring-[#4599FF]/40',
  },
  {
    id: 'love',
    label: 'รักเลย',
    textClass: 'text-[#F33E58] dark:text-[#FF5C74]',
    pillActiveClass:
      'bg-[#F33E58]/12 text-[#F33E58] ring-1 ring-inset ring-[#F33E58]/35 dark:bg-[#F33E58]/20 dark:text-[#FF6B81] dark:ring-[#FF5C74]/40',
  },
  {
    id: 'care',
    label: 'ห่วงใย',
    textClass: 'text-[#D98200] dark:text-[#F7B125]',
    pillActiveClass:
      'bg-[#F7B125]/15 text-[#B86B00] ring-1 ring-inset ring-[#F7B125]/45 dark:bg-[#F7B125]/20 dark:text-[#FFD166] dark:ring-[#F7B125]/45',
  },
  {
    id: 'haha',
    label: 'ฮ่าๆ',
    textClass: 'text-[#D98200] dark:text-[#F7B125]',
    pillActiveClass:
      'bg-[#F7B125]/15 text-[#B86B00] ring-1 ring-inset ring-[#F7B125]/45 dark:bg-[#F7B125]/20 dark:text-[#FFD166] dark:ring-[#F7B125]/45',
  },
  {
    id: 'wow',
    label: 'ว้าว',
    textClass: 'text-[#D98200] dark:text-[#F7B125]',
    pillActiveClass:
      'bg-[#F7B125]/15 text-[#B86B00] ring-1 ring-inset ring-[#F7B125]/45 dark:bg-[#F7B125]/20 dark:text-[#FFD166] dark:ring-[#F7B125]/45',
  },
  {
    id: 'sad',
    label: 'เศร้า',
    textClass: 'text-[#D98200] dark:text-[#F7B125]',
    pillActiveClass:
      'bg-[#F7B125]/15 text-[#B86B00] ring-1 ring-inset ring-[#F7B125]/45 dark:bg-[#F7B125]/20 dark:text-[#FFD166] dark:ring-[#F7B125]/45',
  },
  {
    id: 'angry',
    label: 'โกรธ',
    textClass: 'text-[#E9710F] dark:text-[#FF8524]',
    pillActiveClass:
      'bg-[#E9710F]/14 text-[#C95900] ring-1 ring-inset ring-[#E9710F]/40 dark:bg-[#E9710F]/22 dark:text-[#FF9848] dark:ring-[#FF8524]/45',
  },
];

export const FB_REACTION_MAP = new Map<string, FbReactionMeta>(
  FB_REACTIONS.map((r) => [r.id, r])
);

/** Maps raw emoji or legacy reaction keys to canonical Facebook reaction keys */
export function resolveFbIconKey(raw: string): string {
  const t = raw.trim();
  if (FB_REACTION_MAP.has(t)) return t;
  if (t === '👍' || t === '👍🏻') return 'like';
  if (
    t === '❤️' ||
    t === '❤' ||
    t === '🖤' ||
    t === '💖' ||
    t === '💗' ||
    t === '💕' ||
    t === '💘' ||
    t === '💝'
  ) {
    return 'love';
  }
  if (t === '🥰' || t === '🤗' || t === '🫶') return 'care';
  if (t === '😆' || t === '😂' || t === '🤣' || t === '😄') return 'haha';
  if (t === '😮' || t === '😲' || t === '🤯') return 'wow';
  if (t === '😢' || t === '😭' || t === '🥺') return 'sad';
  if (t === '😡' || t === '😠' || t === '🤬') return 'angry';
  if (t === '🔥') return 'fire';
  if (t === '💡') return 'idea';
  if (t === '👏') return 'clap';
  return t;
}

export function getFbReactionMeta(type: string): {
  id: string;
  label: string;
  textClass: string;
  pillActiveClass: string;
  isFb: boolean;
} {
  const resolved = resolveFbIconKey(type);
  const fb = FB_REACTION_MAP.get(resolved);
  if (fb) {
    return { ...fb, id: type as FbReactionKey, isFb: true };
  }
  const fallback = getReactionDisplay(type);
  return {
    id: type,
    label: fallback.label,
    textClass: 'text-ink',
    pillActiveClass:
      'bg-neutral-900/[0.09] text-neutral-900 ring-1 ring-inset ring-neutral-900/35 dark:bg-[#323232] dark:text-white dark:ring-white/35',
    isFb: false,
  };
}

/** Glossy 3D circular SVG reaction badge matching Facebook's 7 reaction icons */
export const FbReactionIcon: React.FC<{
  type: string;
  className?: string;
}> = ({ type, className = 'w-5 h-5' }) => {
  const uid = useId();
  const resolved = resolveFbIconKey(type);
  const gradId = `fbr-${resolved}-${uid}`;

  switch (resolved) {
    case 'like':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3998FF" />
              <stop offset="100%" stopColor="#1877F2" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            fill="#FFFFFF"
            d="M11.6 16.3h-2.1c-.7 0-1.3.6-1.3 1.3v8c0 .7.6 1.3 1.3 1.3h2.1c.7 0 1.3-.6 1.3-1.3v-8c0-.7-.6-1.3-1.3-1.3zm14.9 1.6c0-1.2-1-2.2-2.2-2.2h-4.6c.4-1.3.7-2.8.5-4-.2-1.4-1.3-2.3-2.4-2.3-.7 0-1.3.4-1.5 1.1l-.9 2.7c-.5 1.4-1.5 2.6-2.2 3.3v8.8c.8.4 2.1.8 3.6.8h5.8c1.1 0 2-.8 2.2-1.9l1.1-4.8c.4-.4.6-.9.6-1.5z"
          />
        </svg>
      );
    case 'love':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF6680" />
              <stop offset="100%" stopColor="#E61E3E" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            fill="#FFFFFF"
            d="M23.2 10.6c-2.1 0-4 1.1-5.2 2.8-1.2-1.7-3.1-2.8-5.2-2.8-3.5 0-6.2 2.8-6.2 6.3 0 5.5 11.4 11.9 11.4 11.9s11.4-6.4 11.4-11.9c0-3.5-2.7-6.3-6.2-6.3z"
          />
        </svg>
      );
    case 'care':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={gradId} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFEA85" />
              <stop offset="70%" stopColor="#F7B125" />
              <stop offset="100%" stopColor="#E38C00" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            d="M10.2 13.8c1-1.2 2.8-1.2 3.8 0M22 13.8c1-1.2 2.8-1.2 3.8 0"
            stroke="#4A2C00"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M15.4 16.5c1.5 1 3.7 1 5.2 0"
            stroke="#4A2C00"
            strokeWidth="1.9"
            strokeLinecap="round"
            fill="none"
          />
          <path
            fill="#F33E58"
            d="M21.4 18.8c-1.3 0-2.5.7-3.2 1.8-.7-1.1-1.9-1.8-3.2-1.8-2.2 0-3.9 1.7-3.9 3.9 0 3.5 7.1 7.5 7.1 7.5s7.1-4 7.1-7.5c0-2.2-1.7-3.9-3.9-3.9z"
          />
          <path
            d="M7.5 21.5c2 2.5 5 3.4 7.2 2.8M28.5 21.5c-2 2.5-5 3.4-7.2 2.8"
            stroke="#F7B125"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case 'haha':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={gradId} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFEA85" />
              <stop offset="70%" stopColor="#F7B125" />
              <stop offset="100%" stopColor="#E38C00" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            d="M9.8 12.2l4.2 2-4.2 2M26.2 12.2l-4.2 2 4.2 2"
            stroke="#4A2C00"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M9.5 19.5h17c0 5.5-3.8 9.5-8.5 9.5s-8.5-4-8.5-9.5z"
            fill="#4A2C00"
          />
          <path
            d="M13 26.2c1.3-1.4 3-2.2 5-2.2s3.7.8 5 2.2c-1.4 1.7-3.1 2.8-5 2.8s-3.6-1.1-5-2.8z"
            fill="#F35369"
          />
        </svg>
      );
    case 'wow':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={gradId} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFEA85" />
              <stop offset="70%" stopColor="#F7B125" />
              <stop offset="100%" stopColor="#E38C00" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            d="M9.8 10.2c1.2-1.2 3-1.2 4.2 0M22 10.2c1.2-1.2 3-1.2 4.2 0"
            stroke="#4A2C00"
            strokeWidth="1.9"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="12.2" cy="14.8" rx="2.1" ry="2.7" fill="#4A2C00" />
          <ellipse cx="23.8" cy="14.8" rx="2.1" ry="2.7" fill="#4A2C00" />
          <ellipse cx="18" cy="23.8" rx="3.9" ry="5.2" fill="#4A2C00" />
        </svg>
      );
    case 'sad':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <radialGradient id={gradId} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FFEA85" />
              <stop offset="70%" stopColor="#F7B125" />
              <stop offset="100%" stopColor="#E38C00" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            d="M9.5 13.2c1.3-.9 2.9-1.1 4.5-.5M26.5 13.2c-1.3-.9-2.9-1.1-4.5-.5"
            stroke="#4A2C00"
            strokeWidth="1.9"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="12.4" cy="16.8" r="2.1" fill="#4A2C00" />
          <circle cx="23.6" cy="16.8" r="2.1" fill="#4A1A00" />
          <path
            d="M13.5 25.2c1.3-2 3-3 4.5-3s3.2 1 4.5 3"
            stroke="#4A2C00"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
          <path
            fill="#3998FF"
            d="M26.2 19.5c0 0-2.4 2.9-2.4 4.5 0 1.3 1.1 2.4 2.4 2.4s2.4-1.1 2.4-2.4c0-1.6-2.4-4.5-2.4-4.5z"
          />
        </svg>
      );
    case 'angry':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E8493A" />
              <stop offset="55%" stopColor="#F38028" />
              <stop offset="100%" stopColor="#F7B125" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            d="M9.2 13.2l5.8 2.4M26.8 13.2L21 15.6"
            stroke="#4A1A00"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <circle cx="12.6" cy="17.6" r="2.1" fill="#4A1A00" />
          <circle cx="23.4" cy="17.6" r="2.1" fill="#4A1A00" />
          <path
            d="M13.5 25.2c1.4-1.6 3.1-2.2 4.5-2.2s3.1.6 4.5 2.2"
            stroke="#4A1A00"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case 'fire':
      return (
        <svg viewBox="0 0 36 36" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF922B" />
              <stop offset="100%" stopColor="#E84118" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="18" r="18" fill={`url(#${gradId})`} />
          <path
            fill="#FFE066"
            d="M19.2 7.5c.4 3.4-1.8 5.4-3.3 7.3-1.7 2.1-2.4 4.1-2.4 6.2 0 3.9 2.9 7 6.8 7 3.8 0 6.7-3 6.7-6.9 0-3.3-1.8-6.3-4.6-8.3-.2 1.7-1.1 2.7-2.2 3.1.5-2.6.6-5.6-1-8.4z"
          />
          <path
            fill="#FFFFFF"
            d="M18.3 17.5c.2 1.6-.7 2.7-1.4 3.7-.7 1-1 1.9-1 2.9 0 1.9 1.4 3.4 3.2 3.4s3.2-1.5 3.2-3.4c0-2-1.5-4.3-4-6.6z"
          />
        </svg>
      );
    default: {
      // Fallback for any legacy post reaction keys (e.g. 'fire', 'idea', 'clap')
      const fallback = getReactionDisplay(type);
      return (
        <span
          className={`inline-flex items-center justify-center rounded-full bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-white text-xs leading-none shrink-0 ${className}`}
        >
          {fallback.emoji}
        </span>
      );
    }
  }
};

export interface FbReactionTriggerProps {
  ref: React.RefObject<HTMLButtonElement | null>;
  open: boolean;
  activeMeta?: FbReactionMeta;
  onPointerEnter: (e: React.PointerEvent) => void;
  onPointerLeave: (e: React.PointerEvent) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchMove: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
  onTouchCancel: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onClick: (e: React.MouseEvent) => void;
  /** Convenience event handlers object to spread directly onto a trigger button */
  triggerHandlers: {
    'data-fb-reaction-trigger': 'true';
    onPointerEnter: (e: React.PointerEvent) => void;
    onPointerLeave: (e: React.PointerEvent) => void;
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: (e: React.TouchEvent) => void;
    onTouchCancel: () => void;
    onContextMenu: (e: React.MouseEvent) => void;
    onClick: (e: React.MouseEvent) => void;
  };
}

/**
 * Floating Facebook 7-Reaction Pill Dock Trigger.
 * - Desktop: Hovering with mouse opens the 7-reaction dock ([👍 ❤️ 🥰 😆 😮 😢 😡]).
 * - Mobile / Touch: Pressing & holding (~320ms) opens the dock; users can either slide
 *   their finger across the emojis and release to pick one, or lift and tap an emoji!
 */
export const FbReactionDockTrigger: React.FC<{
  activeType?: string | null;
  onSelect: (type: FbReactionKey) => void;
  /** Render a custom trigger button, or omit to use the standard comment 'ถูกใจ' trigger */
  renderTrigger?: (props: FbReactionTriggerProps) => React.ReactNode;
}> = ({ activeType, onSelect, renderTrigger }) => {
  const [open, setOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<FbReactionKey | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  const btnRef = useRef<HTMLButtonElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const touchHoverIdRef = useRef<FbReactionKey | null>(null);
  const suppressClickUntilRef = useRef(0);

  const clearTimers = () => {
    if (openTimerRef.current) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      clearTimers();
      clearLongPressTimer();
    },
    []
  );

  useLayoutEffect(() => {
    if (!open) {
      setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      setHoveredId(null);
      touchHoverIdRef.current = null;
      return;
    }
    const updatePos = () => {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const dockW = dockRef.current?.offsetWidth || 286;
      const dockH = dockRef.current?.offsetHeight || 48;
      const vw = window.innerWidth;
      const pad = 8;
      const idealLeft = rect.left + rect.width / 2 - dockW / 2;
      const left = Math.max(pad, Math.min(idealLeft, vw - dockW - pad));
      const top =
        rect.top > dockH + 16
          ? Math.max(pad, rect.top - dockH - 10)
          : Math.min(window.innerHeight - dockH - pad, rect.bottom + 10);
      setCoords({ top, left, ready: true });
    };
    updatePos();
    const raf = requestAnimationFrame(updatePos);
    const onOutsideDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (t && (btnRef.current?.contains(t) || dockRef.current?.contains(t))) return;
      setOpen(false);
    };
    const onScroll = () => {
      if (longPressTriggeredRef.current) return;
      updatePos();
    };
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('mousedown', onOutsideDown, true);
    document.addEventListener('touchstart', onOutsideDown, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('mousedown', onOutsideDown, true);
      document.removeEventListener('touchstart', onOutsideDown, true);
    };
  }, [open]);

  const scheduleOpen = () => {
    clearTimers();
    openTimerRef.current = window.setTimeout(() => setOpen(true), 110);
  };

  const scheduleClose = () => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 240);
  };

  const handlePointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    scheduleOpen();
  };

  const handlePointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    scheduleClose();
  };

  const hitTestDockReaction = (clientX: number, clientY: number): FbReactionKey | null => {
    const dock = dockRef.current;
    if (!dock) return null;
    const dockRect = dock.getBoundingClientRect();
    // Allow generous vertical zone around the dock so sliding thumb feels natural
    if (
      clientX < dockRect.left - 18 ||
      clientX > dockRect.right + 18 ||
      clientY < dockRect.top - 48 ||
      clientY > dockRect.bottom + 48
    ) {
      return null;
    }
    const buttons = dock.querySelectorAll<HTMLButtonElement>('[data-fb-reaction-id]');
    let closest: FbReactionKey | null = null;
    let bestDist = Infinity;
    buttons.forEach((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const dist = Math.abs(clientX - cx);
      if (dist < r.width * 0.72 && dist < bestDist) {
        bestDist = dist;
        closest = el.dataset.fbReactionId as FbReactionKey;
      }
    });
    return closest;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTriggeredRef.current = false;
    touchHoverIdRef.current = null;
    clearTimers();
    clearLongPressTimer();

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      suppressClickUntilRef.current = Date.now() + 600;
      setOpen(true);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(12);
        } catch {
          // ignore vibrate restrictions
        }
      }
    }, 320);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];

    if (longPressTriggeredRef.current) {
      e.stopPropagation();
      const hit = hitTestDockReaction(touch.clientX, touch.clientY);
      if (hit !== touchHoverIdRef.current) {
        touchHoverIdRef.current = hit;
        setHoveredId(hit);
      }
      return;
    }

    const start = touchStartPosRef.current;
    if (start) {
      const dx = Math.abs(touch.clientX - start.x);
      const dy = Math.abs(touch.clientY - start.y);
      if (dx > 12 || dy > 12) {
        clearLongPressTimer();
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    clearLongPressTimer();
    touchStartPosRef.current = null;

    if (longPressTriggeredRef.current) {
      e.stopPropagation();
      suppressClickUntilRef.current = Date.now() + 450;
      const picked = touchHoverIdRef.current;
      longPressTriggeredRef.current = false;
      touchHoverIdRef.current = null;
      if (picked) {
        setHoveredId(null);
        setOpen(false);
        onSelect(picked);
      }
    }
  };

  const handleTouchCancel = () => {
    clearLongPressTimer();
    touchStartPosRef.current = null;
    longPressTriggeredRef.current = false;
    touchHoverIdRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (
      longPressTriggeredRef.current ||
      longPressTimerRef.current !== null ||
      Date.now() < suppressClickUntilRef.current
    ) {
      e.preventDefault();
    }
  };

  const activeMeta = activeType ? FB_REACTION_MAP.get(activeType) : undefined;

  const handleTriggerClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (Date.now() < suppressClickUntilRef.current) {
      e.preventDefault();
      return;
    }
    clearTimers();
    clearLongPressTimer();
    setOpen(false);
    onSelect((activeMeta?.id || 'like') as FbReactionKey);
  };

  const triggerHandlers = {
    'data-fb-reaction-trigger': 'true' as const,
    onPointerEnter: handlePointerEnter,
    onPointerLeave: handlePointerLeave,
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
    onTouchCancel: handleTouchCancel,
    onContextMenu: handleContextMenu,
    onClick: handleTriggerClick,
  };

  return (
    <>
      {renderTrigger ? (
        renderTrigger({
          ref: btnRef,
          open,
          activeMeta,
          ...triggerHandlers,
          triggerHandlers,
        })
      ) : (
        <button
          ref={btnRef}
          type="button"
          {...triggerHandlers}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold select-none touch-manipulation transition-colors ${
            activeMeta
              ? activeMeta.textClass
              : 'text-muted hover:text-ink font-medium'
          }`}
        >
          {activeMeta && <FbReactionIcon type={activeMeta.id} className="w-3.5 h-3.5" />}
          <span>{activeMeta ? activeMeta.label : 'ถูกใจ'}</span>
        </button>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dockRef}
            onClick={(e) => e.stopPropagation()}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') clearTimers();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') scheduleClose();
            }}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              opacity: coords.ready ? 1 : 0,
            }}
            className="z-[110] max-w-[calc(100vw-16px)] rounded-full bg-white/95 dark:bg-[#242526]/95 backdrop-blur-md border border-black/[0.08] dark:border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.14),0_2px_6px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.48)] px-2 sm:px-2.5 py-1.5 flex items-center gap-1 sm:gap-1.5 animate-scale-in select-none"
          >
            {FB_REACTIONS.map((item) => {
              const isSelected = activeType === item.id;
              const isHovered = hoveredId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-fb-reaction-id={item.id}
                  aria-label={item.label}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setHoveredId(item.id);
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') setHoveredId(null);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    clearTimers();
                    setOpen(false);
                    onSelect(item.id);
                  }}
                  className={`relative group/fbr w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-transform duration-150 ease-out active:scale-95 ${
                    isHovered
                      ? 'scale-[1.32] -translate-y-2'
                      : 'hover:scale-[1.3] hover:-translate-y-1.5'
                  }`}
                >
                  {isHovered && (
                    <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-neutral-900/90 dark:bg-black/85 text-white text-[10px] font-semibold whitespace-nowrap shadow-md">
                      {item.label}
                    </span>
                  )}
                  <FbReactionIcon type={item.id} className="w-7 h-7 sm:w-8 sm:h-8 drop-shadow-sm" />
                  {isSelected && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-neutral-900 dark:bg-white" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};

export interface ReactorInfo {
  userId: string;
  userName?: string;
  type?: string;
}

/**
 * Floating tooltip showing the names of users who reacted when hovering over a reaction count pill.
 * Uses createPortal + smart viewport clamping so it never clips inside scroll containers or modals.
 */
export const ReactionUsersTooltip: React.FC<{
  reactors: ReactorInfo[];
  headerType?: string;
  headerLabel?: string;
  showIconPerUser?: boolean;
  children: React.ReactNode;
}> = ({
  reactors,
  headerType,
  headerLabel,
  showIconPerUser = false,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
    ready: boolean;
  }>({ top: 0, left: 0, openUp: true, arrowLeft: 60, ready: false });

  const triggerRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos((p) => (p.ready ? { ...p, ready: false } : p));
      return;
    }
    const update = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const pw = panelRef.current?.offsetWidth || 140;
      const ph = panelRef.current?.offsetHeight || 56;
      const vw = window.innerWidth;
      const pad = 10;

      const centerX = rect.left + rect.width / 2;
      const left = Math.max(pad, Math.min(centerX - pw / 2, vw - pw - pad));
      const openUp = rect.top > ph + 16;
      const top = openUp
        ? Math.max(pad, rect.top - ph - 9)
        : Math.min(window.innerHeight - ph - pad, rect.bottom + 9);
      const arrowLeft = Math.max(16, Math.min(pw - 16, centerX - left));

      setPos({ top, left, openUp, arrowLeft, ready: true });
    };

    update();
    const raf = requestAnimationFrame(update);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open, reactors.length]);

  const uniqueReactors = (() => {
    const seen = new Set<string>();
    const list: Array<{ key: string; name: string; type?: string }> = [];
    for (const r of reactors) {
      const dedupeKey = showIconPerUser ? `${r.userId}:${r.type || ''}` : r.userId;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      list.push({
        key: dedupeKey,
        name: r.userName?.trim() || 'สมาชิกในกระดาน',
        type: r.type,
      });
    }
    return list;
  })();

  const MAX_SHOW = 12;
  const visible = uniqueReactors.slice(0, MAX_SHOW);
  const extraCount = Math.max(0, uniqueReactors.length - MAX_SHOW);

  return (
    <span
      ref={triggerRef}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;
        setOpen(true);
      }}
      onPointerLeave={() => setOpen(false)}
      onPointerDown={() => setOpen(false)}
      onBlur={() => setOpen(false)}
      className="inline-flex items-center"
    >
      {children}

      {open &&
        (visible.length > 0 || headerLabel) &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              opacity: pos.ready ? 1 : 0,
            }}
            className="hidden md:block pointer-events-none z-[130] min-w-[112px] max-w-[230px] rounded-xl menu-3d px-3 py-2 text-ink"
          >
            <span
              aria-hidden="true"
              style={{ left: pos.arrowLeft - 5.5 }}
              className={`menu-caret ${pos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'}`}
            />

            {headerLabel && (
              <div className="flex items-center gap-1.5 pb-1 mb-1 border-b border-line/60">
                {headerType && <FbReactionIcon type={headerType} className="w-3.5 h-3.5" />}
                <span className="text-[11px] font-bold text-ink leading-tight truncate">
                  {headerLabel}
                </span>
              </div>
            )}

            {visible.length > 0 ? (
              <ul className="space-y-1">
                {visible.map((u) => (
                  <li
                    key={u.key}
                    className="flex items-center gap-1.5 text-xs font-medium text-ink/90 leading-snug"
                  >
                    {showIconPerUser && u.type && (
                      <FbReactionIcon type={u.type} className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">{u.name}</span>
                  </li>
                ))}
                {extraCount > 0 && (
                  <li className="text-[11px] text-muted pt-0.5">
                    และอีก {extraCount} คน
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-[11px] text-muted">ยังไม่มีรายชื่อผู้กด</p>
            )}
          </div>,
          document.body
        )}
    </span>
  );
};
