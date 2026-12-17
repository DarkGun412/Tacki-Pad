import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  canonicalizeReactionType,
  EMOJI_CATEGORIES,
} from '../../config/constants';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

interface EmojiPickerPopoverProps {
  /** Trigger button renderer */
  trigger: (state: {
    open: boolean;
    toggle: (e: React.MouseEvent) => void;
    ref: React.RefObject<HTMLButtonElement | null>;
  }) => React.ReactNode;
  onSelect: (emoji: string) => void;
  /** Optional set of already-active reaction keys or emojis to highlight */
  activeReactions?: Set<string>;
  /** Close picker automatically after selecting an emoji (default true) */
  closeOnSelect?: boolean;
  align?: 'left' | 'right';
}

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({
  trigger,
  onSelect,
  activeReactions,
  closeOnSelect = true,
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [categoryId, setCategoryId] = useState(EMOJI_CATEGORIES[0].id);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    openUp: false,
    arrowLeft: 24,
    ready: false,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const activeCategory =
    EMOJI_CATEGORIES.find((c) => c.id === categoryId) || EMOJI_CATEGORIES[0];

  useLayoutEffect(() => {
    if (!open) {
      if (!mounted) {
        setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      }
      return;
    }

    const updatePos = () => {
      const btn = triggerRef.current;
      const panel = panelRef.current;
      if (!btn || !panel) return;

      const rect = btn.getBoundingClientRect();
      const panelW = panel.offsetWidth;
      const panelH = panel.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const gap = 10;
      const pad = 10;

      const rawLeft = align === 'right' ? rect.right - panelW : rect.left;
      const left = Math.max(pad, Math.min(rawLeft, vw - panelW - pad));

      const spaceBelow = vh - rect.bottom - gap - pad;
      const spaceAbove = rect.top - gap - pad;
      const openUp = spaceBelow < panelH && spaceAbove >= spaceBelow;
      const top = openUp
        ? Math.max(pad, rect.top - panelH - gap)
        : Math.min(vh - panelH - pad, rect.bottom + gap);
      const arrowLeft = Math.max(18, Math.min(panelW - 18, rect.left + rect.width / 2 - left));

      setCoords({ top, left, openUp, arrowLeft, ready: true });
    };

    updatePos();
    const onResize = () => updatePos();
    const onScroll = (e: Event) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, mounted, align, categoryId]);

  useEffect(() => {
    if (!open) return;

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen((p) => !p);
  };

  const handlePick = (emoji: string) => {
    onSelect(emoji);
    if (closeOnSelect) setOpen(false);
  };

  return (
    <>
      {trigger({ open, toggle, ref: triggerRef })}

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role={exiting ? undefined : 'dialog'}
            aria-hidden={exiting || undefined}
            aria-label="เลือกอิโมจิ"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              opacity: coords.ready ? 1 : 0,
              transformOrigin: `${coords.openUp ? 'bottom' : 'top'} ${
                align === 'right' ? 'right' : 'left'
              }`,
            }}
            className={`z-[95] w-[320px] max-w-[calc(100vw-20px)] rounded-2xl menu-3d p-2.5 ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ left: coords.arrowLeft - 5.5 }}
              className={`menu-caret ${
                coords.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
              }`}
            />
            {/* Category Tabs */}
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl field-3d mb-2">
              {EMOJI_CATEGORIES.map((cat) => {
                const active = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    title={cat.label}
                    aria-label={cat.label}
                    aria-pressed={active}
                    onClick={() => setCategoryId(cat.id)}
                    className={`h-7 rounded-lg flex items-center justify-center text-sm transition-all ${
                      active
                        ? 'pill-3d scale-[1.03]'
                        : 'opacity-70 hover:opacity-100 hover:bg-surface/60'
                    }`}
                  >
                    {cat.icon}
                  </button>
                );
              })}
            </div>

            {/* Category Label */}
            <div className="flex items-center justify-between px-1 mb-1.5">
              <span className="text-[11px] font-medium text-muted">
                {activeCategory.label}
              </span>
              <span className="text-[10px] text-muted/70">คลิกเพื่อเลือก</span>
            </div>

            {/* Emoji Grid */}
            <div className="grid grid-cols-8 gap-1">
              {activeCategory.items.map((item) => {
                const canon = canonicalizeReactionType(item.emoji);
                const isActive =
                  Boolean(activeReactions?.has(canon)) ||
                  Boolean(activeReactions?.has(item.emoji));
                return (
                  <button
                    key={item.emoji}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => handlePick(item.emoji)}
                    className={`h-9 w-9 rounded-lg flex items-center justify-center text-[20px] leading-none transition-all duration-100 hover:scale-110 active:scale-95 ${
                      isActive
                        ? 'bg-neutral-900/[0.09] ring-1 ring-inset ring-neutral-900/35 dark:bg-[#353535] dark:ring-white/35'
                        : 'hover:bg-elevated'
                    }`}
                  >
                    {item.emoji}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
