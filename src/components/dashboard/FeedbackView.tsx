import React, { useMemo, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Clock,
  Lightbulb,
  MessageSquare,
  Send,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  deleteFeedbackReport,
  FeedbackCategory,
  FeedbackStatus,
  getFeedbackCategoryLabel,
  getFeedbackStatusLabel,
  submitFeedbackReport,
  updateFeedbackStatus,
} from '../../services/feedbackService';
import { formatFullDateTime, formatRelativeTime } from '../../utils/format';
import { Button } from '../ui/Button';
import { Avatar } from '../ui/Avatar';
import { openUserProfile } from '../profile/UserProfileModal';

const CATEGORIES: Array<{
  id: FeedbackCategory;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  activeCardClass: string;
  inactiveCardClass: string;
  activeIconClass: string;
  inactiveIconClass: string;
  pillClass: string;
}> = [
  {
    id: 'feature',
    label: 'เสนอฟีเจอร์ใหม่',
    desc: 'ไอเดียหรือความสามารถที่อยากให้เพิ่ม',
    icon: Lightbulb,
    activeCardClass:
      'bg-[#A67C37]/[0.08] dark:bg-[#D4B06A]/[0.10] border-[#A67C37]/50 dark:border-[#D4B06A]/50',
    inactiveCardClass:
      'bg-surface/60 border-line hover:bg-elevated/60 hover:border-[#A67C37]/30 dark:hover:border-[#D4B06A]/30',
    activeIconClass:
      'bg-[#A67C37]/18 dark:bg-[#D4B06A]/22 text-[#8C6526] dark:text-[#E2C282] ring-1 ring-inset ring-[#A67C37]/30 dark:ring-[#D4B06A]/35',
    inactiveIconClass:
      'bg-[#A67C37]/10 dark:bg-[#D4B06A]/12 text-[#A67C37] dark:text-[#D4B06A]',
    pillClass:
      'bg-[#A67C37]/10 dark:bg-[#D4B06A]/12 text-[#8C6526] dark:text-[#D4B06A] border-[#A67C37]/20 dark:border-[#D4B06A]/25',
  },
  {
    id: 'bug',
    label: 'รายงานปัญหา / บั๊ก',
    desc: 'แจ้งจุดผิดพลาดหรือส่วนที่ทำงานไม่ปกติ',
    icon: Bug,
    activeCardClass:
      'bg-[#A35757]/[0.08] dark:bg-[#D48A8A]/[0.10] border-[#A35757]/50 dark:border-[#D48A8A]/50',
    inactiveCardClass:
      'bg-surface/60 border-line hover:bg-elevated/60 hover:border-[#A35757]/30 dark:hover:border-[#D48A8A]/30',
    activeIconClass:
      'bg-[#A35757]/18 dark:bg-[#D48A8A]/22 text-[#8A4444] dark:text-[#E2A0A0] ring-1 ring-inset ring-[#A35757]/30 dark:ring-[#D48A8A]/35',
    inactiveIconClass:
      'bg-[#A35757]/10 dark:bg-[#D48A8A]/12 text-[#A35757] dark:text-[#D48A8A]',
    pillClass:
      'bg-[#A35757]/10 dark:bg-[#D48A8A]/12 text-[#8A4444] dark:text-[#D48A8A] border-[#A35757]/20 dark:border-[#D48A8A]/25',
  },
  {
    id: 'improvement',
    label: 'ปรับปรุงการใช้งาน',
    desc: 'ดีไซน์ ความเร็ว หรือประสบการณ์ใช้งาน',
    icon: SlidersHorizontal,
    activeCardClass:
      'bg-[#4F6D8F]/[0.08] dark:bg-[#8AA8CA]/[0.10] border-[#4F6D8F]/50 dark:border-[#8AA8CA]/50',
    inactiveCardClass:
      'bg-surface/60 border-line hover:bg-elevated/60 hover:border-[#4F6D8F]/30 dark:hover:border-[#8AA8CA]/30',
    activeIconClass:
      'bg-[#4F6D8F]/18 dark:bg-[#8AA8CA]/22 text-[#3D5978] dark:text-[#A0BCD9] ring-1 ring-inset ring-[#4F6D8F]/30 dark:ring-[#8AA8CA]/35',
    inactiveIconClass:
      'bg-[#4F6D8F]/10 dark:bg-[#8AA8CA]/12 text-[#4F6D8F] dark:text-[#8AA8CA]',
    pillClass:
      'bg-[#4F6D8F]/10 dark:bg-[#8AA8CA]/12 text-[#3D5978] dark:text-[#8AA8CA] border-[#4F6D8F]/20 dark:border-[#8AA8CA]/25',
  },
  {
    id: 'other',
    label: 'ข้อเสนอแนะอื่นๆ',
    desc: 'ความคิดเห็นทั่วไปหรือคำติชม',
    icon: MessageSquare,
    activeCardClass:
      'bg-[#825B8C]/[0.08] dark:bg-[#BA94C4]/[0.10] border-[#825B8C]/50 dark:border-[#BA94C4]/50',
    inactiveCardClass:
      'bg-surface/60 border-line hover:bg-elevated/60 hover:border-[#825B8C]/30 dark:hover:border-[#BA94C4]/30',
    activeIconClass:
      'bg-[#825B8C]/18 dark:bg-[#BA94C4]/22 text-[#6B4775] dark:text-[#CCAAD6] ring-1 ring-inset ring-[#825B8C]/30 dark:ring-[#BA94C4]/35',
    inactiveIconClass:
      'bg-[#825B8C]/10 dark:bg-[#BA94C4]/12 text-[#825B8C] dark:text-[#BA94C4]',
    pillClass:
      'bg-[#825B8C]/10 dark:bg-[#BA94C4]/12 text-[#6B4775] dark:text-[#BA94C4] border-[#825B8C]/20 dark:border-[#BA94C4]/25',
  },
];

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

const STATUS_ACTIVE_CLASS: Record<FeedbackStatus, string> = {
  open: 'bg-[#A67C37]/14 dark:bg-[#D4B06A]/16 text-[#8C6526] dark:text-[#D4B06A] border-[#A67C37]/30 dark:border-[#D4B06A]/30',
  reviewing:
    'bg-[#4F6D8F]/14 dark:bg-[#8AA8CA]/16 text-[#3D5978] dark:text-[#8AA8CA] border-[#4F6D8F]/30 dark:border-[#8AA8CA]/30',
  resolved:
    'bg-[#4D7A61]/14 dark:bg-[#84B399]/16 text-[#3B634D] dark:text-[#84B399] border-[#4D7A61]/30 dark:border-[#84B399]/30',
};

const RATING_LABELS: Record<number, string> = {
  1: 'ต้องปรับปรุงด่วน',
  2: 'พอใช้ได้',
  3: 'ดีปานกลาง',
  4: 'ใช้งานได้ดีมาก',
  5: 'ประทับใจสุดๆ',
};

const STATUS_OPTIONS: FeedbackStatus[] = ['open', 'reviewing', 'resolved'];

export const FeedbackView: React.FC = () => {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const ws = useWorkspace();

  const isOwner = profile?.role === 'owner';

  const [category, setCategory] = useState<FeedbackCategory>('feature');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');

  const q = ws.search.trim().toLowerCase();

  const baseReports = useMemo(() => {
    if (!profile) return [];
    return isOwner
      ? ws.feedbackReports
      : ws.feedbackReports.filter((r) => r.userId === profile.uid);
  }, [ws.feedbackReports, isOwner, profile]);

  const visibleReports = useMemo(() => {
    return baseReports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.userName.toLowerCase().includes(q) ||
        getFeedbackCategoryLabel(r.category).toLowerCase().includes(q)
      );
    });
  }, [baseReports, statusFilter, q]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      showToast({ type: 'info', title: 'กรุณาเข้าสู่ระบบก่อนส่งความคิดเห็น' });
      return;
    }
    if (!title.trim() || !description.trim()) {
      showToast({ type: 'warning', title: 'กรุณากรอกหัวข้อและรายละเอียดให้ครบถ้วน' });
      return;
    }

    setSubmitting(true);
    try {
      await submitFeedbackReport(
        {
          category,
          title,
          description,
          rating: rating > 0 ? rating : undefined,
        },
        profile
      );
      showToast({
        type: 'success',
        title: 'ส่งความคิดเห็นเรียบร้อยแล้ว',
        description: 'ขอบคุณที่ช่วยแนะนำและร่วมพัฒนา TackiPad ครับ',
      });
      setTitle('');
      setDescription('');
      setRating(0);
      setCategory('feature');
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ไม่สามารถส่งความคิดเห็นได้',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (reportId: string, nextStatus: FeedbackStatus) => {
    if (!isOwner) return;
    setBusyId(reportId);
    try {
      await updateFeedbackStatus(reportId, nextStatus, profile?.uid);
      showToast({
        type: 'success',
        title: `อัปเดตสถานะเป็น "${getFeedbackStatusLabel(nextStatus)}" แล้ว`,
      });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถอัปเดตสถานะได้' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (reportId: string) => {
    setBusyId(reportId);
    try {
      await deleteFeedbackReport(reportId, profile?.uid);
      showToast({ type: 'info', title: 'ลบรายการความคิดเห็นแล้ว' });
    } catch {
      showToast({ type: 'error', title: 'ไม่สามารถลบรายการได้' });
    } finally {
      setBusyId(null);
    }
  };

  const activeStars = hoverRating || rating;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-6 items-start section-enter">
      {/* Left Column: Feedback Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 rounded-3xl card-3d-static p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="text-base sm:text-lg font-display font-bold text-ink">
            เขียนข้อเสนอแนะหรือรายงานปัญหา
          </h2>
          <p className="text-xs sm:text-sm text-muted mt-0.5">
            ข้อมูลของคุณจะถูกส่งตรงถึงผู้พัฒนาเพื่อนำไปปรับปรุง TackiPad ให้ดีขึ้น
          </p>
        </div>

        {/* Category Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-ink">ประเภทเรื่อง</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {CATEGORIES.map((item) => {
              const Icon = item.icon;
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${
                    active ? item.activeCardClass : item.inactiveCardClass
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                      active ? item.activeIconClass : item.inactiveIconClass
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink leading-snug">
                      {item.label}
                    </span>
                    <span className="block text-xs text-muted mt-0.5 leading-snug">
                      {item.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Title */}
        <div className="space-y-1.5">
          <label htmlFor="feedback-page-title" className="block text-xs font-semibold text-ink">
            หัวข้อ <span className="text-rose-500">*</span>
          </label>
          <input
            id="feedback-page-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
            placeholder={
              category === 'bug'
                ? 'เช่น เปิดหน้าต่างดูโพสต์บนมือถือแล้วเลื่อนไม่สุด'
                : 'เช่น อยากให้เพิ่มปุ่มจัดเรียงโพสต์ตามความรู้สึก'
            }
            className="w-full h-11 px-3.5 rounded-xl field-3d text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="feedback-page-description"
              className="block text-xs font-semibold text-ink"
            >
              รายละเอียดเพิ่มเติม <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-muted tabular-nums">
              {description.length}/1000
            </span>
          </div>
          <textarea
            id="feedback-page-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            rows={5}
            required
            placeholder="อธิบายสิ่งที่พบ ขั้นตอนที่เกิดปัญหา หรือสิ่งที่อยากให้พัฒนาเพิ่มเติม..."
            className="w-full p-3.5 rounded-xl field-3d text-sm text-ink placeholder:text-muted/70 focus:outline-none resize-none leading-relaxed"
          />
        </div>

        {/* Optional Satisfaction Rating */}
        <div
          className={`p-3.5 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            activeStars > 0
              ? 'border-[#A67C37]/30 dark:border-[#D4B06A]/30 bg-[#A67C37]/[0.05] dark:bg-[#D4B06A]/[0.06]'
              : 'border-line/80 bg-surface/60'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-ink">
              ความพึงพอใจโดยรวมต่อ TackiPad (ไม่บังคับ)
            </p>
            <p
              className={`text-[11px] mt-0.5 ${
                activeStars > 0
                  ? 'text-[#8C6526] dark:text-[#D4B06A] font-medium'
                  : 'text-muted'
              }`}
            >
              {activeStars > 0
                ? `${activeStars} / 5 ดาว · ${RATING_LABELS[activeStars]}`
                : 'แตะเพื่อให้คะแนนประสบการณ์ใช้งาน'}
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1"
            onMouseLeave={() => setHoverRating(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStars;
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverRating(star)}
                  onClick={() => setRating((prev) => (prev === star ? 0 : star))}
                  aria-label={`ให้คะแนน ${star} ดาว`}
                  className="p-1 rounded-lg hover:bg-[#A67C37]/10 dark:hover:bg-[#D4B06A]/12 transition-transform hover:scale-105 active:scale-90"
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      filled
                        ? 'fill-[#D4B06A] text-[#A67C37] dark:fill-[#D4B06A] dark:text-[#D4B06A]'
                        : 'text-muted/45 hover:text-[#A67C37]/70 dark:hover:text-[#D4B06A]/70'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Submit */}
        <div className="pt-2 border-t border-line/60 flex items-center justify-end">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={submitting}
            disabled={!title.trim() || !description.trim()}
            icon={<Send className="w-4 h-4" />}
          >
            ส่งความคิดเห็น
          </Button>
        </div>
      </form>

      {/* Right Column: Live Submitted History / Owner Inbox */}
      <section className="lg:col-span-5 rounded-3xl card-3d-static p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-muted shrink-0" />
            <h2 className="text-base font-display font-bold text-ink truncate">
              {isOwner ? 'รายการที่ได้รับทั้งหมด' : 'ประวัติที่ฉันส่ง'}
            </h2>
            <span className="min-w-[22px] text-center text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums">
              {baseReports.length}
            </span>
          </div>
        </div>

        {/* Status Filter Chips */}
        {baseReports.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['all', ...STATUS_OPTIONS] as const).map((st) => {
              const active = statusFilter === st;
              const activeCls =
                st === 'all'
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-transparent'
                  : STATUS_ACTIVE_CLASS[st];
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold border transition-all ${
                    active
                      ? activeCls
                      : 'bg-surface text-muted border-line hover:text-ink hover:bg-elevated'
                  }`}
                >
                  {st === 'all' ? 'ทั้งหมด' : getFeedbackStatusLabel(st)}
                </button>
              );
            })}
          </div>
        )}

        {visibleReports.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-line space-y-2">
            <MessageSquare className="w-7 h-7 mx-auto text-muted/60" />
            <p className="text-sm font-semibold text-ink">
              {baseReports.length === 0
                ? isOwner
                  ? 'ยังไม่มีรายงานหรือความคิดเห็นที่ส่งเข้ามา'
                  : 'คุณยังไม่เคยส่งความคิดเห็น'
                : 'ไม่พบรายการในสถานะนี้'}
            </p>
            <p className="text-xs text-muted leading-relaxed">
              {baseReports.length === 0
                ? 'เมื่อส่งความคิดเห็นแล้ว รายการและสถานะการดำเนินการจะแสดงที่นี่ทันที'
                : 'ลองเปลี่ยนตัวกรองสถานะด้านบนเพื่อดูรายการอื่น'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleReports.map((report) => {
              const canDelete = isOwner || report.userId === profile?.uid;
              const isBusy = busyId === report.id;
              return (
                <div
                  key={report.id}
                  className="p-4 rounded-2xl border border-line/80 bg-surface/75 dark:bg-[#232323]/75 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          openUserProfile({
                            userId: report.userId,
                            displayName: report.userName,
                            photoURL: report.userPhoto,
                          })
                        }
                        title={`ดูโปรไฟล์ของ ${report.userName}`}
                        className="shrink-0 rounded-full hover:opacity-90 active:scale-95 transition-transform focus:outline-none"
                      >
                        <Avatar
                          name={report.userName}
                          src={report.userPhoto}
                          size="sm"
                        />
                      </button>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              openUserProfile({
                                userId: report.userId,
                                displayName: report.userName,
                                photoURL: report.userPhoto,
                              })
                            }
                            className="text-xs font-semibold text-ink truncate hover:underline text-left"
                          >
                            {report.userName}
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              CATEGORY_MAP.get(report.category)?.pillClass ||
                              'bg-elevated border-line text-muted'
                            }`}
                          >
                            {getFeedbackCategoryLabel(report.category)}
                          </span>
                          {report.rating ? (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#8C6526] dark:text-[#D4B06A] tabular-nums">
                              <Star className="w-3 h-3 fill-[#D4B06A] text-[#A67C37] dark:fill-[#D4B06A] dark:text-[#D4B06A]" />
                              {report.rating}
                            </span>
                          ) : null}
                        </div>
                        <p
                          className="text-[11px] text-muted mt-0.5"
                          title={formatFullDateTime(report.createdAt)}
                        >
                          {formatRelativeTime(report.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isOwner && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${STATUS_ACTIVE_CLASS[report.status]}`}
                        >
                          {report.status === 'resolved' && (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {getFeedbackStatusLabel(report.status)}
                        </span>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(report.id)}
                          aria-label="ลบความคิดเห็น"
                          title="ลบรายการนี้"
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-rose-500 hover:bg-elevated transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-display font-bold text-ink leading-snug break-words">
                      {report.title}
                    </h4>
                    <p className="text-xs text-ink/85 whitespace-pre-wrap break-words leading-relaxed">
                      {report.description}
                    </p>
                  </div>

                  {isOwner && (
                    <div className="pt-2 border-t border-line/60 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] text-muted">สถานะ:</span>
                      <div className="inline-flex items-center gap-1 flex-wrap">
                        {STATUS_OPTIONS.map((st) => {
                          const active = report.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(report.id, st)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-all disabled:opacity-50 ${
                                active
                                  ? STATUS_ACTIVE_CLASS[st]
                                  : 'bg-surface text-muted border-line hover:text-ink hover:bg-elevated'
                              }`}
                            >
                              {getFeedbackStatusLabel(st)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
