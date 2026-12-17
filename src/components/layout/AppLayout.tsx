import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { PanelLeftOpen, Menu } from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { getFolderPath } from '../../utils/folders';
import { NavigationRail, MobileNav } from './NavigationRail';
import { WorkspaceSidebar } from './WorkspaceSidebar';
import { NotificationsMenu } from './NotificationsMenu';
import { ProfileMenu } from './ProfileMenu';
import { Breadcrumbs, Crumb } from '../ui/Breadcrumbs';
import { Logo } from '../ui/Logo';
import { Tooltip } from '../ui/Tooltip';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';

const SECTION_LABELS: Record<string, string> = {
  home: 'หน้าแรก',
  'my-boards': 'พื้นที่ทำงานของฉัน',
  'all-members': 'สมาชิกทั้งหมด',
  'all-boards': 'กระดานของทุกคน',
  shared: 'กระดานที่แชร์',
  public: 'กระดานสาธารณะ',
  settings: 'การตั้งค่า',
  'whats-new': 'การตั้งค่า',
  feedback: 'การตั้งค่า',
  recent: 'กิจกรรมล่าสุด',
  favorites: 'รายการโปรด',
  trash: 'ถังขยะ',
};

const SETTINGS_SUB_LABELS: Record<string, string> = {
  profile: 'โปรไฟล์ของฉัน',
  security: 'รหัสผ่าน และความปลอดภัย',
  'invite-links': 'ลิงก์เชิญเพื่อน',
  storage: 'พื้นที่จัดเก็บ & ทรัพยากร',
  updates: 'การอัปเดตของเว็บ',
  feedback: 'ส่งความคิดเห็นในการพัฒนา',
  guide: 'คู่มือเบื้องต้น',
  legal: 'ข้อกำหนดและข้อตกลง',
  'delete-account': 'ลบบัญชี',
};

const SIDEBAR_KEY = 'tackipad_sidebar_collapsed';
const SIDEBAR_WIDTH_KEY = 'tackipad_sidebar_width';
const MAX_SIDEBAR_WIDTH = 440;

function getDefaultSidebarWidth(): number {
  if (typeof window === 'undefined') return 264;
  if (window.innerWidth < 1024) return 208;
  if (window.innerWidth < 1280) return 234;
  return 264;
}

function getMinSidebarWidth(): number {
  if (typeof window === 'undefined') return 216;
  if (window.innerWidth < 1024) return 184;
  if (window.innerWidth < 1280) return 198;
  return 216;
}

function getMaxSidebarWidth(): number {
  if (typeof window === 'undefined') return MAX_SIDEBAR_WIDTH;
  const vw = window.innerWidth;
  const railW = vw < 1024 ? 50 : vw < 1280 ? 53 : 58;
  const minMain = vw < 1024 ? 410 : vw < 1280 ? 450 : 480;
  const minW = getMinSidebarWidth();
  const available = vw - railW - 24 - 20 - minMain;
  return Math.max(minW, Math.min(MAX_SIDEBAR_WIDTH, available));
}

function clampSidebarWidth(width: number): number {
  return Math.round(Math.max(getMinSidebarWidth(), Math.min(getMaxSidebarWidth(), width)));
}

function readInitialSidebarWidth(): number {
  try {
    const raw = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    if (Number.isFinite(raw) && raw > 0) return clampSidebarWidth(raw);
  } catch {
    // Ignore storage read errors
  }
  return getDefaultSidebarWidth();
}

function hasSavedSidebarWidth(): boolean {
  try {
    const raw = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    return Number.isFinite(raw) && raw > 0;
  } catch {
    return false;
  }
}

/** Three-panel shell: icon rail · workspace sidebar · main content (desktop + tablets >= 768px) */
export const AppLayout: React.FC = () => {
  const ws = useWorkspace();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1');
  const [sidebarWidth, setSidebarWidth] = useState<number>(readInitialSidebarWidth);
  const hasUserResizedRef = useRef<boolean>(hasSavedSidebarWidth());
  const [isResizing, setIsResizing] = useState(false);
  const resizeStateRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const sidebarWidthRef = useRef(sidebarWidth);
  sidebarWidthRef.current = sidebarWidth;
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
  }, [collapsed]);

  useEffect(() => {
    if (isResizing || !hasUserResizedRef.current) return;
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage write errors
    }
  }, [sidebarWidth, isResizing]);

  useEffect(() => {
    if (!isDesktop) return;
    const onResize = () =>
      setSidebarWidth((prev) =>
        hasUserResizedRef.current ? clampSidebarWidth(prev) : getDefaultSidebarWidth()
      );
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isDesktop]);

  useEffect(() => {
    if (!isResizing) return;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (e: PointerEvent) => {
      const state = resizeStateRef.current;
      if (!state) return;
      hasUserResizedRef.current = true;
      setSidebarWidth(clampSidebarWidth(state.startWidth + (e.clientX - state.startX)));
    };

    const stopResize = () => {
      resizeStateRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('pointercancel', stopResize);
    window.addEventListener('blur', stopResize);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('pointercancel', stopResize);
      window.removeEventListener('blur', stopResize);
    };
  }, [isResizing]);

  useEffect(() => {
    if ((collapsed || !isDesktop) && isResizing) {
      resizeStateRef.current = null;
      setIsResizing(false);
    }
  }, [collapsed, isDesktop, isResizing]);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (collapsed || e.button !== 0) return;
    e.preventDefault();
    resizeStateRef.current = { startX: e.clientX, startWidth: sidebarWidthRef.current };
    setIsResizing(true);
  };

  const resetSidebarWidth = () => {
    hasUserResizedRef.current = false;
    try {
      localStorage.removeItem(SIDEBAR_WIDTH_KEY);
    } catch {
      // Ignore storage errors
    }
    setSidebarWidth(getDefaultSidebarWidth());
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (collapsed) return;
    const step = e.shiftKey ? 32 : 16;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      hasUserResizedRef.current = true;
      setSidebarWidth((w) => clampSidebarWidth(w - step));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      hasUserResizedRef.current = true;
      setSidebarWidth((w) => clampSidebarWidth(w + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      hasUserResizedRef.current = true;
      setSidebarWidth(getMinSidebarWidth());
    } else if (e.key === 'End') {
      e.preventDefault();
      hasUserResizedRef.current = true;
      setSidebarWidth(getMaxSidebarWidth());
    } else if (e.key === 'Enter' || e.key === '0') {
      e.preventDefault();
      resetSidebarWidth();
    }
  };

  // Close the drawer on route changes
  useEffect(() => setDrawerOpen(false), [location.pathname, location.search]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const crumbs: Crumb[] = useMemo(() => {
    const base: Crumb[] = [{ label: 'TackiPad', to: '/dashboard?tab=home' }];
    if (location.pathname === '/analytics') return [...base, { label: 'สถิติการใช้งาน' }];
    if (location.pathname === '/settings') return [...base, { label: 'การตั้งค่า' }];
    if (ws.section === 'my-boards') {
      const path = getFolderPath(ws.folders, ws.selectedFolderId);
      return [
        ...base,
        { label: 'พื้นที่ทำงานของฉัน', to: path.length ? '/dashboard?tab=my-boards' : undefined },
        ...path.map((f, i) => ({
          label: f.name,
          to: i < path.length - 1 ? `/dashboard?tab=my-boards&folder=${f.id}` : undefined,
        })),
      ];
    }
    if (ws.section === 'settings' || ws.section === 'whats-new' || ws.section === 'feedback') {
      const subParam =
        searchParams.get('sub') ||
        (ws.section === 'whats-new'
          ? 'updates'
          : ws.section === 'feedback'
          ? 'feedback'
          : 'profile');
      const subLabel = SETTINGS_SUB_LABELS[subParam] || SETTINGS_SUB_LABELS.profile;
      return [
        ...base,
        { label: 'การตั้งค่า', to: '/dashboard?tab=settings&sub=profile' },
        { label: subLabel },
      ];
    }
    return [...base, { label: SECTION_LABELS[ws.section] || 'หน้าแรก' }];
  }, [location.pathname, searchParams, ws.section, ws.folders, ws.selectedFolderId]);

  const showInlineSidebar = isDesktop && !collapsed;
  const toggleSidebar = () => (isDesktop ? setCollapsed((c) => !c) : setDrawerOpen((o) => !o));

  const mainRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const pageKey = `${location.pathname}|${ws.section}|${ws.selectedFolderId || ''}|${ws.tagFilter || ''}`;

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setScrolled(false);
  }, [pageKey]);

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-canvas md:bg-app app-shell-bg md:p-2.5 lg:p-3 text-ink">
      <div className="h-full flex">
        <NavigationRail />

        {/* Workspace sidebar (floating resizable panel on desktop with smooth collapse/expand) */}
        {isDesktop && (
          <>
            <aside
              aria-label="พื้นที่ทำงาน"
              aria-hidden={collapsed}
              inert={collapsed ? true : undefined}
              style={{ width: collapsed ? 0 : sidebarWidth }}
              className={`relative z-0 shrink-0 ${
                isResizing
                  ? ''
                  : 'transition-[width,margin-left,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width,margin-left,opacity]'
              } ${
                collapsed
                  ? 'ml-0 opacity-0 pointer-events-none select-none'
                  : 'ml-2.5 opacity-100'
              }`}
            >
              <div
                style={{ width: sidebarWidth }}
                className={`h-full rounded-[14px] overflow-hidden bg-sidebar app-panel ${
                  isResizing
                    ? ''
                    : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform'
                } ${collapsed ? '-translate-x-5' : 'translate-x-0'}`}
              >
                <WorkspaceSidebar
                  isCollapsed={collapsed}
                  onCollapse={() => setCollapsed(true)}
                />
              </div>
            </aside>

            {/* Hover-revealed resize handle inside the 10px gutter */}
            <Tooltip
              label="ลากเพื่อปรับความกว้าง · ดับเบิลคลิกเพื่อคืนค่าเริ่มต้น"
              side="right"
              disabled={collapsed || isResizing}
              className="relative z-30 h-full shrink-0"
            >
              <div
                role={collapsed ? undefined : 'separator'}
                aria-orientation={collapsed ? undefined : 'vertical'}
                aria-label={collapsed ? undefined : 'ลากเพื่อปรับความกว้างแถบด้านข้าง'}
                aria-valuemin={collapsed ? undefined : getMinSidebarWidth()}
                aria-valuemax={collapsed ? undefined : getMaxSidebarWidth()}
                aria-valuenow={collapsed ? undefined : sidebarWidth}
                aria-hidden={collapsed || undefined}
                tabIndex={collapsed ? -1 : 0}
                onPointerDown={handleResizePointerDown}
                onDoubleClick={() => {
                  if (!collapsed) resetSidebarWidth();
                }}
                onKeyDown={handleResizeKeyDown}
                className={`group relative w-2.5 h-full shrink-0 select-none touch-none outline-none ${
                  collapsed ? 'pointer-events-none' : 'cursor-col-resize'
                }`}
              >
                {!collapsed && (
                  <>
                    <span aria-hidden className="absolute -inset-x-1 inset-y-0" />
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 inset-y-4 w-[2px] rounded-full transition-all duration-150 ease-out ${
                        isResizing
                          ? 'opacity-100 bg-neutral-700/45 dark:bg-neutral-200/45'
                          : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 bg-neutral-500/25 dark:bg-neutral-400/25'
                      }`}
                    />
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[3.5px] rounded-full transition-all duration-150 ease-out ${
                        isResizing
                          ? 'h-20 opacity-100 scale-x-105 bg-neutral-900 dark:bg-white shadow-[0_0_8px_rgba(0,0,0,0.2)] dark:shadow-[0_0_10px_rgba(255,255,255,0.35)]'
                          : 'h-12 opacity-0 scale-y-75 group-hover:opacity-100 group-hover:scale-y-100 group-focus-visible:opacity-100 group-focus-visible:scale-y-100 bg-neutral-600/80 dark:bg-neutral-300/80'
                      }`}
                    />
                  </>
                )}
              </div>
            </Tooltip>
          </>
        )}

        {/* Drawer (tablet & mobile with smooth slide in/out) */}
        {!isDesktop && (
          <div
            aria-hidden={!drawerOpen}
            inert={!drawerOpen ? true : undefined}
            className={`fixed inset-0 z-50 flex transition-[visibility] duration-300 ${
              drawerOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
            }`}
          >
            <div
              className={`absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                drawerOpen ? 'opacity-100' : 'opacity-0'
              }`}
              onClick={() => setDrawerOpen(false)}
            />
            <aside
              aria-label="พื้นที่ทำงาน"
              className={`relative w-[300px] max-w-[88vw] h-full shadow-float transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                drawerOpen ? 'translate-x-0' : '-translate-x-full'
              }`}
            >
              <WorkspaceSidebar
                showCollapse={false}
                isCollapsed={!drawerOpen}
                onCollapse={() => setDrawerOpen(false)}
                onNavigate={() => setDrawerOpen(false)}
              />
            </aside>
          </div>
        )}

        {/* Main content panel (header sits sticky inside scrolling main so cards & folders glide behind the frosted glass) */}
        <div
          className={`relative z-10 flex-1 min-w-0 h-full flex flex-col bg-canvas md:rounded-[14px] md:overflow-hidden app-panel ${
            isDesktop ? '' : 'md:ml-2.5'
          }`}
        >
          <main
            ref={mainRef}
            data-dashboard-scroller="true"
            onScroll={(e) => {
              const isScrolled = e.currentTarget.scrollTop > 4;
              setScrolled((prev) => (prev === isScrolled ? prev : isScrolled));
            }}
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden relative pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-0"
          >
          <header
            className={`sticky top-0 z-20 min-h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 bg-canvas/75 dark:bg-canvas/70 backdrop-blur-xl backdrop-saturate-150 border-b transition-[border-color,box-shadow,background-color] duration-200 ${
              scrolled
                ? 'border-black/[0.07] dark:border-white/[0.08] shadow-[0_6px_20px_-10px_rgba(0,0,0,0.14)] dark:shadow-[0_8px_24px_-10px_rgba(0,0,0,0.55)]'
                : 'border-transparent'
            }`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div
                aria-hidden={showInlineSidebar}
                className={`shrink-0 overflow-hidden transition-[width,opacity,transform,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  !showInlineSidebar
                    ? 'w-9 opacity-100 translate-x-0 scale-100'
                    : 'w-0 -mr-1.5 sm:-mr-2 opacity-0 -translate-x-2 scale-90 pointer-events-none'
                }`}
              >
                <Tooltip label="แสดงแถบด้านข้าง" side="bottom" disabled={showInlineSidebar}>
                  <button
                    onClick={toggleSidebar}
                    tabIndex={showInlineSidebar ? -1 : 0}
                    aria-label="แสดงแถบด้านข้าง"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors active:scale-95 shrink-0"
                  >
                    {isDesktop ? (
                      <PanelLeftOpen className="w-[18px] h-[18px]" />
                    ) : (
                      <Menu className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </Tooltip>
              </div>
              <Link
                to="/dashboard?tab=home"
                aria-label="TackiPad หน้าแรก"
                className="sm:hidden inline-flex items-center shrink-0"
              >
                <Logo size="sm" />
              </Link>
              <div key={pageKey} className="hidden sm:block min-w-0 crumb-enter">
                <Breadcrumbs items={crumbs} className="flex" />
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="md:hidden">
                <ThemeSwitcher />
              </div>
              <NotificationsMenu />
              <ProfileMenu />
            </div>
          </header>

            <div
              key={pageKey}
              className="max-w-[1400px] mx-auto px-3.5 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-5 lg:py-6 xl:py-8 page-enter"
            >
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <MobileNav />
    </div>
  );
};
