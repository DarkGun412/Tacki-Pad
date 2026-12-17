import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardPaste,
  Code2,
  Columns3,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Minus,
  Paperclip,
  Send,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { PostType } from '../../types';
import { CODE_LANGUAGES, POST_COLORS, POST_TYPES } from '../../config/constants';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { DatePicker, TimePicker } from '../ui/DatePicker';
import { Tooltip } from '../ui/Tooltip';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { createPost, updatePost, uploadPostMedia } from '../../services/postService';
import { isCloudinaryEnabled, isUploadedMediaUrl } from '../../services/cloudinaryService';
import {
  hasRichFormatting,
  sanitizeRichHtml,
} from '../../utils/richText';
import {
  DEFAULT_RICH_TOOLBAR_STATE,
  RichTextEditor,
  RichTextEditorHandle,
  RichTextToolbar,
  RichTextToolbarState,
} from './RichTextEditor';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useAnimatedPresence, useRetainedValue } from '../../hooks/useAnimatedPresence';
import {
  CalendarDraftPrefill,
  PostDraft,
  createDraftFromPost,
  createEmptyDraft,
} from '../../utils/postDrafts';

export type { CalendarDraftPrefill, PostDraft };
export { createDraftFromPost, createEmptyDraft };

interface CreatePostModalProps {
  boardId: string;
  columns?: string[];
  showDatePicker?: boolean;
  drafts: PostDraft[];
  activeDraftId: string | null;
  onUpdateDraft: (draftId: string, patch: Partial<PostDraft>) => void;
  onActivateDraft: (draftId: string) => void;
  onMinimizeActive: () => void;
  onCloseDraft: (draftId: string) => void;
  onCloseAllDrafts: () => void;
  /** Safe offsets so docked drafts & stack pill never collide with left/right/bottom BoardToolbar or shifted "+ โพสต์" FAB */
  dockRightOffset?: number;
  dockBottomOffset?: number;
  dockLeftOffset?: number;
}

const TYPE_ICONS: Record<PostType, React.ReactNode> = {
  text: <FileText className="w-4 h-4" />,
  note: <StickyNote className="w-4 h-4" />,
  code: <Code2 className="w-4 h-4" />,
  image: <ImageIcon className="w-4 h-4" />,
  video: <Video className="w-4 h-4" />,
  link: <Link2 className="w-4 h-4" />,
  file: <Paperclip className="w-4 h-4" />,
};

/** Subtle, desaturated architectural studio accents for each post type (never garish, clean in Light & Dark) */
const TYPE_ACCENTS: Record<
  PostType,
  { icon: string; stripBg: string; pillBg: string }
> = {
  file: {
    icon: 'text-[#4F6D8A] dark:text-[#8DAAC7]',
    stripBg:
      'bg-[#4F6D8A]/[0.05] hover:bg-[#4F6D8A]/[0.11] dark:bg-[#8DAAC7]/[0.06] dark:hover:bg-[#8DAAC7]/[0.13]',
    pillBg: 'bg-[#4F6D8A]/10 dark:bg-[#8DAAC7]/15',
  },
  image: {
    icon: 'text-[#3F786E] dark:text-[#7BB5AB]',
    stripBg:
      'bg-[#3F786E]/[0.05] hover:bg-[#3F786E]/[0.11] dark:bg-[#7BB5AB]/[0.06] dark:hover:bg-[#7BB5AB]/[0.13]',
    pillBg: 'bg-[#3F786E]/10 dark:bg-[#7BB5AB]/15',
  },
  code: {
    icon: 'text-[#6A6296] dark:text-[#A8A0D4]',
    stripBg:
      'bg-[#6A6296]/[0.05] hover:bg-[#6A6296]/[0.11] dark:bg-[#A8A0D4]/[0.06] dark:hover:bg-[#A8A0D4]/[0.13]',
    pillBg: 'bg-[#6A6296]/10 dark:bg-[#A8A0D4]/15',
  },
  link: {
    icon: 'text-[#9B7538] dark:text-[#CFA96D]',
    stripBg:
      'bg-[#9B7538]/[0.05] hover:bg-[#9B7538]/[0.11] dark:bg-[#CFA96D]/[0.06] dark:hover:bg-[#CFA96D]/[0.13]',
    pillBg: 'bg-[#9B7538]/10 dark:bg-[#CFA96D]/15',
  },
  video: {
    icon: 'text-[#995C61] dark:text-[#CF9398]',
    stripBg:
      'bg-[#995C61]/[0.05] hover:bg-[#995C61]/[0.11] dark:bg-[#CF9398]/[0.06] dark:hover:bg-[#CF9398]/[0.13]',
    pillBg: 'bg-[#995C61]/10 dark:bg-[#CF9398]/15',
  },
  note: {
    icon: 'text-[#557557] dark:text-[#8FB291]',
    stripBg:
      'bg-[#557557]/[0.05] hover:bg-[#557557]/[0.11] dark:bg-[#8FB291]/[0.06] dark:hover:bg-[#8FB291]/[0.13]',
    pillBg: 'bg-[#557557]/10 dark:bg-[#8FB291]/15',
  },
  text: {
    icon: 'text-[#5A5A5A] dark:text-[#B4B4B4]',
    stripBg:
      'bg-neutral-500/[0.04] hover:bg-neutral-500/[0.09] dark:bg-neutral-400/[0.05] dark:hover:bg-neutral-400/[0.11]',
    pillBg: 'bg-neutral-500/10 dark:bg-neutral-400/15',
  },
};

const StackedDraftsIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 5.2C3.67 5.2 3 5.87 3 6.7V13.3C3 14.13 3.67 14.8 4.5 14.8"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      opacity="0.5"
    />
    <path
      d="M7.5 4.4C6.67 4.4 6 5.07 6 5.9V14.1C6 14.93 6.67 15.6 7.5 15.6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      opacity="0.78"
    />
    <rect
      x="9"
      y="3.6"
      width="8"
      height="12.8"
      rx="2.2"
      fill="currentColor"
    />
  </svg>
);

interface DraftComposerCardProps {
  draft: PostDraft;
  index: number;
  boardId: string;
  columns: string[];
  showDatePicker: boolean;
  isActive: boolean;
  isExiting: boolean;
  exitDelayMs: number;
  isMobile: boolean;
  slotRight: number;
  dockBottomOffset: number;
  activeWidth: number;
  tabWidth: number;
  onUpdateDraft: (draftId: string, patch: Partial<PostDraft>) => void;
  onActivateDraft: (draftId: string) => void;
  onMinimizeActive: () => void;
  onCloseDraft: (draftId: string) => void;
  onRequestDelete: (draft: PostDraft, label: string) => void;
}

const DraftComposerCard: React.FC<DraftComposerCardProps> = ({
  draft,
  index,
  boardId,
  columns,
  showDatePicker,
  isActive,
  isExiting,
  exitDelayMs,
  isMobile,
  slotRight,
  dockBottomOffset,
  activeWidth,
  tabWidth,
  onUpdateDraft,
  onActivateDraft,
  onMinimizeActive,
  onCloseDraft,
  onRequestDelete,
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const codeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const colorMenuRef = useRef<HTMLDivElement>(null);
  const colMenuRef = useRef<HTMLDivElement>(null);
  const dateMenuRef = useRef<HTMLDivElement>(null);
  const richEditorRef = useRef<RichTextEditorHandle>(null);
  const dragDepthRef = useRef(0);

  // Double-rAF entrance so newly added drafts smoothly stretch upward from the bottom edge
  const [entered, setEntered] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [richToolbar, setRichToolbar] = useState<RichTextToolbarState>(
    DEFAULT_RICH_TOOLBAR_STATE
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const isFloating = isActive && !isMobile && draft.viewMode === 'floating';

  useEffect(() => {
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  // Reset popovers when collapsing, and gently focus title WITHOUT scrolling the viewport when expanding
  useEffect(() => {
    if (!isActive) {
      setColorMenuOpen(false);
      setColMenuOpen(false);
      setDateMenuOpen(false);
      setModeMenuOpen(false);
      dragDepthRef.current = 0;
      setIsDraggingFile(false);
      return;
    }
    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus({ preventScroll: true });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [isActive]);

  // Close popovers on outside click / Escape for active draft
  useEffect(() => {
    if (!isActive) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (colorMenuOpen && !colorMenuRef.current?.contains(target)) {
        setColorMenuOpen(false);
      }
      if (colMenuOpen && !colMenuRef.current?.contains(target)) {
        setColMenuOpen(false);
      }
      if (
        dateMenuOpen &&
        !dateMenuRef.current?.contains(target) &&
        !(target as HTMLElement)?.closest?.('[data-datepicker-popover="true"]')
      ) {
        setDateMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        document.querySelector('[role="listbox"]') ||
        document.querySelector('[data-modal-dialog="true"]')
      ) {
        return;
      }
      if (colorMenuOpen || colMenuOpen || dateMenuOpen || modeMenuOpen) {
        setColorMenuOpen(false);
        setColMenuOpen(false);
        setDateMenuOpen(false);
        setModeMenuOpen(false);
        return;
      }
      if (isMobile) {
        onRequestDelete(draft, draft.title.trim() || 'โพสต์ใหม่');
        return;
      }
      if (draft.viewMode === 'floating') {
        onUpdateDraft(draft.id, { viewMode: 'docked' });
        return;
      }
      onMinimizeActive();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [
    isActive,
    isMobile,
    draft,
    colorMenuOpen,
    colMenuOpen,
    dateMenuOpen,
    modeMenuOpen,
    onUpdateDraft,
    onMinimizeActive,
    onRequestDelete,
  ]);

  const patchDraft = (patch: Partial<PostDraft>) => {
    onUpdateDraft(draft.id, patch);
  };

  const uploadSingleFile = async (file: File, targetType?: PostType) => {
    if (uploading) return;
    const nextType: PostType =
      targetType ||
      (file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
        ? 'video'
        : 'file');
    patchDraft({ type: nextType });

    setUploading(true);
    try {
      const uploaded = await uploadPostMedia(boardId, file);
      patchDraft({
        type: nextType,
        mediaUrl: uploaded.url,
        mediaName: uploaded.name,
        mediaSize: uploaded.size,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'อัปโหลดไฟล์ไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'ตรวจสอบสิทธิ์การจัดเก็บไฟล์',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    targetType?: PostType
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadSingleFile(file, targetType);
  };

  const hasDraggedFiles = (dt: DataTransfer | null): boolean =>
    Boolean(dt && Array.from(dt.types || []).includes('Files'));

  const handleComposerDragEnter = (e: React.DragEvent<HTMLFormElement>) => {
    if (!isActive || uploading || !hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleComposerDragOver = (e: React.DragEvent<HTMLFormElement>) => {
    if (!isActive || uploading || !hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleComposerDragLeave = (e: React.DragEvent<HTMLFormElement>) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleComposerDrop = (e: React.DragEvent<HTMLFormElement>) => {
    const hasFiles = hasDraggedFiles(e.dataTransfer);
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    if (!hasFiles) return;
    e.preventDefault();
    e.stopPropagation();
    if (!isActive || uploading) return;

    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;
    if (files.length > 1) {
      showToast({
        type: 'info',
        title: 'กำลังอัปโหลดไฟล์แรก',
        description: '1 โพสต์รองรับการแนบไฟล์ได้ 1 ไฟล์',
      });
    }
    void uploadSingleFile(files[0]);
  };

  const handleComposerPaste = (e: React.ClipboardEvent<HTMLFormElement>) => {
    if (!isActive || uploading) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file') {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          void uploadSingleFile(file);
          return;
        }
      }
    }
  };

  // Reset drag highlight if drag is cancelled outside the window
  useEffect(() => {
    if (!isDraggingFile) return;
    const reset = () => {
      dragDepthRef.current = 0;
      setIsDraggingFile(false);
    };
    window.addEventListener('dragend', reset);
    window.addEventListener('drop', reset);
    return () => {
      window.removeEventListener('dragend', reset);
      window.removeEventListener('drop', reset);
    };
  }, [isDraggingFile]);

  const handlePasteCode = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      patchDraft({ codeContent: text });
      codeTextareaRef.current?.focus({ preventScroll: true });
    } catch {
      codeTextareaRef.current?.focus({ preventScroll: true });
    }
  };

  const handleCodeKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const codeContent = draft.codeContent;

    if (e.shiftKey) {
      const lineStart = codeContent.lastIndexOf('\n', start - 1) + 1;
      const prefix = codeContent.slice(lineStart, lineStart + 2);
      const removeCount =
        prefix === '  ' ? 2 : prefix.startsWith(' ') || prefix.startsWith('\t') ? 1 : 0;
      if (removeCount === 0) return;
      const next = codeContent.slice(0, lineStart) + codeContent.slice(lineStart + removeCount);
      patchDraft({ codeContent: next });
      requestAnimationFrame(() => {
        el.selectionStart = Math.max(lineStart, start - removeCount);
        el.selectionEnd = Math.max(lineStart, end - removeCount);
      });
    } else {
      const next = codeContent.slice(0, start) + '  ' + codeContent.slice(end);
      patchDraft({ codeContent: next });
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const clearAttachment = () => {
    patchDraft({
      type: 'text',
      mediaUrl: '',
      mediaName: '',
      mediaSize: 0,
      linkUrl: '',
      codeContent: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const cleanCode = draft.codeContent.replace(/\s+$/, '');
    if (
      !draft.title.trim() &&
      !draft.content.trim() &&
      !cleanCode &&
      !draft.mediaUrl.trim() &&
      !draft.linkUrl.trim()
    ) {
      showToast({ type: 'warning', title: 'กรุณาเพิ่มเนื้อหาหรือโค้ดในโพสต์ก่อนเผยแพร่' });
      return;
    }

    if (draft.type === 'code' && !cleanCode) {
      showToast({ type: 'warning', title: 'กรุณาวางหรือพิมพ์โค้ดที่ต้องการแชร์' });
      codeTextareaRef.current?.focus({ preventScroll: true });
      return;
    }

    setSaving(true);
    try {
      const rawMedia = draft.mediaUrl.trim();
      const cleanMediaUrl =
        rawMedia &&
        !rawMedia.startsWith('data:') &&
        !rawMedia.startsWith('blob:') &&
        !/^https?:\/\//i.test(rawMedia)
          ? `https://${rawMedia}`
          : rawMedia;

      const cleanRichHtml = hasRichFormatting(draft.contentHtml)
        ? sanitizeRichHtml(draft.contentHtml)
        : '';

      const payload = {
        type: draft.type,
        title: draft.title,
        content: draft.content,
        contentHtml: cleanRichHtml,
        codeContent: draft.type === 'code' ? cleanCode : '',
        codeLanguage: draft.type === 'code' ? draft.codeLanguage || 'typescript' : '',
        color: draft.color,
        mediaUrl: cleanMediaUrl,
        mediaName: draft.mediaName,
        mediaSize: draft.mediaSize,
        linkUrl: draft.linkUrl,
        columnName: draft.columnName,
        scheduledDate: draft.scheduledDate,
        scheduledEndDate: draft.scheduledEndDate,
        scheduledTime: draft.scheduledTime,
        scheduledEndTime: draft.scheduledEndTime,
        location: draft.location,
      };

      if (draft.editingPost) {
        await updatePost(draft.editingPost.id, payload);
        showToast({ type: 'success', title: 'อัปเดตโพสต์เรียบร้อยแล้ว!' });
      } else {
        await createPost({ boardId, ...payload }, profile);
        showToast({
          type: 'success',
          title:
            draft.type === 'code'
              ? 'เพิ่มโค้ดลงกระดานแล้ว!'
              : 'เพิ่มโพสต์ลงกระดานแล้ว!',
        });
      }
      onCloseDraft(draft.id);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถบันทึกโพสต์ได้',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setSaving(false);
    }
  };

  const activeColor = POST_COLORS.find((c) => c.id === draft.color) || POST_COLORS[0];
  const tabLabel =
    draft.title.trim() ||
    (draft.editingPost
      ? `แก้ไข: ${draft.editingPost.title || 'โพสต์'}`
      : `ฉบับร่าง ${draft.draftNumber ?? index + 1}`);

  const hasAttachmentEditor =
    draft.type === 'code' ||
    draft.type === 'image' ||
    draft.type === 'video' ||
    draft.type === 'link' ||
    draft.type === 'file';

  const cleanCode = draft.codeContent.replace(/\s+$/, '');
  const canPublish =
    !saving &&
    !uploading &&
    Boolean(
      draft.title.trim() ||
        draft.content.trim() ||
        cleanCode ||
        draft.mediaUrl.trim() ||
        draft.linkUrl.trim()
    );
  const codeLineCount = draft.codeContent
    ? draft.codeContent.replace(/\r\n/g, '\n').split('\n').length
    : 0;

  // Compute continuous fixed geometry using calc(0% + Xpx) <-> calc(50% + 0px) so BOTH
  // Minimized <-> Docked AND Docked <-> Floating morph smoothly on one single DOM element!
  const hasBottomDock = !isMobile && dockBottomOffset > 0;
  const dockBottomPx = hasBottomDock ? dockBottomOffset : 0;

  const baseStyle: React.CSSProperties = !entered
    ? isMobile
      ? {
          right: 'calc(0% + 0px)',
          bottom: 'calc(0% + 0px)',
          width: '100vw',
          height: 'min(540px, calc(100dvh - 48px))',
          borderRadius: '24px 24px 0 0',
          transform: 'translate3d(0, 48px, 0)',
          opacity: 0,
          zIndex: 65,
        }
      : {
          right: `calc(0% + ${slotRight}px)`,
          bottom: `calc(0% + ${dockBottomPx}px)`,
          width: `${tabWidth}px`,
          height: '44px',
          borderRadius: '16px 16px 0 0',
          transform: hasBottomDock ? 'translate3d(0, 24px, 0)' : 'translate3d(0, 14px, 0)',
          clipPath: hasBottomDock ? 'inset(0px 0px 25px 0px)' : undefined,
          opacity: 0,
          zIndex: isActive ? 48 : 40 + index,
        }
    : isFloating
    ? {
        right: 'calc(50% + 0px)',
        bottom: 'calc(50% + 0px)',
        width: 'min(672px, calc(100vw - 48px))',
        height: 'min(640px, calc(100vh - 80px))',
        borderRadius: '28px',
        transform: 'translate3d(50%, 50%, 0)',
        opacity: 1,
        zIndex: 62,
      }
    : isActive
    ? isMobile
      ? {
          right: 'calc(0% + 0px)',
          bottom: 'calc(0% + 0px)',
          width: '100vw',
          height: 'min(540px, calc(100dvh - 48px))',
          borderRadius: '24px 24px 0 0',
          transform: 'translate3d(0, 0, 0)',
          opacity: 1,
          zIndex: 65,
        }
      : {
          right: `calc(0% + ${slotRight}px)`,
          bottom: `calc(0% + ${dockBottomPx}px)`,
          width: `${activeWidth}px`,
          height: hasBottomDock
            ? `min(${activeWidth <= 364 ? 468 : 532}px, calc(100vh - ${36 + dockBottomPx}px))`
            : `min(${activeWidth <= 364 ? 468 : 532}px, calc(100vh - 96px))`,
          borderRadius: '26px 26px 0 0',
          transform: 'translate3d(0, 0, 0)',
          clipPath: hasBottomDock ? 'inset(0px 0px 0px 0px)' : undefined,
          opacity: 1,
          zIndex: 48,
        }
    : {
        right: `calc(0% + ${slotRight}px)`,
        bottom: `calc(0% + ${dockBottomPx}px)`,
        width: `${tabWidth}px`,
        height: '44px',
        borderRadius: '16px 16px 0 0',
        transform: 'translate3d(0, 0, 0)',
        clipPath: hasBottomDock ? 'inset(0px 0px 0px 0px)' : undefined,
        opacity: 1,
        zIndex: 40 + index,
      };

  // Smooth shrink + sink-down + fade-out exit animation when deleting a draft.
  // When docked above a bottom toolbar, synchronize clip-path with translateY (and tuck zIndex below z-30)
  // so the closing composer retracts cleanly into the toolbar's top edge with 0px overlap.
  const cardStyle: React.CSSProperties = isExiting
    ? {
        ...baseStyle,
        transformOrigin: isFloating ? 'center center' : 'bottom center',
        transform: isFloating
          ? 'translate3d(50%, calc(50% + 12px), 0) scale(0.92)'
          : hasBottomDock
          ? isActive
            ? 'translate3d(0, 68px, 0)'
            : 'translate3d(0, 44px, 0)'
          : isActive
          ? 'translate3d(0, 68px, 0) scale(0.93)'
          : 'translate3d(0, 48px, 0) scale(0.92)',
        clipPath:
          hasBottomDock && !isFloating
            ? isActive
              ? 'inset(0px 0px 69px 0px)'
              : 'inset(0px 0px 45px 0px)'
            : undefined,
        opacity: 0,
        transitionDelay: exitDelayMs > 0 ? `${exitDelayMs}ms` : undefined,
        zIndex: hasBottomDock && !isFloating ? 25 : 35,
      }
    : {
        ...baseStyle,
        transformOrigin: isFloating ? 'center center' : 'bottom center',
      };

  return (
    <div
      style={cardStyle}
      data-draft-id={draft.id}
      data-draft-state={
        isExiting ? 'exiting' : isFloating ? 'floating' : isActive ? 'docked' : 'minimized'
      }
      className={`fixed overflow-hidden ${
        isExiting ? 'draft-window-exiting' : 'draft-window-morph'
      } ${
        isActive
          ? `surface-3d ${
              hasBottomDock && !isFloating
                ? '!shadow-none border border-b-0 border-black/[0.08] dark:border-white/[0.09]'
                : isFloating
                ? ''
                : 'border-b-0'
            }`
          : `draft-tab-3d ${
              hasBottomDock
                ? '!shadow-none border border-b-0 border-black/[0.08] dark:border-white/[0.09]'
                : ''
            }`
      }`}
    >
      {/* Compact Flush-Bottom Tab Overlay (smoothly revealed when collapsed to 44px) */}
      <div
        aria-hidden={isActive}
        className={`absolute inset-x-0 top-0 h-[44px] z-20 pl-3.5 pr-1.5 flex items-center gap-2 transition-opacity ${
          isActive
            ? 'opacity-0 pointer-events-none duration-100'
            : 'opacity-100 pointer-events-auto duration-200 delay-100'
        }`}
      >
        <button
          type="button"
          tabIndex={isActive ? -1 : 0}
          onClick={() => onActivateDraft(draft.id)}
          className="flex items-center gap-2 min-w-0 flex-1 h-full text-left"
          title={`เปิด ${tabLabel}`}
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
            style={{
              background: `linear-gradient(180deg, ${activeColor.swatchTop} 0%, ${activeColor.swatchBottom} 100%)`,
            }}
          />
          <span className="text-[13px] font-semibold leading-normal py-0.5 text-ink truncate">
            {tabLabel}
          </span>
        </button>

        <button
          type="button"
          tabIndex={isActive ? -1 : 0}
          onClick={(e) => {
            e.stopPropagation();
            onRequestDelete(draft, tabLabel);
          }}
          aria-label={`ปิดร่าง ${tabLabel}`}
          className="w-6 h-6 rounded-full text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center justify-center shrink-0 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Full Composer Surface (stretches & collapses smoothly in-place with zero wrapping jitter) */}
      <form
        onSubmit={handleSubmit}
        onDragEnter={handleComposerDragEnter}
        onDragOver={handleComposerDragOver}
        onDragLeave={handleComposerDragLeave}
        onDrop={handleComposerDrop}
        onPaste={handleComposerPaste}
        role={isActive ? 'dialog' : undefined}
        aria-modal={isFloating ? true : undefined}
        aria-hidden={!isActive}
        aria-label={draft.editingPost ? 'แก้ไขโพสต์' : 'เพิ่มโพสต์ลงกระดาน'}
        className={`relative w-full h-full flex flex-col transition-opacity ${
          isMobile ? 'min-w-0' : 'sm:min-w-[340px]'
        } ${
          isActive
            ? 'opacity-100 pointer-events-auto duration-200 delay-75'
            : 'opacity-0 pointer-events-none duration-150'
        }`}
      >
        {/* Drag-and-Drop File Overlay */}
        {isDraggingFile && isActive && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 z-40 rounded-[20px] border-2 border-dashed border-[#5B6799]/50 dark:border-[#96A2D4]/55 bg-[#F7F7F7]/[0.88] dark:bg-[#141414]/[0.86] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] flex flex-col items-center justify-center gap-3 text-center px-6 animate-fade-in"
          >
            <span className="w-14 h-14 rounded-2xl bg-white/90 dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.12] shadow-sm flex items-center justify-center">
              <Upload className="w-6 h-6 text-[#5B6799] dark:text-[#96A2D4]" />
            </span>
            <div className="space-y-1">
              <p className="font-display font-bold text-[15px] text-ink">
                ปล่อยไฟล์ที่นี่เพื่อแนบลงในโพสต์
              </p>
              <p className="text-[11px] text-muted">
                รองรับรูปภาพ วิดีโอ และไฟล์เอกสาร (อัปโหลดอัตโนมัติ)
              </p>
            </div>
          </div>
        )}
        {/* Top Window Controls: ONLY [×] [↖/↘] [—] ...... [เผยแพร่] (no duplicate '+' inside composer) */}
        <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Tooltip label="ปิดและลบร่างนี้" side="bottom" disabled={!isActive}>
              <button
                type="button"
                tabIndex={isActive ? 0 : -1}
                onClick={() => onRequestDelete(draft, tabLabel)}
                aria-label="ปิดหน้าต่างเพิ่มโพสต์"
                className="w-9 h-9 rounded-full btn-3d btn-3d-tint-close flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </Tooltip>

            <Tooltip
              label={isFloating ? 'ย่อมุมขวาล่าง' : 'ขยายเป็นหน้าต่างลอย'}
              side="bottom"
              disabled={!isActive}
            >
              <button
                type="button"
                tabIndex={isActive ? 0 : -1}
                onClick={() =>
                  patchDraft({ viewMode: isFloating ? 'docked' : 'floating' })
                }
                aria-label={isFloating ? 'ย่อมุมขวาล่าง' : 'ขยายเป็นหน้าต่างลอย'}
                className="hidden sm:flex w-9 h-9 rounded-full btn-3d btn-3d-tint-expand items-center justify-center"
              >
                {isFloating ? (
                  <ArrowDownRight className="w-4 h-4" />
                ) : (
                  <ArrowUpLeft className="w-4 h-4" />
                )}
              </button>
            </Tooltip>

            <Tooltip label="พับเก็บเป็นแท็บด้านล่าง" side="bottom" disabled={!isActive}>
              <button
                type="button"
                tabIndex={isActive ? 0 : -1}
                onClick={onMinimizeActive}
                aria-label="พับเก็บเป็นแท็บด้านล่าง"
                className="hidden sm:flex w-9 h-9 rounded-full btn-3d btn-3d-tint-min items-center justify-center"
              >
                <Minus className="w-4 h-4" />
              </button>
            </Tooltip>
          </div>

          <button
            type="submit"
            tabIndex={isActive ? 0 : -1}
            disabled={!canPublish}
            className={`h-9 px-5 rounded-full text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all duration-150 ${
              canPublish
                ? 'btn-3d btn-3d-primary cursor-pointer'
                : 'bg-elevated text-muted/70 border border-line/70 cursor-not-allowed'
            }`}
          >
            {(saving || uploading) && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{draft.editingPost ? 'บันทึก' : 'เผยแพร่'}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-1.5 pb-4 space-y-4">
          {/* Frameless Title Input ("เรื่อง") — extra line-height prevents clipping stacked Thai vowels & tone marks (เช่น ที่, นี้) */}
          <input
            ref={titleInputRef}
            type="text"
            tabIndex={isActive ? 0 : -1}
            value={draft.title}
            onChange={(e) => patchDraft({ title: e.target.value })}
            placeholder="เรื่อง"
            aria-label="หัวข้อโพสต์"
            className="w-full bg-transparent font-display font-bold text-lg sm:text-xl leading-[1.85] sm:leading-[1.9] text-ink placeholder:text-muted/60 focus:outline-none py-1"
          />

          {/* Iconic 6-Strip Media & Tool Dock with Subtle Distinct Muted Colors */}
          {!hasAttachmentEditor && (
            <div className="rounded-2xl border border-line/80 bg-elevated/45 dark:bg-[#1a1a1a]/90 p-2 space-y-2">
              <div className="grid grid-cols-6 rounded-xl border border-dashed border-neutral-400/50 dark:border-neutral-600/70 overflow-hidden divide-x divide-line/60">
                {/* 1. Upload File (Muted Slate-Blue) */}
                <Tooltip label="อัปโหลดไฟล์จากเครื่อง" side="top" className="w-full" disabled={!isActive}>
                  <label
                    className={`relative h-24 sm:h-28 w-full flex flex-col items-center justify-center cursor-pointer transition-colors group ${TYPE_ACCENTS.file.stripBg} ${TYPE_ACCENTS.file.icon}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-8 composer-strip-hatch pointer-events-none" />
                    <Upload className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5" />
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e)}
                      disabled={uploading || !isActive}
                    />
                  </label>
                </Tooltip>

                {/* 2. Image (Muted Sage Teal) */}
                <Tooltip label="เพิ่มรูปภาพ" side="top" className="w-full" disabled={!isActive}>
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => patchDraft({ type: 'image' })}
                    aria-label="เพิ่มรูปภาพ"
                    className={`relative h-24 sm:h-28 w-full flex flex-col items-center justify-center transition-colors group ${TYPE_ACCENTS.image.stripBg} ${TYPE_ACCENTS.image.icon}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-8 composer-strip-hatch pointer-events-none" />
                    <ImageIcon className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5" />
                  </button>
                </Tooltip>

                {/* 3. Video (Muted Dusty Rose) */}
                <Tooltip label="แนบวิดีโอ (YouTube / ลิงก์)" side="top" className="w-full" disabled={!isActive}>
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => patchDraft({ type: 'video' })}
                    aria-label="แนบวิดีโอ"
                    className={`relative h-24 sm:h-28 w-full flex flex-col items-center justify-center transition-colors group ${TYPE_ACCENTS.video.stripBg} ${TYPE_ACCENTS.video.icon}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-8 composer-strip-hatch pointer-events-none" />
                    <Video className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5" />
                  </button>
                </Tooltip>

                {/* 4. File / Document Attachment (Muted Olive) */}
                <Tooltip label="แนบไฟล์ / เอกสาร" side="top" className="w-full" disabled={!isActive}>
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => patchDraft({ type: 'file' })}
                    aria-label="แนบไฟล์หรือเอกสาร"
                    className={`relative h-24 sm:h-28 w-full flex flex-col items-center justify-center transition-colors group ${TYPE_ACCENTS.note.stripBg} ${TYPE_ACCENTS.note.icon}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-8 composer-strip-hatch pointer-events-none" />
                    <Paperclip className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5" />
                  </button>
                </Tooltip>

                {/* 5. Code Snippet (Muted Dusty Indigo) */}
                <Tooltip label="แทรกซอร์สโค้ด" side="top" className="w-full" disabled={!isActive}>
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => patchDraft({ type: 'code' })}
                    aria-label="แทรกซอร์สโค้ด"
                    className={`relative h-24 sm:h-28 w-full flex flex-col items-center justify-center transition-colors group ${TYPE_ACCENTS.code.stripBg} ${TYPE_ACCENTS.code.icon}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-8 composer-strip-hatch pointer-events-none" />
                    <Code2 className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5" />
                  </button>
                </Tooltip>

                {/* 6. Link (Muted Warm Ochre) */}
                <Tooltip label="แนบลิงก์เว็บไซต์" side="top" className="w-full" disabled={!isActive}>
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => patchDraft({ type: 'link' })}
                    aria-label="แนบลิงก์เว็บไซต์"
                    className={`relative h-24 sm:h-28 w-full flex flex-col items-center justify-center transition-colors group ${TYPE_ACCENTS.link.stripBg} ${TYPE_ACCENTS.link.icon}`}
                  >
                    <span className="absolute inset-x-0 top-0 h-8 composer-strip-hatch pointer-events-none" />
                    <Link2 className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5" />
                  </button>
                </Tooltip>
              </div>

              <p className="px-1.5 pb-0.5 text-[11px] text-muted">
                เพิ่ม รูปภาพ, วิดีโอ, ไฟล์, โค้ด, ลิงก์ หรือลากไฟล์มาวางได้เลย
              </p>
            </div>
          )}

          {/* Active Contextual Attachment Panel */}
          {hasAttachmentEditor && (
            <div className="rounded-2xl border border-line/80 bg-elevated/55 dark:bg-[#1a1a1a]/90 p-3.5 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                  <span
                    className={`w-6 h-6 rounded-lg inline-flex items-center justify-center ${TYPE_ACCENTS[draft.type].pillBg} ${TYPE_ACCENTS[draft.type].icon}`}
                  >
                    {TYPE_ICONS[draft.type]}
                  </span>
                  <span>
                    {POST_TYPES.find((p) => p.id === draft.type)?.label || 'แนบสื่อ'}
                  </span>
                </div>
                <button
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  onClick={clearAttachment}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-muted hover:text-ink hover:bg-surface/80 transition-colors"
                >
                  <X className="w-3 h-3" />
                  <span>เปลี่ยนสื่อ</span>
                </button>
              </div>

              {/* Code Editor */}
              {draft.type === 'code' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="w-44">
                      <Select
                        value={draft.codeLanguage}
                        onChange={(val) => patchDraft({ codeLanguage: val })}
                        variant="field"
                        size="sm"
                        ariaLabel="ภาษาโปรแกรม"
                        options={CODE_LANGUAGES.map((lang) => ({
                          value: lang.id,
                          label: lang.label,
                          icon: (
                            <span
                              className="w-2.5 h-2.5 rounded-full inline-block"
                              style={{ backgroundColor: lang.dotColor }}
                            />
                          ),
                        }))}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      {codeLineCount > 0 && (
                        <span className="text-[11px] text-muted tabular-nums">
                          {codeLineCount} บรรทัด
                        </span>
                      )}
                      <button
                        type="button"
                        tabIndex={isActive ? 0 : -1}
                        onClick={handlePasteCode}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl btn-3d btn-3d-light text-[11px] font-medium"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5 text-muted" />
                        <span>วางโค้ด</span>
                      </button>
                    </div>
                  </div>

                  <textarea
                    ref={codeTextareaRef}
                    tabIndex={isActive ? 0 : -1}
                    value={draft.codeContent}
                    onChange={(e) => patchDraft({ codeContent: e.target.value })}
                    onKeyDown={handleCodeKeyDown}
                    rows={isFloating ? 9 : 6}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    placeholder={`// วางหรือพิมพ์โค้ดของคุณที่นี่...\nfunction hello(name: string) {\n  return \`สวัสดี \${name}!\`;\n}`}
                    className="w-full rounded-xl field-3d px-3 py-2.5 font-code text-xs leading-relaxed text-ink placeholder:text-muted/60 focus:outline-none whitespace-pre overflow-x-auto code-scroll resize-y"
                  />
                </div>
              )}

              {/* Image Attachment */}
              {draft.type === 'image' && (
                <div className="space-y-2.5">
                  <Input
                    placeholder="วางลิงก์รูปภาพ (https://...)"
                    leftIcon={<Link2 className="w-4 h-4" />}
                    value={isUploadedMediaUrl(draft.mediaUrl) ? '' : draft.mediaUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      patchDraft({
                        mediaUrl: val,
                        mediaName: val.trim() ? '' : draft.mediaName,
                      });
                    }}
                  />
                  <div className="px-3 py-2.5 rounded-xl border border-dashed border-line bg-surface/60 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {draft.mediaName && isUploadedMediaUrl(draft.mediaUrl) ? (
                        <>
                          <p className="text-[11.5px] font-medium text-ink truncate">
                            แนบแล้ว: {draft.mediaName}
                          </p>
                          <p className="text-[10.5px] text-muted leading-snug">
                            ลากรูปใหม่มาวางเพื่อเปลี่ยนได้
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-[11.5px] font-medium text-ink/90 leading-snug">
                            ลากรูปภาพมาวางที่นี่
                          </p>
                          <p className="text-[10.5px] text-muted leading-snug">
                            หรือเลือกจากเครื่อง · ไม่เกิน 10MB
                          </p>
                        </>
                      )}
                    </div>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-3d btn-3d-light text-[11px] font-medium text-ink shrink-0">
                      {uploading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      {uploading ? 'กำลังอัปโหลด...' : 'เลือกรูป'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'image')}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                  {draft.mediaUrl && (
                    <img
                      src={draft.mediaUrl}
                      alt="Preview"
                      className="w-full max-h-44 object-cover rounded-xl border border-line"
                    />
                  )}
                </div>
              )}

              {/* Video Attachment */}
              {draft.type === 'video' && (
                <div className="space-y-2.5">
                  <Input
                    placeholder="วางลิงก์วิดีโอ (YouTube / Vimeo / URL)"
                    leftIcon={<Link2 className="w-4 h-4" />}
                    value={isUploadedMediaUrl(draft.mediaUrl) ? '' : draft.mediaUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      patchDraft({
                        mediaUrl: val,
                        mediaName: val.trim() ? '' : draft.mediaName,
                      });
                    }}
                  />
                  <div className="px-3 py-2.5 rounded-xl border border-dashed border-line bg-surface/60 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {draft.mediaName && isUploadedMediaUrl(draft.mediaUrl) ? (
                        <>
                          <p className="text-[11.5px] font-medium text-ink truncate">
                            แนบแล้ว: {draft.mediaName}
                          </p>
                          <p className="text-[10.5px] text-muted leading-snug">
                            ลากวิดีโอใหม่มาวางเพื่อเปลี่ยนได้
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-[11.5px] font-medium text-ink/90 leading-snug">
                            ลากวิดีโอมาวางที่นี่
                          </p>
                          <p className="text-[10.5px] text-muted leading-snug">
                            {isCloudinaryEnabled
                              ? 'หรือเลือกจากเครื่อง · ไม่เกิน 25MB'
                              : 'หรือเลือกจากเครื่อง · ไม่เกิน 600KB'}
                          </p>
                        </>
                      )}
                    </div>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-3d btn-3d-light text-[11px] font-medium text-ink shrink-0">
                      {uploading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      {uploading ? 'กำลังอัปโหลด...' : 'เลือกวิดีโอ'}
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'video')}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Link Attachment */}
              {draft.type === 'link' && (
                <Input
                  placeholder="https://example.com"
                  leftIcon={<Link2 className="w-4 h-4" />}
                  value={draft.linkUrl}
                  onChange={(e) => patchDraft({ linkUrl: e.target.value })}
                />
              )}

              {/* File Attachment */}
              {draft.type === 'file' && (
                <div className="space-y-2.5">
                  <Input
                    placeholder="วางลิงก์ไฟล์ (Google Drive / OneDrive / URL)"
                    leftIcon={<Link2 className="w-4 h-4" />}
                    value={isUploadedMediaUrl(draft.mediaUrl) ? '' : draft.mediaUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      patchDraft({
                        mediaUrl: val,
                        mediaName: val.trim() ? draft.mediaName || 'ไฟล์แนบ (ลิงก์ภายนอก)' : '',
                        mediaSize: val.trim() ? draft.mediaSize : 0,
                      });
                    }}
                  />
                  <div className="px-3 py-2.5 rounded-xl border border-dashed border-line bg-surface/60 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {draft.mediaName && isUploadedMediaUrl(draft.mediaUrl) ? (
                        <>
                          <p className="text-[11.5px] font-medium text-ink truncate">
                            แนบแล้ว: {draft.mediaName}
                          </p>
                          <p className="text-[10.5px] text-muted leading-snug">
                            ลากไฟล์ใหม่มาวางเพื่อเปลี่ยนได้
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-[11.5px] font-medium text-ink/90 leading-snug">
                            ลากไฟล์มาวางที่นี่
                          </p>
                          <p className="text-[10.5px] text-muted leading-snug">
                            {isCloudinaryEnabled
                              ? 'หรือเลือกจากเครื่อง · ไม่เกิน 10MB'
                              : 'หรือเลือกจากเครื่อง · ไม่เกิน 600KB'}
                          </p>
                        </>
                      )}
                    </div>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-3d btn-3d-light text-[11px] font-medium text-ink shrink-0">
                      {uploading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      {uploading ? 'กำลังอัปโหลด...' : 'เลือกไฟล์'}
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'file')}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Frameless Rich-Text Body Editor (H1 / H2 / Aa / B / I / U / Lists) */}
          <RichTextEditor
            ref={richEditorRef}
            draftKey={draft.id}
            initialContent={draft.content}
            initialHtml={draft.contentHtml}
            tabIndex={isActive ? 0 : -1}
            disabled={!isActive}
            minHeightClass={
              hasAttachmentEditor
                ? 'min-h-[76px]'
                : isFloating
                ? 'min-h-[180px]'
                : 'min-h-[112px]'
            }
            placeholder={
              draft.type === 'code'
                ? 'อธิบายการใช้งานหรือหมายเหตุเพิ่มเติม (ไม่บังคับ)...'
                : 'เขียนอะไรเจ๋งๆ สักหน่อย...'
            }
            onChange={(plain, html) => patchDraft({ content: plain, contentHtml: html })}
            onToolbarStateChange={setRichToolbar}
          />
        </div>

        {/* Text Formatting Bar — revealed ONLY when clicking "ปรับแต่ง" */}
        {modeMenuOpen && (
          <div className="px-4 py-1.5 border-t border-line/60 bg-surface/65 shrink-0 animate-fade-in">
            <RichTextToolbar
              state={richToolbar}
              disabled={!isActive}
              onApplySize={(size) => richEditorRef.current?.applySize(size)}
              onApplyInline={(cmd) => richEditorRef.current?.applyInline(cmd)}
              onApplyList={(cmd) => richEditorRef.current?.applyList(cmd)}
              onApplyIndent={(delta) => richEditorRef.current?.applyIndent(delta)}
            />
          </div>
        )}

        {/* Bottom Toolbar: [● สีการ์ด ▾]  [§ คอลัมน์ ▾]  [ปรับแต่ง] */}
        <div
          className={`px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-line/60 flex items-center justify-between gap-2 shrink-0 bg-surface/60 ${
            isFloating ? 'rounded-b-[24px]' : ''
          }`}
        >
          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-wrap">
            {/* 1. Card Color Swatch Popover */}
            <div ref={colorMenuRef} className="relative">
              <button
                type="button"
                tabIndex={isActive ? 0 : -1}
                onClick={() => {
                  setColorMenuOpen((o) => !o);
                  setColMenuOpen(false);
                  setDateMenuOpen(false);
                  setModeMenuOpen(false);
                }}
                aria-expanded={colorMenuOpen}
                className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-medium text-ink hover:bg-elevated transition-colors"
              >
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/25"
                  style={{
                    background: `linear-gradient(180deg, ${activeColor.swatchTop} 0%, ${activeColor.swatchBottom} 100%)`,
                  }}
                />
                <span className="max-w-[76px] truncate">
                  {activeColor.name.replace(/\s*\(.*?\)/g, '')}
                </span>
                <ChevronDown className="w-3 h-3 text-muted shrink-0" />
              </button>

              {colorMenuOpen && (
                <div className="absolute left-0 bottom-full mb-2.5 z-[90] p-3 rounded-2xl menu-3d w-[236px] animate-scale-in">
                  <span
                    aria-hidden="true"
                    className="menu-caret menu-caret-bottom left-6"
                  />
                  <p className="text-[11px] font-semibold text-muted mb-2 px-0.5">
                    สีของการ์ด (12 สี)
                  </p>
                  <div className="grid grid-cols-6 justify-items-center gap-2">
                    {POST_COLORS.map((c) => {
                      const isSelected = draft.color === c.id;
                      return (
                        <Tooltip key={c.id} label={c.name} side="top">
                          <button
                            type="button"
                            aria-label={c.name}
                            onClick={() => {
                              patchDraft({ color: c.id });
                              setColorMenuOpen(false);
                            }}
                            style={{
                              background: `linear-gradient(180deg, ${c.swatchTop} 0%, ${c.swatchBottom} 100%)`,
                              boxShadow: isSelected
                                ? 'inset 0 1px 1px rgba(255,255,255,0.45), 0 0 0 2px rgb(var(--bg-popover)), 0 0 0 3.5px rgb(var(--text-ink))'
                                : 'inset 0 1px 1px rgba(255,255,255,0.35), 0 1.5px 3px rgba(0,0,0,0.2)',
                            }}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform ${
                              isSelected ? 'scale-105' : 'hover:scale-110 active:scale-95'
                            }`}
                          >
                            {isSelected && (
                              <Check
                                className={`w-3.5 h-3.5 stroke-[3] ${
                                  c.darkSwatch ? 'text-white' : 'text-neutral-900/80'
                                }`}
                              />
                            )}
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Column Picker */}
            {columns.length > 0 && (
              <div ref={colMenuRef} className="relative">
                <button
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => {
                    setColMenuOpen((o) => !o);
                    setColorMenuOpen(false);
                    setDateMenuOpen(false);
                    setModeMenuOpen(false);
                  }}
                  aria-expanded={colMenuOpen}
                  className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-medium text-muted hover:text-ink hover:bg-elevated transition-colors"
                >
                  <Columns3 className="w-3.5 h-3.5 shrink-0" />
                  <span className="max-w-[84px] truncate">
                    {draft.columnName || columns[0]}
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>

                {colMenuOpen && (
                  <div className="absolute left-0 bottom-full mb-2.5 z-[90] rounded-2xl menu-3d min-w-[168px] animate-scale-in">
                    <span
                      aria-hidden="true"
                      className="menu-caret menu-caret-bottom left-6"
                    />
                    <div className="relative z-10 p-1.5 max-h-[240px] overflow-y-auto">
                      {columns.map((col) => {
                        const selected = (draft.columnName || columns[0]) === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => {
                              patchDraft({ columnName: col });
                              setColMenuOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors text-left ${
                              selected
                                ? 'bg-elevated text-ink font-semibold'
                                : 'text-muted hover:text-ink hover:bg-elevated/60'
                            }`}
                          >
                            <span className="truncate">{col}</span>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2b. Calendar Date & Time Picker */}
            {(showDatePicker || Boolean(draft.scheduledDate)) && (
              <div ref={dateMenuRef} className="relative">
                <button
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => {
                    setDateMenuOpen((o) => !o);
                    setColorMenuOpen(false);
                    setColMenuOpen(false);
                    setModeMenuOpen(false);
                  }}
                  aria-expanded={dateMenuOpen}
                  className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                    draft.scheduledDate
                      ? 'bg-elevated/90 text-ink border border-line/70'
                      : 'text-muted hover:text-ink hover:bg-elevated'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#3E7872] dark:text-[#79B4AE]" />
                  <span className="max-w-[116px] truncate">
                    {draft.scheduledDate
                      ? (() => {
                          const [y, m, d] = draft.scheduledDate.split('-').map(Number);
                          if (!y || !m || !d) return draft.scheduledDate;
                          const short = new Date(y, m - 1, d).toLocaleDateString('th-TH', {
                            day: 'numeric',
                            month: 'short',
                          });
                          return draft.scheduledTime ? `${short} · ${draft.scheduledTime}` : short;
                        })()
                      : 'กำหนดวันที่'}
                  </span>
                </button>

                {dateMenuOpen && (
                  <div className="absolute left-0 bottom-full mb-2.5 z-[90] rounded-2xl menu-3d p-3 w-[236px] animate-scale-in">
                    <span
                      aria-hidden="true"
                      className="menu-caret menu-caret-bottom left-6"
                    />
                    <div className="relative z-10 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-ink">
                          วันที่ในปฏิทิน
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const todayKey = `${now.getFullYear()}-${String(
                              now.getMonth() + 1
                            ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                            patchDraft({ scheduledDate: todayKey });
                          }}
                          className="text-[11px] font-medium text-muted hover:text-ink transition-colors"
                        >
                          วันนี้
                        </button>
                      </div>

                      <DatePicker
                        value={draft.scheduledDate}
                        onChange={(val) => patchDraft({ scheduledDate: val })}
                        placeholder="เลือกวันที่"
                        ariaLabel="วันที่ในปฏิทิน"
                        variant="subtle"
                      />

                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 min-w-0">
                          <TimePicker
                            value={draft.scheduledTime}
                            onChange={(val) => patchDraft({ scheduledTime: val })}
                            placeholder="เวลา (ไม่บังคับ)"
                            ariaLabel="เวลาในปฏิทิน"
                            variant="subtle"
                            size="sm"
                          />
                        </div>
                      </div>

                      {draft.scheduledDate && (
                        <button
                          type="button"
                          onClick={() => {
                            patchDraft({ scheduledDate: '', scheduledTime: '' });
                            setDateMenuOpen(false);
                          }}
                          className="w-full py-1.5 rounded-xl text-[11px] font-medium text-muted hover:text-ink hover:bg-elevated transition-colors"
                        >
                          ล้างวันที่กำหนด
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. Customize — Toggles Text Formatting Toolbar (H1 / H2 / Aa / B / I / U / Lists) */}
            <button
              type="button"
              tabIndex={isActive ? 0 : -1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setModeMenuOpen((o) => !o);
                setColorMenuOpen(false);
                setColMenuOpen(false);
                setDateMenuOpen(false);
              }}
              aria-expanded={modeMenuOpen}
              aria-pressed={modeMenuOpen}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                modeMenuOpen
                  ? 'bg-elevated text-ink ring-1 ring-inset ring-black/[0.08] dark:ring-white/[0.12]'
                  : 'text-muted hover:text-ink hover:bg-elevated'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>ปรับแต่ง</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

function isDraftPublishable(draft: PostDraft): boolean {
  const cleanCode = draft.codeContent.replace(/\s+$/, '');
  if (draft.type === 'code') return Boolean(cleanCode);
  return Boolean(
    draft.title.trim() ||
      draft.content.trim() ||
      cleanCode ||
      draft.mediaUrl.trim() ||
      draft.linkUrl.trim()
  );
}

type DeleteConfirmTarget =
  | { mode: 'single'; draft: PostDraft; label: string }
  | { mode: 'all'; count: number };

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  boardId,
  columns = [],
  showDatePicker = false,
  drafts,
  activeDraftId,
  onUpdateDraft,
  onActivateDraft,
  onMinimizeActive,
  onCloseDraft,
  onCloseAllDrafts,
  dockRightOffset = 0,
  dockBottomOffset = 0,
  dockLeftOffset = 0,
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [stackMenuOpen, setStackMenuOpen] = useState(false);
  const [publishingAll, setPublishingAll] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<DeleteConfirmTarget | null>(null);
  const confirmPresence = useAnimatedPresence(Boolean(confirmTarget), 200);
  const displayConfirmTarget = useRetainedValue(confirmTarget, confirmPresence.mounted);
  const [closingDelays, setClosingDelays] = useState<Record<string, number>>({});
  const [closingAll, setClosingAll] = useState(false);

  const stackMenuRef = useRef<HTMLDivElement>(null);
  const lastSlotsRef = useRef<Record<string, number>>({});
  const closingTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return () => {
      closingTimersRef.current.forEach((t) => window.clearTimeout(t));
      closingTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (drafts.length === 0) {
      setConfirmTarget(null);
      setClosingDelays({});
      setClosingAll(false);
    }
  }, [drafts.length]);

  const isMobile = viewportWidth < 640;
  const activeDraft = drafts.find((d) => d.id === activeDraftId) || null;
  const isFloatingOpen = Boolean(
    activeDraft &&
      !isMobile &&
      activeDraft.viewMode === 'floating' &&
      closingDelays[activeDraft.id] === undefined
  );
  const visibleDraftCount = drafts.filter((d) => closingDelays[d.id] === undefined).length;
  const showStackToggle = !isMobile && drafts.length >= 2;
  const isStackPillExiting = closingAll || visibleDraftCount < 2;

  useEffect(() => {
    if (!showStackToggle && stackMenuOpen) setStackMenuOpen(false);
  }, [showStackToggle, stackMenuOpen]);

  // Close stacked-drafts popover on outside click or Escape
  useEffect(() => {
    if (!stackMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!stackMenuRef.current?.contains(e.target as Node)) {
        setStackMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setStackMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [stackMenuOpen]);

  const handlePublishAllDrafts = async () => {
    if (!profile || publishingAll) return;
    const publishable = drafts.filter(
      (d) => closingDelays[d.id] === undefined && isDraftPublishable(d)
    );
    if (publishable.length === 0) {
      showToast({
        type: 'warning',
        title: 'ยังไม่มีเนื้อหาในฉบับร่างสำหรับเผยแพร่',
      });
      setStackMenuOpen(false);
      return;
    }

    setPublishingAll(true);
    let publishedCount = 0;
    const publishedIds: string[] = [];

    try {
      for (const draft of publishable) {
        const cleanCode = draft.codeContent.replace(/\s+$/, '');
        const rawMedia = draft.mediaUrl.trim();
        const cleanMediaUrl =
          rawMedia &&
          !rawMedia.startsWith('data:') &&
          !rawMedia.startsWith('blob:') &&
          !/^https?:\/\//i.test(rawMedia)
            ? `https://${rawMedia}`
            : rawMedia;

        const payload = {
          type: draft.type,
          title: draft.title,
          content: draft.content,
          codeContent: draft.type === 'code' ? cleanCode : '',
          codeLanguage: draft.type === 'code' ? draft.codeLanguage : undefined,
          color: draft.color,
          mediaUrl: cleanMediaUrl,
          mediaName: draft.mediaName,
          mediaSize: draft.mediaSize,
          linkUrl: draft.linkUrl,
          columnName: draft.columnName,
          scheduledDate: draft.scheduledDate,
          scheduledEndDate: draft.scheduledEndDate,
          scheduledTime: draft.scheduledTime,
          scheduledEndTime: draft.scheduledEndTime,
          location: draft.location,
        };

        if (draft.editingPost) {
          await updatePost(draft.editingPost.id, payload);
        } else {
          await createPost({ boardId, ...payload }, profile);
        }
        publishedCount += 1;
        publishedIds.push(draft.id);
      }

      if (publishedIds.length === drafts.length) {
        onCloseAllDrafts();
      } else {
        publishedIds.forEach((id) => onCloseDraft(id));
      }

      const skipped = drafts.length - publishedCount;
      showToast({
        type: 'success',
        title:
          skipped > 0
            ? `เผยแพร่แล้ว ${publishedCount} ฉบับ (ข้ามฉบับที่ว่าง ${skipped} ฉบับ)`
            : `เผยแพร่ฉบับร่างทั้งหมด ${publishedCount} รายการแล้ว!`,
      });
      setStackMenuOpen(false);
    } catch (err) {
      if (publishedIds.length > 0) {
        publishedIds.forEach((id) => onCloseDraft(id));
      }
      showToast({
        type: 'error',
        title: 'ไม่สามารถเผยแพร่บางฉบับร่างได้',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setPublishingAll(false);
    }
  };

  const animateCloseSingle = (targetId: string) => {
    setClosingDelays((prev) => ({ ...prev, [targetId]: 0 }));
    const timer = window.setTimeout(() => {
      onCloseDraft(targetId);
      setClosingDelays((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    }, 240);
    closingTimersRef.current.push(timer);
  };

  const handleRequestDeleteSingle = (draft: PostDraft, label: string) => {
    if (closingDelays[draft.id] !== undefined) return;
    setStackMenuOpen(false);
    // On mobile there is no draft tray: close immediately if empty, otherwise confirm closing
    if (isMobile && !isDraftPublishable(draft) && !draft.editingPost) {
      animateCloseSingle(draft.id);
      return;
    }
    setConfirmTarget({ mode: 'single', draft, label });
  };

  const handleRequestDeleteAll = () => {
    setStackMenuOpen(false);
    setConfirmTarget({ mode: 'all', count: visibleDraftCount || drafts.length });
  };

  const handleConfirmDelete = () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setConfirmTarget(null);

    if (target.mode === 'single') {
      const targetId = target.draft.id;
      setClosingDelays((prev) => ({ ...prev, [targetId]: 0 }));
      const timer = window.setTimeout(() => {
        onCloseDraft(targetId);
        setClosingDelays((prev) => {
          const next = { ...prev };
          delete next[targetId];
          return next;
        });
      }, 270);
      closingTimersRef.current.push(timer);
      return;
    }

    // Delete ALL drafts with a smooth right-to-left staggered sink-and-fade wave
    setClosingAll(true);
    const delays: Record<string, number> = {};
    const stepMs = 38;
    const total = drafts.length;
    drafts.forEach((d, idx) => {
      // Rightmost draft starts sinking first, cascading cleanly leftward
      delays[d.id] = (total - 1 - idx) * stepMs;
    });
    setClosingDelays(delays);

    const maxDelay = Math.max(0, (total - 1) * stepMs);
    const timer = window.setTimeout(() => {
      onCloseAllDrafts();
      setClosingDelays({});
      setClosingAll(false);
    }, 280 + maxDelay);
    closingTimersRef.current.push(timer);
  };

  // Deterministic right-to-left dock layout so EVERY draft stays in its own persistent slot,
  // expands & collapses smoothly in-place on tab switch, and NEVER overlaps "+ โพสต์" at bottom-right.
  const layout = useMemo(() => {
    const slotRightMap: Record<string, number> = {};
    const liveDrafts = closingAll
      ? drafts
      : drafts.filter((d) => closingDelays[d.id] === undefined);

    if (isMobile) {
      const baseRight = 128; // Leaves full room for "+ โพสต์" FAB at bottom-5 right-5
      const gap = 8;
      const minimizedDrafts = liveDrafts.filter((d) => d.id !== activeDraftId);
      const minCount = minimizedDrafts.length;
      const avail = Math.max(110, viewportWidth - baseRight - 12);
      const tabWidth =
        minCount > 0
          ? Math.min(156, Math.max(106, Math.floor((avail - Math.max(0, minCount - 1) * gap) / minCount)))
          : 156;

      let cursor = baseRight;
      for (let i = liveDrafts.length - 1; i >= 0; i--) {
        const d = liveDrafts[i];
        if (d.id === activeDraftId) {
          slotRightMap[d.id] = 12;
        } else {
          const clamped = Math.min(cursor, Math.max(baseRight, viewportWidth - tabWidth - 12));
          slotRightMap[d.id] = clamped;
          cursor += tabWidth + gap;
        }
      }
      // Keep single-exiting drafts anchored at their exact position while they sink & fade
      for (const d of drafts) {
        if (slotRightMap[d.id] === undefined) {
          slotRightMap[d.id] = lastSlotsRef.current[d.id] ?? baseRight;
        }
      }
      lastSlotsRef.current = { ...lastSlotsRef.current, ...slotRightMap };
      return { slotRightMap, baseRight, activeWidth: Math.max(280, viewportWidth - 24), tabWidth };
    }

    // Desktop & Tablet (>= 640px): start cleanly to the left of "+ โพสต์" FAB (and any right-docked BoardToolbar)
    const isTabletViewport = viewportWidth < 1280;
    const baseRight = isTabletViewport
      ? dockRightOffset > 0
        ? dockRightOffset + 124
        : 128
      : dockRightOffset > 0
      ? dockRightOffset + 140
      : 144;
    const leftSafeMargin = dockLeftOffset > 0 ? dockLeftOffset + 12 : 16;
    const reserveStackPill = !isMobile && (closingAll ? drafts.length >= 2 : liveDrafts.length >= 2);
    const firstDraftRight = reserveStackPill ? baseRight + 52 : baseRight; // 42px stack pill + 10px gap
    const gap = isTabletViewport ? 10 : 12;
    const avail = Math.max(280, viewportWidth - firstDraftRight - leftSafeMargin);
    const liveActive = liveDrafts.find((d) => d.id === activeDraftId) || null;
    const hasDockedActive = Boolean(liveActive && liveActive.viewMode !== 'floating');
    const minimizedCount = liveDrafts.filter((d) => d.id !== activeDraftId).length;

    const maxActiveW = isTabletViewport ? 364 : 408;
    const minActiveW = isTabletViewport ? 280 : 300;
    const minTabReserve = isTabletViewport ? 104 : 124;
    const activeWidth = Math.min(
      maxActiveW,
      Math.max(
        minActiveW,
        minimizedCount > 0 ? avail - minimizedCount * (minTabReserve + gap) : avail
      )
    );
    const remainingForTabs = avail - (hasDockedActive ? activeWidth + gap : 0);
    const maxTabW = isTabletViewport ? 152 : 184;
    const minTabW = isTabletViewport ? 96 : 112;
    const tabWidth =
      minimizedCount > 0
        ? Math.min(
            maxTabW,
            Math.max(
              minTabW,
              Math.floor(
                (remainingForTabs - Math.max(0, minimizedCount - 1) * gap) / minimizedCount
              )
            )
          )
        : maxTabW;

    let cursor = firstDraftRight;
    for (let i = liveDrafts.length - 1; i >= 0; i--) {
      const d = liveDrafts[i];
      const isAct = d.id === activeDraftId;
      const isFloat = isAct && d.viewMode === 'floating';
      if (isFloat) {
        slotRightMap[d.id] = cursor;
      } else {
        const w = isAct ? activeWidth : tabWidth;
        const clamped = Math.min(
          cursor,
          Math.max(firstDraftRight, viewportWidth - w - leftSafeMargin)
        );
        slotRightMap[d.id] = clamped;
        cursor += w + gap;
      }
    }

    // Freeze any exiting draft's X slot so it sinks straight down while remaining tabs glide smoothly!
    for (const d of drafts) {
      if (slotRightMap[d.id] === undefined) {
        slotRightMap[d.id] = lastSlotsRef.current[d.id] ?? firstDraftRight;
      }
    }
    lastSlotsRef.current = { ...lastSlotsRef.current, ...slotRightMap };

    return { slotRightMap, baseRight, activeWidth, tabWidth };
  }, [
    drafts,
    activeDraftId,
    closingDelays,
    closingAll,
    isMobile,
    viewportWidth,
    dockRightOffset,
    dockLeftOffset,
  ]);

  if (drafts.length === 0) return null;

  return (
    <>
      {/* Lightweight Veil — ONLY mounted when Floating Center Modal is active (NO backdrop-filter = ZERO page flicker) */}
      {isFloatingOpen && activeDraft && (
        <div
          aria-hidden="true"
          onClick={() => onUpdateDraft(activeDraft.id, { viewMode: 'docked' })}
          className="fixed inset-0 z-[61] bg-black/45 dark:bg-black/65 transition-opacity duration-200 animate-fade-in"
        />
      )}

      {/* Mobile tap-outside veil (covers entire screen including "+ โพสต์" FAB so sheet sits flush at bottom) */}
      {isMobile && activeDraft && closingDelays[activeDraft.id] === undefined && (
        <div
          aria-hidden="true"
          onClick={() =>
            handleRequestDeleteSingle(
              activeDraft,
              activeDraft.title.trim() || 'โพสต์ใหม่'
            )
          }
          className="fixed inset-0 z-[64] bg-black/45 backdrop-blur-[2px] animate-fade-in"
        />
      )}

      {/* Persistent In-Place Morphing Draft Windows (mobile renders only the active composer with no draft tabs) */}
      {(isMobile ? drafts.filter((d) => d.id === activeDraftId) : drafts).map((draft, index) => (
        <DraftComposerCard
          key={draft.id}
          draft={draft}
          index={index}
          boardId={boardId}
          columns={columns}
          showDatePicker={showDatePicker}
          isActive={draft.id === activeDraftId}
          isExiting={closingDelays[draft.id] !== undefined}
          exitDelayMs={closingDelays[draft.id] ?? 0}
          isMobile={isMobile}
          slotRight={layout.slotRightMap[draft.id] ?? layout.baseRight}
          dockBottomOffset={dockBottomOffset}
          activeWidth={layout.activeWidth}
          tabWidth={layout.tabWidth}
          onUpdateDraft={onUpdateDraft}
          onActivateDraft={onActivateDraft}
          onMinimizeActive={onMinimizeActive}
          onCloseDraft={onCloseDraft}
          onRequestDelete={handleRequestDeleteSingle}
        />
      ))}

      {/* Compact Stacked-Drafts Action Pill + Popover Menu (flush next to "+ โพสต์" when 2+ drafts exist) */}
      {showStackToggle && (
        <div
          ref={stackMenuRef}
          style={{
            right: layout.baseRight,
            bottom: !isMobile && dockBottomOffset > 0 ? dockBottomOffset : 0,
            clipPath:
              !isMobile && dockBottomOffset > 0
                ? isStackPillExiting
                  ? 'inset(-400px -260px 45px -260px)'
                  : 'inset(-400px -260px 0px -260px)'
                : undefined,
            transform: isStackPillExiting
              ? !isMobile && dockBottomOffset > 0
                ? 'translate3d(0, 44px, 0)'
                : 'translate3d(0, 48px, 0)'
              : 'translate3d(0, 0, 0)',
          }}
          className={`fixed ${
            isStackPillExiting && !isMobile && dockBottomOffset > 0 ? 'z-[25]' : 'z-[56]'
          } transition-[opacity,transform,clip-path,right,bottom] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isStackPillExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {stackMenuOpen && (
            <div
              role="menu"
              aria-label="จัดการฉบับร่างทั้งหมด"
              className="absolute bottom-full right-[-6px] mb-3 w-[238px] rounded-[20px] menu-3d p-2 animate-scale-in origin-bottom-right"
            >
              {/* Speech-bubble bottom caret pointing directly at the stacked-cards button */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-[21px] -bottom-[6px] w-3 h-3 rotate-45 rounded-[2px] bg-[#fafafc] dark:bg-[#232323] border-r border-b border-black/[0.06] dark:border-white/[0.06]"
              />

              <button
                type="button"
                role="menuitem"
                disabled={publishingAll}
                onClick={handlePublishAllDrafts}
                className="relative z-10 w-full flex items-center gap-3 px-3 py-2.5 rounded-[13px] text-[13.5px] font-semibold text-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors text-left disabled:opacity-50"
              >
                {publishingAll ? (
                  <Loader2 className="w-[17px] h-[17px] shrink-0 animate-spin text-muted" />
                ) : (
                  <Send className="w-[17px] h-[17px] shrink-0 text-ink/85" />
                )}
                <span>เผยแพร่ฉบับร่างทั้งหมด</span>
              </button>

              <div className="ml-10 mr-2.5 my-1 border-t border-line/70" />

              <button
                type="button"
                role="menuitem"
                disabled={publishingAll}
                onClick={handleRequestDeleteAll}
                className="relative z-10 w-full flex items-center gap-3 px-3 py-2.5 rounded-[13px] text-[13.5px] font-semibold text-red-500 dark:text-red-400 hover:bg-red-500/[0.08] dark:hover:bg-red-500/[0.12] transition-colors text-left disabled:opacity-50"
              >
                <Trash2 className="w-[17px] h-[17px] shrink-0" />
                <span>ลบฉบับร่างทั้งหมด</span>
              </button>
            </div>
          )}

          <Tooltip
            label="จัดการฉบับร่างทั้งหมด"
            side="top"
            disabled={stackMenuOpen || isStackPillExiting}
          >
            <button
              type="button"
              onClick={() => setStackMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={stackMenuOpen}
              aria-label="จัดการฉบับร่างทั้งหมด"
              className={`h-[44px] w-[42px] rounded-t-[14px] draft-tab-3d flex items-center justify-center transition-colors ${
                !isMobile && dockBottomOffset > 0
                  ? '!shadow-none border border-b-0 border-black/[0.08] dark:border-white/[0.09]'
                  : ''
              } ${
                stackMenuOpen ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <StackedDraftsIcon className="w-[18px] h-[18px]" />
            </button>
          </Tooltip>
        </div>
      )}

      {/* Confirmation Dialog Before Deleting Single Draft or All Drafts */}
      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
        variant="danger"
        title={
          displayConfirmTarget?.mode === 'all'
            ? `ลบฉบับร่างทั้งหมด ${displayConfirmTarget.count} ฉบับหรือไม่?`
            : displayConfirmTarget
            ? isMobile
              ? displayConfirmTarget.draft.editingPost
                ? 'ยกเลิกการแก้ไขโพสต์หรือไม่?'
                : 'ปิดหน้าต่างสร้างโพสต์หรือไม่?'
              : `ลบ "${displayConfirmTarget.label}" หรือไม่?`
            : ''
        }
        message={
          displayConfirmTarget?.mode === 'all'
            ? 'ฉบับร่างทั้งหมดที่เปิดไว้จะถูกลบออกอย่างถาวรและไม่สามารถกู้คืนได้'
            : displayConfirmTarget?.draft.editingPost
            ? 'การแก้ไขที่ยังไม่ได้บันทึกจะถูกยกเลิก โพสต์เดิมบนกระดานจะไม่ได้รับผลกระทบ'
            : isMobile
            ? 'เนื้อหาที่พิมพ์ไว้จะไม่ถูกบันทึกและจะหายไปทันที'
            : 'เนื้อหาที่พิมพ์ไว้ในฉบับร่างนี้จะถูกลบออกและไม่สามารถกู้คืนได้'
        }
        confirmLabel={
          displayConfirmTarget?.mode === 'all'
            ? 'ลบทั้งหมด'
            : isMobile
            ? 'ปิดหน้าต่าง'
            : 'ลบฉบับร่าง'
        }
        cancelLabel="ยกเลิก"
      />
    </>
  );
};
