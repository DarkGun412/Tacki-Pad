import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '../../hooks/useMediaQuery';

type TooltipSide = 'right' | 'bottom' | 'top' | 'left';

interface TooltipProps {
  label?: string;
  /** Optional secondary line rendered below label with softer visual hierarchy */
  description?: string;
  side?: TooltipSide;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

const GAP = 9;
const VIEWPORT_PAD = 8;

export const Tooltip: React.FC<TooltipProps> = ({
  label,
  description,
  side = 'right',
  children,
  className = '',
  disabled = false,
}) => {
  const supportsHoverTooltip = useMediaQuery(
    '(hover: hover) and (pointer: fine) and (min-width: 768px)'
  );
  const trimmedDescription = description?.trim() || '';
  const hasDescription = trimmedDescription.length > 0;
  const isDisabled = disabled || !label || !supportsHoverTooltip;
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    effectiveSide: TooltipSide;
    arrowOffset: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    effectiveSide: side,
    arrowOffset: 16,
    ready: false,
  });

  const triggerRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (isDisabled) setVisible(false);
  }, [isDisabled]);

  useEffect(() => {
    if (!visible) return;
    const hide = () => setVisible(false);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [visible]);

  useLayoutEffect(() => {
    if (!visible) {
      setCoords((c) => (c.ready || c.left !== 0 || c.top !== 0 ? { ...c, top: 0, left: 0, ready: false } : c));
      return;
    }

    const update = () => {
      const trigger = triggerRef.current;
      const tip = tipRef.current;
      if (!trigger || !tip) return;

      const rect = trigger.getBoundingClientRect();
      const tipW = tip.offsetWidth;
      const tipH = tip.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let effectiveSide: TooltipSide = side;
      if (side === 'bottom' && rect.bottom + GAP + tipH > vh - VIEWPORT_PAD) {
        effectiveSide = 'top';
      } else if (side === 'top' && rect.top - GAP - tipH < VIEWPORT_PAD) {
        effectiveSide = 'bottom';
      } else if (side === 'right' && rect.right + GAP + tipW > vw - VIEWPORT_PAD) {
        effectiveSide = 'left';
      } else if (side === 'left' && rect.left - GAP - tipW < VIEWPORT_PAD) {
        effectiveSide = 'right';
      }

      let top = 0;
      let left = 0;

      if (effectiveSide === 'bottom') {
        top = rect.bottom + GAP;
        left = rect.left + rect.width / 2 - tipW / 2;
      } else if (effectiveSide === 'top') {
        top = rect.top - GAP - tipH;
        left = rect.left + rect.width / 2 - tipW / 2;
      } else if (effectiveSide === 'right') {
        top = rect.top + rect.height / 2 - tipH / 2;
        left = rect.right + GAP;
      } else {
        top = rect.top + rect.height / 2 - tipH / 2;
        left = rect.left - GAP - tipW;
      }

      // Clamp cleanly inside viewport so tooltips never clip at screen edges
      left = Math.max(VIEWPORT_PAD, Math.min(left, vw - tipW - VIEWPORT_PAD));
      top = Math.max(VIEWPORT_PAD, Math.min(top, vh - tipH - VIEWPORT_PAD));

      // Compute caret position pointing dead-center at the trigger element
      const arrowOffset =
        effectiveSide === 'bottom' || effectiveSide === 'top'
          ? Math.max(11, Math.min(tipW - 11, rect.left + rect.width / 2 - left))
          : Math.max(9, Math.min(tipH - 9, rect.top + rect.height / 2 - top));

      setCoords({ top, left, effectiveSide, arrowOffset, ready: true });
    };

    update();
  }, [visible, side, label, trimmedDescription]);

  if (isDisabled) {
    return <span className={`inline-flex ${className}`}>{children}</span>;
  }

  const arrowStyle: React.CSSProperties =
    coords.effectiveSide === 'bottom'
      ? {
          top: -3.5,
          left: coords.arrowOffset,
          transform: 'translateX(-50%) rotate(45deg)',
        }
      : coords.effectiveSide === 'top'
      ? {
          bottom: -3.5,
          left: coords.arrowOffset,
          transform: 'translateX(-50%) rotate(45deg)',
        }
      : coords.effectiveSide === 'right'
      ? {
          left: -3.5,
          top: coords.arrowOffset,
          transform: 'translateY(-50%) rotate(45deg)',
        }
      : {
          right: -3.5,
          top: coords.arrowOffset,
          transform: 'translateY(-50%) rotate(45deg)',
        };

  return (
    <>
      <span
        ref={triggerRef}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return;
          setVisible(true);
        }}
        onPointerLeave={() => setVisible(false)}
        onPointerDown={() => setVisible(false)}
        onBlur={() => setVisible(false)}
        className={`inline-flex ${className}`}
      >
        {children}
      </span>

      {visible &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            ref={tipRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              opacity: coords.ready ? 1 : 0,
            }}
            className={`hidden md:inline-block pointer-events-none z-[100] bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-card transition-opacity duration-100 ${
              hasDescription
                ? 'rounded-xl px-3.5 py-2.5 w-max max-w-[min(360px,calc(100vw-16px))] whitespace-normal text-left'
                : 'rounded-lg px-2.5 py-1 whitespace-nowrap text-xs font-medium'
            }`}
          >
            <span
              aria-hidden="true"
              style={arrowStyle}
              className="pointer-events-none absolute w-2 h-2 rounded-[1.5px] bg-neutral-900 dark:bg-white"
            />
            {hasDescription ? (
              <span className="relative z-10 flex flex-col gap-1">
                <span className="font-display font-bold text-[12.5px] leading-snug text-white dark:text-neutral-900">
                  {label}
                </span>
                <span className="text-[11.5px] font-normal leading-relaxed text-white/75 dark:text-neutral-600 whitespace-pre-line">
                  {trimmedDescription}
                </span>
              </span>
            ) : (
              <span className="relative z-10">{label}</span>
            )}
          </span>,
          document.body
        )}
    </>
  );
};
