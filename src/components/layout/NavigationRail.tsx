import React from 'react';
import { NavLink, useLocation, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  Home,
  Layers,
  Star,
  Users,
} from 'lucide-react';
import { Logo } from '../ui/Logo';
import { Tooltip } from '../ui/Tooltip';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';

interface RailItem {
  id: string;
  label: string;
  to: string;
  icon: React.FC<{ className?: string }>;
  match: (path: string, tab: string | null) => boolean;
}

export const RAIL_ITEMS: RailItem[] = [
  {
    id: 'home',
    label: 'หน้าแรก',
    to: '/dashboard?tab=home',
    icon: Home,
    match: (p, t) => p === '/dashboard' && (!t || t === 'home'),
  },
  {
    id: 'workspace',
    label: 'พื้นที่ทำงาน',
    to: '/dashboard?tab=my-boards',
    icon: Layers,
    match: (p, t) =>
      p === '/dashboard' &&
      (t === 'my-boards' ||
        t === 'all-members' ||
        t === 'all-boards' ||
        t === 'public' ||
        t === 'settings' ||
        t === 'whats-new' ||
        t === 'feedback' ||
        t === 'trash'),
  },
  {
    id: 'shared',
    label: 'กระดานที่แชร์',
    to: '/dashboard?tab=shared',
    icon: Users,
    match: (p, t) => p === '/dashboard' && t === 'shared',
  },
  {
    id: 'recent',
    label: 'กิจกรรมล่าสุด',
    to: '/dashboard?tab=recent',
    icon: Clock,
    match: (p, t) => p === '/dashboard' && t === 'recent',
  },
  {
    id: 'favorites',
    label: 'รายการโปรด',
    to: '/dashboard?tab=favorites',
    icon: Star,
    match: (p, t) => p === '/dashboard' && t === 'favorites',
  },
  {
    id: 'analytics',
    label: 'สถิติการใช้งาน',
    to: '/analytics',
    icon: BarChart3,
    match: (p) => p === '/analytics',
  },
];

function useActiveRail() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const tab = params.get('tab');
  return (item: RailItem) => item.match(pathname, tab);
}

/** Desktop / tablet icon-only navigation rail */
export const NavigationRail: React.FC = () => {
  const isActive = useActiveRail();
  const activeIndex = RAIL_ITEMS.findIndex((item) => isActive(item));

  return (
    <nav
      aria-label="Primary"
      className="hidden md:flex relative z-20 w-[3.625rem] shrink-0 flex-col items-center py-3 gap-1 bg-rail rounded-[14px] overflow-hidden app-panel"
    >
      <NavLink to="/dashboard?tab=home" className="mb-3 mt-0.5" aria-label="TackiPad home">
        <Logo size="sm" iconOnly tooltipSide="right" />
      </NavLink>

      <div className="relative flex flex-col items-center gap-1.5 flex-1">
        {/* Smooth sliding active pill & side indicator bar (rem-locked for proportional tablet scaling) */}
        {activeIndex >= 0 && (
          <div
            aria-hidden
            style={{ transform: `translateY(calc(${activeIndex} * 2.875rem))` }}
            className="pointer-events-none absolute top-0 left-0 w-10 h-10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <span className="absolute inset-0 rounded-xl pill-3d" />
            <span className="absolute -left-[0.5625rem] top-1/2 -translate-y-1/2 w-[3.5px] h-5 rounded-r-full bg-neutral-900 dark:bg-white dark:shadow-[0_0_8px_rgba(255,255,255,0.65)]" />
          </div>
        )}

        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item);
          return (
            <Tooltip key={item.id} label={item.label} side="right">
              <NavLink
                to={item.to}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`relative z-10 w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 hover:scale-105 active:scale-95 ${
                  active
                    ? 'text-ink'
                    : 'text-muted hover:text-ink hover:bg-elevated/60'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </NavLink>
            </Tooltip>
          );
        })}
      </div>

      <ThemeSwitcher side="right" />
    </nav>
  );
};

/** Mobile bottom navigation */
export const MobileNav: React.FC = () => {
  const isActive = useActiveRail();
  return (
    <nav
      aria-label="Primary"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 min-h-[calc(3.75rem+env(safe-area-inset-bottom))] pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] bg-rail/95 backdrop-blur-xl border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-around px-1"
    >
      {RAIL_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item);
        return (
          <NavLink
            key={item.id}
            to={item.to}
            aria-label={item.label}
            aria-current={active ? 'page' : undefined}
            className={`relative flex-1 h-12 max-w-[56px] rounded-xl flex items-center justify-center transition-colors ${
              active ? 'text-ink bg-elevated' : 'text-muted'
            }`}
          >
            {active && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-5 rounded-b-full bg-neutral-900 dark:bg-white" />
            )}
            <Icon className="w-5 h-5" />
          </NavLink>
        );
      })}
    </nav>
  );
};
