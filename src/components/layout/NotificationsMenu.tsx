import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AtSign,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  MessageCircle,
  Trash2,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Popover } from '../ui/Popover';
import { Tooltip } from '../ui/Tooltip';
import { Avatar } from '../ui/Avatar';
import { AppNotification } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  deleteAllNotifications,
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from '../../services/collabService';
import {
  acceptFriendRequest,
  declineFriendRequest,
  getRelationship,
  SocialGraph,
  subscribeToSocialGraph,
} from '../../services/friendService';
import { openUserProfile } from '../profile/UserProfileModal';
import { formatRelativeTime } from '../../utils/format';
import {
  getActiveOpenBoardChat,
  initNotificationAudioUnlock,
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  subscribeNotificationSoundSetting,
} from '../../utils/notificationSound';

const BROWSER_NOTIF_MUTED_KEY = 'tackipad_browser_notif_muted';

type BrowserNotifPermission = NotificationPermission | 'unsupported';

// Module-level session memory so navigating between /dashboard and /board/:id
// never loses track of which notifications have already been alerted.
const seenIdsByUid = new Map<string, Set<string>>();

function getBrowserNotifPermission(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

function isBrowserNotifMuted(): boolean {
  try {
    return localStorage.getItem(BROWSER_NOTIF_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function triggerNativeBrowserNotification(
  n: AppNotification,
  navigate: ReturnType<typeof useNavigate>
) {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    window.Notification.permission !== 'granted' ||
    isBrowserNotifMuted()
  ) {
    return;
  }
  try {
    const nativeNotif = new window.Notification(n.title, {
      body: n.message,
      icon: n.actorPhoto || '/favicon.svg',
      badge: '/favicon.svg',
      tag: n.id,
    });
    nativeNotif.onclick = () => {
      window.focus();
      void markNotificationRead(n.id);
      if (n.boardId) {
        navigate(
          n.type === 'chat_mention' || n.type === 'chat_message'
            ? `/board/${n.boardId}?chat=1`
            : n.postId
            ? `/board/${n.boardId}?post=${encodeURIComponent(n.postId)}`
            : `/board/${n.boardId}`
        );
      }
      nativeNotif.close();
    };
  } catch {
    // Ignore browser notification errors in restricted environments
  }
}

/**
 * Global real-time listener mounted at App root so browser notifications
 * fire immediately regardless of whether the user is on /dashboard or inside a board.
 */
export const NotificationRealtimeListener: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    initNotificationAudioUnlock();
  }, []);

  useEffect(() => {
    const uid = profile?.uid;
    if (!uid) return;

    return subscribeToNotifications(uid, (nextItems) => {
      let seen = seenIdsByUid.get(uid);
      if (!seen) {
        seen = new Set(nextItems.map((item) => item.id));
        seenIdsByUid.set(uid, seen);
        return;
      }

      const newlyArrived: AppNotification[] = [];
      for (const item of nextItems) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          if (!item.read) {
            newlyArrived.push(item);
          }
        }
      }

      newlyArrived.forEach((n) => {
        const isChatNotif = n.type === 'chat_mention' || n.type === 'chat_message';
        const viewingThisChat =
          isChatNotif &&
          Boolean(n.boardId) &&
          getActiveOpenBoardChat() === n.boardId &&
          typeof document !== 'undefined' &&
          !document.hidden;

        playNotificationSound(n.type === 'chat_message' ? 'chat' : 'notification');

        if (viewingThisChat) {
          void markNotificationRead(n.id);
          return;
        }

        showToast({
          type: 'info',
          title: n.title,
          description: n.message,
          ...(isChatNotif && n.boardId
            ? {
                action: {
                  label: 'เปิดแชท',
                  onClick: () => {
                    void markNotificationRead(n.id);
                    navigate(`/board/${n.boardId}?chat=1`);
                  },
                },
              }
            : {}),
        });
        triggerNativeBrowserNotification(n, navigate);
      });
    });
  }, [profile?.uid, showToast, navigate]);

  return null;
};

interface NotificationsMenuProps {
  side?: 'bottom' | 'top' | 'right' | 'left';
  align?: 'left' | 'right';
  buttonClassName?: string;
}

export const NotificationsMenu: React.FC<NotificationsMenuProps> = ({
  side = 'bottom',
  align = 'right',
  buttonClassName = '',
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [socialGraph, setSocialGraph] = useState<SocialGraph>({
    requests: {},
    friendships: {},
  });
  const [graphLoaded, setGraphLoaded] = useState(false);
  const [respondingIds, setRespondingIds] = useState<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [clearingAll, setClearingAll] = useState(false);
  const [browserPerm, setBrowserPerm] = useState<BrowserNotifPermission>(() =>
    getBrowserNotifPermission()
  );
  const [browserMuted, setBrowserMuted] = useState<boolean>(() => isBrowserNotifMuted());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isNotificationSoundEnabled());
  const bellButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => subscribeNotificationSoundSetting(setSoundEnabled), []);

  useEffect(() => {
    if (!profile?.uid) {
      setItems([]);
      return;
    }
    return subscribeToNotifications(profile.uid, setItems);
  }, [profile?.uid]);

  useEffect(() => {
    if (!profile?.uid) {
      setSocialGraph({ requests: {}, friendships: {} });
      setGraphLoaded(false);
      return;
    }
    return subscribeToSocialGraph((nextGraph) => {
      setSocialGraph(nextGraph);
      setGraphLoaded(true);
    });
  }, [profile?.uid]);

  const handleRespondFriendRequest = async (
    e: React.MouseEvent,
    n: AppNotification,
    action: 'accept' | 'decline'
  ) => {
    e.stopPropagation();
    if (!profile || respondingIds.has(n.id)) return;
    const reqId = n.friendRequestId || (n.actorId ? `fr_${n.actorId}__${profile.uid}` : '');
    if (!reqId) return;

    setRespondingIds((prev) => new Set(prev).add(n.id));
    try {
      if (action === 'accept') {
        await acceptFriendRequest(reqId, profile, n.id, {
          actorId: n.actorId,
          actorName: n.actorName,
        });
        showToast({
          type: 'success',
          title: `รับ ${n.actorName || 'สมาชิก'} เป็นเพื่อนเรียบร้อยแล้ว!`,
        });
      } else {
        await declineFriendRequest(reqId, profile, n.id, n.actorName);
        showToast({
          type: 'info',
          title: `ปฏิเสธคำขอเป็นเพื่อนจาก ${n.actorName || 'สมาชิก'} แล้ว`,
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: action === 'accept' ? 'ไม่สามารถรับเพื่อนได้' : 'ไม่สามารถปฏิเสธคำขอได้',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setRespondingIds((prev) => {
        const next = new Set(prev);
        next.delete(n.id);
        return next;
      });
    }
  };

  const handleDeleteOne = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (deletingIds.has(id)) return;
    setDeletingIds((prev) => new Set(prev).add(id));
    setItems((prev) => prev.filter((item) => item.id !== id));
    try {
      await deleteNotification(id);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถลบการแจ้งเตือนได้' });
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleClearAll = async () => {
    if (clearingAll || items.length === 0) return;
    const snapshot = [...items];
    setClearingAll(true);
    setItems([]);
    try {
      await deleteAllNotifications(snapshot);
    } catch {
      setItems(snapshot);
      showToast({ type: 'error', title: 'ไม่สามารถล้างการแจ้งเตือนได้' });
    } finally {
      setClearingAll(false);
    }
  };

  const requestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPerm(result);
      if (result === 'granted') {
        setBrowserMuted(false);
        try {
          localStorage.removeItem(BROWSER_NOTIF_MUTED_KEY);
        } catch {
          // ignore
        }
      }
    } catch {
      setBrowserPerm(getBrowserNotifPermission());
    }
  };

  const toggleBrowserMuted = () => {
    setBrowserMuted((prev) => {
      const next = !prev;
      try {
        if (next) {
          localStorage.setItem(BROWSER_NOTIF_MUTED_KEY, '1');
        } else {
          localStorage.removeItem(BROWSER_NOTIF_MUTED_KEY);
        }
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleSoundEnabled = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setNotificationSoundEnabled(next);
    if (next) {
      playNotificationSound('notification', { force: true });
    }
  };

  const unread = items.filter((n) => !n.read).length;

  return (
    <Popover
      side={side}
      align={align}
      trigger={({ toggle, open }) => (
        <Tooltip label="การแจ้งเตือน" side={side} disabled={open}>
          <button
            ref={bellButtonRef}
            type="button"
            onClick={() => {
              setBrowserPerm(getBrowserNotifPermission());
              if (getBrowserNotifPermission() === 'default') {
                void requestBrowserPermission();
              }
              toggle();
            }}
            aria-label={unread > 0 ? `การแจ้งเตือน (${unread} รายการใหม่)` : 'การแจ้งเตือน'}
            aria-expanded={open}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center text-ink/85 hover:text-ink hover:bg-elevated transition-all active:scale-95 focus:outline-none ${buttonClassName}`}
          >
            <Bell className="w-[18px] h-[18px]" />
            {unread > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-surface"
              />
            )}
          </button>
        </Tooltip>
      )}
      panelClassName="w-[340px] sm:w-[360px] max-w-[92vw]"
    >
      {(close) => (
        <>
          <div className="px-4 py-3 border-b border-line/60 flex items-center justify-between gap-2">
            <span className="text-sm font-display font-bold text-ink shrink-0">การแจ้งเตือน</span>
            <div className="flex items-center gap-2.5 shrink-0">
              {unread > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead(items)}
                  className="text-[11px] text-ink hover:underline font-medium inline-flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  อ่านทั้งหมด
                </button>
              )}
              {items.length > 0 && (
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={() => void handleClearAll()}
                  className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline font-medium inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบทั้งหมด
                </button>
              )}
            </div>
          </div>

          {/* Browser Notification Control Bar */}
          {browserPerm !== 'unsupported' && (
            <div className="px-4 py-2 border-b border-line/60 bg-elevated/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <BellRing className="w-3.5 h-3.5 text-muted shrink-0" />
                <span className="text-[11px] font-medium text-muted truncate">
                  {browserPerm === 'granted'
                    ? browserMuted
                      ? 'ปิดแจ้งเตือนเบราว์เซอร์ชั่วคราว'
                      : 'แจ้งเตือนบนเบราว์เซอร์เปิดอยู่'
                    : browserPerm === 'denied'
                    ? 'เบราว์เซอร์ปิดกั้นการแจ้งเตือน'
                    : 'รับแจ้งเตือนทันทีบนเบราว์เซอร์'}
                </span>
              </div>
              {browserPerm === 'default' && (
                <button
                  type="button"
                  onClick={() => void requestBrowserPermission()}
                  className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:opacity-90 transition-opacity"
                >
                  เปิดใช้งาน
                </button>
              )}
              {browserPerm === 'granted' && (
                <button
                  type="button"
                  onClick={toggleBrowserMuted}
                  className="shrink-0 text-[11px] font-semibold text-ink hover:underline"
                >
                  {browserMuted ? 'เปิด' : 'ปิด'}
                </button>
              )}
            </div>
          )}

          {/* Sound Notification Control Bar */}
          <div className="px-4 py-2 border-b border-line/60 bg-elevated/30 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-ink/80 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-muted shrink-0" />
              )}
              <span className="text-[11px] font-medium text-muted truncate">
                {soundEnabled ? 'เสียงแจ้งเตือนเปิดอยู่' : 'ปิดเสียงแจ้งเตือนอยู่'}
              </span>
            </div>
            <button
              type="button"
              onClick={toggleSoundEnabled}
              className="shrink-0 text-[11px] font-semibold text-ink hover:underline"
            >
              {soundEnabled ? 'ปิดเสียง' : 'เปิดเสียง'}
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-line/60">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted">
                ไม่มีการแจ้งเตือนใหม่ในขณะนี้
              </div>
            ) : (
              items.slice(0, 30).map((n) => {
                const isFriendRequest = n.type === 'friend_request';
                const isFriendAccepted = n.type === 'friend_accepted';
                const liveReq = n.friendRequestId
                  ? socialGraph.requests[n.friendRequestId]
                  : undefined;
                const rel = n.actorId
                  ? getRelationship(socialGraph, profile?.uid, n.actorId)
                  : { status: 'none' as const };
                const effectiveFriendStatus: 'pending' | 'accepted' | 'declined' | 'cancelled' =
                  rel.status === 'friends' ||
                  liveReq?.status === 'accepted' ||
                  n.friendRequestStatus === 'accepted'
                    ? 'accepted'
                    : liveReq?.status === 'declined' || n.friendRequestStatus === 'declined'
                    ? 'declined'
                    : graphLoaded && isFriendRequest && n.friendRequestId && !liveReq
                    ? 'cancelled'
                    : 'pending';
                const isBusy = respondingIds.has(n.id);

                return (
                  <div
                    key={n.id}
                    className={`group relative flex items-start transition-colors ${
                      !n.read
                        ? 'bg-neutral-100/90 dark:bg-neutral-800/80'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <div className="flex-1 min-w-0 pl-4 pr-2 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isFriendRequest || effectiveFriendStatus !== 'pending') {
                            void markNotificationRead(n.id);
                          }
                          close();
                          if ((isFriendRequest || isFriendAccepted) && (n.actorId || n.actorName)) {
                            openUserProfile({
                              userId: n.actorId,
                              displayName: n.actorName,
                              photoURL: n.actorPhoto,
                              anchorEl: bellButtonRef.current,
                            });
                            return;
                          }
                          if (n.boardId) {
                            navigate(
                              n.type === 'chat_mention' || n.type === 'chat_message'
                                ? `/board/${n.boardId}?chat=1`
                                : n.postId
                                ? `/board/${n.boardId}?post=${encodeURIComponent(n.postId)}`
                                : `/board/${n.boardId}`
                            );
                          }
                        }}
                        className="w-full text-left flex items-start gap-2.5"
                      >
                        {n.actorName ? (
                          <div className="relative shrink-0 mt-0.5">
                            <Avatar name={n.actorName} src={n.actorPhoto} size="xs" />
                            {n.type === 'comment' && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center ring-1 ring-surface">
                                <MessageCircle className="w-2 h-2 fill-current" />
                              </span>
                            )}
                            {n.type === 'chat_mention' && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#5B6799] dark:bg-[#96A2D4] text-white dark:text-neutral-900 flex items-center justify-center ring-1 ring-surface">
                                <AtSign className="w-2 h-2 stroke-[2.6]" />
                              </span>
                            )}
                            {n.type === 'chat_message' && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#5B6799] dark:bg-[#96A2D4] text-white dark:text-neutral-900 flex items-center justify-center ring-1 ring-surface">
                                <MessageCircle className="w-2 h-2 fill-current" />
                              </span>
                            )}
                            {isFriendRequest && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#5B6799] dark:bg-[#96A2D4] text-white dark:text-neutral-900 flex items-center justify-center ring-1 ring-surface">
                                <UserPlus className="w-2 h-2" />
                              </span>
                            )}
                            {isFriendAccepted && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#4D7A61] dark:bg-[#84B399] text-white dark:text-neutral-900 flex items-center justify-center ring-1 ring-surface">
                                <UserCheck className="w-2 h-2" />
                              </span>
                            )}
                          </div>
                        ) : null}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-ink leading-snug">
                            {n.title}
                          </p>
                          <p className="text-xs text-muted mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[10px] text-muted/80 mt-1">
                            {formatRelativeTime(n.createdAt)}
                          </p>
                        </div>
                      </button>

                      {/* Inline Accept / Decline Buttons right inside friend_request notification */}
                      {isFriendRequest && (
                        <div className="mt-2.5 pl-8">
                          {effectiveFriendStatus === 'pending' ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => void handleRespondFriendRequest(e, n, 'accept')}
                                className="flex-1 h-7 px-2.5 rounded-lg bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span>รับเพื่อน</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => void handleRespondFriendRequest(e, n, 'decline')}
                                className="flex-1 h-7 px-2.5 rounded-lg border border-line bg-surface/80 text-muted hover:text-ink hover:bg-elevated text-[11px] font-semibold inline-flex items-center justify-center gap-1 active:scale-[0.98] transition-all disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>ไม่รับ</span>
                              </button>
                            </div>
                          ) : effectiveFriendStatus === 'accepted' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#4D7A61]/12 dark:bg-[#84B399]/15 text-[#3A634C] dark:text-[#96C2A9] border border-[#4D7A61]/25 dark:border-[#84B399]/25">
                              <UserCheck className="w-3 h-3" />
                              เป็นเพื่อนกันแล้ว
                            </span>
                          ) : effectiveFriendStatus === 'declined' ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-elevated text-muted border border-line">
                              ปฏิเสธคำขอแล้ว
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-elevated text-muted border border-line">
                              คำขอถูกยกเลิกแล้ว
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center h-7 mt-2 pr-3.5 shrink-0">
                      {!n.read && (
                        <span
                          aria-hidden="true"
                          className="notif-unread-dot w-2 h-2 rounded-full bg-neutral-900 dark:bg-white shrink-0"
                        />
                      )}
                      <div className="notif-trash-slot">
                        <button
                          type="button"
                          disabled={deletingIds.has(n.id)}
                          onClick={(e) => void handleDeleteOne(e, n.id)}
                          aria-label="ลบการแจ้งเตือนนี้"
                          title="ลบการแจ้งเตือนนี้"
                          className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-muted/70 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </Popover>
  );
};
