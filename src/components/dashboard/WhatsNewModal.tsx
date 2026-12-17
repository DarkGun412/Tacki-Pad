import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  ChangelogBadgeType,
  LATEST_RELEASE,
  hasSeenWhatsNewModal,
  markWhatsNewModalSeenLocal,
} from '../../config/changelog';
import { useAuth } from '../../contexts/AuthContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { readPendingWelcomeOnboarding } from '../../services/welcomeOnboarding';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { Button } from '../ui/Button';

const BADGE_META: Record<
  ChangelogBadgeType,
  {
    label: string;
    icon: React.FC<{ className?: string }>;
    className: string;
  }
> = {
  new: {
    label: 'ฟีเจอร์ใหม่',
    icon: Sparkles,
    className:
      'bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] border-[#5B6799]/25 dark:border-[#96A2D4]/25',
  },
  improved: {
    label: 'ปรับปรุง',
    icon: Zap,
    className:
      'bg-[#A88332]/12 dark:bg-[#D6B466]/14 text-[#8A6A22] dark:text-[#DFC178] border-[#A88332]/25 dark:border-[#D6B466]/25',
  },
  fix: {
    label: 'แก้ไข',
    icon: Wrench,
    className:
      'bg-[#4D7A61]/12 dark:bg-[#84B399]/14 text-[#3A634C] dark:text-[#96C2A9] border-[#4D7A61]/25 dark:border-[#84B399]/25',
  },
};

interface WhatsNewModalHostProps {
  isHomeSection: boolean;
}

/**
 * Displays a one-time "What's New" release announcement modal when a signed-in user
 * lands on the main Home dashboard. Once shown for the current release version, it is
 * persisted both locally and to the user's Firestore profile so it never appears again.
 */
export const WhatsNewModalHost: React.FC<WhatsNewModalHostProps> = ({
  isHomeSection,
}) => {
  const { profile, loading: authLoading } = useAuth();
  const ws = useWorkspace();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const triggeredForKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (authLoading || !profile || !isHomeSection || ws.loading) return;
    if (readPendingWelcomeOnboarding(profile)) return;

    const triggerKey = `${profile.uid}::${LATEST_RELEASE.version}`;
    if (triggeredForKeyRef.current === triggerKey) return;
    if (hasSeenWhatsNewModal(profile, LATEST_RELEASE.version)) return;

    const timer = window.setTimeout(() => {
      // Avoid stacking over another open modal (e.g., Welcome Onboarding)
      if (document.querySelector('[aria-modal="true"]')) return;
      if (hasSeenWhatsNewModal(profile, LATEST_RELEASE.version)) return;

      triggeredForKeyRef.current = triggerKey;
      setOpen(true);

      // Persist immediately on first display so closing/refreshing never shows it twice
      markWhatsNewModalSeenLocal(profile, LATEST_RELEASE.version);
      ws.markUpdatesSeen();
      if (db && !profile.uid.startsWith('demo-')) {
        void setDoc(
          doc(db, 'users', profile.uid),
          { seenWhatsNewVersion: LATEST_RELEASE.version },
          { merge: true }
        ).catch(() => {
          // Non-fatal: localStorage already guarantees single display on this browser
        });
      }
    }, 360);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, profile, isHomeSection, ws.loading]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const { mounted, exiting } = useAnimatedPresence(open, 175);

  if (!mounted || typeof document === 'undefined') return null;

  const handleClose = () => {
    if (profile) {
      markWhatsNewModalSeenLocal(profile, LATEST_RELEASE.version);
    }
    ws.markUpdatesSeen();
    setOpen(false);
  };

  const handleViewAllUpdates = () => {
    handleClose();
    navigate('/dashboard?tab=settings&sub=updates');
  };

  return createPortal(
    <div
      data-modal-dialog={exiting ? undefined : 'true'}
      role={exiting ? undefined : 'dialog'}
      aria-modal={exiting ? undefined : 'true'}
      aria-hidden={exiting || undefined}
      aria-labelledby="whats-new-modal-title"
      onClick={(e) => {
        if (!exiting && e.target === e.currentTarget) handleClose();
      }}
      className={`fixed inset-0 z-[72] flex items-center justify-center p-3 sm:p-6 bg-black/45 dark:bg-black/70 backdrop-blur-sm ${
        exiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
      }`}
    >
      <div
        className={`relative w-full max-w-xl max-h-[88dvh] flex flex-col rounded-3xl sm:rounded-[28px] surface-3d overflow-hidden text-ink ${
          exiting ? 'animate-scale-out' : 'animate-scale-in'
        }`}
      >
        {/* Top Announcement Hero Header */}
        <div className="relative px-5 pt-5 pb-4 sm:px-7 sm:pt-6 sm:pb-5 border-b border-line/60 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#5B6799] dark:text-[#96A2D4] ring-1 ring-inset ring-[#5B6799]/20 dark:ring-[#96A2D4]/25 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-display font-bold uppercase tracking-wider text-muted">
                    อัปเดตใหม่ใน TackiPad
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-code font-bold bg-[#5B6799]/12 dark:bg-[#96A2D4]/15 text-[#495585] dark:text-[#A5B1DE] border border-[#5B6799]/25 dark:border-[#96A2D4]/25">
                    {LATEST_RELEASE.version}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                    <CalendarDays className="w-3 h-3" />
                    {LATEST_RELEASE.date}
                  </span>
                </div>
                <h2
                  id="whats-new-modal-title"
                  className="text-base sm:text-xl font-display font-extrabold tracking-tight text-ink mt-1.5 leading-snug"
                >
                  {LATEST_RELEASE.title}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="ปิดหน้าต่างอัปเดตใหม่"
              className="w-9 h-9 rounded-full btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs sm:text-[13px] text-muted mt-3 leading-relaxed">
            {LATEST_RELEASE.summary}
          </p>
        </div>

        {/* Scrollable Release Highlights */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-7 sm:py-5 space-y-2.5">
          {LATEST_RELEASE.items.map((item, idx) => {
            const badge = BADGE_META[item.type];
            const BadgeIcon = badge.icon;
            return (
              <div
                key={idx}
                className="flex items-start gap-2.5 rounded-2xl bg-elevated/50 dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.07] px-3.5 py-3"
              >
                <span
                  className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${badge.className}`}
                >
                  <BadgeIcon className="w-3 h-3" />
                  {badge.label}
                </span>
                <p className="flex-1 min-w-0 text-xs sm:text-[13px] text-ink/90 leading-relaxed">
                  {item.text}
                </p>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 sm:px-7 sm:py-4 border-t border-line/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0 bg-canvas/35 dark:bg-white/[0.015]">
          <button
            type="button"
            onClick={handleViewAllUpdates}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-muted hover:text-ink hover:bg-elevated/70 transition-colors"
          >
            <span>ดูประวัติอัปเดตทั้งหมด</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <Button type="button" size="md" onClick={handleClose}>
            รับทราบ เริ่มใช้งานเลย
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
