import React from 'react';
import { ThemeSwitcher } from './ThemeSwitcher';

/** Backwards-compatible alias: the theme toggle is now a full Light / Dark / System switcher. */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => (
  <ThemeSwitcher className={className} />
);
