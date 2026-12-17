import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { Tooltip } from './Tooltip';

interface ThemeSwitcherProps {
  className?: string;
  side?: 'bottom' | 'top' | 'right' | 'left';
  align?: 'left' | 'right';
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  className = '',
  side = 'bottom',
}) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <Tooltip
      label={isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
      side={side}
    >
      <button
        type="button"
        onClick={(e) => toggleTheme(e)}
        aria-label={isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
        className={`w-10 h-10 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-all active:scale-95 ${className}`}
      >
        {isDark ? (
          <Sun className="w-[18px] h-[18px] text-ink transition-transform duration-200 hover:rotate-45" />
        ) : (
          <Moon className="w-[18px] h-[18px] text-ink transition-transform duration-200 hover:-rotate-12" />
        )}
      </button>
    </Tooltip>
  );
};
