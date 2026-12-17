import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Lock,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { resolveCleanMemberHandle, sanitizeLegacyBio } from '../services/authService';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../services/passwordService';
import { Avatar } from '../components/ui/Avatar';
import { Input, Textarea } from '../components/ui/Input';
import { Button } from '../components/ui/Button';

export const SettingsPage: React.FC = () => {
  const { profile, updateProfileInfo, changePassword } = useAuth();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(sanitizeLegacyBio(profile?.bio));
  const [photoFile, setPhotoFile] = useState<File | undefined>(undefined);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(profile?.photoURL || '');
  const [coverFile, setCoverFile] = useState<File | undefined>(undefined);
  const [removeCover, setRemoveCover] = useState(false);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState(profile?.coverURL || '');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (!photoFile && !removePhoto) {
      setPreviewUrl(profile?.photoURL || '');
    }
  }, [profile?.photoURL, photoFile, removePhoto]);

  useEffect(() => {
    if (!coverFile && !removeCover) {
      setCoverPreviewUrl(profile?.coverURL || '');
    }
  }, [profile?.coverURL, coverFile, removeCover]);

  useEffect(() => {
    if (!previewUrl || !previewUrl.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!coverPreviewUrl || !coverPreviewUrl.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(coverPreviewUrl);
  }, [coverPreviewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({ type: 'warning', title: 'กรุณาเลือกไฟล์รูปภาพเท่านั้น (PNG, JPG หรือ WebP)' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast({ type: 'warning', title: 'ไฟล์รูปภาพใหญ่เกิน 10MB กรุณาเลือกไฟล์ที่เล็กลง' });
      return;
    }
    setRemovePhoto(false);
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemovePhoto = () => {
    setPhotoFile(undefined);
    setRemovePhoto(true);
    setPreviewUrl('');
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast({ type: 'warning', title: 'กรุณาเลือกไฟล์รูปภาพเท่านั้น (PNG, JPG หรือ WebP)' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast({ type: 'warning', title: 'ไฟล์รูปภาพใหญ่เกิน 10MB กรุณาเลือกไฟล์ที่เล็กลง' });
      return;
    }
    setRemoveCover(false);
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveCover = () => {
    setCoverFile(undefined);
    setRemoveCover(true);
    setCoverPreviewUrl('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      showToast({ type: 'warning', title: 'กรุณากรอกชื่อที่ต้องการแสดง' });
      return;
    }
    setSaving(true);
    try {
      await updateProfileInfo({
        displayName,
        bio,
        photoFile,
        removePhoto,
        coverFile,
        removeCover,
      });
      setPhotoFile(undefined);
      setRemovePhoto(false);
      setCoverFile(undefined);
      setRemoveCover(false);
      showToast({ type: 'success', title: 'อัปเดตข้อมูลโปรไฟล์สำเร็จ!' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'อัปเดตโปรไฟล์ไม่สำเร็จ',
        description: err instanceof Error ? err.message : 'โปรดลองใหม่อีกครั้ง',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setSavingPw(true);
    try {
      const res = await changePassword(currentPassword, newPassword, confirmPassword);
      if (!res.ok) {
        setPwError(res.error || 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast({
        type: 'success',
        title: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว!',
        description: 'ครั้งถัดไปกรุณาใช้รหัสผ่านใหม่ในการเข้าสู่ระบบ',
      });
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setSavingPw(false);
    }
  };

  const memberInfoValue = resolveCleanMemberHandle(profile);
  const isRealEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberInfoValue);
  const memberInfoLabel = isRealEmail
    ? 'อีเมล'
    : memberInfoValue.startsWith('@')
    ? 'ชื่อเล่นเข้าสู่ระบบ'
    : 'ข้อมูลสมาชิก';
  const newPwTrimmed = newPassword.trim();
  const isNewPwValid =
    newPwTrimmed.length >= PASSWORD_MIN_LENGTH &&
    newPwTrimmed.length <= PASSWORD_MAX_LENGTH &&
    !/\s/.test(newPwTrimmed);
  const isConfirmMatch = Boolean(confirmPassword) && newPwTrimmed === confirmPassword.trim();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ink">
          การตั้งค่าผู้ใช้
        </h1>
        <p className="text-sm text-muted mt-1">
          จัดการข้อมูลโปรไฟล์ส่วนตัวและเปลี่ยนรหัสผ่านของบัญชี TackiPad
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start max-w-5xl">
        {/* Profile Form */}
        <form
          onSubmit={handleSubmit}
          style={{ '--delay': '50ms' } as React.CSSProperties}
          className="p-6 rounded-3xl card-3d-static space-y-5 section-enter"
        >
          <h2 className="text-base font-display font-bold text-ink">
            ข้อมูลโปรไฟล์ของคุณ
          </h2>

          {/* Live Profile Cover + Overlapping Avatar Preview */}
          <div className="rounded-2xl border border-line/70 bg-surface/70 dark:bg-[#222222] overflow-hidden">
            <div className="relative h-24 bg-elevated/80 dark:bg-[#161616] overflow-hidden">
              {coverPreviewUrl ? (
                <>
                  <img
                    src={coverPreviewUrl}
                    alt="ตัวอย่างรูปปกหลังโปรไฟล์"
                    className="w-full h-full object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/30"
                  />
                </>
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-dot-grid opacity-70 dark:opacity-45"
                />
              )}

              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface/90 dark:bg-[#262626]/90 backdrop-blur-md border border-black/10 dark:border-white/15 text-xs font-medium text-ink hover:bg-surface dark:hover:bg-[#303030] shadow-sm transition-colors">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{coverPreviewUrl ? 'เปลี่ยนปกหลัง' : 'ตั้งรูปปกหลัง'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCoverFileChange}
                  />
                </label>
                {coverPreviewUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCover}
                    title="ลบรูปปกหลัง"
                    aria-label="ลบรูปปกหลัง"
                    className="w-7 h-7 rounded-xl bg-surface/90 dark:bg-[#262626]/90 backdrop-blur-md border border-black/10 dark:border-white/15 text-muted hover:text-rose-500 flex items-center justify-center shadow-sm transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 pb-3.5 flex items-end justify-between gap-3">
              <div className="-mt-7 relative z-10 rounded-full p-0.5 bg-surface dark:bg-[#222222] ring-1 ring-line/70 shadow-soft shrink-0">
                <Avatar
                  name={displayName || profile?.displayName || 'U'}
                  src={previewUrl}
                  size="lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5">
                <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 rounded-xl btn-3d btn-3d-light text-xs font-medium text-ink">
                  <Upload className="w-3.5 h-3.5" />
                  เปลี่ยนรูปโปรไฟล์
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
                {previewUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-line text-xs font-medium text-muted hover:text-rose-500 hover:border-rose-500/40 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    ลบรูป
                  </button>
                )}
              </div>
            </div>
          </div>

          <Input
            label="ชื่อที่แสดง"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />

          <Input
            label={memberInfoLabel}
            value={memberInfoValue}
            disabled
            className="opacity-70 cursor-not-allowed"
          />

          <Textarea
            label="ประวัติย่อ (Bio)"
            placeholder="แนะนำตัวสั้นๆ หรือบอกเกี่ยวกับสิ่งที่คุณกำลังทำงานอยู่..."
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              loading={saving}
              icon={<Save className="w-4 h-4" />}
            >
              บันทึกโปรไฟล์
            </Button>
          </div>
        </form>

        {/* Change Password Form */}
        <form
          onSubmit={handlePasswordSubmit}
          style={{ '--delay': '110ms' } as React.CSSProperties}
          className="p-6 rounded-3xl card-3d-static space-y-4 section-enter"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-display font-bold text-ink">
              เปลี่ยนรหัสผ่าน
            </h2>
            <span className="text-xs text-muted">
              {PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} ตัวอักษร
            </span>
          </div>

          {pwError && (
            <div
              role="alert"
              className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400 animate-fade-in"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pwError}</span>
            </div>
          )}

          <div>
            <label htmlFor="page-current-pw" className="block text-sm font-medium text-ink mb-1.5">
              รหัสผ่านปัจจุบัน
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="page-current-pw"
                type={showCurrentPw ? 'text' : 'password'}
                maxLength={PASSWORD_MAX_LENGTH}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (pwError) setPwError('');
                }}
                placeholder="กรอกรหัสผ่านปัจจุบัน"
                autoComplete="current-password"
                required
                className="w-full h-11 rounded-xl field-3d pl-10 pr-10 text-sm font-code text-ink placeholder:font-sans placeholder:text-muted/65 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                aria-label={showCurrentPw ? 'ซ่อนรหัสผ่านปัจจุบัน' : 'แสดงรหัสผ่านปัจจุบัน'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink transition-colors"
              >
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="page-new-pw" className="text-sm font-medium text-ink">
                รหัสผ่านใหม่
              </label>
              {newPassword.length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                    isNewPwValid
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-muted'
                  }`}
                >
                  {isNewPwValid && <CheckCircle2 className="w-3 h-3" />}
                  {newPwTrimmed.length}/{PASSWORD_MIN_LENGTH}–{PASSWORD_MAX_LENGTH} ตัว
                </span>
              )}
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="page-new-pw"
                type={showNewPw ? 'text' : 'password'}
                maxLength={PASSWORD_MAX_LENGTH}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value.slice(0, PASSWORD_MAX_LENGTH));
                  if (pwError) setPwError('');
                }}
                placeholder="ตั้งรหัสผ่านใหม่ 6–32 ตัวอักษร"
                autoComplete="new-password"
                required
                className="w-full h-11 rounded-xl field-3d pl-10 pr-10 text-sm font-code text-ink placeholder:font-sans placeholder:text-muted/65 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={showNewPw ? 'ซ่อนรหัสผ่านใหม่' : 'แสดงรหัสผ่านใหม่'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink transition-colors"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="page-confirm-pw" className="text-sm font-medium text-ink">
                ยืนยันรหัสผ่านใหม่
              </label>
              {confirmPassword.length > 0 && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    isConfirmMatch
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-500 dark:text-rose-400'
                  }`}
                >
                  {isConfirmMatch ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      ตรงกัน
                    </>
                  ) : (
                    'รหัสผ่านไม่ตรงกัน'
                  )}
                </span>
              )}
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="page-confirm-pw"
                type={showConfirmPw ? 'text' : 'password'}
                maxLength={PASSWORD_MAX_LENGTH}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value.slice(0, PASSWORD_MAX_LENGTH));
                  if (pwError) setPwError('');
                }}
                placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                autoComplete="new-password"
                required
                className="w-full h-11 rounded-xl field-3d pl-10 pr-10 text-sm font-code text-ink placeholder:font-sans placeholder:text-muted/65 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((v) => !v)}
                aria-label={showConfirmPw ? 'ซ่อนการยืนยันรหัสผ่าน' : 'แสดงการยืนยันรหัสผ่าน'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-ink transition-colors"
              >
                {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              loading={savingPw}
              disabled={!currentPassword.trim() || !isNewPwValid || !isConfirmMatch}
              icon={<KeyRound className="w-4 h-4" />}
            >
              เปลี่ยนรหัสผ่าน
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
