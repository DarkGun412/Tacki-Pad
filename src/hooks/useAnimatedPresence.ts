import { useEffect, useRef, useState } from 'react';

function isMotionReduced(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return (
    document.documentElement.dataset.reduceMotion === 'true' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Keeps a modal, drawer, or popover mounted briefly after `isOpen` turns `false`
 * so its CSS exit animation plays cleanly before unmounting.
 */
export function useAnimatedPresence(isOpen: boolean, durationMs = 175) {
  const [mounted, setMounted] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    if (isMotionReduced()) {
      setMounted(false);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, mounted, durationMs]);

  return {
    mounted: isOpen || mounted,
    exiting: !isOpen && mounted,
  };
}

/**
 * Retains the last non-null value while an exit animation is running
 * so data-driven modals/popovers (e.g. PostDetailModal, ContextMenu) keep
 * showing their snapshot cleanly while fading out.
 */
export function useRetainedValue<T>(value: T | null | undefined, keepWhileMounted: boolean): T | null {
  const ref = useRef<T | null>(value ?? null);
  if (value !== null && value !== undefined) {
    ref.current = value;
  } else if (!keepWhileMounted) {
    ref.current = null;
  }
  return value ?? (keepWhileMounted ? ref.current : null);
}
