import React from 'react';
import { BOARD_ICONS, BOARD_ICON_LABELS } from '../../config/constants';
import { BoardIcon } from '../ui/BoardIcon';
import { Tooltip } from '../ui/Tooltip';

interface BoardIconPickerProps {
  value: string;
  onChange: (icon: string) => void;
  label?: string;
}

export const BoardIconPicker: React.FC<BoardIconPickerProps> = ({
  value,
  onChange,
  label = 'ไอคอนกระดาน',
}) => {
  const activeLabel = BOARD_ICON_LABELS[value] ?? value;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-sm font-medium text-ink">{label}</label>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted">
          <BoardIcon name={value} className="w-3.5 h-3.5" />
          <span>{activeLabel}</span>
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={label}
        className="grid grid-cols-4 sm:grid-cols-8 gap-2 p-2.5 rounded-2xl field-3d"
      >
        {BOARD_ICONS.map((ic) => {
          const active = value === ic;
          const icLabel = BOARD_ICON_LABELS[ic] ?? ic;
          return (
            <Tooltip key={ic} label={icLabel} side="top" className="w-full">
              <button
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={icLabel}
                onClick={() => onChange(ic)}
                className={`group h-11 w-full rounded-xl flex items-center justify-center transition-all duration-150 ${
                  active
                    ? 'option-3d-active'
                    : 'bg-transparent hover:bg-surface/85 dark:hover:bg-[#2a2a2a] active:scale-95'
                }`}
              >
                <BoardIcon
                  name={ic}
                  className={`w-5 h-5 transition-transform duration-150 ${
                    active
                      ? 'scale-105'
                      : 'opacity-80 group-hover:opacity-100 group-hover:scale-105'
                  }`}
                />
              </button>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
};
