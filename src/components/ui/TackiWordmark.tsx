import React, { useEffect, useRef, useState } from 'react';

function isMotionReduced(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return (
    document.documentElement.dataset.reduceMotion === 'true' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * TackiPad Editorial Wordmark (Option 4 — Star i):
 * Upright bold geometric sans "Tackı" topped with a crisp 4-point sparkle star,
 * paired with subtle italic editorial serif "Pad".
 * Hovering plays Option 1 "Star Twinkle & Spin" (90° spin + crisp sparkle pop)
 * while keeping the typography calm and dignified.
 */
export const TackiWordmark: React.FC<{
  className?: string;
  compact?: boolean;
  inheritColor?: boolean;
}> = ({ className = '', compact = false, inheritColor = false }) => {
  const [spinning, setSpinning] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerSpin = () => {
    if (spinning || isMotionReduced()) return;
    setSpinning(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setSpinning(false);
      timerRef.current = null;
    }, 660);
  };

  return (
    <span
      aria-label="TackiPad"
      onMouseEnter={triggerSpin}
      className={`tacki-wordmark inline-flex items-baseline leading-none whitespace-nowrap select-none ${
        inheritColor ? 'text-current' : 'text-ink'
      } ${className}`}
    >
      <span className="sr-only">TackiPad</span>
      <span aria-hidden="true" className="inline-flex items-baseline overflow-visible">
        <span className="tacki-wordmark-sans font-bold" style={{ letterSpacing: '-0.05em' }}>
          T
        </span>
        <span
          className="tacki-wordmark-sans font-bold"
          style={{ marginLeft: '-0.055em', letterSpacing: '-0.045em' }}
        >
          ack
        </span>
        <span
          className="tacki-wordmark-sans font-bold relative inline-block overflow-visible"
          style={{ marginLeft: '-0.015em' }}
        >
          ı
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            onAnimationEnd={() => {
              setSpinning(false);
              if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
                timerRef.current = null;
              }
            }}
            className={`tacki-wordmark-star pointer-events-none absolute left-1/2 overflow-visible ${
              spinning ? 'is-spinning' : ''
            }`}
            style={{
              top: compact ? '-0.155em' : '-0.135em',
              width: '0.36em',
              height: '0.36em',
            }}
          >
            <path
              d="M12 1.2 C13.1 8.3 15.7 10.9 22.8 12 C15.7 13.1 13.1 15.7 12 22.8 C10.9 15.7 8.3 13.1 1.2 12 C8.3 10.9 10.9 8.3 12 1.2 Z"
              fill="currentColor"
            />
          </svg>
        </span>
        <span
          className="tacki-wordmark-serif italic font-semibold inline-block opacity-90"
          style={{
            fontSize: '1.06em',
            marginLeft: '0.02em',
            letterSpacing: '-0.02em',
            transform: 'skewX(-4deg)',
            paddingRight: '0.06em',
          }}
        >
          Pad
        </span>
      </span>
    </span>
  );
};
