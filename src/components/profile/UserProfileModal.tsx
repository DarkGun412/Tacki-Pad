import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
  Globe,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { sanitizeLegacyBio } from '../../services/authService';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  fetchUserProfileDetails,
  getRelationship,
  getUserFriendIds,
  removeFriend,
  ResolvedProfileDetails,
  sendFriendRequest,
  SocialGraph,
  subscribeToSocialGraph,
} from '../../services/friendService';
import { Avatar } from '../ui/Avatar';
import { BoardIcon } from '../ui/BoardIcon';
import { Button } from '../ui/Button';
import { useAnimatedPresence, useRetainedValue } from '../../hooks/useAnimatedPresence';

export interface ProfileAnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ProfileLookupTarget {
  userId?: string;
  displayName?: string;
  photoURL?: string;
  coverURL?: string;
  anchorEl?: HTMLElement | null;
  anchorRect?: ProfileAnchorRect | null;
}

type PopoverSide = 'bottom' | 'top' | 'right' | 'left' | 'center';

type ProfileOpenListener = (target: ProfileLookupTarget) => void;
const openListeners = new Set<ProfileOpenListener>();

let lastPointerAnchor: {
  el: HTMLElement | null;
  rect: ProfileAnchorRect | null;
  at: number;
} | null = null;

function snapshotRect(el: HTMLElement | null | undefined): ProfileAnchorRect | null {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    left: r.left,
    top: r.top,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
  };
}

// Track the last clicked trigger element so every openUserProfile() call gets a speech-bubble anchor automatically
if (typeof window !== 'undefined') {
  const capturePointerAnchor = (e: Event) => {
    const raw = e.target as HTMLElement | null;
    if (!raw) return;
    if (raw.closest('[data-profile-modal="true"]')) return;
    const trigger =
      (raw.closest('button, a, [role="button"]') as HTMLElement | null) || raw;
    lastPointerAnchor = {
      el: trigger,
      rect: snapshotRect(trigger),
      at: Date.now(),
    };
  };
  window.addEventListener('mousedown', capturePointerAnchor, true);
  window.addEventListener('touchstart', capturePointerAnchor, true);
}

/** Open the speech-bubble user profile popover from anywhere in TackiPad */
export function openUserProfile(target: ProfileLookupTarget): void {
  if (!target.userId && !target.displayName) return;

  let anchorEl = target.anchorEl ?? null;
  let anchorRect = target.anchorRect ?? snapshotRect(anchorEl);

  if (!anchorEl && !anchorRect) {
    if (lastPointerAnchor && Date.now() - lastPointerAnchor.at < 600) {
      anchorEl = lastPointerAnchor.el;
      anchorRect = snapshotRect(anchorEl) || lastPointerAnchor.rect;
    } else if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
    ) {
      anchorEl = document.activeElement;
      anchorRect = snapshotRect(anchorEl);
    }
  }

  const enriched: ProfileLookupTarget = {
    ...target,
    anchorEl,
    anchorRect,
  };
  openListeners.forEach((fn) => fn(enriched));
}

function formatMonthYear(timestamp?: number): string {
  if (!timestamp) return 'สมาชิก';
  try {
    return new Date(timestamp).toLocaleDateString('th-TH', {
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'สมาชิก';
  }
}

const GAP = 12;
const VIEWPORT_PAD = 12;

export const UserProfileModalHost: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [target, setTarget] = useState<ProfileLookupTarget | null>(null);
  const { mounted, exiting } = useAnimatedPresence(Boolean(target), 145);
  const activeTarget = useRetainedValue(target, mounted);
  const [details, setDetails] = useState<ResolvedProfileDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [socialGraph, setSocialGraph] = useState<SocialGraph>({
    requests: {},
    friendships: {},
  });
  const [busy, setBusy] = useState(false);
  const [confirmUnfriend, setConfirmUnfriend] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    effectiveSide: PopoverSide;
    arrowOffset: number;
    ready: boolean;
  }>({
    top: 0,
    left: 0,
    effectiveSide: 'bottom',
    arrowOffset: 24,
    ready: false,
  });

  const panelRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<ProfileLookupTarget | null>(null);
  const lockedSideRef = useRef<PopoverSide | null>(null);
  const openedAtRef = useRef<number>(0);
  const suppressedReopenRef = useRef<{ el: HTMLElement; at: number } | null>(null);
  targetRef.current = target;

  // Register global opener listener
  useEffect(() => {
    const handler: ProfileOpenListener = (nextTarget) => {
      if (
        nextTarget.anchorEl &&
        suppressedReopenRef.current &&
        suppressedReopenRef.current.el === nextTarget.anchorEl &&
        Date.now() - suppressedReopenRef.current.at < 350
      ) {
        suppressedReopenRef.current = null;
        return;
      }
      suppressedReopenRef.current = null;
      lockedSideRef.current = null;
      openedAtRef.current = Date.now();
      setTarget(nextTarget);
      setLoadingDetails(true);
      setConfirmUnfriend(false);
    };
    openListeners.add(handler);
    return () => {
      openListeners.delete(handler);
    };
  }, []);

  // Subscribe to real-time social graph while popover is open
  useEffect(() => {
    if (!target) return;
    return subscribeToSocialGraph(setSocialGraph);
  }, [target]);

  // Clear transient profile state only after exit animation finishes
  useEffect(() => {
    if (!mounted) {
      setDetails(null);
      setLoadingDetails(false);
      setConfirmUnfriend(false);
    }
  }, [mounted]);

  // Fetch full profile details whenever target user changes
  useEffect(() => {
    if (!target) {
      return;
    }
    let active = true;
    setLoadingDetails(true);
    setConfirmUnfriend(false);

    setDetails({
      uid: target.userId || '',
      displayName: target.displayName || 'สมาชิก TackiPad',
      photoURL: target.photoURL || '',
      coverURL: '',
      email: '',
      bio: '',
      publicBoards: [],
    });

    void fetchUserProfileDetails(target)
      .then((res) => {
        if (!active || !res) return;
        setDetails(res);
      })
      .finally(() => {
        if (active) setLoadingDetails(false);
      });

    return () => {
      active = false;
    };
  }, [target?.userId, target?.displayName, target?.photoURL]);

  // Speech-bubble positioning with viewport collision avoidance & caret alignment
  // Locks effectiveSide per open session so Skeleton -> Loaded NEVER jumps to a different side/position!
  useLayoutEffect(() => {
    if (!target) {
      if (!mounted) {
        lockedSideRef.current = null;
        setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      }
      return;
    }

    const updatePos = (allowRecomputeSide = false) => {
      const panelEl = panelRef.current;
      const activeTarget = targetRef.current;
      if (!panelEl || !activeTarget) return;

      const panelW = panelEl.offsetWidth || 312;
      const panelH = panelEl.offsetHeight || 220;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxBudgetH = Math.min(Math.max(240, vh - 76), 460);
      const stableH = Math.min(Math.max(panelH, 380), maxBudgetH);

      const liveRect = snapshotRect(activeTarget.anchorEl);
      const rect = liveRect || activeTarget.anchorRect || null;

      if (!rect) {
        lockedSideRef.current = 'center';
        setCoords({
          top: Math.max(VIEWPORT_PAD, (vh - stableH) / 2),
          left: Math.max(VIEWPORT_PAD, (vw - panelW) / 2),
          effectiveSide: 'center',
          arrowOffset: 0,
          ready: true,
        });
        return;
      }

      const topSafePad = rect.top > 64 ? 64 : VIEWPORT_PAD;
      const spaceBottom = vh - rect.bottom - GAP - VIEWPORT_PAD;
      const spaceTop = rect.top - GAP - topSafePad;
      const spaceRight = vw - rect.right - GAP - VIEWPORT_PAD;
      const spaceLeft = rect.left - GAP - VIEWPORT_PAD;

      let effectiveSide: PopoverSide = lockedSideRef.current || 'bottom';
      if (!lockedSideRef.current || allowRecomputeSide) {
        if (spaceBottom >= stableH) {
          effectiveSide = 'bottom';
        } else if (spaceTop >= stableH) {
          effectiveSide = 'top';
        } else if (spaceRight >= panelW && vw >= 640) {
          effectiveSide = 'right';
        } else if (spaceLeft >= panelW && vw >= 640) {
          effectiveSide = 'left';
        } else {
          effectiveSide = spaceBottom >= spaceTop ? 'bottom' : 'top';
        }
        lockedSideRef.current = effectiveSide;
      }

      let top = 0;
      let left = 0;

      if (effectiveSide === 'bottom' || effectiveSide === 'top') {
        const idealLeft = rect.left + rect.width / 2 - panelW / 2;
        left = Math.max(VIEWPORT_PAD, Math.min(idealLeft, vw - panelW - VIEWPORT_PAD));
        top =
          effectiveSide === 'top'
            ? Math.max(topSafePad, rect.top - panelH - GAP)
            : Math.min(
                Math.max(topSafePad, vh - stableH - VIEWPORT_PAD),
                rect.bottom + GAP
              );
        // Ensure loaded panel never clips below viewport if taller than stableH
        if (effectiveSide === 'bottom' && top + panelH > vh - VIEWPORT_PAD) {
          top = Math.max(topSafePad, vh - panelH - VIEWPORT_PAD);
        }
      } else {
        const idealTop = rect.top + rect.height / 2 - 96;
        top = Math.max(
          topSafePad,
          Math.min(idealTop, Math.max(topSafePad, vh - stableH - VIEWPORT_PAD))
        );
        if (top + panelH > vh - VIEWPORT_PAD) {
          top = Math.max(topSafePad, vh - panelH - VIEWPORT_PAD);
        }
        left =
          effectiveSide === 'left'
            ? Math.max(VIEWPORT_PAD, rect.left - panelW - GAP)
            : Math.min(Math.max(VIEWPORT_PAD, vw - panelW - VIEWPORT_PAD), rect.right + GAP);
      }

      const arrowOffset =
        effectiveSide === 'bottom' || effectiveSide === 'top'
          ? Math.max(22, Math.min(panelW - 22, rect.left + rect.width / 2 - left))
          : Math.max(22, Math.min(panelH - 22, rect.top + rect.height / 2 - top));

      setCoords({ top, left, effectiveSide, arrowOffset, ready: true });
    };

    const onResize = () => updatePos(true);
    const onScroll = (e: Event) => {
      // Allow scrolling inside the profile popover itself
      const scrollNode = e.target as Node | null;
      if (scrollNode && panelRef.current?.contains(scrollNode)) return;
      if (Date.now() - openedAtRef.current < 120) return;

      // Only dismiss if the scrolled container is the page or contains the anchor element
      const anchorEl = targetRef.current?.anchorEl;
      const isDocumentScroll =
        e.target === window ||
        e.target === document ||
        e.target === document.documentElement ||
        e.target === document.body;
      const scrollsAnchor =
        !anchorEl ||
        isDocumentScroll ||
        (scrollNode instanceof Node && scrollNode.contains(anchorEl));

      if (!scrollsAnchor) return;

      lockedSideRef.current = null;
      setTarget(null);
      setConfirmUnfriend(false);
    };
    const onObserve = () => updatePos(false);

    updatePos(false);
    const rafId = requestAnimationFrame(() => updatePos(false));
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && panelRef.current) {
      ro = new ResizeObserver(onObserve);
      ro.observe(panelRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      ro?.disconnect();
    };
  }, [target, mounted, details, loadingDetails, confirmUnfriend]);

  // Dismiss on outside click/touch or Escape key (without closing underlying modals)
  useEffect(() => {
    if (!target) return;

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const node = e.target as Node | null;
      if (!node) return;
      if (panelRef.current?.contains(node)) return;

      const anchorEl = targetRef.current?.anchorEl;
      if (anchorEl && anchorEl.contains(node)) {
        suppressedReopenRef.current = { el: anchorEl, at: Date.now() };
      }
      setTarget(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setTarget(null);
      }
    };

    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('touchstart', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('touchstart', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [target]);

  const targetUid = details?.uid || activeTarget?.userId || '';
  const isMe = Boolean(profile?.uid && targetUid && profile.uid === targetUid);

  const targetFriendIds = useMemo(
    () => getUserFriendIds(socialGraph, targetUid),
    [socialGraph, targetUid]
  );

  if (!mounted || !activeTarget || typeof document === 'undefined') return null;

  const displayName = details?.displayName || activeTarget.displayName || 'สมาชิก TackiPad';
  const photoURL =
    activeTarget.photoURL !== undefined && activeTarget.photoURL.startsWith('blob:')
      ? activeTarget.photoURL
      : details?.photoURL ?? activeTarget.photoURL ?? '';
  const coverURL =
    activeTarget.coverURL !== undefined
      ? activeTarget.coverURL
      : details?.coverURL || (isMe ? profile?.coverURL || '' : '');
  const handleSubtitle = details?.email || '';
  const bio = sanitizeLegacyBio(details?.bio);
  const publicBoards = details?.publicBoards || [];
  const relationship = getRelationship(socialGraph, profile?.uid, targetUid);

  const handleClose = () => {
    setTarget(null);
  };

  const handleSendFriendRequest = async () => {
    if (!profile || !targetUid || busy) return;
    setBusy(true);
    try {
      const res = await sendFriendRequest(profile, {
        uid: targetUid,
        displayName,
        photoURL,
      });
      if (res.status === 'accepted_mutual') {
        showToast({
          type: 'success',
          title: `คุณและ ${displayName} เป็นเพื่อนกันแล้ว!`,
        });
      } else if (res.status === 'already_friends') {
        showToast({ type: 'info', title: 'คุณเป็นเพื่อนกันอยู่แล้ว' });
      } else {
        showToast({
          type: 'success',
          title: `ส่งคำขอเป็นเพื่อนถึง ${displayName} แล้ว`,
          description: 'อีกฝ่ายจะได้รับการแจ้งเตือนเพื่อกดรับหรือปฏิเสธ',
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถส่งคำขอเป็นเพื่อนได้',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!profile || !relationship.request || busy) return;
    setBusy(true);
    try {
      await cancelFriendRequest(relationship.request.id, profile.uid);
      showToast({ type: 'info', title: 'ยกเลิกคำขอเป็นเพื่อนแล้ว' });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถยกเลิกคำขอได้' });
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptIncoming = async () => {
    if (!profile || !relationship.request || busy) return;
    setBusy(true);
    try {
      await acceptFriendRequest(relationship.request.id, profile, undefined, {
        actorId: targetUid,
        actorName: displayName,
      });
      showToast({
        type: 'success',
        title: `รับ ${displayName} เป็นเพื่อนเรียบร้อยแล้ว!`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถรับคำขอได้',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineIncoming = async () => {
    if (!profile || !relationship.request || busy) return;
    setBusy(true);
    try {
      await declineFriendRequest(
        relationship.request.id,
        profile,
        undefined,
        displayName
      );
      showToast({ type: 'info', title: `ปฏิเสธคำขอเป็นเพื่อนจาก ${displayName} แล้ว` });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถปฏิเสธคำขอได้' });
    } finally {
      setBusy(false);
    }
  };

  const handleUnfriend = async () => {
    if (!profile || !targetUid || busy) return;
    setBusy(true);
    try {
      await removeFriend(profile.uid, targetUid);
      setConfirmUnfriend(false);
      showToast({ type: 'info', title: `เลิกเป็นเพื่อนกับ ${displayName} แล้ว` });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถดำเนินการได้' });
    } finally {
      setBusy(false);
    }
  };

  const caretSideClass =
    coords.effectiveSide === 'bottom'
      ? 'menu-caret-top'
      : coords.effectiveSide === 'top'
      ? 'menu-caret-bottom'
      : coords.effectiveSide === 'right'
      ? 'menu-caret-left'
      : coords.effectiveSide === 'left'
      ? 'menu-caret-right'
      : '';

  const caretStyle: React.CSSProperties =
    coords.effectiveSide === 'bottom' || coords.effectiveSide === 'top'
      ? { left: coords.arrowOffset - 5.5 }
      : { top: coords.arrowOffset - 5.5 };

  return createPortal(
    <div
      ref={panelRef}
      data-profile-modal={exiting ? undefined : 'true'}
      role={exiting ? undefined : 'dialog'}
      aria-hidden={exiting || undefined}
      aria-label={`โปรไฟล์ของ ${displayName}`}
      style={{
        position: 'fixed',
        top: coords.top,
        left: coords.left,
        opacity: coords.ready ? 1 : 0,
      }}
      className={`z-[95] w-[296px] sm:w-[312px] max-w-[calc(100vw-24px)] rounded-2xl menu-3d text-ink ${
        exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
      }`}
    >
      {/* Speech-bubble pointer caret */}
      {caretSideClass && (
        <span
          aria-hidden="true"
          style={caretStyle}
          className={`menu-caret ${caretSideClass}`}
        />
      )}

      <div className="relative z-10 overflow-y-auto overscroll-contain max-h-[min(calc(100dvh-76px),460px)] rounded-2xl">
        {loadingDetails ? (
          <div
            role="status"
            aria-label="กำลังโหลดข้อมูลโปรไฟล์"
            aria-busy="true"
            className="select-none"
          >
            {/* Cover Banner Skeleton */}
            <div className="p-2 pb-0">
              <div className="h-[76px] rounded-xl skeleton-shimmer border border-line/55" />
            </div>

            {/* Body Skeleton */}
            <div className="px-3.5 pb-3.5 space-y-2.5">
              {/* Avatar Circle Skeleton overlapping banner */}
              <div className="-mt-6 ml-0.5 relative z-10 flex items-end">
                <div className="rounded-full p-0.5 bg-popover shadow-soft ring-1 ring-line/70">
                  <div className="w-12 h-12 rounded-full skeleton-shimmer" />
                </div>
              </div>

              {/* Name & @handle Skeleton */}
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-4 w-28 rounded-md skeleton-shimmer" />
                  {isMe && <div className="h-4 w-20 rounded-full skeleton-shimmer" />}
                </div>
                <div className="h-3 w-16 rounded-md skeleton-shimmer" />
              </div>

              {/* 3-Column Stats Strip Skeleton */}
              <div className="grid grid-cols-3 divide-x divide-line/60 rounded-xl bg-elevated/55 dark:bg-[#1a1a1a] border border-line/60 overflow-hidden">
                {[0, 1, 2].map((col) => (
                  <div
                    key={col}
                    className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1.5"
                  >
                    <div className="h-3.5 w-10 rounded skeleton-shimmer" />
                    <div className="h-2.5 w-12 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>

              {/* Friend Action Button Skeleton (for other users) */}
              {profile && !isMe && (
                <div className="h-8 w-full rounded-xl skeleton-shimmer" />
              )}

              {/* Public Board Preview Row Skeleton */}
              <div className="space-y-1.5 pt-2 border-t border-line/60">
                <div className="h-2.5 w-28 rounded skeleton-shimmer" />
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-elevated/55 dark:bg-[#1a1a1a] border border-line/60">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="w-6 h-6 rounded-md skeleton-shimmer shrink-0" />
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="h-3 w-3/4 rounded skeleton-shimmer" />
                      <div className="h-2.5 w-12 rounded skeleton-shimmer" />
                    </div>
                  </div>
                  <div className="w-3 h-3 rounded skeleton-shimmer shrink-0" />
                </div>
              </div>
            </div>
          </div>
        ) : (
        <div className="animate-fade-in">
        {/* Inset Monochrome Studio Banner / Custom Cover Photo */}
        <div className="p-2 pb-0">
          <div className="relative h-[76px] rounded-xl bg-elevated/80 dark:bg-[#1b1b1b] border border-line/55 overflow-hidden">
            {coverURL ? (
              <>
                <img
                  src={coverURL}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-b from-black/[0.04] via-transparent to-black/25"
                />
              </>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-dot-grid opacity-70 dark:opacity-45"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-b from-transparent to-popover/45"
                />
              </>
            )}
          </div>
        </div>

        {/* Main Profile Body */}
        <div className="px-3.5 pb-3.5 space-y-2.5">
          {/* Avatar overlapping inset banner */}
          <div className="-mt-6 ml-0.5 relative z-10 flex items-end">
            <div className="rounded-full p-0.5 bg-popover shadow-soft ring-1 ring-line/70">
              <Avatar name={displayName} src={photoURL} size="lg" />
            </div>
          </div>

          <div className="space-y-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-display font-bold text-ink leading-snug truncate min-w-0">
                {displayName}
              </h2>

              {isMe && (
                <div className="flex items-center gap-1 flex-wrap justify-end shrink-0">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-elevated text-muted border border-line">
                    โปรไฟล์ของคุณ
                  </span>
                </div>
              )}
            </div>

            {handleSubtitle && handleSubtitle !== displayName && (
              <p className="text-[11px] text-muted truncate">{handleSubtitle}</p>
            )}
          </div>

          {/* Bio */}
          {bio && bio !== handleSubtitle && (
            <div className="px-2.5 py-1.5 rounded-lg bg-elevated/60 dark:bg-[#1a1a1a] border border-line/60 text-[11px] text-ink/90 whitespace-pre-wrap break-words leading-relaxed">
              {bio}
            </div>
          )}

          {/* 3 Compact Studio Stats (Single Unified Strip) */}
          <div className="grid grid-cols-3 divide-x divide-line/60 rounded-xl bg-elevated/55 dark:bg-[#1a1a1a] border border-line/60 overflow-hidden">
            {isMe ? (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  navigate('/dashboard?tab=shared');
                }}
                title="ดูรายชื่อเพื่อนในหน้ากระดานที่แชร์"
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 hover:bg-elevated text-center transition-colors focus:outline-none min-w-0"
              >
                <div className="flex items-center justify-center gap-1 text-[11px] font-display font-bold text-ink leading-[1.25] tabular-nums">
                  <Users className="w-3 h-3 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
                  <span>{targetFriendIds.length}</span>
                </div>
                <p className="text-[10px] text-muted leading-[1.25] whitespace-nowrap">เพื่อน</p>
              </button>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 text-center min-w-0">
                <div className="flex items-center justify-center gap-1 text-[11px] font-display font-bold text-ink leading-[1.25] tabular-nums">
                  <Users className="w-3 h-3 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
                  <span>{targetFriendIds.length}</span>
                </div>
                <p className="text-[10px] text-muted leading-[1.25] whitespace-nowrap">เพื่อน</p>
              </div>
            )}

            <div className="flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 text-center min-w-0">
              <div className="flex items-center justify-center gap-1 text-[11px] font-display font-bold text-ink leading-[1.25] tabular-nums">
                <Globe className="w-3 h-3 text-[#4D7A61] dark:text-[#84B399] shrink-0" />
                <span>{publicBoards.length}</span>
              </div>
              <p className="text-[10px] text-muted leading-[1.25] whitespace-nowrap">กระดานสาธารณะ</p>
            </div>

            <div className="flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 text-center min-w-0">
              <div className="flex items-center justify-center gap-1 text-[11px] font-display font-bold text-ink leading-[1.25] max-w-full">
                <CalendarDays className="w-3 h-3 text-[#A67C37] dark:text-[#D4B06A] shrink-0" />
                <span className="whitespace-nowrap">{formatMonthYear(details?.createdAt)}</span>
              </div>
              <p className="text-[10px] text-muted leading-[1.25] whitespace-nowrap">เข้าร่วมเมื่อ</p>
            </div>
          </div>

          {/* Friend Action Controls (for other users) */}
          {profile && !isMe && targetUid && (
            <div>
              {relationship.status === 'none' && (
                <Button
                  type="button"
                  size="sm"
                  loading={busy}
                  onClick={handleSendFriendRequest}
                  icon={<UserPlus className="w-3.5 h-3.5" />}
                  className="w-full h-8 text-xs font-semibold"
                >
                  เพิ่มเพื่อน
                </Button>
              )}

              {relationship.status === 'outgoing_pending' && (
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 h-8 px-2.5 rounded-xl bg-[#A67C37]/10 dark:bg-[#D4B06A]/12 border border-[#A67C37]/25 dark:border-[#D4B06A]/25 text-[11px] font-semibold text-[#8C6526] dark:text-[#D4B06A] inline-flex items-center justify-center gap-1 truncate">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span className="truncate">ส่งคำขอแล้ว</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={busy}
                    onClick={handleCancelRequest}
                    className="h-8 text-[11px] shrink-0"
                  >
                    ยกเลิกคำขอ
                  </Button>
                </div>
              )}

              {relationship.status === 'incoming_pending' && (
                <div className="p-2 rounded-xl bg-elevated/75 dark:bg-[#1a1a1a] border border-line/70 space-y-1.5">
                  <p className="text-[11px] font-medium text-ink text-center truncate">
                    {displayName} ส่งคำขอเป็นเพื่อนถึงคุณ
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      loading={busy}
                      onClick={handleAcceptIncoming}
                      icon={<Check className="w-3 h-3" />}
                      className="w-full h-8 text-[11px]"
                    >
                      รับเพื่อน
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={busy}
                      onClick={handleDeclineIncoming}
                      icon={<X className="w-3 h-3" />}
                      className="w-full h-8 text-[11px]"
                    >
                      ไม่รับ
                    </Button>
                  </div>
                </div>
              )}

              {relationship.status === 'friends' && (
                confirmUnfriend ? (
                  <div className="p-2 rounded-xl bg-rose-500/[0.07] border border-rose-500/25 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-ink">
                      ยืนยันเลิกเป็นเพื่อน?
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmUnfriend(false)}
                        className="h-7 px-2 text-[11px]"
                      >
                        ยกเลิก
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        loading={busy}
                        onClick={handleUnfriend}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        ยืนยัน
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 h-8 px-2.5 rounded-xl bg-[#4D7A61]/12 dark:bg-[#84B399]/15 border border-[#4D7A61]/25 dark:border-[#84B399]/25 text-[11px] font-semibold text-[#3A634C] dark:text-[#96C2A9] inline-flex items-center justify-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>เป็นเพื่อนกันแล้ว</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirmUnfriend(true)}
                      icon={<UserMinus className="w-3 h-3" />}
                      className="h-8 text-[11px] shrink-0"
                    >
                      เลิกเป็นเพื่อน
                    </Button>
                  </div>
                )
              )}
            </div>
          )}

          {/* Public Boards by this user */}
          {publicBoards.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-line/60">
              <p className="text-[10px] font-semibold text-muted uppercase tracking-wider">
                กระดานสาธารณะของ {isMe ? 'คุณ' : displayName}
              </p>
              <div className="space-y-1">
                {publicBoards.slice(0, 3).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      handleClose();
                      navigate(`/board/${b.id}`);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-elevated/55 dark:bg-[#1a1a1a] hover:bg-elevated border border-line/60 text-left transition-colors group"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-surface border border-line/60 flex items-center justify-center shrink-0">
                        <BoardIcon name={b.icon} className="w-3 h-3" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-ink truncate">
                          {b.title}
                        </p>
                        <p className="text-[10px] text-muted tabular-nums">
                          {b.postCount || 0} โพสต์
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-3 h-3 text-muted group-hover:text-ink shrink-0 transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        </div>
        )}
      </div>
    </div>,
    document.body
  );
};
