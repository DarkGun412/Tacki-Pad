import React, { useState } from 'react';
import {
  BOARD_ICON_LABELS,
  BOARD_LAYOUTS,
  BOARD_TEMPLATES,
} from '../../config/constants';
import { BoardBackgroundPattern, BoardLayout, BoardTemplate, PrivacyLevel } from '../../types';
import { Modal } from '../ui/Modal';
import { Input, Textarea } from '../ui/Input';
import { Button } from '../ui/Button';
import { BoardIcon } from '../ui/BoardIcon';
import { Tooltip } from '../ui/Tooltip';
import { BoardIconPicker } from './BoardIconPicker';
import { BoardBackgroundPicker } from './BoardBackgroundPicker';
import { createBoard, uploadBoardBackground } from '../../services/boardService';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  Brush,
  CalendarDays,
  Check,
  Columns3,
  Globe,
  LayoutDashboard,
  Lock,
  Milestone,
  Plus,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';

const LAYOUT_ICON_META: Record<BoardLayout, { icon: LucideIcon; color: string; shortLabel: string }> = {
  masonry: { icon: LayoutDashboard, color: 'text-[#6A6394] dark:text-[#A39CCC]', shortLabel: 'แมสนารี' },
  whiteboard: { icon: Brush, color: 'text-[#3E786E] dark:text-[#77B2A8]', shortLabel: 'กระดานวาดรูป' },
  column: { icon: Columns3, color: 'text-[#4A728A] dark:text-[#85AEC6]', shortLabel: 'คอลัมน์' },
  timeline: { icon: Milestone, color: 'text-[#A67C37] dark:text-[#D4B06A]', shortLabel: 'ป้ายขั้นตอน' },
  calendar: { icon: CalendarDays, color: 'text-[#3E7872] dark:text-[#79B4AE]', shortLabel: 'ปฏิทิน' },
};

interface CreateBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTemplate?: BoardTemplate | null;
  folderId?: string | null;
  onCreated: (boardId: string) => void;
}

export const CreateBoardModal: React.FC<CreateBoardModalProps> = ({
  isOpen,
  onClose,
  initialTemplate,
  folderId = null,
  onCreated,
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [selectedTemplate, setSelectedTemplate] = useState<BoardTemplate>(
    initialTemplate || BOARD_TEMPLATES[0]
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState(selectedTemplate.icon);
  const [bgPattern, setBgPattern] = useState<BoardBackgroundPattern>('none');
  const [bgOpacity, setBgOpacity] = useState<number>(0);
  const [bgImage, setBgImage] = useState('');
  const [bgTint, setBgTint] = useState<string>('default');
  const [bgTintIntensity, setBgTintIntensity] = useState<number>(0);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [layout, setLayout] = useState<BoardLayout>(selectedTemplate.layout);
  const [privacy, setPrivacy] = useState<PrivacyLevel>('link');
  const [columns, setColumns] = useState<string[]>(
    selectedTemplate.columns || ['To Do', 'In Progress', 'Done']
  );
  const [newCol, setNewCol] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const applyTemplate = (tpl: BoardTemplate) => {
    setSelectedTemplate(tpl);
    setIcon(tpl.icon);
    setLayout(tpl.layout);
    if (tpl.columns) setColumns(tpl.columns);
    if (!title && tpl.id !== 'blank') {
      setTitle(tpl.name);
      setDescription(tpl.description);
    }
  };

  const handleAddColumn = () => {
    const trimmed = newCol.trim();
    if (!trimmed || columns.includes(trimmed)) return;
    setColumns([...columns, trimmed]);
    setNewCol('');
  };

  const handleUploadBgFile = async (file: File) => {
    setUploadingBg(true);
    try {
      const url = await uploadBoardBackground('new-board', file);
      setBgImage(url);
      setBgPattern('custom');
      if (bgOpacity < 20) setBgOpacity(35);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'อัปโหลดภาพไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setUploadingBg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!title.trim()) {
      showToast({ type: 'warning', title: 'กรุณาระบุชื่อกระดาน' });
      return;
    }

    setSubmitting(true);
    try {
      const boardId = await createBoard(
        {
          title,
          description,
          icon,
          coverColor: selectedTemplate.coverColor,
          backgroundColor: selectedTemplate.backgroundColor,
          backgroundPattern: bgPattern,
          backgroundOpacity: bgPattern === 'none' ? 0 : bgOpacity,
          backgroundImage: bgPattern === 'custom' ? bgImage.trim() : '',
          backgroundTint: bgTint,
          backgroundTintIntensity: bgTint === 'default' ? 0 : bgTintIntensity,
          layout,
          privacy,
          columns: layout === 'column' ? columns : undefined,
          folderId,
          tags: tagsText
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 8),
        },
        profile,
        selectedTemplate
      );
      showToast({
        type: 'success',
        title: 'สร้างกระดานสำเร็จ!',
        description: `"${title}" พร้อมสำหรับการทำงานแล้ว`,
      });
      setTitle('');
      setDescription('');
      setBgPattern('none');
      setBgOpacity(0);
      setBgImage('');
      setBgTint('default');
      setBgTintIntensity(0);
      onClose();
      onCreated(boardId);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถสร้างกระดานได้',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="สร้างกระดานใหม่"
      subtitle="เลือกแม่แบบสำเร็จรูปหรือปรับแต่งทุกรายละเอียดของพื้นที่ทำงานตามต้องการ"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Template Picker */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <label className="text-sm font-semibold text-ink">
              เริ่มต้นจากแม่แบบ
            </label>
            <span className="text-xs text-muted truncate">
              เลือกอยู่: <span className="font-semibold text-ink">{selectedTemplate.name}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BOARD_TEMPLATES.map((tpl) => {
              const active = selectedTemplate.id === tpl.id;
              const isBlank = tpl.id === 'blank';
              const layoutMeta = LAYOUT_ICON_META[tpl.layout];
              const LayoutBadgeIcon = layoutMeta.icon;

              if (isBlank) {
                return (
                  <button
                    type="button"
                    key={tpl.id}
                    onClick={() => applyTemplate(tpl)}
                    className={`sm:col-span-2 group text-left px-4 py-3.5 rounded-2xl flex items-center gap-3.5 transition-all ${
                      active ? 'option-3d-active' : 'option-3d'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center shadow-soft transition-colors ${
                        active
                          ? 'bg-elevated dark:bg-[#383838]'
                          : 'bg-surface/95 dark:bg-[#2a2a2a]'
                      }`}
                    >
                      <BoardIcon name={tpl.icon} className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm sm:text-[15px] font-display font-bold text-ink leading-snug">
                          {tpl.name}
                        </p>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-elevated/90 dark:bg-white/[0.07] border border-line/70 text-[11px] font-medium text-muted">
                          <LayoutBadgeIcon className={`w-3 h-3 ${layoutMeta.color}`} />
                          <span>{layoutMeta.shortLabel}</span>
                        </span>
                      </div>
                      <p className="text-xs sm:text-[13px] text-muted mt-0.5 leading-relaxed line-clamp-1">
                        {tpl.description}
                      </p>
                    </div>

                    <span
                      className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-all ${
                        active
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 scale-100'
                          : 'border border-line/90 bg-surface/60 opacity-50 group-hover:opacity-80'
                      }`}
                      aria-hidden="true"
                    >
                      {active && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  type="button"
                  key={tpl.id}
                  onClick={() => applyTemplate(tpl)}
                  className={`group text-left p-4 rounded-2xl flex flex-col justify-between gap-3 transition-all ${
                    active ? 'option-3d-active' : 'option-3d'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center shadow-soft transition-colors ${
                        active
                          ? 'bg-elevated dark:bg-[#383838]'
                          : 'bg-surface/95 dark:bg-[#2a2a2a]'
                      }`}
                    >
                      <BoardIcon name={tpl.icon} className="w-5 h-5" />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-elevated/90 dark:bg-white/[0.07] border border-line/70 text-[11px] font-medium text-muted">
                        <LayoutBadgeIcon className={`w-3 h-3 ${layoutMeta.color}`} />
                        <span>{layoutMeta.shortLabel}</span>
                      </span>
                      <span
                        className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-all ${
                          active
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 scale-100'
                            : 'border border-line/90 bg-surface/60 opacity-45 group-hover:opacity-80'
                        }`}
                        aria-hidden="true"
                      >
                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm sm:text-[15px] font-display font-bold text-ink leading-snug">
                      {tpl.name}
                    </p>
                    <p className="text-xs sm:text-[13px] text-muted mt-1 leading-relaxed line-clamp-2">
                      {tpl.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Name & Live Icon Preview */}
        <div className="space-y-4">
          <div>
            <label
              htmlFor="create-board-title"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              ชื่อกระดาน
            </label>
            <div className="flex items-stretch gap-2.5">
              <Tooltip
                label={`ไอคอนที่เลือก: ${BOARD_ICON_LABELS[icon] ?? icon}`}
                side="top"
                className="shrink-0 self-stretch"
              >
                <div
                  className="w-11 h-full rounded-xl pill-3d flex items-center justify-center"
                  aria-hidden="true"
                >
                  <span key={icon} className="tab-enter inline-flex">
                    <BoardIcon name={icon} className="w-5 h-5" />
                  </span>
                </div>
              </Tooltip>
              <Input
                id="create-board-title"
                placeholder="เช่น ระดมความคิดโปรเจกต์ใหม่"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
          </div>

          <BoardIconPicker value={icon} onChange={setIcon} />
        </div>

        <Input
          label="แท็ก (คั่นด้วยจุลภาค เช่น งาน, ไอเดีย, ด่วน)"
          placeholder="ออกแบบ, วิจัย, การตลาด"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
        />

        <Textarea
          label="คำอธิบายกระดาน"
          placeholder="กระดานนี้มีจุดประสงค์เพื่ออะไร?"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {/* Layout Selector */}
        <div>
          <label className="block text-sm font-medium text-ink mb-2">
            รูปแบบมุมมองบอร์ด (Layout)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {BOARD_LAYOUTS.map((l) => {
              const active = layout === l.id;
              const { icon: LayoutIcon, color } = LAYOUT_ICON_META[l.id];
              return (
                <button
                  type="button"
                  key={l.id}
                  onClick={() => setLayout(l.id)}
                  className={`flex items-start gap-3 text-left p-3 rounded-2xl ${
                    active ? 'option-3d-active' : 'option-3d'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center shadow-soft transition-colors ${
                      active
                        ? 'bg-elevated dark:bg-[#383838]'
                        : 'bg-surface/90 dark:bg-[#282828]'
                    }`}
                  >
                    <LayoutIcon className={`w-4 h-4 ${color}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">{l.name}</p>
                    <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
                      {l.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Column Editor if Column Layout */}
        {layout === 'column' && (
          <div className="p-3.5 rounded-2xl field-3d space-y-2.5">
            <label className="block text-xs font-semibold text-ink">
              คอลัมน์ของบอร์ด
            </label>
            <div className="flex flex-wrap gap-2">
              {columns.map((col) => (
                <span
                  key={col}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl pill-3d text-xs font-medium text-ink"
                >
                  {col}
                  {columns.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setColumns(columns.filter((c) => c !== col))}
                      className="text-muted hover:text-rose-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCol}
                onChange={(e) => setNewCol(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddColumn();
                  }
                }}
                placeholder="พิมพ์ชื่อคอลัมน์..."
                className="flex-1 min-w-0 rounded-xl field-3d px-3 py-1.5 text-xs text-ink focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={handleAddColumn}
              >
                เพิ่ม
              </Button>
            </div>
          </div>
        )}

        <BoardBackgroundPicker
          pattern={bgPattern}
          opacity={bgOpacity}
          imageUrl={bgImage}
          tint={bgTint}
          tintIntensity={bgTintIntensity}
          onPatternChange={setBgPattern}
          onOpacityChange={setBgOpacity}
          onImageUrlChange={setBgImage}
          onTintChange={setBgTint}
          onTintIntensityChange={setBgTintIntensity}
          onUploadFile={handleUploadBgFile}
          uploading={uploadingBg}
        />

        {/* Privacy */}
        <div>
          <label className="block text-sm font-medium text-ink mb-2">
            ระดับความเป็นส่วนตัว
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
            {(
              [
                { id: 'link', label: 'เพื่อนกลุ่ม', desc: 'เพิ่มชื่อผู้ใช้งานในระบบเข้ากระดาน', icon: Users },
                { id: 'private', label: 'ส่วนตัว', desc: 'เห็นได้เฉพาะฉันเท่านั้น', icon: Lock },
                { id: 'public', label: 'สาธารณะ', desc: 'ทุกคนในระบบเข้าถึงได้', icon: Globe },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setPrivacy(opt.id)}
                  className={`p-3 rounded-2xl text-left flex sm:block items-center gap-3 sm:gap-0 ${
                    privacy === opt.id ? 'option-3d-active' : 'option-3d'
                  }`}
                >
                  <Icon className="w-4 h-4 text-ink shrink-0 sm:mb-1" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">{opt.label}</p>
                    <p className="text-[11px] text-muted">{opt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-line/60">
          <Button type="button" variant="outline" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" loading={submitting}>
            สร้างกระดาน
          </Button>
        </div>
      </form>
    </Modal>
  );
};
