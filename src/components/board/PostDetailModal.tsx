import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CornerDownRight,
  Download,
  ExternalLink,
  FileDown,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageCircleOff,
  Minimize2,
  Pencil,
  RotateCcw,
  Send,
  Share2,
  Smile,
  ThumbsUp,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Post, PostComment, PostReaction, ReactionType } from '../../types';
import { POST_COLORS } from '../../config/constants';
import { Avatar } from '../ui/Avatar';
import { openUserProfile } from '../profile/UserProfileModal';
import { CodeBlock } from '../ui/CodeBlock';
import { RichTextContent } from '../ui/RichTextContent';
import { EmojiPickerPopover } from '../ui/EmojiPickerPopover';
import {
  FB_REACTIONS,
  FB_REACTION_MAP,
  FbReactionDockTrigger,
  FbReactionIcon,
  FbReactionKey,
  getFbReactionMeta,
  ReactionUsersTooltip,
  resolveFbIconKey,
  type ReactorInfo,
} from '../ui/FacebookReactions';
import { Tooltip } from '../ui/Tooltip';
import {
  addComment,
  deleteComment,
  subscribeToPostComments,
  toggleCommentReaction,
} from '../../services/collabService';
import { useAuth } from '../../contexts/AuthContext';
import { canManagePost, isMatchingCurrentProfile } from '../../services/authService';
import { useToast } from '../../contexts/ToastContext';
import { useAnimatedPresence, useRetainedValue } from '../../hooks/useAnimatedPresence';
import {
  formatFileSize,
  formatFullDateTime,
  formatRelativeTime,
  getVideoEmbedUrl,
} from '../../utils/format';

interface PostDetailModalProps {
  post: Post | null;
  onClose: () => void;
  reactions: PostReaction[];
  isBoardOwner: boolean;
  allowComments?: boolean;
  allowReactions?: boolean;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onEditPost?: (post: Post) => void;
  onDeletePost?: (post: Post) => void;
  currentIndex?: number;
  totalPosts?: number;
  onPrev?: () => void;
  onNext?: () => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post: postProp,
  onClose,
  reactions,
  allowComments = true,
  allowReactions = true,
  onToggleReaction,
  onEditPost,
  onDeletePost,
  currentIndex,
  totalPosts = 0,
  onPrev,
  onNext,
}) => {
  const { profile, firebaseUser } = useAuth();
  const { showToast } = useToast();

  const canNavigate = Boolean(onPrev && onNext && totalPosts > 1);
  const isOpen = Boolean(postProp);
  const { mounted, exiting } = useAnimatedPresence(isOpen, 175);
  const post = useRetainedValue(postProp, mounted);

  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    parentId: string;
    userName: string;
    userId?: string;
  } | null>(null);
  const [optimisticCmtReactions, setOptimisticCmtReactions] = useState<
    Record<string, FbReactionKey | null>
  >({});
  const [sending, setSending] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});

  // Theater Stage Controls (Zoom & Fullscreen Toggle)
  const [zoom, setZoom] = useState(1);
  const [codeZoom, setCodeZoom] = useState(1);
  const [isExpandedWindow, setIsExpandedWindow] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // Mobile horizontal swipe-to-navigate state
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const hadMultiTouchRef = useRef(false);
  const lastMultiTouchAtRef = useRef(0);
  const swipeRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    startTime: number;
    axis: 'x' | 'y' | null;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    startTime: 0,
    axis: null,
  });

  const commentInputRef = useRef<HTMLInputElement>(null);
  const commentsScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!postProp?.id) return;
    setReplyingTo(null);
    setCommentText('');
    setOptimisticCmtReactions({});
    setZoom(1);
    setCodeZoom(1);
    setSwipeOffsetX(0);
    swipeRef.current.active = false;
    hadMultiTouchRef.current = false;
    setExpandedThreads({});
    setShareCopied(false);
    setComments([]);
    if (commentsScrollRef.current) {
      commentsScrollRef.current.scrollTop = 0;
    }
  }, [postProp?.id]);

  useEffect(() => {
    if (!postProp?.id || !allowComments) {
      if (!mounted || !allowComments) setComments([]);
      return;
    }
    return subscribeToPostComments(postProp.id, setComments, postProp.boardId);
  }, [postProp?.id, postProp?.boardId, mounted, allowComments]);

  useEffect(() => {
    if (!mounted) setIsExpandedWindow(false);
  }, [mounted]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          document.querySelector('[role="listbox"]') ||
          document.querySelector('[data-color-popover="true"]') ||
          document.querySelector('[data-profile-modal="true"]')
        ) {
          return;
        }
        onClose();
        return;
      }
      if (!canNavigate) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        document.querySelector('[role="listbox"]') ||
        document.querySelector('[data-color-popover="true"]') ||
        document.querySelector('[data-profile-modal="true"]')
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'VIDEO' ||
          target.tagName === 'AUDIO' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onPrev?.();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNext?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose, canNavigate, onPrev, onNext]);

  const postReactions = useMemo(() => {
    if (!post) return [];
    return reactions.filter((r) => r.postId === post.id && !r.commentId);
  }, [reactions, post]);

  if (!mounted || !post || typeof document === 'undefined') return null;

  const isMyPost = isMatchingCurrentProfile(profile, post.authorId, post.authorName, true);
  const authorName = isMyPost && profile ? profile.displayName : post.authorName;
  const authorPhoto = isMyPost && profile ? profile.photoURL : post.authorPhoto;
  const activeColorOption =
    POST_COLORS.find((c) => c.id === post.color) || POST_COLORS[0];

  const userReactionSet = new Set(
    postReactions
      .filter((r) => r.userId === profile?.uid)
      .map((r) => r.type)
  );

  const primaryUserFbPostReaction =
    FB_REACTIONS.find((r) => userReactionSet.has(r.id))?.id ||
    (Array.from(userReactionSet)[0]
      ? (resolveFbIconKey(Array.from(userReactionSet)[0]) as FbReactionKey)
      : null);

  const postReactionKeys = (() => {
    const ordered: string[] = FB_REACTIONS.map((r) => r.id);
    const extra = new Set<string>([
      ...Object.keys(post.reactionCounts || {}),
      ...Array.from(userReactionSet),
    ]);
    extra.forEach((k) => {
      if (!ordered.includes(k)) ordered.push(k);
    });
    return ordered;
  })();

  const activePostReactionTypes = postReactionKeys.filter(
    (k) => (post.reactionCounts?.[k] || 0) > 0 || userReactionSet.has(k)
  );

  const totalPostReactions = activePostReactionTypes.reduce(
    (sum, k) => sum + Math.max(post.reactionCounts?.[k] || 0, userReactionSet.has(k) ? 1 : 0),
    0
  );

  const topPostReactionIcons = [...activePostReactionTypes]
    .sort((a, b) => (post.reactionCounts?.[b] || 0) - (post.reactionCounts?.[a] || 0))
    .slice(0, 3);

  const videoEmbed = post.type === 'video' ? getVideoEmbedUrl(post.mediaUrl) : null;
  const hasVisualMediaStage =
    (post.type === 'image' && Boolean(post.mediaUrl)) ||
    (post.type === 'video' && Boolean(post.mediaUrl)) ||
    (post.type === 'code' && Boolean(post.codeContent || post.content)) ||
    (post.type === 'file' && Boolean(post.mediaUrl)) ||
    (post.type === 'link' && Boolean(post.linkUrl));

  const insertEmojiIntoComment = (emoji: string) => {
    const el = commentInputRef.current;
    if (!el) {
      setCommentText((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? commentText.length;
    const end = el.selectionEnd ?? commentText.length;
    const next = commentText.slice(0, start) + emoji + commentText.slice(end);
    setCommentText(next);
    requestAnimationFrame(() => {
      el.focus();
      const caret = start + emoji.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const startReply = (parentId: string, targetUserName: string, targetUserId?: string) => {
    setReplyingTo({ parentId, userName: targetUserName, userId: targetUserId });
    setExpandedThreads((prev) => ({ ...prev, [parentId]: true }));
    requestAnimationFrame(() => commentInputRef.current?.focus());
  };

  const handleSelectCommentReaction = async (
    commentId: string,
    nextType: FbReactionKey
  ) => {
    if (!allowReactions) return;
    if (!profile) {
      showToast({ type: 'info', title: 'เข้าสู่ระบบเพื่อแสดงความรู้สึก' });
      return;
    }
    const existing = reactions.find(
      (r) => r.commentId === commentId && r.userId === profile.uid
    );
    const currentEffective =
      commentId in optimisticCmtReactions
        ? optimisticCmtReactions[commentId]
        : (existing?.type as FbReactionKey | undefined) || null;
    const targetState: FbReactionKey | null =
      currentEffective === nextType ? null : nextType;

    setOptimisticCmtReactions((prev) => ({ ...prev, [commentId]: targetState }));

    try {
      await toggleCommentReaction(
        post.boardId,
        post.id,
        commentId,
        profile,
        nextType,
        currentEffective === nextType
          ? existing || {
              id: `cmt_${commentId}_${profile.uid}`,
              boardId: post.boardId,
              postId: post.id,
              commentId,
              userId: profile.uid,
              type: nextType,
              createdAt: Date.now(),
            }
          : existing && existing.type === nextType
          ? undefined
          : existing
      );
    } catch {
      setOptimisticCmtReactions((prev) => {
        const copy = { ...prev };
        delete copy[commentId];
        return copy;
      });
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตความรู้สึกได้' });
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowComments) return;
    if (!profile) {
      showToast({ type: 'info', title: 'เข้าสู่ระบบเพื่อแสดงความคิดเห็น' });
      return;
    }
    const text = commentText.trim();
    if (!text || sending) return;

    const activeReply = replyingTo;
    setCommentText('');
    setReplyingTo(null);
    if (activeReply) {
      setExpandedThreads((prev) => ({ ...prev, [activeReply.parentId]: true }));
    }
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
    setSending(true);
    try {
      await addComment(
        post.boardId,
        post.id,
        profile,
        text,
        {
          ...(activeReply
            ? {
                parentId: activeReply.parentId,
                replyToUserName: activeReply.userName,
                replyToUserId: activeReply.userId,
              }
            : {}),
          postAuthorId: post.authorId,
          postAuthorName: authorName,
          postTitle: post.title || post.content.slice(0, 45) || 'โพสต์',
        }
      );
      if (!activeReply && sortOrder === 'oldest') {
        requestAnimationFrame(() => {
          if (commentsScrollRef.current) {
            commentsScrollRef.current.scrollTop = commentsScrollRef.current.scrollHeight;
          }
        });
      }
    } catch (err) {
      setCommentText(text);
      setReplyingTo(activeReply);
      showToast({
        type: 'error',
        title: 'ไม่สามารถส่งความคิดเห็นได้',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteComment(post.id, commentId, post.boardId);
    } catch {
      showToast({ type: 'error', title: 'ลบความคิดเห็นไม่สำเร็จ' });
    }
  };

  const handleCopyShare = async () => {
    try {
      const shareText = [post.title, post.content, post.linkUrl, window.location.href]
        .filter(Boolean)
        .join('\n');
      await navigator.clipboard.writeText(shareText);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถคัดลอกได้' });
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      hadMultiTouchRef.current = true;
      lastMultiTouchAtRef.current = Date.now();
      if (swipeRef.current.active) {
        swipeRef.current.active = false;
        swipeRef.current.axis = null;
        setSwipeOffsetX(0);
      }
      return;
    }
    if (hadMultiTouchRef.current || Date.now() - lastMultiTouchAtRef.current < 320) return;
    if (!canNavigate || zoom > 1 || codeZoom > 1) return;
    const target = e.target as HTMLElement | null;
    if (target) {
      if (target.closest('input, textarea, select, video, audio, [data-fb-reaction-trigger="true"]')) return;
      const scrollCode = target.closest('pre, .code-scroll') as HTMLElement | null;
      if (scrollCode && scrollCode.scrollWidth > scrollCode.clientWidth + 4) return;
    }
    const touch = e.touches[0];
    swipeRef.current = {
      active: true,
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      startTime: Date.now(),
      axis: null,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      hadMultiTouchRef.current = true;
      lastMultiTouchAtRef.current = Date.now();
      if (swipeRef.current.active) {
        swipeRef.current.active = false;
        swipeRef.current.axis = null;
        setSwipeOffsetX(0);
      }
      return;
    }
    const s = swipeRef.current;
    if (!s.active) return;
    const touch = e.touches[0];
    const dx = touch.clientX - s.startX;
    const dy = touch.clientY - s.startY;
    s.lastX = touch.clientX;

    if (s.axis === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.25) {
        s.axis = 'x';
      } else {
        s.axis = 'y';
        s.active = false;
        setSwipeOffsetX(0);
        return;
      }
    }

    if (s.axis === 'x') {
      const damped = Math.max(-110, Math.min(110, dx * 0.65));
      setSwipeOffsetX(damped);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (hadMultiTouchRef.current) {
      lastMultiTouchAtRef.current = Date.now();
      if (e.touches.length === 0) {
        hadMultiTouchRef.current = false;
      }
    }
    const s = swipeRef.current;
    if (!s.active) {
      if (swipeOffsetX !== 0) setSwipeOffsetX(0);
      return;
    }
    const dx = s.lastX - s.startX;
    const elapsed = Math.max(1, Date.now() - s.startTime);
    const velocity = Math.abs(dx) / elapsed;
    const axis = s.axis;

    s.active = false;
    s.axis = null;
    setSwipeOffsetX(0);

    if (axis !== 'x') return;
    if (Math.abs(dx) >= 48 || (Math.abs(dx) >= 24 && velocity > 0.35)) {
      if (dx < 0) {
        onNext?.();
      } else {
        onPrev?.();
      }
    }
  };

  // Thread grouping
  const commentById = new Map(comments.map((item) => [item.id, item]));
  const rawRootComments = comments.filter(
    (item) => !item.parentId || !commentById.has(item.parentId)
  );
  const rootComments =
    sortOrder === 'newest'
      ? [...rawRootComments].sort((a, b) => b.createdAt - a.createdAt)
      : [...rawRootComments].sort((a, b) => a.createdAt - b.createdAt);

  const repliesByParent = new Map<string, PostComment[]>();
  comments.forEach((item) => {
    if (item.parentId && commentById.has(item.parentId)) {
      const list = repliesByParent.get(item.parentId) || [];
      list.push(item);
      repliesByParent.set(item.parentId, list);
    }
  });

  const canManageThisPost = canManagePost(post, profile, profile?.uid, firebaseUser?.email);

  const resolveCommentAuthor = (item: PostComment) => {
    const isMine = isMatchingCurrentProfile(profile, item.userId, item.userName, true);
    return {
      isMine,
      name: isMine && profile ? profile.displayName : item.userName,
      photo: isMine && profile ? profile.photoURL : item.userPhoto,
      canDelete: isMine || canManageThisPost,
    };
  };

  const getCommentReactionsSummary = (commentId: string) => {
    const remoteForComment = reactions.filter((r) => r.commentId === commentId);
    const byUser = new Map<string, { type: string; userName?: string }>();
    remoteForComment.forEach((r) => {
      const resolved = resolveFbIconKey(r.type);
      if (FB_REACTION_MAP.has(resolved)) {
        byUser.set(r.userId, { type: resolved, userName: r.userName });
      }
    });
    if (profile?.uid && commentId in optimisticCmtReactions) {
      const opt = optimisticCmtReactions[commentId];
      if (opt) byUser.set(profile.uid, { type: opt, userName: profile.displayName });
      else byUser.delete(profile.uid);
    }
    const myType = (profile?.uid ? byUser.get(profile.uid)?.type : null) || null;
    const counts = new Map<string, number>();
    const reactors: ReactorInfo[] = [];
    byUser.forEach((entry, uid) => {
      counts.set(entry.type, (counts.get(entry.type) || 0) + 1);
      reactors.push({
        userId: uid,
        userName:
          uid === profile?.uid ? profile.displayName : entry.userName || 'สมาชิกในกระดาน',
        type: entry.type,
      });
    });
    const topTypes = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([t]) => t);
    return {
      myType,
      total: byUser.size,
      topTypes,
      reactors,
    };
  };

  const renderReactionSummaryPill = (
    commentId: string,
    summary: {
      myType: string | null;
      total: number;
      topTypes: string[];
      reactors: ReactorInfo[];
    }
  ) => {
    if (summary.total === 0) return null;
    const singleType = summary.topTypes.length === 1 ? summary.topTypes[0] : undefined;
    const singleMeta = singleType ? getFbReactionMeta(singleType) : undefined;
    return (
      <ReactionUsersTooltip
        reactors={summary.reactors}
        headerType={singleType}
        headerLabel={singleMeta ? singleMeta.label : `ความรู้สึก (${summary.total})`}
        showIconPerUser={!singleType}
      >
        <button
          type="button"
          onClick={() =>
            handleSelectCommentReaction(
              commentId,
              (summary.myType as FbReactionKey) || 'like'
            )
          }
          aria-label="ความรู้สึกต่อความคิดเห็นนี้"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-surface dark:bg-[#2d2d2d] border border-line shadow-sm hover:scale-105 transition-transform shrink-0"
        >
          <span className="inline-flex items-center -space-x-1">
            {summary.topTypes.map((t) => (
              <span
                key={t}
                className="inline-flex rounded-full ring-1 ring-surface dark:ring-[#2d2d2d]"
              >
                <FbReactionIcon type={t} className="w-3.5 h-3.5" />
              </span>
            ))}
          </span>
          <span className="text-[11px] font-semibold text-ink tabular-nums leading-none pr-0.5">
            {summary.total}
          </span>
        </button>
      </ReactionUsersTooltip>
    );
  };

  return createPortal(
    <div
      data-modal-dialog={exiting ? undefined : 'true'}
      role={exiting ? undefined : 'dialog'}
      aria-modal={exiting ? undefined : 'true'}
      aria-hidden={exiting || undefined}
      aria-label={post.title || 'รายละเอียดโพสต์'}
      onClick={(e) => {
        if (!exiting && e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[70] flex items-center justify-center bg-black/55 dark:bg-black/75 backdrop-blur-md transition-[padding] duration-200 ${
        exiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
      } ${
        isExpandedWindow
          ? 'p-0 gap-0'
          : 'gap-2.5 sm:gap-4 lg:gap-5 p-2 sm:p-4 lg:p-6'
      }`}
    >
      {/* Outer-Left Navigation Arrow (Desktop / Tablet, Normal Floating Mode) */}
      {canNavigate && !isExpandedWindow && (
        <div className="hidden sm:flex shrink-0">
          <Tooltip label="โพสต์ก่อนหน้า (←)" side="top">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPrev?.();
              }}
              aria-label="ดูโพสต์ก่อนหน้า"
              className="group w-11 h-11 lg:w-12 lg:h-12 rounded-full bg-white/90 hover:bg-white text-neutral-800 hover:text-black border border-black/10 hover:border-black/20 shadow-[0_10px_28px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] dark:bg-black/60 dark:hover:bg-black/85 dark:text-white/90 dark:hover:text-white dark:border-white/20 dark:hover:border-white/35 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md flex items-center justify-center transition-all duration-150 hover:scale-105 active:scale-95"
            >
              <ChevronLeft className="w-6 h-6 stroke-[2.2] transition-transform duration-150 group-hover:-translate-x-0.5" />
            </button>
          </Tooltip>
        </div>
      )}

      {/* Floating Split-Screen Theater Window (TackiPad Pure Monochrome 3D) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`relative flex-1 min-w-0 flex flex-col lg:flex-row overflow-hidden transition-all duration-300 ${
          exiting ? 'animate-scale-out' : 'animate-scale-in'
        } ${
          isExpandedWindow
            ? 'w-screen max-w-none h-[100dvh] rounded-none bg-surface dark:bg-[#1e1e1e]'
            : 'max-w-[1160px] h-[90dvh] lg:h-[min(85dvh,760px)] rounded-3xl sm:rounded-[28px] surface-3d'
        }`}
      >
        {/* ==================== LEFT COLUMN: THEATER MEDIA / CONTENT STAGE ==================== */}
        <div className="relative flex-1 min-w-0 min-h-[240px] sm:min-h-[300px] lg:min-h-0 bg-[#121212] dark:bg-[#0d0d0d] flex flex-col overflow-hidden select-none">
          {/* Top Stage Overlay Controls (Close & Post Counter on Left · Zoom & Expand on Right) */}
          <div className="absolute top-3.5 inset-x-3.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <Tooltip label="ปิดหน้าต่าง (Esc)" side="bottom">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่าง"
                  className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/15 backdrop-blur-md flex items-center justify-center transition-all active:scale-95 shadow-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </Tooltip>
              {canNavigate && typeof currentIndex === 'number' && (
                <span
                  aria-live="polite"
                  className="h-9 px-3 rounded-full bg-black/55 text-white/85 border border-white/15 backdrop-blur-md inline-flex items-center text-[11px] font-code font-semibold tabular-nums shadow-md select-none"
                >
                  {currentIndex + 1} / {totalPosts}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              {post.type === 'image' && post.mediaUrl && (
                <>
                  {zoom !== 1 && (
                    <Tooltip label="รีเซ็ตขนาดภาพ (100%)" side="bottom">
                      <button
                        type="button"
                        onClick={() => setZoom(1)}
                        aria-label="รีเซ็ตขนาดภาพ"
                        className="h-9 px-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/15 backdrop-blur-md inline-flex items-center gap-1 text-[11px] font-code font-semibold transition-all active:scale-95 shadow-md"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{Math.round(zoom * 100)}%</span>
                      </button>
                    </Tooltip>
                  )}
                  <Tooltip label="ขยายภาพ" side="bottom">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}
                      disabled={zoom >= 2.5}
                      aria-label="ขยายภาพ"
                      className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/15 backdrop-blur-md flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 shadow-md"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </Tooltip>
                  <Tooltip label="ย่อภาพ" side="bottom">
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                      disabled={zoom <= 0.75}
                      aria-label="ย่อภาพ"
                      className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/15 backdrop-blur-md flex items-center justify-center transition-all active:scale-95 disabled:opacity-40 shadow-md"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                  </Tooltip>
                  <Tooltip label="ดาวน์โหลด / เปิดรูปต้นฉบับ" side="bottom">
                    <a
                      href={post.mediaUrl}
                      download={
                        post.mediaUrl.startsWith('data:')
                          ? post.mediaName || post.title || 'image'
                          : undefined
                      }
                      target={post.mediaUrl.startsWith('data:') ? undefined : '_blank'}
                      rel={
                        post.mediaUrl.startsWith('data:')
                          ? undefined
                          : 'noopener noreferrer'
                      }
                      aria-label="ดาวน์โหลดรูปภาพ"
                      className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/15 backdrop-blur-md flex items-center justify-center transition-all active:scale-95 shadow-md"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </Tooltip>
                </>
              )}

              <Tooltip
                label={isExpandedWindow ? 'ย่อขนาดหน้าต่าง' : 'ขยายหน้าต่างเต็มจอ'}
                side="bottom"
              >
                <button
                  type="button"
                  onClick={() => setIsExpandedWindow((v) => !v)}
                  aria-label={isExpandedWindow ? 'ย่อขนาดหน้าต่าง' : 'ขยายหน้าต่าง'}
                  className="hidden lg:flex w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white/90 hover:text-white border border-white/15 backdrop-blur-md items-center justify-center transition-all active:scale-95 shadow-md"
                >
                  {isExpandedWindow ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              </Tooltip>
            </div>
          </div>

          {/* Desktop Stage Edge Navigation Arrows (Expanded Fullscreen Mode — separate from post counter) */}
          {canNavigate && isExpandedWindow && (
            <>
              <div className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20">
                <Tooltip label="โพสต์ก่อนหน้า (←)" side="right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPrev?.();
                    }}
                    aria-label="ดูโพสต์ก่อนหน้า"
                    className="group w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 text-white/90 hover:text-white border border-white/20 hover:border-white/35 backdrop-blur-md flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-all duration-150 hover:scale-105 active:scale-95"
                  >
                    <ChevronLeft className="w-6 h-6 stroke-[2.2] transition-transform duration-150 group-hover:-translate-x-0.5" />
                  </button>
                </Tooltip>
              </div>
              <div className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20">
                <Tooltip label="โพสต์ถัดไป (→)" side="left">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNext?.();
                    }}
                    aria-label="ดูโพสต์ถัดไป"
                    className="group w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 text-white/90 hover:text-white border border-white/20 hover:border-white/35 backdrop-blur-md flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-all duration-150 hover:scale-105 active:scale-95"
                  >
                    <ChevronRight className="w-6 h-6 stroke-[2.2] transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </Tooltip>
              </div>
            </>
          )}

          {/* Center Media / Content Showcase (Swipe left/right on mobile to switch posts) */}
          <div
            key={post.id}
            style={
              swipeOffsetX !== 0
                ? {
                    transform: `translate3d(${swipeOffsetX}px, 0, 0)`,
                    opacity: Math.max(0.55, 1 - Math.abs(swipeOffsetX) / 260),
                    transition: 'none',
                  }
                : {
                    transform: 'translate3d(0, 0, 0)',
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                  }
            }
            className="flex-1 min-h-0 w-full flex overflow-auto pt-16 pb-6 px-4 sm:px-6 lg:px-8 animate-fade-in"
          >
            {post.type === 'image' && post.mediaUrl ? (
              <img
                src={post.mediaUrl}
                alt={post.title || 'โพสต์รูปภาพ'}
                onDoubleClick={() => setZoom((z) => (z === 1 ? 1.75 : 1))}
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="m-auto max-w-full max-h-full object-contain rounded-xl transition-transform duration-200 ease-out shadow-[0_18px_50px_rgba(0,0,0,0.65)] cursor-zoom-in"
              />
            ) : post.type === 'video' && post.mediaUrl ? (
              <div className="m-auto w-full max-w-3xl rounded-2xl overflow-hidden border border-white/15 bg-black shadow-2xl">
                {videoEmbed ? (
                  <iframe
                    src={videoEmbed}
                    title={post.title || 'วิดีโอ'}
                    className="w-full aspect-video"
                    allowFullScreen
                  />
                ) : (
                  <video src={post.mediaUrl} controls className="w-full max-h-[70vh]" />
                )}
              </div>
            ) : post.type === 'code' && (post.codeContent || post.content) ? (
              <div className="m-auto w-full max-w-3xl max-h-full flex flex-col select-text">
                <CodeBlock
                  code={post.codeContent || post.content}
                  language={post.codeLanguage || 'plaintext'}
                  zoomable
                  onZoomChange={setCodeZoom}
                  scrollMaxHeightClass={
                    isExpandedWindow ? 'max-h-[calc(100dvh-160px)]' : 'max-h-[460px]'
                  }
                />
              </div>
            ) : post.type === 'file' && post.mediaUrl ? (
              <div className="m-auto w-full max-w-md p-6 rounded-3xl bg-[#1c1c1e] border border-white/10 text-center space-y-4 shadow-2xl select-text">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-white/10 text-white flex items-center justify-center">
                  <FileDown className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-display font-bold text-white break-words">
                    {post.mediaName || post.title || 'ไฟล์แนบ'}
                  </p>
                  {post.mediaSize ? (
                    <p className="text-xs text-neutral-400">
                      ขนาดไฟล์ {formatFileSize(post.mediaSize)}
                    </p>
                  ) : null}
                </div>
                <a
                  href={post.mediaUrl}
                  download={
                    post.mediaUrl.startsWith('data:')
                      ? post.mediaName || 'attachment'
                      : undefined
                  }
                  target={post.mediaUrl.startsWith('data:') ? undefined : '_blank'}
                  rel={
                    post.mediaUrl.startsWith('data:')
                      ? undefined
                      : 'noopener noreferrer'
                  }
                  className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-white text-neutral-900 text-xs font-semibold hover:bg-neutral-200 transition-colors"
                >
                  <FileDown className="w-4 h-4" />
                  <span>ดาวน์โหลดไฟล์</span>
                </a>
              </div>
            ) : post.type === 'link' && post.linkUrl ? (
              <div className="m-auto w-full max-w-md p-6 rounded-3xl bg-[#1c1c1e] border border-white/10 text-center space-y-4 shadow-2xl select-text">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-white/10 text-white flex items-center justify-center">
                  <ExternalLink className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-display font-bold text-white break-words">
                    {post.title || post.linkDomain || 'ลิงก์ภายนอก'}
                  </p>
                  <p className="text-xs text-neutral-400 break-all line-clamp-2">
                    {post.linkUrl}
                  </p>
                </div>
                <a
                  href={post.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-white text-neutral-900 text-xs font-semibold hover:bg-neutral-200 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>เปิดลิงก์ในแท็บใหม่</span>
                </a>
              </div>
            ) : (
              /* Spotlight Note Card for Text-Only Posts (Neatly framed & internally scrollable so long notes never clip) */
              <div
                className={`m-auto w-full max-w-lg max-h-full flex flex-col overflow-hidden rounded-3xl post-card-3d select-text ${activeColorOption.class}`}
              >
                {(post.title || post.scheduledDate || post.location) && (
                  <div
                    className={`shrink-0 px-6 sm:px-8 pt-6 sm:pt-7 ${
                      post.content
                        ? 'pb-3.5 border-b border-black/[0.08] dark:border-white/[0.09]'
                        : 'pb-6 sm:pb-7'
                    }`}
                  >
                    {post.title && (
                      <h3 className="text-xl sm:text-2xl font-display font-bold text-ink leading-relaxed sm:leading-relaxed break-words">
                        {post.title}
                      </h3>
                    )}
                    {(post.scheduledDate || post.location) && (
                      <div
                        className={`flex flex-col gap-1.5 text-xs sm:text-sm text-ink/80 ${
                          post.title ? 'mt-2.5' : ''
                        }`}
                      >
                        {post.scheduledDate && (
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 shrink-0 text-muted" />
                            <span>
                              {(() => {
                                const fmt = (k: string) => {
                                  const [y, m, d] = k.split('-').map(Number);
                                  if (!y || !m || !d) return k;
                                  return new Date(y, m - 1, d).toLocaleDateString('th-TH', {
                                    weekday: 'long',
                                    day: 'numeric',
                                    month: 'long',
                                  });
                                };
                                const range =
                                  post.scheduledEndDate && post.scheduledEndDate > post.scheduledDate
                                    ? `${fmt(post.scheduledDate)} — ${fmt(post.scheduledEndDate)}`
                                    : fmt(post.scheduledDate);
                                const timeStr = post.scheduledTime
                                  ? ` · ${post.scheduledTime}${post.scheduledEndTime ? ` – ${post.scheduledEndTime}` : ''}`
                                  : ' · ตลอดวัน';
                                return `${range}${timeStr}`;
                              })()}
                            </span>
                          </div>
                        )}
                        {post.location && (
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4 shrink-0 text-muted" />
                            <span>{post.location}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {post.content && (
                  <div
                    className={`flex-1 min-h-0 overflow-y-auto chat-scroll px-6 sm:px-8 pb-6 sm:pb-7 ${
                      post.title || post.scheduledDate || post.location
                        ? 'pt-4'
                        : 'pt-6 sm:pt-7'
                    }`}
                  >
                    <RichTextContent
                      content={post.content}
                      contentHtml={post.contentHtml}
                      linkify
                      className="text-sm sm:text-[15px] text-ink/90"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ==================== RIGHT COLUMN: SOCIAL SIDEBAR (AUTHOR + CAPTION + REACTIONS + COMMENTS) ==================== */}
        <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 flex flex-col bg-surface dark:bg-[#1e1e1e] border-t lg:border-t-0 lg:border-l border-line max-h-[54dvh] lg:max-h-none">
          {/* 1. Author Header */}
          <div className="px-4 py-3.5 border-b border-line/70 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                openUserProfile({
                  userId: isMyPost && profile ? profile.uid : post.authorId,
                  displayName: authorName,
                  photoURL: authorPhoto,
                })
              }
              title={`ดูโปรไฟล์ของ ${authorName}`}
              className="flex items-center gap-2.5 min-w-0 text-left group/author focus:outline-none"
            >
              <Avatar name={authorName} src={authorPhoto} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-display font-bold text-ink truncate group-hover/author:underline">
                    {authorName}
                  </p>
                  <span
                    title={`สีการ์ด: ${activeColorOption.name}`}
                    style={{
                      background: `linear-gradient(180deg, ${activeColorOption.swatchTop} 0%, ${activeColorOption.swatchBottom} 100%)`,
                    }}
                    className="w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/20 shrink-0"
                  />
                </div>
                <p className="text-[11px] text-muted truncate">
                  {formatFullDateTime(post.createdAt)}
                </p>
              </div>
            </button>

            {canManageThisPost && (onEditPost || onDeletePost) && (
              <div className="flex items-center gap-1 shrink-0">
                {onEditPost && (
                  <button
                    type="button"
                    onClick={() => onEditPost(post)}
                    title="แก้ไขโพสต์"
                    aria-label="แก้ไขโพสต์"
                    className="w-8 h-8 rounded-lg text-muted hover:text-ink hover:bg-elevated flex items-center justify-center transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {onDeletePost && (
                  <button
                    type="button"
                    onClick={() => onDeletePost(post)}
                    title="ลบโพสต์"
                    aria-label="ลบโพสต์"
                    className="w-8 h-8 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 2. Scrollable Caption + Stats + Actions + Threaded Comments Feed */}
          <div
            ref={commentsScrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3.5"
          >
            {/* Post Title & Caption / Description */}
            {(post.title || (post.content && hasVisualMediaStage)) && (
              <div className="space-y-1.5 pb-1">
                {post.title && (
                  <h2 className="text-base font-display font-bold text-ink leading-relaxed break-words">
                    {post.title}
                  </h2>
                )}
                {post.content && (
                  <RichTextContent
                    content={post.content}
                    contentHtml={post.contentHtml}
                    linkify
                    className="text-[13px] text-ink/90"
                  />
                )}
              </div>
            )}

            {/* Facebook-style Reaction & Comment Stats Summary Row */}
            {(allowReactions || allowComments) && (
              <div className="flex items-center justify-between gap-2 pt-1 text-xs text-muted">
                {allowReactions && (
                  <div className="flex items-center gap-1.5 min-w-0">
                    {totalPostReactions > 0 ? (
                      <ReactionUsersTooltip
                        reactors={postReactions.map((r) => ({
                          userId: r.userId,
                          userName:
                            r.userId === profile?.uid
                              ? profile.displayName
                              : r.userName || 'สมาชิกในกระดาน',
                          type: r.type,
                        }))}
                        headerLabel={`ความรู้สึกทั้งหมด (${totalPostReactions})`}
                        showIconPerUser
                      >
                        <div className="inline-flex items-center gap-1.5 cursor-default">
                          <div className="flex items-center -space-x-1">
                            {topPostReactionIcons.map((rType) => (
                              <span
                                key={rType}
                                className="inline-flex rounded-full ring-2 ring-surface dark:ring-[#1e1e1e]"
                              >
                                <FbReactionIcon type={rType} className="w-[18px] h-[18px]" />
                              </span>
                            ))}
                          </div>
                          <span className="font-semibold text-ink tabular-nums">
                            {totalPostReactions}
                          </span>
                        </div>
                      </ReactionUsersTooltip>
                    ) : (
                      <span className="text-[11px] text-muted/80">
                        ยังไม่มีความรู้สึก
                      </span>
                    )}
                  </div>
                )}

                {allowComments && (
                  <button
                    type="button"
                    onClick={() => commentInputRef.current?.focus()}
                    className="text-xs text-muted hover:text-ink hover:underline transition-colors tabular-nums ml-auto"
                  >
                    ความคิดเห็น {comments.length} รายการ
                  </button>
                )}
              </div>
            )}

            {/* Individual Reaction Pills Breakdown (when multiple reaction types exist) */}
            {allowReactions && activePostReactionTypes.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {activePostReactionTypes.map((rType) => {
                  const count = Math.max(
                    post.reactionCounts?.[rType] || 0,
                    userReactionSet.has(rType) ? 1 : 0
                  );
                  const active = userReactionSet.has(rType);
                  const meta = getFbReactionMeta(rType);
                  const reactorsForType: ReactorInfo[] = postReactions
                    .filter((r) => r.type === rType)
                    .map((r) => ({
                      userId: r.userId,
                      userName:
                        r.userId === profile?.uid
                          ? profile.displayName
                          : r.userName || 'สมาชิกในกระดาน',
                      type: r.type,
                    }));
                  return (
                    <ReactionUsersTooltip
                      key={rType}
                      reactors={reactorsForType}
                      headerType={rType}
                      headerLabel={meta.label}
                    >
                      <button
                        type="button"
                        aria-label={meta.label}
                        onClick={() => onToggleReaction(post, rType)}
                        className={`inline-flex items-center gap-1 pl-1.5 pr-2 py-0.5 rounded-full text-[11px] font-medium transition-all active:scale-95 ${
                          active
                            ? 'bg-neutral-900/[0.09] text-neutral-900 ring-1 ring-inset ring-neutral-900/35 dark:bg-[#323232] dark:text-white dark:ring-white/35 font-semibold'
                            : 'bg-elevated/75 text-muted hover:text-ink ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.08]'
                        }`}
                      >
                        <FbReactionIcon type={rType} className="w-3.5 h-3.5" />
                        <span>{meta.label}</span>
                        <span className="tabular-nums font-semibold">{count}</span>
                      </button>
                    </ReactionUsersTooltip>
                  );
                })}
              </div>
            )}

            {/* Facebook-style Action Bar (ถูกใจ · แสดงความคิดเห็น · แชร์) */}
            <div
              className={`grid gap-1 py-1 border-y border-line/80 ${
                allowReactions && allowComments
                  ? 'grid-cols-3'
                  : allowReactions || allowComments
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              {allowReactions && (
                <FbReactionDockTrigger
                  activeType={primaryUserFbPostReaction}
                  onSelect={(type) => onToggleReaction(post, type)}
                  renderTrigger={({
                    ref,
                    open,
                    activeMeta,
                    triggerHandlers,
                  }) => (
                    <button
                      ref={ref}
                      type="button"
                      {...triggerHandlers}
                      aria-expanded={open}
                      className={`h-9 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold select-none touch-manipulation transition-colors hover:bg-elevated/80 active:scale-95 ${
                        activeMeta ? activeMeta.textClass : 'text-muted hover:text-ink'
                      }`}
                    >
                      {activeMeta ? (
                        <FbReactionIcon type={activeMeta.id} className="w-4 h-4" />
                      ) : (
                        <ThumbsUp className="w-4 h-4" />
                      )}
                      <span>{activeMeta ? activeMeta.label : 'ถูกใจ'}</span>
                    </button>
                  )}
                />
              )}

              {allowComments && (
                <button
                  type="button"
                  onClick={() => commentInputRef.current?.focus()}
                  className="h-9 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-muted hover:text-ink hover:bg-elevated/80 transition-colors active:scale-95"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>ความคิดเห็น</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyShare}
                className="h-9 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-muted hover:text-ink hover:bg-elevated/80 transition-colors active:scale-95"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-4 h-4 text-ink" />
                    <span className="text-ink">คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>แชร์</span>
                  </>
                )}
              </button>
            </div>

            {!allowComments ? (
              <div className="py-8 px-4 text-center space-y-2">
                <div className="w-9 h-9 mx-auto rounded-xl bg-elevated/80 border border-line/70 flex items-center justify-center text-muted">
                  <MessageCircleOff className="w-4 h-4" />
                </div>
                <p className="text-xs font-medium text-muted">
                  ปิดการแสดงความคิดเห็นบนกระดานนี้แล้ว
                </p>
              </div>
            ) : (
              <>
            {/* Sort Selector ("ใหม่ล่าสุด ▾" / "เก่าสุดก่อน ▾") */}
            {comments.length > 0 && (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink transition-colors"
                >
                  <span>{sortOrder === 'newest' ? 'ใหม่ล่าสุด' : 'เรียงตามเวลา'}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Threaded Comments Feed (Facebook Bubble Style) */}
            {comments.length === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <p className="text-xs font-medium text-muted">
                  ยังไม่มีความคิดเห็นบนโพสต์นี้
                </p>
                <p className="text-[11px] text-muted/70">
                  เป็นคนแรกที่เริ่มแสดงความคิดเห็นด้านล่างได้เลย
                </p>
              </div>
            ) : (
              <div className="space-y-3.5 pb-2">
                {rootComments.map((c) => {
                  const author = resolveCommentAuthor(c);
                  const replies = repliesByParent.get(c.id) || [];
                  const isReplyingHere = replyingTo?.parentId === c.id;
                  const cReactionSummary = getCommentReactionsSummary(c.id);
                  const isThreadExpanded =
                    expandedThreads[c.id] ?? replies.length <= 2;

                  return (
                    <div key={c.id} className="space-y-2">
                      {/* Root Comment Row */}
                      <div className="relative flex items-start gap-2.5">
                        {/* Vertical thread line starting directly under the root comment avatar down to replies */}
                        {replies.length > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute left-[15px] top-[34px] -bottom-2 border-l-2 border-neutral-300 dark:border-neutral-600 pointer-events-none"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            openUserProfile({
                              userId: author.isMine && profile ? profile.uid : c.userId,
                              displayName: author.name,
                              photoURL: author.photo,
                            })
                          }
                          title={`ดูโปรไฟล์ของ ${author.name}`}
                          className="shrink-0 rounded-full hover:opacity-90 active:scale-95 transition-transform focus:outline-none"
                        >
                          <Avatar name={author.name} src={author.photo} size="sm" />
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="relative inline-block max-w-full">
                            <div
                              className={`px-3.5 py-2 rounded-2xl border transition-colors ${
                                isReplyingHere
                                  ? 'bg-elevated dark:bg-[#2c2c2c] border-neutral-400/70 dark:border-white/25'
                                  : 'bg-neutral-100/90 dark:bg-[#272728] border-transparent'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  openUserProfile({
                                    userId: author.isMine && profile ? profile.uid : c.userId,
                                    displayName: author.name,
                                    photoURL: author.photo,
                                  })
                                }
                                className="text-xs font-semibold text-ink leading-snug hover:underline text-left"
                              >
                                {author.name}
                              </button>
                              <p className="text-[13px] text-ink/95 mt-0.5 whitespace-pre-wrap break-words leading-relaxed">
                                {c.content}
                              </p>
                            </div>
                          </div>

                          {/* Sub-Bubble Action Line: เวลา · ถูกใจ · ตอบกลับ · ลบ + Reaction Summary Pill */}
                          <div className="flex items-center justify-between gap-2 pl-2 pr-1 mt-1">
                            <div className="flex items-center gap-3 flex-wrap">
                              <span className="text-[11px] text-muted">
                                {formatRelativeTime(c.createdAt)}
                              </span>
                              {allowReactions && profile && (
                                <FbReactionDockTrigger
                                  activeType={cReactionSummary.myType}
                                  onSelect={(type) =>
                                    handleSelectCommentReaction(c.id, type)
                                  }
                                />
                              )}
                              {profile && (
                                <button
                                  type="button"
                                  onClick={() => startReply(c.id, author.name, c.userId)}
                                  className="text-[11px] font-semibold text-muted hover:text-ink transition-colors"
                                >
                                  ตอบกลับ
                                </button>
                              )}
                              {author.canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(c.id)}
                                  className="text-[11px] font-medium text-muted hover:text-rose-500 transition-colors"
                                  title="ลบความคิดเห็น"
                                >
                                  ลบ
                                </button>
                              )}
                            </div>

                            {allowReactions && renderReactionSummaryPill(c.id, cReactionSummary)}
                          </div>
                        </div>
                      </div>

                      {/* Collapsible / Nested Replies (aligned flush with root comment bubble at 42px, connected to root avatar center at 15px) */}
                      {replies.length > 0 && (
                        <div className="pl-[42px] space-y-2">
                          {!isThreadExpanded ? (
                            <div className="relative">
                              <span
                                aria-hidden="true"
                                className="absolute -left-[27px] -top-2 w-[22px] h-5 border-l-2 border-b-2 border-neutral-300 dark:border-neutral-600 rounded-bl-xl pointer-events-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedThreads((prev) => ({
                                    ...prev,
                                    [c.id]: true,
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink transition-colors"
                              >
                                <CornerDownRight className="w-3.5 h-3.5" />
                                <span>ดูการตอบกลับ {replies.length} รายการ</span>
                              </button>
                            </div>
                          ) : (
                            <>
                              {replies.length > 2 && (
                                <div className="relative">
                                  <span
                                    aria-hidden="true"
                                    className="absolute -left-[27px] -top-2 -bottom-2 border-l-2 border-neutral-300 dark:border-neutral-600 pointer-events-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedThreads((prev) => ({
                                        ...prev,
                                        [c.id]: false,
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-ink transition-colors"
                                  >
                                    <span>ซ่อนการตอบกลับ</span>
                                  </button>
                                </div>
                              )}

                              {replies.map((r, rIdx) => {
                                const rAuthor = resolveCommentAuthor(r);
                                const isLastReply = rIdx === replies.length - 1;
                                const rReactionSummary = getCommentReactionsSummary(
                                  r.id
                                );
                                return (
                                  <div key={r.id} className="relative">
                                    {/* Elbow curve connector line from root avatar trunk (x=15px) into reply avatar (x=42px) */}
                                    <span
                                      aria-hidden="true"
                                      className="absolute -left-[27px] -top-2 w-[22px] h-[21px] border-l-2 border-b-2 border-neutral-300 dark:border-neutral-600 rounded-bl-xl pointer-events-none"
                                    />
                                    {!isLastReply && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute -left-[27px] top-3 -bottom-2 border-l-2 border-neutral-300 dark:border-neutral-600 pointer-events-none"
                                      />
                                    )}

                                    <div className="flex items-start gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openUserProfile({
                                            userId: rAuthor.isMine && profile ? profile.uid : r.userId,
                                            displayName: rAuthor.name,
                                            photoURL: rAuthor.photo,
                                          })
                                        }
                                        title={`ดูโปรไฟล์ของ ${rAuthor.name}`}
                                        className="shrink-0 rounded-full hover:opacity-90 active:scale-95 transition-transform focus:outline-none"
                                      >
                                        <Avatar
                                          name={rAuthor.name}
                                          src={rAuthor.photo}
                                          size="xs"
                                        />
                                      </button>
                                      <div className="flex-1 min-w-0">
                                        <div className="inline-block max-w-full px-3 py-2 rounded-2xl bg-neutral-100/85 dark:bg-[#272728]">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                openUserProfile({
                                                  userId:
                                                    rAuthor.isMine && profile
                                                      ? profile.uid
                                                      : r.userId,
                                                  displayName: rAuthor.name,
                                                  photoURL: rAuthor.photo,
                                                })
                                              }
                                              className="text-xs font-semibold text-ink hover:underline text-left"
                                            >
                                              {rAuthor.name}
                                            </button>
                                            {r.replyToUserName && (
                                              <span className="text-[11px] font-medium text-muted">
                                                ตอบกลับ @{r.replyToUserName}
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-xs text-ink/95 mt-0.5 whitespace-pre-wrap break-words leading-relaxed">
                                            {r.content}
                                          </p>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pl-2 pr-1 mt-1">
                                          <div className="flex items-center gap-3 flex-wrap">
                                            <span className="text-[10px] text-muted">
                                              {formatRelativeTime(r.createdAt)}
                                            </span>
                                            {allowReactions && profile && (
                                              <FbReactionDockTrigger
                                                activeType={rReactionSummary.myType}
                                                onSelect={(type) =>
                                                  handleSelectCommentReaction(
                                                    r.id,
                                                    type
                                                  )
                                                }
                                              />
                                            )}
                                            {profile && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  startReply(c.id, rAuthor.name, r.userId)
                                                }
                                                className="text-[11px] font-semibold text-muted hover:text-ink transition-colors"
                                              >
                                                ตอบกลับ
                                              </button>
                                            )}
                                            {rAuthor.canDelete && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleDeleteComment(r.id)
                                                }
                                                className="text-[11px] font-medium text-muted hover:text-rose-500 transition-colors"
                                                title="ลบความคิดเห็น"
                                              >
                                                ลบ
                                              </button>
                                            )}
                                          </div>

                                          {allowReactions &&
                                            renderReactionSummaryPill(
                                              r.id,
                                              rReactionSummary
                                            )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
              </>
            )}
          </div>

          {/* 3. Sticky Bottom Comment Composer ("แสดงความคิดเห็นในชื่อ ...") */}
          {allowComments && (
          <div className="p-3 sm:p-3.5 border-t border-line/80 bg-surface dark:bg-[#1e1e1e] space-y-2 shrink-0">
            {replyingTo && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-elevated/90 dark:bg-[#282828] border border-line text-xs text-muted animate-fade-in">
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <CornerDownRight className="w-3.5 h-3.5 text-ink shrink-0" />
                  <span className="truncate">
                    กำลังตอบกลับ{' '}
                    <strong className="text-ink font-semibold">
                      @{replyingTo.userName}
                    </strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="ยกเลิกการตอบกลับ"
                  className="p-0.5 rounded-md text-muted hover:text-ink transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              {profile && (
                <Avatar
                  name={profile.displayName}
                  src={profile.photoURL}
                  size="sm"
                  className="shrink-0"
                />
              )}

              <div className="flex-1 min-w-0 flex items-center rounded-2xl field-3d pl-3.5 pr-1.5 h-10">
                <input
                  ref={commentInputRef}
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && replyingTo) {
                      e.stopPropagation();
                      setReplyingTo(null);
                    }
                  }}
                  placeholder={
                    !profile
                      ? 'เข้าสู่ระบบเพื่อแสดงความคิดเห็น'
                      : replyingTo
                      ? `ตอบกลับ @${replyingTo.userName}...`
                      : `แสดงความคิดเห็นในชื่อ ${profile.displayName}...`
                  }
                  disabled={!profile || sending}
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] text-ink placeholder:text-muted/70 focus:outline-none disabled:opacity-50"
                />

                {profile && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <EmojiPickerPopover
                      align="right"
                      closeOnSelect={false}
                      onSelect={insertEmojiIntoComment}
                      trigger={({ open, toggle, ref }) => (
                        <Tooltip label="แทรกอิโมจิ" side="top" disabled={open}>
                          <button
                            ref={ref}
                            type="button"
                            onClick={toggle}
                            aria-label="แทรกอิโมจิในความคิดเห็น"
                            aria-expanded={open}
                            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors ${
                              open
                                ? 'bg-elevated text-ink'
                                : 'text-muted hover:text-ink hover:bg-elevated/70'
                            }`}
                          >
                            <Smile className="w-4 h-4" />
                          </button>
                        </Tooltip>
                      )}
                    />

                    <button
                      type="submit"
                      disabled={!profile || !commentText.trim() || sending}
                      aria-label="ส่งความคิดเห็น"
                      className={`w-7 h-7 rounded-xl flex items-center justify-center transition-all ${
                        commentText.trim()
                          ? 'text-[#2078F4] dark:text-[#4599FF] hover:bg-[#2078F4]/10 active:scale-90'
                          : 'text-muted/40 pointer-events-none'
                      }`}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>
          )}
        </aside>
      </div>

      {/* Outer-Right Navigation Arrow (Desktop / Tablet, Normal Floating Mode) */}
      {canNavigate && !isExpandedWindow && (
        <div className="hidden sm:flex shrink-0">
          <Tooltip label="โพสต์ถัดไป (→)" side="top">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNext?.();
              }}
              aria-label="ดูโพสต์ถัดไป"
              className="group w-11 h-11 lg:w-12 lg:h-12 rounded-full bg-white/90 hover:bg-white text-neutral-800 hover:text-black border border-black/10 hover:border-black/20 shadow-[0_10px_28px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] dark:bg-black/60 dark:hover:bg-black/85 dark:text-white/90 dark:hover:text-white dark:border-white/20 dark:hover:border-white/35 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md flex items-center justify-center transition-all duration-150 hover:scale-105 active:scale-95"
            >
              <ChevronRight className="w-6 h-6 stroke-[2.2] transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          </Tooltip>
        </div>
      )}
    </div>,
    document.body
  );
};
