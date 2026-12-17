import React from 'react';
import {
  Sparkles,
  Lightbulb,
  Target,
  Rocket,
  Palette,
  FileText,
  Pin,
  Briefcase,
  BookOpen,
  Folder,
  Zap,
  LayoutGrid,
  Compass,
  Layers,
  CheckSquare,
  Columns3,
  CalendarDays,
  Brain,
  Code2,
  GraduationCap,
  Music,
  Camera,
  Heart,
  Globe,
  LucideIcon,
} from 'lucide-react';

export const ICON_MAP: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  lightbulb: Lightbulb,
  target: Target,
  rocket: Rocket,
  palette: Palette,
  'file-text': FileText,
  pin: Pin,
  briefcase: Briefcase,
  book: BookOpen,
  folder: Folder,
  zap: Zap,
  layout: LayoutGrid,
  compass: Compass,
  layers: Layers,
  'check-square': CheckSquare,
  columns: Columns3,
  calendar: CalendarDays,
  brain: Brain,
  code: Code2,
  'graduation-cap': GraduationCap,
  music: Music,
  camera: Camera,
  heart: Heart,
  globe: Globe,
};

/** Muted, low-saturation studio icon colors that pair softly with monochrome UI */
export const ICON_COLOR_MAP: Record<string, string> = {
  sparkles: 'text-[#5B6799] dark:text-[#96A2D4]',
  lightbulb: 'text-[#A67C37] dark:text-[#D4B06A]',
  target: 'text-[#A35757] dark:text-[#D48A8A]',
  rocket: 'text-[#3D7A80] dark:text-[#78B7BD]',
  palette: 'text-[#825B8C] dark:text-[#BA94C4]',
  'file-text': 'text-[#546A7B] dark:text-[#8FA8BC]',
  pin: 'text-[#9E604A] dark:text-[#CF937D]',
  briefcase: 'text-[#7D6652] dark:text-[#B59E8A]',
  book: 'text-[#4D7A61] dark:text-[#84B399]',
  folder: 'text-[#967746] dark:text-[#C9AA79]',
  zap: 'text-[#A88332] dark:text-[#D6B466]',
  layout: 'text-[#4F6D8F] dark:text-[#8AA8CA]',
  compass: 'text-[#3E786E] dark:text-[#77B2A8]',
  layers: 'text-[#6A6394] dark:text-[#A39CCC]',
  'check-square': 'text-[#547A58] dark:text-[#8BB390]',
  columns: 'text-[#4A728A] dark:text-[#85AEC6]',
  calendar: 'text-[#3E7872] dark:text-[#79B4AE]',
  brain: 'text-[#996070] dark:text-[#CC93A3]',
  code: 'text-[#4E6B8A] dark:text-[#89A6C5]',
  'graduation-cap': 'text-[#5D6696] dark:text-[#98A1D1]',
  music: 'text-[#8C5B7A] dark:text-[#C494B2]',
  camera: 'text-[#3F787E] dark:text-[#7AB3B9]',
  heart: 'text-[#A35B66] dark:text-[#D48E99]',
  globe: 'text-[#4A7566] dark:text-[#83B0A1]',
};

const EMOJI_TO_KEY: Record<string, string> = {
  '✨': 'sparkles',
  '💡': 'lightbulb',
  '🎯': 'target',
  '🚀': 'rocket',
  '🎨': 'palette',
  '📝': 'file-text',
  '📌': 'pin',
  '💼': 'briefcase',
  '📚': 'book',
  '📂': 'folder',
  '⚡': 'zap',
  '🧠': 'brain',
  '📋': 'columns',
};

interface BoardIconProps {
  name?: string;
  className?: string;
  /** Keep icon inheriting parent color (e.g. inside an inverted active button) */
  monochrome?: boolean;
}

export const BoardIcon: React.FC<BoardIconProps> = ({
  name = 'sparkles',
  className = 'w-4 h-4',
  monochrome = false,
}) => {
  const iconKey = EMOJI_TO_KEY[name] || name.toLowerCase();
  const IconComponent = ICON_MAP[iconKey] || Sparkles;
  const colorClass = monochrome ? '' : ICON_COLOR_MAP[iconKey] || ICON_COLOR_MAP.sparkles;

  return <IconComponent className={`${colorClass} ${className}`.trim()} />;
};
