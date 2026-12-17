import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Post, PostReaction, ReactionType } from '../../../types';
import { PostCard } from '../PostCard';
import { Tooltip } from '../../ui/Tooltip';
import { useAuth } from '../../../contexts/AuthContext';
import { canManagePost } from '../../../services/authService';
import { useAnimatedPresence, useRetainedValue } from '../../../hooks/useAnimatedPresence';

interface ColumnLayoutProps {
  columns: string[];
  posts: Post[];
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  allowComments?: boolean;
  allowReactions?: boolean;
  /** Top offset so columns start cleanly below the floating glass toolbar and scroll beneath it */
  topInset?: number;
  /** Bottom offset when the floating glass toolbar is docked to the bottom edge */
  bottomInset?: number;
  /** Left offset when the floating glass toolbar is docked to the left edge */
  leftInset?: number;
  /** Right offset when the floating glass toolbar is docked to the right edge */
  rightInset?: number;
  onEdit: (post: Post) => void;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
  onAddPostInColumn: (columnName: string) => void;
  onMovePostToColumn: (postId: string, columnName: string) => void;
  onAddColumn?: (columnName: string) => void;
  onRenameColumn?: (oldName: string, newName: string) => Promise<boolean | void> | void;
  onReorderColumns?: (nextColumns: string[]) => void;
  onDeleteColumn?: (columnName: string) => void;
}

export const ColumnLayout: React.FC<ColumnLayoutProps> = ({
  columns,
  posts,
  reactions,
  currentUserId,
  canEdit,
  allowComments = true,
  allowReactions = true,
  topInset = 0,
  bottomInset = 0,
  leftInset = 0,
  rightInset = 0,
  onEdit,
  onDelete,
  onColorChange,
  onToggleReaction,
  onOpenDetail,
  onAddPostInColumn,
  onMovePostToColumn,
  onAddColumn,
  onRenameColumn,
  onReorderColumns,
  onDeleteColumn,
}) => {
  const { profile, firebaseUser } = useAuth();
  const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
  const [dragOverPostCol, setDragOverPostCol] = useState<string | null>(null);

  const [draggedCol, setDraggedCol] = useState<string | null>(null);
  const [colDropTarget, setColDropTarget] = useState<{
    col: string;
    side: 'left' | 'right';
  } | null>(null);

  const [editingCol, setEditingCol] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameHandledRef = useRef(false);

  const [newColName, setNewColName] = useState('');
  const [addingCol, setAddingCol] = useState(false);

  const [openMenuCol, setOpenMenuCol] = useState<string | null>(null);
  const menuPresence = useAnimatedPresence(Boolean(openMenuCol), 145);
  const activeMenuCol = useRetainedValue(openMenuCol, menuPresence.mounted);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    openUp: boolean;
    arrowLeft: number;
  }>({ top: 0, left: 0, openUp: false, arrowLeft: 176 });
  const menuBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const menuPanelRef = useRef<HTMLDivElement>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const colRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    startScrollTop: 0,
  });
  const [isPanning, setIsPanning] = useState(false);

  const effectiveCols =
    columns.length > 0 ? columns : ['รอดำเนินการ', 'กำลังทำ', 'เสร็จสิ้น'];

  // Focus & select text when starting inline rename
  useEffect(() => {
    if (!editingCol) return;
    renameHandledRef.current = false;
    const input = renameInputRef.current;
    if (input) {
      input.focus();
      input.select();
    }
  }, [editingCol]);

  // Position portal menu for column options
  useLayoutEffect(() => {
    if (!openMenuCol) return;
    const updatePos = () => {
      const btn = menuBtnRefs.current.get(openMenuCol);
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuW = 196;
      const menuH = 176;
      const openUp = window.innerHeight - rect.bottom - 10 < menuH && rect.top > menuH;
      const top = openUp
        ? Math.max(8, rect.top - menuH - 9)
        : Math.min(window.innerHeight - menuH - 8, rect.bottom + 9);
      const left = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 8));
      const arrowLeft = Math.max(16, Math.min(menuW - 16, rect.left + rect.width / 2 - left));
      setMenuPos({ top, left, openUp, arrowLeft });
    };
    updatePos();
    const closeOnScroll = () => setOpenMenuCol(null);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', closeOnScroll, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', closeOnScroll, true);
    };
  }, [openMenuCol]);

  // Close portal menu on outside click / Escape
  useEffect(() => {
    if (!openMenuCol) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const trigger = menuBtnRefs.current.get(openMenuCol);
      if (trigger?.contains(target) || menuPanelRef.current?.contains(target)) return;
      setOpenMenuCol(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuCol(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuCol]);

  // Smooth 2D drag-to-pan on empty canvas space
  useEffect(() => {
    if (!isPanning) return;
    const onMove = (e: MouseEvent) => {
      if (!panStateRef.current.active || !scrollContainerRef.current) return;
      const dx = e.clientX - panStateRef.current.startX;
      const dy = e.clientY - panStateRef.current.startY;
      scrollContainerRef.current.scrollLeft = panStateRef.current.startScrollLeft - dx;
      scrollContainerRef.current.scrollTop = panStateRef.current.startScrollTop - dy;
    };
    const onUp = () => {
      panStateRef.current.active = false;
      setIsPanning(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isPanning]);

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.dataset.kanbanBg !== 'true') return;
    if (!scrollContainerRef.current) return;
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: scrollContainerRef.current.scrollLeft,
      startScrollTop: scrollContainerRef.current.scrollTop,
    };
    setIsPanning(true);
  };

  // Edge auto-scroll (horizontal + vertical) while dragging a column or post near viewport edges
  const autoScrollOnDrag = (clientX: number, clientY?: number) => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const edge = 84;
    if (clientX - rect.left < edge) {
      scroller.scrollLeft -= 16;
    } else if (rect.right - clientX < edge) {
      scroller.scrollLeft += 16;
    }
    if (typeof clientY === 'number') {
      if (clientY - rect.top < edge) {
        scroller.scrollTop -= 14;
      } else if (rect.bottom - clientY < edge) {
        scroller.scrollTop += 14;
      }
    }
  };

  const startRename = (col: string) => {
    setOpenMenuCol(null);
    setEditingCol(col);
    setEditingValue(col);
  };

  const cancelRename = () => {
    renameHandledRef.current = true;
    setEditingCol(null);
    setEditingValue('');
  };

  const commitRename = () => {
    if (renameHandledRef.current || !editingCol) return;
    renameHandledRef.current = true;
    const oldName = editingCol;
    const trimmed = editingValue.trim();
    setEditingCol(null);
    setEditingValue('');
    if (!trimmed || trimmed === oldName) return;
    onRenameColumn?.(oldName, trimmed);
  };

  const moveColumnBy = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= effectiveCols.length || !onReorderColumns) return;
    const next = [...effectiveCols];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onReorderColumns(next);
  };

  const handleColDragStart = (e: React.DragEvent<HTMLDivElement>, col: string) => {
    if (!canEdit || !onReorderColumns || editingCol === col) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    setOpenMenuCol(null);
    setDraggedCol(col);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-tackipad-column', col);
    const colEl = colRefs.current.get(col);
    if (colEl) {
      e.dataTransfer.setDragImage(colEl, 48, 28);
    }
  };

  const handleColDragEnd = () => {
    setDraggedCol(null);
    setColDropTarget(null);
  };

  const handleAddColSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newColName.trim();
    if (trimmed && onAddColumn) {
      onAddColumn(trimmed);
      setNewColName('');
      setAddingCol(false);
    }
  };

  const activeMenuIdx = activeMenuCol ? effectiveCols.indexOf(activeMenuCol) : -1;

  return (
    <div
      ref={scrollContainerRef}
      data-kanban-bg="true"
      onMouseDown={handleCanvasMouseDown}
      className={`kanban-scroll flex-1 min-h-0 w-full overflow-auto overscroll-contain ${
        isPanning ? 'cursor-grabbing select-none' : ''
      }`}
    >
      <div
        data-kanban-bg="true"
        style={{
          ...(topInset > 0 ? { paddingTop: topInset } : {}),
          ...(bottomInset > 0 ? { paddingBottom: bottomInset } : {}),
          ...(leftInset > 0 ? { paddingLeft: leftInset } : {}),
          ...(rightInset > 0 ? { paddingRight: rightInset } : {}),
        }}
        className="flex gap-4 items-start min-h-full px-4 sm:px-6 pt-4 pb-24 w-max min-w-full transition-[padding] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
      >
        {effectiveCols.map((col, idx) => {
          const colPosts = posts.filter((p) =>
            p.columnName
              ? p.columnName === col || (idx === 0 && !effectiveCols.includes(p.columnName))
              : idx === 0
          );
          const isPostOver = dragOverPostCol === col && Boolean(draggedPostId);
          const isDraggingThisCol = draggedCol === col;
          const showLeftIndicator =
            colDropTarget?.col === col && colDropTarget.side === 'left' && draggedCol !== col;
          const showRightIndicator =
            colDropTarget?.col === col && colDropTarget.side === 'right' && draggedCol !== col;
          const isEditing = editingCol === col;

          return (
            <div
              key={col}
              ref={(el) => {
                if (el) colRefs.current.set(col, el);
                else colRefs.current.delete(col);
              }}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                autoScrollOnDrag(e.clientX, e.clientY);
                if (draggedCol) {
                  if (draggedCol === col) {
                    setColDropTarget(null);
                    return;
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const side = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
                  setColDropTarget((prev) =>
                    prev?.col === col && prev.side === side ? prev : { col, side }
                  );
                } else if (draggedPostId) {
                  setDragOverPostCol(col);
                }
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                if (dragOverPostCol === col) setDragOverPostCol(null);
                if (colDropTarget?.col === col) setColDropTarget(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (!canEdit) return;
                if (draggedCol && onReorderColumns) {
                  const fromIdx = effectiveCols.indexOf(draggedCol);
                  const rect = e.currentTarget.getBoundingClientRect();
                  const side = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
                  let targetIdx = idx + (side === 'right' ? 1 : 0);
                  if (fromIdx !== -1) {
                    const next = [...effectiveCols];
                    const [moved] = next.splice(fromIdx, 1);
                    if (fromIdx < targetIdx) targetIdx -= 1;
                    next.splice(targetIdx, 0, moved);
                    if (next.some((c, i) => c !== effectiveCols[i])) {
                      onReorderColumns(next);
                    }
                  }
                  setDraggedCol(null);
                  setColDropTarget(null);
                  return;
                }
                if (draggedPostId) {
                  onMovePostToColumn(draggedPostId, col);
                  setDraggedPostId(null);
                  setDragOverPostCol(null);
                }
              }}
              className={`relative w-[84vw] max-w-[320px] sm:w-[272px] lg:w-[292px] xl:w-80 shrink-0 flex flex-col rounded-2xl border p-3 transition-all duration-150 ${
                isPostOver
                  ? 'kanban-col-glass-over border-neutral-900 dark:border-white ring-1 ring-neutral-900 dark:ring-white'
                  : 'kanban-col-glass'
              } ${isDraggingThisCol ? 'opacity-45 scale-[0.985]' : ''}`}
            >
              {/* Column drop position indicator bars */}
              {showLeftIndicator && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute -left-[9.5px] inset-y-1 w-[3px] rounded-full bg-neutral-900 dark:bg-white shadow-[0_0_8px_rgba(0,0,0,0.35)] dark:shadow-[0_0_8px_rgba(255,255,255,0.45)] z-20"
                />
              )}
              {showRightIndicator && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-[9.5px] inset-y-1 w-[3px] rounded-full bg-neutral-900 dark:bg-white shadow-[0_0_8px_rgba(0,0,0,0.35)] dark:shadow-[0_0_8px_rgba(255,255,255,0.45)] z-20"
                />
              )}

              {/* Column Header (Drag Handle + Inline Rename + Actions) */}
              <div
                draggable={canEdit && Boolean(onReorderColumns) && !isEditing}
                onDragStart={(e) => handleColDragStart(e, col)}
                onDragEnd={handleColDragEnd}
                className={`shrink-0 flex items-center justify-between gap-1.5 px-1 pb-3 ${
                  canEdit && onReorderColumns && !isEditing
                    ? 'cursor-grab active:cursor-grabbing'
                    : ''
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      ref={renameInputRef}
                      type="text"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRename();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelRename();
                        }
                      }}
                      onBlur={commitRename}
                      aria-label="แก้ไขชื่อคอลัมน์"
                      className="flex-1 min-w-0 rounded-lg field-3d px-2.5 py-1 text-sm font-display font-bold text-ink leading-normal focus:outline-none"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={commitRename}
                      aria-label="บันทึกชื่อคอลัมน์"
                      className="p-1 rounded-lg btn-3d btn-3d-primary shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={cancelRename}
                      aria-label="ยกเลิกการแก้ไข"
                      className="p-1 rounded-lg text-muted hover:text-ink hover:bg-surface transition-colors shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      {canEdit && onReorderColumns && (
                        <Tooltip label="ลากเพื่อสลับตำแหน่งคอลัมน์" side="top">
                          <span className="text-muted/60 hover:text-ink transition-colors inline-flex shrink-0">
                            <GripVertical className="w-4 h-4" />
                          </span>
                        </Tooltip>
                      )}

                      {canEdit && onRenameColumn ? (
                        <button
                          type="button"
                          onClick={() => startRename(col)}
                          title="คลิกเพื่อแก้ไขชื่อคอลัมน์"
                          className="group/title flex items-center gap-1.5 min-w-0 text-left rounded-lg px-1.5 py-0.5 -mx-1 hover:bg-surface/80 transition-colors"
                        >
                          <h3 className="font-display font-bold text-sm leading-normal text-ink truncate">
                            {col}
                          </h3>
                          <Pencil className="w-3 h-3 text-muted opacity-0 group-hover/title:opacity-100 transition-opacity shrink-0" />
                        </button>
                      ) : (
                        <h3 className="font-display font-bold text-sm leading-normal text-ink truncate">
                          {col}
                        </h3>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-surface border border-line text-muted shrink-0">
                        {colPosts.length}
                      </span>

                      {canEdit && (
                        <>
                          <Tooltip label={`เพิ่มโพสต์ใน ${col}`} side="top">
                            <button
                              type="button"
                              onClick={() => onAddPostInColumn(col)}
                              aria-label={`เพิ่มโพสต์ใน ${col}`}
                              className="p-1 rounded-lg text-muted hover:text-ink hover:bg-surface transition-colors"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </Tooltip>

                          {(onRenameColumn || onReorderColumns || onDeleteColumn) && (
                            <button
                              type="button"
                              ref={(el) => {
                                if (el) menuBtnRefs.current.set(col, el);
                                else menuBtnRefs.current.delete(col);
                              }}
                              onClick={() =>
                                setOpenMenuCol((prev) => (prev === col ? null : col))
                              }
                              aria-label={`ตัวเลือกคอลัมน์ ${col}`}
                              aria-expanded={openMenuCol === col}
                              className={`p-1 rounded-lg transition-colors ${
                                openMenuCol === col
                                  ? 'bg-surface text-ink'
                                  : 'text-muted hover:text-ink hover:bg-surface'
                              }`}
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Cards List (grows vertically naturally with the page) */}
              <div className="min-h-[96px] space-y-3 pt-1 pb-0.5">
                {colPosts.length === 0 ? (
                  <div
                    className={`min-h-[96px] rounded-xl border border-dashed px-4 py-5 flex items-center justify-center text-center transition-colors select-none ${
                      isPostOver
                        ? 'border-neutral-900/45 dark:border-white/45 bg-black/[0.035] dark:bg-white/[0.05]'
                        : 'border-black/[0.12] dark:border-white/[0.12] bg-black/[0.015] dark:bg-white/[0.02]'
                    }`}
                  >
                    <p className="text-[11.5px] leading-relaxed text-muted/85">
                      {isPostOver ? (
                        'ปล่อยการ์ดเพื่อย้ายมาคอลัมน์นี้'
                      ) : canEdit ? (
                        <>
                          เพิ่มโพสต์ โดยกดที่ปุ่ม{' '}
                          <span className="inline-flex items-center justify-center w-4 h-4 mx-0.5 rounded bg-black/[0.06] dark:bg-white/[0.09] text-ink/80 font-semibold leading-none align-middle">
                            +
                          </span>{' '}
                          ที่ด้านบนของคอลัมน์
                        </>
                      ) : (
                        'ยังไม่มีโพสต์ในคอลัมน์นี้'
                      )}
                    </p>
                  </div>
                ) : (
                  colPosts.map((post) => {
                    const canModifyThisPost =
                      canEdit && canManagePost(post, profile, currentUserId, firebaseUser?.email);
                    return (
                      <div
                        key={post.id}
                        draggable={canModifyThisPost}
                        onDragStart={(e) => {
                          if (!canModifyThisPost) {
                            e.preventDefault();
                            return;
                          }
                          e.stopPropagation();
                          setDraggedPostId(post.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('application/x-tackipad-post', post.id);
                        }}
                        onDragEnd={() => {
                          setDraggedPostId(null);
                          setDragOverPostCol(null);
                        }}
                      >
                        <PostCard
                          post={post}
                          reactions={reactions}
                          currentUserId={currentUserId}
                          canEdit={canEdit}
                          isDraggable={canModifyThisPost}
                          allowComments={allowComments}
                          allowReactions={allowReactions}
                          onEdit={onEdit}
                          onDelete={onDelete}
                          onColorChange={onColorChange}
                          onToggleReaction={onToggleReaction}
                          onOpenDetail={onOpenDetail}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}

        {/* Add Column Button */}
        {canEdit && onAddColumn && (
          <div className="w-72 shrink-0">
            {addingCol ? (
              <form
                onSubmit={handleAddColSubmit}
                className="p-3 rounded-2xl border kanban-col-glass space-y-2.5"
              >
                <input
                  autoFocus
                  type="text"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setAddingCol(false);
                      setNewColName('');
                    }
                  }}
                  placeholder="ชื่อคอลัมน์..."
                  className="w-full rounded-xl field-3d px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl btn-3d btn-3d-primary text-xs font-medium"
                  >
                    เพิ่ม
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCol(false);
                      setNewColName('');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs text-muted hover:text-ink hover:bg-elevated transition-colors"
                  >
                    ยกเลิก
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingCol(true)}
                className="w-full py-3 px-4 rounded-2xl border border-dashed border-black/15 dark:border-white/15 bg-white/45 dark:bg-[#222222]/45 backdrop-blur-lg hover:bg-white/75 dark:hover:bg-[#2b2b2b]/65 text-sm font-medium text-muted hover:text-ink transition-all flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                เพิ่มคอลัมน์
              </button>
            )}
          </div>
        )}
      </div>

      {/* Portal Column Options Menu (never clipped by scroll containers) */}
      {menuPresence.mounted &&
        activeMenuCol &&
        (menuPresence.exiting || activeMenuIdx !== -1) &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuPanelRef}
            role={menuPresence.exiting ? undefined : 'menu'}
            aria-hidden={menuPresence.exiting || undefined}
            style={{ position: 'fixed', top: menuPos.top, left: menuPos.left }}
            className={`z-[90] w-[196px] rounded-2xl menu-3d p-1.5 ${
              menuPresence.exiting ? 'animate-menu-out pointer-events-none' : 'animate-scale-in'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ left: menuPos.arrowLeft - 5.5 }}
              className={`menu-caret ${
                menuPos.openUp ? 'menu-caret-bottom' : 'menu-caret-top'
              }`}
            />
            {onRenameColumn && (
              <button
                type="button"
                role="menuitem"
                onClick={() => startRename(activeMenuCol)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm text-ink hover:bg-elevated transition-colors text-left"
              >
                <Pencil className="w-4 h-4 text-muted shrink-0" />
                <span>เปลี่ยนชื่อคอลัมน์</span>
              </button>
            )}

            {onReorderColumns && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={activeMenuIdx <= 0}
                  onClick={() => {
                    moveColumnBy(activeMenuIdx, -1);
                    setOpenMenuCol(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm text-ink hover:bg-elevated transition-colors text-left disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ArrowLeft className="w-4 h-4 text-muted shrink-0" />
                  <span>เลื่อนไปทางซ้าย</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={activeMenuIdx >= effectiveCols.length - 1}
                  onClick={() => {
                    moveColumnBy(activeMenuIdx, 1);
                    setOpenMenuCol(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm text-ink hover:bg-elevated transition-colors text-left disabled:opacity-35 disabled:pointer-events-none"
                >
                  <ArrowRight className="w-4 h-4 text-muted shrink-0" />
                  <span>เลื่อนไปทางขวา</span>
                </button>
              </>
            )}

            {onDeleteColumn && (
              <>
                <div className="my-1 h-px bg-line/70" />
                <button
                  type="button"
                  role="menuitem"
                  disabled={effectiveCols.length <= 1}
                  onClick={() => {
                    const colToDelete = activeMenuCol;
                    setOpenMenuCol(null);
                    onDeleteColumn(colToDelete);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs sm:text-sm text-rose-500 hover:bg-rose-500/10 transition-colors text-left disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>ลบคอลัมน์</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
