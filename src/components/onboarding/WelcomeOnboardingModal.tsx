import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import {
  ArrowLeft,
  ArrowRight,
  Brush,
  Check,
  Code2,
  Eye,
  FolderPlus,
  Globe,
  Columns3,
  LayoutGrid,
  Lock,
  MessageCircle,
  Moon,
  Palette,
  PartyPopper,
  PencilLine,
  Plus,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isExternalUserProfile } from '../../config/allowedClassmates';
import { hasAcceptedCurrentTerms } from '../../config/legalTerms';
import {
  markWelcomeOnboardingSeen,
  OPEN_WELCOME_EVENT,
  PendingWelcomePayload,
  readPendingWelcomeOnboarding,
} from '../../services/welcomeOnboarding';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';

/* -------------------------------------------------------------------------- */
/*  Cute Celebration Fireworks & Confetti Canvas (Zero-dependency, 60fps)     */
/* -------------------------------------------------------------------------- */

type ParticleKind = 'ribbon' | 'star' | 'heart' | 'spark';

interface CelebrationParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  kind: ParticleKind;
}

const FESTIVE_COLORS = [
  '#FBBF24', // warm gold
  '#FB7185', // rose pink
  '#60A5FA', // sky blue
  '#34D399', // mint green
  '#A78BFA', // lavender
  '#FDBA74', // soft peach
  '#F472B6', // pastel pink
  '#FDE68A', // butter yellow
];

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.4;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : inner;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawMiniHeart(ctx: CanvasRenderingContext2D, size: number) {
  const s = size * 0.55;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.8);
  ctx.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.9, -s * 1.25, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.9, -s * 1.25, s * 1.4, -s * 0.1, 0, s * 0.8);
  ctx.closePath();
  ctx.fill();
}

interface CelebrationFireworksProps {
  active: boolean;
  sequenceKey: number;
  popKey: number;
}

const CelebrationFireworks: React.FC<CelebrationFireworksProps> = ({
  active,
  sequenceKey,
  popKey,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<CelebrationParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const isReducedMotion = () => {
    if (typeof window === 'undefined') return true;
    if (document.documentElement.dataset.reduceMotion === 'true') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  };

  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.tilt += p.vTilt * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0.02 || p.y > h + 60) {
          list.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.kind === 'ribbon') {
          const scaleY = Math.max(0.28, Math.abs(Math.cos(p.tilt)));
          ctx.scale(1, scaleY);
          const rw = p.size * 1.45;
          const rh = p.size * 0.72;
          ctx.beginPath();
          ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 2.5);
          ctx.fill();
        } else if (p.kind === 'star') {
          drawFourPointStar(ctx, p.size * 0.95);
        } else if (p.kind === 'heart') {
          drawMiniHeart(ctx, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.46, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (list.length > 0) {
        rafRef.current = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(render);
  }, []);

  const spawnBurst = useCallback(
    (
      originX: number,
      originY: number,
      count: number,
      options?: { spreadAngle?: number; baseAngle?: number; speedMin?: number; speedMax?: number }
    ) => {
      if (isReducedMotion()) return;
      const spread = options?.spreadAngle ?? Math.PI * 2;
      const base = options?.baseAngle ?? 0;
      const speedMin = options?.speedMin ?? 140;
      const speedMax = options?.speedMax ?? 420;
      const kinds: ParticleKind[] = ['ribbon', 'ribbon', 'star', 'spark', 'heart'];

      for (let i = 0; i < count; i++) {
        const angle = base + (Math.random() - 0.5) * spread;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        particlesRef.current.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (spread >= Math.PI * 1.8 ? 70 : 0),
          gravity: kind === 'spark' ? 280 : 390,
          drag: kind === 'ribbon' ? 0.965 : 0.972,
          size: kind === 'spark' ? 5 + Math.random() * 4 : 6.5 + Math.random() * 5,
          color: FESTIVE_COLORS[Math.floor(Math.random() * FESTIVE_COLORS.length)],
          alpha: 1,
          decay: 0.42 + Math.random() * 0.34,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 9,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 5 + Math.random() * 6,
          kind,
        });
      }
      ensureLoop();
    },
    [ensureLoop]
  );

  // Choreographed opening fireworks sequence
  useEffect(() => {
    if (!active || sequenceKey <= 0 || isReducedMotion()) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const timers: number[] = [];

    // 1. Left & right party-popper cannons
    timers.push(
      window.setTimeout(() => {
        spawnBurst(w * 0.16, h * 0.72, 26, {
          baseAngle: -Math.PI * 0.34,
          spreadAngle: 0.75,
          speedMin: 360,
          speedMax: 680,
        });
        spawnBurst(w * 0.84, h * 0.72, 26, {
          baseAngle: -Math.PI * 0.66,
          spreadAngle: 0.75,
          speedMin: 360,
          speedMax: 680,
        });
      }, 90)
    );

    // 2. Upper-left cute radial firework bloom
    timers.push(
      window.setTimeout(() => {
        spawnBurst(w * 0.28, h * 0.26, 30, {
          speedMin: 120,
          speedMax: 340,
        });
      }, 420)
    );

    // 3. Upper-right cute radial firework bloom
    timers.push(
      window.setTimeout(() => {
        spawnBurst(w * 0.72, h * 0.24, 30, {
          speedMin: 120,
          speedMax: 340,
        });
      }, 760)
    );

    // 4. Center top sparkle pop
    timers.push(
      window.setTimeout(() => {
        spawnBurst(w * 0.5, h * 0.2, 24, {
          speedMin: 100,
          speedMax: 290,
        });
      }, 1120)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [active, sequenceKey, spawnBurst]);

  // Extra pop on mascot click or completion
  useEffect(() => {
    if (!active || popKey <= 0 || isReducedMotion()) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    spawnBurst(w * 0.5, h * 0.36, 32, { speedMin: 140, speedMax: 390 });
    const t = window.setTimeout(() => {
      spawnBurst(w * 0.36, h * 0.3, 18, { speedMin: 100, speedMax: 270 });
      spawnBurst(w * 0.64, h * 0.3, 18, { speedMin: 100, speedMax: 270 });
    }, 180);
    return () => window.clearTimeout(t);
  }, [active, popKey, spawnBurst]);

  useEffect(() => {
    if (!active) {
      particlesRef.current = [];
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    }
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [active]);

  if (!active || typeof document === 'undefined') return null;

  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[85] w-full h-full pointer-events-none"
    />,
    document.body
  );
};

/* -------------------------------------------------------------------------- */
/*  Cute Celebration Mascot with Party Hat & Interactive Bounce               */
/* -------------------------------------------------------------------------- */

const CelebrationMascot: React.FC<{ onPop: () => void }> = ({ onPop }) => {
  const uid = useId().replace(/:/g, '');
  const [bouncing, setBouncing] = useState(false);

  const triggerBounce = () => {
    setBouncing(true);
    onPop();
    window.setTimeout(() => setBouncing(false), 520);
  };

  return (
    <div className="relative flex items-center justify-center pt-5 pb-2 select-none">
      {/* Soft Monochrome Ambient Halo */}
      <div
        aria-hidden="true"
        className="absolute w-32 h-32 rounded-full bg-neutral-300/45 dark:bg-white/[0.06] blur-2xl pointer-events-none"
      />

      {/* Floating Cute Sparkles Around Mascot */}
      <span
        aria-hidden="true"
        className="welcome-sparkle-float absolute -left-2 sm:left-6 top-4 text-amber-400 dark:text-amber-300 text-base pointer-events-none"
        style={{ animationDelay: '0ms' }}
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className="welcome-sparkle-float absolute -right-1 sm:right-6 top-2 text-rose-400 dark:text-rose-300 text-sm pointer-events-none"
        style={{ animationDelay: '350ms' }}
      >
        ✦
      </span>
      <span
        aria-hidden="true"
        className="welcome-sparkle-float absolute left-2 sm:left-12 bottom-3 text-sky-400 dark:text-sky-300 text-xs pointer-events-none"
        style={{ animationDelay: '700ms' }}
      >
        ★
      </span>
      <span
        aria-hidden="true"
        className="welcome-sparkle-float absolute right-3 sm:right-12 bottom-4 text-emerald-400 dark:text-emerald-300 text-xs pointer-events-none"
        style={{ animationDelay: '1050ms' }}
      >
        ✦
      </span>

      <button
        type="button"
        onClick={triggerBounce}
        title="คลิกน้องแมวเพื่อจุดพลุฉลองอีก!"
        aria-label="น้องแมว TackiPad คลิกเพื่อจุดพลุฉลอง"
        className={`group relative w-[92px] h-[92px] focus:outline-none transition-transform duration-300 ${
          bouncing ? 'scale-110 -translate-y-2' : 'hover:scale-105 active:scale-95'
        }`}
      >
        <svg
          viewBox="0 0 128 136"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full overflow-visible"
        >
          <defs>
            <filter id={`welcomeCatShadow-${uid}`} x="-25%" y="-20%" width="150%" height="150%">
              <feDropShadow dx="0" dy="7" stdDeviation="6" floodOpacity="0.22" />
            </filter>
            <linearGradient id={`welcomeSquircleBg-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F4F4F7" />
              <stop offset="52%" stopColor="#E3E3E8" />
              <stop offset="100%" stopColor="#CBCBD1" />
            </linearGradient>
            <linearGradient id={`welcomeSquircleRim-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#ADADB4" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id={`partyHatGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1F1F23" />
              <stop offset="100%" stopColor="#0A0A0C" />
            </linearGradient>
          </defs>

          {/* 3D Silver Squircle Base */}
          <rect
            x="8"
            y="16"
            width="112"
            height="112"
            rx="28"
            fill={`url(#welcomeSquircleBg-${uid})`}
            stroke={`url(#welcomeSquircleRim-${uid})`}
            strokeWidth="1.4"
            filter={`url(#welcomeCatShadow-${uid})`}
          />

          {/* Cat Silhouette */}
          <g className="tacki-loader-head">
            <path
              d="M 44 98
                 L 84 98
                 C 88.5 98, 92 94.5, 92 90
                 L 92 54
                 C 92 48.5, 89.5 45.5, 85 45.5
                 C 82 45.5, 78 49.5, 74.5 53.5
                 C 70.5 58, 66.8 62.5, 64 62.5
                 C 61.2 62.5, 57.5 58, 53.5 53.5
                 C 50 49.5, 46 45.5, 43 45.5
                 C 38.5 45.5, 36 48.5, 36 54
                 L 36 90
                 C 36 94.5, 39.5 98, 44 98 Z"
              fill="#0D0D0F"
            />

            {/* Cute Happy Eyes (Smiley Domes, extra cheerful arcs when bounced) */}
            {bouncing ? (
              <g stroke="#FFFFFF" strokeWidth="3.8" strokeLinecap="round" fill="none">
                <path d="M 43.5 83 Q 49.2 74.5 55 83" />
                <path d="M 73 83 Q 78.8 74.5 84.5 83" />
              </g>
            ) : (
              <g className="tacki-loader-eyes">
                <path
                  d="M 43 83.5
                     C 43 79.8, 45.8 77, 49.2 77
                     C 52.6 77, 55.4 79.8, 55.4 83.5
                     C 55.4 84, 55 84.5, 54.2 84.5
                     L 44.2 84.5
                     C 43.4 84.5, 43 84, 43 83.5 Z"
                  fill="#FFFFFF"
                />
                <path
                  d="M 72.6 83.5
                     C 72.6 79.8, 75.4 77, 78.8 77
                     C 82.2 77, 85 79.8, 85 83.5
                     C 85 84, 84.6 84.5, 83.8 84.5
                     L 73.8 84.5
                     C 73 84.5, 72.6 84, 72.6 83.5 Z"
                  fill="#FFFFFF"
                />
              </g>
            )}

            {/* Subtle Rosy Cheeks */}
            <ellipse cx="42.5" cy="88.5" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.65" />
            <ellipse cx="85.5" cy="88.5" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.65" />

            {/* Cute Tilted Party Hat perched on head */}
            <g transform="translate(64, 49) rotate(13)">
              <path
                d="M -15 4 L 0 -30 L 15 4 Z"
                fill={`url(#partyHatGrad-${uid})`}
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              {/* Festive Stripes */}
              <path d="M -9.2 -9 L 9.2 -9" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M -5 -18.5 L 5 -18.5" stroke="#FB7185" strokeWidth="2.8" strokeLinecap="round" />
              {/* Fluffy Gold Pom-Pom */}
              <circle cx="0" cy="-32" r="5.5" fill="#FBBF24" stroke="#FFFFFF" strokeWidth="1.8" />
            </g>
          </g>
        </svg>
      </button>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Interactive Tutorial Step Previews                                        */
/* -------------------------------------------------------------------------- */

const Step1BoardsPreview: React.FC = () => {
  const [demoLayout, setDemoLayout] = useState<'grid' | 'kanban' | 'canvas'>('grid');

  return (
    <div className="rounded-2xl field-3d p-3.5 space-y-3">
      {/* Mini Header Bar with Live Interactive Layout Switcher */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-surface border border-line/70 flex items-center justify-center shrink-0">
            <FolderPlus className="w-3.5 h-3.5 text-ink" />
          </span>
          <span className="text-xs font-semibold text-ink truncate">กระดานโปรเจกต์ของฉัน</span>
        </div>
        <div className="inline-flex items-center p-0.5 rounded-xl bg-surface/90 dark:bg-black/30 border border-line/70 text-[10px] font-medium">
          {(
            [
              { id: 'grid', label: 'กริด', icon: LayoutGrid },
              { id: 'kanban', label: 'คอลัมน์', icon: Columns3 },
              { id: 'canvas', label: 'วาดรูป', icon: Brush },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = demoLayout === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setDemoLayout(id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 font-semibold shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Morphing Mini Preview */}
      <div className="min-h-[104px] rounded-xl bg-dot-grid bg-canvas/70 border border-line/60 p-2.5 flex items-center">
        {demoLayout === 'grid' && (
          <div className="grid grid-cols-3 gap-2 w-full tab-enter">
            {[
              { title: 'สรุปเลกเชอร์', bg: 'bg-[#F6E4CE] dark:bg-[#352A1F]' },
              { title: 'โค้ดตัวอย่าง', bg: 'bg-[#D6EAFD] dark:bg-[#1E2B37]' },
              { title: 'ไอเดียดีไซน์', bg: 'bg-[#E1F1E4] dark:bg-[#223125]' },
            ].map((item) => (
              <div key={item.title} className={`rounded-lg post-card-3d ${item.bg} p-2 space-y-1.5`}>
                <div className="w-8 h-1.5 rounded-full bg-ink/20" />
                <p className="text-[10px] font-semibold text-ink truncate">{item.title}</p>
                <div className="space-y-1">
                  <div className="w-full h-1 rounded-full bg-ink/15" />
                  <div className="w-3/4 h-1 rounded-full bg-ink/15" />
                </div>
              </div>
            ))}
          </div>
        )}

        {demoLayout === 'kanban' && (
          <div className="grid grid-cols-3 gap-2 w-full tab-enter">
            {['รอดำเนินการ', 'กำลังทำ', 'เสร็จแล้ว'].map((col, idx) => (
              <div
                key={col}
                className="rounded-lg bg-surface/85 dark:bg-surface/75 border border-line/70 p-2 space-y-1.5"
              >
                <p className="text-[10px] font-semibold text-ink truncate">{col}</p>
                <div className="h-5 rounded-md bg-elevated/90 border border-line/60" />
                {idx < 2 && <div className="h-4 rounded-md bg-elevated/70 border border-line/50" />}
              </div>
            ))}
          </div>
        )}

        {demoLayout === 'canvas' && (
          <div className="relative w-full h-[84px] rounded-lg bg-surface/85 dark:bg-surface/75 border border-line/70 px-3 py-2 flex flex-col justify-between tab-enter">
            <svg
              viewBox="0 0 220 48"
              className="w-full h-11 text-ink/70"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M10 34 C 28 6, 48 6, 62 24 C 76 42, 98 10, 120 22"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M126 22 L 154 22 M 148 16 L 154 22 L 148 28"
                stroke="#3B82F6"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect
                x="164"
                y="9"
                width="44"
                height="28"
                rx="6"
                stroke="#10B981"
                strokeWidth="2.2"
                fill="rgba(16,185,129,0.12)"
              />
            </svg>
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span className="font-semibold text-ink">วาดสเก็ตช์ แผนผัง และเขียนอธิบายสดได้</span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-ink/70" />
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </span>
            </div>
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted text-center">
        ลองคลิกสลับมุมมองด้านบนดูตัวอย่างได้เลย
      </p>
    </div>
  );
};

const DEMO_CARD_COLORS = [
  { id: 'cream', dot: '#E8C59B', card: 'bg-[#F6E4CE] dark:bg-[#352A1F]' },
  { id: 'sky', dot: '#93C5FD', card: 'bg-[#D6EAFD] dark:bg-[#1E2B37]' },
  { id: 'sage', dot: '#86EFAC', card: 'bg-[#E1F1E4] dark:bg-[#223125]' },
  { id: 'lavender', dot: '#C4B5FD', card: 'bg-[#E4DEFA] dark:bg-[#2B263B]' },
] as const;

const Step2PostsPreview: React.FC = () => {
  const [colorIdx, setColorIdx] = useState(0);
  const [reactions, setReactions] = useState([
    { emoji: '❤️', count: 3, active: true },
    { emoji: '👍', count: 2, active: false },
    { emoji: '🔥', count: 1, active: false },
  ]);

  const toggleReaction = (idx: number) => {
    setReactions((prev) =>
      prev.map((r, i) =>
        i === idx
          ? { ...r, active: !r.active, count: r.active ? r.count - 1 : r.count + 1 }
          : r
      )
    );
  };

  return (
    <div className="rounded-2xl field-3d p-3.5 space-y-2.5">
      <div
        className={`rounded-xl post-card-3d ${DEMO_CARD_COLORS[colorIdx].card} p-3.5 transition-colors duration-200 space-y-2.5`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink/80">
            <StickyNote className="w-3.5 h-3.5" />
            โน้ต + ซอร์สโค้ด
          </span>

          {/* Interactive Color Switcher */}
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-surface/80 dark:bg-black/30 border border-line/60">
            <Palette className="w-3 h-3 text-muted" />
            {DEMO_CARD_COLORS.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColorIdx(idx)}
                aria-label={`เปลี่ยนสีการ์ด ${idx + 1}`}
                style={{ backgroundColor: c.dot }}
                className={`w-3.5 h-3.5 rounded-full transition-transform ${
                  colorIdx === idx
                    ? 'scale-125 ring-2 ring-neutral-900 dark:ring-white'
                    : 'opacity-75 hover:opacity-100 hover:scale-110'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="rounded-lg bg-surface/85 dark:bg-black/35 border border-line/60 px-2.5 py-2 flex items-center justify-between gap-2 font-code text-[11px] text-ink">
          <span className="truncate">const idea = &quot;TackiPad&quot;;</span>
          <span className="inline-flex items-center gap-1 text-[10px] text-muted shrink-0">
            <Code2 className="w-3 h-3" />
            TS
          </span>
        </div>

        {/* Interactive Reactions & Comment Chip */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            {reactions.map((r, idx) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => toggleReaction(idx)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-all active:scale-90 ${
                  r.active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-sm'
                    : 'bg-surface/80 dark:bg-black/30 text-ink border border-line/60 hover:bg-surface'
                }`}
              >
                <span>{r.emoji}</span>
                <span className="tabular-nums">{r.count}</span>
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted">
            <MessageCircle className="w-3.5 h-3.5" />
            <span>4</span>
          </span>
        </div>
      </div>

      <p className="text-[11px] text-muted text-center">
        ลองกดเปลี่ยนสีการ์ดหรือกดรีแอคชันในการ์ดด้านบนได้เลย
      </p>
    </div>
  );
};

const Step3PrivacyPreview: React.FC = () => {
  const [selected, setSelected] = useState<'link' | 'private' | 'public'>('link');

  const items = [
    {
      id: 'link' as const,
      icon: Users,
      title: 'เพื่อนกลุ่ม',
      desc: 'เห็นเฉพาะผู้ที่เจ้าของเพิ่มชื่อในระบบเข้ากระดาน',
    },
    {
      id: 'private' as const,
      icon: Lock,
      title: 'ส่วนตัว',
      desc: 'เห็นได้เฉพาะเจ้าของกระดานเท่านั้น',
    },
    {
      id: 'public' as const,
      icon: Globe,
      title: 'สาธารณะ',
      desc: 'ทุกคนในระบบ TackiPad เข้าถึงได้',
    },
  ];

  return (
    <div className="rounded-2xl field-3d p-3.5 space-y-2.5">
      <div className="space-y-1.5">
        {items.map(({ id, icon: Icon, title, desc }) => {
          const active = selected === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelected(id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-all ${
                active ? 'option-3d-active' : 'option-3d'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                    : 'bg-surface text-muted border border-line/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-ink truncate">{title}</p>
                <p className="text-[11px] text-muted truncate">{desc}</p>
              </div>
              {active && <Check className="w-3.5 h-3.5 text-ink shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Role Chips */}
      <div className="pt-1 flex flex-wrap items-center justify-center gap-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-line/70 text-muted">
          <Eye className="w-3 h-3" />
          ดูอย่างเดียว
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-line/70 text-muted">
          <Plus className="w-3 h-3" />
          เพิ่มโพสต์
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-line/70 text-muted">
          <PencilLine className="w-3 h-3" />
          แก้ไขได้
        </span>
      </div>
    </div>
  );
};

const Step4PersonalizePreview: React.FC<{ displayName: string; photoURL?: string }> = ({
  displayName,
  photoURL,
}) => (
  <div className="rounded-2xl field-3d p-3.5 space-y-2.5">
    {/* Profile & Theme Row */}
    <div className="rounded-xl bg-surface border border-line/70 p-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <Avatar name={displayName} src={photoURL} size="md" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink truncate">{displayName}</p>
          <p className="text-[11px] text-muted truncate">เปลี่ยนชื่อแสดงและรูปโปรไฟล์ได้ตลอด</p>
        </div>
      </div>
      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-elevated border border-line/70 shrink-0">
        <span className="w-6 h-6 rounded-full bg-surface flex items-center justify-center text-ink shadow-sm">
          <Sun className="w-3.5 h-3.5" />
        </span>
        <span className="w-6 h-6 rounded-full flex items-center justify-center text-muted">
          <Moon className="w-3.5 h-3.5" />
        </span>
      </div>
    </div>

    {/* Cute Cat Easter Egg Secret Hint */}
    <div className="rounded-xl bg-surface/90 border border-dashed border-line px-3 py-2.5 flex items-center gap-2.5">
      <span className="w-8 h-8 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0 text-sm font-bold shadow-sm">
        3×
      </span>
      <p className="text-xs text-ink/90 leading-relaxed">
        <span className="font-semibold">ความลับเล็กๆ:</span> ลองคลิกที่{' '}
        <span className="font-semibold">โลโก้น้องแมวมุมซ้ายบน 3 ครั้งติดกัน</span>{' '}
        เพื่อปล่อยน้องแมวออกมาเดินเล่นบนหน้าจอได้ด้วยนะ!
      </p>
    </div>
  </div>
);

/* -------------------------------------------------------------------------- */
/*  Main Welcome Celebration & Onboarding Tutorial Modal                      */
/* -------------------------------------------------------------------------- */

interface WelcomeOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  displayName: string;
  photoURL?: string;
  nickname?: string;
  isExternal?: boolean;
}

const TOTAL_STEPS = 5; // 0 = Welcome Celebration, 1..4 = Tutorial Steps

export const WelcomeOnboardingModal: React.FC<WelcomeOnboardingModalProps> = ({
  isOpen,
  onClose,
  displayName,
  photoURL,
  nickname,
  isExternal = false,
}) => {
  const [step, setStep] = useState(0);
  const [sequenceKey, setSequenceKey] = useState(0);
  const [popKey, setPopKey] = useState(0);
  const [closingCelebration, setClosingCelebration] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep(0);
    setClosingCelebration(false);
    setSequenceKey((k) => k + 1);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
      } else if (e.key === 'ArrowLeft') {
        setStep((s) => Math.max(0, s - 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const handleFinish = () => {
    if (closingCelebration) return;
    setClosingCelebration(true);
    setPopKey((k) => k + 1);
    window.setTimeout(() => {
      onClose();
    }, 420);
  };

  const { mounted, exiting } = useAnimatedPresence(isOpen, 175);

  if (!mounted || typeof document === 'undefined') return null;

  const firstName = displayName.trim().split(' ')[0] || displayName || 'เพื่อนใหม่';

  return (
    <>
      <CelebrationFireworks active={isOpen} sequenceKey={sequenceKey} popKey={popKey} />

      {createPortal(
        <div
          data-modal-dialog={exiting ? undefined : 'true'}
          role={exiting ? undefined : 'dialog'}
          aria-modal={exiting ? undefined : 'true'}
          aria-hidden={exiting || undefined}
          aria-label="ยินดีต้อนรับสู่ TackiPad และคู่มือการใช้งานเบื้องต้น"
          className={`fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-6 bg-black/45 dark:bg-black/70 backdrop-blur-sm ${
            exiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
          }`}
          onClick={(e) => {
            if (!exiting && e.target === e.currentTarget) onClose();
          }}
        >
          <div
            className={`relative w-full max-w-[540px] max-h-[92dvh] flex flex-col rounded-[28px] surface-3d overflow-hidden ${
              exiting ? 'animate-scale-out' : 'animate-scale-in'
            }`}
          >
            {/* Subtle top hairline accent */}
            <div className="accent-line shrink-0" />

            {/* Top Controls: Step Dots + Skip / Close */}
            <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2 sm:px-7 sm:pt-5 shrink-0">
              {/* Clickable Capsule Step Indicator */}
              <div
                className="flex items-center gap-1.5"
                role="tablist"
                aria-label="ขั้นตอนแนะนำการใช้งาน"
              >
                {Array.from({ length: TOTAL_STEPS }).map((_, idx) => {
                  const isCurrent = step === idx;
                  const isDone = idx < step;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={idx === 0 ? 'ยินดีต้อนรับ' : `บทเรียนที่ ${idx}`}
                      onClick={() => setStep(idx)}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        isCurrent
                          ? 'w-7 bg-neutral-900 dark:bg-white'
                          : isDone
                          ? 'w-2.5 bg-neutral-500 dark:bg-neutral-400 hover:bg-neutral-700 dark:hover:bg-neutral-200'
                          : 'w-2 bg-neutral-300 dark:bg-neutral-700 hover:bg-neutral-400 dark:hover:bg-neutral-500'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {step === 0 && (
                  <button
                    type="button"
                    onClick={() => setPopKey((k) => k + 1)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full btn-3d btn-3d-light text-[11px] font-medium text-muted hover:text-ink"
                    title="จุดพลุฉลองอีก!"
                  >
                    <PartyPopper className="w-3.5 h-3.5 text-amber-500" />
                    <span className="hidden sm:inline">จุดพลุอีก!</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่าง"
                  className="w-8 h-8 rounded-full btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Content with Smooth Step Transition */}
            <div className="px-5 py-3 sm:px-7 sm:py-4 overflow-y-auto overflow-x-hidden flex-1">
              <div key={step} className="tab-enter">
                {step === 0 && (
                  <div className="text-center space-y-4 pb-1">
                    <CelebrationMascot onPop={() => setPopKey((k) => k + 1)} />

                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated/90 border border-line/80 text-[11px] font-semibold text-ink">
                        <PartyPopper className="w-3.5 h-3.5 text-amber-500" />
                        <span>
                          {isExternal
                            ? 'ลงทะเบียนสำเร็จ · ยินดีต้อนรับสมาชิกใหม่'
                            : 'ยืนยันตัวตนสำเร็จ · พร้อมใช้งานแล้ว'}
                        </span>
                      </div>

                      <h2 className="text-2xl sm:text-[28px] font-display font-extrabold text-ink tracking-tight leading-snug">
                        ยินดีต้อนรับ {firstName}!
                      </h2>

                      <p className="text-sm text-muted max-w-[420px] mx-auto leading-relaxed">
                        ดีใจที่ได้เจอกันบน <span className="font-semibold text-ink">TackiPad</span>{' '}
                        พื้นที่กระดานดิจิทัลสำหรับเก็บโน้ต แชร์โค้ด รูปภาพ และทำงานร่วมกันแบบเรียลไทม์
                      </p>
                    </div>

                    {/* Helpful Account Recap Pill */}
                    <div className="rounded-2xl field-3d px-4 py-3 text-left flex items-start gap-3">
                      <span className="w-8 h-8 rounded-xl bg-surface border border-line/70 flex items-center justify-center shrink-0 mt-0.5">
                        {isExternal ? (
                          <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                      </span>
                      <div className="min-w-0 text-xs leading-relaxed">
                        {isExternal ? (
                          <>
                            <p className="font-semibold text-ink">จำวิธีเข้าสู่ระบบครั้งถัดไปง่ายๆ</p>
                            <p className="text-muted mt-0.5">
                              ครั้งหน้าเข้าใช้งานจากหน้าหลักด้วย
                              {nickname ? (
                                <>
                                  {' '}
                                  ชื่อเล่น <span className="font-semibold text-ink">“{nickname}”</span>{' '}
                                </>
                              ) : (
                                ' ชื่อเล่น '
                              )}
                              และรหัสผ่านส่วนตัวที่ตั้งไว้ได้ทันที
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-semibold text-ink">บัญชีพร้อมซิงค์ทุกอุปกรณ์</p>
                            <p className="text-muted mt-0.5">
                              กระดาน โน้ต รูปโปรไฟล์ และรายการโปรดของคุณถูกบันทึกบนคลาวด์แบบเรียลไทม์
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-muted">
                      กด <span className="font-semibold text-ink">ถัดไป</span>{' '}
                      เพื่อดูวิธีใช้งานเบื้องต้นสั้นๆ 4 ขั้นตอน (ใช้เวลาไม่ถึง 30 วินาที)
                    </p>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-muted uppercase tracking-wide">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[10px] font-bold">
                        1
                      </span>
                      <span>กระดาน & โฟลเดอร์</span>
                    </div>

                    <Step1BoardsPreview />

                    <div className="space-y-1.5">
                      <h3 className="text-lg sm:text-xl font-display font-bold text-ink leading-snug">
                        สร้างกระดานและจัดโฟลเดอร์ได้อิสระ
                      </h3>
                      <p className="text-xs sm:text-sm text-muted leading-relaxed">
                        กดปุ่ม <span className="font-semibold text-ink">+ สร้างกระดานใหม่</span>{' '}
                        บนหน้าแรก หรือเริ่มจากแม่แบบยอดนิยม พร้อมสลับมุมมองกระดานได้ถึง{' '}
                        <span className="font-semibold text-ink">5 สไตล์</span> (แมสนารี, คอลัมน์,
                        กระดานวาดรูป, ป้ายขั้นตอน และปฏิทิน)
                      </p>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-muted uppercase tracking-wide">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[10px] font-bold">
                        2
                      </span>
                      <span>โน้ต โค้ด & รีแอคชัน</span>
                    </div>

                    <Step2PostsPreview />

                    <div className="space-y-1.5">
                      <h3 className="text-lg sm:text-xl font-display font-bold text-ink leading-snug">
                        โพสต์โน้ต โค้ด รูปภาพ และไฟล์ครบในที่เดียว
                      </h3>
                      <p className="text-xs sm:text-sm text-muted leading-relaxed">
                        ในหน้ากระดาน กดปุ่ม <span className="font-semibold text-ink">+ โพสต์</span>{' '}
                        มุมขวาล่างเพื่อเพิ่มการ์ดใหม่ ปรับสีการ์ด วางซอร์สโค้ดพร้อมไฮไลต์สี
                        กดรีแอคชัน 7 อารมณ์ และคอมเมนต์โต้ตอบพร้อมแจ้งเตือนแบบเรียลไทม์
                      </p>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-muted uppercase tracking-wide">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[10px] font-bold">
                        3
                      </span>
                      <span>ความเป็นส่วนตัว & สิทธิ์สมาชิก</span>
                    </div>

                    <Step3PrivacyPreview />

                    <div className="space-y-1.5">
                      <h3 className="text-lg sm:text-xl font-display font-bold text-ink leading-snug">
                        แชร์กระดานและกำหนดสิทธิ์สมาชิกได้ละเอียด
                      </h3>
                      <p className="text-xs sm:text-sm text-muted leading-relaxed">
                        เจ้าของกระดานสามารถเลือกระดับความเป็นส่วนตัว เชิญเพื่อนเข้ากระดาน
                        และกำหนดบทบาทให้แต่ละคนได้ทั้ง{' '}
                        <span className="font-semibold text-ink">ดูอย่างเดียว</span>,{' '}
                        <span className="font-semibold text-ink">เพิ่มโพสต์</span> หรือ{' '}
                        <span className="font-semibold text-ink">แก้ไขได้</span>
                      </p>
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-muted uppercase tracking-wide">
                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[10px] font-bold">
                        4
                      </span>
                      <span>ปรับแต่งตามสไตล์คุณ</span>
                    </div>

                    <Step4PersonalizePreview displayName={displayName} photoURL={photoURL} />

                    <div className="space-y-1.5">
                      <h3 className="text-lg sm:text-xl font-display font-bold text-ink leading-snug">
                        พร้อมเริ่มต้นใช้งาน TackiPad แล้ว!
                      </h3>
                      <p className="text-xs sm:text-sm text-muted leading-relaxed">
                        คุณสามารถแก้ไขชื่อแสดง เปลี่ยนรูปโปรไฟล์ สลับโหมดมืด/สว่าง
                        หรือกลับมาเปิดดูคู่มือนี้ใหม่ได้ทุกเมื่อจากเมนูโปรไฟล์มุมขวาบน
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Navigation */}
            <div className="px-5 py-4 sm:px-7 sm:py-5 border-t border-line/60 flex items-center justify-between gap-3 shrink-0 bg-canvas/40">
              {step === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs sm:text-sm font-medium text-muted hover:text-ink transition-colors px-2 py-1.5 rounded-lg"
                  >
                    ข้ามไปใช้งานเลย
                  </button>
                  <Button
                    type="button"
                    size="md"
                    onClick={() => setStep(1)}
                    className="min-w-[164px]"
                  >
                    <span>ถัดไป · สอนใช้งาน</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    icon={<ArrowLeft className="w-4 h-4" />}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                  >
                    ย้อนกลับ
                  </Button>

                  <span className="text-xs font-medium text-muted tabular-nums hidden sm:inline">
                    {step} / {TOTAL_STEPS - 1}
                  </span>

                  {step < TOTAL_STEPS - 1 ? (
                    <Button
                      type="button"
                      size="md"
                      onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
                      className="min-w-[112px]"
                    >
                      <span>ถัดไป</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="md"
                      onClick={handleFinish}
                      icon={<Sparkles className="w-4 h-4" />}
                      className="min-w-[156px]"
                    >
                      เริ่มใช้งานเลย!
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

/* -------------------------------------------------------------------------- */
/*  Global Host Mounted Once in App.tsx                                       */
/* -------------------------------------------------------------------------- */

export const WelcomeOnboardingHost: React.FC = () => {
  const { profile, loading } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<PendingWelcomePayload | null>(null);

  // Auto-open right after first-time registration once user enters the app and accepts Terms
  useEffect(() => {
    if (loading || !profile) return;
    if (!hasAcceptedCurrentTerms(profile)) return;
    if (location.pathname === '/' || location.pathname.startsWith('/join/')) return;

    const pending = readPendingWelcomeOnboarding(profile);
    if (!pending) return;

    const timer = window.setTimeout(() => {
      setPayload(pending);
      setOpen(true);
    }, 240);

    return () => window.clearTimeout(timer);
  }, [profile, loading, location.pathname]);

  // Listen for manual preview triggers (e.g. from ProfileMenu)
  useEffect(() => {
    const onManualOpen = (e: Event) => {
      if (!profile) return;
      const custom = e as CustomEvent<PendingWelcomePayload | undefined>;
      setPayload(
        custom.detail || {
          memberId: profile.memberId,
          displayName: profile.displayName,
          isExternal: isExternalUserProfile(profile),
          createdAt: Date.now(),
        }
      );
      setOpen(true);
    };
    window.addEventListener(OPEN_WELCOME_EVENT, onManualOpen);
    return () => window.removeEventListener(OPEN_WELCOME_EVENT, onManualOpen);
  }, [profile]);

  if (!profile) return null;

  const handleClose = () => {
    markWelcomeOnboardingSeen(profile);
    setOpen(false);
  };

  return (
    <WelcomeOnboardingModal
      isOpen={open}
      onClose={handleClose}
      displayName={payload?.displayName || profile.displayName}
      photoURL={profile.photoURL}
      nickname={payload?.nickname}
      isExternal={payload?.isExternal ?? isExternalUserProfile(profile)}
    />
  );
};
