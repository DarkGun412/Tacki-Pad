import React from 'react';
import { BoardBackgroundPattern } from '../../types';
import {
  getBackgroundOption,
  getBackgroundSvgUri,
  resolveBackgroundTintHex,
} from '../../config/boardBackgrounds';

interface BoardBackgroundLayerProps {
  pattern: BoardBackgroundPattern;
  opacity: number; // 0 - 100 (pattern visibility)
  imageUrl?: string;
  /** Preset color ID (e.g. 'sky', 'sage') or custom hex ('#3B82F6') */
  tint?: string;
  /** 0 - 100 color tint strength over canvas */
  tintIntensity?: number;
  /** 'fixed' fills the entire board viewport; 'absolute' fills a preview card or container */
  positioning?: 'fixed' | 'absolute';
  className?: string;
}

/**
 * Studio board background renderer combining:
 * 1. Optional customizable board background color tint (calibrated cleanly for Light & Dark Mode)
 * 2. Optional monochrome SVG pattern, soft gradient, or custom uploaded image layered on top
 * All layers use GPU promotion (`translateZ(0)`) to prevent viewport flicker during transitions.
 */
export const BoardBackgroundLayer: React.FC<BoardBackgroundLayerProps> = ({
  pattern,
  opacity,
  imageUrl,
  tint = 'default',
  tintIntensity = 0,
  positioning = 'fixed',
  className = '',
}) => {
  const clampedPattern = Math.max(0, Math.min(100, opacity));
  const clampedTint = Math.max(0, Math.min(100, tintIntensity));
  const tintHex = resolveBackgroundTintHex(tint);
  const hasTint = Boolean(tintHex && clampedTint > 0);

  const posClass = positioning === 'fixed' ? 'fixed inset-0' : 'absolute inset-0';
  const basePatternOpacity = clampedPattern / 100;

  // Calibrated alpha curve so 0%..100% smoothly ranges from whisper-light studio tint to rich deep backdrop
  // while keeping cards, frosted glass columns, and text legible in both Light & Dark Mode.
  const lightTintOpacity = (clampedTint / 100) * 0.72;
  const darkTintOpacity = (clampedTint / 100) * 0.46;

  let patternElement: React.ReactNode = null;

  if (pattern !== 'none' && clampedPattern > 0) {
    if (pattern === 'custom') {
      if (imageUrl?.trim()) {
        patternElement = (
          <div
            aria-hidden="true"
            style={{
              backgroundImage: `url(${imageUrl.trim()})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              opacity: basePatternOpacity,
              transform: 'translateZ(0)',
            }}
            className={`${posClass} pointer-events-none select-none z-0 transition-opacity duration-200 ${className}`}
          />
        );
      }
    } else if (pattern === 'gradient') {
      patternElement = (
        <div
          aria-hidden="true"
          style={{ opacity: basePatternOpacity, transform: 'translateZ(0)' }}
          className={`${posClass} pointer-events-none select-none z-0 board-bg-gradient transition-opacity duration-200 ${className}`}
        />
      );
    } else {
      const svgUri = getBackgroundSvgUri(pattern);
      if (svgUri) {
        const opt = getBackgroundOption(pattern);
        patternElement = (
          <div
            aria-hidden="true"
            style={{
              backgroundImage: svgUri,
              backgroundRepeat: 'repeat',
              backgroundSize: opt.tileSize || '120px 120px',
              opacity: basePatternOpacity,
              transform: 'translateZ(0)',
            }}
            className={`${posClass} pointer-events-none select-none z-0 dark:invert transition-opacity duration-200 ${className}`}
          />
        );
      }
    }
  }

  if (!hasTint && !patternElement) return null;

  return (
    <>
      {hasTint && tintHex && (
        <>
          <div
            aria-hidden="true"
            style={{
              backgroundColor: tintHex,
              opacity: lightTintOpacity,
              transform: 'translateZ(0)',
            }}
            className={`${posClass} dark:hidden pointer-events-none select-none z-0 transition-[background-color,opacity] duration-200 ${className}`}
          />
          <div
            aria-hidden="true"
            style={{
              backgroundColor: tintHex,
              opacity: darkTintOpacity,
              transform: 'translateZ(0)',
            }}
            className={`${posClass} hidden dark:block pointer-events-none select-none z-0 transition-[background-color,opacity] duration-200 ${className}`}
          />
        </>
      )}
      {patternElement}
    </>
  );
};
