import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MenuItemDef, MenuList } from './Popover';
import { useAnimatedPresence, useRetainedValue } from '../../hooks/useAnimatedPresence';

interface ContextMenuState {
  x: number;
  y: number;
  items: MenuItemDef[];
}

/** Hook that manages a right-click context menu. Render `element` once in your component. */
export function useContextMenu() {
  const [menu, setMenu] = useState<ContextMenuState | null>(null);
  const { mounted, exiting } = useAnimatedPresence(Boolean(menu), 145);
  const activeMenu = useRetainedValue(menu, mounted);

  const open = useCallback((e: React.MouseEvent, items: MenuItemDef[]) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, items });
  }, []);

  const openAt = useCallback((x: number, y: number, items: MenuItemDef[]) => {
    setMenu({ x, y, items });
  }, []);

  const close = useCallback(() => setMenu(null), []);

  const element =
    mounted && activeMenu ? (
      <ContextMenu
        x={activeMenu.x}
        y={activeMenu.y}
        items={activeMenu.items}
        exiting={exiting}
        onClose={close}
      />
    ) : null;

  return { open, openAt, close, element };
}

interface ContextMenuProps extends ContextMenuState {
  exiting?: boolean;
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  items,
  exiting = false,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y, openUp: false, arrowLeft: 22 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const openUp = y + height > window.innerHeight - 8 && y - height - 10 > 8;
    const left = Math.max(8, Math.min(x - 22, window.innerWidth - width - 8));
    const top = openUp
      ? Math.max(8, y - height - 10)
      : Math.max(8, Math.min(y + 4, window.innerHeight - height - 8));
    const arrowLeft = Math.max(18, Math.min(width - 18, x - left));
    setPos({ left, top, openUp, arrowLeft });
  }, [x, y]);

  useEffect(() => {
    if (exiting) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [exiting, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden={exiting || undefined}
      className={`fixed inset-0 z-[90] ${exiting ? 'pointer-events-none' : ''}`}
      onClick={exiting ? undefined : onClose}
      onContextMenu={(e) => {
        if (exiting) return;
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={ref}
        style={{ left: pos.left, top: pos.top }}
        onClick={(e) => e.stopPropagation()}
        className={`fixed min-w-[13rem] rounded-2xl menu-3d ${
          exiting ? 'animate-menu-out' : 'animate-scale-in'
        }`}
      >
        <span
          aria-hidden="true"
          style={{ left: pos.arrowLeft - 5.5 }}
          className={`menu-caret ${
            pos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
          }`}
        />
        <div className="relative z-10 overflow-hidden rounded-2xl">
          <MenuList items={items} onDone={onClose} />
        </div>
      </div>
    </div>,
    document.body
  );
};
