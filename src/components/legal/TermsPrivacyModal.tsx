import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Cloud,
  Eye,
  FileText,
  LogOut,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DEVELOPER_ACCESS_HIGHLIGHT,
  hasAcceptedCurrentTerms,
  LEGAL_POLICY_SECTIONS,
  LEGAL_TERMS_UPDATED_LABEL,
  LEGAL_TERMS_VERSION,
  OPEN_TERMS_PREVIEW_EVENT,
  OPEN_TERMS_VIEW_EVENT,
  openTermsViewer,
} from '../../config/legalTerms';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { Button } from '../ui/Button';

const SECTION_ICONS: Record<string, React.FC<{ className?: string }>> = {
  visibility: Eye,
  'data-storage': Cloud,
  'acceptable-use': Scale,
  'service-limits': ShieldCheck,
  'user-rights': UserCheck,
};

/* -------------------------------------------------------------------------- */
/*  Shared Policy Content (Used in Modal, Settings tab, and /terms Page)      */
/* -------------------------------------------------------------------------- */

export const TermsPolicyContent: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Prominent Developer Data Access Disclosure Callout */}
      <div className="rounded-2xl border border-amber-500/35 dark:border-amber-400/30 bg-amber-500/[0.08] dark:bg-amber-400/[0.08] p-4 sm:p-5 space-y-2.5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 flex items-center justify-center shrink-0 mt-0.5">
            <ShieldAlert className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
              {DEVELOPER_ACCESS_HIGHLIGHT.badge}
            </span>
            <h3 className="text-sm sm:text-[15px] font-display font-bold text-ink leading-snug">
              {DEVELOPER_ACCESS_HIGHLIGHT.title}
            </h3>
            <p className="text-xs sm:text-[13px] text-ink/85 leading-relaxed">
              {DEVELOPER_ACCESS_HIGHLIGHT.description}
            </p>
            <div className="pt-1.5 mt-1.5 border-t border-amber-500/20 text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed font-medium">
              คำแนะนำ: {DEVELOPER_ACCESS_HIGHLIGHT.recommendation}
            </div>
          </div>
        </div>
      </div>

      {/* Structured Policy Sections */}
      <div className="space-y-3">
        {LEGAL_POLICY_SECTIONS.map((section) => {
          const Icon = SECTION_ICONS[section.id] || FileText;
          return (
            <section
              key={section.id}
              className="rounded-2xl border border-line/80 bg-surface/65 dark:bg-white/[0.025] p-4 space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-elevated border border-line/70 text-ink flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10.5px] font-code font-semibold text-muted">
                      ข้อ {section.number}
                    </span>
                    <h4 className="text-xs sm:text-sm font-display font-bold text-ink">
                      {section.title}
                    </h4>
                  </div>
                  <p className="text-[11.5px] text-muted mt-0.5">{section.summary}</p>
                </div>
              </div>

              <ul className="space-y-1.5 pl-1">
                {section.bullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs sm:text-[13px] text-ink/85 leading-relaxed"
                  >
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-neutral-400 dark:bg-neutral-500 shrink-0 mt-[7px]"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <p className="text-[11px] text-muted text-center pt-1">
        อัปเดตล่าสุดเมื่อ {LEGAL_TERMS_UPDATED_LABEL} · เวอร์ชันข้อตกลง{' '}
        <span className="font-code">{LEGAL_TERMS_VERSION}</span>
      </p>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Compact Reusable Consent Checkbox (AuthPage & JoinWorkspacePage)          */
/* -------------------------------------------------------------------------- */

interface TermsConsentCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  highlightError?: boolean;
}

export const TermsConsentCheckbox: React.FC<TermsConsentCheckboxProps> = ({
  checked,
  onChange,
  highlightError = false,
}) => {
  return (
    <div
      className={`rounded-2xl border px-3.5 py-3 transition-colors ${
        highlightError && !checked
          ? 'border-rose-500/45 bg-rose-500/[0.06]'
          : checked
          ? 'border-black/15 dark:border-white/15 bg-elevated/60'
          : 'border-line/80 bg-elevated/40 hover:border-black/20 dark:hover:border-white/20'
      }`}
    >
      <label className="flex items-start gap-2.5 cursor-pointer select-none group">
        <span className="relative mt-0.5 shrink-0">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="peer sr-only"
          />
          <span
            className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-all ${
              checked
                ? 'bg-neutral-900 border-neutral-900 text-white dark:bg-white dark:border-white dark:text-neutral-950 shadow-xs'
                : 'border-black/25 dark:border-white/25 bg-surface group-hover:border-ink/60'
            }`}
          >
            {checked && <Check className="w-3 h-3 stroke-[3]" />}
          </span>
        </span>
        <span className="text-[11.5px] text-muted leading-relaxed">
          ฉันยอมรับ{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openTermsViewer();
            }}
            className="font-semibold text-ink underline decoration-ink/35 underline-offset-2 hover:decoration-ink transition-colors"
          >
            ข้อกำหนดและข้อตกลงการใช้งาน
          </button>{' '}
          และรับทราบว่าข้อมูลในระบบยังมี{' '}
          <span className="font-medium text-amber-700 dark:text-amber-300">
            ผู้พัฒนาสามารถมองเห็นและเข้าถึงได้
          </span>
        </span>
      </label>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Terms & Privacy Modal (Supports both Read-Only 'view' & Required 'consent')*/
/* -------------------------------------------------------------------------- */

interface TermsPrivacyModalProps {
  isOpen: boolean;
  mode: 'view' | 'consent';
  isPreview?: boolean;
  onClose?: () => void;
  onAccept?: () => Promise<void> | void;
  onDeclineLogout?: () => Promise<void> | void;
}

export const TermsPrivacyModal: React.FC<TermsPrivacyModalProps> = ({
  isOpen,
  mode,
  isPreview = false,
  onClose,
  onAccept,
  onDeclineLogout,
}) => {
  const { mounted, exiting } = useAnimatedPresence(isOpen, 170);
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canDismiss = mode === 'view' || isPreview;

  useEffect(() => {
    if (isOpen) {
      setChecked(false);
      setSubmitting(false);
    }
  }, [isOpen, mode]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canDismiss && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, canDismiss, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  const handleConfirmAccept = async () => {
    if (!checked || submitting) return;
    setSubmitting(true);
    try {
      await onAccept?.();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      data-modal-dialog={exiting ? undefined : 'true'}
      role={exiting ? undefined : 'dialog'}
      aria-modal={exiting ? undefined : 'true'}
      aria-hidden={exiting || undefined}
      aria-labelledby="tackipad-terms-modal-title"
      onClick={(e) => {
        if (!exiting && canDismiss && e.target === e.currentTarget) {
          onClose?.();
        }
      }}
      className={`fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-black/55 dark:bg-black/75 backdrop-blur-md ${
        exiting ? 'animate-fade-out pointer-events-none' : 'animate-fade-in'
      }`}
    >
      <div
        className={`relative w-full max-w-[680px] max-h-[min(90dvh,780px)] rounded-3xl surface-3d overflow-hidden flex flex-col ${
          exiting ? 'animate-scale-out' : 'animate-scale-in'
        }`}
      >
        <div className="accent-line shrink-0" />

        {/* Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-line/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0 shadow-sm">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="tackipad-terms-modal-title"
                  className="text-base sm:text-lg font-display font-bold text-ink leading-tight"
                >
                  ข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว
                </h2>
                {isPreview && (
                  <span className="px-2 py-0.5 rounded-full bg-elevated border border-line text-[10px] font-semibold text-muted">
                    โหมดตัวอย่าง
                  </span>
                )}
              </div>
              <p className="text-xs text-muted mt-0.5 leading-relaxed">
                {mode === 'consent'
                  ? 'กรุณาอ่านรายละเอียดด้านล่างและกดยืนยันความยินยอมก่อนเข้าใช้งาน TackiPad'
                  : `TackiPad · อัปเดตล่าสุด ${LEGAL_TERMS_UPDATED_LABEL} (${LEGAL_TERMS_VERSION})`}
              </p>
            </div>
          </div>

          {canDismiss && (
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างข้อกำหนด"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Terms Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5 chat-scroll">
          <TermsPolicyContent compact />
        </div>

        {/* Footer */}
        {mode === 'consent' ? (
          <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-line/70 bg-surface/90 dark:bg-[#1c1c1c]/95 space-y-3.5">
            <label className="flex items-start gap-3 cursor-pointer select-none group">
              <span className="relative mt-0.5 shrink-0">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                    checked
                      ? 'bg-neutral-900 border-neutral-900 text-white dark:bg-white dark:border-white dark:text-neutral-950 shadow-sm'
                      : 'border-black/25 dark:border-white/25 bg-surface group-hover:border-ink/60'
                  }`}
                >
                  {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
              </span>
              <span className="text-xs sm:text-[13px] text-ink/90 leading-relaxed">
                ฉันได้อ่าน เข้าใจ และยอมรับ{' '}
                <strong className="font-semibold text-ink">
                  ข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัวของ TackiPad
                </strong>{' '}
                รวมถึงรับทราบชัดเจนว่า{' '}
                <strong className="font-semibold text-amber-700 dark:text-amber-300">
                  ผู้พัฒนาและผู้ดูแลระบบสามารถเข้าถึงและมองเห็นข้อมูลในระบบได้
                </strong>
              </span>
            </label>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
              {isPreview ? (
                <Button type="button" variant="ghost" size="md" onClick={onClose}>
                  ปิดตัวอย่าง
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={() => void onDeclineLogout?.()}
                  icon={<LogOut className="w-4 h-4" />}
                  className="text-muted hover:text-rose-600 dark:hover:text-rose-400"
                >
                  ไม่ยินยอม (ออกจากระบบ)
                </Button>
              )}

              <Button
                type="button"
                size="md"
                loading={submitting}
                disabled={!checked}
                onClick={handleConfirmAccept}
                icon={<CheckCircle2 className="w-4 h-4" />}
                className="sm:min-w-[196px]"
              >
                {isPreview ? 'ทดสอบกดยินยอม' : 'ยินยอมและเข้าใช้งาน'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-line/70 flex items-center justify-end">
            <Button type="button" size="md" onClick={onClose}>
              รับทราบและปิด
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

/* -------------------------------------------------------------------------- */
/*  Global Host Mounted Once in App.tsx                                       */
/* -------------------------------------------------------------------------- */

export const TermsConsentHost: React.FC = () => {
  const { profile, loading, acceptTerms, logout } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    const onPreview = () => setPreviewOpen(true);
    const onView = () => setViewerOpen(true);
    window.addEventListener(OPEN_TERMS_PREVIEW_EVENT, onPreview);
    window.addEventListener(OPEN_TERMS_VIEW_EVENT, onView);
    return () => {
      window.removeEventListener(OPEN_TERMS_PREVIEW_EVENT, onPreview);
      window.removeEventListener(OPEN_TERMS_VIEW_EVENT, onView);
    };
  }, []);

  const isPublicAuthScreen =
    location.pathname === '/' ||
    location.pathname.startsWith('/join/') ||
    location.pathname === '/terms';

  const requiresConsent =
    !loading &&
    Boolean(profile) &&
    !isPublicAuthScreen &&
    !hasAcceptedCurrentTerms(profile);

  const handleAcceptRequired = async () => {
    try {
      await acceptTerms();
      showToast({
        type: 'success',
        title: 'บันทึกความยินยอมเรียบร้อยแล้ว',
        description: `ยืนยันข้อกำหนดเวอร์ชัน ${LEGAL_TERMS_VERSION} พร้อมใช้งาน TackiPad ต่อได้ทันที`,
      });
    } catch {
      showToast({
        type: 'error',
        title: 'ไม่สามารถบันทึกความยินยอมได้',
        description: 'กรุณาลองกดยืนยันใหม่อีกครั้ง',
      });
    }
  };

  const handleDecline = async () => {
    await logout();
    showToast({
      type: 'info',
      title: 'ออกจากระบบแล้ว',
      description: 'จำเป็นต้องยอมรับข้อกำหนดและข้อตกลงก่อนเข้าใช้งานพื้นที่ทำงาน',
    });
  };

  return (
    <>
      {/* Required Consent Gate for signed-in users who have not accepted current version */}
      <TermsPrivacyModal
        isOpen={requiresConsent}
        mode="consent"
        onAccept={handleAcceptRequired}
        onDeclineLogout={handleDecline}
      />

      {/* Preview Consent Modal (triggered from Settings for review/testing) */}
      <TermsPrivacyModal
        isOpen={!requiresConsent && previewOpen}
        mode="consent"
        isPreview
        onClose={() => setPreviewOpen(false)}
        onAccept={() => {
          setPreviewOpen(false);
          showToast({
            type: 'info',
            title: 'ปิดโหมดตัวอย่างแล้ว',
            description: 'หน้าต่างนี้จะแสดงอัตโนมัติสำหรับสมาชิกที่ยังไม่เคยกดยินยอม',
          });
        }}
      />

      {/* Read-only Viewer Modal (triggered from AuthPage / JoinPage / Links) */}
      <TermsPrivacyModal
        isOpen={!requiresConsent && !previewOpen && viewerOpen}
        mode="view"
        onClose={() => setViewerOpen(false)}
      />
    </>
  );
};
