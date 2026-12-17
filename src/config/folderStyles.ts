import {
  BookOpen,
  Bookmark,
  Briefcase,
  Camera,
  Code2,
  Coffee,
  FileText,
  Flame,
  Folder as FolderIcon,
  Globe,
  Heart,
  Layers,
  Lightbulb,
  Lock,
  Music,
  Palette,
  Rocket,
  Sparkles,
  Star,
  Target,
  Zap,
  LucideIcon,
} from 'lucide-react';

export interface FolderColorPreset {
  id: string;
  name: string;
  swatch: string;
  frontTop: string;
  frontBottom: string;
  backTop: string;
  backBottom: string;
  bevel: string;
  emblem: string;
  emblemShadow: string;
  darkSurface?: boolean;
}

/** 12 macOS-inspired muted/studio folder colors */
export const FOLDER_COLORS: FolderColorPreset[] = [
  {
    id: 'graphite',
    name: 'เทาแกรไฟต์',
    swatch: '#484A50',
    frontTop: '#4A4C52',
    frontBottom: '#34363B',
    backTop: '#3A3C42',
    backBottom: '#282A2E',
    bevel: 'rgba(255, 255, 255, 0.14)',
    emblem: 'rgba(255, 255, 255, 0.34)',
    emblemShadow: 'drop-shadow(0 -1px 0 rgba(0, 0, 0, 0.38))',
    darkSurface: true,
  },
  {
    id: 'silver',
    name: 'เงินซิลเวอร์',
    swatch: '#A4A7AF',
    frontTop: '#B8BBC3',
    frontBottom: '#9397A0',
    backTop: '#9DA0A9',
    backBottom: '#7E828B',
    bevel: 'rgba(255, 255, 255, 0.42)',
    emblem: 'rgba(26, 28, 34, 0.34)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.36))',
  },
  {
    id: 'sky',
    name: 'ฟ้า macOS',
    swatch: '#58A7E5',
    frontTop: '#6DB8F2',
    frontBottom: '#4393D6',
    backTop: '#4F9BD9',
    backBottom: '#367AB8',
    bevel: 'rgba(255, 255, 255, 0.35)',
    emblem: 'rgba(14, 52, 92, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.28))',
  },
  {
    id: 'indigo',
    name: 'ครามอินดิโก',
    swatch: '#6675B8',
    frontTop: '#7786CA',
    frontBottom: '#5361A3',
    backTop: '#5E6CB0',
    backBottom: '#434F8C',
    bevel: 'rgba(255, 255, 255, 0.28)',
    emblem: 'rgba(18, 25, 64, 0.38)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.22))',
  },
  {
    id: 'violet',
    name: 'ม่วงลาเวนเดอร์',
    swatch: '#9074BA',
    frontTop: '#A185CC',
    frontBottom: '#7B5FA6',
    backTop: '#876BB2',
    backBottom: '#654C8D',
    bevel: 'rgba(255, 255, 255, 0.28)',
    emblem: 'rgba(42, 20, 74, 0.38)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.22))',
  },
  {
    id: 'rose',
    name: 'ชมพูกุหลาบ',
    swatch: '#CA748B',
    frontTop: '#D9869C',
    frontBottom: '#B55E76',
    backTop: '#C16B82',
    backBottom: '#9B4C62',
    bevel: 'rgba(255, 255, 255, 0.30)',
    emblem: 'rgba(74, 18, 36, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.24))',
  },
  {
    id: 'coral',
    name: 'แดงปะการัง',
    swatch: '#CF6B60',
    frontTop: '#DE7D72',
    frontBottom: '#BA564C',
    backTop: '#C46258',
    backBottom: '#9E453C',
    bevel: 'rgba(255, 255, 255, 0.30)',
    emblem: 'rgba(78, 22, 16, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.24))',
  },
  {
    id: 'amber',
    name: 'ส้มอำพัน',
    swatch: '#D49452',
    frontTop: '#E2A565',
    frontBottom: '#BE7E3D',
    backTop: '#C98B4B',
    backBottom: '#A36B30',
    bevel: 'rgba(255, 255, 255, 0.34)',
    emblem: 'rgba(76, 40, 8, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.28))',
  },
  {
    id: 'gold',
    name: 'เหลืองมัสตาร์ด',
    swatch: '#CFAF53',
    frontTop: '#DEC068',
    frontBottom: '#B8973D',
    backTop: '#C4A54B',
    backBottom: '#9D802F',
    bevel: 'rgba(255, 255, 255, 0.38)',
    emblem: 'rgba(72, 56, 10, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.32))',
  },
  {
    id: 'sage',
    name: 'เขียวเซจ',
    swatch: '#6AA37C',
    frontTop: '#7DB58E',
    frontBottom: '#568E67',
    backTop: '#639B74',
    backBottom: '#477957',
    bevel: 'rgba(255, 255, 255, 0.30)',
    emblem: 'rgba(16, 58, 30, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.24))',
  },
  {
    id: 'teal',
    name: 'เขียวน้ำทะเล',
    swatch: '#4F9EA0',
    frontTop: '#63B2B4',
    frontBottom: '#3D8A8C',
    backTop: '#4A9597',
    backBottom: '#327375',
    bevel: 'rgba(255, 255, 255, 0.30)',
    emblem: 'rgba(12, 56, 58, 0.36)',
    emblemShadow: 'drop-shadow(0 1px 0 rgba(255, 255, 255, 0.24))',
  },
  {
    id: 'espresso',
    name: 'น้ำตาลมอคค่า',
    swatch: '#846A5B',
    frontTop: '#947969',
    frontBottom: '#6E5648',
    backTop: '#7B6253',
    backBottom: '#5C463A',
    bevel: 'rgba(255, 255, 255, 0.20)',
    emblem: 'rgba(255, 255, 255, 0.32)',
    emblemShadow: 'drop-shadow(0 -1px 0 rgba(0, 0, 0, 0.32))',
    darkSurface: true,
  },
];

export const FOLDER_ICON_LIST: Array<{ id: string; label: string; icon: LucideIcon }> = [
  { id: 'book', label: 'หนังสือ', icon: BookOpen },
  { id: 'briefcase', label: 'งาน', icon: Briefcase },
  { id: 'sparkles', label: 'พิเศษ', icon: Sparkles },
  { id: 'lightbulb', label: 'ไอเดีย', icon: Lightbulb },
  { id: 'rocket', label: 'โปรเจกต์', icon: Rocket },
  { id: 'palette', label: 'ออกแบบ', icon: Palette },
  { id: 'target', label: 'เป้าหมาย', icon: Target },
  { id: 'heart', label: 'ชื่นชอบ', icon: Heart },
  { id: 'star', label: 'ดาวเด่น', icon: Star },
  { id: 'code', label: 'โค้ด', icon: Code2 },
  { id: 'music', label: 'ดนตรี', icon: Music },
  { id: 'camera', label: 'ภาพถ่าย', icon: Camera },
  { id: 'globe', label: 'เว็บ/โลก', icon: Globe },
  { id: 'lock', label: 'ส่วนตัว', icon: Lock },
  { id: 'bookmark', label: 'บุ๊กมาร์ก', icon: Bookmark },
  { id: 'flame', label: 'สำคัญ', icon: Flame },
  { id: 'coffee', label: 'พักผ่อน', icon: Coffee },
  { id: 'file-text', label: 'เอกสาร', icon: FileText },
  { id: 'layers', label: 'เลเยอร์', icon: Layers },
  { id: 'zap', label: 'ด่วน', icon: Zap },
  { id: 'folder', label: 'โฟลเดอร์', icon: FolderIcon },
];

export function getFolderColor(colorId?: string | null): FolderColorPreset {
  return FOLDER_COLORS.find((c) => c.id === colorId) || FOLDER_COLORS[0];
}

export function getFolderIconComponent(iconId?: string | null): LucideIcon | null {
  if (!iconId) return null;
  return FOLDER_ICON_LIST.find((i) => i.id === iconId)?.icon || null;
}
