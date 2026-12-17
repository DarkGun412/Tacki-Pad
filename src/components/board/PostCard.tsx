import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Clock,
  MapPin,
  MessageCircle,
  Pencil,
  Trash2,
  ExternalLink,
  FileDown,
  Palette,
  GripVertical,
  SmilePlus,
} from 'lucide-react';
import { Post, PostComment, PostReaction, ReactionType } from '../../types';
import { POST_COLORS } from '../../config/constants';
import { Avatar } from '../ui/Avatar';
import { openUserProfile } from '../profile/UserProfileModal';
import { Tooltip } from '../ui/Tooltip';
import { CodeBlock } from '../ui/CodeBlock';
import { RichTextContent } from '../ui/RichTextContent';
import {
  FB_REACTIONS,
  FbReactionDockTrigger,
  FbReactionIcon,
  getFbReactionMeta,
  ReactionUsersTooltip,
} from '../ui/FacebookReactions';
import { useAuth } from '../../contexts/AuthContext';
import { canManagePost, isPostOwnedByUser } from '../../services/authService';
import { subscribeToPostComments } from '../../services/collabService';
import {
  formatFileSize,
  formatFullDateTime,
  formatRelativeTime,
  getVideoEmbedUrl,
} from '../../utils/format';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

interface PostCardProps {
  post: Post;
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  isDraggable?: boolean;
  allowComments?: boolean;
  allowReactions?: boolean;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  reactions,
  currentUserId,
  isDraggable = false,
  allowComments = true,
  allowReactions = true,
  onEdit,
  onDelete,
  onColorChange,
  onToggleReaction,
  onOpenDetail,
}) => {
  const { profile, firebaseUser } = useAuth();
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const colorMenuPresence = useAnimatedPresence(colorMenuOpen, 145);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
  }>({ top: 0, left: 0, openUp: false, arrowLeft: 196 });
  const paletteBtnRef = useRef<HTMLButtonElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);

  const activeColorOption =
    POST_COLORS.find((c) => c.id === post.color) || POST_COLORS[0];
  const colorStyle = activeColorOption.class;

  const userReactionSet = new Set(
    reactions
      .filter((r) => r.postId === post.id && !r.commentId && r.userId === currentUserId)
      .map((r) => r.type)
  );

  const reactionKeys = (() => {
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

  const primaryUserFbReaction =
    FB_REACTIONS.find((r) => userReactionSet.has(r.id))?.id || null;

  // Author or exclusively "กันต์" (workspace super admin) can edit, recolor, move, or delete this post
  const isMyPost = isPostOwnedByUser(post, profile, currentUserId);
  const canModifyPost = canManagePost(post, profile, currentUserId, firebaseUser?.email);
  const resolvedAuthorName = isMyPost && profile ? profile.displayName : post.authorName;
  const resolvedAuthorPhoto = isMyPost && profile ? profile.photoURL : post.authorPhoto;
  const videoEmbed = post.type === 'video' ? getVideoEmbedUrl(post.mediaUrl) : null;

  useEffect(() => {
    if (!allowComments) {
      setComments([]);
      return;
    }
    return subscribeToPostComments(post.id, setComments, post.boardId);
  }, [post.id, post.boardId, allowComments]);

  useLayoutEffect(() => {
    if (!colorMenuOpen) return;
    const updatePos = () => {
      const btn = paletteBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuW = colorMenuRef.current?.offsetWidth || 204;
      const menuH = colorMenuRef.current?.offsetHeight || 76;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 8;

      const openUp = vh - rect.bottom - 10 < menuH && rect.top > menuH;
      const top = openUp
        ? Math.max(pad, rect.top - menuH - 9)
        : Math.min(vh - menuH - pad, rect.bottom + 9);

      const btnCenter = rect.left + rect.width / 2;
      const rightBias = Math.max(0, 28 - rect.width / 2);
      const desiredLeft = rect.right - menuW + rightBias;
      const left = Math.max(pad, Math.min(desiredLeft, vw - menuW - pad));
      const arrowLeft = Math.max(20, Math.min(menuW - 20, btnCenter - left));
      setMenuPos({ top, left, openUp, arrowLeft });
    };
    updatePos();
    const rafId = requestAnimationFrame(updatePos);
    const onScroll = () => setColorMenuOpen(false);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [colorMenuOpen]);

  useEffect(() => {
    if (!colorMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (paletteBtnRef.current?.contains(t) || colorMenuRef.current?.contains(t)) return;
      setColorMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setColorMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [colorMenuOpen]);

  return (
    <article
      className={`group relative rounded-2xl post-card-3d flex flex-col overflow-hidden transition-colors ${colorStyle}`}
    >
      {/* Header */}
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isDraggable && canModifyPost && (
            <GripVertical className="w-4 h-4 text-muted/60 cursor-grab active:cursor-grabbing shrink-0" />
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openUserProfile({
                userId: isMyPost && profile ? profile.uid : post.authorId,
                displayName: resolvedAuthorName,
                photoURL: resolvedAuthorPhoto,
              });
            }}
            title={`ดูโปรไฟล์ของ ${resolvedAuthorName}`}
            className="flex items-center gap-2 min-w-0 text-left group/author focus:outline-none"
          >
            <Avatar name={resolvedAuthorName} src={resolvedAuthorPhoto} size="xs" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink truncate group-hover/author:underline">
                {resolvedAuthorName}
              </p>
              <p
                title={formatFullDateTime(post.createdAt)}
                className="text-[10px] text-muted"
              >
                {formatRelativeTime(post.createdAt)}
              </p>
            </div>
          </button>
        </div>

        {/* Actions */}
        {canModifyPost && (
          <div
            className={`relative flex items-center gap-0.5 transition-opacity ${
              colorMenuOpen
                ? 'opacity-100'
                : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
            }`}
          >
            <button
              ref={paletteBtnRef}
              onClick={() => setColorMenuOpen((p) => !p)}
              title={colorMenuOpen ? undefined : 'เปลี่ยนสีการ์ด'}
              aria-label="เปลี่ยนสีการ์ด"
              aria-expanded={colorMenuOpen}
              className={`p-1.5 rounded-lg transition-colors ${
                colorMenuOpen
                  ? 'text-ink bg-black/10 dark:bg-white/15'
                  : 'text-muted hover:text-ink hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onEdit(post)}
              title="แก้ไขโพสต์"
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete(post)}
              title="ลบโพสต์"
              className="p-1.5 rounded-lg text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            {colorMenuPresence.mounted &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  ref={colorMenuRef}
                  aria-hidden={colorMenuPresence.exiting || undefined}
                  style={{ position: 'fixed', top: menuPos.top, left: menuPos.left }}
                  onClick={(e) => e.stopPropagation()}
                  className={`z-[95] p-2.5 rounded-2xl menu-3d grid grid-cols-6 gap-2 ${
                    colorMenuPresence.exiting
                      ? 'animate-menu-out pointer-events-none'
                      : 'animate-scale-in'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{ left: menuPos.arrowLeft - 5.5 }}
                    className={`menu-caret ${
                      menuPos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
                    }`}
                  />
                  {POST_COLORS.map((c) => {
                    const isSelected = activeColorOption.id === c.id;
                    return (
                      <Tooltip key={c.id} label={c.name} side="top">
                        <button
                          type="button"
                          aria-label={c.name}
                          onClick={() => {
                            onColorChange(post, c.id);
                            setColorMenuOpen(false);
                          }}
                          style={{
                            background: `linear-gradient(180deg, ${c.swatchTop} 0%, ${c.swatchBottom} 100%)`,
                            boxShadow: isSelected
                              ? 'inset 0 1px 1px rgba(255,255,255,0.45), 0 0 0 2px rgb(var(--bg-popover)), 0 0 0 3.5px rgb(var(--text-ink))'
                              : 'inset 0 1px 1px rgba(255,255,255,0.35), 0 1px 3px rgba(0,0,0,0.2)',
                          }}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                            isSelected ? 'scale-105' : 'hover:scale-110 active:scale-95'
                          }`}
                        >
                          {isSelected && (
                            <Check
                              className={`w-3 h-3 stroke-[3] ${
                                c.darkSwatch ? 'text-white' : 'text-neutral-900/80'
                              }`}
                            />
                          )}
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>,
                document.body
              )}
          </div>
        )}
      </div>

      {/* Body Content by Type */}
      <div
        onClick={() => onOpenDetail(post)}
        className="px-4 pb-3 space-y-2.5 cursor-pointer flex-1"
      >
        {post.title && (
          <h4 className="font-display font-bold text-sm text-ink leading-normal">
            {post.title}
          </h4>
        )}

        {(post.scheduledDate || post.location) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            {post.scheduledDate && (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 shrink-0" />
                <span>
                  {(() => {
                    const fmt = (k: string) => {
                      const [y, m, d] = k.split('-').map(Number);
                      if (!y || !m || !d) return k;
                      return new Date(y, m - 1, d).toLocaleDateString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                      });
                    };
                    const range =
                      post.scheduledEndDate && post.scheduledEndDate > post.scheduledDate
                        ? `${fmt(post.scheduledDate)} – ${fmt(post.scheduledEndDate)}`
                        : fmt(post.scheduledDate);
                    const timeStr = post.scheduledTime
                      ? ` · ${post.scheduledTime}${post.scheduledEndTime ? `–${post.scheduledEndTime}` : ''}`
                      : '';
                    return `${range}${timeStr}`;
                  })()}
                </span>
              </span>
            )}
            {post.location && (
              <span className="inline-flex items-center gap-1 min-w-0">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[180px]">{post.location}</span>
              </span>
            )}
          </div>
        )}

        {post.type === 'image' && post.mediaUrl && (
          <div className="rounded-xl overflow-hidden border border-line bg-elevated">
            <img
              src={post.mediaUrl}
              alt={post.title || 'รูปภาพ'}
              loading="lazy"
              className="w-full max-h-64 object-cover"
            />
          </div>
        )}

        {post.type === 'video' && post.mediaUrl && (
          <div
            className="rounded-xl overflow-hidden border border-line bg-black"
            onClick={(e) => e.stopPropagation()}
          >
            {videoEmbed ? (
              <iframe
                src={videoEmbed}
                title={post.title || 'วิดีโอ'}
                className="w-full aspect-video"
                allowFullScreen
              />
            ) : (
              <video src={post.mediaUrl} controls className="w-full max-h-56" />
            )}
          </div>
        )}

        {post.type === 'link' && post.linkUrl && (
          <a
            href={post.linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-line bg-surface/80 hover:bg-surface transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink underline truncate">
                {post.linkDomain || post.linkUrl}
              </p>
              <p className="text-[11px] text-muted truncate">{post.linkUrl}</p>
            </div>
            <ExternalLink className="w-4 h-4 text-muted shrink-0" />
          </a>
        )}

        {post.type === 'file' && post.mediaUrl && (
          <a
            href={post.mediaUrl}
            download={post.mediaUrl.startsWith('data:') ? post.mediaName || 'attachment' : undefined}
            target={post.mediaUrl.startsWith('data:') ? undefined : '_blank'}
            rel={post.mediaUrl.startsWith('data:') ? undefined : 'noopener noreferrer'}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-2 p-3 rounded-xl border border-line bg-surface/80 hover:bg-surface transition-colors"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink truncate">
                {post.mediaName || 'ไฟล์แนบ'}
              </p>
              {post.mediaSize ? (
                <p className="text-[10px] text-muted">{formatFileSize(post.mediaSize)}</p>
              ) : null}
            </div>
            <FileDown className="w-4 h-4 text-ink shrink-0" />
          </a>
        )}

        {post.type === 'code' && (post.codeContent || post.content) && (
          <CodeBlock
            code={post.codeContent || post.content}
            language={post.codeLanguage || 'plaintext'}
            compact
          />
        )}

        {post.content && (post.type !== 'code' || Boolean(post.codeContent)) && (
          <RichTextContent
            content={post.content}
            contentHtml={post.contentHtml}
            compact
          />
        )}
      </div>

      {/* Footer: Reactions & Comment Count */}
      {(allowReactions || allowComments) && (
        <div className="px-4 py-2.5 border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.025] dark:bg-black/[0.16] flex items-center justify-between gap-2 text-xs">
          {allowReactions && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {reactionKeys.map((rType) => {
                const count = post.reactionCounts?.[rType] || 0;
                const active = userReactionSet.has(rType);
                if (count === 0 && !active) return null;
                const meta = getFbReactionMeta(rType);
                const reactorsForType = reactions
                  .filter((r) => r.postId === post.id && !r.commentId && r.type === rType)
                  .map((r) => ({
                    userId: r.userId,
                    userName:
                      r.userId === currentUserId && profile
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
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleReaction(post, rType);
                      }}
                      className={`inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full text-xs font-medium transition-all active:scale-95 ${
                        active
                          ? 'bg-neutral-900/[0.09] text-neutral-900 ring-1 ring-inset ring-neutral-900/35 shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-neutral-900/[0.14] dark:bg-[#323232] dark:text-white dark:ring-white/35 dark:shadow-[0_1px_4px_rgba(0,0,0,0.45)] dark:hover:bg-[#3C3C3C] font-semibold'
                          : 'bg-white/75 text-neutral-700 ring-1 ring-inset ring-black/10 hover:bg-white hover:text-neutral-900 dark:bg-white/[0.06] dark:text-neutral-200 dark:ring-white/[0.12] dark:hover:bg-white/[0.12] dark:hover:text-white'
                      }`}
                    >
                      <FbReactionIcon type={rType} className="w-[18px] h-[18px]" />
                      {count > 0 && (
                        <span className="text-xs font-semibold tabular-nums leading-none">{count}</span>
                      )}
                    </button>
                  </ReactionUsersTooltip>
                );
              })}

              <FbReactionDockTrigger
                activeType={primaryUserFbReaction}
                onSelect={(type) => onToggleReaction(post, type)}
                renderTrigger={({ ref, open, triggerHandlers }) => (
                  <button
                    ref={ref}
                    type="button"
                    {...triggerHandlers}
                    aria-label="แสดงความรู้สึกต่อโพสต์"
                    aria-expanded={open}
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-full select-none touch-manipulation transition-colors ${
                      open
                        ? 'bg-elevated text-ink'
                        : 'text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/10'
                    }`}
                  >
                    <SmilePlus className="w-4 h-4" />
                  </button>
                )}
              />
            </div>
          )}

          {allowComments && (
            <button
              type="button"
              title="ดูและแสดงความคิดเห็น"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(post);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium text-muted hover:text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors ml-auto shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                {comments.length > 0 ? comments.length : post.commentCount || 0}
              </span>
            </button>
          )}
        </div>
      )}
    </article>
  );
};
