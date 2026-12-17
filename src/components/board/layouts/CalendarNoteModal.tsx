import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignLeft,
  CalendarDays,
  Check,
  Clock,
  Loader2,
  MapPin,
  PanelLeft,
  PictureInPicture2,
  X,
} from 'lucide-react';
import { Post } from '../../../types';
import { POST_COLORS } from '../../../config/constants';
import { useAnimatedPresence } from '../../../hooks/useAnimatedPresence';
import { DatePicker, TimePicker } from '../../ui/DatePicker';

export interface CalendarNotePayload {
  title: string;
  content: string;
  color: string;
  scheduledDate: string;
  scheduledEndDate: string;
  scheduledTime: string;
  scheduledEndTime: string;
  location: string;
}

export interface CalendarLivePreview {
  title: string;
  color: string;
  scheduledDate: string;
  scheduledEndDate: string;
  scheduledTime: string;
}

interface CalendarNoteModalProps {
  isOpen: boolean;
  initialDateKey: string;
  editingPost?: Post | null;
  /** Desktop mode: true = left sidebar, false = modeless draggable floating window (no dark backdrop) */
  docked?: boolean;
  canSwitchMode?: boolean;
  /** Reference to the desktop calendar grid so the left snap preview matches its exact top/left/height */
  dockTargetRef?: React.RefObject<HTMLElement | null>;
  onDockedChange?: (docked: boolean) => void;
  onClose: () => void;
  onSave: (payload: CalendarNotePayload, editingPost?: Post | null) => Promise<void>;
  onDraftPreviewChange?: (preview: CalendarLivePreview | null) => void;
}

function formatThaiDayMonth(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString('th-TH', { weekday: 'long' });
  const month = date.toLocaleDateString('th-TH', { month: 'long' });
  return `${weekday}, ${d} ${month}`;
}

/**
 * Dual-mode Calendar Note Panel (zero dark backdrop, calendar always bright & clickable):
 * - Left Sidebar (default on desktop): sits neatly beside the calendar grid
 * - Draggable Floating Window: drag header rightwards (or click toggle icon) to float & move freely anywhere;
 *   drag back to left edge (with snap preview zone) or click toggle icon to re-dock as left sidebar
 * - Mobile (<md): clean inline panel right inside the page
 */
export const CalendarNoteModal: React.FC<CalendarNoteModalProps> = ({
  isOpen,
  initialDateKey,
  editingPost = null,
  docked = true,
  canSwitchMode = false,
  dockTargetRef,
  onDockedChange,
  onClose,
  onSave,
  onDraftPreviewChange,
}) => {
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(initialDateKey);
  const [endDate, setEndDate] = useState(initialDateKey);
  const [hasTime, setHasTime] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [editingDuration, setEditingDuration] = useState(false);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('sky');
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [leftSnapHot, setLeftSnapHot] = useState(false);
  const [snapZoneRect, setSnapZoneRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [floatPos, setFloatPos] = useState<{ left: number; top: number }>({
    left: 24,
    top: 84,
  });

  const panelRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const hasCustomFloatPosRef = useRef(false);
  const prevOpenRef = useRef(false);
  const prevEditingIdRef = useRef<string | null>(null);

  const isFloatingActive = Boolean(canSwitchMode && !docked);

  // Initialize / reset form on open or edit target switch; if already open in create mode, clicking another day updates only the date
  useEffect(() => {
    if (!isOpen) {
      prevOpenRef.current = false;
      prevEditingIdRef.current = null;
      setIsDragging(false);
      setLeftSnapHot(false);
      onDraftPreviewChange?.(null);
      return;
    }

    const nextEditId = editingPost?.id || null;
    const justOpened = !prevOpenRef.current;
    const switchedEditTarget = prevEditingIdRef.current !== nextEditId;

    prevOpenRef.current = true;
    prevEditingIdRef.current = nextEditId;

    if (justOpened || switchedEditTarget) {
      if (editingPost) {
        const sd = editingPost.scheduledDate || initialDateKey;
        const ed =
          editingPost.scheduledEndDate && editingPost.scheduledEndDate >= sd
            ? editingPost.scheduledEndDate
            : sd;
        setTitle(editingPost.title || '');
        setStartDate(sd);
        setEndDate(ed);
        setHasTime(Boolean(editingPost.scheduledTime));
        setStartTime(editingPost.scheduledTime || '09:00');
        setEndTime(editingPost.scheduledEndTime || '10:00');
        setEditingDuration(false);
        setLocation(editingPost.location || '');
        setDescription(editingPost.content || '');
        setColor(
          POST_COLORS.some((c) => c.id === editingPost.color)
            ? editingPost.color
            : 'sky'
        );
      } else {
        setTitle('');
        setStartDate(initialDateKey);
        setEndDate(initialDateKey);
        setHasTime(false);
        setStartTime('09:00');
        setEndTime('10:00');
        setEditingDuration(false);
        setLocation('');
        setDescription('');
        setColor('sky');
      }
      setColorMenuOpen(false);
      const id = window.setTimeout(() => {
        if (window.innerWidth < 768) {
          panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        titleInputRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => window.clearTimeout(id);
    } else if (!editingPost) {
      setStartDate(initialDateKey);
      setEndDate(initialDateKey);
    }
  }, [isOpen, initialDateKey, editingPost]);

  // Default comfortable floating coordinates when popping out via button (without dark backdrop)
  useLayoutEffect(() => {
    if (!isOpen || !isFloatingActive) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = 388;
    const cardH = panelRef.current?.offsetHeight || 440;

    if (!hasCustomFloatPosRef.current) {
      setFloatPos({
        left: Math.max(24, Math.min(vw - cardW - 24, 96)),
        top: Math.max(76, Math.min(vh - cardH - 24, 112)),
      });
    } else {
      // Clamp within viewport on resize/re-open
      setFloatPos((prev) => ({
        left: Math.max(12, Math.min(vw - cardW - 12, prev.left)),
        top: Math.max(64, Math.min(vh - cardH - 12, prev.top)),
      }));
    }
  }, [isOpen, isFloatingActive]);

  // Emit live "(ไม่มีชื่อ)" preview pill onto the target calendar cell(s) while creating
  useEffect(() => {
    if (!isOpen || editingPost) {
      onDraftPreviewChange?.(null);
      return;
    }
    onDraftPreviewChange?.({
      title: title.trim(),
      color,
      scheduledDate: startDate,
      scheduledEndDate: endDate >= startDate ? endDate : startDate,
      scheduledTime: hasTime ? startTime : '',
    });
  }, [
    isOpen,
    editingPost,
    title,
    color,
    startDate,
    endDate,
    hasTime,
    startTime,
    onDraftPreviewChange,
  ]);

  useEffect(() => {
    return () => {
      onDraftPreviewChange?.(null);
    };
  }, [onDraftPreviewChange]);

  // Escape & outside color menu close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (colorMenuOpen) {
          setColorMenuOpen(false);
          return;
        }
        if (
          document.querySelector('[data-datepicker-popover="true"]') ||
          document.querySelector('[data-modal-dialog="true"]')
        ) {
          return;
        }
        if (!saving) onClose();
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (colorMenuOpen && !colorMenuRef.current?.contains(e.target as Node)) {
        setColorMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [isOpen, colorMenuOpen, saving, onClose]);

  // Smooth drag handler:
  // - From Left Sidebar: drag rightwards to detach smoothly into a floating window under your cursor
  // - From Floating Window: move freely anywhere on screen; drag near left edge to snap back into Left Sidebar
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canSwitchMode || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const rect = panelRef.current?.getBoundingClientRect();
    let currentlyFloating = isFloatingActive;
    let origLeft = rect ? rect.left : floatPos.left;
    let origTop = rect ? rect.top : floatPos.top;
    let snapHot = false;

    const measureCalendarSnapZone = () => {
      const calRect = dockTargetRef?.current?.getBoundingClientRect();
      if (calRect && calRect.height > 80) {
        const nextZone = {
          left: calRect.left,
          top: calRect.top,
          width: calRect.width > 240 && calRect.width < 420 ? calRect.width : 316,
          height: calRect.height,
        };
        setSnapZoneRect(nextZone);
        return nextZone;
      }
      return null;
    };

    let currentZone = currentlyFloating ? measureCalendarSnapZone() : null;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cardW = panelRef.current?.offsetWidth || 388;
      const cardH = panelRef.current?.offsetHeight || 440;

      if (!currentlyFloating) {
        // Pull away from Left Sidebar into floating mode smoothly
        if (dx > 24 || Math.hypot(dx, dy) > 36) {
          currentlyFloating = true;
          hasCustomFloatPosRef.current = true;
          const spawnLeft = Math.max(12, Math.min(vw - 388 - 12, ev.clientX - 110));
          const spawnTop = Math.max(64, Math.min(vh - cardH - 12, ev.clientY - 24));
          origLeft = spawnLeft - dx;
          origTop = spawnTop - dy;
          setFloatPos({ left: spawnLeft, top: spawnTop });
          setIsDragging(true);
          onDockedChange?.(false);
          // Re-measure calendar grid right after sidebar collapses so left edge matches the full calendar
          requestAnimationFrame(() => {
            currentZone = measureCalendarSnapZone();
          });
        }
        return;
      }

      if (!currentZone) {
        currentZone = measureCalendarSnapZone();
      }

      hasCustomFloatPosRef.current = true;
      setIsDragging(true);
      const nextLeft = Math.max(-24, Math.min(vw - cardW - 12, origLeft + dx));
      const nextTop = Math.max(60, Math.min(vh - cardH - 12, origTop + dy));
      setFloatPos({ left: nextLeft, top: nextTop });

      const zoneLeft = currentZone ? currentZone.left : 12;
      const zoneRight = zoneLeft + (currentZone ? currentZone.width : 316);
      const shouldSnap = ev.clientX <= zoneRight - 60 || nextLeft <= zoneLeft + 44;
      snapHot = shouldSnap;
      setLeftSnapHot(shouldSnap);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setIsDragging(false);
      setLeftSnapHot(false);
      setSnapZoneRect(null);

      if (currentlyFloating && snapHot) {
        onDockedChange?.(true);
      } else if (currentlyFloating) {
        setFloatPos((prev) => ({ ...prev, left: Math.max(12, prev.left) }));
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const floatPresence = useAnimatedPresence(isOpen && isFloatingActive, 175);
  const shouldRenderFloating = isFloatingActive && floatPresence.mounted;

  if (!isOpen && !shouldRenderFloating) return null;

  const activeColor = POST_COLORS.find((c) => c.id === color) || POST_COLORS[0];
  const safeEndDate = endDate >= startDate ? endDate : startDate;

  const handleStartDateChange = (next: string) => {
    setStartDate(next);
    if (!endDate || endDate < next) {
      setEndDate(next);
    }
  };

  const handleEndDateChange = (next: string) => {
    if (next < startDate) {
      setStartDate(next);
      setEndDate(next);
    } else {
      setEndDate(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const finalTitle = title.trim() || '(ไม่มีชื่อ)';
    setSaving(true);
    try {
      await onSave(
        {
          title: finalTitle,
          content: description.trim(),
          color,
          scheduledDate: startDate,
          scheduledEndDate: safeEndDate !== startDate ? safeEndDate : '',
          scheduledTime: hasTime ? startTime : '',
          scheduledEndTime: hasTime ? endTime : '',
          location: location.trim(),
        },
        editingPost
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const isMultiDay = safeEndDate !== startDate;
  const durationLabel = `${formatThaiDayMonth(startDate)}  —  ${formatThaiDayMonth(
    safeEndDate
  )}`;

  const panelBody = (
    <>
      {/* Clean Draggable Header Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        title={
          canSwitchMode
            ? isFloatingActive
              ? 'ลากเพื่อขยับหน้าต่าง หรือลากชิดซ้ายเพื่อปักหมุดเป็นแถบข้าง'
              : 'ลากออกมาทางขวาเพื่อเปลี่ยนเป็นหน้าต่างลอย'
            : undefined
        }
        className={`flex items-center justify-between px-4 pt-3.5 pb-2 shrink-0 border-b border-line/55 ${
          canSwitchMode ? 'cursor-grab active:cursor-grabbing select-none' : ''
        }`}
      >
        <div className="inline-flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-xl bg-elevated/90 border border-line/65 flex items-center justify-center shrink-0">
            <CalendarDays className="w-3.5 h-3.5 text-[#3E7872] dark:text-[#79B4AE]" />
          </span>
          <span className="text-xs font-display font-bold text-ink truncate">
            {editingPost ? 'แก้ไขโน้ตในปฏิทิน' : 'เพิ่มโน้ตในปฏิทิน'}
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          {canSwitchMode && onDockedChange && (
            <button
              type="button"
              onClick={() => {
                if (isFloatingActive) {
                  onDockedChange(true);
                } else {
                  hasCustomFloatPosRef.current = false;
                  onDockedChange(false);
                }
              }}
              title={
                isFloatingActive
                  ? 'ปักหมุดเป็นแถบข้างซ้าย'
                  : 'แยกเป็นหน้าต่างลอยที่ขยับย้ายได้'
              }
              aria-label={
                isFloatingActive
                  ? 'ปักหมุดเป็นแถบข้างซ้าย'
                  : 'แยกเป็นหน้าต่างลอยที่ขยับย้ายได้'
              }
              className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
            >
              {isFloatingActive ? (
                <PanelLeft className="w-4 h-4" />
              ) : (
                <PictureInPicture2 className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="ปิดหน้าต่างเพิ่มโน้ต"
            className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="px-4 sm:px-5 pb-4 pt-4 flex flex-col flex-1 min-h-0 justify-between"
      >
        <div className="space-y-4 md:overflow-y-auto pr-0.5 flex-1">
          {/* 1. ชื่อ (Title) */}
          <div className="pl-9">
            <input
              ref={titleInputRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เพิ่มชื่อ"
              disabled={saving}
              className="w-full bg-transparent text-[19px] sm:text-[20px] font-display font-semibold text-ink placeholder:text-muted/60 pb-1.5 border-b-2 border-line/85 focus:border-ink focus:outline-none transition-colors"
            />
          </div>

          {/* 2. ระยะเวลา (Duration: Date Range + Optional Time Range) */}
          <div className="flex items-start gap-3">
            <div className="w-6 pt-1.5 flex justify-center shrink-0 text-muted">
              <Clock className="w-[18px] h-[18px]" />
            </div>

            <div className="flex-1 min-w-0">
              {!editingDuration ? (
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDuration(true)}
                    className="flex-1 min-w-0 text-left rounded-xl px-2.5 py-1.5 -ml-2.5 hover:bg-elevated/70 transition-colors"
                  >
                    <p className="text-[13px] font-medium text-ink leading-snug">
                      {durationLabel}
                    </p>
                    <p className="text-[11.5px] text-muted mt-0.5">
                      {hasTime
                        ? `${startTime}${endTime ? ` – ${endTime}` : ''}${
                            isMultiDay ? ' · หลายวัน' : ''
                          }`
                        : isMultiDay
                        ? 'ตลอดวัน · หลายวัน'
                        : 'ตลอดวัน'}
                    </p>
                  </button>

                  {!hasTime && (
                    <button
                      type="button"
                      onClick={() => {
                        setHasTime(true);
                        setEditingDuration(true);
                      }}
                      className="shrink-0 h-8 px-3 rounded-full border border-line/90 hover:border-ink/40 hover:bg-elevated text-xs font-semibold text-ink transition-colors mt-0.5"
                    >
                      เพิ่มเวลา
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-elevated/55 dark:bg-white/[0.035] border border-line/70 p-2.5 space-y-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted w-9 shrink-0">เริ่ม</span>
                      <div className="flex-1 min-w-0">
                        <DatePicker
                          value={startDate}
                          onChange={(val) => {
                            if (val) handleStartDateChange(val);
                          }}
                          allowClear={false}
                          ariaLabel="วันเริ่มต้น"
                          variant="surface"
                          size="sm"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted w-9 shrink-0">สิ้นสุด</span>
                      <div className="flex-1 min-w-0">
                        <DatePicker
                          value={safeEndDate}
                          min={startDate}
                          onChange={(val) => {
                            if (val) handleEndDateChange(val);
                          }}
                          allowClear={false}
                          ariaLabel="วันสิ้นสุด"
                          variant="surface"
                          size="sm"
                        />
                      </div>
                    </div>
                  </div>

                  {hasTime ? (
                    <div className="space-y-1.5 pt-1 border-t border-line/50">
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                        <TimePicker
                          value={startTime}
                          onChange={(val) => setStartTime(val || '09:00')}
                          allowClear={false}
                          ariaLabel="เวลาเริ่มต้น"
                          variant="surface"
                          size="sm"
                        />
                        <span className="text-xs text-muted">–</span>
                        <TimePicker
                          value={endTime}
                          onChange={(val) => setEndTime(val || '10:00')}
                          allowClear={false}
                          ariaLabel="เวลาสิ้นสุด"
                          variant="surface"
                          size="sm"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setHasTime(false)}
                          className="h-7 px-2.5 rounded-xl text-[11px] font-medium text-muted hover:text-ink hover:bg-surface/80 transition-colors"
                        >
                          เปลี่ยนเป็นตลอดวัน
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[11px] text-muted px-1">ตลอดวัน</span>
                      <button
                        type="button"
                        onClick={() => setHasTime(true)}
                        className="h-7 px-3 rounded-full border border-line/90 hover:border-ink/40 hover:bg-surface text-[11px] font-semibold text-ink transition-colors"
                      >
                        เพิ่มเวลา
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3. สถานที่ (Location) */}
          <div className="flex items-center gap-3">
            <div className="w-6 flex justify-center shrink-0 text-muted">
              <MapPin className="w-[18px] h-[18px]" />
            </div>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="เพิ่มสถานที่"
              disabled={saving}
              className="flex-1 min-w-0 rounded-xl px-2.5 py-2 -ml-2.5 bg-transparent hover:bg-elevated/60 focus:bg-elevated/85 text-[13.5px] text-ink placeholder:text-muted/75 focus:outline-none transition-colors"
            />
          </div>

          {/* 4. คำอธิบาย (Description) */}
          <div className="flex items-start gap-3">
            <div className="w-6 pt-2 flex justify-center shrink-0 text-muted">
              <AlignLeft className="w-[18px] h-[18px]" />
            </div>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เพิ่มคำอธิบาย"
              rows={isFloatingActive ? 4 : 5}
              disabled={saving}
              className="flex-1 min-w-0 rounded-xl px-2.5 py-2 -ml-2.5 bg-transparent hover:bg-elevated/60 focus:bg-elevated/85 text-[13.5px] text-ink placeholder:text-muted/75 focus:outline-none transition-colors resize-none leading-relaxed"
            />
          </div>
        </div>

        {/* Footer: Subtle Color Swatch + บันทึก Pill */}
        <div className="flex items-center justify-between gap-2 pt-3 mt-4 border-t border-line/65 shrink-0">
          <div ref={colorMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setColorMenuOpen((o) => !o)}
              aria-label="เลือกสีโน้ต"
              title={`สีโน้ต: ${activeColor.name}`}
              className="inline-flex items-center gap-2 h-8 px-2.5 rounded-full hover:bg-elevated transition-colors text-xs text-muted hover:text-ink"
            >
              <span
                className="w-4 h-4 rounded-full ring-1 ring-black/15 dark:ring-white/20 shrink-0"
                style={{
                  background: `linear-gradient(180deg, ${activeColor.swatchTop}, ${activeColor.swatchBottom})`,
                }}
              />
              <span className="text-[11.5px] font-medium">สีโน้ต</span>
            </button>

            {colorMenuOpen && (
              <div className="absolute left-0 bottom-full mb-2 z-[95] rounded-2xl menu-3d p-2.5 w-[216px] animate-scale-in">
                <div className="grid grid-cols-6 gap-2">
                  {POST_COLORS.map((c) => {
                    const selected = color === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setColor(c.id);
                          setColorMenuOpen(false);
                        }}
                        title={c.name}
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                          selected
                            ? 'ring-2 ring-ink ring-offset-2 ring-offset-popover scale-105'
                            : ''
                        }`}
                        style={{
                          background: `linear-gradient(180deg, ${c.swatchTop}, ${c.swatchBottom})`,
                        }}
                      >
                        {selected && <Check className="w-3 h-3 text-white drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-9 px-6 rounded-full btn-3d btn-3d-primary text-xs font-display font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{editingPost ? 'อัปเดต' : 'บันทึก'}</span>
          </button>
        </div>
      </form>
    </>
  );

  // =========================================================================
  // MODELESS DRAGGABLE FLOATING WINDOW (No dark backdrop — calendar stays 100% clickable!)
  // =========================================================================
  if (shouldRenderFloating && typeof document !== 'undefined') {
    const isFloatExiting = floatPresence.exiting;
    return createPortal(
      <>
        {/* Left-Edge Snap Drop Zone (exact top/left/width/height aligned to the left sidebar column!) */}
        {isDragging && snapZoneRect && (
          <div
            aria-hidden="true"
            style={{
              left: snapZoneRect.left,
              top: snapZoneRect.top,
              width: snapZoneRect.width,
              height: snapZoneRect.height,
            }}
            className={`pointer-events-none fixed z-[74] rounded-2xl border-2 transition-[background-color,border-color,opacity,transform,box-shadow] duration-150 flex flex-col items-center justify-center gap-2.5 ${
              leftSnapHot
                ? 'opacity-100 scale-100 bg-[#4F78B8]/[0.16] dark:bg-[#6094E0]/[0.20] border-[#4F78B8]/70 dark:border-[#78AAEE]/75 backdrop-blur-[2px] shadow-[0_0_32px_-8px_rgba(79,120,184,0.4)]'
                : 'opacity-70 scale-[0.99] bg-ink/[0.03] dark:bg-white/[0.03] border-dashed border-ink/25 dark:border-white/20'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                leftSnapHot
                  ? 'bg-[#4F78B8]/20 dark:bg-[#78AAEE]/25 text-[#355A94] dark:text-[#A9C9F5]'
                  : 'bg-elevated/80 text-muted'
              }`}
            >
              <PanelLeft className="w-5 h-5" />
            </div>
            <span
              className={`text-xs font-display font-bold px-3 py-1 rounded-full transition-colors ${
                leftSnapHot
                  ? 'bg-[#4F78B8]/20 dark:bg-[#78AAEE]/25 text-[#27487A] dark:text-[#CFE2FB]'
                  : 'text-muted'
              }`}
            >
              {leftSnapHot ? 'ปล่อยเพื่อปักหมุดเป็นแถบข้างซ้าย' : 'ลากมาชิดซ้ายเพื่อปักหมุดแถบข้าง'}
            </span>
          </div>
        )}

        <div
          ref={panelRef}
          role={isFloatExiting ? undefined : 'dialog'}
          aria-modal="false"
          aria-hidden={isFloatExiting || undefined}
          aria-label={editingPost ? 'แก้ไขโน้ตในปฏิทิน' : 'เพิ่มโน้ตในปฏิทิน'}
          style={{
            position: 'fixed',
            left: floatPos.left,
            top: floatPos.top,
          }}
          className={`z-[75] w-[388px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-84px)] rounded-2xl calendar-glass-float text-ink flex flex-col overflow-visible ${
            isFloatExiting
              ? 'animate-scale-out pointer-events-none'
              : isDragging
              ? 'scale-[0.985] shadow-2xl'
              : 'animate-scale-in'
          } ${leftSnapHot ? 'opacity-90' : ''} transition-[transform,opacity] duration-150`}
        >
          {panelBody}
        </div>
      </>,
      document.body
    );
  }

  // =========================================================================
  // LEFT SIDEBAR (Desktop — fills the exact viewport-fitted sidebar slot) / INLINE PANEL (Mobile)
  // =========================================================================
  return (
    <div
      ref={panelRef}
      role="region"
      aria-label={editingPost ? 'แก้ไขโน้ตในปฏิทิน' : 'เพิ่มโน้ตในปฏิทิน'}
      className="w-full h-full min-h-0 rounded-2xl calendar-glass text-ink flex flex-col animate-scale-in origin-top md:origin-left"
    >
      {panelBody}
    </div>
  );
};
