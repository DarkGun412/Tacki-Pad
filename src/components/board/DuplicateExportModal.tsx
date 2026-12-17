import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CopyPlus,
  Eye,
  FileDown,
  FileText,
  Folder as FolderIcon,
  Globe,
  Layers,
  Loader2,
  Lock,
  Printer,
  Sparkles,
  Users,
} from 'lucide-react';
import { Board, Folder, Post, PrivacyLevel } from '../../types';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { BoardIcon } from '../ui/BoardIcon';
import { duplicateBoard } from '../../services/boardService';
import { fetchBoardPostsOnce } from '../../services/postService';
import {
  BoardExportOptions,
  DEFAULT_EXPORT_OPTIONS,
  buildBoardMarkdown,
  downloadMarkdownFile,
  printBoardAsPdf,
} from '../../utils/boardExport';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

export type DuplicateExportTab = 'duplicate' | 'export';

interface DuplicateExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  board: Board;
  /** Pre-loaded posts when opened inside a board workspace; auto-fetched on demand when omitted (e.g. Dashboard). */
  posts?: Post[];
  /** Current user's private folders for selecting duplicate destination. */
  folders?: Folder[];
  initialTab?: DuplicateExportTab;
  onDuplicated?: (newBoardId: string) => void;
}

const ToggleChip: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  count?: number;
  disabled?: boolean;
}> = ({ checked, onChange, label, count, disabled = false }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`h-8 px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-all select-none ${
      disabled
        ? 'opacity-45 cursor-not-allowed bg-elevated/60 text-muted border border-line/60'
        : checked
        ? 'pill-3d text-ink font-semibold'
        : 'text-muted hover:text-ink bg-elevated/50 hover:bg-elevated border border-line/70'
    }`}
  >
    <span
      aria-hidden="true"
      className={`w-3.5 h-3.5 rounded-[5px] flex items-center justify-center transition-colors ${
        checked
          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
          : 'border border-muted/45 bg-transparent'
      }`}
    >
      {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
    </span>
    <span>{label}</span>
    {typeof count === 'number' && (
      <span className="text-[10.5px] opacity-65 tabular-nums">({count})</span>
    )}
  </button>
);

export const DuplicateExportModal: React.FC<DuplicateExportModalProps> = ({
  isOpen,
  onClose,
  board,
  posts: providedPosts,
  folders = [],
  initialTab = 'duplicate',
  onDuplicated,
}) => {
  const { profile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<DuplicateExportTab>(initialTab);
  const [fetchedPosts, setFetchedPosts] = useState<Post[] | null>(null);
  const [loadingPosts, setLoadingPosts] = useState(false);

  // Duplicate form state
  const [copyTitle, setCopyTitle] = useState(`${board.title} (สำเนา)`);
  const [copyMode, setCopyMode] = useState<'structure' | 'full'>('structure');
  const [dupRegular, setDupRegular] = useState(true);
  const [dupTimeline, setDupTimeline] = useState(true);
  const [dupCalendar, setDupCalendar] = useState(true);
  const [dupPrivacy, setDupPrivacy] = useState<PrivacyLevel>('private');
  const [dupFolderId, setDupFolderId] = useState<string>(
    profile?.uid && board.ownerId === profile.uid && board.folderId ? board.folderId : '__root__'
  );
  const [duplicating, setDuplicating] = useState(false);

  // Export state
  const [exportOpts, setExportOpts] = useState<BoardExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const [showPreview, setShowPreview] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [printing, setPrinting] = useState(false);

  // Reset modal state on open
  useEffect(() => {
    if (!isOpen) return;
    setTab(profile ? initialTab : 'export');
    setCopyTitle(`${board.title} (สำเนา)`);
    setCopyMode('structure');
    setDupRegular(true);
    setDupTimeline(true);
    setDupCalendar(true);
    setDupPrivacy('private');
    setDupFolderId(
      profile?.uid && board.ownerId === profile.uid && board.folderId ? board.folderId : '__root__'
    );
    setExportOpts({
      ...DEFAULT_EXPORT_OPTIONS,
      groupByColumn: (board.columns || []).length > 0,
    });
    setShowPreview(false);
    setCopiedMd(false);
  }, [isOpen, board.id, board.title, board.ownerId, board.folderId, board.columns, initialTab, profile]);

  // Fetch posts on demand when launched from Dashboard (where posts are not already subscribed)
  useEffect(() => {
    if (!isOpen) return;
    if (providedPosts !== undefined) {
      setFetchedPosts(null);
      setLoadingPosts(false);
      return;
    }
    let cancelled = false;
    setLoadingPosts(true);
    fetchBoardPostsOnce(board.id)
      .then((list) => {
        if (!cancelled) setFetchedPosts(list);
      })
      .catch(() => {
        if (!cancelled) setFetchedPosts([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingPosts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, board.id, providedPosts]);

  const effectivePosts = providedPosts ?? fetchedPosts ?? [];

  const counts = useMemo(() => {
    let regular = 0;
    let timeline = 0;
    let calendar = 0;
    let images = 0;
    for (const p of effectivePosts) {
      if (p.isCalendarNote) calendar += 1;
      else if (p.isTimelineNote) timeline += 1;
      else regular += 1;
      if (
        p.mediaUrl &&
        (p.type === 'image' ||
          /^data:image\//i.test(p.mediaUrl) ||
          /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(p.mediaUrl))
      ) {
        images += 1;
      }
    }
    return {
      total: effectivePosts.length,
      regular,
      timeline,
      calendar,
      images,
      columns: (board.columns || []).filter((c) => c.trim().length > 0).length,
      milestones: (board.milestones || []).length,
    };
  }, [effectivePosts, board.columns, board.milestones]);

  const folderOptions = useMemo(() => {
    const owned = folders.filter((f) => f.ownerId === profile?.uid);
    const byParent = new Map<string | null, Folder[]>();
    owned.forEach((f) => {
      const key = f.parentId ?? null;
      const list = byParent.get(key) || [];
      list.push(f);
      byParent.set(key, list);
    });
    const rows: Array<{ value: string; label: string; icon?: React.ReactNode }> = [
      { value: '__root__', label: 'ไม่มีโฟลเดอร์ (พื้นที่ทำงานหลัก)' },
    ];
    const visit = (parentId: string | null, depth: number) => {
      const list = (byParent.get(parentId) || []).sort((a, b) => a.order - b.order);
      list.forEach((f) => {
        const prefix = depth > 0 ? `${'— '.repeat(Math.min(3, depth))}` : '';
        rows.push({
          value: f.id,
          label: `${prefix}${f.name}`,
          icon: <FolderIcon className="w-3.5 h-3.5 text-muted" />,
        });
        visit(f.id, depth + 1);
      });
    };
    visit(null, 0);
    return rows;
  }, [folders, profile?.uid]);

  const selectedExportCount =
    (exportOpts.includeRegularPosts ? counts.regular : 0) +
    (exportOpts.includeTimelineNotes ? counts.timeline : 0) +
    (exportOpts.includeCalendarNotes ? counts.calendar : 0);

  const markdownOutput = useMemo(() => {
    if (tab !== 'export' || (!showPreview && !copiedMd)) return '';
    return buildBoardMarkdown(board, effectivePosts, exportOpts);
  }, [tab, showPreview, copiedMd, board, effectivePosts, exportOpts]);

  const handleDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      showToast({ type: 'info', title: 'กรุณาเข้าสู่ระบบก่อนทำสำเนากระดาน' });
      return;
    }
    const cleanTitle = copyTitle.trim();
    if (!cleanTitle) return;

    setDuplicating(true);
    try {
      const includeFull = copyMode === 'full';
      const result = await duplicateBoard(board, profile, {
        title: cleanTitle,
        includeRegularPosts: includeFull && dupRegular,
        includeTimelineNotes: includeFull && dupTimeline,
        includeCalendarNotes: includeFull && dupCalendar,
        privacy: dupPrivacy,
        folderId: dupFolderId === '__root__' ? null : dupFolderId,
        sourcePosts: providedPosts !== undefined ? providedPosts : fetchedPosts ?? undefined,
      });

      showToast({
        type: 'success',
        title: `ทำสำเนากระดาน "${cleanTitle}" แล้ว`,
        description:
          result.copiedPostCount > 0
            ? `คัดลอกโครงสร้างและเนื้อหา ${result.copiedPostCount} รายการเรียบร้อย`
            : 'คัดลอกโครงสร้างกระดานเปล่าพร้อมใช้งานใหม่แล้ว',
      });
      onClose();
      onDuplicated?.(result.boardId);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ทำสำเนากระดานไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setDuplicating(false);
    }
  };

  const handleDownloadMarkdown = () => {
    try {
      const md = buildBoardMarkdown(board, effectivePosts, exportOpts);
      const filename = downloadMarkdownFile(board, md);
      showToast({
        type: 'success',
        title: 'ดาวน์โหลดไฟล์ Markdown แล้ว',
        description: filename,
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถสร้างไฟล์ Markdown ได้' });
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      const md = buildBoardMarkdown(board, effectivePosts, exportOpts);
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      showToast({ type: 'success', title: 'คัดลอก Markdown ลงคลิปบอร์ดแล้ว', duration: 2400 });
      window.setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถคัดลอกลงคลิปบอร์ดได้' });
    }
  };

  const handlePrintPdf = async () => {
    setPrinting(true);
    try {
      await printBoardAsPdf(board, effectivePosts, exportOpts);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถเปิดหน้าต่างพิมพ์ได้',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setPrinting(false);
    }
  };

  const selectedDupCount =
    copyMode === 'structure'
      ? 0
      : (dupRegular ? counts.regular : 0) +
        (dupTimeline ? counts.timeline : 0) +
        (dupCalendar ? counts.calendar : 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="ทำสำเนา / ส่งออกกระดาน"
      subtitle="คัดลอกโครงสร้างไว้ใช้ซ้ำ หรือส่งออกสรุปเนื้อหาเป็น Markdown / PDF ไว้อ่านสอบ"
      size="lg"
    >
      <div className="space-y-5">
        {/* Source board badge */}
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-elevated/60 border border-line/70">
          <span className="w-10 h-10 rounded-xl pill-3d flex items-center justify-center shrink-0">
            <BoardIcon name={board.icon} className="w-5 h-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold text-sm text-ink truncate">{board.title}</p>
            <p className="text-xs text-muted mt-0.5 flex items-center gap-1.5 flex-wrap">
              {loadingPosts ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  กำลังอ่านรายการโพสต์...
                </span>
              ) : (
                <>
                  <span>{counts.total} รายการ</span>
                  {counts.columns > 0 && <span>· {counts.columns} คอลัมน์</span>}
                  {counts.milestones > 0 && <span>· {counts.milestones} ป้ายขั้นตอน</span>}
                </>
              )}
            </p>
          </div>
        </div>

        {/* Segmented Tab Switcher */}
        <div
          role="tablist"
          aria-label="เลือกโหมดการจัดการกระดาน"
          className="grid grid-cols-2 p-1 rounded-xl field-3d gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'duplicate'}
            onClick={() => setTab('duplicate')}
            className={`h-9 px-3 rounded-lg text-xs sm:text-[13px] font-display inline-flex items-center justify-center gap-1.5 transition-all ${
              tab === 'duplicate'
                ? 'pill-3d text-ink font-bold'
                : 'text-muted hover:text-ink font-medium'
            }`}
          >
            <CopyPlus className="w-4 h-4 shrink-0" />
            <span>ทำสำเนากระดาน</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'export'}
            onClick={() => setTab('export')}
            className={`h-9 px-3 rounded-lg text-xs sm:text-[13px] font-display inline-flex items-center justify-center gap-1.5 transition-all ${
              tab === 'export'
                ? 'pill-3d text-ink font-bold'
                : 'text-muted hover:text-ink font-medium'
            }`}
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>ส่งออก / พิมพ์ PDF</span>
          </button>
        </div>

        {/* ==================== TAB 1: DUPLICATE ==================== */}
        {tab === 'duplicate' && (
          <form key="dup-tab" onSubmit={handleDuplicate} className="space-y-4 tab-enter">
            {!profile ? (
              <div className="p-4 rounded-2xl border border-line bg-elevated/50 text-center space-y-1.5">
                <p className="text-sm font-semibold text-ink">ต้องเข้าสู่ระบบเพื่อทำสำเนากระดาน</p>
                <p className="text-xs text-muted">
                  คุณยังสามารถสลับไปแท็บ &ldquo;ส่งออก / พิมพ์ PDF&rdquo; เพื่อดาวน์โหลดเนื้อหากระดานนี้ได้เลย
                </p>
              </div>
            ) : (
              <>
                <Input
                  label="ชื่อกระดานใหม่"
                  value={copyTitle}
                  onChange={(e) => setCopyTitle(e.target.value)}
                  placeholder="เช่น วิชาเดิม (เทอม 2)"
                  required
                />

                {/* Copy mode option cards */}
                <div className="space-y-2">
                  <span className="block text-sm font-medium text-ink">สิ่งที่ต้องการคัดลอก</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCopyMode('structure')}
                      aria-pressed={copyMode === 'structure'}
                      className={`p-3.5 rounded-2xl text-left transition-all ${
                        copyMode === 'structure' ? 'option-3d-active' : 'option-3d'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-display font-bold text-ink">
                          <Layers className="w-4 h-4 shrink-0" />
                          <span>เฉพาะโครงสร้าง</span>
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-elevated text-muted">
                          ใช้เทอมหน้า
                        </span>
                      </div>
                      <p className="text-[11.5px] text-muted leading-relaxed">
                        เก็บคอลัมน์, ป้ายขั้นตอน, พื้นหลัง, ไอคอน และแท็ก เริ่มกระดานเปล่าพร้อมใช้งานใหม่
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCopyMode('full')}
                      aria-pressed={copyMode === 'full'}
                      className={`p-3.5 rounded-2xl text-left transition-all ${
                        copyMode === 'full' ? 'option-3d-active' : 'option-3d'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-display font-bold text-ink">
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>พร้อมเนื้อหาทั้งหมด</span>
                        </span>
                        {!loadingPosts && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums">
                            {counts.total} รายการ
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-muted leading-relaxed">
                        คัดลอกโครงสร้างพร้อมโพสต์ โค้ด รูปภาพ ลิงก์ และโน้ต (ไม่รวมแชทและคอมเมนต์เดิม)
                      </p>
                    </button>
                  </div>

                  {/* Fine-grained post category filters when copying content */}
                  {copyMode === 'full' && (counts.timeline > 0 || counts.calendar > 0) && (
                    <div className="pt-1.5 flex flex-wrap items-center gap-1.5">
                      <ToggleChip
                        checked={dupRegular}
                        onChange={setDupRegular}
                        label="โพสต์หลัก"
                        count={counts.regular}
                        disabled={counts.regular === 0}
                      />
                      {counts.timeline > 0 && (
                        <ToggleChip
                          checked={dupTimeline}
                          onChange={setDupTimeline}
                          label="โน้ตป้ายขั้นตอน"
                          count={counts.timeline}
                        />
                      )}
                      {counts.calendar > 0 && (
                        <ToggleChip
                          checked={dupCalendar}
                          onChange={setDupCalendar}
                          label="โน้ตปฏิทิน"
                          count={counts.calendar}
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* Privacy & Destination Folder */}
                <div
                  className={`grid grid-cols-1 ${
                    folderOptions.length > 1 ? 'sm:grid-cols-2' : ''
                  } gap-3.5`}
                >
                  <div>
                    <label className="block text-sm font-medium text-ink mb-1.5">
                      ความเป็นส่วนตัวของสำเนา
                    </label>
                    <Select
                      value={dupPrivacy}
                      onChange={setDupPrivacy}
                      variant="field"
                      ariaLabel="ความเป็นส่วนตัวของสำเนา"
                      options={[
                        {
                          value: 'private',
                          label: 'ส่วนตัว (เฉพาะฉันเท่านั้น)',
                          icon: <Lock className="w-3.5 h-3.5 text-muted" />,
                        },
                        {
                          value: 'link',
                          label: 'เพื่อนกลุ่ม (เพิ่มสมาชิกทีหลัง)',
                          icon: <Users className="w-3.5 h-3.5 text-muted" />,
                        },
                        {
                          value: 'public',
                          label: 'สาธารณะ (ทุกคนเข้าถึงได้)',
                          icon: <Globe className="w-3.5 h-3.5 text-muted" />,
                        },
                      ]}
                    />
                  </div>

                  {folderOptions.length > 1 && (
                    <div>
                      <label className="block text-sm font-medium text-ink mb-1.5">
                        บันทึกไว้ในโฟลเดอร์
                      </label>
                      <Select
                        value={dupFolderId}
                        onChange={setDupFolderId}
                        variant="field"
                        ariaLabel="บันทึกไว้ในโฟลเดอร์"
                        options={folderOptions}
                      />
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-muted leading-relaxed">
                  สำเนาที่สร้างใหม่จะเป็นของคุณโดยสมบูรณ์ และจะไม่คัดลอกรายชื่อสมาชิกเดิมหรือข้อความแชทไปด้วย
                </p>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
                  <Button type="button" variant="outline" onClick={onClose} disabled={duplicating}>
                    ยกเลิก
                  </Button>
                  <Button
                    type="submit"
                    loading={duplicating}
                    disabled={!copyTitle.trim() || (copyMode === 'full' && loadingPosts)}
                    icon={<CopyPlus className="w-4 h-4" />}
                  >
                    {copyMode === 'full' && selectedDupCount > 0
                      ? `สร้างสำเนา (${selectedDupCount} รายการ)`
                      : 'สร้างสำเนาและเปิดดู'}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}

        {/* ==================== TAB 2: EXPORT & PDF ==================== */}
        {tab === 'export' && (
          <div key="exp-tab" className="space-y-4 tab-enter">
            {/* Scope & Formatting Chips */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">เนื้อหาและรูปแบบที่จะส่งออก</span>
                {!loadingPosts && (
                  <span className="text-[11px] text-muted tabular-nums">
                    เลือกแล้ว {selectedExportCount} รายการ
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <ToggleChip
                  checked={exportOpts.includeRegularPosts}
                  onChange={(v) => setExportOpts((o) => ({ ...o, includeRegularPosts: v }))}
                  label="โพสต์หลัก"
                  count={counts.regular}
                  disabled={counts.regular === 0}
                />
                {counts.timeline > 0 && (
                  <ToggleChip
                    checked={exportOpts.includeTimelineNotes}
                    onChange={(v) => setExportOpts((o) => ({ ...o, includeTimelineNotes: v }))}
                    label="ป้ายขั้นตอน"
                    count={counts.timeline}
                  />
                )}
                {counts.calendar > 0 && (
                  <ToggleChip
                    checked={exportOpts.includeCalendarNotes}
                    onChange={(v) => setExportOpts((o) => ({ ...o, includeCalendarNotes: v }))}
                    label="โน้ตปฏิทิน"
                    count={counts.calendar}
                  />
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {counts.columns > 0 && exportOpts.includeRegularPosts && (
                  <ToggleChip
                    checked={exportOpts.groupByColumn}
                    onChange={(v) => setExportOpts((o) => ({ ...o, groupByColumn: v }))}
                    label="จัดกลุ่มตามคอลัมน์"
                  />
                )}
                <ToggleChip
                  checked={exportOpts.includeToc}
                  onChange={(v) => setExportOpts((o) => ({ ...o, includeToc: v }))}
                  label="สารบัญหัวข้อ (PDF)"
                />
                {counts.images > 0 && (
                  <ToggleChip
                    checked={exportOpts.includeImages}
                    onChange={(v) => setExportOpts((o) => ({ ...o, includeImages: v }))}
                    label="รวมรูปภาพ"
                    count={counts.images}
                  />
                )}
                <ToggleChip
                  checked={exportOpts.includeMetadata}
                  onChange={(v) => setExportOpts((o) => ({ ...o, includeMetadata: v }))}
                  label="ชื่อผู้โพสต์ & วันที่"
                />
              </div>
            </div>

            {/* Two Primary Export Format Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl option-3d flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-sm font-display font-bold text-ink">
                    <span className="w-8 h-8 rounded-xl pill-3d flex items-center justify-center shrink-0">
                      <Printer className="w-4 h-4" />
                    </span>
                    <span>พิมพ์ / บันทึกเป็น PDF</span>
                  </div>
                  <p className="text-[11.5px] text-muted leading-relaxed pt-1">
                    จัดหน้า A4 สะอาดตา แยกคอลัมน์ โค้ด รูปภาพ และแถบสีโพสต์ เหมาะสำหรับอ่านสอบหรือแจกเพื่อน
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  loading={printing}
                  disabled={loadingPosts}
                  icon={<Printer className="w-3.5 h-3.5" />}
                  onClick={handlePrintPdf}
                  className="w-full justify-center"
                >
                  เปิดหน้าพิมพ์ / PDF
                </Button>
              </div>

              <div className="p-4 rounded-2xl option-3d flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-sm font-display font-bold text-ink">
                    <span className="w-8 h-8 rounded-xl pill-3d flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <span>ไฟล์ Markdown (.md)</span>
                  </div>
                  <p className="text-[11.5px] text-muted leading-relaxed pt-1">
                    โครงสร้างหัวข้อ ลิสต์ และโค้ดครบถ้วน นำไปเปิดต่อใน Notion, Obsidian หรือสรุปกับ AI ได้ทันที
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingPosts}
                    icon={<FileDown className="w-3.5 h-3.5" />}
                    onClick={handleDownloadMarkdown}
                    className="flex-1 justify-center"
                  >
                    ดาวน์โหลด .md
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingPosts}
                    aria-label="คัดลอก Markdown"
                    icon={copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    onClick={handleCopyMarkdown}
                    className="!px-2.5 shrink-0"
                  />
                </div>
              </div>
            </div>

            {/* Collapsible Markdown Live Preview */}
            <div className="rounded-2xl border border-line/80 overflow-hidden bg-elevated/35">
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-muted hover:text-ink transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>ดูตัวอย่าง Markdown ก่อนส่งออก</span>
                </span>
                {showPreview ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showPreview && (
                <div className="border-t border-line/70 bg-surface/80 p-3 max-h-52 overflow-y-auto">
                  {loadingPosts ? (
                    <div className="flex items-center justify-center py-6 text-xs text-muted gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>กำลังโหลดเนื้อหา...</span>
                    </div>
                  ) : (
                    <pre className="text-[11px] leading-relaxed font-mono text-ink/90 whitespace-pre-wrap break-words m-0">
                      {markdownOutput}
                    </pre>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
              <p className="text-[11px] text-muted">
                ทิป: ในหน้าพิมพ์ เลือกปลายทางเป็น &ldquo;บันทึกเป็น PDF (Save as PDF)&rdquo;
              </p>
              <Button type="button" variant="outline" onClick={onClose}>
                ปิด
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
