import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { PersonStanding, User } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Tooltip } from '../ui/Tooltip';
import { AccessibilityModal } from '../ui/AccessibilityModal';
import { openUserProfile } from '../profile/UserProfileModal';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { resolveCleanMemberHandle } from '../../services/authService';

interface ProfileMenuProps {
  /** 'pill' shows avatar + name (Dashboard header); 'avatar' shows compact circular avatar (Board toolbar) */
  variant?: 'pill' | 'avatar';
  tooltipSide?: 'bottom' | 'top' | 'right' | 'left';
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  variant = 'pill',
  tooltipSide = 'bottom',
}) => {
  const { profile, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const { mounted, exiting } = useAnimatedPresence(open, 145);
  const [accessibilityOpen, setAccessibilityOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    openUp: false,
    arrowLeft: 248,
    ready: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) {
      if (!mounted) {
        setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      }
      return;
    }

    const updatePos = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const panelW = panelRef.current?.offsetWidth || 280;
      const panelH = panelRef.current?.offsetHeight || 310;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 10;

      const btnCenter = rect.left + rect.width / 2;
      const rightEdgeBias = Math.max(0, 22 - rect.width / 2);
      const desiredLeft = rect.right - panelW + rightEdgeBias;
      const left = Math.max(pad, Math.min(desiredLeft, vw - panelW - pad));
      const openUp = vh - rect.bottom - 12 < panelH && rect.top > panelH;
      const top = openUp
        ? Math.max(pad, rect.top - panelH - 10)
        : Math.min(vh - panelH - pad, rect.bottom + 10);
      const arrowLeft = Math.max(20, Math.min(panelW - 20, btnCenter - left));

      setCoords({ top, left, openUp, arrowLeft, ready: true });
    };

    updatePos();
    const rafId = requestAnimationFrame(updatePos);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!profile) return null;

  const handleSubtitle = resolveCleanMemberHandle(profile);

  const handleLogout = async () => {
    setOpen(false);
    try {
      await logout();
      showToast({ type: 'info', title: 'ออกจากระบบแล้ว', description: 'แล้วพบกันใหม่!' });
      navigate('/');
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถออกจากระบบได้' });
    }
  };

  return (
    <>
      {variant === 'avatar' ? (
        <Tooltip label={profile.displayName} side={tooltipSide} disabled={open}>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen((p) => !p)}
            aria-label="เมนูบัญชีผู้ใช้"
            aria-expanded={open}
            aria-haspopup="menu"
            className={`rounded-full p-0.5 transition-all duration-150 hover:scale-105 active:scale-95 focus:outline-none ${
              open
                ? 'ring-2 ring-neutral-900/70 dark:ring-white/70'
                : 'ring-1 ring-line/80 hover:ring-neutral-400 dark:hover:ring-neutral-500'
            }`}
          >
            <Avatar name={profile.displayName} src={profile.photoURL} size="xs" />
          </button>
        </Tooltip>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((p) => !p)}
          aria-label="เมนูบัญชีผู้ใช้"
          aria-expanded={open}
          aria-haspopup="menu"
          className="flex items-center gap-2 p-0.5 sm:pr-2.5 rounded-full btn-3d btn-3d-light"
        >
          <Avatar name={profile.displayName} src={profile.photoURL} size="sm" />
          <span className="hidden sm:inline text-xs font-medium text-ink max-w-[110px] truncate">
            {profile.displayName}
          </span>
        </button>
      )}

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role={exiting ? undefined : 'menu'}
            aria-hidden={exiting || undefined}
            aria-label="เมนูโปรไฟล์ผู้ใช้"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              opacity: coords.ready ? 1 : 0,
            }}
            className={`z-[100] w-[280px] rounded-2xl menu-3d p-5 ${
              exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ left: coords.arrowLeft - 5.5 }}
              className={`menu-caret ${
                coords.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
              }`}
            />
            {/* Top Row: Large Avatar */}
            <div className="flex items-start">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openUserProfile({
                    userId: profile.uid,
                    displayName: profile.displayName,
                    photoURL: profile.photoURL,
                    anchorEl: triggerRef.current,
                  });
                }}
                title="ดูโปรไฟล์ของฉัน"
                className="rounded-full p-0.5 ring-1 ring-line/70 shadow-soft hover:ring-neutral-400 dark:hover:ring-neutral-500 transition-all active:scale-95 focus:outline-none"
              >
                <Avatar name={profile.displayName} src={profile.photoURL} size="xl" />
              </button>
            </div>

            {/* User Identity */}
            <div className="mt-4">
              <p className="text-[17px] font-display font-bold text-ink leading-snug truncate">
                {profile.displayName}
              </p>
              {handleSubtitle && (
                <p className="text-xs text-muted truncate mt-0.5">{handleSubtitle}</p>
              )}
            </div>

            {/* Navigation Rows with Clean Hairline Divider */}
            <div className="mt-4 pt-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  setAccessibilityOpen(true);
                }}
                className="group w-full flex items-center gap-3.5 px-2.5 py-2.5 rounded-xl text-sm font-medium text-ink hover:bg-elevated/80 transition-colors text-left"
              >
                <PersonStanding className="w-[18px] h-[18px] text-muted group-hover:text-ink transition-colors shrink-0" />
                <span>การตั้งค่าการเข้าถึง</span>
              </button>

              <div className="my-1 ml-10 mr-2 h-px bg-line/70" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  openUserProfile({
                    userId: profile.uid,
                    displayName: profile.displayName,
                    photoURL: profile.photoURL,
                    anchorEl: triggerRef.current,
                  });
                }}
                className="group w-full flex items-center gap-3.5 px-2.5 py-2.5 rounded-xl text-sm font-medium text-ink hover:bg-elevated/80 transition-colors text-left"
              >
                <User className="w-[18px] h-[18px] text-muted group-hover:text-ink transition-colors shrink-0" />
                <span>โปรไฟล์ของฉัน</span>
              </button>
            </div>

            {/* Full-Width Studio 3D Pill Logout CTA */}
            <div className="mt-4 pt-1">
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="w-full h-11 rounded-full btn-3d btn-3d-danger text-sm font-semibold flex items-center justify-center active:scale-[0.98]"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>,
          document.body
        )}

      <AccessibilityModal
        isOpen={accessibilityOpen}
        onClose={() => setAccessibilityOpen(false)}
      />
    </>
  );
};
