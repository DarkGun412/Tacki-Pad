import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Code2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sparkles,
  StickyNote,
  User,
} from 'lucide-react';
import { isFirebaseConfigured } from '../config/firebase';
import { verifyClassmateWithPasswordAsync } from '../services/passwordService';
import {
  getWorkspaceInviteLinkAsync,
  recordClassmateJoin,
} from '../services/inviteLinkService';
import { verifyExternalMemberAsync } from '../services/externalInviteService';
import {
  fetchSuspendedMembersAsync,
  isMemberSuspended,
} from '../services/memberSuspensionService';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Logo } from '../components/ui/Logo';
import { Button } from '../components/ui/Button';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher';

const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 15;

const HERO_BULLETS = [
  'ซิงค์โน้ตและโค้ดแบบเรียลไทม์',
  'มุมมองกระดานครบ 5 สไตล์ พร้อมวาดรูป',
  'รองรับไฟล์ ภาพ และซอร์สโค้ด',
  'โหมดสว่างและโหมดมืดสบายตา',
];

const delayStyle = (ms: number): React.CSSProperties =>
  ({ '--delay': `${ms}ms` }) as React.CSSProperties;

export const AuthPage: React.FC = () => {
  const { loginAsClassmate, loginAsDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft((sec) => (sec <= 1 ? 0 : sec - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  const handleDemo = () => {
    loginAsDemo();
    showToast({
      type: 'success',
      title: 'เข้าสู่ระบบโหมดทดลองใช้งานสำเร็จ',
      description: 'คุณสามารถสำรวจหน้าแดชบอร์ด บอร์ด และฟังก์ชันต่างๆ ได้ทันที',
    });
    navigate('/dashboard?tab=home');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldownLeft > 0 || submitting) return;

    setErrorMsg('');
    const rawCode = password.trim();
    if (!nickname.trim() || !rawCode) {
      setErrorMsg('กรุณากรอกชื่อเล่นและรหัสผ่านของคุณ');
      return;
    }

    setSubmitting(true);
    let result = await verifyClassmateWithPasswordAsync(nickname, rawCode).catch(() => ({
      ok: false as const,
      member: undefined,
      error: undefined,
    }));
    let isExternalAccount = false;
    let extUpdatedByOwnerAt: number | undefined;

    if (!result.ok || !result.member) {
      if (rawCode.length >= 4) {
        const extResult = await verifyExternalMemberAsync(nickname, rawCode).catch(() => ({
          ok: false,
          member: undefined,
          error: undefined,
          updatedByOwnerAt: undefined,
        }));
        if (extResult.ok && extResult.member) {
          result = { ok: true, member: extResult.member };
          isExternalAccount = true;
          extUpdatedByOwnerAt = extResult.updatedByOwnerAt;
        } else if (extResult.error) {
          setSubmitting(false);
          setErrorMsg(extResult.error);
          return;
        }
      }
    }

    if (!result.ok || !result.member) {
      setSubmitting(false);
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= MAX_ATTEMPTS) {
        setCooldownLeft(COOLDOWN_SECONDS);
        setFailedAttempts(0);
        setErrorMsg(
          `กรอกข้อมูลไม่ถูกต้องหลายครั้ง กรุณารอ ${COOLDOWN_SECONDS} วินาทีแล้วลองใหม่อีกครั้ง`
        );
      } else {
        setErrorMsg(
          result.error ||
            'ชื่อเล่นหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบข้อมูลอีกครั้ง'
        );
      }
      return;
    }

    try {
      // Universal member suspension check (applies to core classmates & invited members alike)
      if (result.member.role !== 'owner' && result.member.id !== 'gun') {
        const suspendedIds = await fetchSuspendedMembersAsync().catch(() => [] as string[]);
        if (isMemberSuspended(suspendedIds, { memberId: result.member.id })) {
          setErrorMsg(
            'สิทธิ์การเข้าถึงบัญชีนี้ถูกระงับโดยเจ้าของพื้นที่ทำงานแล้ว กรุณาติดต่อเจ้าของเว็บ'
          );
          setSubmitting(false);
          return;
        }
      }

      // Non-owner core classmates respect the owner's active workspace gate
      if (result.member.role !== 'owner' && !isExternalAccount) {
        const remoteLink = await getWorkspaceInviteLinkAsync();
        if (remoteLink && !remoteLink.isActive) {
          setErrorMsg('เจ้าของห้องปิดการเข้าถึงชั่วคราว กรุณาติดต่อเจ้าของพื้นที่ทำงาน');
          setSubmitting(false);
          return;
        }
      }

      await loginAsClassmate(result.member, {
        forceDisplayName: Boolean(extUpdatedByOwnerAt),
      });
      if (!isExternalAccount) {
        await recordClassmateJoin({
          memberId: result.member.id,
          studentId: result.member.studentId,
          nickname: result.member.nickname,
        }).catch(() => {});
      }

      showToast({
        type: 'success',
        title: `ยินดีต้อนรับ ${result.member.displayName || result.member.nickname}!`,
        description:
          result.member.role === 'owner'
            ? 'เข้าสู่ระบบในฐานะเจ้าของพื้นที่ทำงาน พร้อมจัดการลิงก์เชิญเพื่อนและกระดานทั้งหมด'
            : 'ยืนยันตัวตนสำเร็จ พร้อมใช้งานแดชบอร์ดและส่งโน้ตได้ทันที',
      });
      navigate('/dashboard?tab=home', { replace: true });
    } catch (err) {
      console.error('Classmate sign-in error:', err);
      const message =
        err instanceof Error && err.message.includes('operation-not-allowed')
          ? 'ยังไม่ได้เปิดใช้งานระบบยืนยันตัวตนใน Firebase Console'
          : 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง';
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] md:h-[100dvh] md:overflow-hidden flex items-center justify-center bg-canvas text-ink px-4 sm:px-6 lg:px-12 py-8 md:py-0 overflow-x-hidden">
      {/* Subtle Monochrome Studio Atmospheric Background */}
      <div
        aria-hidden="true"
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 74% 72% at 50% 50%, #000 28%, transparent 100%)',
          maskImage:
            'radial-gradient(ellipse 74% 72% at 50% 50%, #000 28%, transparent 100%)',
          transform: 'translateZ(0)',
        }}
        className="pointer-events-none fixed inset-0 bg-dot-grid opacity-60 dark:opacity-35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-36 -left-24 w-[480px] h-[480px] rounded-full bg-neutral-300/30 dark:bg-neutral-700/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-36 -right-24 w-[520px] h-[520px] rounded-full bg-neutral-300/25 dark:bg-neutral-800/25 blur-3xl"
      />

      {/* Minimal Floating Theme Toggle Only (No Header / No Navbar) */}
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20">
        <ThemeSwitcher side="bottom" />
      </div>

      {/* Single-Viewport Balanced Split Layout: Editorial Landing Hero (Left) + Tactile 3D Sign-In Card (Right) */}
      <main className="relative z-10 w-full max-w-[1060px] mx-auto grid md:grid-cols-[1.04fr_0.96fr] lg:grid-cols-[1.08fr_0.92fr] gap-6 md:gap-7 lg:gap-12 xl:gap-16 items-center">
        {/* Left Column: Landing Hero Identity + Compact Live-Board Glimpse (Desktop & Tablets >= 768px) */}
        <section className="hidden md:flex flex-col justify-center min-w-0">
          <div style={delayStyle(40)} className="flex items-center gap-3 reveal-up">
            <Logo size="md" />
            <span className="h-4 w-px bg-line" />
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full card-3d-static text-[11px] font-semibold text-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white" />
              ความคิดของคุณ พื้นที่ของคุณ
            </span>
          </div>

          <h1
            style={delayStyle(110)}
            className="mt-5 text-4xl xl:text-[50px] font-display font-extrabold tracking-tight leading-[1.22] reveal-up"
          >
            รวบรวมทุกไอเดีย
            <br />
            <span className="text-gradient">ไว้ในที่เดียว</span>
          </h1>

          <p
            style={delayStyle(180)}
            className="mt-4 text-sm xl:text-[15px] text-muted max-w-[470px] leading-relaxed reveal-up"
          >
            พื้นที่กระดานดิจิทัลสำหรับการทำงานร่วมกันแบบเรียลไทม์ จัดระเบียบโน้ต แชร์ซอร์สโค้ด
            รูปภาพ และไฟล์งานของกลุ่มในดีไซน์ขาวดำมินิมอลที่เรียบหรูและสบายตา
          </p>

          <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-2.5 text-[13px] text-muted max-w-[480px]">
            {HERO_BULLETS.map((item, idx) => (
              <li
                key={item}
                style={delayStyle(240 + idx * 55)}
                className="flex items-center gap-2 reveal-up"
              >
                <span className="w-4 h-4 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
                <span className="truncate">{item}</span>
              </li>
            ))}
          </ul>

          {/* Compact Live-Board Studio Preview Card (Proportioned to Fit 1 Screen Cleanly) */}
          <div
            style={delayStyle(340)}
            className="mt-7 rounded-2xl surface-3d overflow-hidden max-w-[490px] reveal-card"
          >
            <div className="accent-line" />
            <div className="px-4 py-2.5 border-b border-line/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-xs font-display font-bold text-ink truncate">
                  กระดานงานกลุ่ม • อัปเดตเรียลไทม์
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px] font-medium text-muted shrink-0">
                <span className="px-2 py-0.5 rounded-md bg-elevated text-ink font-semibold">
                  กริด
                </span>
                <span className="px-2 py-0.5 rounded-md">คอลัมน์</span>
                <span className="px-2 py-0.5 rounded-md">วาดรูป</span>
              </div>
            </div>

            <div className="p-3.5 bg-dot-grid grid grid-cols-2 gap-2.5">
              {/* Mini Note Card */}
              <div className="rounded-xl post-card-3d bg-[#F6E4CE] dark:bg-[#352A1F] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted">
                    <StickyNote className="w-3 h-3 text-[#557557] dark:text-[#8FB291]" />
                    โน้ตสรุปงาน
                  </span>
                  <span className="text-[10px] text-muted">เมื่อสักครู่</span>
                </div>
                <p className="text-xs font-display font-bold text-ink truncate">
                  สรุปแผนงานโปรเจกต์
                </p>
                <p className="text-[11px] text-muted line-clamp-2 leading-snug">
                  แบ่งงานออกแบบ UI, ระบบฐานข้อมูล และส่งไฟล์ร่วมกันบนกระดาน
                </p>
              </div>

              {/* Mini Code Card */}
              <div className="rounded-xl post-card-3d bg-[#D6EAFD] dark:bg-[#1E2B37] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted">
                    <Code2 className="w-3 h-3 text-[#6A6296] dark:text-[#A8A0D4]" />
                    TypeScript
                  </span>
                  <span className="text-[10px] font-code text-muted">TS</span>
                </div>
                <p className="text-xs font-display font-bold text-ink truncate">
                  แชร์โค้ดพร้อมไฮไลต์
                </p>
                <div className="rounded-lg bg-surface/80 dark:bg-black/35 border border-line/60 px-2 py-1.5 font-code text-[10px] text-ink/85 leading-tight truncate">
                  {'const sync = true;'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Tactile 3D Sign-In Card */}
        <section className="w-full max-w-[432px] mx-auto md:ml-auto md:mr-0">
          {/* Compact Mobile Eyebrow (only on < md screens where Left Hero is hidden) */}
          <div className="md:hidden flex justify-center mb-3.5 reveal-up">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full card-3d-static text-[11px] font-semibold text-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-900 dark:bg-white" />
              ความคิดของคุณ พื้นที่ของคุณ
            </span>
          </div>

          <div
            style={delayStyle(140)}
            className="rounded-[28px] surface-3d overflow-hidden reveal-card"
          >
            <div className="accent-line" />
            <div className="p-6 sm:p-8">
              {/* Header */}
              <div className="text-center mb-6">
                <div className="flex justify-center mb-3.5">
                  <Logo size="lg" iconOnly />
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated/80 border border-line/70 text-[11px] font-medium text-muted mb-3">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>พื้นที่ทำงานเฉพาะสมาชิกที่ได้รับเชิญ</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-ink tracking-tight">
                  เข้าสู่ระบบ TackiPad
                </h2>
                <p className="text-xs sm:text-sm text-muted mt-1.5 leading-relaxed">
                  กรอกชื่อเล่นและรหัสผ่านของคุณเพื่อเข้าสู่ระบบ
                </p>
              </div>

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

              {/* 2-Field Verification Form (Nickname + Password) */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="auth-nickname"
                    className="block text-sm font-medium text-ink mb-1.5"
                  >
                    ชื่อเล่น
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-nickname"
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

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium text-ink mb-1.5"
                  >
                    รหัสผ่าน
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      maxLength={32}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value.slice(0, 32));
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="กรอกรหัสผ่านของคุณ"
                      autoComplete="current-password"
                      required
                      className="w-full h-11 rounded-xl field-3d pl-10 pr-10 font-code text-sm tracking-wider text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-muted/65 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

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

              {!isFirebaseConfigured && (
                <div className="mt-5 pt-5 border-t border-line/60">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleDemo}
                    icon={<Sparkles className="w-4 h-4" />}
                  >
                    เข้าใช้งานโหมดทดลอง (Demo Mode)
                  </Button>
                </div>
              )}

              <p className="mt-5 pt-4 border-t border-line/60 text-center text-[11px] text-muted leading-relaxed">
                ไม่ต้องเข้าสู่ระบบด้วย Google • ข้อมูลซิงค์บนคลาวด์แบบเรียลไทม์สำหรับสมาชิกที่ได้รับสิทธิ์เท่านั้น
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
