import React from 'react';
import {
  ArrowDownAZ,
  ArrowUpDown,
  CalendarDays,
  CalendarPlus,
  Clock,
  Columns3,
  Filter,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  List,
  MessageSquare,
  Brush,
  Milestone,
} from 'lucide-react';
import { BoardLayout } from '../../types';
import { BOARD_LAYOUTS } from '../../config/constants';
import { Tooltip } from '../ui/Tooltip';
import { Select, SelectOption } from '../ui/Select';

export type SortOption = 'updated' | 'created' | 'title' | 'posts';
export type ViewMode = 'grid' | 'list';

interface DashboardToolbarProps {
  layoutFilter: BoardLayout | 'all';
  onLayoutFilter: (l: BoardLayout | 'all') => void;
  sortBy: SortOption;
  onSort: (s: SortOption) => void;
  viewMode: ViewMode;
  onViewMode: (v: ViewMode) => void;
}

const LAYOUT_ICONS: Record<BoardLayout, React.ReactNode> = {
  masonry: <LayoutDashboard className="w-4 h-4" />,
  whiteboard: <Brush className="w-4 h-4" />,
  column: <Columns3 className="w-4 h-4" />,
  timeline: <Milestone className="w-4 h-4" />,
  calendar: <CalendarDays className="w-4 h-4" />,
};

const LAYOUT_OPTIONS: SelectOption<BoardLayout | 'all'>[] = [
  { value: 'all', label: 'ทุกมุมมอง', icon: <Layers className="w-4 h-4" /> },
  ...BOARD_LAYOUTS.map((l) => ({
    value: l.id,
    label: l.name,
    icon: LAYOUT_ICONS[l.id],
  })),
];

const SORT_OPTIONS: SelectOption<SortOption>[] = [
  { value: 'updated', label: 'อัปเดตล่าสุด', icon: <Clock className="w-4 h-4" /> },
  { value: 'created', label: 'สร้างล่าสุด', icon: <CalendarPlus className="w-4 h-4" /> },
  { value: 'title', label: 'ชื่อ (ก-ฮ / A-Z)', icon: <ArrowDownAZ className="w-4 h-4" /> },
  { value: 'posts', label: 'จำนวนโพสต์มากสุด', icon: <MessageSquare className="w-4 h-4" /> },
];

export const DashboardToolbar: React.FC<DashboardToolbarProps> = ({
  layoutFilter,
  onLayoutFilter,
  sortBy,
  onSort,
  viewMode,
  onViewMode,
}) => (
  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
    <Select
      value={layoutFilter}
      onChange={onLayoutFilter}
      options={LAYOUT_OPTIONS}
      icon={<Filter className="w-3.5 h-3.5" />}
      ariaLabel="กรองตามรูปแบบมุมมอง"
      variant="button"
      size="sm"
      className="flex-1 min-w-[125px] sm:flex-none sm:min-w-[148px]"
      menuClassName="min-w-[230px]"
    />

    <Select
      value={sortBy}
      onChange={onSort}
      options={SORT_OPTIONS}
      icon={<ArrowUpDown className="w-3.5 h-3.5" />}
      ariaLabel="เรียงลำดับกระดาน"
      variant="button"
      size="sm"
      align="right"
      className="flex-1 min-w-[120px] sm:flex-none sm:min-w-[138px]"
      menuClassName="min-w-[200px]"
    />

    <div
      className="inline-flex p-1 rounded-xl field-3d gap-0.5 shrink-0"
      role="group"
      aria-label="โหมดการแสดงผล"
    >
      {(
        [
          { id: 'grid', label: 'มุมมองการ์ด', icon: LayoutGrid },
          { id: 'list', label: 'มุมมองตาราง', icon: List },
        ] as const
      ).map((v) => {
        const Icon = v.icon;
        return (
          <Tooltip key={v.id} label={v.label} side="bottom">
            <button
              onClick={() => onViewMode(v.id)}
              aria-label={v.label}
              aria-pressed={viewMode === v.id}
              className={`w-8 h-7 rounded-lg flex items-center justify-center transition-all ${
                viewMode === v.id ? 'pill-3d text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          </Tooltip>
        );
      })}
    </div>
  </div>
);
