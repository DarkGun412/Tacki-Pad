import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayKey(): string {
  const now = new Date();
  return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseDateKey(key: string): { year: number; month: number; day: number } | null {
  if (!key) return null;
  const parts = key.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return { year: parts[0], month: parts[1] - 1, day: parts[2] };
}

function formatThaiDisplayDate(key: string): string {
  const parsed = parseDateKey(key);
  if (!parsed) return '';
  const beYear = parsed.year + 543;
  return `${parsed.day} ${THAI_MONTHS_SHORT[parsed.month]} ${beYear}`;
}

interface PopoverCoords {
  left: number;
  top: number;
  ready: boolean;
}

function computeAnchoredPos(
  trigger: HTMLElement,
  panel: HTMLElement
): PopoverCoords {
  const rect = trigger.getBoundingClientRect();
  const pad = 12;
  const gap = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const panelW = panel.offsetWidth || 268;
  const panelH = panel.offsetHeight || 310;

  let left = rect.left;
  if (left + panelW + pad > vw) {
    left = Math.max(pad, rect.right - panelW);
  }
  left = Math.max(pad, Math.min(left, vw - panelW - pad));

  let top = rect.bottom + gap;
  if (top + panelH + pad > vh && rect.top - gap - panelH >= pad) {
    top = rect.top - gap - panelH;
  } else {
    top = Math.max(pad, Math.min(top, vh - panelH - pad));
  }

  return { left, top, ready: true };
}

/* ==================== CUSTOM MONOCHROME 3D DATE PICKER ==================== */

export interface DatePickerProps {
  value: string;
  onChange: (nextDateKey: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  disabled?: boolean;
  /** Visual variant matching TackiPad surfaces */
  variant?: 'field' | 'surface' | 'subtle';
  size?: 'sm' | 'md';
  className?: string;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  min,
  max,
  placeholder = 'เลือกวันที่',
  ariaLabel = 'เลือกวันที่',
  allowClear = true,
  disabled = false,
  variant = 'field',
  size = 'md',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [pickingMonthYear, setPickingMonthYear] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({ left: 0, top: 0, ready: false });

  const todayKey = useMemo(() => getTodayKey(), []);
  const initialRefDate = parseDateKey(value) || parseDateKey(todayKey)!;

  const [viewYear, setViewYear] = useState(initialRefDate.year);
  const [viewMonth, setViewMonth] = useState(initialRefDate.month);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Sync displayed month when opening
  useEffect(() => {
    if (!open) {
      if (!mounted) {
        setPickingMonthYear(false);
      }
      return;
    }
    const target = parseDateKey(value) || parseDateKey(getTodayKey())!;
    setViewYear(target.year);
    setViewMonth(target.month);
  }, [open, mounted, value]);

  // Viewport-clamped portal positioning
  useLayoutEffect(() => {
    if (!open) {
      if (!mounted) {
        setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      }
      return;
    }
    const update = () => {
      if (!triggerRef.current || !panelRef.current) return;
      setCoords(computeAnchoredPos(triggerRef.current, panelRef.current));
    };
    update();
    const raf = requestAnimationFrame(update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, mounted, pickingMonthYear]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (panelRef.current?.contains(target) || triggerRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('touchstart', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('touchstart', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1;
    const daysInPrevMonth = new Date(prevMonthYear, prevMonthIdx + 1, 0).getDate();
    const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1;

    const cells: Array<{
      key: string;
      day: number;
      inCurrentMonth: boolean;
      disabled: boolean;
    }> = [];

    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const k = toDateKey(prevMonthYear, prevMonthIdx, d);
      cells.push({
        key: k,
        day: d,
        inCurrentMonth: false,
        disabled: Boolean((min && k < min) || (max && k > max)),
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const k = toDateKey(viewYear, viewMonth, d);
      cells.push({
        key: k,
        day: d,
        inCurrentMonth: true,
        disabled: Boolean((min && k < min) || (max && k > max)),
      });
    }

    let nextDay = 1;
    while (cells.length < 42) {
      const k = toDateKey(nextMonthYear, nextMonthIdx, nextDay);
      cells.push({
        key: k,
        day: nextDay,
        inCurrentMonth: false,
        disabled: Boolean((min && k < min) || (max && k > max)),
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth, min, max]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const todayDisabled = Boolean((min && todayKey < min) || (max && todayKey > max));
  const formattedValue = formatThaiDisplayDate(value);

  const variantClasses =
    variant === 'surface'
      ? 'bg-surface/90 border border-line/75 hover:border-ink/35'
      : variant === 'subtle'
      ? 'bg-elevated/70 border border-line/70 hover:border-ink/30'
      : 'field-3d';

  const sizeClasses = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs';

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
        className={`w-full rounded-xl inline-flex items-center justify-between gap-2 text-left transition-all focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${
          open ? 'ring-1 ring-ink/30 border-ink/40' : ''
        } ${className}`}
      >
        <span
          className={`truncate font-medium tabular-nums ${
            formattedValue ? 'text-ink' : 'text-muted/70'
          }`}
        >
          {formattedValue || placeholder}
        </span>
        <CalendarDays className="w-3.5 h-3.5 text-muted shrink-0" />
      </button>

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role={exiting ? undefined : 'listbox'}
            aria-hidden={exiting || undefined}
            data-datepicker-popover={exiting ? undefined : 'true'}
            aria-label={ariaLabel}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: coords.left,
              top: coords.top,
              opacity: coords.ready ? 1 : 0,
            }}
            className={`z-[115] w-[272px] max-w-[calc(100vw-24px)] rounded-2xl menu-3d p-3 text-ink select-none ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            }`}
          >
            {/* Header: Month/Year Switcher + Prev/Next */}
            <div className="flex items-center justify-between gap-1 mb-2.5">
              <button
                type="button"
                onClick={() => setPickingMonthYear((p) => !p)}
                className="inline-flex items-center gap-1 px-2 py-1 -ml-1 rounded-xl text-[13px] font-display font-bold text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
              >
                <span>
                  {THAI_MONTHS_FULL[viewMonth]} {viewYear + 543}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-muted transition-transform duration-150 ${
                    pickingMonthYear ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {!pickingMonthYear ? (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="เดือนก่อนหน้า"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:scale-95 transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="เดือนถัดไป"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:scale-95 transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setViewYear((y) => y - 1)}
                    aria-label="ปีก่อนหน้า"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:scale-95 transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-1.5 text-xs font-semibold tabular-nums text-ink">
                    {viewYear + 543}
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewYear((y) => y + 1)}
                    aria-label="ปีถัดไป"
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] active:scale-95 transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {pickingMonthYear ? (
              /* Quick 3x4 Thai Month Selector */
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {THAI_MONTHS_SHORT.map((label, mIdx) => {
                  const isActiveMonth = mIdx === viewMonth;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        setViewMonth(mIdx);
                        setPickingMonthYear(false);
                      }}
                      className={`h-9 rounded-xl text-xs font-medium transition-all active:scale-95 ${
                        isActiveMonth
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold shadow-sm'
                          : 'text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                {/* Weekday Header */}
                <div className="grid grid-cols-7 gap-0.5 mb-1">
                  {THAI_WEEKDAYS.map((wd) => (
                    <span
                      key={wd}
                      className="h-6 flex items-center justify-center text-[11px] font-semibold text-muted/85"
                    >
                      {wd}
                    </span>
                  ))}
                </div>

                {/* 42-Cell Day Grid */}
                <div className="grid grid-cols-7 gap-0.5">
                  {calendarCells.map((cell) => {
                    const isSelected = value === cell.key;
                    const isToday = todayKey === cell.key;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        disabled={cell.disabled}
                        onClick={() => {
                          onChange(cell.key);
                          setOpen(false);
                        }}
                        className={`h-8 w-8 mx-auto rounded-full text-xs tabular-nums flex items-center justify-center transition-all ${
                          cell.disabled
                            ? 'opacity-25 cursor-not-allowed text-muted'
                            : isSelected
                            ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold shadow-sm'
                            : isToday
                            ? 'ring-1 ring-inset ring-neutral-900/40 dark:ring-white/40 bg-black/[0.04] dark:bg-white/[0.07] text-ink font-semibold hover:bg-black/[0.08] dark:hover:bg-white/[0.12]'
                            : cell.inCurrentMonth
                            ? 'text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.09] active:scale-95'
                            : 'text-muted/35 hover:text-muted/75 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* Footer: Clear + Today */}
            <div className="mt-2.5 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
              {allowClear && value ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                >
                  ล้าง
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                disabled={todayDisabled}
                onClick={() => {
                  onChange(todayKey);
                  setOpen(false);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.09] disabled:opacity-35 transition-colors"
              >
                วันนี้
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

/* ==================== CUSTOM MONOCHROME 3D TIME PICKER ==================== */

export interface TimePickerProps {
  value: string; // "HH:MM" or ""
  onChange: (nextTime: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  disabled?: boolean;
  variant?: 'field' | 'surface' | 'subtle';
  size?: 'sm' | 'md';
  className?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));

export const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  placeholder = 'เวลา',
  ariaLabel = 'เลือกเวลา',
  allowClear = true,
  disabled = false,
  variant = 'field',
  size = 'md',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [coords, setCoords] = useState<PopoverCoords>({ left: 0, top: 0, ready: false });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const activeHourRef = useRef<HTMLButtonElement>(null);
  const activeMinRef = useRef<HTMLButtonElement>(null);

  const [selHour, selMin] = useMemo(() => {
    if (!value || !value.includes(':')) return ['', ''];
    const [h, m] = value.split(':');
    return [pad2(Number(h) || 0), pad2(Number(m) || 0)];
  }, [value]);

  useLayoutEffect(() => {
    if (!open) {
      if (!mounted) {
        setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      }
      return;
    }
    const update = () => {
      if (!triggerRef.current || !panelRef.current) return;
      setCoords(computeAnchoredPos(triggerRef.current, panelRef.current));
    };
    update();
    const raf = requestAnimationFrame(() => {
      update();
      activeHourRef.current?.scrollIntoView({ block: 'center' });
      activeMinRef.current?.scrollIntoView({ block: 'center' });
    });
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (panelRef.current?.contains(target) || triggerRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('touchstart', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('touchstart', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const pickHour = (h: string) => {
    onChange(`${h}:${selMin || '00'}`);
  };

  const pickMinute = (m: string) => {
    const h = selHour || pad2(new Date().getHours());
    onChange(`${h}:${m}`);
  };

  const pickNow = () => {
    const now = new Date();
    onChange(`${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
    setOpen(false);
  };

  const variantClasses =
    variant === 'surface'
      ? 'bg-surface/90 border border-line/75 hover:border-ink/35'
      : variant === 'subtle'
      ? 'bg-elevated/70 border border-line/70 hover:border-ink/30'
      : 'field-3d';

  const sizeClasses = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-xs';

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
        className={`w-full rounded-xl inline-flex items-center justify-between gap-2 text-left transition-all focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${
          open ? 'ring-1 ring-ink/30 border-ink/40' : ''
        } ${className}`}
      >
        <span
          className={`truncate font-mono tabular-nums ${
            value ? 'text-ink font-medium' : 'text-muted/70 font-sans'
          }`}
        >
          {value || placeholder}
        </span>
        <Clock className="w-3.5 h-3.5 text-muted shrink-0" />
      </button>

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role={exiting ? undefined : 'listbox'}
            aria-hidden={exiting || undefined}
            data-datepicker-popover={exiting ? undefined : 'true'}
            aria-label={ariaLabel}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: coords.left,
              top: coords.top,
              opacity: coords.ready ? 1 : 0,
            }}
            className={`z-[115] w-[212px] max-w-[calc(100vw-24px)] rounded-2xl menu-3d p-2.5 text-ink select-none ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            }`}
          >
            <div className="grid grid-cols-2 gap-1.5 mb-1.5 text-center">
              <span className="text-[10.5px] font-semibold text-muted">ชั่วโมง</span>
              <span className="text-[10.5px] font-semibold text-muted">นาที</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div className="h-44 overflow-y-auto chat-scroll space-y-0.5 pr-0.5">
                {HOURS.map((h) => {
                  const active = selHour === h;
                  return (
                    <button
                      key={h}
                      ref={active ? activeHourRef : undefined}
                      type="button"
                      onClick={() => pickHour(h)}
                      className={`w-full h-8 rounded-xl text-xs font-mono tabular-nums flex items-center justify-center transition-all ${
                        active
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold shadow-sm'
                          : 'text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>

              <div className="h-44 overflow-y-auto chat-scroll space-y-0.5 pr-0.5 border-l border-black/[0.06] dark:border-white/[0.08] pl-1.5">
                {MINUTES.map((m) => {
                  const active = selMin === m;
                  return (
                    <button
                      key={m}
                      ref={active ? activeMinRef : undefined}
                      type="button"
                      onClick={() => {
                        pickMinute(m);
                        setOpen(false);
                      }}
                      className={`w-full h-8 rounded-xl text-xs font-mono tabular-nums flex items-center justify-center transition-all ${
                        active
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-bold shadow-sm'
                          : 'text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
              {allowClear && value ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="px-2 py-1 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                >
                  ล้าง
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={pickNow}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.09] transition-colors"
              >
                ตอนนี้
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
