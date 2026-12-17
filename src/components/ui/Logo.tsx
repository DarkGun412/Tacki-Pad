import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Tooltip } from './Tooltip';
import { TackiWordmark } from './TackiWordmark';

export { TackiWordmark };

type LogoTooltipSide = 'right' | 'bottom' | 'top' | 'left';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  iconOnly?: boolean;
  tooltipSide?: LogoTooltipSide;
  className?: string;
}

type CatPetPhase = 'in-logo' | 'jumping-out' | 'roaming' | 'jumping-back';

interface CatPetStoreState {
  phase: CatPetPhase;
  originRect: { x: number; y: number };
  clickStreak: number;
  logoLandingBounce: boolean;
}

const catStore: {
  state: CatPetStoreState;
  listeners: Set<() => void>;
  streakTimer: number | null;
} = {
  state: {
    phase: 'in-logo',
    originRect: { x: 32, y: 28 },
    clickStreak: 0,
    logoLandingBounce: false,
  },
  listeners: new Set(),
  streakTimer: null,
};

function emitCatStore() {
  catStore.listeners.forEach((fn) => fn());
}

function updateCatStore(patch: Partial<CatPetStoreState>) {
  catStore.state = { ...catStore.state, ...patch };
  emitCatStore();
}

function useCatPetStore(): CatPetStoreState {
  const [, rerender] = useState(0);
  useEffect(() => {
    const l = () => rerender((n) => n + 1);
    catStore.listeners.add(l);
    return () => {
      catStore.listeners.delete(l);
    };
  }, []);
  return catStore.state;
}

function findPrimaryLogoCenter(): { x: number; y: number } {
  if (typeof document === 'undefined') return { x: 32, y: 28 };
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-tacki-mark="true"]'));
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
  }
  return catStore.state.originRect;
}

/**
 * TackiPad Mascot Logo:
 * Minimalist geometric cat/mascot in an Apple-style silver squircle app icon.
 * Triple-clicking the logo makes the cat leap out and roam along the bottom edge of the screen!
 */
export const TackiMark: React.FC<{
  sizeClassName?: string;
  tooltipSide?: LogoTooltipSide;
}> = ({ sizeClassName = 'w-9 h-9', tooltipSide = 'bottom' }) => {
  const uid = useId().replace(/:/g, '');
  const { phase, clickStreak, logoLandingBounce } = useCatPetStore();
  const [localTap, setLocalTap] = useState(0);
  const markRef = useRef<HTMLDivElement>(null);

  const isCatOutside = phase !== 'in-logo';

  const handleLogoClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const rect = markRef.current?.getBoundingClientRect();
    const center = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: 32, y: 28 };

    // If cat is currently roaming at the bottom, clicking the empty logo also calls it home
    if (phase === 'roaming') {
      window.dispatchEvent(new CustomEvent('tackipad:return-cat-to-logo', { detail: center }));
      return;
    }
    if (phase !== 'in-logo') return;

    if (catStore.streakTimer) {
      window.clearTimeout(catStore.streakTimer);
      catStore.streakTimer = null;
    }

    const nextStreak = clickStreak + 1;
    setLocalTap(nextStreak);

    if (nextStreak >= 3) {
      updateCatStore({
        phase: 'jumping-out',
        originRect: center,
        clickStreak: 0,
      });
      setLocalTap(0);
      return;
    }

    updateCatStore({ clickStreak: nextStreak, originRect: center });
    catStore.streakTimer = window.setTimeout(() => {
      updateCatStore({ clickStreak: 0 });
      setLocalTap(0);
    }, 1100);
  };

  const tapTransform =
    localTap === 1
      ? 'scale-110 -rotate-6'
      : localTap === 2
      ? 'scale-115 rotate-6'
      : logoLandingBounce
      ? 'scale-110'
      : 'hover:scale-105 active:scale-95';

  const tooltipLabel = isCatOutside
    ? 'คลิกเพื่อเรียกน้องแมวกลับเข้าโลโก้'
    : clickStreak > 0
    ? `กดอีก ${3 - clickStreak} ครั้งเพื่อปล่อยน้องแมวออกมาเดินเล่น!`
    : 'TackiPad (ลองกด 3 ครั้งสิ!)';

  return (
    <Tooltip label={tooltipLabel} side={tooltipSide}>
      <div
        ref={markRef}
        data-tacki-mark="true"
        onClick={handleLogoClick}
        className={`${sizeClassName} relative select-none shrink-0 drop-shadow-sm cursor-pointer transition-transform duration-200 ${tapTransform}`}
      >
      <svg
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <filter id={`catIconShadow-${uid}`} x="-20%" y="-15%" width="140%" height="140%">
            <feDropShadow dx="0" dy="5" stdDeviation="5.5" floodOpacity="0.16" />
          </filter>
          <linearGradient id={`catSquircleBg-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ECECEF" />
            <stop offset="50%" stopColor="#DFDFE3" />
            <stop offset="100%" stopColor="#C8C8CD" />
          </linearGradient>
          <linearGradient id={`catSquircleRim-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#B0B0B6" stopOpacity="0.4" />
          </linearGradient>
        </defs>

        {/* 1. Base squircle with smooth apple-style curvature */}
        <rect
          x="8"
          y="8"
          width="112"
          height="112"
          rx="28"
          fill={`url(#catSquircleBg-${uid})`}
          stroke={`url(#catSquircleRim-${uid})`}
          strokeWidth="1.2"
          filter={`url(#catIconShadow-${uid})`}
        />

        {isCatOutside ? (
          /* Empty squircle home with a subtle debossed cat outline while the cat is out roaming */
          <path
            d="M 44 90
               L 84 90
               C 88.5 90, 92 86.5, 92 82
               L 92 46
               C 92 40.5, 89.5 37.5, 85 37.5
               C 82 37.5, 78 41.5, 74.5 45.5
               C 70.5 50, 66.8 54.5, 64 54.5
               C 61.2 54.5, 57.5 50, 53.5 45.5
               C 50 41.5, 46 37.5, 43 37.5
               C 38.5 37.5, 36 40.5, 36 46
               L 36 82
               C 36 86.5, 39.5 90, 44 90 Z"
            fill="rgba(13,13,15,0.08)"
            stroke="rgba(13,13,15,0.28)"
            strokeWidth="2.4"
            strokeDasharray="5 5"
          />
        ) : (
          <>
            {/* 2. Cat / Mascot silhouette */}
            <path
              d="M 44 90
                 L 84 90
                 C 88.5 90, 92 86.5, 92 82
                 L 92 46
                 C 92 40.5, 89.5 37.5, 85 37.5
                 C 82 37.5, 78 41.5, 74.5 45.5
                 C 70.5 50, 66.8 54.5, 64 54.5
                 C 61.2 54.5, 57.5 50, 53.5 45.5
                 C 50 41.5, 46 37.5, 43 37.5
                 C 38.5 37.5, 36 40.5, 36 46
                 L 36 82
                 C 36 86.5, 39.5 90, 44 90 Z"
              fill="#0D0D0F"
            />

            {/* 3. Left Smiling Closed Eye (Dome / Semi-circle) */}
            <path
              d="M 43 75.5
                 C 43 71.8, 45.8 69, 49.2 69
                 C 52.6 69, 55.4 71.8, 55.4 75.5
                 C 55.4 76, 55 76.5, 54.2 76.5
                 L 44.2 76.5
                 C 43.4 76.5, 43 76, 43 75.5 Z"
              fill="#FFFFFF"
            />

            {/* 4. Right Smiling Closed Eye (Dome / Semi-circle) */}
            <path
              d="M 72.6 75.5
                 C 72.6 71.8, 75.4 69, 78.8 69
                 C 82.2 69, 85 71.8, 85 75.5
                 C 85 76, 84.6 76.5, 83.8 76.5
                 L 73.8 76.5
                 C 73 76.5, 72.6 76, 72.6 75.5 Z"
              fill="#FFFFFF"
            />
          </>
        )}
      </svg>

      {/* Cute tap counter badge on click 1 & 2 */}
      {!isCatOutside && clickStreak > 0 && (
        <span className="pointer-events-none absolute -top-1.5 -right-1.5 px-1.5 py-0.2 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[9px] font-bold shadow-md animate-scale-in">
          {clickStreak}/3
        </span>
      )}
      </div>
    </Tooltip>
  );
};

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  showTagline = false,
  iconOnly = false,
  tooltipSide = 'bottom',
  className = '',
}) => {
  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
    xl: 'w-14 h-14',
  };

  const textSizes = {
    sm: 'text-[16px]',
    md: 'text-[21px]',
    lg: 'text-[26px]',
    xl: 'text-[34px]',
  };

  return (
    <div className={`tacki-logo-group inline-flex items-center gap-2.5 select-none ${className}`}>
      <TackiMark sizeClassName={iconSizes[size]} tooltipSide={tooltipSide} />
      {!iconOnly && (
        <div className="flex flex-col leading-none">
          <TackiWordmark className={textSizes[size]} compact={size === 'sm'} />
          {showTagline && (
            <span className="text-[11px] font-medium text-muted mt-1">
              Your Ideas, Your Space.
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export { TackiPageLoader } from './TackiPageLoader';
export type { TackiLoaderVariant } from './TackiPageLoader';

/**
 * Interactive Easter Egg Desktop Cat Pet:
 * Summoned by clicking the top-left TackiPad logo 3 times.
 * Jumps out of the logo down to the bottom edge of the screen, walks following the mouse cursor,
 * and leaps right back into the top-left logo when clicked!
 */
type CatIdleAction =
  | 'sit'
  | 'sleep'
  | 'hop'
  | 'stretch'
  | 'groom'
  | 'look'
  | 'yawn'
  | 'wiggle'
  | 'wave'
  | 'purr';

interface CatDustPuff {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  bornAt: number;
  life: number;
}

const CAT_ACTION_MESSAGES: Record<Exclude<CatIdleAction, 'sit'>, string[]> = {
  sleep: ['Zzz...', 'คร่อกฟี้... 💤', 'ฝันถึงปลาทู... 🐟', 'ขอนอนตรงนี้นะ Zzz'],
  hop: ['♪', 'ดึ๋งๆ! 🐾', 'เย้! ✨', 'อารมณ์ดีจัง ♪'],
  stretch: ['ฮึบ~ บิดขี้เกียจ', 'ยืดเส้นยืดสาย~', 'อื๊ดดด~ สบายตัว'],
  groom: ['แผล็บๆ~ ✨', 'เลียขนแป๊บ~', 'ต้องหล่อตลอดเวลา ✨'],
  look: ['เอ๊ะ อะไรน่ะ? 👀', 'มองซ้ายมองขวา~', 'หืม...? 🐾', 'ตรงนั้นมีอะไรน้า'],
  yawn: ['หาววว~ ง่วงจัง 🥱', 'อ้าาา~ ขอพักแป๊บ', 'ง่วงแล้วน้า~'],
  wiggle: ['ดุ๊กดิ๊กๆ~ พร้อมตะครุบ!', 'จ้องเมาส์อยู่ 👀', 'เมี๊ยว~ เล่นกันเถอะ!'],
  wave: ['เมี๊ยว~ สวัสดี! 👋', 'หวัดดีฮะ! 🐾', 'สู้ๆ นะวันนี้! ✨', 'กินข้าวยังเมี๊ยว? 🐟'],
  purr: ['ครืดๆ~ สบายใจจัง ♥', 'ฟิน~ 🐾', 'ชอบตรงนี้จังเลย ♥', 'อุ่นดีจัง~ ✨'],
};

const CAT_SIT_CHATTER = [
  'เมี๊ยว~',
  'ทำงานอยู่เหรอ? 👀',
  'พักสายตาบ้างนะ ✨',
  'ลูบหัวหน่อยสิ 🐾',
  'หิวปลาทูจัง 🐟',
  'แวะมาอยู่เป็นเพื่อนนะ 🐱',
];

const CAT_HOP_MESSAGES = ['ฮึบ! 🐾', 'ฟิ้ว~ 🐾', 'ปุ๊บ! 🐾', 'ไปหาแล้ว! 🐾'];

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

let dustIdSeq = 1;

const CAT_FOOT_OFFSET = 25;
const CAT_PERCH_SELECTORS = [
  '.card-3d',
  '.card-3d-static',
  '.post-card-3d',
  '.btn-3d',
  '.toolbar-3d',
  '.surface-3d',
  '.kanban-col-glass',
  '.option-3d',
  '.option-3d-active',
  '[data-cat-perch="true"]',
].join(', ');

function getPerchableSurfaces(): Array<{ el: HTMLElement; rect: DOMRect }> {
  if (typeof document === 'undefined') return [];

  // If a modal dialog is open, only perch on surfaces inside the topmost modal
  const modals = document.querySelectorAll<HTMLElement>('[data-modal-dialog="true"]');
  const root: ParentNode = modals.length > 0 ? modals[modals.length - 1] : document;
  const candidates = root.querySelectorAll<HTMLElement>(CAT_PERCH_SELECTORS);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const results: Array<{ el: HTMLElement; rect: DOMRect }> = [];

  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el.closest('[data-tacki-cat-root="true"]')) continue;
    if (el.closest('[aria-hidden="true"], [inert]')) continue;

    const rect = el.getBoundingClientRect();
    if (rect.width < 48 || rect.height < 24) continue;
    if (rect.width > vw * 0.92 && rect.height > vh * 0.72) continue;
    if (rect.top < 42 || rect.top > vh - 36) continue;

    results.push({ el, rect });
  }

  return results;
}

function findPerchSurfaceBelow(
  x: number,
  footY: number
): { el: HTMLElement; rect: DOMRect } | null {
  const surfaces = getPerchableSurfaces();
  let best: { el: HTMLElement; rect: DOMRect; score: number } | null = null;

  for (let i = 0; i < surfaces.length; i++) {
    const { el, rect } = surfaces[i];
    if (x < rect.left + 8 || x > rect.right - 8) continue;
    if (rect.top < footY - 22) continue;

    // Prefer the closest surface directly below the cat's paws; on near-ties, prefer narrower specific child
    const verticalDist = Math.max(0, rect.top - footY);
    const score = verticalDist * 10 + Math.min(rect.width, 600) * 0.015;
    if (!best || score < best.score) {
      best = { el, rect, score };
    }
  }

  return best ? { el: best.el, rect: best.rect } : null;
}

interface CatHopCandidate {
  el: HTMLElement;
  rect: DOMRect;
  landX: number;
  landY: number;
  landOffsetX: number;
  hopDist: number;
  newDistToMouse: number;
}

function findBestHopTarget(
  fromX: number,
  fromY: number,
  mouseX: number,
  mouseY: number,
  currentPerchEl: HTMLElement | null
): CatHopCandidate | null {
  const surfaces = getPerchableSurfaces();
  const currentDistToMouse = Math.hypot(mouseX - fromX, mouseY - fromY);

  let best: (CatHopCandidate & { score: number }) | null = null;

  for (let i = 0; i < surfaces.length; i++) {
    const { el, rect } = surfaces[i];
    if (el === currentPerchEl) continue;
    // Avoid hopping to an ancestor/descendant with practically the same top ledge
    if (currentPerchEl && (el.contains(currentPerchEl) || currentPerchEl.contains(el))) {
      const curTop = currentPerchEl.getBoundingClientRect().top;
      if (Math.abs(rect.top - curTop) < 28) continue;
    }

    const pad = Math.min(24, Math.max(12, rect.width * 0.16));
    const minX = rect.left + pad;
    const maxX = rect.right - pad;
    // Land near the mouse X (clamped within the target card's safe ledge), biased slightly toward entry edge for natural leaps
    const idealX = Math.max(minX, Math.min(maxX, mouseX));
    const entryX = fromX < rect.left ? minX : fromX > rect.right ? maxX : idealX;
    const landX = Math.max(minX, Math.min(maxX, entryX + (idealX - entryX) * 0.45));
    const landY = rect.top - CAT_FOOT_OFFSET;

    const dx = landX - fromX;
    const dy = landY - fromY;
    const hopDist = Math.hypot(dx, dy);

    // Physical cat leap limits (can jump across adjacent cards, up ~225px, or down ~380px)
    if (hopDist < 28 || hopDist > 400) continue;
    if (Math.abs(dx) > 350) continue;
    if (dy < -225 || dy > 380) continue;

    // Must meaningfully move closer to the mouse cursor
    const newDistToMouse = Math.hypot(mouseX - landX, mouseY - landY);
    if (newDistToMouse >= currentDistToMouse - 32) continue;

    // Score prefers getting close to the mouse while favoring natural stepping-stone hops
    const score = newDistToMouse + hopDist * 0.3;
    if (!best || score < best.score) {
      best = {
        el,
        rect,
        landX,
        landY,
        landOffsetX: landX - rect.left,
        hopDist,
        newDistToMouse,
        score,
      };
    }
  }

  return best
    ? {
        el: best.el,
        rect: best.rect,
        landX: best.landX,
        landY: best.landY,
        landOffsetX: best.landOffsetX,
        hopDist: best.hopDist,
        newDistToMouse: best.newDistToMouse,
      }
    : null;
}

/**
 * Interactive Easter Egg Desktop Cat Pet:
 * - Summoned by clicking the top-left TackiPad logo 3 times.
 * - Seamless unified geometric chibi cat silhouette matching the TackiPad logo.
 * - Follows the mouse gently along the bottom edge, performs random cute idle animations
 *   (loaf sleeping with Zzz, happy hop, cat stretch, paw grooming, curious head tilt),
 * - Can be clicked-and-dragged onto any card, button, toolbar, or modal edge to perch there!
 * - Stays perched on the card (even while scrolling), and leaps down in a cute arc to chase
 *   your mouse when you pull the cursor far away!
 * - Clicking without dragging leaps back into the top-left logo!
 */
export const TackiDesktopCat: React.FC = () => {
  const { phase, originRect } = useCatPetStore();
  const [hovered, setHovered] = useState(false);
  const bubbleRef = useRef<HTMLDivElement>(null);

  const posRef = useRef({
    x: 130,
    y: typeof window !== 'undefined' ? window.innerHeight - 30 : 600,
    vx: 0,
    vy: 0,
    mouseX: typeof window !== 'undefined' ? window.innerWidth / 2 : 300,
    mouseY: typeof window !== 'undefined' ? window.innerHeight / 2 : 300,
    lastMouseMoveAt: performance.now(),
    wanderTargetX: null as number | null,
    facing: 1 as 1 | -1,
    walkPhase: 0,
    isWalking: false,
    isDragging: false,
    isFalling: false,
    isLeapingDown: false,
    dragVx: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    idleAction: 'sit' as CatIdleAction,
    idleActionUntil: 0,
    idleMessage: null as string | null,
    idleMessageUntil: 0,
    hopMessage: 'ฮึบ! 🐾',
    nextIdleDecisionAt: 0,
    actionPhase: 0,
    dustPuffs: [] as CatDustPuff[],
    isBlinking: false,
    nextBlinkAt: 0,
    jumpStartTime: 0,
    jumpFrom: { x: 32, y: 28 },
    jumpTo: { x: 150, y: 600 },
    perchEl: null as HTMLElement | null,
    targetPerchEl: null as HTMLElement | null,
    perchOffsetX: 40,
    perchedAt: 0,
    cameFromHop: false,
    mouseAwaySince: 0,
    pendingHopEl: null as HTMLElement | null,
    pendingHopOffsetX: 0,
    pendingHopSince: 0,
    ignorePerchUntil: 0,
    nextHopScanAt: 0,
    dragPerchRect: null as { left: number; top: number; width: number } | null,
    activeHop: null as {
      targetEl: HTMLElement;
      targetOffsetX: number;
      fromX: number;
      fromY: number;
      startTime: number;
      duration: number;
      arcHeight: number;
    } | null,
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    lastX: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    moved: false,
    lastX: 0,
  });

  const [, setTick] = useState(0);

  // Track mouse cursor position across the window
  useEffect(() => {
    if (phase === 'in-logo') return;
    const onMove = (e: MouseEvent) => {
      const p = posRef.current;
      const dist = Math.hypot(e.clientX - p.mouseX, e.clientY - p.mouseY);
      p.mouseX = e.clientX;
      p.mouseY = e.clientY;
      if (dist > 8) {
        p.lastMouseMoveAt = performance.now();
        p.wanderTargetX = null;
        if (p.idleAction === 'sleep') {
          p.idleAction = 'sit';
        }
      }
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [phase]);

  // Listen for return-to-logo trigger when user clicks the empty logo squircle
  useEffect(() => {
    const onReturn = (e: Event) => {
      if (catStore.state.phase !== 'roaming') return;
      const custom = e as CustomEvent<{ x: number; y: number } | undefined>;
      const target = custom.detail || findPrimaryLogoCenter();
      const p = posRef.current;
      p.isDragging = false;
      p.isFalling = false;
      p.isLeapingDown = false;
      p.perchEl = null;
      p.targetPerchEl = null;
      p.dragPerchRect = null;
      p.activeHop = null;
      p.pendingHopEl = null;
      p.pendingHopSince = 0;
      p.mouseAwaySince = 0;
      p.jumpStartTime = performance.now();
      p.jumpFrom = { x: p.x, y: p.y };
      p.jumpTo = target;
      updateCatStore({ phase: 'jumping-back' });
    };
    window.addEventListener('tackipad:return-cat-to-logo', onReturn);
    return () => window.removeEventListener('tackipad:return-cat-to-logo', onReturn);
  }, []);

  // Main frame-rate-independent animation & physics loop
  useEffect(() => {
    if (phase === 'in-logo') return;

    const p = posRef.current;
    const groundY = () => window.innerHeight - 30;

    const spawnDust = (cx: number, footY: number, count = 7, spread = 1) => {
      const nowTs = performance.now();
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const speedX = (28 + Math.random() * 54) * spread * side;
        const speedY = -(14 + Math.random() * 34) * spread;
        p.dustPuffs.push({
          id: dustIdSeq++,
          x: cx + side * (4 + Math.random() * 14),
          y: footY - 1 + (Math.random() - 0.5) * 4,
          vx: speedX,
          vy: speedY,
          size: 5 + Math.random() * 5.5,
          bornAt: nowTs,
          life: 360 + Math.random() * 190,
        });
      }
      if (p.dustPuffs.length > 28) {
        p.dustPuffs.splice(0, p.dustPuffs.length - 28);
      }
    };

    const pickNextIdle = (
      nowTs: number,
      mouseIdleMs: number,
      wanderBounds?: { minX: number; maxX: number } | null
    ) => {
      const r = Math.random();
      if (wanderBounds && mouseIdleMs > 4800 && r < 0.16) {
        p.wanderTargetX =
          wanderBounds.minX + Math.random() * (wanderBounds.maxX - wanderBounds.minX);
        p.idleAction = 'sit';
        p.idleMessage = null;
        p.nextIdleDecisionAt = nowTs + 3200 + Math.random() * 2200;
        return;
      }

      if (mouseIdleMs > 6200 && r >= 0.88) {
        p.idleAction = 'sleep';
        p.actionPhase = 0;
        p.idleActionUntil = nowTs + 7500;
        p.idleMessage = pickRandom(CAT_ACTION_MESSAGES.sleep);
        p.idleMessageUntil = nowTs + 7500;
        p.nextIdleDecisionAt = nowTs + 8000;
        return;
      }

      const pool: Array<{ action: Exclude<CatIdleAction, 'sit' | 'sleep'>; duration: number }> = [
        { action: 'groom', duration: 2600 },
        { action: 'stretch', duration: 2200 },
        { action: 'hop', duration: 1100 },
        { action: 'look', duration: 2400 },
        { action: 'yawn', duration: 2400 },
        { action: 'wiggle', duration: 2100 },
        { action: 'wave', duration: 2400 },
        { action: 'purr', duration: 3000 },
      ];

      if (r < 0.82) {
        const chosen = pickRandom(pool);
        p.idleAction = chosen.action;
        p.actionPhase = 0;
        p.idleActionUntil = nowTs + chosen.duration;
        p.idleMessage = pickRandom(CAT_ACTION_MESSAGES[chosen.action]);
        p.idleMessageUntil = nowTs + chosen.duration;
        p.nextIdleDecisionAt = nowTs + chosen.duration + 1400 + Math.random() * 2000;
      } else {
        p.idleAction = 'sit';
        p.idleMessage = Math.random() < 0.65 ? pickRandom(CAT_SIT_CHATTER) : null;
        p.idleMessageUntil = nowTs + 2600;
        p.nextIdleDecisionAt = nowTs + 2800 + Math.random() * 2000;
      }
    };

    if (phase === 'jumping-out') {
      p.jumpStartTime = performance.now();
      p.jumpFrom = { x: originRect.x, y: originRect.y };
      const landX = Math.min(
        window.innerWidth - 64,
        Math.max(84, originRect.x + 115)
      );
      p.jumpTo = { x: landX, y: groundY() };
      p.x = originRect.x;
      p.y = originRect.y;
      p.vx = 0;
      p.vy = 0;
      p.perchEl = null;
      p.targetPerchEl = null;
      p.dragPerchRect = null;
      p.activeHop = null;
      p.pendingHopEl = null;
      p.pendingHopSince = 0;
      p.mouseAwaySince = 0;
      p.isLeapingDown = false;
      p.facing = landX >= originRect.x ? 1 : -1;
      p.mouseX = landX;
      p.lastMouseMoveAt = performance.now();
      p.idleAction = 'sit';
      p.nextIdleDecisionAt = performance.now() + 2600;
    } else if (phase === 'jumping-back') {
      if (!p.jumpStartTime) {
        p.jumpStartTime = performance.now();
        p.jumpFrom = { x: p.x, y: p.y };
        p.jumpTo = findPrimaryLogoCenter();
      }
      p.facing = p.jumpTo.x >= p.x ? 1 : -1;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Update floating landing dust puffs
      if (p.dustPuffs.length > 0) {
        for (let i = p.dustPuffs.length - 1; i >= 0; i--) {
          const puff = p.dustPuffs[i];
          if (now - puff.bornAt >= puff.life) {
            p.dustPuffs.splice(i, 1);
            continue;
          }
          puff.x += puff.vx * dt;
          puff.y += puff.vy * dt;
          puff.vx *= Math.pow(0.12, dt);
          puff.vy *= Math.pow(0.18, dt);
        }
      }

      if (p.idleMessage && now > p.idleMessageUntil && p.idleAction === 'sit') {
        p.idleMessage = null;
      }

      // Natural random blinking
      if (now >= p.nextBlinkAt) {
        p.isBlinking = true;
        if (now >= p.nextBlinkAt + 150) {
          p.isBlinking = false;
          p.nextBlinkAt = now + 2400 + Math.random() * 3200;
        }
      }

      if (catStore.state.phase === 'jumping-out') {
        const duration = 700;
        const rawT = Math.min(1, (now - p.jumpStartTime) / duration);
        const easeX = 1 - Math.pow(1 - rawT, 2.2);
        const arcHeight = 95;
        p.x = p.jumpFrom.x + (p.jumpTo.x - p.jumpFrom.x) * easeX;
        p.y =
          p.jumpFrom.y +
          (groundY() - p.jumpFrom.y) * (rawT * rawT) -
          4 * arcHeight * rawT * (1 - rawT);
        const s = 0.5 + 0.5 * rawT;
        p.scaleX = s;
        p.scaleY = s;
        p.rotation = (1 - rawT) * 14 * p.facing;
        p.walkPhase += dt * 10;
        p.isWalking = true;

        if (rawT >= 1) {
          p.x = p.jumpTo.x;
          p.y = groundY();
          p.scaleX = 1.14;
          p.scaleY = 0.86;
          p.rotation = 0;
          p.jumpStartTime = 0;
          spawnDust(p.x, p.y + CAT_FOOT_OFFSET, 8, 1.05);
          p.idleMessage = pickRandom(CAT_ACTION_MESSAGES.wave);
          p.idleMessageUntil = now + 2200;
          updateCatStore({ phase: 'roaming' });
        }
      } else if (catStore.state.phase === 'roaming') {
        // Recover squash/stretch back to 1
        p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
        p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);

        if (p.isDragging) {
          // While user is dragging the cat in mid-air
          p.walkPhase += dt * 9;
          p.actionPhase += dt * 6;
          p.dragVx *= Math.pow(0.15, dt);
          p.rotation = Math.max(-24, Math.min(24, p.dragVx * 0.45));
          p.scaleX = 0.94;
          p.scaleY = 1.07;
          p.isWalking = false;
        } else if (p.activeHop) {
          // Exact parabolic arc hop from one card/floor onto another card/button!
          const hop = p.activeHop;
          if (!hop.targetEl.isConnected) {
            p.activeHop = null;
            p.isFalling = true;
            p.vy = 40;
            p.vx = 0;
          } else {
            const rect = hop.targetEl.getBoundingClientRect();
            const pad = Math.min(24, Math.max(12, rect.width * 0.16));
            const clampedOffset = Math.max(pad, Math.min(rect.width - pad, hop.targetOffsetX));
            const toX = rect.left + clampedOffset;
            const toY = rect.top - CAT_FOOT_OFFSET;

            const rawT = Math.min(1, (now - hop.startTime) / hop.duration);
            const baseY = hop.fromY + (toY - hop.fromY) * rawT;
            p.x = hop.fromX + (toX - hop.fromX) * rawT;
            p.y = baseY - 4 * hop.arcHeight * rawT * (1 - rawT);
            p.facing = toX >= hop.fromX ? 1 : -1;

            // Pitch angle follows jump trajectory (nose up on takeoff, slight nose down on landing)
            const slope = (toY - hop.fromY) - 4 * hop.arcHeight * (1 - 2 * rawT);
            p.rotation = Math.max(-18, Math.min(18, slope * 0.045 * p.facing));
            p.scaleX = rawT < 0.25 ? 0.92 : 1.02;
            p.scaleY = rawT < 0.25 ? 1.1 : 0.97;
            p.walkPhase += dt * 11;
            p.isWalking = true;

            if (rawT >= 1) {
              p.x = toX;
              p.y = toY;
              p.perchEl = hop.targetEl;
              p.perchOffsetX = clampedOffset;
              p.perchedAt = now;
              p.cameFromHop = true;
              p.activeHop = null;
              p.isWalking = false;
              p.rotation = 0;
              p.scaleX = 1.18;
              p.scaleY = 0.82;
              p.mouseAwaySince = 0;
              p.pendingHopEl = null;
              p.pendingHopSince = 0;
              p.idleAction = 'sit';
              p.actionPhase = 0;
              p.nextIdleDecisionAt = now + 2200;
              spawnDust(p.x, p.y + CAT_FOOT_OFFSET, 6, 0.85);
            }
          }
        } else if (p.isFalling) {
          // Gravity fall after being dropped or leaping off a card/button
          p.vy += 1650 * dt;
          p.y += p.vy * dt;
          if (Math.abs(p.vx) > 1) {
            p.x = Math.min(
              window.innerWidth - 36,
              Math.max(36, p.x + p.vx * dt)
            );
            p.vx *= Math.pow(0.32, dt);
          }
          p.rotation = p.isLeapingDown
            ? Math.max(-16, Math.min(16, p.vy * 0.028 * p.facing))
            : p.rotation * Math.pow(0.08, dt);
          p.walkPhase += dt * 10;

          // Check landing on target card/button perch when moving downward
          let landedOnPerch = false;
          if (
            p.vy >= 0 &&
            now >= p.ignorePerchUntil &&
            p.targetPerchEl &&
            p.targetPerchEl.isConnected
          ) {
            const rect = p.targetPerchEl.getBoundingClientRect();
            const perchY = rect.top - CAT_FOOT_OFFSET;
            if (
              rect.width >= 44 &&
              rect.top >= 36 &&
              rect.top <= window.innerHeight - 28 &&
              p.x >= rect.left + 8 &&
              p.x <= rect.right - 8 &&
              p.y >= perchY
            ) {
              p.perchEl = p.targetPerchEl;
              p.targetPerchEl = null;
              const pad = Math.min(24, Math.max(12, rect.width * 0.16));
              p.perchOffsetX = Math.max(pad, Math.min(rect.width - pad, p.x - rect.left));
              p.x = rect.left + p.perchOffsetX;
              p.y = perchY;
              p.vx = 0;
              p.vy = 0;
              p.isFalling = false;
              p.isLeapingDown = false;
              p.rotation = 0;
              p.scaleX = 1.18;
              p.scaleY = 0.82;
              p.perchedAt = now;
              p.cameFromHop = false;
              p.mouseAwaySince = 0;
              p.pendingHopEl = null;
              p.pendingHopSince = 0;
              p.idleAction = 'hop';
              p.actionPhase = 0;
              p.idleActionUntil = now + 750;
              p.idleMessage = pickRandom(CAT_ACTION_MESSAGES.hop);
              p.idleMessageUntil = now + 1100;
              p.nextIdleDecisionAt = now + 2600;
              spawnDust(p.x, p.y + CAT_FOOT_OFFSET, 7, 1.0);
              landedOnPerch = true;
            }
          }

          if (!landedOnPerch && p.y >= groundY()) {
            p.y = groundY();
            p.vx = 0;
            p.vy = 0;
            p.isFalling = false;
            p.isLeapingDown = false;
            p.perchEl = null;
            p.targetPerchEl = null;
            p.rotation = 0;
            // Cute landing squash + dust puff
            p.scaleX = 1.18;
            p.scaleY = 0.82;
            p.idleAction = 'hop';
            p.actionPhase = 0;
            p.idleActionUntil = now + 900;
            p.idleMessage = pickRandom(CAT_ACTION_MESSAGES.hop);
            p.idleMessageUntil = now + 1200;
            p.nextIdleDecisionAt = now + 2800;
            spawnDust(p.x, p.y + CAT_FOOT_OFFSET, 8, 1.1);
          }
        } else {
          // Determine whether cat is currently perched on a UI card/button or on the bottom floor
          let activePerchRect: DOMRect | null = null;
          if (p.perchEl) {
            if (!p.perchEl.isConnected) {
              p.perchEl = null;
              p.isFalling = true;
              p.vy = -60;
              p.vx = 0;
              p.ignorePerchUntil = now + 220;
              p.mouseAwaySince = 0;
            } else {
              const rect = p.perchEl.getBoundingClientRect();
              if (
                rect.width < 44 ||
                rect.height < 16 ||
                rect.top < 36 ||
                rect.top > window.innerHeight - 28
              ) {
                p.perchEl = null;
                p.isFalling = true;
                p.vy = -80;
                p.vx = 0;
                p.ignorePerchUntil = now + 260;
                p.mouseAwaySince = 0;
              } else {
                activePerchRect = rect;
              }
            }
          }

          if (p.isFalling) {
            // Detached above; gravity loop handles next frame
          } else if (activePerchRect) {
            // Perched on top of a card/button — rides smoothly with scroll!
            const pad = Math.min(24, Math.max(12, activePerchRect.width * 0.16));
            const minX = activePerchRect.left + pad;
            const maxX = activePerchRect.right - pad;
            const canPatrol = maxX - minX > 16;

            p.perchOffsetX = Math.max(
              pad,
              Math.min(activePerchRect.width - pad, p.perchOffsetX)
            );
            p.x = activePerchRect.left + p.perchOffsetX;
            p.y = activePerchRect.top - CAT_FOOT_OFFSET;
            p.rotation = 0;

            // Check if user moved mouse outside this card -> hop to another card toward mouse, or jump down to floor!
            const distToMouse = Math.hypot(p.mouseX - p.x, p.mouseY - p.y);
            const settleDelay = p.cameFromHop ? 150 : 750;
            const mouseMovedAfterDrop =
              p.cameFromHop
                ? now - p.perchedAt > settleDelay
                : p.lastMouseMoveAt > p.perchedAt + settleDelay;
            const mouseRecentlyActive = now - p.lastMouseMoveAt < 3000;
            const mouseOutsideCard =
              p.mouseX < activePerchRect.left - 18 ||
              p.mouseX > activePerchRect.right + 18 ||
              Math.abs(p.mouseY - p.y) > 95;
            const nearDepartureEdge =
              !canPatrol ||
              (p.mouseX < activePerchRect.left && p.x <= minX + 18) ||
              (p.mouseX > activePerchRect.right && p.x >= maxX - 18) ||
              (p.mouseX >= activePerchRect.left &&
                p.mouseX <= activePerchRect.right &&
                Math.abs(p.mouseX - p.x) <= 22);

            const wantsToLeaveCard =
              mouseMovedAfterDrop &&
              mouseRecentlyActive &&
              mouseOutsideCard &&
              distToMouse > 95 &&
              nearDepartureEdge;

            let handlingTransition = false;

            if (wantsToLeaveCard) {
              // Scan for a stepping-stone card/button closer to the mouse (throttled ~110ms)
              if (now >= p.nextHopScanAt) {
                p.nextHopScanAt = now + 110;
                const hopCandidate = findBestHopTarget(
                  p.x,
                  p.y,
                  p.mouseX,
                  p.mouseY,
                  p.perchEl
                );
                if (hopCandidate) {
                  if (p.pendingHopEl !== hopCandidate.el) {
                    p.pendingHopEl = hopCandidate.el;
                    p.pendingHopSince = now;
                  }
                  p.pendingHopOffsetX = hopCandidate.landOffsetX;
                  p.mouseAwaySince = 0;
                } else {
                  p.pendingHopEl = null;
                  p.pendingHopSince = 0;
                }
              }

              // Priority 1: Hop directly onto the next card/button toward the mouse!
              if (p.pendingHopEl && p.pendingHopEl.isConnected) {
                handlingTransition = true;
                p.isWalking = false;
                p.idleAction = 'sit';
                const targetRect = p.pendingHopEl.getBoundingClientRect();
                const padT = Math.min(24, Math.max(12, targetRect.width * 0.16));
                const landOffset = Math.max(
                  padT,
                  Math.min(targetRect.width - padT, p.pendingHopOffsetX)
                );
                const toX = targetRect.left + landOffset;
                const toY = targetRect.top - CAT_FOOT_OFFSET;
                p.facing = toX >= p.x ? 1 : -1;
                // Cute quick crouch anticipation before hopping across!
                p.scaleX = 1.09;
                p.scaleY = 0.89;
                p.walkPhase += dt * 5;

                const crouchMs = p.cameFromHop ? 150 : 240;
                if (now - p.pendingHopSince >= crouchMs) {
                  const hopDist = Math.hypot(toX - p.x, toY - p.y);
                  const upBoost = Math.max(0, p.y - toY) * 0.24;
                  spawnDust(p.x, p.y + CAT_FOOT_OFFSET, 4, 0.65);
                  p.hopMessage = pickRandom(CAT_HOP_MESSAGES);
                  p.activeHop = {
                    targetEl: p.pendingHopEl,
                    targetOffsetX: landOffset,
                    fromX: p.x,
                    fromY: p.y,
                    startTime: now,
                    duration: Math.max(290, Math.min(540, 260 + hopDist * 0.72)),
                    arcHeight: Math.max(36, Math.min(115, 34 + hopDist * 0.16 + upBoost)),
                  };
                  p.perchEl = null;
                  p.pendingHopEl = null;
                  p.pendingHopSince = 0;
                  p.mouseAwaySince = 0;
                  p.scaleX = 0.89;
                  p.scaleY = 1.14;
                }
              } else if (distToMouse > 240) {
                // Priority 2: No reachable card toward mouse, and mouse ran far away -> leap down to floor!
                handlingTransition = true;
                if (p.mouseAwaySince === 0) {
                  p.mouseAwaySince = now;
                  p.idleAction = 'sit';
                  p.isWalking = false;
                }
                p.facing = p.mouseX >= p.x ? 1 : -1;
                const waitElapsed = now - p.mouseAwaySince;
                p.scaleX = 1.07;
                p.scaleY = 0.91;
                p.walkPhase += dt * 5;

                if (waitElapsed >= 540) {
                  const dir: 1 | -1 = p.mouseX >= p.x ? 1 : -1;
                  p.perchEl = null;
                  p.targetPerchEl = null;
                  p.cameFromHop = false;
                  p.isFalling = true;
                  p.isLeapingDown = true;
                  p.isWalking = false;
                  p.facing = dir;
                  p.vy = -310;
                  p.vx =
                    dir *
                    Math.min(255, Math.max(115, Math.abs(p.mouseX - p.x) * 0.42));
                  p.scaleX = 0.88;
                  p.scaleY = 1.15;
                  p.ignorePerchUntil = now + 950;
                  p.mouseAwaySince = 0;
                }
              }
            } else {
              p.pendingHopEl = null;
              p.pendingHopSince = 0;
              if (distToMouse <= 220) {
                p.mouseAwaySince = 0;
              }
            }

            if (!handlingTransition) {
              const mouseIdleMs = now - p.lastMouseMoveAt;

              if (canPatrol) {
                const clampedGoal =
                  mouseIdleMs < 4000
                    ? Math.max(minX, Math.min(maxX, p.mouseX))
                    : p.wanderTargetX !== null
                    ? Math.max(minX, Math.min(maxX, p.wanderTargetX))
                    : p.x;
                const dx = clampedGoal - p.x;

                if (Math.abs(dx) > 10 && p.idleAction !== 'sleep') {
                  p.facing = dx >= 0 ? 1 : -1;
                  const speedPxPerSec = Math.min(
                    p.cameFromHop ? 115 : 82,
                    Math.max(44, Math.abs(dx) * 0.42)
                  );
                  const moveStep = speedPxPerSec * dt;
                  p.x += Math.sign(dx) * Math.min(Math.abs(dx), moveStep);
                  p.perchOffsetX = p.x - activePerchRect.left;
                  p.walkPhase += speedPxPerSec * dt * 0.115;
                  p.isWalking = true;
                  p.idleAction = 'sit';
                } else {
                  p.isWalking = false;
                  p.wanderTargetX = null;
                  p.walkPhase += dt * 2.2;
                  p.actionPhase += dt * 3.2;
                  if (mouseIdleMs < 4000 && Math.abs(p.mouseX - p.x) > 18) {
                    p.facing = p.mouseX >= p.x ? 1 : -1;
                  }

                  if (now >= p.nextIdleDecisionAt) {
                    pickNextIdle(now, mouseIdleMs, { minX, maxX });
                  }

                  if (
                    p.idleAction !== 'sit' &&
                    p.idleAction !== 'sleep' &&
                    now > p.idleActionUntil
                  ) {
                    p.idleAction = 'sit';
                    p.idleMessage = null;
                  }
                }
              } else {
                // Narrow button perch: sit centered on the button & play cute animations
                p.perchOffsetX = activePerchRect.width / 2;
                p.x = activePerchRect.left + p.perchOffsetX;
                p.isWalking = false;
                p.walkPhase += dt * 2.2;
                p.actionPhase += dt * 3.2;
                if (mouseIdleMs < 4000 && Math.abs(p.mouseX - p.x) > 18) {
                  p.facing = p.mouseX >= p.x ? 1 : -1;
                }
                if (now >= p.nextIdleDecisionAt) {
                  pickNextIdle(now, mouseIdleMs, null);
                }
                if (
                  p.idleAction !== 'sit' &&
                  p.idleAction !== 'sleep' &&
                  now > p.idleActionUntil
                ) {
                  p.idleAction = 'sit';
                  p.idleMessage = null;
                }
              }
            }
          } else {
            p.y = groundY();
            p.rotation = 0;

            // Determine target X: follow mouse if moved recently, otherwise occasional short wander
            const mouseIdleMs = now - p.lastMouseMoveAt;
            const activeGoalX =
              mouseIdleMs < 4500
                ? p.mouseX
                : p.wanderTargetX !== null
                ? p.wanderTargetX
                : p.x;

            const targetX = Math.min(
              window.innerWidth - 42,
              Math.max(42, activeGoalX)
            );
            const dx = targetX - p.x;

            // Bonus: if mouse is hovering up on a card/button within upward jump reach, leap up onto it!
            let jumpedUpFromFloor = false;
            if (
              mouseIdleMs < 2400 &&
              p.mouseY < p.y - 75 &&
              Math.abs(p.mouseX - p.x) < 165 &&
              now >= p.nextHopScanAt
            ) {
              p.nextHopScanAt = now + 180;
              const upCandidate = findBestHopTarget(p.x, p.y, p.mouseX, p.mouseY, null);
              if (upCandidate && upCandidate.newDistToMouse < 130) {
                const upBoost = Math.max(0, p.y - upCandidate.landY) * 0.25;
                spawnDust(p.x, p.y + CAT_FOOT_OFFSET, 5, 0.75);
                p.hopMessage = pickRandom(CAT_HOP_MESSAGES);
                p.activeHop = {
                  targetEl: upCandidate.el,
                  targetOffsetX: upCandidate.landOffsetX,
                  fromX: p.x,
                  fromY: p.y,
                  startTime: now,
                  duration: Math.max(320, Math.min(540, 270 + upCandidate.hopDist * 0.72)),
                  arcHeight: Math.max(44, Math.min(120, 36 + upCandidate.hopDist * 0.16 + upBoost)),
                };
                p.facing = upCandidate.landX >= p.x ? 1 : -1;
                p.scaleX = 0.88;
                p.scaleY = 1.16;
                p.isWalking = false;
                jumpedUpFromFloor = true;
              }
            }

            if (jumpedUpFromFloor) {
              // Active hop loop handles next frame
            } else if (Math.abs(dx) > 16 && p.idleAction !== 'sleep') {
              p.facing = dx >= 0 ? 1 : -1;
              const speedPxPerSec = Math.min(96, Math.max(46, Math.abs(dx) * 0.25));
              const moveStep = speedPxPerSec * dt;
              p.x += Math.sign(dx) * Math.min(Math.abs(dx), moveStep);
              p.walkPhase += speedPxPerSec * dt * 0.115;
              p.isWalking = true;
              p.idleAction = 'sit';
            } else {
              p.isWalking = false;
              p.wanderTargetX = null;
              p.walkPhase += dt * 2.2;
              p.actionPhase += dt * 3.2;

              // Pick a random cute idle animation or autonomous short stroll
              if (now >= p.nextIdleDecisionAt) {
                pickNextIdle(now, mouseIdleMs, {
                  minX: Math.max(48, p.x - 150),
                  maxX: Math.min(window.innerWidth - 48, p.x + 150),
                });
              }

              if (p.idleAction !== 'sit' && p.idleAction !== 'sleep' && now > p.idleActionUntil) {
                p.idleAction = 'sit';
                p.idleMessage = null;
              }
            }
          }
        }
      } else if (catStore.state.phase === 'jumping-back') {
        const duration = 640;
        const rawT = Math.min(1, (now - p.jumpStartTime) / duration);
        const ease = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const liveTarget = findPrimaryLogoCenter();
        const arcHeight = 125;
        p.x = p.jumpFrom.x + (liveTarget.x - p.jumpFrom.x) * ease;
        p.y =
          p.jumpFrom.y +
          (liveTarget.y - p.jumpFrom.y) * ease -
          4 * arcHeight * rawT * (1 - rawT);
        const s = 1 - 0.52 * ease;
        p.scaleX = s;
        p.scaleY = s;
        p.rotation = -Math.sin(rawT * Math.PI) * 18 * p.facing;
        p.walkPhase += dt * 11;
        p.isWalking = true;

        if (rawT >= 1) {
          p.jumpStartTime = 0;
          updateCatStore({ phase: 'in-logo', logoLandingBounce: true });
          window.setTimeout(() => {
            updateCatStore({ logoLandingBounce: false });
          }, 320);
          return;
        }
      }

      setTick((t) => (t + 1) % 1000000);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [phase, originRect]);

  if (phase === 'in-logo' || typeof document === 'undefined') return null;

  const p = posRef.current;

  // Pose kinematics
  const isAirborne = p.isDragging || p.isFalling || Boolean(p.activeHop);
  const isSleeping = !p.isWalking && !isAirborne && p.idleAction === 'sleep';
  const isStretching = !p.isWalking && !isAirborne && p.idleAction === 'stretch';
  const isGrooming = !p.isWalking && !isAirborne && p.idleAction === 'groom';
  const isHopping = !p.isWalking && !isAirborne && p.idleAction === 'hop';
  const isLooking = !p.isWalking && !isAirborne && p.idleAction === 'look';
  const isYawning = !p.isWalking && !isAirborne && p.idleAction === 'yawn';
  const isWiggling = !p.isWalking && !isAirborne && p.idleAction === 'wiggle';
  const isWaving = !p.isWalking && !isAirborne && p.idleAction === 'wave';
  const isPurring = !p.isWalking && !isAirborne && p.idleAction === 'purr';

  const walkSwing = p.isWalking
    ? Math.sin(p.walkPhase) * 4.5
    : p.isDragging
    ? Math.sin(p.walkPhase * 1.4) * 3.5
    : 0;

  const hopOffsetY = isHopping ? -Math.abs(Math.sin(p.actionPhase * 2.2)) * 11 : 0;
  const wiggleShiftX = isWiggling ? Math.sin(p.actionPhase * 7.5) * 2.4 : 0;
  const bodyBob = p.isWalking
    ? -Math.abs(Math.sin(p.walkPhase)) * 2.4
    : hopOffsetY +
      (isSleeping
        ? 2.5
        : isWiggling
        ? 2.0
        : isPurring
        ? Math.sin(p.actionPhase * 4.2) * 0.9
        : Math.sin(p.walkPhase) * 0.6);

  const headTiltDeg = isGrooming
    ? Math.sin(p.actionPhase * 2.6) * 7 + 6
    : isLooking
    ? Math.sin(p.actionPhase * 1.5) * 9
    : isWaving
    ? -8 + Math.sin(p.actionPhase * 3.4) * 5
    : isYawning
    ? -10 * Math.max(0, Math.sin(Math.min(Math.PI, p.actionPhase * 0.55)))
    : isPurring
    ? Math.sin(p.actionPhase * 2.2) * 4
    : isStretching
    ? -6
    : 0;

  const headOffsetY = isSleeping
    ? 4.5
    : isStretching
    ? 3
    : isWiggling
    ? 3.8
    : p.isDragging
    ? -2
    : 0;

  const purrPulse = isPurring ? Math.sin(p.actionPhase * 4.2) * 0.035 : 0;
  const bodyStretchX = isStretching
    ? 1.12
    : isSleeping
    ? 1.06
    : isWiggling
    ? 1.05
    : 1 + purrPulse;
  const bodyStretchY = isStretching
    ? 0.88
    : isSleeping
    ? 0.84
    : isWiggling
    ? 0.91
    : 1 - purrPulse * 0.6;

  const tailWag = p.isDragging
    ? Math.sin(p.walkPhase * 1.6) * 18
    : isWiggling
    ? Math.sin(p.actionPhase * 9.5) * 22
    : isPurring
    ? Math.sin(p.actionPhase * 2.4) * 9
    : isSleeping
    ? Math.sin(p.walkPhase * 0.4) * 4
    : Math.sin(p.walkPhase * (p.isWalking ? 1.0 : 0.75)) * 13;

  const yawnOpen = isYawning
    ? Math.max(0, Math.sin(Math.min(Math.PI, p.actionPhase * 0.55)))
    : 0;

  const eyeShiftX = isLooking
    ? Math.sin(p.actionPhase * 1.5) * 3.2
    : Math.max(-2.4, Math.min(2.4, (p.mouseX - p.x) * 0.014 * p.facing));
  const eyeShiftY = Math.max(-2.0, Math.min(1.0, (p.mouseY - p.y) * 0.005));

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phase !== 'roaming') return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: p.x - e.clientX,
      offsetY: p.y - e.clientY,
      moved: false,
      lastX: e.clientX,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (dist > 6) {
      d.moved = true;
      p.isDragging = true;
      p.isFalling = false;
      p.isLeapingDown = false;
      p.perchEl = null;
      p.activeHop = null;
      p.pendingHopEl = null;
      p.pendingHopSince = 0;
      p.cameFromHop = false;
      p.mouseAwaySince = 0;
      p.idleAction = 'sit';
    }
    if (d.moved) {
      const nextX = Math.min(
        window.innerWidth - 32,
        Math.max(32, e.clientX + d.offsetX)
      );
      const nextY = Math.min(
        window.innerHeight - 28,
        Math.max(32, e.clientY + d.offsetY)
      );
      const dx = e.clientX - d.lastX;
      if (Math.abs(dx) > 1) {
        p.facing = dx >= 0 ? 1 : -1;
      }
      p.dragVx = dx;
      d.lastX = e.clientX;
      p.x = nextX;
      p.y = nextY;
      p.mouseX = nextX;
      p.lastMouseMoveAt = performance.now();

      // Preview which card/button top edge the cat will land on if dropped here
      const candidate = findPerchSurfaceBelow(nextX, nextY + CAT_FOOT_OFFSET);
      p.targetPerchEl = candidate?.el ?? null;
      p.dragPerchRect = candidate
        ? {
            left: candidate.rect.left,
            top: candidate.rect.top,
            width: candidate.rect.width,
          }
        : null;
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (d.moved) {
      p.isDragging = false;
      p.dragPerchRect = null;
      p.ignorePerchUntil = 0;
      p.isLeapingDown = false;

      const candidate = findPerchSurfaceBelow(p.x, p.y + CAT_FOOT_OFFSET);
      p.targetPerchEl = candidate?.el ?? null;

      if (candidate) {
        const perchY = candidate.rect.top - CAT_FOOT_OFFSET;
        if (Math.abs(p.y - perchY) <= 14) {
          // Already right on top of the card/button -> snap smoothly onto it!
          const pad = Math.min(24, Math.max(12, candidate.rect.width * 0.16));
          p.perchEl = candidate.el;
          p.targetPerchEl = null;
          p.perchOffsetX = Math.max(
            pad,
            Math.min(candidate.rect.width - pad, p.x - candidate.rect.left)
          );
          p.x = candidate.rect.left + p.perchOffsetX;
          p.y = perchY;
          p.vx = 0;
          p.vy = 0;
          p.isFalling = false;
          p.rotation = 0;
          p.scaleX = 1.16;
          p.scaleY = 0.84;
          p.perchedAt = performance.now();
          p.cameFromHop = false;
          p.mouseAwaySince = 0;
          p.pendingHopEl = null;
          p.pendingHopSince = 0;
          p.idleAction = 'hop';
          p.actionPhase = 0;
          p.idleActionUntil = performance.now() + 700;
          p.idleMessage = pickRandom(CAT_ACTION_MESSAGES.hop);
          p.idleMessageUntil = performance.now() + 1100;
          p.nextIdleDecisionAt = performance.now() + 2600;
          const nowSnap = performance.now();
          for (let i = 0; i < 6; i++) {
            const side = i % 2 === 0 ? -1 : 1;
            p.dustPuffs.push({
              id: dustIdSeq++,
              x: p.x + side * (5 + Math.random() * 12),
              y: p.y + CAT_FOOT_OFFSET - 1,
              vx: side * (26 + Math.random() * 44),
              vy: -(12 + Math.random() * 24),
              size: 5 + Math.random() * 4.5,
              bornAt: nowSnap,
              life: 360 + Math.random() * 160,
            });
          }
          return;
        }
        p.isFalling = true;
        p.vy = 50;
        p.vx = Math.max(-70, Math.min(70, p.dragVx * 2.5));
        return;
      }

      const ground = window.innerHeight - 30;
      if (p.y < ground - 2) {
        p.isFalling = true;
        p.vy = 60;
        p.vx = Math.max(-90, Math.min(90, p.dragVx * 3));
      } else {
        p.y = ground;
        p.isFalling = false;
      }
      return;
    }

    // Quick click without dragging -> jump back into the top-left logo!
    if (phase === 'roaming') {
      const target = findPrimaryLogoCenter();
      p.isDragging = false;
      p.isFalling = false;
      p.isLeapingDown = false;
      p.perchEl = null;
      p.targetPerchEl = null;
      p.dragPerchRect = null;
      p.activeHop = null;
      p.pendingHopEl = null;
      p.pendingHopSince = 0;
      p.mouseAwaySince = 0;
      p.jumpStartTime = performance.now();
      p.jumpFrom = { x: p.x, y: p.y };
      p.jumpTo = target;
      setHovered(false);
      updateCatStore({ phase: 'jumping-back' });
    }
  };

  const isPreparingLeap = Boolean(p.perchEl && p.mouseAwaySince > 0);
  const isPreparingHop = Boolean(p.perchEl && p.pendingHopEl);

  const statusBubble = p.isDragging
    ? p.dragPerchRect
      ? 'ปล่อยเพื่อยืนบนนี้! 🐾'
      : 'ปล่อยเพื่อวางน้องแมว 🐾'
    : p.activeHop || isPreparingHop || p.isLeapingDown
    ? p.hopMessage || 'ฮึบ! 🐾'
    : isPreparingLeap
    ? 'รอด้วย! 🐾'
    : !p.isWalking && !isAirborne && p.idleMessage
    ? p.idleMessage
    : null;

  const nowRender = performance.now();

  const bubbleText =
    phase === 'roaming' && (hovered || statusBubble)
      ? p.isDragging
        ? statusBubble
        : hovered
        ? p.perchEl
          ? 'ลากย้ายการ์ดได้ · เลื่อนเมาส์หนีเพื่อให้กระโดดลง'
          : 'ลากไปวางบนการ์ด/ปุ่มได้ · คลิกเพื่อกลับเข้าโลโก้'
        : statusBubble
      : null;

  const anchorX = p.x + p.facing * 5;
  const anchorY = p.y + bodyBob - 36;
  const bw = bubbleRef.current?.offsetWidth || 120;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const clampedBubbleX = Math.max(bw / 2 + 10, Math.min(vw - bw / 2 - 10, anchorX));
  const caretLeft = Math.max(14, Math.min(bw - 14, bw / 2 + (anchorX - clampedBubbleX)));

  return createPortal(
    <>
      {/* Soft Monochrome Landing & Takeoff Dust Puffs */}
      {p.dustPuffs.map((puff) => {
        const progress = Math.min(1, Math.max(0, (nowRender - puff.bornAt) / puff.life));
        const opacity = (1 - progress) * 0.62;
        const scale = 0.65 + progress * 0.85;
        return (
          <span
            key={puff.id}
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: puff.x,
              top: puff.y,
              width: puff.size,
              height: puff.size,
              opacity,
              transform: `translate(-50%, -50%) scale(${scale})`,
              zIndex: 9997,
            }}
            className="pointer-events-none rounded-full bg-neutral-400/80 dark:bg-neutral-300/70 blur-[0.8px]"
          />
        );
      })}

      {/* Subtle glowing landing-ledge highlight while dragging the cat over a card or button */}
      {p.isDragging && p.dragPerchRect && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: p.dragPerchRect.left + 8,
            top: p.dragPerchRect.top - 1.5,
            width: Math.max(24, p.dragPerchRect.width - 16),
            height: 3,
            zIndex: 9997,
          }}
          className="pointer-events-none rounded-full bg-neutral-900/75 dark:bg-white/85 shadow-[0_0_10px_rgba(0,0,0,0.35)] dark:shadow-[0_0_12px_rgba(255,255,255,0.65)] transition-all duration-75"
        />
      )}

      {/* Speech-bubble anchored independently to cat head so scale/rotate/animations never offset the arrow */}
      {bubbleText && (
        <div
          data-tacki-cat-root="true"
          style={{
            position: 'fixed',
            left: clampedBubbleX,
            top: Math.max(44, anchorY),
            transform: 'translate(-50%, -100%)',
            zIndex: 9999,
          }}
          className="pointer-events-none select-none"
        >
          <div
            ref={bubbleRef}
            className="relative px-3 py-1.5 rounded-xl menu-3d text-xs font-semibold leading-snug text-ink whitespace-nowrap animate-scale-in"
          >
            <span className="relative z-10">{bubbleText}</span>
            <span
              aria-hidden="true"
              style={{ left: caretLeft - 5.5 }}
              className="menu-caret menu-caret-bottom"
            />
          </div>
        </div>
      )}

      <div
        data-tacki-cat-root="true"
        style={{
          position: 'fixed',
          left: p.x,
          top: p.y + bodyBob,
          transform: `translate(-50%, -50%) scale(${p.scaleX}, ${p.scaleY}) rotate(${p.rotation}deg)`,
          zIndex: 9998,
          touchAction: 'none',
        }}
        className="select-none pointer-events-auto"
      >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-label="น้องแมว TackiPad (ลากไปมาได้ หรือคลิกเพื่อกลับเข้าโลโก้)"
        className={`relative w-[84px] h-[66px] flex items-center justify-center focus:outline-none ${
          p.isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Ground shadow when standing on floor or perched on a card */}
        {phase === 'roaming' && !isAirborne && (
          <span
            aria-hidden="true"
            className="absolute bottom-1 left-1/2 -translate-x-1/2 w-14 h-2 rounded-full bg-black/25 dark:bg-black/60 blur-[1.5px]"
          />
        )}

        <svg
          viewBox="4 20 112 94"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ transform: `scaleX(${p.facing})` }}
          className="w-full h-full overflow-visible"
        >
          <defs>
            {/* Unified outer rim + soft drop shadow applied to the WHOLE cat silhouette so there are zero internal seams */}
            <filter id="tackiPetSilhouetteFilter" x="-25%" y="-25%" width="150%" height="150%">
              <feMorphology in="SourceAlpha" operator="dilate" radius="1.35" result="dilated" />
              <feFlood floodColor="#FFFFFF" floodOpacity="0.34" result="rimColor" />
              <feComposite in="rimColor" in2="dilated" operator="in" result="rim" />
              <feDropShadow
                in="SourceAlpha"
                dx="0"
                dy="3"
                stdDeviation="3.5"
                floodColor="#000000"
                floodOpacity="0.35"
                result="shadow"
              />
              <feMerge>
                <feMergeNode in="shadow" />
                <feMergeNode in="rim" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Unified Seamless Geometric Cat Silhouette matching the TackiPad Logo */}
          <g filter="url(#tackiPetSilhouetteFilter)">
            {/* Curvy Chibi Tail attached to the extended back rump */}
            <g
              style={{
                transform: `rotate(${tailWag}deg)`,
                transformOrigin: '27px 83px',
              }}
            >
              <path
                d="M 28 84 C 12 83, 7 69, 13 56 C 16 50, 23 53, 20 59 C 16 67, 20 75, 29 76 Z"
                fill="#0D0D0F"
              />
            </g>

            {/* Back Chibi Paws under the extended rear rump */}
            {!isSleeping && (
              <>
                <ellipse
                  cx={34 - walkSwing * 0.8}
                  cy={96 + (p.isDragging ? 3 : -Math.max(0, -walkSwing * 0.45))}
                  rx="5.2"
                  ry={p.isDragging ? '7.5' : '6'}
                  fill="#0D0D0F"
                />
                <ellipse
                  cx={45 + walkSwing * 0.8}
                  cy={96 + (p.isDragging ? 3 : -Math.max(0, walkSwing * 0.45))}
                  rx="5.2"
                  ry={p.isDragging ? '7.5' : '6'}
                  fill="#0D0D0F"
                />
              </>
            )}

            {/* Elongated Plump Rounded Cat Body extending backward toward the tail */}
            <g
              style={{
                transform: `translateX(${wiggleShiftX}px) scale(${bodyStretchX}, ${bodyStretchY})`,
                transformOrigin: '58px 85px',
              }}
            >
              <path
                d="M 24 80
                   C 24 70, 32 65, 56 65
                   C 78 65, 91 69, 91 79
                   L 91 86
                   C 91 93, 85 97, 77 97
                   L 37 97
                   C 29 97, 24 93, 24 86 Z"
                fill="#0D0D0F"
              />
            </g>

            {/* Front Chibi Paws under the front chest (or raised grooming paw!) */}
            {!isSleeping && (
              <>
                <ellipse
                  cx={71 + walkSwing}
                  cy={97 + (p.isDragging ? 3.5 : -Math.max(0, walkSwing * 0.5))}
                  rx="5.4"
                  ry={p.isDragging ? '7.8' : '6.2'}
                  fill="#0D0D0F"
                />
                {isGrooming ? (
                  /* Raised paw grooming cheek */
                  <ellipse
                    cx="93"
                    cy={75 + Math.sin(p.actionPhase * 2.6) * 2.5}
                    rx="5.2"
                    ry="6.5"
                    transform="rotate(-28 93 75)"
                    fill="#0D0D0F"
                  />
                ) : isWaving ? (
                  /* Raised front paw waving hello! */
                  <g
                    style={{
                      transform: `rotate(${-22 + Math.sin(p.actionPhase * 4.5) * 24}deg)`,
                      transformOrigin: '87px 82px',
                    }}
                  >
                    <ellipse
                      cx="95"
                      cy="69"
                      rx="5.4"
                      ry="7.4"
                      transform="rotate(18 95 69)"
                      fill="#0D0D0F"
                    />
                  </g>
                ) : (
                  <ellipse
                    cx={83 - walkSwing}
                    cy={97 + (p.isDragging ? 3.5 : -Math.max(0, -walkSwing * 0.5))}
                    rx="5.4"
                    ry={p.isDragging ? '7.8' : '6.2'}
                    fill="#0D0D0F"
                  />
                )}
              </>
            )}

            {/* Exact TackiPad Logo Cat Head & Rounded Ears positioned forward over the chest */}
            <g
              style={{
                transform: `translate(10px, ${-11 + headOffsetY}px) rotate(${headTiltDeg}deg)`,
                transformOrigin: '64px 72px',
              }}
            >
              <path
                d="M 44 90
                   L 84 90
                   C 88.5 90, 92 86.5, 92 82
                   L 92 46
                   C 92 40.5, 89.5 37.5, 85 37.5
                   C 82 37.5, 78 41.5, 74.5 45.5
                   C 70.5 50, 66.8 54.5, 64 54.5
                   C 61.2 54.5, 57.5 50, 53.5 45.5
                   C 50 41.5, 46 37.5, 43 37.5
                   C 38.5 37.5, 36 40.5, 36 46
                   L 36 82
                   C 36 86.5, 39.5 90, 44 90 Z"
                fill="#0D0D0F"
              />

              {/* Signature White Dome Eyes (with blink, sleep curves, and cursor tracking) */}
              <g
                transform={`translate(${eyeShiftX}, ${eyeShiftY})`}
                style={{
                  transformOrigin: '65px 73px',
                }}
              >
                {isSleeping || isPurring || isYawning || p.isBlinking ? (
                  /* Happy closed / sleeping / purring / yawning curved eyes */
                  <>
                    <path
                      d="M 45.5 74.5 Q 51.2 71.2 57 74.5"
                      stroke="#FFFFFF"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 74 74.5 Q 79.8 71.2 85.5 74.5"
                      stroke="#FFFFFF"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  /* Classic TackiPad White Smiling Dome Eyes */
                  <>
                    <path
                      d="M 45 75.5
                         C 45 71.8, 47.8 69, 51.2 69
                         C 54.6 69, 57.4 71.8, 57.4 75.5
                         C 57.4 76, 57 76.5, 56.2 76.5
                         L 46.2 76.5
                         C 45.4 76.5, 45 76, 45 75.5 Z"
                      fill="#FFFFFF"
                    />
                    <path
                      d="M 73.6 75.5
                         C 73.6 71.8, 76.4 69, 79.8 69
                         C 83.2 69, 86 71.8, 86 75.5
                         C 86 76, 85.6 76.5, 84.8 76.5
                         L 74.8 76.5
                         C 74 76.5, 73.6 76, 73.6 75.5 Z"
                      fill="#FFFFFF"
                    />
                  </>
                )}
              </g>

              {/* Cute yawning mouth when yawning */}
              {yawnOpen > 0.08 && (
                <ellipse
                  cx="65.5"
                  cy="83.5"
                  rx={2.8 + yawnOpen * 2.2}
                  ry={1.5 + yawnOpen * 4.2}
                  fill="#FDA4AF"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
              )}

              {/* Rosy happy cheeks when purring or waving */}
              {(isPurring || isWaving) && (
                <>
                  <ellipse cx="43.5" cy="80.5" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.65" />
                  <ellipse cx="87.5" cy="80.5" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.65" />
                </>
              )}
            </g>
          </g>

          {/* Cute floating mini heart when purring */}
          {isPurring && (
            <g
              opacity={0.45 + 0.5 * Math.abs(Math.sin(p.actionPhase * 1.6))}
              transform={`translate(94, ${30 - ((p.actionPhase * 5) % 14)})`}
            >
              <path
                d="M 0 3.2 C -4.2 0, -3 -4.5, 0 -1.5 C 3 -4.5, 4.2 0, 0 3.2 Z"
                fill="#FB7185"
              />
            </g>
          )}
        </svg>
      </button>
      </div>
    </>,
    document.body
  );
};
