import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Brush,
  CalendarDays,
  Columns3,
  CopyPlus,
  FileDown,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Milestone,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import {
  Board,
  BoardBackgroundPattern,
  BoardLayout,
  PrivacyLevel,
  normalizeBoardLayout,
} from '../../types';
import {
  BOARD_ICON_LABELS,
  BOARD_LAYOUTS,
} from '../../config/constants';
import { resolveBoardBackground } from '../../config/boardBackgrounds';
import { Modal } from '../ui/Modal';
import { Input, Textarea } from '../ui/Input';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { BoardIcon } from '../ui/BoardIcon';
import { Tooltip } from '../ui/Tooltip';
import { BoardIconPicker } from './BoardIconPicker';
import { BoardBackgroundPicker } from './BoardBackgroundPicker';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import {
  deleteBoardPermanently,
  restoreBoard,
  trashBoard,
  updateBoard,
  uploadBoardBackground,
} from '../../services/boardService';
import { useToast } from '../../contexts/ToastContext';

const LAYOUT_SELECT_ICONS: Record<BoardLayout, React.ReactNode> = {
  masonry: <LayoutDashboard className="w-4 h-4 text-[#6A6394] dark:text-[#A39CCC]" />,
  whiteboard: <Brush className="w-4 h-4 text-[#3E786E] dark:text-[#77B2A8]" />,
  column: <Columns3 className="w-4 h-4 text-[#4A728A] dark:text-[#85AEC6]" />,
  timeline: <Milestone className="w-4 h-4 text-[#A67C37] dark:text-[#D4B06A]" />,
  calendar: <CalendarDays className="w-4 h-4 text-[#3E7872] dark:text-[#79B4AE]" />,
};

const PRIVACY_LABELS: Record<PrivacyLevel, string> = {
  link: 'เพื่อนกลุ่ม (เพิ่มด้วยชื่อในระบบ)',
  private: 'ส่วนตัว (เฉพาะฉันเท่านั้น)',
  public: 'สาธารณะ (ทุกคนในระบบเข้าถึงได้)',
};

export interface BoardBackgroundPreviewState {
  pattern: BoardBackgroundPattern;
  opacity: number;
  imageUrl: string;
  tint: string;
  tintIntensity: number;
}

interface BoardSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  board: Board;
  isOwner?: boolean;
  onPreviewBackground?: (preview: BoardBackgroundPreviewState | null) => void;
  onDefaultLayoutSaved?: (layout: BoardLayout) => void;
  onOpenDuplicateExport?: (tab: 'duplicate' | 'export') => void;
}

export const BoardSettingsModal: React.FC<BoardSettingsModalProps> = ({
  isOpen,
  onClose,
  board,
  isOwner = true,
  onPreviewBackground,
  onDefaultLayoutSaved,
  onOpenDuplicateExport,
}) => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const initialBg = resolveBoardBackground(board);

  const [title, setTitle] = useState(board.title);
  const [description, setDescription] = useState(board.description);
  const [icon, setIcon] = useState(board.icon);
  const [bgPattern, setBgPattern] = useState<BoardBackgroundPattern>(initialBg.pattern);
  const [bgOpacity, setBgOpacity] = useState<number>(initialBg.opacity);
  const [bgImage, setBgImage] = useState(initialBg.imageUrl);
  const [bgTint, setBgTint] = useState<string>(initialBg.tint);
  const [bgTintIntensity, setBgTintIntensity] = useState<number>(initialBg.tintIntensity);
  const [layout, setLayout] = useState<BoardLayout>(normalizeBoardLayout(board.layout));
  const [privacy, setPrivacy] = useState<PrivacyLevel>(board.privacy);
  const [allowComments, setAllowComments] = useState<boolean>(board.allowComments !== false);
  const [allowReactions, setAllowReactions] = useState<boolean>(board.allowReactions !== false);
  const [tagsText, setTagsText] = useState((board.tags || []).join(', '));
  const [saving, setSaving] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);

  const [confirmAction, setConfirmAction] = useState<'trash' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Sync local form state whenever modal opens for the latest board values
  useEffect(() => {
    if (!isOpen) {
      onPreviewBackground?.(null);
      return;
    }
    const resolved = resolveBoardBackground(board);
    setTitle(board.title);
    setDescription(board.description);
    setIcon(board.icon);
    setBgPattern(resolved.pattern);
    setBgOpacity(resolved.opacity);
    setBgImage(resolved.imageUrl);
    setBgTint(resolved.tint);
    setBgTintIntensity(resolved.tintIntensity);
    setLayout(normalizeBoardLayout(board.layout));
    setPrivacy(board.privacy);
    setAllowComments(board.allowComments !== false);
    setAllowReactions(board.allowReactions !== false);
    setTagsText((board.tags || []).join(', '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, board.id]);

  // Live preview board background behind the settings modal as user adjusts color/pattern/sliders
  useEffect(() => {
    if (!isOpen || !onPreviewBackground) return;
    onPreviewBackground({
      pattern: bgPattern,
      opacity: bgOpacity,
      imageUrl: bgImage,
      tint: bgTint,
      tintIntensity: bgTint === 'default' ? 0 : bgTintIntensity,
    });
  }, [isOpen, bgPattern, bgOpacity, bgImage, bgTint, bgTintIntensity, onPreviewBackground]);

  const handleUploadBgFile = async (file: File) => {
    setUploadingBg(true);
    try {
      const url = await uploadBoardBackground(board.id, file);
      setBgImage(url);
      setBgPattern('custom');
      if (bgOpacity < 20) setBgOpacity(35);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'อัปโหลดภาพไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'ตรวจสอบการอนุญาตไฟล์',
      });
    } finally {
      setUploadingBg(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const prevLayout = normalizeBoardLayout(board.layout);
      await updateBoard(board.id, {
        title: title.trim(),
        description: description.trim(),
        icon,
        backgroundPattern: bgPattern,
        backgroundOpacity: bgPattern === 'none' ? 0 : bgOpacity,
        backgroundImage: bgPattern === 'custom' ? bgImage.trim() : '',
        backgroundTint: bgTint,
        backgroundTintIntensity: bgTint === 'default' ? 0 : bgTintIntensity,
        layout,
        ...(isOwner ? { privacy } : {}),
        allowComments,
        allowReactions,
        tags: tagsText
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 8),
      });
      if (layout !== prevLayout) {
        onDefaultLayoutSaved?.(layout);
      }
      onPreviewBackground?.(null);
      showToast({ type: 'success', title: 'บันทึกการตั้งค่ากระดานเรียบร้อยแล้ว!' });
      onClose();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'บันทึกการตั้งค่าไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDanger = async () => {
    if (!isOwner) return;
    setActionLoading(true);
    try {
      if (confirmAction === 'trash') {
        const trashedId = board.id;
        const trashedTitle = board.title;
        await trashBoard(trashedId);
        showToast({
          type: 'info',
          title: 'ย้ายกระดานไปที่ถังขยะแล้ว',
          description: `"${trashedTitle}"`,
          duration: 6500,
          action: {
            label: 'เลิกทำ',
            onClick: async () => {
              try {
                await restoreBoard(trashedId);
                showToast({ type: 'success', title: `กู้คืนกระดาน "${trashedTitle}" แล้ว`, duration: 2400 });
              } catch {
                showToast({ type: 'error', title: 'ไม่สามารถกู้คืนกระดานได้' });
              }
            },
          },
        });
      } else if (confirmAction === 'delete') {
        await deleteBoardPermanently(board.id);
        showToast({ type: 'info', title: 'ลบกระดานอย่างถาวรแล้ว' });
      }
      setConfirmAction(null);
      onClose();
      navigate('/dashboard');
    } catch (err) {
      showToast({
        type: 'error',
        title: 'การดำเนินการล้มเหลว',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="ตั้งค่ากระดาน"
        subtitle={
          isOwner
            ? 'ปรับแต่งรูปลักษณ์ รูปแบบมุมมอง การโต้ตอบ ความเป็นส่วนตัว หรือจัดการกระดาน'
            : 'ปรับแต่งรูปลักษณ์ รูปแบบมุมมอง และการโต้ตอบบนโพสต์ในกระดาน'
        }
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-4">
            <div>
              <label
                htmlFor="settings-board-title"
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
                  id="settings-board-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
            </div>

            <BoardIconPicker value={icon} onChange={setIcon} />
          </div>

          <Input
            label="แท็ก (คั่นด้วยเครื่องหมายจุลภาค)"
            placeholder="ออกแบบ, วางแผน, งานวิจัย"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />

          <Textarea
            label="คำอธิบายกระดาน"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">
                มุมมองเริ่มต้นของกระดาน
              </label>
              <Select
                value={layout}
                onChange={setLayout}
                variant="field"
                ariaLabel="มุมมองเริ่มต้นของกระดาน"
                options={BOARD_LAYOUTS.map((l) => ({
                  value: l.id,
                  label: l.name,
                  icon: LAYOUT_SELECT_ICONS[l.id],
                }))}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">
                ความเป็นส่วนตัว
              </label>
              {isOwner ? (
                <Select
                  value={privacy}
                  onChange={setPrivacy}
                  variant="field"
                  ariaLabel="ความเป็นส่วนตัว"
                  options={[
                    { value: 'link', label: 'เพื่อนกลุ่ม (เพิ่มด้วยชื่อในระบบ)' },
                    { value: 'private', label: 'ส่วนตัว (เฉพาะฉันเท่านั้น)' },
                    { value: 'public', label: 'สาธารณะ (ทุกคนในระบบเข้าถึงได้)' },
                  ]}
                />
              ) : (
                <div>
                  <div className="h-10 px-3.5 rounded-xl border border-line bg-elevated/60 text-sm text-muted flex items-center justify-between gap-2 select-none">
                    <span className="truncate">{PRIVACY_LABELS[board.privacy]}</span>
                    <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </div>
                  <p className="text-[11px] text-muted mt-1">
                    เฉพาะเจ้าของกระดานเท่านั้นที่เปลี่ยนความเป็นส่วนตัวได้
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Post Interactions: Comments & Emoji Reactions */}
          <div className="p-4 rounded-2xl border border-line bg-elevated/45 space-y-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-ink">
                การโต้ตอบบนโพสต์
              </h4>
              <p className="text-[11.5px] text-muted mt-0.5">
                เลือกเปิดหรือปิดการแสดงความคิดเห็นและความรู้สึกอิโมจิบนการ์ดโพสต์ในกระดานนี้
              </p>
            </div>

            <div className="divide-y divide-line/70 rounded-xl border border-line/80 bg-surface/70 dark:bg-surface/40 overflow-hidden">
              <button
                type="button"
                role="switch"
                aria-checked={allowComments}
                onClick={() => setAllowComments((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-elevated/55 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/25"
              >
                <span className="flex items-start gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-elevated border border-line/70 flex items-center justify-center text-ink shrink-0 mt-0.5">
                    <MessageCircle className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 block">
                    <span className="block text-sm font-semibold text-ink leading-snug">
                      เปิดแสดงความคิดเห็น
                    </span>
                    <span className="block text-[11.5px] text-muted leading-snug mt-0.5">
                      แสดงปุ่มความคิดเห็นใต้โพสต์และอนุญาตให้สมาชิกคอมเมนต์โต้ตอบ
                    </span>
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                    allowComments
                      ? 'bg-neutral-900 border-neutral-900 dark:bg-white dark:border-white'
                      : 'bg-black/10 border-black/10 dark:bg-white/15 dark:border-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                      allowComments
                        ? 'translate-x-6 bg-white dark:bg-neutral-950'
                        : 'translate-x-1 bg-white dark:bg-neutral-300'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={allowReactions}
                onClick={() => setAllowReactions((v) => !v)}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-elevated/55 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink/25"
              >
                <span className="flex items-start gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-elevated border border-line/70 flex items-center justify-center text-ink shrink-0 mt-0.5">
                    <SmilePlus className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 block">
                    <span className="block text-sm font-semibold text-ink leading-snug">
                      เปิดแสดงความรู้สึกอิโมจิ
                    </span>
                    <span className="block text-[11.5px] text-muted leading-snug mt-0.5">
                      แสดงปุ่มอิโมจิความรู้สึกและจำนวนการกดบนการ์ดโพสต์และหน้าต่างรายละเอียด
                    </span>
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                    allowReactions
                      ? 'bg-neutral-900 border-neutral-900 dark:bg-white dark:border-white'
                      : 'bg-black/10 border-black/10 dark:bg-white/15 dark:border-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
                      allowReactions
                        ? 'translate-x-6 bg-white dark:bg-neutral-950'
                        : 'translate-x-1 bg-white dark:bg-neutral-300'
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>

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

          {/* Duplicate & Export */}
          {onOpenDuplicateExport && (
            <div className="p-4 rounded-2xl border border-line bg-elevated/45 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-ink">
                  ทำสำเนาและส่งออกกระดาน
                </h4>
                <p className="text-[11.5px] text-muted mt-0.5">
                  คัดลอกโครงสร้างไว้ใช้ซ้ำในเทอมหน้า หรือส่งออกสรุปเนื้อหาเป็น Markdown / PDF ไว้อ่านสอบ
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<CopyPlus className="w-3.5 h-3.5" />}
                  onClick={() => {
                    onPreviewBackground?.(null);
                    onClose();
                    onOpenDuplicateExport('duplicate');
                  }}
                >
                  ทำสำเนากระดาน
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<FileDown className="w-3.5 h-3.5" />}
                  onClick={() => {
                    onPreviewBackground?.(null);
                    onClose();
                    onOpenDuplicateExport('export');
                  }}
                >
                  ส่งออก / พิมพ์ PDF
                </Button>
              </div>
            </div>
          )}

          {/* Danger Zone (Board Owner Only) */}
          {isOwner && (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                พื้นที่อันตราย (Danger Zone)
              </h4>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<Archive className="w-3.5 h-3.5" />}
                  onClick={() => setConfirmAction('trash')}
                >
                  ย้ายไปถังขยะ
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => setConfirmAction('delete')}
                >
                  ลบกระดานถาวร
                </Button>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-line">
            <Button type="button" variant="outline" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={saving}>
              บันทึกการเปลี่ยนแปลง
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirmDanger}
        loading={actionLoading}
        title={
          confirmAction === 'trash'
            ? 'ย้ายกระดานไปที่ถังขยะ?'
            : 'ต้องการลบกระดานนี้อย่างถาวรใช่หรือไม่?'
        }
        message={
          confirmAction === 'trash'
            ? 'คุณสามารถกู้คืนกระดานนี้ได้ตลอดเวลาจากเมนูถังขยะในแดชบอร์ดของคุณ'
            : 'การดำเนินการนี้จะลบกระดาน โพสต์ ความคิดเห็น และการกดแสดงความรู้สึกทั้งหมดอย่างถาวร และไม่สามารถเรียกคืนได้'
        }
        confirmLabel={confirmAction === 'trash' ? 'ย้ายไปถังขยะ' : 'ลบถาวร'}
      />
    </>
  );
};
