import React, { useId, useState } from 'react';
import { TackiWordmark } from './TackiWordmark';

export type TackiLoaderVariant =
  | 'notes-peek'
  | 'bounce-hop'
  | 'sleepy-zzz'
  | 'peekaboo-ears'
  | 'orbit-chase'
  | 'wave-hello';

const ALL_VARIANTS: TackiLoaderVariant[] = [
  'notes-peek',
  'bounce-hop',
  'sleepy-zzz',
  'peekaboo-ears',
  'orbit-chase',
  'wave-hello',
];

let lastVariant: TackiLoaderVariant | null = null;
let lastPickedAt = 0;

function pickRandomVariant(forceDifferent = false): TackiLoaderVariant {
  const now = Date.now();
  // Keep the same mascot seamlessly when Suspense hands off straight into BoardWorkspacePage
  if (!forceDifferent && lastVariant && now - lastPickedAt < 900) {
    return lastVariant;
  }
  const pool = lastVariant
    ? ALL_VARIANTS.filter((v) => v !== lastVariant)
    : ALL_VARIANTS;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  lastVariant = chosen;
  lastPickedAt = now;
  return chosen;
}

const CAT_HEAD_PATH = `M 44 90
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
  C 36 86.5, 39.5 90, 44 90 Z`;

const LEFT_DOME_EYE_PATH = `M 43 75.5
  C 43 71.8, 45.8 69, 49.2 69
  C 52.6 69, 55.4 71.8, 55.4 75.5
  C 55.4 76, 55 76.5, 54.2 76.5
  L 44.2 76.5
  C 43.4 76.5, 43 76, 43 75.5 Z`;

const RIGHT_DOME_EYE_PATH = `M 72.6 75.5
  C 72.6 71.8, 75.4 69, 78.8 69
  C 82.2 69, 85 71.8, 85 75.5
  C 85 76, 84.6 76.5, 83.8 76.5
  L 73.8 76.5
  C 73 76.5, 72.6 76, 72.6 75.5 Z`;

interface TackiPageLoaderProps {
  label?: string;
  /** Render as a fixed full-screen overlay (used when smoothly revealing a loaded board) */
  overlay?: boolean;
  /** Fade out smoothly while revealing the content underneath */
  exiting?: boolean;
  /** Optional explicit variant override (defaults to random non-repeating) */
  variant?: TackiLoaderVariant;
}

/**
 * Playful randomized TackiPad mascot loading screen with 6 adorable animated logo variants:
 * 1. notes-peek     — Classic floating squircle with peeking mini sticky notes & curious blinking eyes
 * 2. bounce-hop     — Bouncy squash-and-stretch hop with happy ^ ^ eyes, rosy cheeks & twinkling sparkles
 * 3. sleepy-zzz     — Cozy gentle breathing cat taking a nap with floating Z z z
 * 4. peekaboo-ears  — Cat ducks down showing wiggling ears & tiny paws gripping the rim, then pops up!
 * 5. orbit-chase    — Orbiting little star/idea spark circling the logo while the cat's eyes track it
 * 6. wave-hello     — Cozy swaying logo with a cute chibi paw waving hello & floating mini heart
 */
export const TackiPageLoader: React.FC<TackiPageLoaderProps> = ({
  label = 'กำลังเตรียมพื้นที่ทำงาน',
  overlay = false,
  exiting = false,
  variant: forcedVariant,
}) => {
  const uid = useId().replace(/:/g, '');
  const [pickedVariant, setPickedVariant] = useState<TackiLoaderVariant>(
    () => forcedVariant || pickRandomVariant(false)
  );

  const variant = forcedVariant || pickedVariant;

  const handleCycleVariant = () => {
    if (forcedVariant || exiting) return;
    setPickedVariant(pickRandomVariant(true));
  };

  const shadowId = `loaderCatShadow-${uid}`;
  const bgId = `loaderSquircleBg-${uid}`;
  const rimId = `loaderSquircleRim-${uid}`;
  const clipId = `loaderSquircleClip-${uid}`;

  const renderSquircleDefs = () => (
    <defs>
      <filter id={shadowId} x="-25%" y="-20%" width="150%" height="150%">
        <feDropShadow dx="0" dy="6" stdDeviation="6" floodOpacity="0.2" />
      </filter>
      <linearGradient id={bgId} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#F2F2F5" />
        <stop offset="50%" stopColor="#E1E1E6" />
        <stop offset="100%" stopColor="#C8C8CE" />
      </linearGradient>
      <linearGradient id={rimId} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#B0B0B6" stopOpacity="0.45" />
      </linearGradient>
      <clipPath id={clipId}>
        <rect x="9" y="9" width="110" height="110" rx="27" />
      </clipPath>
    </defs>
  );

  const renderSquircleBase = () => (
    <rect
      x="8"
      y="8"
      width="112"
      height="112"
      rx="28"
      fill={`url(#${bgId})`}
      stroke={`url(#${rimId})`}
      strokeWidth="1.4"
      filter={`url(#${shadowId})`}
    />
  );

  const renderVariantStage = () => {
    switch (variant) {
      /* ---------------------------------------------------------
         Variant 2: Bouncy Happy Hop + Sparkling Stars
         --------------------------------------------------------- */
      case 'bounce-hop':
        return (
          <>
            <div className="relative w-32 h-24 flex items-center justify-center">
              {/* Cute floating 4-point sparkles */}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="tacki-loader-sparkle-1 absolute left-2 top-1 w-4 h-4 text-amber-400 dark:text-amber-300 pointer-events-none"
                fill="currentColor"
              >
                <path d="M12 2L14.3 9.7L22 12L14.3 14.3L12 22L9.7 14.3L2 12L9.7 9.7L12 2Z" />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="tacki-loader-sparkle-2 absolute right-2.5 top-2.5 w-3.5 h-3.5 text-ink/60 pointer-events-none"
                fill="currentColor"
              >
                <path d="M12 2L14.3 9.7L22 12L14.3 14.3L12 22L9.7 14.3L2 12L9.7 9.7L12 2Z" />
              </svg>
              <span
                aria-hidden="true"
                className="tacki-loader-sparkle-3 absolute right-4 bottom-4 w-2 h-2 rounded-full bg-rose-300/90 dark:bg-rose-400/80 pointer-events-none"
              />

              {/* Bouncing Silver Squircle */}
              <div className="tacki-loader-hop relative z-10 w-[72px] h-[72px]">
                <svg
                  viewBox="0 0 128 128"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full overflow-visible"
                >
                  {renderSquircleDefs()}
                  {renderSquircleBase()}
                  <g className="tacki-loader-hop-head">
                    <path d={CAT_HEAD_PATH} fill="#0D0D0F" />
                    {/* Joyful ^ ^ curved smiling eyes */}
                    <path
                      d="M 43.5 75.5 Q 49.2 68.5 55 75.5"
                      stroke="#FFFFFF"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M 73 75.5 Q 78.8 68.5 84.5 75.5"
                      stroke="#FFFFFF"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      fill="none"
                    />
                    {/* Soft rosy happy cheeks */}
                    <ellipse cx="42.5" cy="80.5" rx="3.8" ry="2.1" fill="#FB7185" fillOpacity="0.65" />
                    <ellipse cx="85.5" cy="80.5" rx="3.8" ry="2.1" fill="#FB7185" fillOpacity="0.65" />
                    {/* Tiny happy w smile */}
                    <path
                      d="M 59.5 80.5 Q 61.8 83 64 80.8 Q 66.2 83 68.5 80.5"
                      stroke="#FFFFFF"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </g>
                </svg>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="tacki-loader-hop-shadow w-12 h-2 rounded-full bg-black dark:bg-black/90 blur-[2px] -mt-1"
            />
          </>
        );

      /* ---------------------------------------------------------
         Variant 3: Cozy Sleepy Cat with Floating Zzz
         --------------------------------------------------------- */
      case 'sleepy-zzz':
        return (
          <>
            <div className="relative w-32 h-24 flex items-center justify-center">
              {/* Gently drifting Z z z bubbles */}
              <span
                aria-hidden="true"
                className="tacki-loader-zzz-1 absolute right-4 top-6 font-display font-extrabold text-[11px] text-ink/70 pointer-events-none"
              >
                z
              </span>
              <span
                aria-hidden="true"
                className="tacki-loader-zzz-2 absolute right-2 top-3 font-display font-extrabold text-[13px] text-ink/80 pointer-events-none"
              >
                Z
              </span>
              <span
                aria-hidden="true"
                className="tacki-loader-zzz-3 absolute right-0.5 top-0 font-display font-extrabold text-[10px] text-sky-500/80 dark:text-sky-300/80 pointer-events-none"
              >
                z
              </span>

              <div className="tacki-loader-sleep relative z-10 w-[72px] h-[72px]">
                <svg
                  viewBox="0 0 128 128"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full overflow-visible"
                >
                  {renderSquircleDefs()}
                  {renderSquircleBase()}
                  <g className="tacki-loader-sleep-head">
                    <path d={CAT_HEAD_PATH} fill="#0D0D0F" />
                    {/* Peaceful downward-curved sleeping eyes */}
                    <path
                      d="M 43.5 73.5 Q 49.2 78.8 55 73.5"
                      stroke="#FFFFFF"
                      strokeWidth="3"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M 73 73.5 Q 78.8 78.8 84.5 73.5"
                      stroke="#FFFFFF"
                      strokeWidth="3"
                      strokeLinecap="round"
                      fill="none"
                    />
                    {/* Soft sleepy blush */}
                    <ellipse cx="42.5" cy="80.5" rx="3.8" ry="2" fill="#FB7185" fillOpacity="0.52" />
                    <ellipse cx="85.5" cy="80.5" rx="3.8" ry="2" fill="#FB7185" fillOpacity="0.52" />
                    {/* Tiny snoring bubble */}
                    <circle
                      cx="68.5"
                      cy="82.5"
                      r="3.2"
                      fill="#E0F2FE"
                      fillOpacity="0.9"
                      className="tacki-loader-sleep-bubble"
                    />
                  </g>
                </svg>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="tacki-loader-sleep-shadow w-12 h-2 rounded-full bg-black dark:bg-black/90 blur-[2px] -mt-1"
            />
          </>
        );

      /* ---------------------------------------------------------
         Variant 4: Playful Peek-a-Boo Cat (Ears + Paws)
         --------------------------------------------------------- */
      case 'peekaboo-ears':
        return (
          <>
            <div className="relative w-32 h-24 flex items-center justify-center">
              <div className="tacki-loader-peek-card relative z-10 w-[72px] h-[72px]">
                <svg
                  viewBox="0 0 128 128"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full overflow-visible"
                >
                  {renderSquircleDefs()}
                  {renderSquircleBase()}

                  {/* Clipped interior so cat smoothly peeks up from bottom rim */}
                  <g clipPath={`url(#${clipId})`}>
                    <g className="tacki-loader-peek-cat">
                      <path d={CAT_HEAD_PATH} fill="#0D0D0F" />
                      {/* Extra body extension below head so there's no gap while peeking */}
                      <rect x="36" y="84" width="56" height="42" rx="8" fill="#0D0D0F" />
                      <g className="tacki-loader-peek-eyes">
                        <path d={LEFT_DOME_EYE_PATH} fill="#FFFFFF" />
                        <path d={RIGHT_DOME_EYE_PATH} fill="#FFFFFF" />
                      </g>
                      <ellipse cx="42.5" cy="80.5" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.55" />
                      <ellipse cx="85.5" cy="80.5" rx="3.4" ry="1.8" fill="#FB7185" fillOpacity="0.55" />
                    </g>
                  </g>

                  {/* Cute twin chibi paws resting on the bottom rim */}
                  <g className="tacki-loader-peek-paws">
                    <ellipse cx="40" cy="116" rx="9" ry="6.5" fill="#0D0D0F" />
                    <ellipse cx="40" cy="116.5" rx="3.2" ry="2.2" fill="#FDA4AF" fillOpacity="0.7" />
                    <ellipse cx="88" cy="116" rx="9" ry="6.5" fill="#0D0D0F" />
                    <ellipse cx="88" cy="116.5" rx="3.2" ry="2.2" fill="#FDA4AF" fillOpacity="0.7" />
                  </g>
                </svg>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="tacki-loader-shadow w-12 h-2 rounded-full bg-black dark:bg-black/90 blur-[2px] -mt-1"
            />
          </>
        );

      /* ---------------------------------------------------------
         Variant 5: Orbiting Sparkle Chase (Eye-Tracking Cat)
         --------------------------------------------------------- */
      case 'orbit-chase':
        return (
          <>
            <div className="relative w-32 h-24 flex items-center justify-center">
              {/* Subtle dashed circular orbit guide */}
              <div
                aria-hidden="true"
                className="absolute w-[104px] h-[54px] rounded-full border border-dashed border-ink/15 -rotate-12 pointer-events-none"
              />

              {/* Center Squircle with Eye-Tracking Cat */}
              <div className="tacki-loader-mascot relative z-10 w-[72px] h-[72px]">
                <svg
                  viewBox="0 0 128 128"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full overflow-visible"
                >
                  {renderSquircleDefs()}
                  {renderSquircleBase()}
                  <g className="tacki-loader-orbit-head">
                    <path d={CAT_HEAD_PATH} fill="#0D0D0F" />
                    {/* Eyes smoothly circle following the orbiting star */}
                    <g className="tacki-loader-orbit-eyes">
                      <path d={LEFT_DOME_EYE_PATH} fill="#FFFFFF" />
                      <path d={RIGHT_DOME_EYE_PATH} fill="#FFFFFF" />
                    </g>
                  </g>
                </svg>
              </div>

              {/* Orbiting mini glowing star dot */}
              <div
                aria-hidden="true"
                className="tacki-loader-orbit-dot absolute z-20 pointer-events-none"
              >
                <div className="w-4 h-4 rounded-full bg-amber-300/95 dark:bg-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.55)] ring-2 ring-white/80 dark:ring-neutral-900 flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/95" />
                </div>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="tacki-loader-shadow w-12 h-2 rounded-full bg-black dark:bg-black/90 blur-[2px] -mt-1"
            />
          </>
        );

      /* ---------------------------------------------------------
         Variant 6: Friendly Waving Paw & Floating Mini Heart
         --------------------------------------------------------- */
      case 'wave-hello':
        return (
          <>
            <div className="relative w-32 h-24 flex items-center justify-center">
              {/* Cute floating rose mini heart */}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="tacki-loader-heart absolute right-3 top-1.5 w-4 h-4 text-rose-400 pointer-events-none"
                fill="currentColor"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>

              <div className="tacki-loader-wave-card relative z-10 w-[72px] h-[72px]">
                <svg
                  viewBox="0 0 128 128"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full overflow-visible"
                >
                  {renderSquircleDefs()}
                  {renderSquircleBase()}

                  <g className="tacki-loader-wave-head">
                    <path d={CAT_HEAD_PATH} fill="#0D0D0F" />
                    <g className="tacki-loader-wave-eyes">
                      <path d={LEFT_DOME_EYE_PATH} fill="#FFFFFF" />
                      <path d={RIGHT_DOME_EYE_PATH} fill="#FFFFFF" />
                    </g>
                    <ellipse cx="42.5" cy="80.5" rx="3.8" ry="2" fill="#FB7185" fillOpacity="0.6" />
                    <ellipse cx="85.5" cy="80.5" rx="3.8" ry="2" fill="#FB7185" fillOpacity="0.6" />
                  </g>

                  {/* Cute waving black chibi paw popping at the bottom-right corner */}
                  <g className="tacki-loader-wave-paw">
                    <ellipse
                      cx="102"
                      cy="84"
                      rx="8.5"
                      ry="11"
                      transform="rotate(20 102 84)"
                      fill="#0D0D0F"
                    />
                    <ellipse
                      cx="102"
                      cy="85"
                      rx="3.4"
                      ry="3"
                      transform="rotate(20 102 85)"
                      fill="#FDA4AF"
                      fillOpacity="0.82"
                    />
                    <circle cx="99.5" cy="79.5" r="1.4" fill="#FDA4AF" fillOpacity="0.82" />
                    <circle cx="103.3" cy="78.8" r="1.4" fill="#FDA4AF" fillOpacity="0.82" />
                    <circle cx="106.5" cy="80.8" r="1.4" fill="#FDA4AF" fillOpacity="0.82" />
                  </g>
                </svg>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="tacki-loader-shadow w-12 h-2 rounded-full bg-black dark:bg-black/90 blur-[2px] -mt-1"
            />
          </>
        );

      /* ---------------------------------------------------------
         Variant 1 (Classic): Floating Mascot with Peeking Notes
         --------------------------------------------------------- */
      case 'notes-peek':
      default:
        return (
          <>
            <div className="relative w-32 h-24 flex items-center justify-center">
              {/* Left peeking mini sticky note */}
              <div
                aria-hidden="true"
                className="tacki-loader-note-left absolute w-11 h-12 rounded-xl surface-3d p-2 flex flex-col justify-between pointer-events-none"
              >
                <span className="w-3.5 h-1 rounded-full bg-neutral-400/70 dark:bg-neutral-500/70" />
                <div className="space-y-1">
                  <span className="block w-full h-1 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                  <span className="block w-4/5 h-1 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                </div>
              </div>

              {/* Right peeking mini sticky note */}
              <div
                aria-hidden="true"
                className="tacki-loader-note-right absolute w-11 h-12 rounded-xl surface-3d p-2 flex flex-col justify-between pointer-events-none"
              >
                <span className="w-4 h-1 rounded-full bg-neutral-400/70 dark:bg-neutral-500/70" />
                <div className="space-y-1">
                  <span className="block w-full h-1 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                  <span className="block w-3/5 h-1 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                </div>
              </div>

              {/* Center Floating Cat Mascot Squircle */}
              <div className="tacki-loader-mascot relative z-10 w-[72px] h-[72px]">
                <svg
                  viewBox="0 0 128 128"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-full h-full overflow-visible"
                >
                  {renderSquircleDefs()}
                  {renderSquircleBase()}
                  <g className="tacki-loader-head">
                    <path d={CAT_HEAD_PATH} fill="#0D0D0F" />
                    <g className="tacki-loader-eyes">
                      <path d={LEFT_DOME_EYE_PATH} fill="#FFFFFF" />
                      <path d={RIGHT_DOME_EYE_PATH} fill="#FFFFFF" />
                    </g>
                  </g>
                </svg>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="tacki-loader-shadow w-12 h-2 rounded-full bg-black dark:bg-black/90 blur-[2px] -mt-1"
            />
          </>
        );
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={exiting || undefined}
      className={`${
        overlay ? 'fixed inset-0 z-[90]' : 'min-h-screen w-full'
      } flex flex-col items-center justify-center bg-canvas px-4 select-none transition-all duration-200 ease-out ${
        exiting ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* Clickable mascot stage (tap to playfully switch variant while loading) */}
        <div
          onClick={handleCycleVariant}
          title="แตะเพื่อเปลี่ยนท่าน้องแมว"
          className="flex flex-col items-center cursor-pointer active:scale-95 transition-transform duration-150"
        >
          {renderVariantStage()}
        </div>

        {/* Brand Wordmark & Cute Bouncing Dots Pill */}
        <div className="mt-4 flex flex-col items-center gap-2.5">
          <TackiWordmark className="text-[22px]" />
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full surface-3d text-xs font-medium text-muted">
            <span>{label}</span>
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span
                className="tacki-loader-dot w-1.5 h-1.5 rounded-full bg-ink inline-block"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="tacki-loader-dot w-1.5 h-1.5 rounded-full bg-ink inline-block"
                style={{ animationDelay: '160ms' }}
              />
              <span
                className="tacki-loader-dot w-1.5 h-1.5 rounded-full bg-ink inline-block"
                style={{ animationDelay: '320ms' }}
              />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
