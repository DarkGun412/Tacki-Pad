import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pipette, X } from 'lucide-react';
import { Tooltip } from './Tooltip';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

interface CustomColorPickerProps {
  /** Current active hex value (e.g. '#69B3EE') */
  value: string;
  /** Whether a custom hex color is currently the active selection */
  isCustomActive: boolean;
  onChange: (hex: string) => void;
  ariaLabel?: string;
  /** Button trigger size ('md' = 32px default, 'sm' = 24px compact swatch) */
  size?: 'sm' | 'md';
  /** Tooltip side for the trigger button */
  tooltipSide?: 'top' | 'bottom';
  /** Optional custom quick swatches inside the picker */
  quickColors?: Array<{ hex: string; name: string }>;
}

interface EyeDropperResult {
  sRGBHex: string;
}

interface EyeDropperConstructor {
  new (): { open: () => Promise<EyeDropperResult> };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function normalizeHex(raw: string): string | null {
  const s = raw.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) {
    return `#${s[0]}${s[0]}${s[1]}${s[1]}${s[2]}${s[2]}`.toUpperCase();
  }
  if (/^[0-9a-f]{6}$/i.test(s)) {
    return `#${s}`.toUpperCase();
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex) || '#69B3EE';
  const num = parseInt(clean.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const to2 = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`.toUpperCase();
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  const hh = ((h % 360) + 360) % 360;

  if (hh < 60) {
    r1 = c;
    g1 = x;
  } else if (hh < 120) {
    r1 = x;
    g1 = c;
  } else if (hh < 180) {
    g1 = c;
    b1 = x;
  } else if (hh < 240) {
    g1 = x;
    b1 = c;
  } else if (hh < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

const STUDIO_QUICK_COLORS = [
  { hex: '#A3B4C6', name: 'หมอกน้ำเงิน' },
  { hex: '#8EB5A3', name: 'ใบเสจ' },
  { hex: '#B5A3C6', name: 'ม่วงหม่น' },
  { hex: '#CFA2AC', name: 'กุหลาบหม่น' },
  { hex: '#D4B48C', name: 'ทรายอุ่น' },
  { hex: '#9E9A90', name: 'หินปูน' },
  { hex: '#5D7B9D', name: 'กรมท่า' },
  { hex: '#6F8B74', name: 'ป่าสน' },
];

export const CustomColorPicker: React.FC<CustomColorPickerProps> = ({
  value,
  isCustomActive,
  onChange,
  ariaLabel = 'เลือกสีพื้นหลังกำหนดเอง',
  size = 'md',
  tooltipSide = 'top',
  quickColors,
}) => {
  const paletteSwatches = quickColors && quickColors.length > 0 ? quickColors : STUDIO_QUICK_COLORS;
  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [inputMode, setInputMode] = useState<'hex' | 'rgb'>('hex');

  const initialRgb = hexToRgb(value);
  const [hsv, setHsv] = useState(() => rgbToHsv(initialRgb.r, initialRgb.g, initialRgb.b));
  const [hexDraft, setHexDraft] = useState(() => normalizeHex(value) || '#69B3EE');
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    openUp: false,
    arrowLeft: 256,
    ready: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const svCanvasRef = useRef<HTMLDivElement>(null);
  const hueTrackRef = useRef<HTMLDivElement>(null);

  const rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const currentHex = rgbToHex(rgb.r, rgb.g, rgb.b);
  const supportsEyeDropper =
    typeof window !== 'undefined' && 'EyeDropper' in window;

  // Keep HSV in sync when opening or when external value changes outside our drag
  useEffect(() => {
    const normalized = normalizeHex(value);
    if (!normalized) return;
    if (normalized !== currentHex) {
      const nextRgb = hexToRgb(normalized);
      const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
      setHsv((prev) => ({
        h: nextHsv.s === 0 ? prev.h : nextHsv.h,
        s: nextHsv.s,
        v: nextHsv.v,
      }));
      setHexDraft(normalized);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, open]);

  // Position portal cleanly within viewport bounds
  useLayoutEffect(() => {
    if (!open) {
      if (!mounted) {
        setPos((p) => (p.ready ? { ...p, ready: false } : p));
      }
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const pop = popoverRef.current;
      if (!trigger || !pop) return;

      const rect = trigger.getBoundingClientRect();
      const popW = pop.offsetWidth || 284;
      const popH = pop.offsetHeight || 348;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 12;

      const spaceBelow = vh - rect.bottom - pad;
      const spaceAbove = rect.top - pad;
      const openUp = !(spaceBelow >= popH || spaceBelow >= spaceAbove);
      const top = !openUp
        ? Math.min(vh - popH - pad, rect.bottom + 10)
        : Math.max(pad, rect.top - popH - 10);

      // Prefer right-aligning with trigger so it stays neatly inside the settings modal
      let left = rect.right - popW;
      if (left < pad) left = rect.left;
      left = Math.max(pad, Math.min(left, vw - popW - pad));
      const arrowLeft = Math.max(20, Math.min(popW - 20, rect.left + rect.width / 2 - left));

      setPos({ top, left, openUp, arrowLeft, ready: true });
    };

    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, mounted]);

  // Close on outside click or Escape (without closing parent Modal)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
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

  const commitHsv = (next: { h: number; s: number; v: number }) => {
    setHsv(next);
    const nextRgb = hsvToRgb(next.h, next.s, next.v);
    const nextHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const updateSvFromClient = (clientX: number, clientY: number) => {
    const el = svCanvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clamp(100 - ((clientY - rect.top) / rect.height) * 100, 0, 100);
    commitHsv({ h: hsv.h, s, v });
  };

  const updateHueFromClient = (clientX: number) => {
    const el = hueTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const h = clamp(((clientX - rect.left) / rect.width) * 360, 0, 359.9);
    commitHsv({ h, s: hsv.s, v: hsv.v });
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSvFromClient(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateSvFromClient(e.clientX, e.clientY);
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateHueFromClient(e.clientX);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateHueFromClient(e.clientX);
  };

  const handleRgbChange = (channel: 'r' | 'g' | 'b', raw: string) => {
    const parsed = raw === '' ? 0 : parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    const nextRgb = { ...rgb, [channel]: clamp(parsed, 0, 255) };
    const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
    const nextHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    setHsv((prev) => ({
      h: nextHsv.s === 0 ? prev.h : nextHsv.h,
      s: nextHsv.s,
      v: nextHsv.v,
    }));
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const handleHexInput = (raw: string) => {
    setHexDraft(raw.toUpperCase());
    const normalized = normalizeHex(raw);
    if (normalized) {
      const nextRgb = hexToRgb(normalized);
      const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
      setHsv((prev) => ({
        h: nextHsv.s === 0 ? prev.h : nextHsv.h,
        s: nextHsv.s,
        v: nextHsv.v,
      }));
      onChange(normalized);
    }
  };

  const handleEyeDropper = async () => {
    if (!supportsEyeDropper) return;
    try {
      const EyeDropperApi = (window as unknown as { EyeDropper: EyeDropperConstructor }).EyeDropper;
      const result = await new EyeDropperApi().open();
      const normalized = normalizeHex(result.sRGBHex);
      if (normalized) {
        const nextRgb = hexToRgb(normalized);
        const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
        setHsv(nextHsv);
        setHexDraft(normalized);
        onChange(normalized);
      }
    } catch {
      // User cancelled eyedropper
    }
  };

  const applyQuickHex = (hex: string) => {
    const nextRgb = hexToRgb(hex);
    const nextHsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);
    setHsv(nextHsv);
    setHexDraft(hex);
    onChange(hex);
  };

  return (
    <>
      <Tooltip label="เลือกสีเพิ่มเติม" side={tooltipSide} disabled={open}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((o) => !o)}
          style={{
            background: isCustomActive
              ? currentHex
              : 'conic-gradient(from 0deg, #E28B9C, #E5B475, #89C29B, #72B6EC, #A990D6, #E28B9C)',
            boxShadow:
              isCustomActive || open
                ? 'inset 0 1px 1px rgba(255,255,255,0.45), 0 0 0 2px rgb(var(--bg-popover)), 0 0 0 3.5px rgb(var(--text-ink))'
                : 'inset 0 1px 1px rgba(255,255,255,0.4), 0 1.5px 3px rgba(0,0,0,0.2)',
          }}
          className={`relative ${
            size === 'sm' ? 'w-7 h-7' : 'w-8 h-8'
          } rounded-full flex items-center justify-center transition-transform ${
            isCustomActive || open ? 'scale-105' : 'hover:scale-110 active:scale-95'
          }`}
        >
          <Pipette
            className={`${
              size === 'sm' ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5'
            } text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]`}
          />
        </button>
      </Tooltip>

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-color-popover={exiting ? undefined : 'true'}
            role={exiting ? undefined : 'dialog'}
            aria-hidden={exiting || undefined}
            aria-label="เลือกสีพื้นหลังเพิ่มเติม"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              opacity: pos.ready ? 1 : 0,
            }}
            className={`z-[95] w-[284px] rounded-[24px] menu-3d p-4 flex flex-col gap-3 select-none ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ left: pos.arrowLeft - 5.5 }}
              className={`menu-caret ${
                pos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
              }`}
            />
            {/* Header */}
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-4 h-4 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                  style={{ backgroundColor: currentHex }}
                />
                <span className="text-xs font-display font-bold text-ink truncate">
                  เลือกสีเพิ่มเติม
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="ปิดหน้าต่างเลือกสี"
                className="w-6 h-6 rounded-full text-muted hover:text-ink hover:bg-elevated flex items-center justify-center transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2D Saturation / Brightness Canvas */}
            <div
              ref={svCanvasRef}
              onPointerDown={handleSvPointerDown}
              onPointerMove={handleSvPointerMove}
              style={{
                backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
                touchAction: 'none',
              }}
              className="relative h-[148px] w-full rounded-2xl overflow-hidden cursor-crosshair ring-1 ring-black/10 dark:ring-white/10"
            >
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: 'linear-gradient(90deg, #ffffff 0%, rgba(255,255,255,0) 100%)',
                }}
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: 'linear-gradient(0deg, #000000 0%, rgba(0,0,0,0) 100%)',
                }}
              />
              {/* Draggable Thumb */}
              <span
                aria-hidden="true"
                style={{
                  left: `${hsv.s}%`,
                  top: `${100 - hsv.v}%`,
                  backgroundColor: currentHex,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.4),0_2px_6px_rgba(0,0,0,0.45)]"
              />
            </div>

            {/* Hue Slider Row + Eyedropper + Preview */}
            <div className="flex items-center gap-2.5">
              {supportsEyeDropper && (
                <Tooltip label="ดูดสีจากหน้าจอ" side="top">
                  <button
                    type="button"
                    onClick={handleEyeDropper}
                    aria-label="ดูดสีจากหน้าจอ"
                    className="w-8 h-8 rounded-xl btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
                  >
                    <Pipette className="w-3.5 h-3.5" />
                  </button>
                </Tooltip>
              )}

              <div
                ref={hueTrackRef}
                onPointerDown={handleHuePointerDown}
                onPointerMove={handleHuePointerMove}
                style={{
                  background:
                    'linear-gradient(90deg, #ff3b30 0%, #ffcc00 17%, #34c759 33%, #32ade6 50%, #007aff 67%, #af52de 83%, #ff3b30 100%)',
                  touchAction: 'none',
                }}
                className="relative flex-1 h-3.5 rounded-full cursor-ew-resize ring-1 ring-black/10 dark:ring-white/10"
              >
                <span
                  aria-hidden="true"
                  style={{
                    left: `${(hsv.h / 360) * 100}%`,
                    backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
                  }}
                  className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.35)]"
                />
              </div>
            </div>

            {/* HEX / RGB Segmented Switch + Inputs */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="inline-flex p-0.5 rounded-xl field-3d shrink-0">
                  {(['hex', 'rgb'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setInputMode(m)}
                      className={`px-2.5 py-1 rounded-[9px] text-[10px] font-bold uppercase tracking-wider transition-all ${
                        inputMode === m
                          ? 'pill-3d text-ink'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {inputMode === 'hex' ? (
                  <input
                    type="text"
                    value={hexDraft}
                    onChange={(e) => handleHexInput(e.target.value)}
                    onBlur={() => setHexDraft(currentHex)}
                    aria-label="รหัสสี HEX"
                    maxLength={7}
                    spellCheck={false}
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-xl field-3d font-code text-xs text-ink tracking-wider focus:outline-none text-center"
                  />
                ) : (
                  <div className="flex-1 grid grid-cols-3 gap-1.5">
                    {(['r', 'g', 'b'] as const).map((ch) => (
                      <div key={ch} className="relative">
                        <input
                          type="number"
                          min={0}
                          max={255}
                          value={rgb[ch]}
                          onChange={(e) => handleRgbChange(ch, e.target.value)}
                          aria-label={ch.toUpperCase()}
                          className="w-full h-8 px-1.5 rounded-xl field-3d font-code text-xs text-ink text-center focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {inputMode === 'rgb' && (
                <div className="grid grid-cols-3 gap-1.5 pl-[88px] text-center text-[10px] font-semibold text-muted">
                  <span>R</span>
                  <span>G</span>
                  <span>B</span>
                </div>
              )}
            </div>

            {/* Quick Studio Swatches */}
            <div className="pt-2 border-t border-line/60 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-muted">
                  โทนสีแนะนำ
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg btn-3d btn-3d-primary text-[11px] font-semibold"
                >
                  <Check className="w-3 h-3 stroke-[2.75]" />
                  <span>ตกลง</span>
                </button>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {paletteSwatches.map((item) => {
                  const selected = currentHex === item.hex;
                  return (
                    <Tooltip key={item.hex} label={item.name} side="top">
                      <button
                        type="button"
                        aria-label={item.name}
                        onClick={() => applyQuickHex(item.hex)}
                        style={{
                          backgroundColor: item.hex,
                          boxShadow: selected
                            ? '0 0 0 2px rgb(var(--bg-popover)), 0 0 0 3.2px rgb(var(--text-ink))'
                            : 'inset 0 1px 1px rgba(255,255,255,0.35), 0 1px 2px rgba(0,0,0,0.18)',
                        }}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          selected ? 'scale-105' : 'hover:scale-110 active:scale-95'
                        }`}
                      />
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
