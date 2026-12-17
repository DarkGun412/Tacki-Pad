import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  TicketCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { Logo } from '../components/ui/Logo';
import { Button } from '../components/ui/Button';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher';
import { TermsConsentCheckbox } from '../components/legal/TermsPrivacyModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { verifyClassmateWithPasswordAsync } from '../services/passwordService';
import {
  InviteTokenStatus,
  recordClassmateJoin,
  validateInviteToken,
  validateInviteTokenAsync,
  WorkspaceInviteLink,
} from '../services/inviteLinkService';
import {
  checkExternalRegistrationEligibility,
  ExternalInviteLink,
  ExternalInviteStatus,
  finalizeExternalMemberRegistration,
  isExternalInviteToken,
  toExternalClassmate,
  validateExternalInviteTokenAsync,
} from '../services/externalInviteService';
import {
  hasSeenWelcomeOnboarding,
  queueWelcomeOnboarding,
} from '../services/welcomeOnboarding';
import { formatFullDateTime } from '../utils/format';

const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 15;

export const JoinWorkspacePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { loginAsClassmate } = useAuth();
  const { showToast } = useToast();

  const isExternal = isExternalInviteToken(token);

  // Core classmate invite state
  const [{ status: coreStatus, link: coreLink }, setCoreValidation] = useState<{
    status: InviteTokenStatus;
    link: WorkspaceInviteLink;
  }>(() => validateInviteToken(token));

  // External one-time invite state
  const [{ status: extStatus, invite: extInvite }, setExtValidation] = useState<{
    status: ExternalInviteStatus;
    invite?: ExternalInviteLink;
  }>({ status: 'not_found' });

  const [checkingLink, setCheckingLink] = useState(true);

  // Shared form fields
  const [pinDigits, setPinDigits] = useState<[string, string, string, string]>(['', '', '', '']);
  const [nickname, setNickname] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [corePassword, setCorePassword] = useState('');
  const [showCorePassword, setShowCorePassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState(false);

  const pinRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  useEffect(() => {
    let active = true;
    setCheckingLink(true);
    setErrorMsg('');

    if (isExternal) {
      void validateExternalInviteTokenAsync(token).then((res) => {
        if (!active) return;
        setExtValidation(res);
        setCheckingLink(false);
      });
    } else {
      void validateInviteTokenAsync(token).then((res) => {
        if (!active) return;
        setCoreValidation(res);
        setCheckingLink(false);
      });
    }

    return () => {
      active = false;
    };
  }, [token, isExternal]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((sec) => (sec <= 1 ? 0 : sec - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  const registerFailedAttempt = (fallbackError: string) => {
    const nextFails = failedAttempts + 1;
    setFailedAttempts(nextFails);
    if (nextFails >= MAX_ATTEMPTS) {
      setCooldownLeft(COOLDOWN_SECONDS);
      setFailedAttempts(0);
      setErrorMsg(
        `กรอกข้อมูลไม่ถูกต้องหลายครั้ง กรุณารอ ${COOLDOWN_SECONDS} วินาทีแล้วลองใหม่อีกครั้ง`
      );
    } else {
      setErrorMsg(fallbackError);
    }
  };

  const handlePinChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (errorMsg) setErrorMsg('');

    if (!digits) {
      setPinDigits((prev) => {
        const next: [string, string, string, string] = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    // Handle paste or fast typing of multiple digits
    if (digits.length > 1) {
      const sliced = digits.slice(0, 4).split('');
      setPinDigits((prev) => {
        const next: [string, string, string, string] = [...prev];
        for (let i = 0; i < sliced.length && index + i < 4; i++) {
          next[index + i] = sliced[i];
        }
        return next;
      });
      const focusIdx = Math.min(3, index + sliced.length);
      pinRefs.current[focusIdx]?.focus();
      return;
    }

    setPinDigits((prev) => {
      const next: [string, string, string, string] = [...prev];
      next[index] = digits[0];
      return next;
    });
    if (index < 3) {
      pinRefs.current[index + 1]?.focus();
    }
  };

  const handlePinKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      e.preventDefault();
      setPinDigits((prev) => {
        const next: [string, string, string, string] = [...prev];
        next[index - 1] = '';
        return next;
      });
      pinRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      pinRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 3) {
      pinRefs.current[index + 1]?.focus();
    }
  };

  const handleCoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownLeft > 0 || submitting) return;

    if (!acceptedTerms) {
      setTermsError(true);
      setErrorMsg('กรุณากดยอมรับข้อกำหนดและข้อตกลงก่อนเข้าใช้งาน');
      return;
    }

    const latest = await validateInviteTokenAsync(token);
    if (latest.status !== 'valid') {
      setCoreValidation(latest);
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const result = await verifyClassmateWithPasswordAsync(nickname, corePassword).catch(() => ({
      ok: false as const,
      member: undefined,
      error: 'ไม่สามารถตรวจสอบข้อมูลได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
    }));

    if (!result.ok || !result.member) {
      setSubmitting(false);
      registerFailedAttempt(result.error || 'ชื่อเล่นหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบข้อมูลอีกครั้ง');
      return;
    }

    try {
      await loginAsClassmate(result.member, { acceptedTerms: true });
      await recordClassmateJoin({
        memberId: result.member.id,
        studentId: result.member.studentId,
        nickname: result.member.nickname,
      });
      if (!hasSeenWelcomeOnboarding(result.member.id)) {
        queueWelcomeOnboarding({
          memberId: result.member.id,
          nickname: result.member.nickname,
          displayName: result.member.displayName || result.member.nickname,
          isExternal: false,
        });
      }
      showToast({
        type: 'success',
        title: `ยินดีต้อนรับ ${result.member.nickname}!`,
        description: 'ยืนยันตัวตนสำเร็จ พร้อมใช้งานแดชบอร์ดและส่งโน้ตได้ทันที',
      });
      navigate('/dashboard?tab=home', { replace: true });
    } catch {
      setErrorMsg('ไม่สามารถเข้าสู่ระบบได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExternalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownLeft > 0 || submitting) return;

    if (!acceptedTerms) {
      setTermsError(true);
      setErrorMsg('กรุณากดยอมรับข้อกำหนดและข้อตกลงก่อนลงทะเบียนเข้าใช้งาน');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const check = await checkExternalRegistrationEligibility({
        token,
        pin: pinDigits.join(''),
        nickname,
        displayName,
        passcode,
      });

      if (!check.ok || !check.invite || !check.member) {
        if (check.status && check.status !== 'valid') {
          setExtValidation({ status: check.status, invite: check.invite });
          return;
        }
        registerFailedAttempt(check.error || 'ไม่สามารถยืนยันข้อมูลได้ กรุณาตรวจสอบอีกครั้ง');
        return;
      }

      // 1. Create / sign into permanent Firebase Auth account for this external friend
      await loginAsClassmate(toExternalClassmate(check.member), { acceptedTerms: true });
      // 2. Save external member permanently, burn this 1-time link, and notify owner
      await finalizeExternalMemberRegistration(check.invite, check.member);

      // 3. Queue first-time Welcome Celebration + Onboarding Tutorial Modal
      queueWelcomeOnboarding({
        memberId: check.member.id,
        nickname: check.member.nickname,
        displayName: check.member.displayName || check.member.nickname,
        isExternal: true,
      });

      showToast({
        type: 'success',
        title: `ลงทะเบียนสำเร็จ ยินดีต้อนรับ ${check.member.displayName || check.member.nickname}!`,
        description:
          'บันทึกข้อมูลของคุณเรียบร้อยแล้ว ครั้งต่อไปเข้าสู่ระบบจากหน้าหลักด้วยชื่อเล่นและรหัสผ่านที่ตั้งไว้ได้ทันที',
      });
      navigate('/dashboard?tab=home', { replace: true });
    } catch (err) {
      console.error('External invite registration error:', err);
      setErrorMsg('ไม่สามารถลงทะเบียนได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  const passcodeCount = passcode.trim().length;
  const isPasscodeValid = passcodeCount >= 6 && passcodeCount <= 32;
  const pinValue = pinDigits.join('');
  const isPinComplete = pinValue.length === 4;

  const isInvalid = isExternal ? extStatus !== 'valid' : coreStatus !== 'valid';

  const renderInvalidState = () => {
    if (isExternal) {
      const isUsed = extStatus === 'used';
      const isExpired = extStatus === 'expired';
      const isRevoked = extStatus === 'revoked';
      return (
        <div className="text-center py-4 space-y-4">
          <div
            className={`w-14 h-14 mx-auto rounded-2xl ring-1 ring-inset flex items-center justify-center ${
              isUsed
                ? 'bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20'
                : 'bg-rose-500/10 dark:bg-rose-500/15 text-rose-500 dark:text-rose-400 ring-rose-500/20'
            }`}
          >
            {isUsed ? (
              <TicketCheck className="w-6 h-6" />
            ) : isExpired ? (
              <Clock className="w-6 h-6" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-display font-bold text-ink">
              {isUsed
                ? 'ลิงก์เชิญนี้ถูกใช้งานครบ 1 ครั้งแล้ว'
                : isExpired
                ? 'ลิงก์เชิญนี้หมดอายุแล้ว'
                : isRevoked
                ? 'ลิงก์เชิญนี้ถูกยกเลิกแล้ว'
                : 'ไม่พบลิงก์เชิญนี้ในระบบ'}
            </h1>
            <p className="text-sm text-muted leading-relaxed">
              {isUsed
                ? 'ลิงก์แบบใช้ครั้งเดียวนี้ถูกลงทะเบียนเรียบร้อยแล้ว หากคุณลงทะเบียนไว้แล้วสามารถเข้าสู่ระบบจากหน้าหลักได้เลย'
                : isExpired
                ? 'ลิงก์เชิญเฉพาะนี้เลยเวลาที่กำหนดแล้ว กรุณาขอลิงก์และรหัส PIN ใหม่จากเจ้าของพื้นที่ทำงาน'
                : isRevoked
                ? 'เจ้าของพื้นที่ทำงานยกเลิกลิงก์เชิญฉบับนี้แล้ว กรุณาติดต่อเจ้าของห้องหากต้องการลิงก์ใหม่'
                : 'ลิงก์นี้อาจพิมพ์ไม่ครบหรือถูกลบออกไปแล้ว กรุณาตรวจสอบลิงก์จากเจ้าของห้องอีกครั้ง'}
            </p>
          </div>

          <div className="pt-2">
            <Link to="/">
              <Button variant={isUsed ? 'primary' : 'outline'} className="w-full">
                {isUsed ? 'ไปหน้าเข้าสู่ระบบ' : 'กลับสู่หน้าหลัก'}
              </Button>
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="text-center py-4 space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 text-rose-500 dark:text-rose-400 ring-1 ring-inset ring-rose-500/20 flex items-center justify-center">
          {coreStatus === 'expired' ? (
            <Clock className="w-6 h-6" />
          ) : (
            <Lock className="w-6 h-6" />
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-xl font-display font-bold text-ink">
            {coreStatus === 'expired'
              ? 'ลิงก์เชิญนี้หมดอายุแล้ว'
              : coreStatus === 'inactive'
              ? 'ลิงก์เชิญถูกปิดใช้งานชั่วคราว'
              : 'ลิงก์เชิญไม่ถูกต้องหรือถูกรีเซ็ตแล้ว'}
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            {coreStatus === 'expired'
              ? 'กรุณาขอลิงก์เชิญฉบับใหม่จากเจ้าของพื้นที่ทำงานเพื่อเข้าสู่ระบบ'
              : coreStatus === 'inactive'
              ? 'เจ้าของพื้นที่ทำงานปิดการเข้าถึงผ่านลิงก์นี้ชั่วคราว กรุณาติดต่อเจ้าของห้อง'
              : 'ลิงก์นี้อาจพิมพ์ไม่ครบหรือถูกสร้างใหม่แล้ว กรุณาใช้ลิงก์เชิญล่าสุด'}
          </p>
        </div>

        <div className="pt-2">
          <Link to="/">
            <Button variant="outline" className="w-full">
              กลับสู่หน้าหลัก
            </Button>
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col relative overflow-hidden">
      {/* Subtle Top Bar */}
      <header className="w-full px-5 sm:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2">
          <Logo size="sm" />
        </Link>
        <ThemeSwitcher side="bottom" />
      </header>

      {/* Center Verification / Registration Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[448px] rounded-[28px] surface-3d p-7 sm:p-8 reveal-card">
          {checkingLink ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-muted">
              <div className="w-8 h-8 rounded-full border-3 border-line border-t-ink animate-spin" />
              <p className="text-xs">กำลังตรวจสอบลิงก์เชิญ...</p>
            </div>
          ) : isInvalid ? (
            renderInvalidState()
          ) : isExternal ? (
            <>
              {/* External One-Time Registration Header */}
              <div className="text-center mb-5">
                <div className="flex justify-center mb-3.5">
                  <Logo size="lg" iconOnly />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated/80 border border-line/70 text-[11px] font-medium text-muted mb-2.5">
                  <UserPlus className="w-3.5 h-3.5 text-emerald-500" />
                  <span>ลิงก์ลงทะเบียนเฉพาะ · ใช้ได้ 1 ครั้ง</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-display font-bold text-ink tracking-tight">
                  ลงทะเบียนเข้าร่วม TackiPad
                </h1>
                <p className="text-xs sm:text-sm text-muted mt-1.5 leading-relaxed">
                  กรอกรหัส PIN 4 หลักจากเจ้าของเว็บ พร้อมตั้งชื่อเล่น ชื่อแสดงในโน้ต และรหัสผ่านของคุณ
                </p>
              </div>

              {extInvite?.note && (
                <div className="mb-4 px-3.5 py-2.5 rounded-2xl bg-elevated/70 border border-line/70 text-xs text-muted text-center">
                  คำเชิญสำหรับ: <span className="font-semibold text-ink">{extInvite.note}</span>
                </div>
              )}

              {/* Error Alert */}
              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-400 animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleExternalSubmit} className="space-y-4">
                {/* 1. 4-Digit PIN */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="ext-pin-0"
                      className="text-sm font-medium text-ink inline-flex items-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-muted" />
                      <span>รหัส PIN 4 หลัก</span>
                    </label>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                        isPinComplete
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-muted'
                      }`}
                    >
                      {isPinComplete && <CheckCircle2 className="w-3 h-3" />}
                      {pinValue.length}/4 หลัก
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2.5">
                    {pinDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        id={`ext-pin-${idx}`}
                        ref={(el) => {
                          pinRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={digit}
                        onChange={(e) => handlePinChange(idx, e.target.value)}
                        onKeyDown={(e) => handlePinKeyDown(idx, e)}
                        onFocus={(e) => e.currentTarget.select()}
                        placeholder="•"
                        autoComplete="one-time-code"
                        aria-label={`รหัส PIN หลักที่ ${idx + 1}`}
                        required
                        className="h-12 rounded-xl field-3d text-center font-code text-lg font-bold text-ink placeholder:text-muted/45 focus:outline-none focus:ring-2 focus:ring-neutral-900/20 dark:focus:ring-white/25 tabular-nums"
                      />
                    ))}
                  </div>
                </div>

                {/* 2. Nickname (Used for login) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="ext-nickname"
                      className="text-sm font-medium text-ink"
                    >
                      ชื่อเล่น
                    </label>
                    <span className="text-[11px] text-muted">ใช้สำหรับเข้าสู่ระบบ</span>
                  </div>
                  <div className="relative">
                    <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ext-nickname"
                      type="text"
                      maxLength={32}
                      value={nickname}
                      onChange={(e) => {
                        setNickname(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="เช่น บีม, แพร, boss (ใช้กรอกตอนเข้าสู่ระบบ)"
                      autoComplete="off"
                      required
                      className="w-full h-11 rounded-xl field-3d pl-10 pr-3.5 text-sm text-ink placeholder:text-muted/65 focus:outline-none"
                    />
                  </div>
                </div>

                {/* 3. Display Name (Shown on notes/comments, changeable anytime) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="ext-display-name" className="text-sm font-medium text-ink">
                      ชื่อแสดง
                    </label>
                    <span className="text-[11px] text-muted">แสดงในโน้ต · เปลี่ยนได้ตลอด</span>
                  </div>
                  <div className="relative">
                    <Sparkles className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ext-display-name"
                      type="text"
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="ชื่อที่จะแสดงในโน้ต ตั้งอะไรก็ได้"
                      autoComplete="off"
                      required
                      className="w-full h-11 rounded-xl field-3d pl-10 pr-3.5 text-sm text-ink placeholder:text-muted/65 focus:outline-none"
                    />
                  </div>
                </div>

                {/* 4. Personal Password (6–32 characters) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="ext-passcode"
                      className="text-sm font-medium text-ink"
                    >
                      ตั้งรหัสผ่าน
                    </label>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                        isPasscodeValid
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-muted'
                      }`}
                    >
                      {isPasscodeValid && <CheckCircle2 className="w-3 h-3" />}
                      {passcodeCount}/6–32 ตัว
                    </span>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ext-passcode"
                      type={showPasscode ? 'text' : 'password'}
                      maxLength={32}
                      value={passcode}
                      onChange={(e) => {
                        setPasscode(e.target.value.slice(0, 32));
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="ตั้งรหัสผ่าน 6–32 ตัว (ใช้เข้าสู่ระบบครั้งถัดไป)"
                      autoComplete="new-password"
                      required
                      className="w-full h-11 rounded-xl field-3d pl-10 pr-10 font-code text-sm tracking-wider text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-muted/65 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((p) => !p)}
                      aria-label={showPasscode ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink transition-colors"
                    >
                      {showPasscode ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <TermsConsentCheckbox
                  checked={acceptedTerms}
                  highlightError={termsError}
                  onChange={(next) => {
                    setAcceptedTerms(next);
                    if (next) {
                      setTermsError(false);
                      if (errorMsg.includes('ข้อกำหนด')) setErrorMsg('');
                    }
                  }}
                />

                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  disabled={cooldownLeft > 0}
                  className="w-full mt-2"
                >
                  {cooldownLeft > 0 ? (
                    <span>รอสักครู่ ({cooldownLeft} วินาที)</span>
                  ) : (
                    <>
                      <span>ยืนยันรหัสและลงทะเบียนเข้าใช้งาน</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
              </form>

              <div className="mt-5 pt-4 border-t border-line/60 flex items-center justify-center gap-1.5 text-[11px] text-muted">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {extInvite?.expiresAt
                    ? `ลิงก์นี้ใช้ได้ 1 ครั้ง ถึง ${formatFullDateTime(extInvite.expiresAt)}`
                    : 'ลิงก์นี้ใช้ลงทะเบียนได้ 1 คน / 1 ครั้ง แล้วจะปิดอัตโนมัติ'}
                </span>
              </div>
            </>
          ) : (
            <>
              {/* Core Classmate Header */}
              <div className="text-center mb-6">
                <div className="flex justify-center mb-4">
                  <Logo size="lg" iconOnly />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated/80 border border-line/70 text-[11px] font-medium text-muted mb-3">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>พื้นที่ทำงานเฉพาะเพื่อนในสาขา</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-display font-bold text-ink tracking-tight">
                  ยืนยันตัวตนเพื่อเข้าใช้งาน
                </h1>
                <p className="text-xs sm:text-sm text-muted mt-1.5 leading-relaxed">
                  กรอกชื่อเล่นและรหัสผ่าน เพื่อเข้าแดชบอร์ดและเริ่มแชร์โน้ต/โค้ดได้ทันที
                </p>
              </div>

              {/* Error Alert */}
              {errorMsg && (
                <div
                  role="alert"
                  className="mb-5 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-400 animate-fade-in"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {/* 2-Field Screening Form (Nickname + Password) */}
              <form onSubmit={handleCoreSubmit} className="space-y-4">
                {/* 1. Nickname */}
                <div>
                  <label
                    htmlFor="join-nickname"
                    className="block text-sm font-medium text-ink mb-1.5"
                  >
                    ชื่อเล่น
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="join-nickname"
                      type="text"
                      value={nickname}
                      onChange={(e) => {
                        setNickname(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="กรอกชื่อเล่นของคุณ"
                      autoComplete="off"
                      required
                      className="w-full h-11 rounded-xl field-3d pl-10 pr-3.5 text-sm text-ink placeholder:text-muted/65 focus:outline-none"
                    />
                  </div>
                </div>

                {/* 2. Password */}
                <div>
                  <label
                    htmlFor="join-password"
                    className="block text-sm font-medium text-ink mb-1.5"
                  >
                    รหัสผ่าน
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="join-password"
                      type={showCorePassword ? 'text' : 'password'}
                      maxLength={32}
                      value={corePassword}
                      onChange={(e) => {
                        setCorePassword(e.target.value.slice(0, 32));
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="กรอกรหัสผ่านของคุณ"
                      autoComplete="current-password"
                      required
                      className="w-full h-11 rounded-xl field-3d pl-10 pr-10 font-code text-sm tracking-wider text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-muted/65 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCorePassword((prev) => !prev)}
                      aria-label={showCorePassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink transition-colors"
                    >
                      {showCorePassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <TermsConsentCheckbox
                  checked={acceptedTerms}
                  highlightError={termsError}
                  onChange={(next) => {
                    setAcceptedTerms(next);
                    if (next) {
                      setTermsError(false);
                      if (errorMsg.includes('ข้อกำหนด')) setErrorMsg('');
                    }
                  }}
                />

                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  disabled={cooldownLeft > 0}
                  className="w-full mt-2"
                >
                  {cooldownLeft > 0 ? (
                    <span>รอสักครู่ ({cooldownLeft} วินาที)</span>
                  ) : (
                    <>
                      <span>ยืนยันตัวตนและเข้าใช้งาน</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
              </form>

              {/* Link Expiry Footnote */}
              <div className="mt-5 pt-4 border-t border-line/60 flex items-center justify-center gap-1.5 text-[11px] text-muted">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {coreLink.expiresAt
                    ? `ลิงก์นี้ใช้งานได้ถึง ${formatFullDateTime(coreLink.expiresAt)}`
                    : 'ลิงก์นี้เปิดใช้งานแบบไม่มีวันหมดอายุ'}
                </span>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
