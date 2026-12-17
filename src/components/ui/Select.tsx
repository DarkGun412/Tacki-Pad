import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

interface SelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<SelectOption<T>>;
  icon?: React.ReactNode;
  placeholder?: string;
  ariaLabel?: string;
  /** 'button' renders a subtle 3D pill (.btn-3d-light); 'field' renders a recessed form field (.field-3d) */
  variant?: 'button' | 'field';
  size?: 'xs' | 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
}

export function Select<T extends string = string>({
  value,
  onChange,
  options,
  icon,
  placeholder = 'เลือกตัวเลือก...',
  ariaLabel,
  variant = 'button',
  size = 'md',
  align = 'left',
  className = '',
  menuClassName = '',
  disabled = false,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUp: boolean;
    arrowLeft: number;
  }>({
    top: 0,
    left: 0,
    minWidth: 180,
    openUp: false,
    arrowLeft: 24,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) {
      setActiveIndex(-1);
    }
  }, [open]);

  // Measure and position portal menu cleanly within viewport
  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const menuEl = menuRef.current;
      const menuHeight = menuEl ? menuEl.offsetHeight : Math.min(options.length * 40 + 16, 288);
      const minWidth = Math.max(rect.width, variant === 'button' ? 200 : rect.width);
      const menuWidth = menuEl ? Math.max(menuEl.offsetWidth, minWidth) : minWidth;

      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;

      const top = openUp
        ? Math.max(8, rect.top - menuHeight - 8)
        : Math.min(window.innerHeight - menuHeight - 8, rect.bottom + 8);

      const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left;
      const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));

      const targetX =
        align === 'right'
          ? rect.right - Math.min(22, rect.width / 2)
          : rect.left + Math.min(26, rect.width / 2);
      const arrowLeft = Math.max(18, Math.min(menuWidth - 18, targetX - left));

      setPos({ top, left, minWidth, openUp, arrowLeft });
    };

    updatePosition();
    // Re-measure once menu DOM renders so actual width/height are exact
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener('scroll', onScroll, true);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, align, options.length, variant]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const handleSelect = (opt: SelectOption<T>) => {
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const idx = options.findIndex((o) => o.value === value);
        setActiveIndex(idx >= 0 ? idx : 0);
      } else {
        setActiveIndex((i) => (i < 0 ? 0 : (i + 1) % options.length));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const idx = options.findIndex((o) => o.value === value);
        setActiveIndex(idx >= 0 ? idx : options.length - 1);
      } else {
        setActiveIndex((i) => (i < 0 ? options.length - 1 : (i - 1 + options.length) % options.length));
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const idx = options.findIndex((o) => o.value === value);
        setActiveIndex(idx >= 0 ? idx : 0);
      } else if (activeIndex >= 0 && options[activeIndex]) {
        handleSelect(options[activeIndex]);
      } else {
        setOpen(false);
      }
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  const sizeStyles = {
    xs: 'h-8 px-2.5 text-xs gap-1.5 rounded-lg',
    sm: 'h-9 px-3 text-xs gap-2 rounded-xl',
    md: variant === 'field' ? 'h-10 px-3.5 text-sm gap-2 rounded-xl' : 'h-9 px-3 text-xs gap-2 rounded-xl',
  };

  const variantStyles =
    variant === 'field'
      ? 'field-3d text-ink w-full justify-between'
      : 'btn-3d btn-3d-light text-ink justify-between';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((o) => !o)}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center font-medium select-none focus:outline-none disabled:opacity-50 disabled:pointer-events-none ${variantStyles} ${sizeStyles[size]} ${className}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 flex-1">
          {icon && <span className="text-muted shrink-0 flex items-center">{icon}</span>}
          <span className="truncate text-left">
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-ink' : ''
          }`}
        />
      </button>

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role={exiting ? undefined : 'listbox'}
            aria-hidden={exiting || undefined}
            aria-label={ariaLabel}
            onMouseLeave={() => setActiveIndex(-1)}
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              minWidth: pos.minWidth,
              transformOrigin: pos.openUp ? 'bottom center' : 'top center',
            }}
            className={`z-[90] rounded-2xl menu-3d ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            } ${menuClassName}`}
          >
            <span
              aria-hidden="true"
              style={{ left: pos.arrowLeft - 5.5 }}
              className={`menu-caret ${
                pos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
              }`}
            />
            <div className="relative z-10 p-1.5 max-h-72 overflow-y-auto">
              {options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseLeave={() => setActiveIndex((cur) => (cur === idx ? -1 : cur))}
                    onClick={() => handleSelect(opt)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs sm:text-[13px] transition-all ${
                      isSelected
                        ? 'pill-3d text-ink font-semibold'
                        : isHighlighted
                        ? 'bg-elevated/70 text-ink'
                        : 'text-ink/80 hover:text-ink'
                    }`}
                  >
                    {opt.icon && (
                      <span
                        className={`shrink-0 flex items-center ${
                          isSelected ? 'text-ink' : 'text-muted'
                        }`}
                      >
                        {opt.icon}
                      </span>
                    )}
                    <span className="flex-1 min-w-0">
                      <span className="block truncate">{opt.label}</span>
                      {opt.description && (
                        <span className="block text-[11px] font-normal text-muted truncate mt-0.5">
                          {opt.description}
                        </span>
                      )}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-ink shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
