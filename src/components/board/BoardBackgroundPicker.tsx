import React from 'react';
import { Check, Image as ImageIcon, Plus, Slash, Upload, X } from 'lucide-react';
import { BoardBackgroundPattern } from '../../types';
import {
  BOARD_BACKGROUND_COLORS,
  BOARD_BACKGROUND_OPTIONS,
  BoardBackgroundOption,
  getBackgroundOption,
  getBackgroundTintLabel,
  resolveBackgroundTintHex,
} from '../../config/boardBackgrounds';
import { BoardBackgroundLayer } from './BoardBackgroundLayer';
import { Input } from '../ui/Input';
import { Tooltip } from '../ui/Tooltip';
import { CustomColorPicker } from '../ui/CustomColorPicker';

interface BoardBackgroundPickerProps {
  pattern: BoardBackgroundPattern;
  opacity: number;
  imageUrl: string;
  tint?: string;
  tintIntensity?: number;
  onPatternChange: (next: BoardBackgroundPattern) => void;
  onOpacityChange: (next: number) => void;
  onImageUrlChange: (next: string) => void;
  onTintChange?: (next: string) => void;
  onTintIntensityChange?: (next: number) => void;
  onUploadFile?: (file: File) => Promise<void>;
  uploading?: boolean;
}

const ROW_1 = BOARD_BACKGROUND_OPTIONS.filter((o) => o.row === 1);
const ROW_2 = BOARD_BACKGROUND_OPTIONS.filter((o) => o.row === 2);
const ROW_3 = BOARD_BACKGROUND_OPTIONS.filter((o) => o.row === 3);

export const BoardBackgroundPicker: React.FC<BoardBackgroundPickerProps> = ({
  pattern,
  opacity,
  imageUrl,
  tint = 'default',
  tintIntensity = 0,
  onPatternChange,
  onOpacityChange,
  onImageUrlChange,
  onTintChange,
  onTintIntensityChange,
  onUploadFile,
  uploading = false,
}) => {
  const activeOption = getBackgroundOption(pattern);
  const isNone = pattern === 'none';

  const resolvedTintHex = resolveBackgroundTintHex(tint);
  const isDefaultTint = !resolvedTintHex;
  const isCustomHexTint =
    !isDefaultTint && !BOARD_BACKGROUND_COLORS.some((c) => c.id === tint);
  const tintLabel = getBackgroundTintLabel(tint);

  const handleSelectTint = (nextTint: string) => {
    if (!onTintChange) return;
    onTintChange(nextTint);
    if (nextTint === 'default') {
      onTintIntensityChange?.(0);
    } else if (isDefaultTint || tintIntensity === 0) {
      onTintIntensityChange?.(40);
    }
  };

  const handleSelectOption = (opt: BoardBackgroundOption) => {
    const prevDefault = activeOption.defaultOpacity;
    onPatternChange(opt.id);
    if (opt.id === 'none') {
      return;
    }
    if (pattern === 'none' || opacity === 0 || opacity === prevDefault) {
      onOpacityChange(opt.defaultOpacity);
    } else if (opt.id === 'gradient' && opacity < 25) {
      onOpacityChange(opt.defaultOpacity);
    } else if (opt.id === 'custom' && opacity < 20) {
      onOpacityChange(opt.defaultOpacity);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadFile) return;
    await onUploadFile(file);
  };

  const renderTileButton = (opt: BoardBackgroundOption) => {
    const active = pattern === opt.id;
    const isPlus = opt.id === 'custom';
    return (
      <Tooltip
        key={opt.id}
        label={opt.thaiLabel}
        side="top"
        className="w-full"
        disabled={!isPlus && opt.thaiLabel === opt.label}
      >
        <button
          type="button"
          role="radio"
          aria-checked={active}
          aria-label={opt.thaiLabel}
          onClick={() => handleSelectOption(opt)}
          className={`w-full h-11 px-2 rounded-xl text-xs font-medium flex items-center justify-center transition-all duration-150 ${
            active
              ? 'option-3d-active text-ink font-semibold'
              : 'option-3d text-muted hover:text-ink'
          }`}
        >
          {isPlus ? (
            <Plus className="w-4 h-4 stroke-[2.25]" />
          ) : (
            <span className="truncate">{opt.label}</span>
          )}
        </button>
      </Tooltip>
    );
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Board Background Color + Color Intensity */}
      {onTintChange && onTintIntensityChange && (
        <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-medium text-ink">
              สีพื้นหลังกระดาน
            </label>
            <span className="text-xs text-muted tabular-nums truncate">
              {tintLabel}
              {!isDefaultTint ? ` · ${tintIntensity}%` : ''}
            </span>
          </div>

          {/* 12 Curated Studio Color Swatches + TackiPad Studio Custom Color Picker */}
          <div
            role="radiogroup"
            aria-label="เลือกสีพื้นหลังกระดาน"
            className="flex items-center flex-wrap gap-2.5"
          >
            {BOARD_BACKGROUND_COLORS.map((c) => {
              const isSelected =
                c.id === 'default' ? isDefaultTint : tint === c.id;
              return (
                <Tooltip key={c.id} label={c.name} side="top">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={c.name}
                    onClick={() => handleSelectTint(c.id)}
                    style={{
                      background: `linear-gradient(180deg, ${c.swatchTop} 0%, ${c.swatchBottom} 100%)`,
                      boxShadow: isSelected
                        ? 'inset 0 1px 1px rgba(255,255,255,0.45), 0 0 0 2px rgb(var(--bg-popover)), 0 0 0 3.5px rgb(var(--text-ink))'
                        : 'inset 0 1px 1px rgba(255,255,255,0.4), 0 1.5px 3px rgba(0,0,0,0.18)',
                    }}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform ${
                      isSelected ? 'scale-105' : 'hover:scale-110 active:scale-95'
                    }`}
                  >
                    {c.id === 'default' ? (
                      <Slash className="w-3.5 h-3.5 text-neutral-600" />
                    ) : (
                      isSelected && (
                        <Check
                          className={`w-3.5 h-3.5 stroke-[3] ${
                            c.darkSwatch ? 'text-white' : 'text-neutral-900/80'
                          }`}
                        />
                      )
                    )}
                  </button>
                </Tooltip>
              );
            })}

            {/* TackiPad Custom Monochrome-Studio Color Picker */}
            <CustomColorPicker
              value={resolvedTintHex || '#69B3EE'}
              isCustomActive={isCustomHexTint}
              onChange={(hex) => handleSelectTint(hex)}
              ariaLabel="เลือกสีพื้นหลังเพิ่มเติม"
            />
          </div>

          {/* Background Color Intensity Slider */}
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-ink">
                ความเข้มของสีพื้นหลัง
              </span>
              <span className="text-xs font-medium text-muted tabular-nums shrink-0">
                {isDefaultTint ? '0%' : `${tintIntensity}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={isDefaultTint ? 0 : tintIntensity}
              disabled={isDefaultTint}
              aria-label="ความเข้มของสีพื้นหลัง"
              onChange={(e) => onTintIntensityChange(Number(e.target.value))}
              className="mono-slider w-full"
            />
          </div>
        </div>
      )}

      {/* Section 2: Board Background Pattern + Pattern Visibility */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm font-medium text-ink">
            ลวดลายพื้นหลัง
          </label>
          <span className="text-xs text-muted tabular-nums truncate">
            {activeOption.thaiLabel}
            {!isNone ? ` · ${opacity}%` : ''}
          </span>
        </div>

        {/* 3-Row Option Grid (6 / 6 / 5 on desktop matching reference, 3-col on mobile) */}
        <div
          role="radiogroup"
          aria-label="เลือกรูปแบบพื้นหลังกระดาน"
          className="space-y-2"
        >
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {ROW_1.map(renderTileButton)}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {ROW_2.map(renderTileButton)}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {ROW_3.map(renderTileButton)}
          </div>
        </div>

        {/* Custom Image Input Panel when '+' is selected */}
        {pattern === 'custom' && (
          <div className="p-3.5 rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 space-y-2.5 animate-fade-in">
            <div className="flex flex-col sm:flex-row gap-2 items-end">
              <div className="flex-1 w-full">
                <Input
                  label="ลิงก์รูปภาพพื้นหลัง (URL)"
                  placeholder="https://images.unsplash.com/..."
                  leftIcon={<ImageIcon className="w-4 h-4" />}
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => onImageUrlChange(e.target.value)}
                />
              </div>
              {onUploadFile && (
                <label className="cursor-pointer w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl btn-3d btn-3d-light text-xs font-medium text-ink shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? 'กำลังเตรียมรูป...' : 'อัปโหลดรูปภาพ'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFilePick}
                    disabled={uploading}
                  />
                </label>
              )}
            </div>
            {imageUrl && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                <span className="truncate">
                  {imageUrl.startsWith('data:')
                    ? 'ใช้รูปภาพที่อัปโหลดจากเครื่องแล้ว'
                    : `รูปภาพ: ${imageUrl}`}
                </span>
                <button
                  type="button"
                  onClick={() => onImageUrlChange('')}
                  className="inline-flex items-center gap-1 text-muted hover:text-rose-500 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  ล้างรูป
                </button>
              </div>
            )}
          </div>
        )}

        {/* Pattern Visibility Slider Card + Live Combined Preview */}
        <div className="rounded-2xl bg-elevated/60 dark:bg-[#1a1a1a] border border-line/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-semibold text-ink">
              ความชัดของลวดลาย
            </span>
            <span className="text-xs font-medium text-muted tabular-nums shrink-0">
              {isNone ? '0%' : `${opacity}%`}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={isNone ? 0 : opacity}
              disabled={isNone}
              aria-label="ความชัดของลวดลายพื้นหลัง"
              onChange={(e) => onOpacityChange(Number(e.target.value))}
              className="mono-slider flex-1 w-full"
            />
          </div>

          {/* Live Combined Color + Pattern Preview Strip */}
          <div className="relative h-16 w-full rounded-xl border border-line/70 bg-canvas overflow-hidden flex items-center justify-center">
            <BoardBackgroundLayer
              pattern={pattern}
              opacity={isNone ? 0 : opacity}
              imageUrl={imageUrl}
              tint={tint}
              tintIntensity={isDefaultTint ? 0 : tintIntensity}
              positioning="absolute"
            />
            <span className="relative z-10 px-3 py-1 rounded-full bg-surface/85 backdrop-blur-sm border border-line/60 text-[11px] font-medium text-muted">
              {isNone && isDefaultTint
                ? 'พื้นหลังเรียบ (ค่าเริ่มต้น)'
                : pattern === 'custom' && !imageUrl && isDefaultTint
                ? 'วางลิงก์หรืออัปโหลดรูปภาพเพื่อดูตัวอย่าง'
                : [
                    !isDefaultTint ? `สี${tintLabel} ${tintIntensity}%` : null,
                    !isNone ? `${activeOption.label} ${opacity}%` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
