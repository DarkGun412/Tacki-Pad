import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { TriMode, useAccessibility } from '../../contexts/AccessibilityContext';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { Select, SelectOption } from './Select';

interface AccessibilityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TRI_MODE_OPTIONS: SelectOption<TriMode>[] = [
  { value: 'system', label: 'ระบบ' },
  { value: 'on', label: 'เปิด' },
  { value: 'off', label: 'ปิด' },
];

const MonochromeSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-all duration-200 focus:outline-none ${
      checked
        ? 'bg-neutral-900 dark:bg-white shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.6)]'
        : 'field-3d'
    }`}
  >
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded-full shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked
          ? 'translate-x-5 bg-white text-neutral-900 dark:bg-neutral-900 dark:text-white'
          : 'translate-x-0 bg-surface text-transparent dark:bg-neutral-500'
      }`}
    >
      <Check className={`w-3.5 h-3.5 stroke-[2.75] transition-opacity ${checked ? 'opacity-100' : 'opacity-0'}`} />
    </span>
  </button>
);

export const AccessibilityModal: React.FC<AccessibilityModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { settings, updateSetting } = useAccessibility();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[role="listbox"]')) return;
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const { mounted, exiting } = useAnimatedPresence(isOpen, 175);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
        exiting ? 'pointer-events-none' : ''
      }`}
      role={exiting ? undefined : 'dialog'}
      aria-modal={exiting ? undefined : 'true'}
      aria-hidden={exiting || undefined}
      aria-labelledby="accessibility-modal-title"
    >
      <div
        className={`fixed inset-0 bg-black/55 backdrop-blur-sm ${
          exiting ? 'animate-fade-out' : 'animate-fade-in'
        }`}
        onClick={exiting ? undefined : onClose}
      />

      <div
        className={`relative z-10 w-full max-w-[540px] max-h-[90dvh] overflow-y-auto rounded-3xl surface-3d p-4 sm:p-6 ${
          exiting ? 'animate-scale-out' : 'animate-scale-in'
        }`}
      >
        {/* Centered Header with Top-Right Circular 3D Close Button */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="w-9 shrink-0" aria-hidden="true" />

          <h2
            id="accessibility-modal-title"
            className="text-lg font-display font-bold text-ink text-center"
          >
            การตั้งค่าการเข้าถึง
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-9 h-9 rounded-full btn-3d btn-3d-light text-muted hover:text-ink flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unified Grouped Settings Surface Card */}
        <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 px-4 sm:px-5 py-1 divide-y divide-line/70">
          {/* Row 1: Keyboard Shortcuts */}
          <div className="py-4 flex items-center justify-between gap-3 sm:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">แป้นพิมพ์ลัด</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                เปิดใช้งานปุ่มลัดในหน้าบอร์ด: C สำหรับเพิ่มโพสต์ใหม่, / สำหรับเปิดช่องค้นหา และ Esc สำหรับปิดหน้าต่าง
              </p>
            </div>
            <MonochromeSwitch
              checked={settings.keyboardShortcuts}
              onChange={(next) => updateSetting('keyboardShortcuts', next)}
              ariaLabel="เปิดใช้งานแป้นพิมพ์ลัด"
            />
          </div>

          {/* Row 2: Auto-Dismiss Toasts */}
          <div className="py-4 flex items-center justify-between gap-3 sm:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">ปิดข้อความแอปโดยอัตโนมัติ</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                หากเปิดใช้งาน ข้อความยืนยันและคำเตือนจะหายไปโดยอัตโนมัติหลังจากเวลาผ่านไปสั้นๆ แต่หากปิดใช้งาน คุณจะต้องคลิกปิดข้อความเหล่านั้นด้วยตนเอง
              </p>
            </div>
            <MonochromeSwitch
              checked={settings.autoDismissToasts}
              onChange={(next) => updateSetting('autoDismissToasts', next)}
              ariaLabel="ปิดข้อความแอปโดยอัตโนมัติ"
            />
          </div>

          {/* Row 3: High Contrast Mode */}
          <div className="py-4 flex items-center justify-between gap-3 sm:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">โหมดความคมชัดสูง</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                ปรับคอนทราสต์เพื่อให้ข้อความ ขอบ และปุ่มต่างๆ อ่านได้ชัดเจนยิ่งขึ้น
              </p>
            </div>
            <div className="shrink-0">
              <Select
                value={settings.highContrast}
                onChange={(val) => updateSetting('highContrast', val)}
                options={TRI_MODE_OPTIONS}
                variant="button"
                size="sm"
                align="right"
                ariaLabel="โหมดความคมชัดสูง"
                className="min-w-[88px] sm:min-w-[100px] !rounded-full"
                menuClassName="min-w-[120px]"
              />
            </div>
          </div>

          {/* Row 4: Reduce Motion */}
          <div className="py-4 flex items-center justify-between gap-3 sm:gap-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">ลดการเคลื่อนไหว</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                ลดแอนิเมชั่นและการเปลี่ยนฉากในแอป เพื่อความสบายตา
              </p>
            </div>
            <div className="shrink-0">
              <Select
                value={settings.reduceMotion}
                onChange={(val) => updateSetting('reduceMotion', val)}
                options={TRI_MODE_OPTIONS}
                variant="button"
                size="sm"
                align="right"
                ariaLabel="ลดการเคลื่อนไหว"
                className="min-w-[88px] sm:min-w-[100px] !rounded-full"
                menuClassName="min-w-[120px]"
              />
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
