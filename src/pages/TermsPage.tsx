import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText } from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher';
import { Button } from '../components/ui/Button';
import { TermsPolicyContent } from '../components/legal/TermsPrivacyModal';
import {
  getAcceptedTermsTimestamp,
  LEGAL_TERMS_UPDATED_LABEL,
  LEGAL_TERMS_VERSION,
} from '../config/legalTerms';
import { useAuth } from '../contexts/AuthContext';
import { formatFullDateTime } from '../utils/format';

export const TermsPage: React.FC = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const acceptedAt = getAcceptedTermsTimestamp(profile);

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="sticky top-0 z-20 h-16 px-4 sm:px-8 border-b border-line/70 bg-canvas/85 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to={profile ? '/dashboard' : '/'} className="inline-flex items-center gap-2 shrink-0">
            <Logo size="sm" />
          </Link>
          <span className="hidden sm:inline-block h-4 w-px bg-line" />
          <span className="hidden sm:inline text-xs font-medium text-muted truncate">
            ข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeSwitcher side="bottom" />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(profile ? '/dashboard' : '/'))}
            icon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            ย้อนกลับ
          </Button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-7 sm:py-10">
        <div className="rounded-[28px] surface-3d overflow-hidden">
          <div className="accent-line" />
          <div className="p-5 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-line/70">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-display font-bold text-ink tracking-tight">
                    ข้อกำหนดและข้อตกลงการใช้งาน
                  </h1>
                  <p className="text-xs sm:text-sm text-muted mt-1">
                    นโยบายความโปร่งใสและการใช้งาน TackiPad · อัปเดต {LEGAL_TERMS_UPDATED_LABEL}
                  </p>
                </div>
              </div>

              {acceptedAt && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0 self-start sm:self-center">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    ยินยอมแล้ว ({LEGAL_TERMS_VERSION} · {formatFullDateTime(acceptedAt)})
                  </span>
                </div>
              )}
            </div>

            <TermsPolicyContent />
          </div>
        </div>
      </main>
    </div>
  );
};
