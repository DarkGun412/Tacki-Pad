import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUpRight,
  AtSign,
  Check,
  Code2,
  Copy,
  Crown,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Loader2,
  MessageCircle,
  Pencil,
  Pin,
  PinOff,
  Reply,
  RotateCcw,
  Search,
  Send,
  Smile,
  SmilePlus,
  StickyNote,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Board, BoardMember, Post, PostType, UserProfile } from '../../types';
import { EMOJI_CATEGORIES } from '../../config/constants';
import { useAnimatedPresence, useRetainedValue } from '../../hooks/useAnimatedPresence';
import {
  isNotificationSoundEnabled,
  playNotificationSound,
  setNotificationSoundEnabled,
  subscribeNotificationSoundSetting,
} from '../../utils/notificationSound';
import { BoardPresenceUser } from '../../services/presenceService';
import {
  BoardChatMention,
  BoardChatMessage,
  BoardChatPostRef,
  BoardChatReplyRef,
  BoardChatTypingUser,
  compressChatImage,
  deleteBoardChatMessage,
  editBoardChatMessage,
  sendBoardChatMessage,
  setBoardChatTyping,
  subscribeToBoardChatTyping,
  toggleBoardChatPin,
  toggleBoardChatReaction,
} from '../../services/boardChatService';
import { isGunSuperAdmin, resolveCleanMemberHandle } from '../../services/authService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { Avatar } from '../ui/Avatar';
import { Tooltip } from '../ui/Tooltip';
import { EmojiPickerPopover } from '../ui/EmojiPickerPopover';
import { openUserProfile } from '../profile/UserProfileModal';
import { formatFullDateTime } from '../../utils/format';

interface BoardChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  board: Board;
  posts: Post[];
  members: BoardMember[];
  workspaceUsers: UserProfile[];
  activeViewers: BoardPresenceUser[];
  messages: BoardChatMessage[];
  isOwner: boolean;
  onOpenPost: (postId: string) => void;
  /** Safe docked position insets on desktop/tablet so chat never overlaps BoardToolbar or "+ โพสต์" FAB */
  dockTop?: number;
  dockBottom?: number;
  dockRight?: number;
  dockLeft?: number;
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🔥'];
const QUICK_STARTERS = [
  'สวัสดีทุกคน 👋',
  'เริ่มช่วยกันอัปเดตงานในกระดานได้เลย',
  'มาสรุปไอเดียกันตรงนี้นะ ✨',
];
const GROUP_WINDOW_MS = 5 * 60 * 1000;
const URL_SPLIT_REGEX = /(https?:\/\/[^\s]+)/gi;
const URL_EXACT_REGEX = /^https?:\/\/[^\s]+$/i;
const EVERYONE_MENTION_ID = '__everyone__';
const EVERYONE_MENTION_NAME = 'ทุกคน';

interface MentionCandidate {
  userId: string;
  displayName: string;
  photoURL?: string;
  coverURL?: string;
  handle?: string;
  isEveryone?: boolean;
  isOwner?: boolean;
  isOnline?: boolean;
  isBoardParticipant: boolean;
}

interface ActiveMentionRange {
  start: number;
  end: number;
  query: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detectMentionTrigger(text: string, caret: number): ActiveMentionRange | null {
  const safeCaret = Math.max(0, Math.min(caret, text.length));
  const before = text.slice(0, safeCaret);
  const match = /(?:^|[\s([{"'「『])@([^\s@]{0,32})$/.exec(before);
  if (!match) return null;
  const query = match[1] ?? '';
  const start = safeCaret - query.length - 1;
  return { start, end: safeCaret, query };
}

function hasMentionTokenInText(text: string, token: string): boolean {
  if (!token) return false;
  const escaped = escapeRegExp(token);
  const re = new RegExp(`(?:^|[\\s([{"'「『])${escaped}(?=$|[\\s.,!?:;)\\]}"'」』])`, 'i');
  return re.test(text);
}

function formatChatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function getDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatDayLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  const key = getDayKey(ts);
  if (key === todayKey) return 'วันนี้';
  if (key === yesterdayKey) return 'เมื่อวาน';
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function renderPostTypeIcon(type: PostType, className = 'w-3.5 h-3.5') {
  switch (type) {
    case 'image':
      return <ImageIcon className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'link':
      return <Link2 className={className} />;
    case 'file':
      return <FileText className={className} />;
    case 'code':
      return <Code2 className={className} />;
    default:
      return <StickyNote className={className} />;
  }
}

function renderTextChunkWithMentions(
  chunk: string,
  mentions: BoardChatMention[] | undefined,
  currentUserId: string | undefined,
  onOpenMentionProfile: (userId: string, displayName: string, anchorEl: HTMLElement) => void,
  keyPrefix: string
): React.ReactNode {
  // Collect tokens from stored mentions plus @ทุกคน fallback
  const tokenMap = new Map<string, BoardChatMention>();
  (mentions || []).forEach((m) => {
    if (!m?.userId || !m?.displayName) return;
    const key = `@${m.displayName}`.toLowerCase();
    if (!tokenMap.has(key)) tokenMap.set(key, m);
  });
  if (chunk.includes(`@${EVERYONE_MENTION_NAME}`)) {
    const key = `@${EVERYONE_MENTION_NAME}`.toLowerCase();
    if (!tokenMap.has(key)) {
      tokenMap.set(key, { userId: EVERYONE_MENTION_ID, displayName: EVERYONE_MENTION_NAME });
    }
  }

  if (tokenMap.size === 0) return chunk;

  const sortedTokens = Array.from(tokenMap.values())
    .map((m) => `@${m.displayName}`)
    .sort((a, b) => b.length - a.length);

  const pattern = new RegExp(
    `(${sortedTokens.map(escapeRegExp).join('|')})`,
    'gi'
  );

  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(chunk)) !== null) {
    const start = match.index;
    const matchedText = match[0];
    // Skip if glued directly to a preceding word character (e.g. email@name)
    if (start > 0 && /[\w\u0E00-\u0E7F]/.test(chunk[start - 1])) {
      continue;
    }

    if (start > lastIdx) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-t-${lastIdx}`}>
          {chunk.slice(lastIdx, start)}
        </React.Fragment>
      );
    }

    const mention = tokenMap.get(matchedText.toLowerCase());
    if (!mention) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-r-${start}`}>{matchedText}</React.Fragment>
      );
    } else {
      const isEveryone = mention.userId === EVERYONE_MENTION_ID;
      const isSelfMention = Boolean(currentUserId && mention.userId === currentUserId);
      const pillClass =
        isEveryone || isSelfMention
          ? 'bg-[#A88332]/15 dark:bg-[#D6B466]/20 text-[#85621E] dark:text-[#EAD08C] ring-1 ring-inset ring-[#A88332]/25 dark:ring-[#D6B466]/30'
          : 'bg-[#5B6799]/[0.12] dark:bg-[#96A2D4]/[0.18] text-[#3F4B7A] dark:text-[#C5CFF5] hover:bg-[#5B6799]/20 dark:hover:bg-[#96A2D4]/[0.28]';

      if (isEveryone) {
        nodes.push(
          <span
            key={`${keyPrefix}-m-${start}`}
            className={`inline-flex items-baseline px-1.5 py-[0.5px] mx-[1px] rounded-md font-semibold text-[12.5px] leading-[1.35] align-baseline ${pillClass}`}
          >
            {matchedText}
          </span>
        );
      } else {
        nodes.push(
          <button
            key={`${keyPrefix}-m-${start}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMentionProfile(mention.userId, mention.displayName, e.currentTarget);
            }}
            className={`inline-flex items-baseline px-1.5 py-[0.5px] mx-[1px] rounded-md font-semibold text-[12.5px] leading-[1.35] align-baseline transition-colors cursor-pointer ${pillClass}`}
          >
            {matchedText}
          </button>
        );
      }
    }

    lastIdx = start + matchedText.length;
  }

  if (lastIdx === 0) return chunk;
  if (lastIdx < chunk.length) {
    nodes.push(
      <React.Fragment key={`${keyPrefix}-e-${lastIdx}`}>{chunk.slice(lastIdx)}</React.Fragment>
    );
  }
  return nodes;
}

function renderChatMessageText(
  text: string,
  mentions: BoardChatMention[] | undefined,
  currentUserId: string | undefined,
  onOpenMentionProfile: (userId: string, displayName: string, anchorEl: HTMLElement) => void
) {
  const parts = text.split(URL_SPLIT_REGEX);
  return parts.map((part, idx) => {
    if (URL_EXACT_REGEX.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="underline underline-offset-2 break-all transition-opacity hover:opacity-80 text-[#4F6D8F] dark:text-[#96A2D4]"
        >
          {part}
        </a>
      );
    }
    return (
      <React.Fragment key={idx}>
        {renderTextChunkWithMentions(
          part,
          mentions,
          currentUserId,
          onOpenMentionProfile,
          `p${idx}`
        )}
      </React.Fragment>
    );
  });
}

export const BoardChatPanel: React.FC<BoardChatPanelProps> = ({
  isOpen,
  onClose,
  board,
  posts,
  members,
  workspaceUsers,
  activeViewers,
  messages,
  isOwner,
  onOpenPost,
  dockTop = 128,
  dockBottom = 86,
  dockRight = 24,
  dockLeft = 0,
}) => {
  const { profile, firebaseUser } = useAuth();
  const { showToast } = useToast();

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<BoardChatReplyRef | null>(null);
  const [editingMsg, setEditingMsg] = useState<BoardChatMessage | null>(null);
  const [attachedPost, setAttachedPost] = useState<BoardChatPostRef | null>(null);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    isNotificationSoundEnabled()
  );
  const [postPickerOpen, setPostPickerOpen] = useState(false);

  useEffect(() => subscribeNotificationSoundSetting(setSoundEnabled), []);
  const [postPickerQuery, setPostPickerQuery] = useState('');
  const [mentionRange, setMentionRange] = useState<ActiveMentionRange | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [pendingMentions, setPendingMentions] = useState<BoardChatMention[]>([]);
  const [typingUsers, setTypingUsers] = useState<BoardChatTypingUser[]>([]);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    messageId: string;
    x: number;
    y: number;
    showMoreEmojis: boolean;
    emojiCategoryId: string;
  } | null>(null);
  const [menuCoords, setMenuCoords] = useState<{
    left: number;
    top: number;
    ready: boolean;
  }>({ left: 0, top: 0, ready: false });
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [unseenWhileScrolledUp, setUnseenWhileScrolledUp] = useState(0);

  // Freely movable floating chat window state (desktop/tablet >= 640px)
  const isDesktopChat = useMediaQuery('(min-width: 640px)');
  const [customRect, setCustomRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [isDraggingWindow, setIsDraggingWindow] = useState(false);

  const panelRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const postPickerRef = useRef<HTMLDivElement>(null);
  const mentionPickerRef = useRef<HTMLDivElement>(null);
  const mentionTriggerBtnRef = useRef<HTMLButtonElement>(null);
  const mentionItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const msgRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevMsgCountRef = useRef(messages.length);
  const lastTypingPingRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);

  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);
  const canModerate = isOwner || isSuperAdmin;

  // Build fresh lookup map for member names & avatars
  const userLookup = useMemo(() => {
    const map = new Map<string, { displayName: string; photoURL?: string; coverURL?: string }>();
    members.forEach((m) => {
      if (m.userId) {
        map.set(m.userId, {
          displayName: m.displayName || 'สมาชิก',
          photoURL: m.photoURL || '',
        });
      }
    });
    workspaceUsers.forEach((u) => {
      if (u.uid) {
        map.set(u.uid, {
          displayName: u.displayName || map.get(u.uid)?.displayName || 'สมาชิก',
          photoURL: u.photoURL !== undefined ? u.photoURL : map.get(u.uid)?.photoURL,
          coverURL: u.coverURL,
        });
      }
    });
    if (profile?.uid) {
      map.set(profile.uid, {
        displayName: profile.displayName || 'สมาชิก',
        photoURL: profile.photoURL || '',
        coverURL: profile.coverURL,
      });
    }
    return map;
  }, [members, workspaceUsers, profile]);

  const resolveUser = useCallback(
    (uid: string, fallbackName: string, fallbackPhoto?: string) => {
      const found = userLookup.get(uid);
      return {
        displayName: found?.displayName || fallbackName || 'สมาชิก',
        photoURL: found?.photoURL !== undefined ? found.photoURL : fallbackPhoto || '',
        coverURL: found?.coverURL,
      };
    },
    [userLookup]
  );

  // Other online users on this board
  const otherOnlineUsers = useMemo(
    () => activeViewers.filter((v) => !profile?.uid || v.userId !== profile.uid),
    [activeViewers, profile?.uid]
  );

  // Eligible members for @mention tagging (respecting board privacy & excluding removed/suspended/self)
  const { individualMentionCandidates, boardParticipantUids, mentionCandidates } = useMemo(() => {
    const excluded = new Set<string>();
    if (profile?.uid) excluded.add(profile.uid);
    (board.removedUserIds || []).forEach((id) => excluded.add(id));
    (board.suspendedUserIds || []).forEach((id) => excluded.add(id));

    const onlineSet = new Set(otherOnlineUsers.map((v) => v.userId));
    const wsByUid = new Map<string, UserProfile>();
    workspaceUsers.forEach((u) => {
      if (u.uid) wsByUid.set(u.uid, u);
    });
    const memberByUid = new Map<string, BoardMember>();
    members.forEach((m) => {
      if (m.userId) memberByUid.set(m.userId, m);
    });

    const byUid = new Map<string, MentionCandidate>();

    const upsert = (
      uid: string | undefined,
      fallbackName: string | undefined,
      fallbackPhoto: string | undefined,
      isBoardParticipant: boolean
    ) => {
      if (!uid || excluded.has(uid)) return;
      const bm = memberByUid.get(uid);
      if (bm?.isSuspended) return;

      const existing = byUid.get(uid);
      const wsUser = wsByUid.get(uid);
      const displayName =
        wsUser?.displayName ||
        bm?.displayName ||
        existing?.displayName ||
        fallbackName ||
        'สมาชิก';
      const photoURL =
        wsUser?.photoURL !== undefined
          ? wsUser.photoURL
          : bm?.photoURL !== undefined
          ? bm.photoURL
          : existing?.photoURL !== undefined
          ? existing.photoURL
          : fallbackPhoto || '';
      const coverURL = wsUser?.coverURL ?? existing?.coverURL;
      const handle = wsUser ? resolveCleanMemberHandle(wsUser) : existing?.handle || '';

      byUid.set(uid, {
        userId: uid,
        displayName,
        photoURL,
        coverURL,
        handle,
        isOwner: uid === board.ownerId,
        isOnline: onlineSet.has(uid),
        isBoardParticipant: Boolean(existing?.isBoardParticipant || isBoardParticipant),
      });
    };

    // 1. Board owner & direct board participants
    upsert(board.ownerId, board.ownerName, board.ownerPhoto, true);
    members.forEach((m) => {
      if (!m.isSuspended) upsert(m.userId, m.displayName, m.photoURL, true);
    });
    (board.memberIds || []).forEach((uid) => {
      upsert(uid, undefined, undefined, true);
    });
    activeViewers.forEach((v) => {
      upsert(v.userId, v.displayName, v.photoURL, true);
    });
    messages.forEach((msg) => {
      upsert(msg.userId, msg.userName, msg.userPhoto, true);
    });

    // 2. For public boards, also allow tagging other workspace members (sorted after board participants)
    if (board.privacy === 'public') {
      workspaceUsers.forEach((u) => {
        upsert(u.uid, u.displayName, u.photoURL, false);
      });
    }

    const individuals = Array.from(byUid.values()).sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      if (a.isBoardParticipant !== b.isBoardParticipant) return a.isBoardParticipant ? -1 : 1;
      return a.displayName.localeCompare(b.displayName, 'th');
    });

    const participantUids = individuals
      .filter((c) => c.isBoardParticipant)
      .map((c) => c.userId);

    const allCandidates: MentionCandidate[] =
      participantUids.length >= 2
        ? [
            {
              userId: EVERYONE_MENTION_ID,
              displayName: EVERYONE_MENTION_NAME,
              isEveryone: true,
              isBoardParticipant: true,
            },
            ...individuals,
          ]
        : individuals;

    return {
      individualMentionCandidates: individuals,
      boardParticipantUids: participantUids,
      mentionCandidates: allCandidates,
    };
  }, [
    profile?.uid,
    board.ownerId,
    board.ownerName,
    board.ownerPhoto,
    board.privacy,
    board.memberIds,
    board.removedUserIds,
    board.suspendedUserIds,
    members,
    workspaceUsers,
    activeViewers,
    otherOnlineUsers,
    messages,
  ]);

  const filteredMentionCandidates = useMemo(() => {
    if (!mentionRange) return [];
    const q = mentionRange.query.trim().toLowerCase();
    if (!q) return mentionCandidates.slice(0, 30);
    return mentionCandidates
      .filter((cand) => {
        if (cand.isEveryone) {
          return (
            EVERYONE_MENTION_NAME.includes(q) ||
            'everyone'.includes(q) ||
            'all'.includes(q)
          );
        }
        const nameMatch = cand.displayName.toLowerCase().includes(q);
        const handleClean = (cand.handle || '').replace(/^@/, '').toLowerCase();
        const handleMatch = Boolean(handleClean && handleClean.includes(q));
        return nameMatch || handleMatch;
      })
      .slice(0, 20);
  }, [mentionRange, mentionCandidates]);

  const mentionPickerVisible =
    Boolean(mentionRange) &&
    (filteredMentionCandidates.length > 0 ||
      (mentionRange!.query.trim() === '' && mentionCandidates.length === 0));

  useEffect(() => {
    setMentionIndex(0);
  }, [mentionRange?.query, mentionRange?.start]);

  useEffect(() => {
    if (mentionIndex >= filteredMentionCandidates.length && filteredMentionCandidates.length > 0) {
      setMentionIndex(0);
    }
  }, [mentionIndex, filteredMentionCandidates.length]);

  useEffect(() => {
    if (!mentionPickerVisible || filteredMentionCandidates.length === 0) return;
    const activeEl = mentionItemRefs.current[mentionIndex];
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [mentionIndex, mentionPickerVisible, filteredMentionCandidates.length]);

  // Subscribe to typing indicator only while chat drawer is open
  useEffect(() => {
    if (!isOpen || !board.id) {
      setTypingUsers([]);
      return;
    }
    return subscribeToBoardChatTyping(board.id, profile?.uid, setTypingUsers);
  }, [isOpen, board.id, profile?.uid]);

  // Clear typing indicator on close/unmount/pagehide
  const clearOwnTyping = useCallback(() => {
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (lastTypingPingRef.current > 0 && profile) {
      lastTypingPingRef.current = 0;
      void setBoardChatTyping(board.id, profile, false);
    }
  }, [board.id, profile]);

  useEffect(() => {
    if (!isOpen) {
      clearOwnTyping();
      setPostPickerOpen(false);
      setMentionRange(null);
      setContextMenu(null);
    }
  }, [isOpen, clearOwnTyping]);

  useEffect(() => {
    const onHide = () => clearOwnTyping();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      clearOwnTyping();
    };
  }, [clearOwnTyping]);

  // Reset composer transient state when switching boards
  useEffect(() => {
    setInput('');
    setReplyTo(null);
    setEditingMsg(null);
    setAttachedPost(null);
    setAttachedImage(null);
    setSearchOpen(false);
    setSearchQuery('');
    setPostPickerOpen(false);
    setMentionRange(null);
    setPendingMentions([]);
    setContextMenu(null);
    setUnseenWhileScrolledUp(0);
    prevMsgCountRef.current = 0;
  }, [board.id]);

  // Auto-resize textarea cleanly up to 112px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [input, isOpen]);

  // Focus textarea when opening or switching to reply/edit mode
  useEffect(() => {
    if (isOpen && profile && (replyTo || editingMsg)) {
      textareaRef.current?.focus();
    }
  }, [isOpen, profile, replyTo, editingMsg]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  // Close post picker on outside click
  useEffect(() => {
    if (!postPickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if (postPickerRef.current?.contains(e.target as Node)) return;
      setPostPickerOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [postPickerOpen]);

  // Close mention picker on outside click (keep open when clicking inside textarea or picker)
  useEffect(() => {
    if (!mentionRange) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (mentionPickerRef.current?.contains(target) ||
          textareaRef.current?.contains(target) ||
          mentionTriggerBtnRef.current?.contains(target))
      ) {
        return;
      }
      setMentionRange(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [mentionRange]);

  // Viewport-clamped positioning for right-click context menu
  useLayoutEffect(() => {
    if (!contextMenu) {
      setMenuCoords((c) => (c.ready ? { ...c, ready: false } : c));
      return;
    }
    const updatePos = () => {
      const panel = contextMenuRef.current;
      if (!panel) return;
      const pad = 12;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      let left = contextMenu.x;
      let top = contextMenu.y;
      if (left + w + pad > vw) left = Math.max(pad, contextMenu.x - w);
      if (top + h + pad > vh) top = Math.max(pad, vh - h - pad);
      left = Math.max(pad, Math.min(left, vw - w - pad));
      top = Math.max(pad, Math.min(top, vh - h - pad));
      setMenuCoords({ left, top, ready: true });
    };
    updatePos();
    const raf = requestAnimationFrame(updatePos);
    window.addEventListener('resize', updatePos);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePos);
    };
  }, [contextMenu]);

  // Close right-click context menu on outside click/touch
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (target && contextMenuRef.current?.contains(target)) return;
      setContextMenu(null);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('touchstart', onDown, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('touchstart', onDown, true);
    };
  }, [contextMenu]);

  // Esc closes context menu -> lightbox -> post picker -> search -> reply/edit -> chat drawer
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[data-profile-modal="true"]')) return;
      if (document.querySelector('[aria-label="เลือกอิโมจิ"]')) return;
      if (contextMenu) {
        e.stopPropagation();
        setContextMenu(null);
        return;
      }
      if (lightboxImage) {
        e.stopPropagation();
        setLightboxImage(null);
        return;
      }
      if (mentionRange) {
        e.stopPropagation();
        setMentionRange(null);
        return;
      }
      if (postPickerOpen) {
        e.stopPropagation();
        setPostPickerOpen(false);
        return;
      }
      if (searchOpen) {
        e.stopPropagation();
        setSearchOpen(false);
        setSearchQuery('');
        return;
      }
      if (editingMsg || replyTo) {
        e.stopPropagation();
        setEditingMsg(null);
        setReplyTo(null);
        setInput('');
        setPendingMentions([]);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    contextMenu,
    lightboxImage,
    mentionRange,
    postPickerOpen,
    searchOpen,
    editingMsg,
    replyTo,
    onClose,
  ]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setUnseenWhileScrolledUp(0);
    setIsNearBottom(true);
  }, []);

  // Jump to bottom immediately when opening the chat drawer
  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      scrollToBottom('auto');
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, scrollToBottom]);

  // Track new incoming messages while panel is open
  useEffect(() => {
    const prev = prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;
    if (!isOpen || messages.length <= prev) return;

    const latest = messages[messages.length - 1];
    const isFromSelf = Boolean(profile?.uid && latest?.userId === profile.uid);
    if (isNearBottom || isFromSelf) {
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } else {
      setUnseenWhileScrolledUp((c) => c + (messages.length - prev));
    }
  }, [messages, isOpen, isNearBottom, profile?.uid, scrollToBottom]);

  const handleFeedScroll = () => {
    if (contextMenu) setContextMenu(null);
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 120;
    setIsNearBottom(near);
    if (near && unseenWhileScrolledUp > 0) {
      setUnseenWhileScrolledUp(0);
    }
  };

  const handleCopyMessageText = async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast({ type: 'success', title: 'คัดลอกข้อความแล้ว' });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถคัดลอกข้อความได้' });
    }
  };

  const openMessageContextMenu = (msgId: string, clientX: number, clientY: number) => {
    if (!profile) return;
    setContextMenu({
      messageId: msgId,
      x: clientX,
      y: clientY,
      showMoreEmojis: false,
      emojiCategoryId: EMOJI_CATEGORIES[0].id,
    });
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const scrollToMessage = useCallback((messageId: string) => {
    const target = msgRefs.current.get(messageId);
    if (!target) {
      showToast({ type: 'info', title: 'ไม่พบข้อความต้นทาง (อาจถูกลบไปแล้ว)' });
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
    }, 1700);
  }, [showToast]);

  const handleInputChange = (val: string, caretPos?: number) => {
    setInput(val);

    // Detect active @mention query before caret
    const caret = caretPos ?? textareaRef.current?.selectionStart ?? val.length;
    const activeTrigger = detectMentionTrigger(val, caret);
    setMentionRange(activeTrigger);
    if (activeTrigger) {
      setPostPickerOpen(false);
    }

    if (!profile || editingMsg) return;

    if (!val.trim()) {
      clearOwnTyping();
      return;
    }

    const now = Date.now();
    if (now - lastTypingPingRef.current > 3_600) {
      lastTypingPingRef.current = now;
      void setBoardChatTyping(board.id, profile, true);
    }

    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = window.setTimeout(() => {
      clearOwnTyping();
    }, 4_800);
  };

  const syncMentionFromTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    const caret = el.selectionStart ?? input.length;
    const activeTrigger = detectMentionTrigger(el.value, caret);
    setMentionRange(activeTrigger);
  };

  const insertMention = useCallback(
    (candidate: Pick<MentionCandidate, 'userId' | 'displayName'>, explicitRange?: ActiveMentionRange | null) => {
      const el = textareaRef.current;
      const range = explicitRange !== undefined ? explicitRange : mentionRange;
      let nextText: string;
      let nextCaret: number;

      if (range) {
        const before = input.slice(0, range.start);
        const after = input.slice(range.end);
        const insertion = `@${candidate.displayName} `;
        nextText = `${before}${insertion}${after}`;
        nextCaret = before.length + insertion.length;
      } else {
        const start = el?.selectionStart ?? input.length;
        const end = el?.selectionEnd ?? input.length;
        const needsLeadingSpace = start > 0 && !/[\s([{"'「『]/.test(input[start - 1]);
        const insertion = `${needsLeadingSpace ? ' ' : ''}@${candidate.displayName} `;
        nextText = `${input.slice(0, start)}${insertion}${input.slice(end)}`;
        nextCaret = start + insertion.length;
      }

      setInput(nextText);
      setMentionRange(null);
      setPendingMentions((prev) => {
        if (prev.some((m) => m.userId === candidate.userId && m.displayName === candidate.displayName)) {
          return prev;
        }
        return [...prev, { userId: candidate.userId, displayName: candidate.displayName }];
      });

      requestAnimationFrame(() => {
        const area = textareaRef.current;
        if (!area) return;
        area.focus();
        area.setSelectionRange(nextCaret, nextCaret);
      });
    },
    [input, mentionRange]
  );

  const handleTriggerMentionButton = () => {
    if (mentionPickerVisible) {
      setMentionRange(null);
      textareaRef.current?.focus();
      return;
    }
    setPostPickerOpen(false);
    const el = textareaRef.current;
    const start = el?.selectionStart ?? input.length;
    const end = el?.selectionEnd ?? input.length;
    const needsLeadingSpace = start > 0 && !/[\s([{"'「『]/.test(input[start - 1]);
    const prefix = needsLeadingSpace ? ' @' : '@';
    const nextText = `${input.slice(0, start)}${prefix}${input.slice(end)}`;
    const atPos = start + (needsLeadingSpace ? 1 : 0);
    const nextCaret = atPos + 1;

    setInput(nextText);
    setMentionRange({ start: atPos, end: nextCaret, query: '' });
    requestAnimationFrame(() => {
      const area = textareaRef.current;
      if (!area) return;
      area.focus();
      area.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const resolveActiveMentions = useCallback(
    (text: string): { mentions: BoardChatMention[]; notifyUserIds: string[] } => {
      const resolved: BoardChatMention[] = [];
      const seen = new Set<string>();
      const addMention = (m: BoardChatMention) => {
        const key = `${m.userId}::${m.displayName.toLowerCase()}`;
        if (seen.has(key)) return;
        seen.add(key);
        resolved.push(m);
      };

      // 1. Keep mentions explicitly selected from the picker if still present in text
      pendingMentions.forEach((m) => {
        if (text.toLowerCase().includes(`@${m.displayName.toLowerCase()}`)) {
          addMention(m);
        }
      });

      // 2. Also detect manually typed @ทุกคน or @displayName / @handle
      if (
        boardParticipantUids.length >= 2 &&
        hasMentionTokenInText(text, `@${EVERYONE_MENTION_NAME}`)
      ) {
        addMention({ userId: EVERYONE_MENTION_ID, displayName: EVERYONE_MENTION_NAME });
      }

      const byLongestName = [...individualMentionCandidates].sort(
        (a, b) => b.displayName.length - a.displayName.length
      );
      byLongestName.forEach((cand) => {
        if (hasMentionTokenInText(text, `@${cand.displayName}`)) {
          addMention({ userId: cand.userId, displayName: cand.displayName });
        } else if (cand.handle) {
          const cleanHandle = cand.handle.startsWith('@') ? cand.handle : `@${cand.handle}`;
          if (hasMentionTokenInText(text, cleanHandle)) {
            addMention({ userId: cand.userId, displayName: cleanHandle.slice(1) });
          }
        }
      });

      const notifySet = new Set<string>();
      resolved.forEach((m) => {
        if (m.userId === EVERYONE_MENTION_ID) {
          boardParticipantUids.forEach((uid) => notifySet.add(uid));
        } else if (m.userId && m.userId !== profile?.uid) {
          notifySet.add(m.userId);
        }
      });

      return { mentions: resolved, notifyUserIds: Array.from(notifySet) };
    },
    [pendingMentions, boardParticipantUids, individualMentionCandidates, profile?.uid]
  );

  const handleAttachImageFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({ type: 'warning', title: 'กรุณาเลือกไฟล์รูปภาพเท่านั้น' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast({ type: 'warning', title: 'รูปภาพมีขนาดใหญ่เกิน 10 MB' });
      return;
    }
    setProcessingImage(true);
    try {
      const dataUrl = await compressChatImage(file, board.id);
      setAttachedImage(dataUrl);
    } catch (err) {
      showToast({
        type: 'error',
        title: err instanceof Error ? err.message : 'ไม่สามารถแนบรูปภาพได้',
      });
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (editingMsg || !profile) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void handleAttachImageFile(file);
          return;
        }
      }
    }
  };

  const handleSend = async (overrideText?: string) => {
    if (!profile || sending) return;
    const textToSend = (overrideText !== undefined ? overrideText : input).trim();

    if (editingMsg) {
      if (!textToSend) return;
      if (textToSend === editingMsg.text.trim()) {
        setEditingMsg(null);
        setInput('');
        setMentionRange(null);
        setPendingMentions([]);
        return;
      }
      const { mentions: editedMentions } = resolveActiveMentions(textToSend);
      setSending(true);
      try {
        await editBoardChatMessage(board.id, editingMsg.id, textToSend, editedMentions);
        setEditingMsg(null);
        setInput('');
        setMentionRange(null);
        setPendingMentions([]);
      } catch {
        showToast({ type: 'error', title: 'ไม่สามารถแก้ไขข้อความได้' });
      } finally {
        setSending(false);
      }
      return;
    }

    if (!textToSend && !attachedImage && !attachedPost) return;

    setSending(true);
    clearOwnTyping();
    const pendingReply = replyTo;
    const pendingPost = attachedPost;
    const pendingImg = attachedImage;
    const prevPendingMentions = pendingMentions;
    const { mentions: activeMentions, notifyUserIds } = resolveActiveMentions(textToSend);

    // Optimistic clear for crisp UX
    if (overrideText === undefined) setInput('');
    setReplyTo(null);
    setAttachedPost(null);
    setAttachedImage(null);
    setPostPickerOpen(false);
    setMentionRange(null);
    setPendingMentions([]);

    try {
      await sendBoardChatMessage(board.id, profile, {
        text: textToSend,
        imageDataUrl: pendingImg || undefined,
        replyTo: pendingReply || undefined,
        postRef: pendingPost || undefined,
        mentions: activeMentions.length > 0 ? activeMentions : undefined,
        notifyUserIds: notifyUserIds.length > 0 ? notifyUserIds : undefined,
        chatNotifyUserIds:
          board.privacy === 'private' || boardParticipantUids.length === 0
            ? undefined
            : boardParticipantUids,
        boardTitle: board.title,
      });
      requestAnimationFrame(() => scrollToBottom('smooth'));
    } catch {
      if (overrideText === undefined) setInput(textToSend);
      setReplyTo(pendingReply);
      setAttachedPost(pendingPost);
      setAttachedImage(pendingImg);
      setPendingMentions(prevPendingMentions);
      showToast({ type: 'error', title: 'ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้ง' });
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!profile) {
      showToast({ type: 'info', title: 'กรุณาเข้าสู่ระบบก่อนแสดงความรู้สึก' });
      return;
    }
    try {
      await toggleBoardChatReaction(board.id, messageId, emoji, profile.uid);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตความรู้สึกได้' });
    }
  };

  const handleDeleteMessage = async (msg: BoardChatMessage) => {
    try {
      await deleteBoardChatMessage(board.id, msg.id);
      if (editingMsg?.id === msg.id) {
        setEditingMsg(null);
        setInput('');
      }
      if (replyTo?.id === msg.id) {
        setReplyTo(null);
      }
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถลบข้อความได้' });
    }
  };

  const handleTogglePin = async (msg: BoardChatMessage) => {
    if (!canModerate) return;
    try {
      await toggleBoardChatPin(board.id, msg.id, !msg.pinned);
      showToast({
        type: 'success',
        title: msg.pinned ? 'ยกเลิกปักหมุดข้อความแล้ว' : 'ปักหมุดข้อความไว้ด้านบนแล้ว',
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตหมุดข้อความได้' });
    }
  };

  const handleOpenPostRef = (ref: BoardChatPostRef) => {
    const exists = posts.some((p) => p.id === ref.id);
    if (!exists) {
      showToast({ type: 'info', title: 'โพสต์นี้ถูกลบออกจากกระดานแล้ว' });
      return;
    }
    onOpenPost(ref.id);
  };

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      handleInputChange(input + emoji);
      return;
    }
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const next = input.slice(0, start) + emoji + input.slice(end);
    handleInputChange(next, start + emoji.length);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const pinnedMessage = useMemo(
    () => messages.find((m) => m.pinned) || null,
    [messages]
  );

  const visibleMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => {
      const sender = resolveUser(m.userId, m.userName, m.userPhoto).displayName.toLowerCase();
      return (
        m.text.toLowerCase().includes(q) ||
        sender.includes(q) ||
        (m.postRef?.title || '').toLowerCase().includes(q)
      );
    });
  }, [messages, searchQuery, resolveUser]);

  const pickerPosts = useMemo(() => {
    const q = postPickerQuery.trim().toLowerCase();
    if (!q) return posts.slice(0, 20);
    return posts
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [posts, postPickerQuery]);

  // Keep custom floating position cleanly inside the viewport on window resize
  useEffect(() => {
    if (!customRect || !isDesktopChat) return;
    const clampToViewport = () => {
      const pad = 12;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setCustomRect((prev) => {
        if (!prev) return null;
        const width = Math.min(prev.width, vw - pad * 2);
        const height = Math.min(prev.height, vh - pad * 2);
        const left = Math.max(pad, Math.min(prev.left, vw - width - pad));
        const top = Math.max(pad, Math.min(prev.top, vh - height - pad));
        if (
          left === prev.left &&
          top === prev.top &&
          width === prev.width &&
          height === prev.height
        ) {
          return prev;
        }
        return { left, top, width, height };
      });
    };
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [customRect, isDesktopChat]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDesktopChat || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a, input, textarea, [role="button"]')) {
      return;
    }
    const panel = panelRef.current;
    if (!panel) return;
    e.preventDefault();

    const rect = panel.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origLeft = rect.left;
    const origTop = rect.top;
    const winW = rect.width;
    const winH = rect.height;
    let moved = false;

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      if (!moved) {
        moved = true;
        setIsDraggingWindow(true);
        setContextMenu(null);
        setPostPickerOpen(false);
        setMentionRange(null);
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
      }
      const pad = 12;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const clampedW = Math.min(winW, vw - pad * 2);
      const clampedH = Math.min(winH, vh - pad * 2);
      const nextLeft = Math.max(pad, Math.min(vw - clampedW - pad, origLeft + dx));
      const nextTop = Math.max(pad, Math.min(vh - clampedH - pad, origTop + dy));
      setCustomRect({
        left: nextLeft,
        top: nextTop,
        width: clampedW,
        height: clampedH,
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      if (moved) {
        setIsDraggingWindow(false);
        document.body.style.userSelect = prevUserSelect;
        document.body.style.cursor = prevCursor;
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  const drawerPresence = useAnimatedPresence(isOpen, 185);
  const lightboxPresence = useAnimatedPresence(Boolean(lightboxImage), 175);
  const activeLightboxImage = useRetainedValue(lightboxImage, lightboxPresence.mounted);

  if (!drawerPresence.mounted) return null;

  const isDrawerExiting = drawerPresence.exiting;
  const useCustomFloat = Boolean(isDesktopChat && customRect);

  const canSend =
    Boolean(profile) &&
    !sending &&
    !processingImage &&
    (editingMsg
      ? Boolean(input.trim())
      : Boolean(input.trim() || attachedImage || attachedPost));

  return (
    <>
      {/* Mobile-only translucent scrim so tapping outside closes the chat sheet */}
      <div
        aria-hidden="true"
        onClick={isDrawerExiting ? undefined : onClose}
        className={`sm:hidden fixed inset-0 z-[70] bg-black/30 dark:bg-black/55 backdrop-blur-[2px] ${
          isDrawerExiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
        }`}
      />

      <aside
        ref={panelRef}
        aria-label="แชทในกระดาน"
        aria-hidden={isDrawerExiting || undefined}
        style={
          useCustomFloat && customRect
            ? {
                left: customRect.left,
                top: customRect.top,
                width: customRect.width,
                height: customRect.height,
                right: 'auto',
                bottom: 'auto',
              }
            : isDesktopChat
            ? {
                top: dockTop,
                bottom: dockBottom,
                right: dockRight,
                maxWidth: `calc(100vw - ${dockRight + Math.max(16, dockLeft + 16)}px)`,
              }
            : undefined
        }
        className={`fixed z-[75] sm:z-[65] rounded-2xl chat-drawer-glass flex flex-col overflow-hidden text-ink ${
          isDrawerExiting ? 'pointer-events-none' : ''
        } ${
          useCustomFloat
            ? isDrawerExiting
              ? 'animate-scale-out'
              : isDraggingWindow
              ? 'select-none ring-1 ring-black/15 dark:ring-white/20 shadow-2xl'
              : ''
            : `inset-x-2.5 top-3 bottom-3 sm:inset-x-auto sm:w-[336px] lg:w-[364px] xl:w-[392px] transition-[top,bottom,right] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isDrawerExiting ? 'chat-drawer-exit' : 'chat-drawer-enter'
              }`
        }`}
      >
        {/* Header (Drag Handle on Desktop/Tablet — Double-click to reset position) */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onDoubleClick={(e) => {
            if (!isDesktopChat || !customRect) return;
            if ((e.target as HTMLElement).closest('button, a, input')) return;
            setCustomRect(null);
          }}
          title={
            isDesktopChat
              ? customRect
                ? 'ลากเพื่อย้ายหน้าต่างแชท (ดับเบิลคลิกเพื่อกลับตำแหน่งเดิม)'
                : 'ลากแถบด้านบนเพื่อย้ายหน้าต่างแชทได้อย่างอิสระ'
              : undefined
          }
          className={`relative shrink-0 px-3.5 pt-3.5 pb-3 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 ${
            isDesktopChat
              ? isDraggingWindow
                ? 'cursor-grabbing select-none'
                : 'cursor-grab select-none'
              : ''
          }`}
        >
          {/* Subtle Top Drag Pill Handle (Desktop/Tablet) */}
          <span
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 w-9 h-1 rounded-full bg-black/[0.12] dark:bg-white/[0.18]"
          />
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4 text-[#5B6799] dark:text-[#96A2D4]" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display font-bold text-sm text-ink truncate">
                  แชทในกระดาน
                </h2>
                {messages.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] text-[10px] font-semibold text-muted tabular-nums">
                    {messages.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted leading-tight mt-0.5">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    otherOnlineUsers.length > 0
                      ? 'bg-emerald-500'
                      : 'bg-neutral-400 dark:bg-neutral-500'
                  }`}
                />
                <span className="truncate">
                  {otherOnlineUsers.length > 0
                    ? `ออนไลน์ ${otherOnlineUsers.length + 1} คนในกระดาน`
                    : board.privacy === 'private'
                    ? 'แชทส่วนตัวในกระดานนี้'
                    : 'พร้อมคุยแบบเรียลไทม์'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Compact Online Avatar Stack */}
            {otherOnlineUsers.length > 0 && (
              <div className="flex items-center -space-x-1.5 mr-1">
                {otherOnlineUsers.slice(0, 3).map((v) => (
                  <Tooltip key={v.userId} label={`${v.displayName} · ออนไลน์`} side="bottom">
                    <button
                      type="button"
                      onClick={() =>
                        openUserProfile({
                          userId: v.userId,
                          displayName: v.displayName,
                          photoURL: v.photoURL,
                        })
                      }
                      className="rounded-full ring-2 ring-surface hover:z-10 transition-transform hover:scale-110"
                    >
                      <Avatar name={v.displayName} src={v.photoURL} size="xs" />
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}

            {useCustomFloat && (
              <Tooltip label="กลับตำแหน่งเดิม" side="bottom">
                <button
                  type="button"
                  onClick={() => setCustomRect(null)}
                  aria-label="รีเซ็ตตำแหน่งหน้าต่างแชท"
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            )}

            <Tooltip
              label={soundEnabled ? 'ปิดเสียงแจ้งเตือนแชท' : 'เปิดเสียงแจ้งเตือนแชท'}
              side="bottom"
            >
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  setNotificationSoundEnabled(next);
                  if (next) {
                    playNotificationSound('chat', { force: true });
                  }
                }}
                aria-label={soundEnabled ? 'ปิดเสียงแจ้งเตือนแชท' : 'เปิดเสียงแจ้งเตือนแชท'}
                aria-pressed={soundEnabled}
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                  soundEnabled
                    ? 'text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                    : 'text-muted/65 hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
            </Tooltip>

            <Tooltip label={searchOpen ? 'ปิดค้นหา' : 'ค้นหาข้อความ'} side="bottom">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => {
                    if (prev) setSearchQuery('');
                    return !prev;
                  });
                }}
                aria-label="ค้นหาข้อความในแชท"
                aria-pressed={searchOpen}
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                  searchOpen
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </Tooltip>

            <Tooltip label="ปิดแชท (Esc)" side="bottom">
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่างแชท"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Inline Search Strip */}
        {searchOpen && (
          <div className="shrink-0 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] animate-fade-in">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาข้อความ ชื่อเพื่อน หรือโพสต์ที่อ้างอิง..."
                className="w-full h-8 pl-8 pr-7 rounded-xl field-3d text-xs text-ink placeholder:text-muted/70 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-2 w-4 h-4 rounded-full flex items-center justify-center text-muted hover:text-ink"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Pinned Message Spotlight */}
        {pinnedMessage && !searchQuery && (
          <div className="shrink-0 px-3 py-2 border-b border-black/[0.06] dark:border-white/[0.08] bg-black/[0.025] dark:bg-white/[0.03] flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollToMessage(pinnedMessage.id)}
              className="flex-1 min-w-0 flex items-center gap-2 text-left group"
            >
              <span className="w-5 h-5 rounded-md bg-[#9E604A]/[0.12] dark:bg-[#CF937D]/15 flex items-center justify-center shrink-0">
                <Pin className="w-3 h-3 text-[#9E604A] dark:text-[#CF937D]" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-semibold text-[#9E604A] dark:text-[#CF937D] block leading-none">
                  ข้อความปักหมุด ·{' '}
                  {resolveUser(pinnedMessage.userId, pinnedMessage.userName).displayName}
                </span>
                <p className="text-xs text-ink/90 truncate mt-0.5 group-hover:underline">
                  {pinnedMessage.text ||
                    (pinnedMessage.postRef
                      ? `อ้างอิงโพสต์: ${pinnedMessage.postRef.title}`
                      : 'รูปภาพที่แนบ')}
                </p>
              </div>
            </button>
            {canModerate && (
              <Tooltip label="ยกเลิกปักหมุด" side="left">
                <button
                  type="button"
                  onClick={() => void handleTogglePin(pinnedMessage)}
                  aria-label="ยกเลิกปักหมุด"
                  className="w-6 h-6 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </Tooltip>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div
          ref={scrollRef}
          onScroll={handleFeedScroll}
          onClick={() => setContextMenu(null)}
          className="relative flex-1 min-h-0 overflow-y-auto chat-scroll px-3 py-3 space-y-1"
        >
          {visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
              <div className="w-12 h-12 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center mb-3">
                <MessageCircle className="w-5 h-5 text-[#5B6799] dark:text-[#96A2D4]" />
              </div>
              <p className="font-display font-bold text-sm text-ink">
                {searchQuery ? 'ไม่พบข้อความที่ตรงกับคำค้นหา' : 'เริ่มแชทในกระดานนี้ได้เลย'}
              </p>
              <p className="text-xs text-muted mt-1 max-w-[260px] leading-relaxed">
                {searchQuery
                  ? 'ลองค้นหาด้วยคำอื่น หรือล้างตัวกรองเพื่อดูแชททั้งหมด'
                  : 'คุยงาน ส่งรูปภาพ หรืออ้างอิงโพสต์จากกระดานนี้ร่วมกับเพื่อนแบบเรียลไทม์'}
              </p>

              {!searchQuery && profile && (
                <div className="mt-4 flex flex-wrap justify-center gap-1.5 max-w-[300px]">
                  {QUICK_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void handleSend(starter)}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-ink/90 bg-white/80 dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08] hover:bg-white dark:hover:bg-white/[0.11] transition-colors"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            visibleMessages.map((msg, idx) => {
              const prev = idx > 0 ? visibleMessages[idx - 1] : null;
              const next = idx < visibleMessages.length - 1 ? visibleMessages[idx + 1] : null;
              const showDayDivider =
                !prev || getDayKey(prev.createdAt) !== getDayKey(msg.createdAt);

              const samePrevSender =
                Boolean(prev) &&
                !showDayDivider &&
                prev!.userId === msg.userId &&
                msg.createdAt - prev!.createdAt < GROUP_WINDOW_MS;

              const sameNextSender =
                Boolean(next) &&
                getDayKey(next!.createdAt) === getDayKey(msg.createdAt) &&
                next!.userId === msg.userId &&
                next!.createdAt - msg.createdAt < GROUP_WINDOW_MS;

              const isOwn = Boolean(profile?.uid && msg.userId === profile.uid);
              const sender = resolveUser(msg.userId, msg.userName, msg.userPhoto);
              const isSenderBoardOwner = msg.userId === board.ownerId;
              const isHighlighted = highlightedMsgId === msg.id;
              const isContextSelected = contextMenu?.messageId === msg.id;
              const mentionsMe =
                !isOwn &&
                Boolean(
                  profile?.uid &&
                    msg.mentions?.some(
                      (m) => m.userId === profile.uid || m.userId === EVERYONE_MENTION_ID
                    )
                );

              const reactionEntries = msg.reactions
                ? Object.entries(msg.reactions).filter(([, uids]) => uids.length > 0)
                : [];

              const bubbleShape = isOwn
                ? samePrevSender && sameNextSender
                  ? 'rounded-2xl rounded-r-md'
                  : samePrevSender
                  ? 'rounded-2xl rounded-tr-md'
                  : sameNextSender
                  ? 'rounded-2xl rounded-br-md'
                  : 'rounded-2xl rounded-br-sm'
                : samePrevSender && sameNextSender
                ? 'rounded-2xl rounded-l-md'
                : samePrevSender
                ? 'rounded-2xl rounded-tl-md'
                : sameNextSender
                ? 'rounded-2xl rounded-bl-md'
                : 'rounded-2xl rounded-bl-sm';

              return (
                <React.Fragment key={msg.id}>
                  {showDayDivider && (
                    <div className="flex items-center justify-center py-2.5">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium text-muted bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.04] dark:border-white/[0.06]">
                        {formatDayLabel(msg.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    ref={(el) => {
                      if (el) msgRefs.current.set(msg.id, el);
                      else msgRefs.current.delete(msg.id);
                    }}
                    className={`relative rounded-xl px-1 transition-colors ${
                      samePrevSender ? 'pt-1.5' : 'pt-2.5'
                    } ${isHighlighted ? 'chat-msg-highlight' : ''}`}
                  >
                    <div
                      className={`flex items-end gap-2 ${
                        isOwn ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {/* Other sender's clickable Avatar */}
                      {!isOwn && (
                        <div className="w-7 shrink-0 self-end">
                          {!sameNextSender ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openUserProfile({
                                  userId: msg.userId,
                                  displayName: sender.displayName,
                                  photoURL: sender.photoURL,
                                  coverURL: sender.coverURL,
                                  anchorEl: e.currentTarget,
                                });
                              }}
                              aria-label={`ดูโปรไฟล์ของ ${sender.displayName}`}
                              className="inline-flex rounded-full transition-transform hover:scale-105 active:scale-95 focus:outline-none"
                            >
                              <Avatar
                                name={sender.displayName}
                                src={sender.photoURL}
                                size="xs"
                              />
                            </button>
                          ) : null}
                        </div>
                      )}

                      {/* Message Column */}
                      <div
                        className={`relative max-w-[82%] flex flex-col ${
                          isOwn ? 'items-end' : 'items-start'
                        }`}
                      >
                        {/* Sender Name (first message in group for others) */}
                        {!isOwn && !samePrevSender && (
                          <div className="flex items-center gap-1.5 mb-1 pl-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openUserProfile({
                                  userId: msg.userId,
                                  displayName: sender.displayName,
                                  photoURL: sender.photoURL,
                                  coverURL: sender.coverURL,
                                  anchorEl: e.currentTarget,
                                });
                              }}
                              className="text-[11px] font-semibold text-muted hover:text-ink transition-colors"
                            >
                              {sender.displayName}
                            </button>
                            {isSenderBoardOwner && (
                              <span
                                title="เจ้าของกระดาน"
                                className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-md bg-black/[0.045] dark:bg-white/[0.07] text-[9px] font-semibold text-[#A67C37] dark:text-[#D4B06A]"
                              >
                                <Crown className="w-2.5 h-2.5" />
                                เจ้าของ
                              </span>
                            )}
                          </div>
                        )}

                        {/* Message Bubble (Theme-Matched 3D — Right-Click for Tools) */}
                        <div
                          onContextMenu={(e) => {
                            if (!profile) return;
                            e.preventDefault();
                            e.stopPropagation();
                            openMessageContextMenu(msg.id, e.clientX, e.clientY);
                          }}
                          onTouchStart={(e) => {
                            if (!profile || e.touches.length !== 1) return;
                            const touch = e.touches[0];
                            const x = touch.clientX;
                            const y = touch.clientY;
                            cancelLongPress();
                            longPressTimerRef.current = window.setTimeout(() => {
                              openMessageContextMenu(msg.id, x, y);
                            }, 450);
                          }}
                          onTouchMove={cancelLongPress}
                          onTouchEnd={cancelLongPress}
                          onTouchCancel={cancelLongPress}
                          className={`relative px-3.5 py-2 text-[13px] leading-relaxed ${bubbleShape} ${
                            isOwn ? 'chat-bubble-own' : 'chat-bubble-other'
                          } ${
                            mentionsMe
                              ? 'ring-1 ring-[#A88332]/35 dark:ring-[#D6B466]/40'
                              : ''
                          } ${isContextSelected ? 'chat-bubble-selected' : ''}`}
                        >
                          {/* Reply Snippet */}
                          {msg.replyTo && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToMessage(msg.replyTo!.id);
                              }}
                              className={`w-full text-left mb-1.5 pl-2.5 pr-2 py-1 rounded-lg border-l-2 transition-opacity hover:opacity-90 ${
                                isOwn
                                  ? 'bg-black/[0.045] dark:bg-black/25 border-[#5B6799] dark:border-[#96A2D4] text-muted'
                                  : 'bg-black/[0.04] dark:bg-white/[0.05] border-neutral-400 dark:border-neutral-500 text-muted'
                              }`}
                            >
                              <span className="block text-[10px] font-semibold text-ink/80 truncate">
                                {resolveUser(msg.replyTo.userId, msg.replyTo.userName).displayName}
                              </span>
                              <span className="block text-[11px] opacity-85 truncate">
                                {msg.replyTo.text}
                              </span>
                            </button>
                          )}

                          {/* Referenced Board Post Card */}
                          {msg.postRef && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenPostRef(msg.postRef!);
                              }}
                              className="w-full text-left mb-1.5 px-2.5 py-2 rounded-xl border flex items-center gap-2 transition-all group/ref bg-white/80 hover:bg-white dark:bg-black/25 dark:hover:bg-black/35 border-black/[0.07] dark:border-white/[0.09] text-ink"
                            >
                              <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-black/[0.04] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.07]">
                                {renderPostTypeIcon(
                                  msg.postRef.type,
                                  'w-3.5 h-3.5 text-[#5B6799] dark:text-[#96A2D4]'
                                )}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="block text-[10px] text-muted leading-none">
                                  อ้างอิงโพสต์ในกระดาน
                                </span>
                                <span className="block text-xs font-semibold truncate mt-0.5">
                                  {msg.postRef.title || 'โพสต์ไม่มีหัวข้อ'}
                                </span>
                              </div>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-muted group-hover/ref:text-ink group-hover/ref:translate-x-0.5 group-hover/ref:-translate-y-0.5 transition-transform" />
                            </button>
                          )}

                          {/* Inline Image */}
                          {msg.imageDataUrl && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxImage(msg.imageDataUrl!);
                              }}
                              aria-label="ขยายดูรูปภาพ"
                              className={`block overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1] ${
                                msg.text ? 'mb-1.5' : ''
                              }`}
                            >
                              <img
                                src={msg.imageDataUrl}
                                alt="รูปภาพในแชท"
                                className="max-h-[210px] max-w-full object-cover cursor-zoom-in hover:opacity-95 transition-opacity"
                              />
                            </button>
                          )}

                          {/* Text Body */}
                          {msg.text && (
                            <p className="whitespace-pre-wrap break-words text-ink">
                              {renderChatMessageText(
                                msg.text,
                                msg.mentions,
                                profile?.uid,
                                (targetUid, fallbackName, anchorEl) => {
                                  const resolved = resolveUser(targetUid, fallbackName);
                                  openUserProfile({
                                    userId: targetUid,
                                    displayName: resolved.displayName,
                                    photoURL: resolved.photoURL,
                                    coverURL: resolved.coverURL,
                                    anchorEl,
                                  });
                                }
                              )}
                            </p>
                          )}

                          {/* Subtle Metadata Row */}
                          <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] leading-none select-none text-muted/85">
                            {msg.pinned && (
                              <Pin
                                className="w-2.5 h-2.5 text-[#9E604A] dark:text-[#CF937D]"
                                aria-label="ปักหมุด"
                              />
                            )}
                            {msg.editedAt && <span>แก้ไขแล้ว</span>}
                            <span title={formatFullDateTime(msg.createdAt)} className="tabular-nums">
                              {formatChatClock(msg.createdAt)}
                            </span>
                          </div>
                        </div>

                        {/* Reaction Pills */}
                        {reactionEntries.length > 0 && (
                          <div
                            className={`flex flex-wrap gap-1 mt-1.5 ${
                              isOwn ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {reactionEntries.map(([emoji, uids]) => {
                              const reacted = Boolean(profile?.uid && uids.includes(profile.uid));
                              const names = uids
                                .map((u) => resolveUser(u, 'สมาชิก').displayName)
                                .join(', ');
                              return (
                                <Tooltip key={emoji} label={names} side="top">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleToggleReaction(msg.id, emoji);
                                    }}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] leading-none transition-all active:scale-95 ${
                                      reacted
                                        ? 'bg-neutral-900/10 dark:bg-white/[0.15] ring-1 ring-inset ring-neutral-900/30 dark:ring-white/30 text-ink font-semibold'
                                        : 'bg-white/80 dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.08] text-muted hover:text-ink'
                                    }`}
                                  >
                                    <span className="text-[12px]">{emoji}</span>
                                    <span className="tabular-nums text-[10px]">{uids.length}</span>
                                  </button>
                                </Tooltip>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Scroll-to-Bottom Pill + Typing Indicator Strip */}
        <div className="relative shrink-0">
          {(!isNearBottom || unseenWhileScrolledUp > 0) && messages.length > 0 && (
            <div className="absolute -top-10 left-1/2 -translate-x-1/2 z-20">
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.4)] hover:scale-[1.03] active:scale-95 transition-transform"
              >
                <ArrowDown className="w-3 h-3" />
                <span>
                  {unseenWhileScrolledUp > 0
                    ? `ข้อความใหม่ (${unseenWhileScrolledUp})`
                    : 'ไปล่างสุด'}
                </span>
              </button>
            </div>
          )}

          {typingUsers.length > 0 && (
            <div className="px-3.5 py-1.5 flex items-center gap-2 text-[11px] text-muted border-t border-black/[0.04] dark:border-white/[0.05]">
              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-muted tacki-loader-dot" />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-muted tacki-loader-dot"
                  style={{ animationDelay: '0.16s' }}
                />
                <span
                  className="w-1.5 h-1.5 rounded-full bg-muted tacki-loader-dot"
                  style={{ animationDelay: '0.32s' }}
                />
              </span>
              <span className="truncate">
                {typingUsers.length === 1
                  ? `${resolveUser(typingUsers[0].userId, typingUsers[0].displayName).displayName} กำลังพิมพ์...`
                  : typingUsers.length === 2
                  ? `${resolveUser(typingUsers[0].userId, typingUsers[0].displayName).displayName} และ ${resolveUser(typingUsers[1].userId, typingUsers[1].displayName).displayName} กำลังพิมพ์...`
                  : `${typingUsers.length} คนกำลังพิมพ์...`}
              </span>
            </div>
          )}
        </div>

        {/* @Mention Member Picker Popover */}
        {mentionPickerVisible && (
          <div
            ref={mentionPickerRef}
            role="listbox"
            aria-label="แท็กเพื่อนในกระดาน"
            className="shrink-0 mx-3 mb-2 rounded-xl bg-white/95 dark:bg-[#232323]/95 border border-black/[0.08] dark:border-white/[0.1] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.24)] overflow-hidden animate-scale-in"
          >
            <div className="px-2.5 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <AtSign className="w-3.5 h-3.5 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
                <span className="text-[11px] font-semibold text-ink truncate">
                  แท็กเพื่อนในกระดาน
                </span>
                {mentionRange?.query && (
                  <span className="text-[10px] text-muted truncate">
                    · &ldquo;{mentionRange.query}&rdquo;
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {filteredMentionCandidates.length > 0 && (
                  <span className="hidden sm:inline text-[10px] text-muted/80">
                    ↑↓ · Enter
                  </span>
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setMentionRange(null)}
                  aria-label="ปิดรายการแท็กเพื่อน"
                  className="w-5 h-5 rounded-md flex items-center justify-center text-muted hover:text-ink"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto chat-scroll p-1.5 space-y-0.5">
              {filteredMentionCandidates.length === 0 ? (
                <p className="text-[11px] text-muted text-center py-3.5 px-2 leading-relaxed">
                  ยังไม่มีเพื่อนคนอื่นในกระดานนี้ — เชิญเพื่อนเข้ากระดานผ่านปุ่มแชร์บอร์ดเพื่อแท็กในแชท
                </p>
              ) : (
                filteredMentionCandidates.map((cand, idx) => {
                  const isActive = idx === mentionIndex;
                  const showHandle =
                    Boolean(cand.handle) &&
                    cand.handle!.replace(/^@/, '').toLowerCase() !==
                      cand.displayName.toLowerCase();
                  return (
                    <button
                      key={cand.userId}
                      ref={(el) => {
                        mentionItemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setMentionIndex(idx)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertMention(cand)}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2.5 transition-colors ${
                        isActive
                          ? 'bg-black/[0.07] dark:bg-white/[0.11] text-ink'
                          : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.07] text-ink'
                      }`}
                    >
                      {cand.isEveryone ? (
                        <span className="w-6 h-6 rounded-full bg-[#A88332]/15 dark:bg-[#D6B466]/20 border border-[#A88332]/25 dark:border-[#D6B466]/30 flex items-center justify-center shrink-0">
                          <Users className="w-3.5 h-3.5 text-[#85621E] dark:text-[#EAD08C]" />
                        </span>
                      ) : (
                        <Avatar
                          name={cand.displayName}
                          src={cand.photoURL}
                          size="xs"
                          className="shrink-0"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-ink truncate">
                            {cand.isEveryone ? `@${cand.displayName}` : cand.displayName}
                          </span>
                          {cand.isOwner && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded-md bg-black/[0.05] dark:bg-white/[0.08] text-[9px] font-semibold text-[#A67C37] dark:text-[#D4B06A] shrink-0">
                              <Crown className="w-2.5 h-2.5" />
                              เจ้าของ
                            </span>
                          )}
                          {cand.isOnline && (
                            <span className="text-[10px] font-medium text-[#4D7A61] dark:text-[#84B399] shrink-0">
                              ออนไลน์
                            </span>
                          )}
                        </div>
                        {cand.isEveryone ? (
                          <p className="text-[10px] text-muted truncate">
                            แจ้งเตือนเพื่อนในกระดานทั้งหมด ({boardParticipantUids.length} คน)
                          </p>
                        ) : showHandle ? (
                          <p className="text-[10px] text-muted truncate">{cand.handle}</p>
                        ) : !cand.isBoardParticipant ? (
                          <p className="text-[10px] text-muted truncate">สมาชิก TackiPad</p>
                        ) : null}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Post Reference Picker Popover */}
        {postPickerOpen && (
          <div
            ref={postPickerRef}
            className="shrink-0 mx-3 mb-2 rounded-xl bg-white/95 dark:bg-[#232323]/95 border border-black/[0.08] dark:border-white/[0.1] shadow-[0_12px_28px_-10px_rgba(0,0,0,0.24)] overflow-hidden animate-scale-in"
          >
            <div className="px-2.5 py-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2">
              <StickyNote className="w-3.5 h-3.5 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
              <input
                type="text"
                value={postPickerQuery}
                onChange={(e) => setPostPickerQuery(e.target.value)}
                placeholder="เลือกโพสต์เพื่ออ้างอิงในแชท..."
                className="flex-1 min-w-0 bg-transparent text-xs text-ink placeholder:text-muted/70 focus:outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setPostPickerOpen(false)}
                className="w-5 h-5 rounded-md flex items-center justify-center text-muted hover:text-ink"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto chat-scroll p-1.5 space-y-0.5">
              {pickerPosts.length === 0 ? (
                <p className="text-[11px] text-muted text-center py-4">
                  ไม่พบโพสต์ในกระดานนี้
                </p>
              ) : (
                pickerPosts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAttachedPost({
                        id: p.id,
                        title: p.title || p.content.slice(0, 48) || 'โพสต์ไม่มีหัวข้อ',
                        type: p.type,
                        color: p.color,
                      });
                      setPostPickerOpen(false);
                      setPostPickerQuery('');
                      textareaRef.current?.focus();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                  >
                    <span className="w-6 h-6 rounded-md bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center shrink-0 text-muted">
                      {renderPostTypeIcon(p.type, 'w-3 h-3')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-ink truncate">
                        {p.title || 'โพสต์ไม่มีหัวข้อ'}
                      </p>
                      {p.content && (
                        <p className="text-[10px] text-muted truncate">{p.content}</p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Composer Footer */}
        <div className="shrink-0 p-2.5 sm:p-3 border-t border-black/[0.06] dark:border-white/[0.08]">
          {!profile ? (
            <div className="px-3 py-2.5 rounded-xl bg-black/[0.035] dark:bg-white/[0.05] text-center text-xs text-muted">
              เข้าสู่ระบบเพื่อร่วมพิมพ์แชทในกระดานนี้
            </div>
          ) : (
            <div className="space-y-2">
              {/* Active Context Banners (Reply / Edit / Post Ref / Image) */}
              {(replyTo || editingMsg || attachedPost || attachedImage) && (
                <div className="space-y-1.5">
                  {editingMsg && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/[0.045] dark:bg-white/[0.06] border-l-2 border-[#A67C37] dark:border-[#D4B06A]">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-semibold text-[#A67C37] dark:text-[#D4B06A] flex items-center gap-1">
                          <Pencil className="w-2.5 h-2.5" />
                          กำลังแก้ไขข้อความ
                        </span>
                        <p className="text-[11px] text-muted truncate">{editingMsg.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsg(null);
                          setInput('');
                          setMentionRange(null);
                          setPendingMentions([]);
                        }}
                        aria-label="ยกเลิกการแก้ไข"
                        className="w-5 h-5 rounded-md flex items-center justify-center text-muted hover:text-ink"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {replyTo && !editingMsg && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/[0.045] dark:bg-white/[0.06] border-l-2 border-[#5B6799] dark:border-[#96A2D4]">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-semibold text-[#5B6799] dark:text-[#96A2D4] flex items-center gap-1">
                          <Reply className="w-2.5 h-2.5" />
                          ตอบกลับ {replyTo.userName}
                        </span>
                        <p className="text-[11px] text-muted truncate">{replyTo.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        aria-label="ยกเลิกการตอบกลับ"
                        className="w-5 h-5 rounded-md flex items-center justify-center text-muted hover:text-ink"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {attachedPost && !editingMsg && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08]">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {renderPostTypeIcon(
                          attachedPost.type,
                          'w-3.5 h-3.5 text-[#5B6799] dark:text-[#96A2D4] shrink-0'
                        )}
                        <div className="min-w-0">
                          <span className="block text-[10px] text-muted leading-none">
                            แนบอ้างอิงโพสต์
                          </span>
                          <span className="block text-xs font-medium text-ink truncate mt-0.5">
                            {attachedPost.title}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachedPost(null)}
                        aria-label="ลบโพสต์ที่แนบ"
                        className="w-5 h-5 rounded-md flex items-center justify-center text-muted hover:text-ink"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {attachedImage && !editingMsg && (
                    <div className="relative inline-flex rounded-xl overflow-hidden border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.04] dark:bg-white/[0.05]">
                      <img
                        src={attachedImage}
                        alt="รูปภาพที่จะส่ง"
                        className="h-16 w-auto max-w-[140px] object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setAttachedImage(null)}
                        aria-label="ลบรูปภาพที่แนบ"
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Recessed Input Capsule */}
              <div className="rounded-xl field-3d p-1.5 flex flex-col gap-1">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) =>
                    handleInputChange(e.target.value, e.target.selectionStart ?? e.target.value.length)
                  }
                  onClick={syncMentionFromTextarea}
                  onKeyUp={(e) => {
                    if (
                      e.key === 'ArrowLeft' ||
                      e.key === 'ArrowRight' ||
                      e.key === 'Home' ||
                      e.key === 'End'
                    ) {
                      syncMentionFromTextarea();
                    }
                  }}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (mentionPickerVisible && filteredMentionCandidates.length > 0) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setMentionIndex((i) => (i + 1) % filteredMentionCandidates.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setMentionIndex(
                          (i) =>
                            (i - 1 + filteredMentionCandidates.length) %
                            filteredMentionCandidates.length
                        );
                        return;
                      }
                      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                        e.preventDefault();
                        const chosen =
                          filteredMentionCandidates[mentionIndex] || filteredMentionCandidates[0];
                        if (chosen) insertMention(chosen);
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setMentionRange(null);
                        return;
                      }
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (canSend) void handleSend();
                    }
                  }}
                  placeholder={
                    editingMsg
                      ? 'แก้ไขข้อความ... พิมพ์ @ เพื่อแท็กเพื่อน'
                      : 'พิมพ์ข้อความ... พิมพ์ @ เพื่อแท็กเพื่อน'
                  }
                  maxLength={1500}
                  className="w-full px-2 py-1 bg-transparent text-[13px] text-ink placeholder:text-muted/70 resize-none focus:outline-none leading-relaxed max-h-28 chat-scroll"
                />

                <div className="flex items-center justify-between gap-1 px-0.5 pt-0.5">
                  <div className="flex items-center gap-0.5">
                    <EmojiPickerPopover
                      align="left"
                      closeOnSelect
                      onSelect={handleInsertEmoji}
                      trigger={({ toggle, ref }) => (
                        <Tooltip label="แทรกอิโมจิ" side="top">
                          <button
                            ref={ref}
                            type="button"
                            onClick={toggle}
                            aria-label="แทรกอิโมจิ"
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                          >
                            <Smile className="w-4 h-4" />
                          </button>
                        </Tooltip>
                      )}
                    />

                    <Tooltip label="แท็กเพื่อนในกระดาน (@)" side="top">
                      <button
                        ref={mentionTriggerBtnRef}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleTriggerMentionButton}
                        aria-label="แท็กเพื่อนในกระดาน"
                        aria-pressed={mentionPickerVisible}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                          mentionPickerVisible
                            ? 'text-[#5B6799] dark:text-[#96A2D4] bg-black/[0.06] dark:bg-white/[0.09]'
                            : 'text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        <AtSign className="w-4 h-4" />
                      </button>
                    </Tooltip>

                    {!editingMsg && (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleAttachImageFile(e.target.files?.[0])}
                        />
                        <Tooltip label="ส่งรูปภาพ" side="top">
                          <button
                            type="button"
                            disabled={processingImage}
                            onClick={() => fileInputRef.current?.click()}
                            aria-label="ส่งรูปภาพ"
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors disabled:opacity-50"
                          >
                            {processingImage ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <ImagePlus className="w-4 h-4" />
                            )}
                          </button>
                        </Tooltip>

                        {posts.length > 0 && (
                          <Tooltip label="อ้างอิงโพสต์ในกระดาน" side="top">
                            <button
                              type="button"
                              onClick={() => {
                                setMentionRange(null);
                                setPostPickerOpen((p) => !p);
                              }}
                              aria-label="อ้างอิงโพสต์ในกระดาน"
                              aria-pressed={postPickerOpen}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                                postPickerOpen || attachedPost
                                  ? 'text-[#5B6799] dark:text-[#96A2D4] bg-black/[0.06] dark:bg-white/[0.09]'
                                  : 'text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
                              }`}
                            >
                              <StickyNote className="w-4 h-4" />
                            </button>
                          </Tooltip>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {input.length > 1200 && (
                      <span className="text-[10px] text-muted tabular-nums">
                        {input.length}/1500
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={!canSend}
                      onClick={() => void handleSend()}
                      aria-label={editingMsg ? 'บันทึกการแก้ไข' : 'ส่งข้อความ'}
                      className={`h-7 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-all ${
                        canSend
                          ? 'btn-3d btn-3d-primary'
                          : 'bg-black/[0.06] dark:bg-white/[0.07] text-muted/60 cursor-not-allowed'
                      }`}
                    >
                      {sending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : editingMsg ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>บันทึก</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>ส่ง</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Right-Click Context Menu for Chat Messages */}
      {contextMenu &&
        profile &&
        typeof document !== 'undefined' &&
        (() => {
          const targetMsg = messages.find((m) => m.id === contextMenu.messageId);
          if (!targetMsg) return null;
          const isTargetOwn = targetMsg.userId === profile.uid;
          const targetSender = resolveUser(
            targetMsg.userId,
            targetMsg.userName,
            targetMsg.userPhoto
          );
          const canEditTarget = isTargetOwn && Boolean(targetMsg.text);
          const canDeleteTarget = isTargetOwn || canModerate;
          const activeReactionSet = new Set(
            Object.entries(targetMsg.reactions || {})
              .filter(([, uids]) => uids.includes(profile.uid))
              .map(([emoji]) => emoji)
          );
          const activeEmojiCat =
            EMOJI_CATEGORIES.find((c) => c.id === contextMenu.emojiCategoryId) ||
            EMOJI_CATEGORIES[0];

          return createPortal(
            <div
              ref={contextMenuRef}
              role="menu"
              aria-label="เครื่องมือจัดการข้อความแชท"
              onClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                position: 'fixed',
                left: menuCoords.left,
                top: menuCoords.top,
                opacity: menuCoords.ready ? 1 : 0,
              }}
              className={`z-[95] rounded-2xl menu-3d p-1.5 text-ink animate-scale-in ${
                contextMenu.showMoreEmojis ? 'w-[276px]' : 'w-[224px]'
              } max-w-[calc(100vw-24px)]`}
            >
              {/* Quick Reactions Row */}
              <div className="flex items-center justify-between gap-0.5 px-1 py-1">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      void handleToggleReaction(targetMsg.id, emoji);
                      setContextMenu(null);
                    }}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center text-[17px] leading-none transition-transform hover:scale-110 active:scale-95 ${
                      activeReactionSet.has(emoji)
                        ? 'bg-neutral-900/10 dark:bg-white/[0.15] ring-1 ring-inset ring-neutral-900/25 dark:ring-white/30'
                        : 'hover:bg-elevated'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  title="อิโมจิเพิ่มเติม"
                  aria-label="เลือกอิโมจิเพิ่มเติม"
                  aria-pressed={contextMenu.showMoreEmojis}
                  onClick={() =>
                    setContextMenu((curr) =>
                      curr ? { ...curr, showMoreEmojis: !curr.showMoreEmojis } : null
                    )
                  }
                  className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                    contextMenu.showMoreEmojis
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-muted hover:text-ink hover:bg-elevated'
                  }`}
                >
                  <SmilePlus className="w-4 h-4" />
                </button>
              </div>

              {/* Expandable Full Emoji Picker inside Context Menu */}
              {contextMenu.showMoreEmojis && (
                <div className="px-1 pb-1.5 pt-1 border-t border-line/60 mt-1 space-y-1.5">
                  <div className="grid grid-cols-5 gap-1 p-0.5 rounded-xl field-3d">
                    {EMOJI_CATEGORIES.map((cat) => {
                      const active = cat.id === activeEmojiCat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          title={cat.label}
                          onClick={() =>
                            setContextMenu((curr) =>
                              curr ? { ...curr, emojiCategoryId: cat.id } : null
                            )
                          }
                          className={`h-6 rounded-lg flex items-center justify-center text-xs transition-all ${
                            active
                              ? 'pill-3d scale-[1.03]'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {cat.icon}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-7 gap-0.5 max-h-36 overflow-y-auto chat-scroll">
                    {activeEmojiCat.items.map((item) => {
                      const isActive = activeReactionSet.has(item.emoji);
                      return (
                        <button
                          key={item.emoji}
                          type="button"
                          title={item.label}
                          onClick={() => {
                            void handleToggleReaction(targetMsg.id, item.emoji);
                            setContextMenu(null);
                          }}
                          className={`h-8 w-8 rounded-lg flex items-center justify-center text-[17px] leading-none transition-transform hover:scale-110 active:scale-95 ${
                            isActive
                              ? 'bg-neutral-900/10 dark:bg-white/[0.15] ring-1 ring-inset ring-neutral-900/25 dark:ring-white/30'
                              : 'hover:bg-elevated'
                          }`}
                        >
                          {item.emoji}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="my-1 h-px bg-line/60" />

              {/* Action Items */}
              <div className="space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setEditingMsg(null);
                    setReplyTo({
                      id: targetMsg.id,
                      userId: targetMsg.userId,
                      userName: targetSender.displayName,
                      text:
                        targetMsg.text ||
                        (targetMsg.postRef
                          ? `อ้างอิงโพสต์: ${targetMsg.postRef.title}`
                          : 'รูปภาพ'),
                      hasImage: Boolean(targetMsg.imageDataUrl),
                    });
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors text-left"
                >
                  <Reply className="w-3.5 h-3.5 text-muted shrink-0" />
                  <span>ตอบกลับข้อความ</span>
                </button>

                {!isTargetOwn && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      insertMention(
                        {
                          userId: targetMsg.userId,
                          displayName: targetSender.displayName,
                        },
                        null
                      );
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors text-left"
                  >
                    <AtSign className="w-3.5 h-3.5 text-muted shrink-0" />
                    <span className="truncate">แท็ก {targetSender.displayName}</span>
                  </button>
                )}

                {targetMsg.text && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      void handleCopyMessageText(targetMsg.text);
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors text-left"
                  >
                    <Copy className="w-3.5 h-3.5 text-muted shrink-0" />
                    <span>คัดลอกข้อความ</span>
                  </button>
                )}

                {canModerate && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      void handleTogglePin(targetMsg);
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors text-left"
                  >
                    {targetMsg.pinned ? (
                      <PinOff className="w-3.5 h-3.5 text-muted shrink-0" />
                    ) : (
                      <Pin className="w-3.5 h-3.5 text-muted shrink-0" />
                    )}
                    <span>{targetMsg.pinned ? 'ยกเลิกปักหมุด' : 'ปักหมุดข้อความ'}</span>
                  </button>
                )}

                {canEditTarget && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setReplyTo(null);
                      setAttachedImage(null);
                      setAttachedPost(null);
                      setEditingMsg(targetMsg);
                      setInput(targetMsg.text);
                      setPendingMentions(targetMsg.mentions || []);
                      setMentionRange(null);
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-ink hover:bg-elevated flex items-center gap-2.5 transition-colors text-left"
                  >
                    <Pencil className="w-3.5 h-3.5 text-muted shrink-0" />
                    <span>แก้ไขข้อความ</span>
                  </button>
                )}

                {canDeleteTarget && (
                  <>
                    <div className="my-1 h-px bg-line/60" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        void handleDeleteMessage(targetMsg);
                        setContextMenu(null);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-[#A35757] dark:text-[#D48A8A] hover:bg-red-500/10 flex items-center gap-2.5 transition-colors text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>ลบข้อความ</span>
                    </button>
                  </>
                )}
              </div>
            </div>,
            document.body
          );
        })()}

      {/* Lightbox Preview for Chat Images */}
      {lightboxPresence.mounted &&
        activeLightboxImage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role={lightboxPresence.exiting ? undefined : 'dialog'}
            aria-label="ดูรูปภาพขนาดเต็ม"
            aria-hidden={lightboxPresence.exiting || undefined}
            onClick={() => !lightboxPresence.exiting && setLightboxImage(null)}
            className={`fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 ${
              lightboxPresence.exiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
            }`}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="ปิดรูปภาพ"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/[0.12] hover:bg-white/[0.22] text-white flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={activeLightboxImage}
              alt="รูปภาพในแชทขนาดเต็ม"
              onClick={(e) => e.stopPropagation()}
              className={`max-h-[86dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl ${
                lightboxPresence.exiting ? 'animate-scale-out' : 'animate-scale-in'
              }`}
            />
          </div>,
          document.body
        )}
    </>
  );
};
