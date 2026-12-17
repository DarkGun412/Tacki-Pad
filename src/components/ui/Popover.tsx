import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

type PopoverSide = 'bottom' | 'top' | 'right' | 'left';

interface PopoverProps {
  /** Render the trigger. Call toggle() to open/close. */
  trigger: (state: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: 'left' | 'right';
  side?: PopoverSide;
  className?: string;
  panelClassName?: string;
}

const GAP = 10;
const VIEWPORT_PAD = 10;

export const Popover: React.FC<PopoverProps> = ({
  trigger,
  children,
  align = 'right',
  side = 'bottom',
  className = '',
  panelClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    effectiveSide: PopoverSide;
    arrowOffset: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    effectiveSide: side,
    arrowOffset: 18,
    ready: false,
  });

  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = () => setOpen(false);
  const toggle = () => setOpen((p) => !p);

  useLayoutEffect(() => {
    if (!open) {
      if (!mounted) {
        setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      }
      return;
    }

    const updatePos = () => {
      const triggerEl = triggerRef.current;
      const panelEl = panelRef.current;
      if (!triggerEl || !panelEl) return;

      const rect = triggerEl.getBoundingClientRect();
      const panelW = panelEl.offsetWidth || 200;
      const panelH = panelEl.offsetHeight || 160;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let effectiveSide: PopoverSide = side;
      if (side === 'bottom' && vh - rect.bottom - GAP < panelH && rect.top > panelH) {
        effectiveSide = 'top';
      } else if (side === 'top' && rect.top - GAP < panelH && vh - rect.bottom > panelH) {
        effectiveSide = 'bottom';
      } else if (side === 'right' && vw - rect.right - GAP < panelW && rect.left > panelW) {
        effectiveSide = 'left';
      } else if (side === 'left' && rect.left - GAP < panelW && vw - rect.right > panelW) {
        effectiveSide = 'right';
      }

      let top = 0;
      let left = 0;

      if (effectiveSide === 'bottom' || effectiveSide === 'top') {
        const idealLeft = align === 'right' ? rect.right - panelW : rect.left;
        left = Math.max(VIEWPORT_PAD, Math.min(idealLeft, vw - panelW - VIEWPORT_PAD));
        top =
          effectiveSide === 'top'
            ? Math.max(VIEWPORT_PAD, rect.top - panelH - GAP)
            : Math.min(vh - panelH - VIEWPORT_PAD, rect.bottom + GAP);
      } else {
        const idealTop = align === 'left' ? rect.top : rect.bottom - panelH;
        top = Math.max(VIEWPORT_PAD, Math.min(idealTop, vh - panelH - VIEWPORT_PAD));
        left =
          effectiveSide === 'left'
            ? Math.max(VIEWPORT_PAD, rect.left - panelW - GAP)
            : Math.min(vw - panelW - VIEWPORT_PAD, rect.right + GAP);
      }

      const arrowOffset =
        effectiveSide === 'bottom' || effectiveSide === 'top'
          ? Math.max(18, Math.min(panelW - 18, rect.left + rect.width / 2 - left))
          : Math.max(18, Math.min(panelH - 18, rect.top + rect.height / 2 - top));

      setCoords({ top, left, effectiveSide, arrowOffset, ready: true });
    };

    updatePos();
    const rafId = requestAnimationFrame(updatePos);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, mounted, align, side]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('touchstart', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('touchstart', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const caretSideClass =
    coords.effectiveSide === 'bottom'
      ? 'menu-caret-top'
      : coords.effectiveSide === 'top'
      ? 'menu-caret-bottom'
      : coords.effectiveSide === 'right'
      ? 'menu-caret-left'
      : 'menu-caret-right';

  const caretStyle: React.CSSProperties =
    coords.effectiveSide === 'bottom' || coords.effectiveSide === 'top'
      ? { left: coords.arrowOffset - 5.5 }
      : { top: coords.arrowOffset - 5.5 };

  return (
    <div ref={triggerRef} className={`relative inline-flex ${className}`}>
      {trigger({ open, toggle })}
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            aria-hidden={exiting || undefined}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              opacity: coords.ready ? 1 : 0,
            }}
            className={`z-[95] min-w-[12rem] rounded-2xl menu-3d ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            } ${panelClassName}`}
          >
            <span
              aria-hidden="true"
              style={caretStyle}
              className={`menu-caret ${caretSideClass}`}
            />
            <div className="relative z-10 overflow-hidden rounded-2xl">
              {children(close)}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export interface MenuItemDef {
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  divider?: boolean;
  disabled?: boolean;
  active?: boolean;
}

export const MenuList: React.FC<{ items: MenuItemDef[]; onDone: () => void }> = ({
  items,
  onDone,
}) => (
  <div className="p-1.5" role="menu">
    {items.map((item, i) =>
      item.divider ? (
        <div key={`d${i}`} className="my-1 h-px bg-line/70" />
      ) : (
        <button
          key={item.label + i}
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            onDone();
            item.onClick?.();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm text-left transition-colors disabled:opacity-40 disabled:pointer-events-none ${
            item.danger
              ? 'text-rose-500 hover:bg-rose-500/10'
              : item.active
              ? 'bg-elevated text-ink font-semibold'
              : 'text-ink hover:bg-elevated'
          }`}
        >
          {item.icon && (
            <span className={`w-4 h-4 shrink-0 ${item.danger ? 'text-rose-500' : 'text-muted'}`}>
              {item.icon}
            </span>
          )}
          <span className="flex-1 truncate">{item.label}</span>
        </button>
      )
    )}
  </div>
);
