import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, RotateCcw, WrapText } from 'lucide-react';
import { CODE_LANGUAGES } from '../../config/constants';
import { CodeToken, highlightCode, TOKEN_CLASSES } from '../../utils/codeHighlight';
import { useToast } from '../../contexts/ToastContext';

const BASE_CODE_FONT_PX = 12.5;
const MIN_CODE_ZOOM = 0.6;
const MAX_CODE_ZOOM = 2.5;

function clampCodeZoom(value: number): number {
  return Math.min(MAX_CODE_ZOOM, Math.max(MIN_CODE_ZOOM, Math.round(value * 1000) / 1000));
}

interface CodeBlockProps {
  code: string;
  language?: string;
  /** Compact preview mode for PostCards on the board */
  compact?: boolean;
  /** Maximum visible lines in compact mode before soft fade */
  maxCompactLines?: number;
  /** Enable desktop Ctrl/Cmd+Wheel and touch two-finger pinch zoom */
  zoomable?: boolean;
  /** Notifies parent when the zoom scale changes */
  onZoomChange?: (zoom: number) => void;
  /** Custom max-height utility class for the non-compact scroll viewport */
  scrollMaxHeightClass?: string;
  className?: string;
}

interface CodeLinesProps {
  visibleLines: CodeToken[][];
  totalLines: number;
  wrapped: boolean;
}

const CodeLines = React.memo<CodeLinesProps>(({ visibleLines, totalLines, wrapped }) => {
  const gutterWidthClass =
    totalLines >= 1000
      ? 'w-[3.8em]'
      : totalLines >= 100
      ? 'w-[3.1em]'
      : 'w-[2.4em]';

  return (
    <code className={`block ${wrapped ? 'w-full' : 'w-max min-w-full'}`}>
      {visibleLines.map((lineTokens, idx) => (
        <div
          key={idx}
          className="flex px-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
        >
          <span
            aria-hidden="true"
            className={`select-none shrink-0 text-right pr-[0.95em] text-neutral-400/75 dark:text-neutral-600 tabular-nums ${gutterWidthClass}`}
          >
            {idx + 1}
          </span>
          <span className="flex-1 min-w-0">
            {lineTokens.length === 0 ? (
              '\n'
            ) : (
              lineTokens.map((tok, tIdx) => (
                <span key={tIdx} className={TOKEN_CLASSES[tok.type]}>
                  {tok.text}
                </span>
              ))
            )}
          </span>
        </div>
      ))}
    </code>
  );
});
CodeLines.displayName = 'CodeLines';

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  language = 'plaintext',
  compact = false,
  maxCompactLines = 9,
  zoomable = false,
  onZoomChange,
  scrollMaxHeightClass,
  className = '',
}) => {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showZoomHud, setShowZoomHud] = useState(false);

  const isZoomEnabled = zoomable && !compact;

  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const zoomRef = useRef(1);
  const wrappedRef = useRef(wrapped);
  const onZoomChangeRef = useRef(onZoomChange);
  const hudTimerRef = useRef<number | null>(null);
  const rafSyncRef = useRef<number | null>(null);
  const pinchRef = useRef<{
    active: boolean;
    startDistance: number;
    startZoom: number;
    lastMidX: number;
    lastMidY: number;
  }>({
    active: false,
    startDistance: 0,
    startZoom: 1,
    lastMidX: 0,
    lastMidY: 0,
  });

  wrappedRef.current = wrapped;
  onZoomChangeRef.current = onZoomChange;

  const langMeta = useMemo(
    () =>
      CODE_LANGUAGES.find((l) => l.id === language) ||
      CODE_LANGUAGES[CODE_LANGUAGES.length - 1],
    [language]
  );

  const lines = useMemo(() => highlightCode(code, langMeta.id), [code, langMeta.id]);
  const totalLines = lines.length;
  const isTruncated = compact && totalLines > maxCompactLines;
  const visibleLines = useMemo(
    () => (isTruncated ? lines.slice(0, maxCompactLines) : lines),
    [isTruncated, lines, maxCompactLines]
  );

  const revealZoomHud = useCallback(() => {
    setShowZoomHud(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setShowZoomHud(false);
      hudTimerRef.current = null;
    }, 950);
  }, []);

  const commitZoomState = useCallback((nextZoom: number, immediate: boolean) => {
    if (immediate) {
      if (rafSyncRef.current !== null) {
        window.cancelAnimationFrame(rafSyncRef.current);
        rafSyncRef.current = null;
      }
      setZoom(nextZoom);
      onZoomChangeRef.current?.(nextZoom);
      return;
    }

    if (rafSyncRef.current === null) {
      rafSyncRef.current = window.requestAnimationFrame(() => {
        rafSyncRef.current = null;
        const latest = zoomRef.current;
        setZoom(latest);
        onZoomChangeRef.current?.(latest);
      });
    }
  }, []);

  const applyZoom = useCallback(
    (
      rawNext: number,
      anchor?: { prevX: number; prevY: number; nextX: number; nextY: number },
      immediate = true
    ) => {
      const prevZoom = zoomRef.current;
      const nextZoom = clampCodeZoom(rawNext);
      const scrollEl = scrollRef.current;
      const preEl = preRef.current;

      if (scrollEl && preEl) {
        const rect = scrollEl.getBoundingClientRect();
        const clampLocalX = (clientX: number) =>
          Math.min(rect.width, Math.max(0, clientX - rect.left));
        const clampLocalY = (clientY: number) =>
          Math.min(rect.height, Math.max(0, clientY - rect.top));

        const prevLocalX = anchor ? clampLocalX(anchor.prevX) : rect.width / 2;
        const prevLocalY = anchor ? clampLocalY(anchor.prevY) : rect.height / 2;
        const nextLocalX = anchor ? clampLocalX(anchor.nextX) : rect.width / 2;
        const nextLocalY = anchor ? clampLocalY(anchor.nextY) : rect.height / 2;

        const prevScrollLeft = scrollEl.scrollLeft;
        const prevScrollTop = scrollEl.scrollTop;

        preEl.style.setProperty('--code-zoom', String(nextZoom));

        const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1;
        if (!wrappedRef.current) {
          if (prevScrollLeft > 0) {
            scrollEl.scrollLeft = Math.max(
              0,
              (prevScrollLeft + prevLocalX) * ratio - nextLocalX
            );
          } else if (prevLocalX !== nextLocalX) {
            scrollEl.scrollLeft = Math.max(0, prevLocalX - nextLocalX);
          }
        }
        if (prevScrollTop > 0) {
          scrollEl.scrollTop = Math.max(
            0,
            (prevScrollTop + prevLocalY) * ratio - nextLocalY
          );
        } else if (prevLocalY !== nextLocalY) {
          scrollEl.scrollTop = Math.max(0, prevLocalY - nextLocalY);
        }
      } else if (preEl) {
        preEl.style.setProperty('--code-zoom', String(nextZoom));
      }

      zoomRef.current = nextZoom;
      revealZoomHud();
      commitZoomState(nextZoom, immediate);
    },
    [commitZoomState, revealZoomHud]
  );

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
      if (rafSyncRef.current !== null) {
        window.cancelAnimationFrame(rafSyncRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isZoomEnabled) return;
    const containerEl = containerRef.current;
    if (!containerEl) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.deltaY === 0) return;

      const current = zoomRef.current;
      const normalizedDelta =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
          ? e.deltaY * 120
          : e.deltaY;

      let next: number;
      if (Math.abs(normalizedDelta) >= 40) {
        const direction = normalizedDelta < 0 ? 1 : -1;
        next = Math.round((current + direction * 0.1) * 10) / 10;
      } else {
        next = current * Math.exp(-normalizedDelta * 0.008);
      }

      applyZoom(
        next,
        {
          prevX: e.clientX,
          prevY: e.clientY,
          nextX: e.clientX,
          nextY: e.clientY,
        },
        true
      );
    };

    const getTouchMetrics = (touches: TouchList) => {
      const t0 = touches[0];
      const t1 = touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      return {
        distance: Math.max(dist, 10),
        midX: (t0.clientX + t1.clientX) / 2,
        midY: (t0.clientY + t1.clientY) / 2,
      };
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const { distance, midX, midY } = getTouchMetrics(e.touches);
        pinchRef.current = {
          active: true,
          startDistance: distance,
          startZoom: zoomRef.current,
          lastMidX: midX,
          lastMidY: midY,
        };
      } else if (e.touches.length > 2) {
        pinchRef.current.active = false;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const { distance, midX, midY } = getTouchMetrics(e.touches);
      if (!pinchRef.current.active) {
        pinchRef.current = {
          active: true,
          startDistance: distance,
          startZoom: zoomRef.current,
          lastMidX: midX,
          lastMidY: midY,
        };
        return;
      }

      const scaleFactor = distance / pinchRef.current.startDistance;
      const nextZoom = pinchRef.current.startZoom * scaleFactor;
      const prevMidX = pinchRef.current.lastMidX;
      const prevMidY = pinchRef.current.lastMidY;
      pinchRef.current.lastMidX = midX;
      pinchRef.current.lastMidY = midY;

      applyZoom(
        nextZoom,
        {
          prevX: prevMidX,
          prevY: prevMidY,
          nextX: midX,
          nextY: midY,
        },
        false
      );
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!pinchRef.current.active || e.touches.length >= 2) return;
      pinchRef.current.active = false;
      if (Math.abs(zoomRef.current - 1) < 0.035 && zoomRef.current !== 1) {
        applyZoom(1, undefined, true);
      } else {
        commitZoomState(zoomRef.current, true);
      }
    };

    const preventSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    containerEl.addEventListener('wheel', handleWheel, { passive: false });
    containerEl.addEventListener('touchstart', handleTouchStart, { passive: false });
    containerEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    containerEl.addEventListener('touchend', handleTouchEnd);
    containerEl.addEventListener('touchcancel', handleTouchEnd);
    containerEl.addEventListener('gesturestart', preventSafariGesture, { passive: false });
    containerEl.addEventListener('gesturechange', preventSafariGesture, { passive: false });
    containerEl.addEventListener('gestureend', preventSafariGesture, { passive: false });

    return () => {
      containerEl.removeEventListener('wheel', handleWheel);
      containerEl.removeEventListener('touchstart', handleTouchStart);
      containerEl.removeEventListener('touchmove', handleTouchMove);
      containerEl.removeEventListener('touchend', handleTouchEnd);
      containerEl.removeEventListener('touchcancel', handleTouchEnd);
      containerEl.removeEventListener('gesturestart', preventSafariGesture);
      containerEl.removeEventListener('gesturechange', preventSafariGesture);
      containerEl.removeEventListener('gestureend', preventSafariGesture);
    };
  }, [isZoomEnabled, applyZoom, commitZoomState]);

  const handleResetZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    applyZoom(1, undefined, true);
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await copyTextSafe(code);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      showToast({
        type: 'error',
        title: 'ไม่สามารถคัดลอกโค้ดได้',
      });
    }
  };

  const zoomPct = Math.round(zoom * 100);
  const viewportHeightClass = compact
    ? 'max-h-[212px] overflow-y-hidden'
    : `${scrollMaxHeightClass || 'max-h-[460px]'} overflow-y-auto`;

  return (
    <div
      ref={containerRef}
      data-code-zoomable={isZoomEnabled ? 'true' : undefined}
      style={isZoomEnabled ? { touchAction: 'pan-x pan-y' } : undefined}
      className={`rounded-xl overflow-hidden border border-black/[0.08] dark:border-white/[0.08] bg-[#f4f4f6] dark:bg-[#141414] shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.35)] ${
        compact ? '' : 'flex flex-col max-h-full'
      } ${className}`}
    >
      {/* Code Header Bar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-b border-black/[0.06] dark:border-white/[0.07] bg-black/[0.025] dark:bg-white/[0.03]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: langMeta.dotColor }}
          />
          <span className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 truncate">
            {langMeta.label}
          </span>
          {!compact && (
            <span className="text-[10px] text-neutral-400 dark:text-neutral-500 tabular-nums shrink-0">
              {totalLines} บรรทัด
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isZoomEnabled && zoomPct !== 100 && (
            <button
              type="button"
              onClick={handleResetZoom}
              title="รีเซ็ตขนาดโค้ด (100%)"
              aria-label={`รีเซ็ตขนาดโค้ดจาก ${zoomPct}% เป็น 100%`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-code font-semibold tabular-nums text-neutral-700 dark:text-neutral-200 bg-black/[0.06] dark:bg-white/[0.09] hover:bg-black/[0.1] dark:hover:bg-white/[0.15] transition-colors active:scale-95"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{zoomPct}%</span>
            </button>
          )}

          {!compact && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWrapped((w) => !w);
              }}
              aria-pressed={wrapped}
              title={wrapped ? 'ยกเลิกการตัดบรรทัด' : 'ตัดบรรทัดอัตโนมัติ'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                wrapped
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
              }`}
            >
              <WrapText className="w-3 h-3" />
              <span className="hidden sm:inline">ตัดบรรทัด</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            aria-label="คัดลอกโค้ด"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-all ${
              copied
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:scale-95'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 stroke-[2.5]" />
                <span>คัดลอกแล้ว</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>คัดลอก</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Lines Viewport */}
      <div className={`relative ${compact ? '' : 'flex-1 min-h-0 flex flex-col'}`}>
        <div
          ref={scrollRef}
          onClick={compact ? undefined : (e) => e.stopPropagation()}
          style={isZoomEnabled ? { touchAction: 'pan-x pan-y' } : undefined}
          className={`relative overflow-x-auto code-scroll ${
            compact ? '' : 'flex-1 min-h-0'
          } ${viewportHeightClass}`}
        >
          <pre
            ref={preRef}
            style={
              isZoomEnabled
                ? { fontSize: `calc(${BASE_CODE_FONT_PX}px * var(--code-zoom, 1))` }
                : undefined
            }
            className={`font-code ${
              compact
                ? 'text-[11.5px] leading-[1.6] py-2.5'
                : isZoomEnabled
                ? 'leading-[1.65] py-3'
                : 'text-[12.5px] leading-[1.65] py-3'
            } ${wrapped ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'}`}
          >
            <CodeLines
              visibleLines={visibleLines}
              totalLines={totalLines}
              wrapped={wrapped}
            />
          </pre>

          {/* Soft bottom fade & remaining lines hint in compact card preview */}
          {isTruncated && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-[#f4f4f6] via-[#f4f4f6]/90 to-transparent dark:from-[#141414] dark:via-[#141414]/90 flex items-end justify-center pb-1.5">
              <span className="text-[10.5px] font-medium text-neutral-500 dark:text-neutral-400">
                ดูโค้ดทั้งหมด (+{totalLines - maxCompactLines} บรรทัด)
              </span>
            </div>
          )}
        </div>

        {/* Transient zoom level HUD pill */}
        {isZoomEnabled && (
          <div
            aria-live="polite"
            aria-hidden={!showZoomHud}
            className={`pointer-events-none absolute bottom-3 right-3 z-10 px-2.5 py-1 rounded-full bg-neutral-900/85 dark:bg-black/80 text-white border border-white/15 backdrop-blur-md text-[11px] font-code font-semibold tabular-nums shadow-lg transition-opacity duration-200 ${
              showZoomHud ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {zoomPct}%
          </div>
        )}
      </div>
    </div>
  );
};
