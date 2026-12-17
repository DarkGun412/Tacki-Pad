import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Milestone,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BoardMilestone,
  MilestoneStatus,
  Post,
  PostReaction,
  ReactionType,
} from '../../../types';
import { POST_COLORS } from '../../../config/constants';
import { resolveBoardAccentTheme } from '../../../config/boardBackgrounds';
import { PostCard } from '../PostCard';
import { Modal } from '../../ui/Modal';
import { Input, Textarea } from '../../ui/Input';
import { DatePicker, TimePicker } from '../../ui/DatePicker';
import { Button } from '../../ui/Button';
import { Tooltip } from '../../ui/Tooltip';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../contexts/ThemeContext';
import { canManagePost } from '../../../services/authService';

export interface TimelineNotePayload {
  title: string;
  content: string;
  color: string;
  milestoneId: string;
  scheduledDate: string;
  scheduledTime: string;
}

interface TimelineLayoutProps {
  milestones: BoardMilestone[];
  posts: Post[];
  reactions: PostReaction[];
  currentUserId?: string;
  canEdit: boolean;
  canManageMilestones: boolean;
  allowComments?: boolean;
  allowReactions?: boolean;
  preserveOrder?: boolean;
  searchQuery?: string;
  boardTint?: string;
  boardTintIntensity?: number;
  onDelete: (post: Post) => void;
  onColorChange: (post: Post, color: string) => void;
  onToggleReaction: (post: Post, type: ReactionType) => void;
  onOpenDetail: (post: Post) => void;
  onSaveMilestones: (nextMilestones: BoardMilestone[]) => Promise<void>;
  onSaveTimelineNote: (payload: TimelineNotePayload, editingPost?: Post | null) => Promise<void>;
  onMoveNoteToMilestone: (postId: string, targetMilestoneId: string) => Promise<void>;
  externalEditPost?: { nonce: number; post: Post } | null;
}

const STATUS_META: Record<
  MilestoneStatus,
  {
    label: string;
    next: MilestoneStatus;
    pillClass: string;
    dotClass: string;
  }
> = {
  upcoming: {
    label: 'รอดำเนินการ',
    next: 'active',
    pillClass:
      'bg-black/[0.05] dark:bg-white/[0.07] text-muted border-black/[0.08] dark:border-white/[0.10] hover:text-ink',
    dotClass: 'bg-neutral-400 dark:bg-neutral-500',
  },
  active: {
    label: 'กำลังทำ',
    next: 'done',
    pillClass:
      'bg-[#4F78B8]/15 dark:bg-[#6094E0]/20 text-[#2B538F] dark:text-[#B9D4FA] border-[#4F78B8]/35',
    dotClass: 'bg-[#4F78B8] dark:bg-[#7AA9EB] animate-pulse',
  },
  done: {
    label: 'เสร็จสิ้น',
    next: 'upcoming',
    pillClass:
      'bg-[#4D7A61]/15 dark:bg-[#6EA887]/20 text-[#2E5942] dark:text-[#A9DBBE] border-[#4D7A61]/35',
    dotClass: 'bg-[#4D7A61] dark:bg-[#7BB896]',
  },
};

function formatMilestoneSchedule(ms: BoardMilestone): string {
  const fmtDate = (k?: string) => {
    if (!k) return '';
    const [y, m, d] = k.split('-').map(Number);
    if (!y || !m || !d) return k;
    return new Date(y, m - 1, d).toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: '2-digit',
    });
  };
  const startStr = fmtDate(ms.date);
  const endStr = ms.endDate && ms.endDate !== ms.date ? fmtDate(ms.endDate) : '';
  const datePart = startStr && endStr ? `${startStr} – ${endStr}` : startStr || endStr;
  if (datePart && ms.time) return `${datePart} · ${ms.time}`;
  if (datePart) return datePart;
  if (ms.time) return ms.time;
  return '';
}

function getColorMeta(colorId?: string) {
  return POST_COLORS.find((c) => c.id === colorId) || POST_COLORS[2]; // default sky
}

export const TimelineLayout: React.FC<TimelineLayoutProps> = ({
  milestones,
  posts,
  reactions,
  currentUserId,
  canEdit,
  canManageMilestones,
  allowComments = true,
  allowReactions = true,
  preserveOrder = false,
  searchQuery = '',
  boardTint = 'default',
  boardTintIntensity = 0,
  onDelete,
  onColorChange,
  onToggleReaction,
  onOpenDetail,
  onSaveMilestones,
  onSaveTimelineNote,
  onMoveNoteToMilestone,
  externalEditPost = null,
}) => {
  const { profile, firebaseUser } = useAuth();
  const { theme } = useTheme();
  const boardTheme = useMemo(
    () => resolveBoardAccentTheme(boardTint, boardTintIntensity, theme === 'dark'),
    [boardTint, boardTintIntensity, theme]
  );

  const resolveStepAccent = (ms: BoardMilestone) => {
    if (ms.customColor && ms.color && ms.color !== 'board') {
      const meta = getColorMeta(ms.color);
      return {
        top: meta.swatchTop,
        bottom: meta.swatchBottom,
        text: meta.id === 'gold' || meta.id === 'silver' ? '#1A1A1E' : '#FFFFFF',
      };
    }
    return {
      top: boardTheme.iconBarTop,
      bottom: boardTheme.iconBarBottom,
      text: boardTheme.iconBarText,
    };
  };

  const sortedMilestones = useMemo(
    () => [...milestones].sort((a, b) => a.order - b.order),
    [milestones]
  );

  // Group timeline notes by milestoneId; fallback orphan notes to first milestone or unassigned group
  const { notesByMilestone, orphanNotes } = useMemo(() => {
    const validIds = new Set(sortedMilestones.map((m) => m.id));
    const map = new Map<string, Post[]>();
    sortedMilestones.forEach((m) => map.set(m.id, []));
    const orphans: Post[] = [];

    const orderedPosts = preserveOrder
      ? posts
      : [...posts].sort((a, b) => {
          const da = a.scheduledDate || '';
          const db = b.scheduledDate || '';
          if (da && db && da !== db) return da.localeCompare(db);
          return a.createdAt - b.createdAt;
        });

    for (const post of orderedPosts) {
      if (post.milestoneId && validIds.has(post.milestoneId)) {
        map.get(post.milestoneId)?.push(post);
      } else if (sortedMilestones.length > 0) {
        map.get(sortedMilestones[0].id)?.push(post);
      } else {
        orphans.push(post);
      }
    }
    return { notesByMilestone: map, orphanNotes: orphans };
  }, [posts, sortedMilestones, preserveOrder]);

  // Milestone Create / Edit Modal state
  const [msModalOpen, setMsModalOpen] = useState(false);
  const [editingMs, setEditingMs] = useState<BoardMilestone | null>(null);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  const [msEndDate, setMsEndDate] = useState('');
  const [msTime, setMsTime] = useState('');
  const [msStatus, setMsStatus] = useState<MilestoneStatus>('upcoming');
  const [msColor, setMsColor] = useState('board');
  const [msDesc, setMsDesc] = useState('');
  const [msSaving, setMsSaving] = useState(false);
  const [deletingMs, setDeletingMs] = useState<BoardMilestone | null>(null);
  const [deletingMsBusy, setDeletingMsBusy] = useState(false);

  // Inline Add / Edit Note form under a specific milestone signpost
  const [noteComposer, setNoteComposer] = useState<{
    milestoneId: string;
    editingPost: Post | null;
  } | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteDate, setNoteDate] = useState('');
  const [noteTime, setNoteTime] = useState('');
  const [noteColor, setNoteColor] = useState('default');
  const [noteSaving, setNoteSaving] = useState(false);

  // Drag & drop notes across milestones
  const [draggingNoteId, setDraggingNoteId] = useState<string | null>(null);
  const [dragOverMsId, setDragOverMsId] = useState<string | null>(null);
  const lastEditNonceRef = React.useRef<number>(0);

  // Open inline note editor if triggered from PostDetailModal
  React.useEffect(() => {
    if (!externalEditPost || externalEditPost.nonce === lastEditNonceRef.current) return;
    lastEditNonceRef.current = externalEditPost.nonce;
    const p = externalEditPost.post;
    const targetMsId =
      (p.milestoneId && sortedMilestones.some((m) => m.id === p.milestoneId)
        ? p.milestoneId
        : sortedMilestones[0]?.id) || '__unassigned__';
    setNoteComposer({ milestoneId: targetMsId, editingPost: p });
    setNoteTitle(p.title || '');
    setNoteContent(p.content || '');
    setNoteDate(p.scheduledDate || '');
    setNoteTime(p.scheduledTime || '');
    setNoteColor(POST_COLORS.some((c) => c.id === p.color) ? p.color : 'default');
  }, [externalEditPost, sortedMilestones]);

  const doneCount = sortedMilestones.filter((m) => m.status === 'done').length;
  const progressPct =
    sortedMilestones.length > 0
      ? Math.round((doneCount / sortedMilestones.length) * 100)
      : 0;

  const openNewMilestone = () => {
    setEditingMs(null);
    setMsTitle('');
    setMsDate('');
    setMsEndDate('');
    setMsTime('');
    setMsStatus(sortedMilestones.length === 0 ? 'active' : 'upcoming');
    setMsColor('board');
    setMsDesc('');
    setMsModalOpen(true);
  };

  const openEditMilestone = (ms: BoardMilestone) => {
    setEditingMs(ms);
    setMsTitle(ms.title);
    setMsDate(ms.date || '');
    setMsEndDate(ms.endDate || '');
    setMsTime(ms.time || '');
    setMsStatus(ms.status || 'upcoming');
    setMsColor(ms.customColor && ms.color && ms.color !== 'board' ? ms.color : 'board');
    setMsDesc(ms.description || '');
    setMsModalOpen(true);
  };

  const handleSaveMilestoneForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim() || msSaving) return;
    setMsSaving(true);
    try {
      const cleanEndDate = msEndDate && msDate && msEndDate >= msDate ? msEndDate : '';
      const useCustomColor = msColor !== 'board';
      let nextList: BoardMilestone[];
      if (editingMs) {
        nextList = sortedMilestones.map((m, idx) =>
          m.id === editingMs.id
            ? {
                ...m,
                title: msTitle.trim(),
                date: msDate,
                endDate: cleanEndDate,
                time: msTime,
                status: msStatus,
                color: msColor,
                customColor: useCustomColor,
                description: msDesc.trim(),
                order: idx,
              }
            : { ...m, order: idx }
        );
      } else {
        const created: BoardMilestone = {
          id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: msTitle.trim(),
          date: msDate,
          endDate: cleanEndDate,
          time: msTime,
          status: msStatus,
          color: msColor,
          customColor: useCustomColor,
          description: msDesc.trim(),
          order: sortedMilestones.length,
        };
        nextList = [...sortedMilestones.map((m, idx) => ({ ...m, order: idx })), created];
      }
      await onSaveMilestones(nextList);
      setMsModalOpen(false);
    } finally {
      setMsSaving(false);
    }
  };

  const handleCycleStatus = async (ms: BoardMilestone) => {
    if (!canManageMilestones) return;
    const current = ms.status || 'upcoming';
    const nextStatus = STATUS_META[current].next;
    const nextList = sortedMilestones.map((m, idx) =>
      m.id === ms.id ? { ...m, status: nextStatus, order: idx } : { ...m, order: idx }
    );
    await onSaveMilestones(nextList);
  };

  const handleMoveMilestone = async (msId: string, dir: -1 | 1) => {
    if (!canManageMilestones) return;
    const idx = sortedMilestones.findIndex((m) => m.id === msId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sortedMilestones.length) return;
    const next = [...sortedMilestones];
    const [moved] = next.splice(idx, 1);
    next.splice(swapIdx, 0, moved);
    await onSaveMilestones(next.map((m, i) => ({ ...m, order: i })));
  };

  const handleConfirmDeleteMilestone = async () => {
    if (!deletingMs || deletingMsBusy) return;
    setDeletingMsBusy(true);
    try {
      const next = sortedMilestones
        .filter((m) => m.id !== deletingMs.id)
        .map((m, i) => ({ ...m, order: i }));
      await onSaveMilestones(next);
      setDeletingMs(null);
    } finally {
      setDeletingMsBusy(false);
    }
  };

  const handleCreateStarterPack = async () => {
    const today = new Date();
    const fmt = (offsetDays: number) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetDays);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    };
    const starter: BoardMilestone[] = [
      {
        id: `ms-${Date.now()}-1`,
        title: 'ระยะที่ 1 — วางแผนและออกแบบ',
        date: fmt(0),
        endDate: fmt(5),
        status: 'active',
        color: 'board',
        customColor: false,
        description: 'สรุปเป้าหมาย วางโครงสร้าง และเก็บรายละเอียดสำคัญ',
        order: 0,
      },
      {
        id: `ms-${Date.now()}-2`,
        title: 'ระยะที่ 2 — ลงมือพัฒนา',
        date: fmt(6),
        endDate: fmt(14),
        status: 'upcoming',
        color: 'board',
        customColor: false,
        description: 'จัดทำชิ้นงานหลักและติดตามความคืบหน้าทีละส่วน',
        order: 1,
      },
      {
        id: `ms-${Date.now()}-3`,
        title: 'ระยะที่ 3 — ตรวจสอบและส่งมอบ',
        date: fmt(15),
        endDate: fmt(18),
        status: 'upcoming',
        color: 'board',
        customColor: false,
        description: 'ทดสอบความเรียบร้อย แก้จุดบกพร่อง และเปิดตัวใช้งานจริง',
        order: 2,
      },
    ];
    await onSaveMilestones(starter);
  };

  const openInlineNoteForm = (milestoneId: string, editingPost: Post | null = null) => {
    if (!canEdit) return;
    setNoteComposer({ milestoneId, editingPost });
    if (editingPost) {
      setNoteTitle(editingPost.title || '');
      setNoteContent(editingPost.content || '');
      setNoteDate(editingPost.scheduledDate || '');
      setNoteTime(editingPost.scheduledTime || '');
      setNoteColor(
        POST_COLORS.some((c) => c.id === editingPost.color) ? editingPost.color : 'default'
      );
    } else {
      const ms = sortedMilestones.find((m) => m.id === milestoneId);
      setNoteTitle('');
      setNoteContent('');
      setNoteDate(ms?.date || '');
      setNoteTime('');
      setNoteColor('default');
    }
  };

  const handleSubmitTimelineNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteComposer || noteSaving) return;
    if (!noteTitle.trim() && !noteContent.trim()) return;
    setNoteSaving(true);
    try {
      await onSaveTimelineNote(
        {
          title: noteTitle.trim() || '(ไม่มีชื่อ)',
          content: noteContent.trim(),
          color: noteColor,
          milestoneId:
            noteComposer.milestoneId === '__unassigned__' ? '' : noteComposer.milestoneId,
          scheduledDate: noteDate,
          scheduledTime: noteTime,
        },
        noteComposer.editingPost
      );
      setNoteComposer(null);
    } finally {
      setNoteSaving(false);
    }
  };

  const handleDropOnMilestone = async (targetMsId: string, e: React.DragEvent) => {
    e.preventDefault();
    const postId =
      e.dataTransfer.getData('text/tackipad-timeline-note') || draggingNoteId;
    setDragOverMsId(null);
    setDraggingNoteId(null);
    if (!postId) return;
    const dragged = posts.find((p) => p.id === postId);
    if (!dragged || dragged.milestoneId === targetMsId) return;
    await onMoveNoteToMilestone(postId, targetMsId);
  };

  const renderInlineNoteForm = (milestoneId: string) => {
    if (!noteComposer || noteComposer.milestoneId !== milestoneId) return null;
    const isEditing = Boolean(noteComposer.editingPost);

    return (
      <form
        onSubmit={handleSubmitTimelineNote}
        className="rounded-2xl calendar-glass-float p-3.5 sm:p-4 space-y-3 animate-scale-in"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-display font-bold text-ink">
            {isEditing ? 'แก้ไขโน้ตในขั้นตอนนี้' : 'เพิ่มโน้ตในขั้นตอนนี้'}
          </span>
          <button
            type="button"
            onClick={() => setNoteComposer(null)}
            className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
            aria-label="ปิด"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <input
          type="text"
          value={noteTitle}
          onChange={(e) => setNoteTitle(e.target.value)}
          placeholder="ชื่อโน้ต..."
          autoFocus
          disabled={noteSaving}
          className="w-full bg-transparent text-base font-display font-semibold text-ink placeholder:text-muted/60 pb-1.5 border-b border-line/80 focus:border-ink focus:outline-none transition-colors"
        />

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <div className="min-w-0 sm:w-44">
            <DatePicker
              value={noteDate}
              onChange={setNoteDate}
              placeholder="เลือกวันที่"
              ariaLabel="วันที่ของโน้ต"
              variant="subtle"
              size="sm"
            />
          </div>
          <div className="min-w-0 sm:w-32">
            <TimePicker
              value={noteTime}
              onChange={setNoteTime}
              placeholder="เลือกเวลา"
              ariaLabel="เวลาของโน้ต"
              variant="subtle"
              size="sm"
            />
          </div>
        </div>

        <textarea
          value={noteContent}
          onChange={(e) => setNoteContent(e.target.value)}
          placeholder="รายละเอียดหรือบันทึกเพิ่มเติม..."
          rows={3}
          disabled={noteSaving}
          className="w-full rounded-xl px-3 py-2 bg-elevated/45 dark:bg-white/[0.03] border border-line/65 text-xs sm:text-sm text-ink placeholder:text-muted/65 focus:outline-none focus:border-ink/40 resize-none leading-relaxed"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60">
          <div className="flex items-center gap-1.5 flex-wrap">
            {POST_COLORS.slice(0, 8).map((c) => {
              const selected = noteColor === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setNoteColor(c.id)}
                  title={c.name}
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                    selected ? 'ring-2 ring-ink ring-offset-1 ring-offset-surface scale-105' : 'opacity-80'
                  }`}
                  style={{
                    background: `linear-gradient(180deg, ${c.swatchTop}, ${c.swatchBottom})`,
                  }}
                >
                  {selected && <Check className="w-2.5 h-2.5 text-white drop-shadow" />}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setNoteComposer(null)}
              disabled={noteSaving}
            >
              ยกเลิก
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={noteSaving}
              disabled={!noteTitle.trim() && !noteContent.trim()}
            >
              {isEditing ? 'อัปเดตโน้ต' : 'บันทึกโน้ต'}
            </Button>
          </div>
        </div>
      </form>
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      {/* Roadmap Progress Header Bar — Translucent Frosted Glass (Mobile-First Stacked, Desktop Inline) */}
      <div className="rounded-2xl timeline-bar-glass px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div
            style={
              boardTheme.hasTint
                ? {
                    backgroundColor: boardTheme.selectedBg,
                    borderColor: boardTheme.selectedRing,
                  }
                : undefined
            }
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 transition-colors ${
              boardTheme.hasTint
                ? ''
                : 'bg-white/60 dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10]'
            }`}
          >
            <Milestone
              className="w-[18px] h-[18px] transition-colors"
              style={{ color: boardTheme.iconAccent }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
              <h2 className="text-[15px] sm:text-base font-display font-extrabold text-ink leading-snug">
                เส้นทางขั้นตอนโปรเจกต์
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.09] text-[11px] font-medium text-muted whitespace-nowrap shrink-0">
                {sortedMilestones.length} ป้าย · {posts.length} โน้ต
              </span>
            </div>

            {sortedMilestones.length > 0 && (
              <div className="flex items-center gap-2.5 mt-2 sm:mt-1.5">
                <div className="flex-1 sm:flex-none sm:w-40 h-1.5 rounded-full bg-elevated overflow-hidden border border-line/50">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: boardTheme.todayBg,
                    }}
                  />
                </div>
                <span className="text-[11px] font-mono text-muted whitespace-nowrap shrink-0">
                  เสร็จสิ้น {doneCount}/{sortedMilestones.length} ({progressPct}%)
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          {searchQuery.trim() && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-elevated border border-line/70 text-[11px] font-medium text-ink whitespace-nowrap">
              ค้นหา: "{searchQuery.trim()}" ({posts.length})
            </span>
          )}
          {canManageMilestones && (
            <Button
              type="button"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
              onClick={openNewMilestone}
              className="w-full sm:w-auto justify-center"
            >
              เพิ่มป้ายขั้นตอน
            </Button>
          )}
        </div>
      </div>

      {/* Empty Roadmap Prompt when no milestones exist yet */}
      {sortedMilestones.length === 0 ? (
        <div className="rounded-3xl timeline-bar-glass p-8 sm:p-12 text-center space-y-4">
          <div
            style={
              boardTheme.hasTint
                ? {
                    backgroundColor: boardTheme.selectedBg,
                    borderColor: boardTheme.selectedRing,
                  }
                : undefined
            }
            className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center transition-colors ${
              boardTheme.hasTint ? '' : 'bg-elevated/90 border-line/70'
            }`}
          >
            <Milestone
              className="w-7 h-7 transition-colors"
              style={{ color: boardTheme.iconAccent }}
            />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base sm:text-lg font-display font-extrabold text-ink">
              เริ่มต้นวางป้ายขั้นตอนของโปรเจกต์
            </h3>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              สร้างป้ายขั้นตอนพร้อมตั้งชื่อ กำหนดวันเวลา และเพิ่มโน้ตบันทึกในแต่ละระยะ — แยกข้อมูลเป็นระเบียบไม่ปนกับมุมมองอื่น
            </p>
          </div>
          {canManageMilestones && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <Button
                type="button"
                icon={<Plus className="w-4 h-4" />}
                onClick={openNewMilestone}
              >
                สร้างป้ายขั้นตอนแรก
              </Button>
              <Button
                type="button"
                variant="outline"
                icon={
                  <Sparkles
                    className="w-3.5 h-3.5"
                    style={{ color: boardTheme.iconAccent }}
                  />
                }
                onClick={() => void handleCreateStarterPack()}
              >
                ใช้ชุดป้ายตัวอย่าง 3 ระยะ
              </Button>
            </div>
          )}

          {orphanNotes.length > 0 && (
            <div className="pt-6 border-t border-line/60 text-left space-y-3 max-w-2xl mx-auto">
              <p className="text-xs font-semibold text-muted">
                โน้ตที่ยังไม่มีป้ายขั้นตอน ({orphanNotes.length})
              </p>
              {orphanNotes.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  reactions={reactions}
                  currentUserId={currentUserId}
                  canEdit={canEdit}
                  allowComments={allowComments}
                  allowReactions={allowReactions}
                  onEdit={(p) => openInlineNoteForm('__unassigned__', p)}
                  onDelete={onDelete}
                  onColorChange={onColorChange}
                  onToggleReaction={onToggleReaction}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* 2-Column Aligned Signpost Roadmap Rail */
        <div className="flex flex-col">
          {sortedMilestones.map((ms, idx) => {
            const msNotes = notesByMilestone.get(ms.id) || [];
            const status = ms.status || 'upcoming';
            const prevStatus = idx > 0 ? sortedMilestones[idx - 1].status || 'upcoming' : 'upcoming';
            const statusMeta = STATUS_META[status];
            const stepAccent = resolveStepAccent(ms);
            const scheduleText = formatMilestoneSchedule(ms);
            const isDragOver = dragOverMsId === ms.id;
            const isLast = idx === sortedMilestones.length - 1;
            const showLowerRail = !isLast || canManageMilestones;

            return (
              <section
                key={ms.id}
                onDragOver={(e) => {
                  if (!draggingNoteId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverMsId !== ms.id) setDragOverMsId(ms.id);
                }}
                onDragLeave={() => {
                  if (dragOverMsId === ms.id) setDragOverMsId(null);
                }}
                onDrop={(e) => void handleDropOnMilestone(ms.id, e)}
                className="grid grid-cols-[34px_1fr] sm:grid-cols-[54px_1fr]"
              >
                {/* LEFT COLUMN: Step Node + Crisp Vertical Timeline Spine + Horizontal Connector */}
                <div className="relative flex flex-col items-center">
                  {/* Upper Spine Segment connecting seamlessly from previous milestone */}
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 left-1/2 -translate-x-1/2 h-[28px] sm:h-[32px] w-[2px] sm:w-[2.5px] ${
                        prevStatus === 'done'
                          ? 'bg-[#547A58]/75 dark:bg-[#7BB896]/65'
                          : 'bg-neutral-400/75 dark:bg-white/25'
                      }`}
                    />
                  )}

                  {/* Step Circle centered cleanly at Y = 28px (mobile) / 32px (desktop) */}
                  <div className="relative z-10 mt-[14px] flex items-center justify-center">
                    {/* Horizontal Connector Arm into the Signpost Card */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-1/2 top-1/2 -translate-y-1/2 w-[26px] sm:w-[38px] h-[2px] -z-10 ${
                        status === 'done'
                          ? 'bg-[#547A58]/70 dark:bg-[#7BB896]/60'
                          : 'bg-neutral-400/70 dark:bg-white/25'
                      }`}
                    />

                    <Tooltip
                      label={
                        canManageMilestones
                          ? `คลิกเพื่อเปลี่ยนสถานะ (${statusMeta.label})`
                          : statusMeta.label
                      }
                      side="left"
                    >
                      <button
                        type="button"
                        disabled={!canManageMilestones}
                        onClick={() => void handleCycleStatus(ms)}
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-display font-extrabold text-xs sm:text-sm shadow-[0_2px_8px_rgba(0,0,0,0.22)] ring-[2.5px] sm:ring-[3px] ring-white/25 dark:ring-white/15 transition-transform ${
                          canManageMilestones
                            ? 'hover:scale-105 active:scale-95 cursor-pointer'
                            : 'cursor-default'
                        }`}
                        style={{
                          background:
                            status === 'done'
                              ? 'linear-gradient(180deg, #547A58, #3C5C40)'
                              : `linear-gradient(180deg, ${stepAccent.top}, ${stepAccent.bottom})`,
                          color: status === 'done' ? '#FFFFFF' : stepAccent.text,
                        }}
                      >
                        {status === 'done' ? (
                          <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </button>
                    </Tooltip>
                  </div>

                  {/* Lower Spine Segment extending cleanly down to the next step */}
                  {showLowerRail && (
                    <span
                      aria-hidden="true"
                      className={`flex-1 w-[2px] sm:w-[2.5px] ${
                        status === 'done'
                          ? 'bg-[#547A58]/75 dark:bg-[#7BB896]/65'
                          : 'bg-neutral-400/75 dark:bg-white/25'
                      }`}
                    />
                  )}
                </div>

                {/* RIGHT COLUMN: Signpost Banner Card + Inline Note Form + Notes Feed */}
                <div className={`min-w-0 pl-2 sm:pl-3 space-y-2.5 sm:space-y-3 ${showLowerRail ? 'pb-6 sm:pb-7' : 'pb-2'}`}>
                  {/* Signpost Banner Card — Translucent Frosted Glass, Full-Width Stacked on Mobile */}
                  <div
                    className={`relative rounded-2xl timeline-bar-glass overflow-hidden transition-all ${
                      isDragOver
                        ? '!border-ink/50 ring-2 ring-ink/20 scale-[1.004]'
                        : ''
                    }`}
                  >
                    {/* Left Studio Accent Ribbon */}
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-0 bottom-0 w-1 transition-[background] duration-200"
                      style={{
                        background: `linear-gradient(180deg, ${stepAccent.top}, ${stepAccent.bottom})`,
                      }}
                    />

                    <div className="pl-3.5 pr-3 py-3 sm:pl-5 sm:pr-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-1">
                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-2">
                          <h3
                            className={`text-[15px] sm:text-base font-display font-extrabold leading-snug break-words ${
                              status === 'done'
                                ? 'text-ink/75 line-through decoration-muted/60'
                                : 'text-ink'
                            }`}
                          >
                            {ms.title}
                          </h3>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {/* Status Cycle Badge */}
                            <button
                              type="button"
                              disabled={!canManageMilestones}
                              onClick={() => void handleCycleStatus(ms)}
                              style={
                                status === 'active'
                                  ? {
                                      backgroundColor: boardTheme.selectedBg,
                                      color: boardTheme.selectedText,
                                      borderColor: boardTheme.selectedRing,
                                    }
                                  : undefined
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                                status === 'active' ? '' : statusMeta.pillClass
                              } ${
                                canManageMilestones ? 'cursor-pointer' : 'cursor-default'
                              }`}
                              title={canManageMilestones ? 'คลิกเพื่อสลับสถานะขั้นตอน' : undefined}
                            >
                              {status === 'done' ? (
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                              ) : (
                                <span
                                  style={
                                    status === 'active'
                                      ? { backgroundColor: boardTheme.iconAccent }
                                      : undefined
                                  }
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    status === 'active' ? 'animate-pulse' : statusMeta.dotClass
                                  }`}
                                />
                              )}
                              <span>{statusMeta.label}</span>
                            </button>

                            {/* Date & Time Badge */}
                            {scheduleText ? (
                              <button
                                type="button"
                                disabled={!canManageMilestones}
                                onClick={() => openEditMilestone(ms)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] text-[11px] font-medium text-ink/85 hover:bg-black/[0.09] dark:hover:bg-white/[0.11] whitespace-nowrap shrink-0 transition-colors"
                              >
                                <CalendarDays className="w-3 h-3 text-muted shrink-0" />
                                <span>{scheduleText}</span>
                              </button>
                            ) : canManageMilestones ? (
                              <button
                                type="button"
                                onClick={() => openEditMilestone(ms)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-dashed border-line/80 text-[11px] text-muted hover:text-ink hover:border-ink/35 whitespace-nowrap shrink-0 transition-colors"
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>ตั้งวันเวลา</span>
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {ms.description && (
                          <p className="text-xs text-muted leading-relaxed">
                            {ms.description}
                          </p>
                        )}
                      </div>

                      {/* Signpost Action Controls — Clean Footer Row on Mobile, Inline Right on Desktop */}
                      {(canEdit || canManageMilestones) && (
                        <div className="flex items-center justify-between sm:justify-end gap-1.5 pt-2.5 sm:pt-0 border-t border-black/[0.06] dark:border-white/[0.08] sm:border-t-0 shrink-0">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openInlineNoteForm(ms.id)}
                              className="h-8 px-3 sm:px-2.5 rounded-xl bg-white/65 dark:bg-white/[0.07] hover:bg-white/90 dark:hover:bg-white/[0.12] border border-black/[0.10] dark:border-white/[0.13] text-xs font-semibold text-ink inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span>เพิ่มโน้ต</span>
                            </button>
                          ) : (
                            <span />
                          )}

                          {canManageMilestones && (
                            <div className="inline-flex items-center gap-0.5">
                              <Tooltip label="เลื่อนขึ้น" side="top">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => void handleMoveMilestone(ms.id, -1)}
                                  aria-label="เลื่อนป้ายขึ้น"
                                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-30 transition-colors"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip label="เลื่อนลง" side="top">
                                <button
                                  type="button"
                                  disabled={isLast}
                                  onClick={() => void handleMoveMilestone(ms.id, 1)}
                                  aria-label="เลื่อนป้ายลง"
                                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-elevated disabled:opacity-30 transition-colors"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip label="แก้ไขป้ายขั้นตอน" side="top">
                                <button
                                  type="button"
                                  onClick={() => openEditMilestone(ms)}
                                  aria-label="แก้ไขป้ายขั้นตอน"
                                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip label="ลบป้ายขั้นตอน" side="top">
                                <button
                                  type="button"
                                  onClick={() => setDeletingMs(ms)}
                                  aria-label="ลบป้ายขั้นตอน"
                                  className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-muted hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Inline Add / Edit Note Form directly below Signpost */}
                  {renderInlineNoteForm(ms.id)}

                  {/* Vertical Feed of Notes under this Signpost */}
                  {msNotes.length > 0 ? (
                    <div className="space-y-3">
                      {msNotes.map((post) => {
                        const canDrag =
                          canEdit &&
                          canManagePost(post, profile, currentUserId, firebaseUser?.email);
                        return (
                          <div
                            key={post.id}
                            draggable={canDrag}
                            onDragStart={(e) => {
                              if (!canDrag) return;
                              setDraggingNoteId(post.id);
                              e.dataTransfer.setData('text/tackipad-timeline-note', post.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggingNoteId(null);
                              setDragOverMsId(null);
                            }}
                            className={draggingNoteId === post.id ? 'opacity-45' : ''}
                          >
                            <PostCard
                              post={post}
                              reactions={reactions}
                              currentUserId={currentUserId}
                              canEdit={canEdit}
                              allowComments={allowComments}
                              allowReactions={allowReactions}
                              onEdit={(p) => openInlineNoteForm(ms.id, p)}
                              onDelete={onDelete}
                              onColorChange={onColorChange}
                              onToggleReaction={onToggleReaction}
                              onOpenDetail={onOpenDetail}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    noteComposer?.milestoneId !== ms.id && (
                      <div>
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => openInlineNoteForm(ms.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/55 dark:bg-[#161616]/50 backdrop-blur-md border border-dashed border-black/15 dark:border-white/15 text-xs text-muted hover:text-ink hover:border-ink/35 hover:bg-white/80 dark:hover:bg-[#1e1e1e]/70 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>เพิ่มโน้ตแรกในขั้นตอนนี้</span>
                          </button>
                        ) : (
                          <p className="text-xs text-muted/70 px-1">ยังไม่มีโน้ตในขั้นตอนนี้</p>
                        )}
                      </div>
                    )
                  )}
                </div>
              </section>
            );
          })}

          {/* Terminal "+ เพิ่มป้ายขั้นตอนถัดไป" Row cleanly aligned to the same Spine */}
          {canManageMilestones && (
            <div className="grid grid-cols-[34px_1fr] sm:grid-cols-[54px_1fr] items-center">
              <div className="relative flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className="w-[2px] sm:w-[2.5px] h-3 bg-neutral-400/75 dark:bg-white/25"
                />
                <span
                  aria-hidden="true"
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-surface/90 dark:bg-[#1C1C20] border-2 border-dashed border-neutral-400/80 dark:border-white/30 flex items-center justify-center text-muted"
                >
                  <Circle className="w-2 h-2 sm:w-2.5 sm:h-2.5" />
                </span>
              </div>
              <div className="pl-2 sm:pl-3 pt-2">
                <button
                  type="button"
                  onClick={openNewMilestone}
                  className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-2xl border border-dashed border-black/15 dark:border-white/20 bg-white/55 dark:bg-[#161616]/55 backdrop-blur-md hover:bg-white/80 dark:hover:bg-[#1e1e1e]/75 text-xs font-display font-bold text-muted hover:text-ink hover:border-ink/35 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>เพิ่มป้ายขั้นตอนถัดไป</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Signpost Milestone Modal (100% matched to TackiPad's CreateBoardModal & Settings design system) */}
      <Modal
        isOpen={msModalOpen}
        onClose={() => !msSaving && setMsModalOpen(false)}
        title={editingMs ? 'แก้ไขป้ายขั้นตอน' : 'เพิ่มป้ายขั้นตอนใหม่'}
        subtitle="กำหนดชื่อป้าย ช่วงวันเวลา และสถานะของขั้นตอนนี้บนเส้นทางโปรเจกต์"
        size="md"
      >
        <form onSubmit={handleSaveMilestoneForm} className="space-y-5">
          {/* Signpost Title */}
          <Input
            label="ชื่อป้ายขั้นตอน"
            value={msTitle}
            onChange={(e) => setMsTitle(e.target.value)}
            placeholder="เช่น ระยะที่ 1 — ออกแบบโครงสร้างระบบ"
            autoFocus
            required
            disabled={msSaving}
          />

          {/* Date Range + Optional Time */}
          <div>
            <label className="block text-sm font-medium text-ink mb-2">
              วันและเวลาของป้าย (ไม่บังคับ)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <span className="block text-xs text-muted mb-1">วันเริ่มต้น</span>
                <DatePicker
                  value={msDate}
                  onChange={(val) => {
                    setMsDate(val);
                    if (msEndDate && val && msEndDate < val) setMsEndDate(val);
                  }}
                  placeholder="เลือกวันเริ่มต้น"
                  ariaLabel="วันเริ่มต้น"
                  variant="field"
                />
              </div>
              <div>
                <span className="block text-xs text-muted mb-1">วันสิ้นสุด</span>
                <DatePicker
                  value={msEndDate}
                  min={msDate || undefined}
                  onChange={setMsEndDate}
                  placeholder="เลือกวันสิ้นสุด"
                  ariaLabel="วันสิ้นสุด"
                  variant="field"
                />
              </div>
              <div>
                <span className="block text-xs text-muted mb-1">เวลา</span>
                <TimePicker
                  value={msTime}
                  onChange={setMsTime}
                  placeholder="เลือกเวลา"
                  ariaLabel="เวลาของป้าย"
                  variant="field"
                />
              </div>
            </div>
          </div>

          {/* Status Selector (TackiPad option-3d / option-3d-active cards) */}
          <div>
            <label className="block text-sm font-medium text-ink mb-2">
              สถานะขั้นตอน
            </label>
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {(
                [
                  { id: 'upcoming', desc: 'ยังไม่เริ่ม' },
                  { id: 'active', desc: 'กำลังดำเนินการ' },
                  { id: 'done', desc: 'เรียบร้อยแล้ว' },
                ] as const
              ).map(({ id: st, desc }) => {
                const selected = msStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setMsStatus(st)}
                    className={`p-2.5 sm:p-3 rounded-2xl text-left transition-all ${
                      selected ? 'option-3d-active' : 'option-3d'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span
                        style={
                          st === 'active'
                            ? { backgroundColor: boardTheme.iconAccent }
                            : undefined
                        }
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          st === 'active' ? 'animate-pulse' : STATUS_META[st].dotClass
                        }`}
                      />
                      <p className="text-xs font-semibold text-ink truncate">
                        {STATUS_META[st].label}
                      </p>
                    </div>
                    <p className="text-[11px] text-muted truncate">{desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Swatches inside subtle TackiPad recessed tray */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-sm font-medium text-ink">
                สีป้ายขั้นตอน
              </label>
              <span className="text-xs text-muted truncate">
                {msColor === 'board'
                  ? 'ตามสีกระดาน (อัตโนมัติ)'
                  : POST_COLORS.find((c) => c.id === msColor)?.name || 'กำหนดเอง'}
              </span>
            </div>
            <div className="rounded-2xl field-3d p-2.5 flex items-center gap-1.5 flex-wrap">
              {/* Auto Board Theme Color Swatch */}
              <Tooltip label="ตามสีกระดาน (อัตโนมัติ)" side="top">
                <button
                  type="button"
                  onClick={() => setMsColor('board')}
                  aria-label="ตามสีกระดาน (อัตโนมัติ)"
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                    msColor === 'board'
                      ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface scale-105'
                      : ''
                  }`}
                  style={{
                    background: `linear-gradient(180deg, ${boardTheme.iconBarTop}, ${boardTheme.iconBarBottom})`,
                    color: boardTheme.iconBarText,
                  }}
                >
                  {msColor === 'board' ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  ) : (
                    <Sparkles className="w-3 h-3 opacity-85" />
                  )}
                </button>
              </Tooltip>

              <span
                aria-hidden="true"
                className="w-px h-5 bg-line/80 mx-0.5 shrink-0"
              />

              {POST_COLORS.map((c) => {
                const selected = msColor === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMsColor(c.id)}
                    title={c.name}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                      selected ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface scale-105' : ''
                    }`}
                    style={{
                      background: `linear-gradient(180deg, ${c.swatchTop}, ${c.swatchBottom})`,
                    }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Description */}
          <Textarea
            label="คำอธิบายสั้นๆ (ไม่บังคับ)"
            value={msDesc}
            onChange={(e) => setMsDesc(e.target.value)}
            placeholder="สรุปเป้าหมายหรือรายละเอียดของขั้นตอนนี้..."
            rows={2}
            className="resize-none"
          />

          {/* Standard TackiPad Modal Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line/60">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMsModalOpen(false)}
              disabled={msSaving}
            >
              ยกเลิก
            </Button>
            <Button
              type="submit"
              loading={msSaving}
              disabled={!msTitle.trim()}
            >
              {editingMs ? 'บันทึกการแก้ไข' : 'สร้างป้ายขั้นตอน'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Milestone Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deletingMs)}
        onClose={() => setDeletingMs(null)}
        onConfirm={handleConfirmDeleteMilestone}
        loading={deletingMsBusy}
        title={`ยืนยันการลบป้าย "${deletingMs?.title || ''}" หรือไม่?`}
        message="โน้ตที่อยู่ในป้ายนี้จะไม่ถูกลบ และจะย้ายไปอยู่ภายใต้ป้ายแรกที่เหลือโดยอัตโนมัติ"
        confirmLabel="ลบป้ายขั้นตอน"
      />
    </div>
  );
};
