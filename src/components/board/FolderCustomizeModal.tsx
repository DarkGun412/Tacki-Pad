import React, { useEffect, useState } from 'react';
import { Ban, Check } from 'lucide-react';
import { FOLDER_COLORS, FOLDER_ICON_LIST } from '../../config/folderStyles';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Tooltip } from '../ui/Tooltip';
import { FolderArt } from './FolderCard';

export interface FolderFormValues {
  name: string;
  color: string;
  icon: string | null;
}

interface FolderCustomizeModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialName?: string;
  initialColor?: string;
  initialIcon?: string | null;
  onClose: () => void;
  onSubmit: (values: FolderFormValues) => Promise<void> | void;
}

export const FolderCustomizeModal: React.FC<FolderCustomizeModalProps> = ({
  isOpen,
  mode,
  initialName = '',
  initialColor = 'graphite',
  initialIcon = null,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [icon, setIcon] = useState<string | null>(initialIcon);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setColor(initialColor || 'graphite');
      setIcon(initialIcon ?? null);
    }
  }, [isOpen, initialName, initialColor, initialIcon]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onSubmit({ name: trimmed, color, icon });
    } finally {
      setSaving(false);
    }
  };

  const activeColorMeta = FOLDER_COLORS.find((c) => c.id === color) || FOLDER_COLORS[0];
  const activeIconMeta = icon ? FOLDER_ICON_LIST.find((i) => i.id === icon) : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'edit' ? 'ปรับแต่งโฟลเดอร์' : 'สร้างโฟลเดอร์ใหม่'}
      subtitle="เลือกชื่อ สีโฟลเดอร์ และไอคอนกลางหน้าปกสไตล์ macOS"
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Split Left (Live Preview) / Right (All Settings Visible Without Scrolling) */}
        <div className="grid grid-cols-1 md:grid-cols-[268px_1fr] gap-5 sm:gap-6 items-stretch">
          {/* Left Column: Live 3D Folder Preview Stage */}
          <div className="flex flex-col items-center justify-between rounded-2xl field-3d bg-dot-grid px-5 py-6 text-center">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface/90 dark:bg-surface/80 border border-line/70 text-[11px] font-medium text-muted">
              ตัวอย่างโฟลเดอร์
            </span>

            <div className="my-4 flex flex-col items-center">
              <div className="scale-110 transition-transform duration-200">
                <FolderArt hasContent color={color} icon={icon} size="lg" />
              </div>
              <p className="mt-4 text-base font-display font-bold text-ink truncate max-w-[220px]">
                {name.trim() || 'ชื่อโฟลเดอร์'}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface/90 border border-line/70 text-[11px] font-medium text-muted">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeColorMeta.swatch }}
                  />
                  <span>{activeColorMeta.name}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface/90 border border-line/70 text-[11px] font-medium text-muted">
                  {activeIconMeta ? activeIconMeta.label : 'ไม่ใส่ไอคอน'}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-muted/85 leading-relaxed">
              ลากกระดานมาวางใส่โฟลเดอร์เพื่อจัดหมวดหมู่ได้ทันที
            </p>
          </div>

          {/* Right Column: Name, Colors & Full Icon Grid */}
          <div className="flex flex-col justify-between gap-4 min-w-0">
            {/* 1. Folder Name */}
            <Input
              label="ชื่อโฟลเดอร์"
              placeholder="เช่น คลังไอเดีย, งานออกแบบ, โปรเจกต์"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />

            {/* 2. 12 Folder Colors */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-ink">สีโฟลเดอร์ (12 สี)</label>
                <span className="text-xs text-muted">{activeColorMeta.name}</span>
              </div>
              <div className="grid grid-cols-6 gap-y-2.5 gap-x-2 p-3 rounded-2xl field-3d justify-items-center">
                {FOLDER_COLORS.map((c) => {
                  const selected = color === c.id;
                  return (
                    <Tooltip key={c.id} label={c.name} side="top" className="justify-center">
                      <button
                        type="button"
                        aria-label={c.name}
                        aria-pressed={selected}
                        onClick={() => setColor(c.id)}
                        style={{
                          background: `linear-gradient(180deg, ${c.frontTop} 0%, ${c.frontBottom} 100%)`,
                          boxShadow: selected
                            ? 'inset 0 1px 1px rgba(255,255,255,0.45), 0 0 0 2px rgb(var(--bg-popover)), 0 0 0 4px rgb(var(--text-ink))'
                            : 'inset 0 1px 1px rgba(255,255,255,0.35), 0 2px 4px rgba(0,0,0,0.18)',
                        }}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform duration-150 ${
                          selected ? 'scale-105' : 'hover:scale-110 active:scale-95'
                        }`}
                      >
                        {selected && (
                          <Check
                            className={`w-4 h-4 stroke-[2.75] ${
                              c.darkSurface ? 'text-white' : 'text-neutral-900/80'
                            }`}
                          />
                        )}
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            </div>

            {/* 3. Center Emblem Icon Picker (All 22 options visible in 2 balanced rows on desktop) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-ink">ไอคอนกลางหน้าโฟลเดอร์</label>
                <span className="text-xs text-muted">
                  {activeIconMeta ? activeIconMeta.label : 'ไม่ใส่ไอคอน'}
                </span>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-11 gap-1.5 p-2.5 rounded-2xl field-3d justify-items-center">
                {/* None option */}
                <Tooltip label="ไม่ใส่ไอคอน" side="top" className="justify-center">
                  <button
                    type="button"
                    aria-label="ไม่ใส่ไอคอน"
                    aria-pressed={icon === null}
                    onClick={() => setIcon(null)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                      icon === null
                        ? 'pill-3d text-ink ring-1 ring-ink/30'
                        : 'text-muted hover:text-ink hover:bg-surface/60'
                    }`}
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </Tooltip>

                {FOLDER_ICON_LIST.map((item) => {
                  const IconComp = item.icon;
                  const selected = icon === item.id;
                  return (
                    <Tooltip key={item.id} label={item.label} side="top" className="justify-center">
                      <button
                        type="button"
                        aria-label={item.label}
                        aria-pressed={selected}
                        onClick={() => setIcon(item.id)}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                          selected
                            ? 'pill-3d text-ink ring-1 ring-ink/30'
                            : 'text-muted hover:text-ink hover:bg-surface/60'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-line/60">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button type="submit" loading={saving} disabled={!name.trim()}>
            {mode === 'edit' ? 'บันทึกการปรับแต่ง' : 'สร้างโฟลเดอร์'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
