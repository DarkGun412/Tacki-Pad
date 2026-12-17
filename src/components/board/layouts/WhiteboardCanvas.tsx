import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Circle,
  Download,
  Eraser,
  Hand,
  Highlighter,
  Maximize2,
  Minus,
  PaintBucket,
  Pen,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WhiteboardElement, WhiteboardTool } from '../../../types';
import { useTheme } from '../../../contexts/ThemeContext';
import { useToast } from '../../../contexts/ToastContext';
import { Tooltip } from '../../ui/Tooltip';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { CustomColorPicker } from '../../ui/CustomColorPicker';
import { useAnimatedPresence } from '../../../hooks/useAnimatedPresence';

interface WhiteboardCanvasProps {
  boardTitle: string;
  elements: WhiteboardElement[];
  canEdit: boolean;
  currentUserId?: string;
  currentUserName?: string;
  hasCustomBackground?: boolean;
  /** Place the floating drawing dock at top-center when BoardToolbar is docked at the bottom edge */
  placeDockTop?: boolean;
  onSaveElements: (nextElements: WhiteboardElement[]) => Promise<void> | void;
}

const MAX_WHITEBOARD_ELEMENTS = 650;
const MAX_HISTORY = 40;
const MIN_SCALE = 0.4;
const MAX_SCALE = 3;
const MIN_STROKE_WIDTH = 1;
const MAX_STROKE_WIDTH = 36;

function computeTextFontSize(strokeWidth: number): number {
  return Math.round(12 + strokeWidth * 1.15);
}

interface PaletteColor {
  id: string;
  label: string;
  swatchLight: string;
  swatchDark: string;
}

const STUDIO_PALETTE: PaletteColor[] = [
  { id: 'ink', label: 'หมึกหลัก (ปรับตามธีม)', swatchLight: '#171717', swatchDark: '#F5F5F5' },
  { id: '#EF4444', label: 'แดง', swatchLight: '#EF4444', swatchDark: '#F87171' },
  { id: '#F97316', label: 'ส้ม', swatchLight: '#F97316', swatchDark: '#FB923C' },
  { id: '#EAB308', label: 'เหลือง', swatchLight: '#CA8A04', swatchDark: '#FACC15' },
  { id: '#22C55E', label: 'เขียว', swatchLight: '#16A34A', swatchDark: '#4ADE80' },
  { id: '#06B6D4', label: 'ฟ้าอมเขียว', swatchLight: '#0891B2', swatchDark: '#22D3EE' },
  { id: '#3B82F6', label: 'น้ำเงิน', swatchLight: '#2563EB', swatchDark: '#60A5FA' },
  { id: '#8B5CF6', label: 'ม่วง', swatchLight: '#7C3AED', swatchDark: '#A78BFA' },
  { id: '#EC4899', label: 'ชมพู', swatchLight: '#DB2777', swatchDark: '#F472B6' },
];

const WHITEBOARD_PICKER_SWATCHES = [
  { hex: '#171717', name: 'ดำหมึก' },
  { hex: '#FFFFFF', name: 'ขาวบริสุทธิ์' },
  { hex: '#EF4444', name: 'แดงสด' },
  { hex: '#F97316', name: 'ส้มอุ่น' },
  { hex: '#EAB308', name: 'เหลืองทอง' },
  { hex: '#22C55E', name: 'เขียวใบไม้' },
  { hex: '#3B82F6', name: 'น้ำเงินฟ้า' },
  { hex: '#8B5CF6', name: 'ม่วงลาเวนเดอร์' },
];

const TOOLS: Array<{
  id: WhiteboardTool;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
  editOnly?: boolean;
}> = [
  { id: 'pen', label: 'ปากกา', shortcut: 'P', icon: Pen, editOnly: true },
  { id: 'highlighter', label: 'ไฮไลต์', shortcut: 'H', icon: Highlighter, editOnly: true },
  { id: 'line', label: 'เส้นตรง', shortcut: 'L', icon: Minus, editOnly: true },
  { id: 'arrow', label: 'ลูกศร', shortcut: 'A', icon: ArrowUpRight, editOnly: true },
  { id: 'rect', label: 'สี่เหลี่ยม', shortcut: 'R', icon: Square, editOnly: true },
  { id: 'ellipse', label: 'วงกลม', shortcut: 'O', icon: Circle, editOnly: true },
  { id: 'text', label: 'ข้อความ', shortcut: 'T', icon: Type, editOnly: true },
  { id: 'eraser', label: 'ยางลบ', shortcut: 'E', icon: Eraser, editOnly: true },
  { id: 'hand', label: 'เลื่อนกระดาน', shortcut: 'Space', icon: Hand },
];

function resolveStrokeColor(color: string, isDark: boolean): string {
  if (color === 'ink') return isDark ? '#F5F5F5' : '#171717';
  const entry = STUDIO_PALETTE.find((p) => p.id === color);
  if (entry) return isDark ? entry.swatchDark : entry.swatchLight;
  return color;
}

function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

/** Ramer-Douglas-Peucker simplification for crisp, compact Firestore strokes */
function simplifyFlatPoints(pts: number[], epsilon = 1.0): number[] {
  const count = Math.floor(pts.length / 2);
  if (count <= 2) return pts.map(roundHalf);

  const sqEps = epsilon * epsilon;
  const keep = new Uint8Array(count);
  keep[0] = 1;
  keep[count - 1] = 1;

  const stack: Array<[number, number]> = [[0, count - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    let maxSqDist = 0;
    let index = start;
    const ax = pts[start * 2];
    const ay = pts[start * 2 + 1];
    const bx = pts[end * 2];
    const by = pts[end * 2 + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    for (let i = start + 1; i < end; i++) {
      const px = pts[i * 2];
      const py = pts[i * 2 + 1];
      let sqDist: number;
      if (lenSq === 0) {
        const vx = px - ax;
        const vy = py - ay;
        sqDist = vx * vx + vy * vy;
      } else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
        const projX = ax + t * dx;
        const projY = ay + t * dy;
        const vx = px - projX;
        const vy = py - projY;
        sqDist = vx * vx + vy * vy;
      }
      if (sqDist > maxSqDist) {
        maxSqDist = sqDist;
        index = i;
      }
    }

    if (maxSqDist > sqEps) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }

  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    if (keep[i]) {
      out.push(roundHalf(pts[i * 2]), roundHalf(pts[i * 2 + 1]));
    }
  }
  return out;
}

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function getElementBounds(el: WhiteboardElement): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if ((el.kind === 'pen' || el.kind === 'highlighter') && el.points && el.points.length >= 2) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < el.points.length; i += 2) {
      const px = el.points[i];
      const py = el.points[i + 1];
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const pad = Math.max(6, el.strokeWidth);
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }

  const x = el.x ?? 0;
  const y = el.y ?? 0;
  if (el.kind === 'text') {
    const fontSize = el.fontSize || 18;
    const lines = (el.text || '').split('\n');
    const longest = lines.reduce((m, l) => Math.max(m, l.length), 1);
    const estW = Math.max(40, longest * fontSize * 0.62);
    const estH = Math.max(fontSize * 1.4, lines.length * fontSize * 1.38);
    return { minX: x - 4, minY: y - 4, maxX: x + estW + 8, maxY: y + estH + 4 };
  }

  const w = el.w ?? 0;
  const h = el.h ?? 0;
  const pad = Math.max(8, el.strokeWidth);
  return {
    minX: Math.min(x, x + w) - pad,
    minY: Math.min(y, y + h) - pad,
    maxX: Math.max(x, x + w) + pad,
    maxY: Math.max(y, y + h) + pad,
  };
}

function hitTestElement(
  el: WhiteboardElement,
  wx: number,
  wy: number,
  eraserRadius: number
): boolean {
  const b = getElementBounds(el);
  if (
    wx < b.minX - eraserRadius ||
    wx > b.maxX + eraserRadius ||
    wy < b.minY - eraserRadius ||
    wy > b.maxY + eraserRadius
  ) {
    return false;
  }

  if ((el.kind === 'pen' || el.kind === 'highlighter') && el.points && el.points.length >= 2) {
    const hitDist = eraserRadius + (el.kind === 'highlighter' ? el.strokeWidth * 1.2 : el.strokeWidth / 2) + 4;
    if (el.points.length === 2) {
      return Math.hypot(wx - el.points[0], wy - el.points[1]) <= hitDist;
    }
    for (let i = 0; i < el.points.length - 2; i += 2) {
      if (
        distToSegment(
          wx,
          wy,
          el.points[i],
          el.points[i + 1],
          el.points[i + 2],
          el.points[i + 3]
        ) <= hitDist
      ) {
        return true;
      }
    }
    return false;
  }

  const x = el.x ?? 0;
  const y = el.y ?? 0;
  const w = el.w ?? 0;
  const h = el.h ?? 0;

  if (el.kind === 'line' || el.kind === 'arrow') {
    return distToSegment(wx, wy, x, y, x + w, y + h) <= eraserRadius + el.strokeWidth / 2 + 6;
  }

  if (el.kind === 'rect') {
    const left = Math.min(x, x + w);
    const right = Math.max(x, x + w);
    const top = Math.min(y, y + h);
    const bottom = Math.max(y, y + h);
    if (el.filled && wx >= left && wx <= right && wy >= top && wy <= bottom) return true;
    const hitDist = eraserRadius + el.strokeWidth / 2 + 5;
    return (
      distToSegment(wx, wy, left, top, right, top) <= hitDist ||
      distToSegment(wx, wy, right, top, right, bottom) <= hitDist ||
      distToSegment(wx, wy, right, bottom, left, bottom) <= hitDist ||
      distToSegment(wx, wy, left, bottom, left, top) <= hitDist
    );
  }

  if (el.kind === 'ellipse') {
    const rx = Math.max(4, Math.abs(w) / 2);
    const ry = Math.max(4, Math.abs(h) / 2);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const norm = Math.hypot((wx - cx) / rx, (wy - cy) / ry);
    if (el.filled && norm <= 1.05) return true;
    const tol = (eraserRadius + el.strokeWidth / 2 + 6) / Math.min(rx, ry);
    return Math.abs(norm - 1) <= Math.max(0.14, tol);
  }

  if (el.kind === 'text') {
    return wx >= b.minX && wx <= b.maxX && wy >= b.minY && wy <= b.maxY;
  }

  return false;
}

function drawElement(
  ctx: CanvasRenderingContext2D,
  el: WhiteboardElement,
  isDark: boolean,
  dimmed = false
) {
  const strokeColor = resolveStrokeColor(el.color, isDark);
  const baseOpacity = el.opacity ?? (el.kind === 'highlighter' ? 0.34 : 1);

  ctx.save();
  ctx.globalAlpha = dimmed ? baseOpacity * 0.25 : baseOpacity;
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if ((el.kind === 'pen' || el.kind === 'highlighter') && el.points && el.points.length >= 2) {
    const pts = el.points;
    const width =
      el.kind === 'highlighter' ? Math.max(8, el.strokeWidth * 2.2) : el.strokeWidth;
    ctx.lineWidth = width;
    if (pts.length === 2) {
      ctx.beginPath();
      ctx.arc(pts[0], pts[1], width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (pts.length === 4) {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.lineTo(pts[2], pts[3]);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length - 2; i += 2) {
        const midX = (pts[i] + pts[i + 2]) / 2;
        const midY = (pts[i + 1] + pts[i + 3]) / 2;
        ctx.quadraticCurveTo(pts[i], pts[i + 1], midX, midY);
      }
      const lastIdx = pts.length - 2;
      ctx.lineTo(pts[lastIdx], pts[lastIdx + 1]);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const x = el.x ?? 0;
  const y = el.y ?? 0;
  const w = el.w ?? 0;
  const h = el.h ?? 0;
  ctx.lineWidth = el.strokeWidth;

  if (el.kind === 'line' || el.kind === 'arrow') {
    const x2 = x + w;
    const y2 = y + h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (el.kind === 'arrow') {
      const len = Math.hypot(w, h);
      if (len > 4) {
        const angle = Math.atan2(h, w);
        const headLen = Math.min(22, Math.max(10, el.strokeWidth * 3.2));
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(angle - Math.PI / 6),
          y2 - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(x2, y2);
        ctx.lineTo(
          x2 - headLen * Math.cos(angle + Math.PI / 6),
          y2 - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (el.kind === 'rect') {
    const left = Math.min(x, x + w);
    const top = Math.min(y, y + h);
    const rw = Math.abs(w);
    const rh = Math.abs(h);
    const radius = Math.min(12, rw / 4, rh / 4);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(left, top, rw, rh, radius);
    } else {
      ctx.rect(left, top, rw, rh);
    }
    if (el.filled) {
      ctx.save();
      ctx.globalAlpha = (dimmed ? 0.25 : 1) * 0.14;
      ctx.fill();
      ctx.restore();
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (el.kind === 'ellipse') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = Math.max(1, Math.abs(w) / 2);
    const ry = Math.max(1, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    if (el.filled) {
      ctx.save();
      ctx.globalAlpha = (dimmed ? 0.25 : 1) * 0.14;
      ctx.fill();
      ctx.restore();
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (el.kind === 'text' && el.text) {
    const fontSize = el.fontSize || 18;
    ctx.font = `600 ${fontSize}px "IBM Plex Sans Thai", system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    const lines = el.text.split('\n');
    const lineHeight = fontSize * 1.38;
    lines.forEach((line, idx) => {
      ctx.fillText(line, x, y + idx * lineHeight);
    });
  }

  ctx.restore();
}

function makeElementId(): string {
  return `wb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export const WhiteboardCanvas: React.FC<WhiteboardCanvasProps> = ({
  boardTitle,
  elements: remoteElements,
  canEdit,
  currentUserId,
  currentUserName,
  hasCustomBackground = false,
  placeDockTop = false,
  onSaveElements,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { showToast } = useToast();

  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [localElements, setLocalElements] = useState<WhiteboardElement[]>(remoteElements);
  const localElementsRef = useRef<WhiteboardElement[]>(remoteElements);
  localElementsRef.current = localElements;

  // Keep local state in sync with real-time Firestore snapshot updates
  useEffect(() => {
    setLocalElements(remoteElements);
  }, [remoteElements]);

  const [tool, setTool] = useState<WhiteboardTool>(canEdit ? 'pen' : 'hand');
  const [color, setColor] = useState<string>('ink');
  const [strokeWidth, setStrokeWidth] = useState<number>(4);
  const [filledShape, setFilledShape] = useState<boolean>(false);
  const [stylePopoverOpen, setStylePopoverOpen] = useState<boolean>(false);
  const stylePopoverPresence = useAnimatedPresence(stylePopoverOpen, 145);
  const styleTriggerRef = useRef<HTMLButtonElement>(null);
  const stylePopoverRef = useRef<HTMLDivElement>(null);
  const dockScrollRef = useRef<HTMLDivElement>(null);
  const [stylePopoverPos, setStylePopoverPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
    ready: boolean;
  }>({ top: 0, left: 0, openUp: true, arrowLeft: 140, ready: false });
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);

  // Camera state (world pan + zoom)
  const [camera, setCamera] = useState<{ x: number; y: number; scale: number }>({
    x: 0,
    y: 0,
    scale: 1,
  });
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Undo / Redo stacks for this session
  const [undoStack, setUndoStack] = useState<WhiteboardElement[][]>([]);
  const [redoStack, setRedoStack] = useState<WhiteboardElement[][]>([]);

  // Spacebar temporary hand pan
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const isSpaceHeldRef = useRef(false);
  const [isPanning, setIsPanning] = useState(false);

  // Inline text editor state
  const [textDraft, setTextDraft] = useState<{
    worldX: number;
    worldY: number;
    value: string;
  } | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement>(null);

  // Active live interaction refs (never trigger React re-renders per pointermove!)
  const draftElRef = useRef<WhiteboardElement | null>(null);
  const erasedIdsRef = useRef<Set<string>>(new Set());
  const eraserCursorRef = useRef<{ x: number; y: number } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    active: boolean;
    startDist: number;
    startScale: number;
    lastMidX: number;
    lastMidY: number;
  }>({ active: false, startDist: 0, startScale: 1, lastMidX: 0, lastMidY: 0 });
  const panDragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startCamX: number;
    startCamY: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, startCamX: 0, startCamY: 0 });
  const drawPointerIdRef = useRef<number | null>(null);
  const shiftHeldRef = useRef<boolean>(false);

  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const onSaveRef = useRef(onSaveElements);
  onSaveRef.current = onSaveElements;

  // Anchor floating style popover directly to the Color/Size trigger button
  useLayoutEffect(() => {
    if (!stylePopoverOpen) {
      if (!stylePopoverPresence.mounted) {
        setStylePopoverPos((p) => (p.ready ? { ...p, ready: false } : p));
      }
      return;
    }

    const updatePos = () => {
      const trigger = styleTriggerRef.current;
      const pop = stylePopoverRef.current;
      if (!trigger || !pop) return;

      const rect = trigger.getBoundingClientRect();
      const popW = pop.offsetWidth || 280;
      const popH = pop.offsetHeight || 260;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 12;

      const preferUp = !placeDockTop;
      const spaceAbove = rect.top - pad;
      const spaceBelow = vh - rect.bottom - pad;
      const openUp = preferUp
        ? spaceAbove >= popH || spaceAbove >= spaceBelow
        : !(spaceBelow >= popH || spaceBelow >= spaceAbove);

      const top = openUp
        ? Math.max(pad, rect.top - popH - 12)
        : Math.min(vh - popH - pad, rect.bottom + 12);
      const centerX = rect.left + rect.width / 2;
      const left = Math.max(pad, Math.min(vw - popW - pad, centerX - popW / 2));
      const arrowLeft = Math.max(20, Math.min(popW - 20, centerX - left));

      setStylePopoverPos({ top, left, openUp, arrowLeft, ready: true });
    };

    updatePos();
    const raf = window.requestAnimationFrame(updatePos);
    const dockEl = dockScrollRef.current;
    window.addEventListener('resize', updatePos);
    dockEl?.addEventListener('scroll', updatePos, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePos);
      dockEl?.removeEventListener('scroll', updatePos);
    };
  }, [stylePopoverOpen, stylePopoverPresence.mounted, placeDockTop, tool]);

  // Close style popover cleanly on outside click or Escape (respecting nested CustomColorPicker)
  useEffect(() => {
    if (!stylePopoverOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        styleTriggerRef.current?.contains(target) ||
        stylePopoverRef.current?.contains(target) ||
        target.closest('[data-color-popover="true"]')
      ) {
        return;
      }
      setStylePopoverOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[data-color-popover="true"]')) {
        setStylePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [stylePopoverOpen]);

  // Ensure read-only viewers stay in Hand mode
  useEffect(() => {
    if (!canEdit && tool !== 'hand') {
      setTool('hand');
    }
  }, [canEdit, tool]);

  // Focus text input when opened
  useEffect(() => {
    if (textDraft) {
      window.requestAnimationFrame(() => textInputRef.current?.focus());
    }
  }, [textDraft !== null]);

  // Track exact container size
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const sync = () => {
      setViewportSize({ w: el.clientWidth, h: el.clientHeight });
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    window.addEventListener('resize', sync);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, []);

  // Core 60–120fps Canvas redraw function
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = viewportSize;
    if (w <= 0 || h <= 0) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cam = cameraRef.current;

    // Subtle dot grid on bare board backgrounds so panning & zooming feels grounded
    if (!hasCustomBackground) {
      const gridGap = 28 * cam.scale;
      if (gridGap >= 11) {
        const offsetX = ((cam.x % gridGap) + gridGap) % gridGap;
        const offsetY = ((cam.y % gridGap) + gridGap) % gridGap;
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.085)';
        const dotR = Math.max(0.85, Math.min(1.35, cam.scale));
        for (let gx = offsetX; gx < w; gx += gridGap) {
          for (let gy = offsetY; gy < h; gy += gridGap) {
            ctx.beginPath();
            ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.scale, cam.scale);

    const elementsToDraw = localElementsRef.current;
    const erasingSet = erasedIdsRef.current;
    for (let i = 0; i < elementsToDraw.length; i++) {
      const el = elementsToDraw[i];
      drawElement(ctx, el, isDark, erasingSet.has(el.id));
    }

    if (draftElRef.current) {
      drawElement(ctx, draftElRef.current, isDark, false);
    }

    ctx.restore();

    // Draw crisp eraser ring cursor when hovering in eraser mode
    if (tool === 'eraser' && eraserCursorRef.current && !isSpaceHeldRef.current) {
      const { x: sx, y: sy } = eraserCursorRef.current;
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 14, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(248,113,113,0.9)' : 'rgba(239,68,68,0.85)';
      ctx.fillStyle = isDark ? 'rgba(248,113,113,0.14)' : 'rgba(239,68,68,0.1)';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }, [viewportSize, isDark, hasCustomBackground, tool]);

  useEffect(() => {
    redraw();
  }, [redraw, localElements, camera]);

  const commitNextElements = useCallback(
    (nextElements: WhiteboardElement[], recordUndo = true) => {
      const prev = localElementsRef.current;
      if (recordUndo) {
        setUndoStack((stack) => [...stack.slice(-(MAX_HISTORY - 1)), prev]);
        setRedoStack([]);
      }
      localElementsRef.current = nextElements;
      setLocalElements(nextElements);
      void Promise.resolve(onSaveRef.current(nextElements)).catch(() => {
        showToast({
          type: 'error',
          title: 'บันทึกภาพวาดไม่สำเร็จ',
          description: 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองอีกครั้ง',
        });
      });
    },
    [showToast]
  );

  const handleUndo = useCallback(() => {
    if (!canEdit || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    const current = localElementsRef.current;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-(MAX_HISTORY - 1)), current]);
    commitNextElements(previous, false);
  }, [canEdit, undoStack, commitNextElements]);

  const handleRedo = useCallback(() => {
    if (!canEdit || redoStack.length === 0) return;
    const restored = redoStack[redoStack.length - 1];
    const current = localElementsRef.current;
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-(MAX_HISTORY - 1)), current]);
    commitNextElements(restored, false);
  }, [canEdit, redoStack, commitNextElements]);

  const commitTextDraft = useCallback(() => {
    if (!textDraft) return;
    const trimmed = textDraft.value.trim();
    const { worldX, worldY } = textDraft;
    setTextDraft(null);
    if (!trimmed || !canEdit) return;
    if (localElementsRef.current.length >= MAX_WHITEBOARD_ELEMENTS) {
      showToast({
        type: 'warning',
        title: 'กระดานวาดรูปมีองค์ประกอบเต็มขีดจำกัดแล้ว',
        description: 'ลองลบเส้นที่ไม่ใช้ หรือส่งออกเป็นภาพแล้วล้างกระดาน',
      });
      return;
    }
    const fontSize = computeTextFontSize(strokeWidth);
    const nextEl: WhiteboardElement = {
      id: makeElementId(),
      kind: 'text',
      color,
      strokeWidth,
      x: roundHalf(worldX),
      y: roundHalf(worldY),
      text: trimmed,
      fontSize,
      authorId: currentUserId,
      authorName: currentUserName,
      createdAt: Date.now(),
    };
    commitNextElements([...localElementsRef.current, nextEl], true);
  }, [textDraft, canEdit, strokeWidth, color, currentUserId, currentUserName, commitNextElements, showToast]);

  // Keyboard shortcuts (tools, Space pan, Shift snap, Ctrl+Z / Ctrl+Y)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
        return true;
      }
      return Boolean(document.querySelector('[data-modal-dialog="true"]'));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = true;
      if (isTypingTarget(e.target)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const el = e.target as HTMLElement | null;
        if (el && (el.tagName === 'BUTTON' || el.tagName === 'A')) return;
        e.preventDefault();
        if (!isSpaceHeldRef.current) {
          isSpaceHeldRef.current = true;
          setIsSpaceHeld(true);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey || !canEdit) return;
      if (e.key === '[') {
        setStrokeWidth((w) => Math.max(MIN_STROKE_WIDTH, w - (w > 10 ? 2 : 1)));
        return;
      }
      if (e.key === ']') {
        setStrokeWidth((w) => Math.min(MAX_STROKE_WIDTH, w + (w >= 10 ? 2 : 1)));
        return;
      }
      const key = e.key.toLowerCase();
      const map: Record<string, WhiteboardTool> = {
        p: 'pen',
        h: 'highlighter',
        l: 'line',
        a: 'arrow',
        r: 'rect',
        o: 'ellipse',
        t: 'text',
        e: 'eraser',
        v: 'hand',
      };
      if (map[key]) {
        setTool(map[key]);
        setStylePopoverOpen(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shiftHeldRef.current = false;
      if (e.code === 'Space' && isSpaceHeldRef.current) {
        isSpaceHeldRef.current = false;
        setIsSpaceHeld(false);
      }
    };

    const onBlur = () => {
      shiftHeldRef.current = false;
      if (isSpaceHeldRef.current) {
        isSpaceHeldRef.current = false;
        setIsSpaceHeld(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [canEdit, handleUndo, handleRedo]);

  // Smooth Ctrl+Wheel / Trackpad zoom & normal wheel pan (non-passive)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cam = cameraRef.current;

      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0045);
        const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, cam.scale * factor));
        const wx = (sx - cam.x) / cam.scale;
        const wy = (sy - cam.y) / cam.scale;
        const nextCam = {
          scale: Math.round(nextScale * 1000) / 1000,
          x: sx - wx * nextScale,
          y: sy - wy * nextScale,
        };
        cameraRef.current = nextCam;
        setCamera(nextCam);
        return;
      }

      const dx = e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const dy = e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) ? 0 : e.deltaY;
      const nextCam = {
        ...cam,
        x: cam.x - dx,
        y: cam.y - dy,
      };
      cameraRef.current = nextCam;
      setCamera(nextCam);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  const toLocalScreen = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { sx: 0, sy: 0 };
    return { sx: clientX - rect.left, sy: clientY - rect.top };
  };

  const toWorld = (sx: number, sy: number) => {
    const cam = cameraRef.current;
    return {
      wx: (sx - cam.x) / cam.scale,
      wy: (sy - cam.y) / cam.scale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stylePopoverOpen) setStylePopoverOpen(false);
    if (textDraft) {
      commitTextDraft();
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const { sx, sy } = toLocalScreen(e.clientX, e.clientY);
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });

    // Two-finger touch pinch-zoom + pan
    if (e.pointerType === 'touch' && activePointersRef.current.size === 2) {
      // Cancel any in-progress 1-finger stroke started right before 2nd finger landed
      draftElRef.current = null;
      drawPointerIdRef.current = null;
      erasedIdsRef.current.clear();
      const [p0, p1] = Array.from(activePointersRef.current.values());
      pinchStateRef.current = {
        active: true,
        startDist: Math.max(10, Math.hypot(p1.x - p0.x, p1.y - p0.y)),
        startScale: cameraRef.current.scale,
        lastMidX: (p0.x + p1.x) / 2,
        lastMidY: (p0.y + p1.y) / 2,
      };
      redraw();
      return;
    }

    // Hand tool, Space+Drag, or Middle mouse button -> smooth pan
    if (
      tool === 'hand' ||
      isSpaceHeldRef.current ||
      e.button === 1 ||
      (!canEdit && e.button === 0)
    ) {
      e.preventDefault();
      panDragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: sx,
        startY: sy,
        startCamX: cameraRef.current.x,
        startCamY: cameraRef.current.y,
      };
      setIsPanning(true);
      return;
    }

    if (e.button !== 0 || !canEdit) return;

    const { wx, wy } = toWorld(sx, sy);

    if (tool === 'text') {
      setTextDraft({ worldX: wx, worldY: wy, value: '' });
      return;
    }

    if (tool === 'eraser') {
      drawPointerIdRef.current = e.pointerId;
      erasedIdsRef.current.clear();
      eraserCursorRef.current = { x: sx, y: sy };
      const radius = 14 / cameraRef.current.scale;
      for (const el of localElementsRef.current) {
        if (hitTestElement(el, wx, wy, radius)) {
          erasedIdsRef.current.add(el.id);
        }
      }
      redraw();
      return;
    }

    if (localElementsRef.current.length >= MAX_WHITEBOARD_ELEMENTS) {
      showToast({
        type: 'warning',
        title: 'กระดานวาดรูปมีเส้นและรูปทรงครบขีดจำกัดแล้ว',
        description: 'ใช้ยางลบลบบางส่วน หรือบันทึกเป็น PNG แล้วล้างกระดาน',
      });
      return;
    }

    drawPointerIdRef.current = e.pointerId;

    if (tool === 'pen' || tool === 'highlighter') {
      draftElRef.current = {
        id: makeElementId(),
        kind: tool,
        color,
        strokeWidth,
        opacity: tool === 'highlighter' ? 0.34 : 1,
        points: [roundHalf(wx), roundHalf(wy)],
        authorId: currentUserId,
        authorName: currentUserName,
        createdAt: Date.now(),
      };
    } else {
      draftElRef.current = {
        id: makeElementId(),
        kind: tool,
        color,
        strokeWidth,
        x: roundHalf(wx),
        y: roundHalf(wy),
        w: 0,
        h: 0,
        filled: (tool === 'rect' || tool === 'ellipse') && filledShape,
        authorId: currentUserId,
        authorName: currentUserName,
        createdAt: Date.now(),
      };
    }
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy } = toLocalScreen(e.clientX, e.clientY);

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    }

    if (tool === 'eraser') {
      eraserCursorRef.current = { x: sx, y: sy };
    } else if (eraserCursorRef.current) {
      eraserCursorRef.current = null;
    }

    // Active 2-finger pinch-zoom + pan
    if (pinchStateRef.current.active && activePointersRef.current.size >= 2) {
      const [p0, p1] = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(p1.x - p0.x, p1.y - p0.y));
      const midX = (p0.x + p1.x) / 2;
      const midY = (p0.y + p1.y) / 2;
      const cam = cameraRef.current;
      const nextScale = Math.min(
        MAX_SCALE,
        Math.max(MIN_SCALE, pinchStateRef.current.startScale * (dist / pinchStateRef.current.startDist))
      );
      const wx = (pinchStateRef.current.lastMidX - cam.x) / cam.scale;
      const wy = (pinchStateRef.current.lastMidY - cam.y) / cam.scale;
      const nextCam = {
        scale: Math.round(nextScale * 1000) / 1000,
        x: midX - wx * nextScale,
        y: midY - wy * nextScale,
      };
      pinchStateRef.current.lastMidX = midX;
      pinchStateRef.current.lastMidY = midY;
      cameraRef.current = nextCam;
      setCamera(nextCam);
      return;
    }

    // Active pan drag
    if (panDragRef.current.active && panDragRef.current.pointerId === e.pointerId) {
      const nextCam = {
        ...cameraRef.current,
        x: panDragRef.current.startCamX + (sx - panDragRef.current.startX),
        y: panDragRef.current.startCamY + (sy - panDragRef.current.startY),
      };
      cameraRef.current = nextCam;
      setCamera(nextCam);
      return;
    }

    // Active eraser sweep
    if (tool === 'eraser' && drawPointerIdRef.current === e.pointerId) {
      const { wx, wy } = toWorld(sx, sy);
      const radius = 14 / cameraRef.current.scale;
      for (const el of localElementsRef.current) {
        if (!erasedIdsRef.current.has(el.id) && hitTestElement(el, wx, wy, radius)) {
          erasedIdsRef.current.add(el.id);
        }
      }
      redraw();
      return;
    }

    // Hover ring redraw when eraser is idle
    if (tool === 'eraser' && drawPointerIdRef.current === null) {
      redraw();
      return;
    }

    // Active stroke / shape drawing
    const draft = draftElRef.current;
    if (!draft || drawPointerIdRef.current !== e.pointerId) return;

    const { wx, wy } = toWorld(sx, sy);
    if ((draft.kind === 'pen' || draft.kind === 'highlighter') && draft.points) {
      const pts = draft.points;
      const lastX = pts[pts.length - 2];
      const lastY = pts[pts.length - 1];
      const minStep = 1.6 / cameraRef.current.scale;
      if (Math.hypot(wx - lastX, wy - lastY) >= minStep) {
        pts.push(wx, wy);
        redraw();
      }
    } else {
      let dw = wx - (draft.x ?? 0);
      let dh = wy - (draft.y ?? 0);
      if (shiftHeldRef.current) {
        if (draft.kind === 'rect' || draft.kind === 'ellipse') {
          const size = Math.max(Math.abs(dw), Math.abs(dh));
          dw = Math.sign(dw || 1) * size;
          dh = Math.sign(dh || 1) * size;
        } else if (draft.kind === 'line' || draft.kind === 'arrow') {
          const angle = Math.atan2(dh, dw);
          const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
          const len = Math.hypot(dw, dh);
          dw = Math.cos(snapped) * len;
          dh = Math.sin(snapped) * len;
        }
      }
      draft.w = roundHalf(dw);
      draft.h = roundHalf(dh);
      redraw();
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (pinchStateRef.current.active && activePointersRef.current.size < 2) {
      pinchStateRef.current.active = false;
    }

    if (panDragRef.current.active && panDragRef.current.pointerId === e.pointerId) {
      panDragRef.current.active = false;
      setIsPanning(false);
    }

    if (drawPointerIdRef.current !== e.pointerId) return;
    drawPointerIdRef.current = null;

    if (tool === 'eraser') {
      if (erasedIdsRef.current.size > 0) {
        const toRemove = new Set(erasedIdsRef.current);
        erasedIdsRef.current.clear();
        const next = localElementsRef.current.filter((el) => !toRemove.has(el.id));
        commitNextElements(next, true);
      } else {
        redraw();
      }
      return;
    }

    const draft = draftElRef.current;
    draftElRef.current = null;
    if (!draft) return;

    if (draft.kind === 'pen' || draft.kind === 'highlighter') {
      if (draft.points && draft.points.length >= 2) {
        draft.points = simplifyFlatPoints(
          draft.points,
          draft.kind === 'highlighter' ? 1.5 : 1.0
        );
        commitNextElements([...localElementsRef.current, draft], true);
      }
    } else if (Math.hypot(draft.w ?? 0, draft.h ?? 0) >= 3) {
      commitNextElements([...localElementsRef.current, draft], true);
    } else {
      redraw();
    }
  };

  const handleZoomStep = (delta: number) => {
    const cam = cameraRef.current;
    const cx = viewportSize.w / 2;
    const cy = viewportSize.h / 2;
    const nextScale = Math.min(
      MAX_SCALE,
      Math.max(MIN_SCALE, Math.round((cam.scale + delta) * 10) / 10)
    );
    const wx = (cx - cam.x) / cam.scale;
    const wy = (cy - cam.y) / cam.scale;
    const nextCam = {
      scale: nextScale,
      x: cx - wx * nextScale,
      y: cy - wy * nextScale,
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
  };

  const handleResetView = () => {
    const els = localElementsRef.current;
    if (els.length === 0 || viewportSize.w === 0 || viewportSize.h === 0) {
      const reset = { x: 0, y: 0, scale: 1 };
      cameraRef.current = reset;
      setCamera(reset);
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    els.forEach((el) => {
      const b = getElementBounds(el);
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    });
    const contentW = Math.max(80, maxX - minX);
    const contentH = Math.max(80, maxY - minY);
    const pad = 72;
    const fitScale = Math.min(
      1.2,
      Math.max(
        MIN_SCALE,
        Math.min(
          (viewportSize.w - pad * 2) / contentW,
          (viewportSize.h - pad * 2) / contentH
        )
      )
    );
    const nextCam = {
      scale: Math.round(fitScale * 100) / 100,
      x: viewportSize.w / 2 - ((minX + maxX) / 2) * fitScale,
      y: viewportSize.h / 2 - ((minY + maxY) / 2) * fitScale,
    };
    cameraRef.current = nextCam;
    setCamera(nextCam);
  };

  const handleExportPng = () => {
    const els = localElementsRef.current;
    if (els.length === 0) {
      showToast({ type: 'info', title: 'ยังไม่มีภาพวาดบนกระดานสำหรับส่งออก' });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    els.forEach((el) => {
      const b = getElementBounds(el);
      if (b.minX < minX) minX = b.minX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.maxY > maxY) maxY = b.maxY;
    });
    const pad = 48;
    const outW = Math.min(4096, Math.max(400, Math.ceil(maxX - minX + pad * 2)));
    const outH = Math.min(4096, Math.max(300, Math.ceil(maxY - minY + pad * 2)));
    const scale = 2;

    const off = document.createElement('canvas');
    off.width = outW * scale;
    off.height = outH * scale;
    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.fillStyle = isDark ? '#141414' : '#FAFAFA';
    ctx.fillRect(0, 0, outW, outH);
    ctx.translate(-minX + pad, -minY + pad);
    els.forEach((el) => drawElement(ctx, el, isDark, false));

    const safeName = (boardTitle || 'whiteboard')
      .replace(/[\\/:*?"<>|]+/g, '')
      .trim()
      .slice(0, 48);
    const link = document.createElement('a');
    link.download = `${safeName || 'tackipad-whiteboard'}.png`;
    link.href = off.toDataURL('image/png');
    link.click();
    showToast({ type: 'success', title: 'บันทึกภาพกระดานวาดรูปเป็น PNG แล้ว' });
  };

  const matchedPresetColor = useMemo(
    () => STUDIO_PALETTE.find((p) => p.id === color) || null,
    [color]
  );
  const isCustomColorActive = !matchedPresetColor;
  const resolvedActiveHex = resolveStrokeColor(color, isDark);
  const activeColorLabel = matchedPresetColor
    ? matchedPresetColor.label
    : color.toUpperCase();
  const activeTextFontSize = computeTextFontSize(strokeWidth);

  const canvasCursorClass = isPanning
    ? 'cursor-grabbing'
    : isSpaceHeld || tool === 'hand'
    ? 'cursor-grab'
    : tool === 'eraser'
    ? 'cursor-none'
    : tool === 'text'
    ? 'cursor-text'
    : 'cursor-crosshair';

  const visibleTools = canEdit ? TOOLS : TOOLS.filter((t) => !t.editOnly);
  const dockTooltipSide = placeDockTop ? 'bottom' : 'top';
  const zoomPct = Math.round(camera.scale * 100);
  const supportsFill = tool === 'rect' || tool === 'ellipse';

  return (
    <div
      ref={wrapperRef}
      className={`relative flex-1 min-h-0 w-full rounded-2xl border overflow-hidden select-none ${
        hasCustomBackground
          ? 'bg-white/45 dark:bg-neutral-950/50 backdrop-blur-[6px] border-black/[0.1] dark:border-white/[0.12]'
          : 'bg-surface/85 dark:bg-[#141414]/92 backdrop-blur-[4px] border-black/[0.08] dark:border-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
      }`}
    >
      {/* Interactive Full-Area Drawing Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onPointerLeave={() => {
          if (eraserCursorRef.current) {
            eraserCursorRef.current = null;
            redraw();
          }
        }}
        style={{ touchAction: 'none' }}
        className={`block w-full h-full ${canvasCursorClass}`}
      />

      {/* Inline Floating Text Editor when Text Tool places text on the board */}
      {textDraft && (
        <textarea
          ref={textInputRef}
          value={textDraft.value}
          onChange={(e) =>
            setTextDraft((prev) => (prev ? { ...prev, value: e.target.value } : null))
          }
          onBlur={commitTextDraft}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setTextDraft(null);
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commitTextDraft();
            }
          }}
          placeholder="พิมพ์ข้อความ..."
          rows={1}
          style={{
            left: textDraft.worldX * camera.scale + camera.x,
            top: textDraft.worldY * camera.scale + camera.y,
            color: resolvedActiveHex,
            fontSize: `${activeTextFontSize * camera.scale}px`,
            lineHeight: 1.38,
          }}
          className="absolute z-30 min-w-[140px] max-w-[360px] px-2 py-1 -mx-2 -my-1 rounded-xl bg-surface/90 dark:bg-neutral-900/90 border border-ink/25 shadow-lg font-semibold outline-none resize-none backdrop-blur-md"
        />
      )}

      {/* Subtle Empty Canvas Prompt (vanishes on first stroke) */}
      {localElements.length === 0 && !textDraft && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="text-center space-y-1.5 opacity-60 max-w-xs">
            <div className="w-10 h-10 mx-auto rounded-2xl bg-elevated/90 border border-line flex items-center justify-center text-ink">
              <Pen className="w-4.5 h-4.5" />
            </div>
            <p className="text-sm font-display font-bold text-ink">
              {canEdit ? 'เริ่มวาดบนกระดานได้เลย' : 'กระดานวาดรูปนี้ยังไม่มีภาพวาด'}
            </p>
            <p className="text-[11.5px] text-muted leading-relaxed">
              {canEdit
                ? 'เลือกปากกา ไฮไลต์ รูปทรง หรือข้อความจากแถบเครื่องมือ · กด Space + ลากเพื่อเลื่อนกระดาน'
                : 'โหมดดูอย่างเดียว · ลากเพื่อเลื่อนดูและใช้ Ctrl + ลูกกลิ้งเมาส์เพื่อซูม'}
            </p>
          </div>
        </div>
      )}

      {/* Read-Only Badge for Viewers */}
      {!canEdit && (
        <div
          className={`absolute ${
            placeDockTop ? 'bottom-3.5' : 'top-3.5'
          } left-3.5 z-20 px-3 py-1.5 rounded-full surface-3d border border-line/80 text-[11px] font-semibold text-muted`}
        >
          โหมดดูอย่างเดียว
        </div>
      )}

      {/* Compact Zoom Controls Pill (Left corner opposite the tool dock edge on mobile / bottom-left on desktop) */}
      <div
        className={`absolute ${
          placeDockTop ? 'bottom-3.5 left-3.5' : 'top-3.5 left-3.5 sm:top-auto sm:bottom-4 sm:left-4'
        } z-20 inline-flex items-center gap-0.5 p-1 rounded-2xl surface-3d border border-black/[0.08] dark:border-white/[0.12] shadow-md`}
      >
        <Tooltip label="ย่อกระดาน" side="top">
          <button
            type="button"
            onClick={() => handleZoomStep(-0.2)}
            disabled={camera.scale <= MIN_SCALE}
            aria-label="ย่อกระดาน"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-35 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="ปรับให้พอดีกับภาพวาด" side="top">
          <button
            type="button"
            onClick={handleResetView}
            aria-label="ปรับมุมมองให้พอดี"
            className="h-7 px-2 rounded-xl text-[11px] font-code font-semibold tabular-nums text-ink hover:bg-elevated transition-colors"
          >
            {zoomPct}%
          </button>
        </Tooltip>
        <Tooltip label="ขยายกระดาน" side="top">
          <button
            type="button"
            onClick={() => handleZoomStep(0.2)}
            disabled={camera.scale >= MAX_SCALE}
            aria-label="ขยายกระดาน"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-35 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
        <Tooltip label="จัดกึ่งกลางภาพวาด" side="top">
          <button
            type="button"
            onClick={handleResetView}
            aria-label="จัดกึ่งกลางภาพวาด"
            className="hidden sm:flex w-7 h-7 rounded-xl items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Floating Glass Whiteboard Tool Dock (Auto-flips Top/Bottom to avoid BoardToolbar!) */}
      <div
        className={`absolute ${
          placeDockTop ? 'top-3.5' : 'bottom-3.5 sm:bottom-4'
        } inset-x-3 z-20 flex justify-center pointer-events-none`}
      >
        <div className="relative pointer-events-auto max-w-full">
          {/* Main Dock Bar */}
          <div
            ref={dockScrollRef}
            className="flex items-center gap-1 p-1.5 rounded-2xl surface-3d border border-black/[0.09] dark:border-white/[0.13] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.28)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.75)] overflow-x-auto no-scrollbar max-w-full"
          >
            {/* Drawing Tools */}
            {visibleTools.map((t) => {
              const Icon = t.icon;
              const active = tool === t.id && !isSpaceHeld;
              return (
                <Tooltip
                  key={t.id}
                  label={`${t.label} (${t.shortcut})`}
                  side={dockTooltipSide}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTool(t.id);
                      setStylePopoverOpen(false);
                    }}
                    aria-label={t.label}
                    aria-pressed={active}
                    className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center transition-all active:scale-95 ${
                      active
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 shadow-sm'
                        : 'text-muted hover:text-ink hover:bg-elevated'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                </Tooltip>
              );
            })}

            {canEdit && (
              <>
                <span aria-hidden="true" className="toolbar-divider-v h-5 mx-0.5 shrink-0" />

                {/* Color & Size Picker Trigger (no numeric size label — clean studio swatch) */}
                <Tooltip
                  label="เลือกสีและขนาดเส้น ([ / ])"
                  side={dockTooltipSide}
                  disabled={stylePopoverOpen}
                >
                  <button
                    ref={styleTriggerRef}
                    type="button"
                    onClick={() => setStylePopoverOpen((v) => !v)}
                    aria-label="เลือกสีและขนาดเส้น"
                    aria-expanded={stylePopoverOpen}
                    aria-haspopup="dialog"
                    className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center transition-all active:scale-95 ${
                      stylePopoverOpen
                        ? 'pill-3d text-ink'
                        : 'hover:bg-elevated text-muted hover:text-ink'
                    }`}
                  >
                    <span
                      style={{
                        backgroundColor: resolvedActiveHex,
                        boxShadow:
                          'inset 0 1px 1px rgba(255,255,255,0.35), 0 1px 2.5px rgba(0,0,0,0.28)',
                      }}
                      className="w-[18px] h-[18px] rounded-full ring-1 ring-black/15 dark:ring-white/25 shrink-0"
                    />
                  </button>
                </Tooltip>

                <span aria-hidden="true" className="toolbar-divider-v h-5 mx-0.5 shrink-0" />

                {/* Undo / Redo */}
                <Tooltip label="เลิกทำ (Ctrl+Z)" side={dockTooltipSide}>
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoStack.length === 0}
                    aria-label="เลิกทำ"
                    className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors active:scale-95"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                </Tooltip>
                <Tooltip label="ทำซ้ำ (Ctrl+Y)" side={dockTooltipSide}>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoStack.length === 0}
                    aria-label="ทำซ้ำ"
                    className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors active:scale-95"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>
                </Tooltip>
              </>
            )}

            <span aria-hidden="true" className="toolbar-divider-v h-5 mx-0.5 shrink-0" />

            {/* Export PNG */}
            <Tooltip label="บันทึกรูปภาพ PNG" side={dockTooltipSide}>
              <button
                type="button"
                onClick={handleExportPng}
                disabled={localElements.length === 0}
                aria-label="บันทึกรูปภาพ PNG"
                className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-30 disabled:pointer-events-none transition-colors active:scale-95"
              >
                <Download className="w-4 h-4" />
              </button>
            </Tooltip>

            {/* Clear Board */}
            {canEdit && (
              <Tooltip label="ล้างกระดาน" side={dockTooltipSide}>
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  disabled={localElements.length === 0}
                  aria-label="ล้างกระดานวาดรูป"
                  className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 disabled:pointer-events-none transition-colors active:scale-95"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </div>

      {/* Portaled Style Popover — Anchored directly to the Color/Size button with TackiPad 3D menu & caret */}
      {stylePopoverPresence.mounted &&
        canEdit &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={stylePopoverRef}
            role={stylePopoverPresence.exiting ? undefined : 'dialog'}
            aria-hidden={stylePopoverPresence.exiting || undefined}
            aria-label="ปรับสีและขนาดเส้นวาด"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: stylePopoverPos.top,
              left: stylePopoverPos.left,
              opacity: stylePopoverPos.ready ? 1 : 0,
            }}
            className={`z-[85] w-[280px] rounded-[24px] menu-3d p-4 flex flex-col gap-3.5 select-none ${
              stylePopoverPresence.exiting
                ? 'animate-menu-out pointer-events-none'
                : 'animate-scale-in'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ left: stylePopoverPos.arrowLeft - 5.5 }}
              className={`menu-caret ${
                stylePopoverPos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
              }`}
            />

            {/* 1. Freeform Color Palette (TackiPad Studio Swatches + Custom Color Picker) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-xs font-display font-bold text-ink">สีปากกา</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted min-w-0">
                  <span
                    style={{ backgroundColor: resolvedActiveHex }}
                    className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                  />
                  <span className="truncate max-w-[155px]">{activeColorLabel}</span>
                </span>
              </div>

              <div className="grid grid-cols-5 gap-y-2.5 gap-x-2 place-items-center py-0.5">
                {STUDIO_PALETTE.map((swatch) => {
                  const active = color === swatch.id;
                  const hex = isDark ? swatch.swatchDark : swatch.swatchLight;
                  return (
                    <Tooltip key={swatch.id} label={swatch.label} side="top">
                      <button
                        type="button"
                        aria-label={swatch.label}
                        onClick={() => setColor(swatch.id)}
                        style={{
                          backgroundColor: hex,
                          boxShadow: active
                            ? 'inset 0 1px 1px rgba(255,255,255,0.4), 0 0 0 2px rgb(var(--bg-popover)), 0 0 0 3.5px rgb(var(--text-ink))'
                            : 'inset 0 1px 1px rgba(255,255,255,0.35), 0 1.5px 3px rgba(0,0,0,0.2)',
                        }}
                        className={`w-7 h-7 rounded-full transition-transform ${
                          active ? 'scale-105' : 'hover:scale-110 active:scale-95'
                        }`}
                      />
                    </Tooltip>
                  );
                })}

                <CustomColorPicker
                  value={resolvedActiveHex}
                  isCustomActive={isCustomColorActive}
                  onChange={(hex) => setColor(hex)}
                  ariaLabel="เลือกสีปากกาแบบอิสระ"
                  size="sm"
                  tooltipSide="top"
                  quickColors={WHITEBOARD_PICKER_SWATCHES}
                />
              </div>
            </div>

            <div aria-hidden="true" className="toolbar-divider-h" />

            {/* 2. Pure Visual Stroke Size Control (No numeric badges/buttons — TactiPad mono-slider) */}
            <div className="space-y-2.5">
              <span className="block text-xs font-display font-bold text-ink px-0.5">
                {tool === 'text' ? 'ขนาดตัวอักษร' : 'ขนาดเส้น'}
              </span>

              {/* Inset Live Visual Preview */}
              <div className="h-12 rounded-2xl field-3d flex items-center justify-center px-3.5 overflow-hidden">
                {tool === 'text' ? (
                  <span
                    style={{
                      color: resolvedActiveHex,
                      fontSize: `${Math.min(30, activeTextFontSize)}px`,
                    }}
                    className="font-semibold leading-none truncate"
                  >
                    Aa ตัวอย่าง
                  </span>
                ) : (
                  <svg
                    viewBox="0 0 220 40"
                    className="w-full h-9 overflow-visible"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M 16 23 C 58 6, 98 34, 144 18 C 168 10, 188 18, 204 20"
                      stroke={resolvedActiveHex}
                      strokeOpacity={tool === 'highlighter' ? 0.38 : 1}
                      strokeWidth={
                        tool === 'highlighter'
                          ? Math.min(28, Math.max(8, strokeWidth * 1.4))
                          : Math.min(26, strokeWidth)
                      }
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>

              {/* TackiPad Native Mono Slider with Minimal Thin -> Thick Endpoint Dots */}
              <div className="flex items-center gap-2.5 px-0.5">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-muted/75 shrink-0"
                />
                <input
                  type="range"
                  min={MIN_STROKE_WIDTH}
                  max={MAX_STROKE_WIDTH}
                  step={1}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  aria-label={tool === 'text' ? 'ปรับขนาดตัวอักษร' : 'ปรับขนาดเส้นวาด'}
                  className="mono-slider flex-1 w-full"
                />
                <span
                  aria-hidden="true"
                  className="w-3 h-3 rounded-full bg-ink/80 shrink-0"
                />
              </div>
            </div>

            {/* 3. Optional Fill Toggle for Rect / Ellipse */}
            {supportsFill && (
              <>
                <div aria-hidden="true" className="toolbar-divider-h" />
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <span className="text-xs font-display font-bold text-ink inline-flex items-center gap-1.5">
                    <PaintBucket className="w-3.5 h-3.5 text-muted" />
                    เติมสีพื้นรูปทรง
                  </span>
                  <div className="inline-flex p-0.5 rounded-xl field-3d">
                    <button
                      type="button"
                      onClick={() => setFilledShape(false)}
                      className={`px-2.5 py-1 rounded-[9px] text-[11px] font-semibold transition-all ${
                        !filledShape ? 'pill-3d text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      โปร่งใส
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilledShape(true)}
                      className={`px-2.5 py-1 rounded-[9px] text-[11px] font-semibold transition-all ${
                        filledShape ? 'pill-3d text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      เติมสี
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>,
          document.body
        )}

      {/* Safe Confirm Clear Dialog */}
      <ConfirmDialog
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          commitNextElements([], true);
          setConfirmClearOpen(false);
          showToast({ type: 'info', title: 'ล้างภาพวาดบนกระดานเรียบร้อยแล้ว' });
        }}
        title="ล้างกระดานวาดรูปทั้งหมด?"
        message="เส้นวาด รูปทรง และข้อความทั้งหมดบนกระดานวาดรูปนี้จะถูกลบออก (คุณสามารถกดเลิกทำได้ทันทีหากเผลอลบ)"
        confirmLabel="ล้างกระดาน"
        cancelLabel="ยกเลิก"
        variant="danger"
      />
    </div>
  );
};
