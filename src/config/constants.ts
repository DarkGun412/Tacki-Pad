import { BoardLayout, BoardTemplate, PostType } from '../types';

export const BOARD_ICONS = [
  'sparkles',
  'lightbulb',
  'target',
  'rocket',
  'palette',
  'file-text',
  'pin',
  'briefcase',
  'book',
  'folder',
  'zap',
  'layout',
  'compass',
  'layers',
  'columns',
  'calendar',
  'brain',
  'code',
  'graduation-cap',
  'check-square',
  'music',
  'camera',
  'heart',
  'globe',
];

export const BOARD_ICON_LABELS: Record<string, string> = {
  sparkles: 'ประกายไอเดีย',
  lightbulb: 'หลอดไฟ',
  target: 'เป้าหมาย',
  rocket: 'จรวด',
  palette: 'จานสี',
  'file-text': 'เอกสาร',
  pin: 'ปักหมุด',
  briefcase: 'กระเป๋างาน',
  book: 'หนังสือ',
  folder: 'โฟลเดอร์',
  zap: 'สายฟ้า',
  layout: 'ตารางกริด',
  compass: 'เข็มทิศ',
  layers: 'เลเยอร์',
  columns: 'คอลัมน์',
  calendar: 'ปฏิทิน',
  brain: 'สมอง & ไอเดีย',
  code: 'โค้ด & โปรแกรม',
  'graduation-cap': 'การเรียน',
  'check-square': 'รายการงาน',
  music: 'ดนตรี & มีเดีย',
  camera: 'ภาพถ่าย & สื่อ',
  heart: 'บันทึกความรู้สึก',
  globe: 'เว็บ & ชุมชน',
};

export interface PostColorOption {
  id: string;
  name: string;
  swatchTop: string;
  swatchBottom: string;
  darkSwatch?: boolean;
  class: string;
}

/** 12 post card colors matching the exact 12 macOS folder colors */
export const POST_COLORS: PostColorOption[] = [
  {
    id: 'default',
    name: 'เทาแกรไฟต์ (ค่าเริ่มต้น)',
    swatchTop: '#4A4C52',
    swatchBottom: '#34363B',
    darkSwatch: true,
    class: 'bg-surface',
  },
  {
    id: 'silver',
    name: 'เงินซิลเวอร์',
    swatchTop: '#B8BBC3',
    swatchBottom: '#9397A0',
    class: 'bg-[#E2E3E9] dark:bg-[#2E2F33]',
  },
  {
    id: 'sky',
    name: 'ฟ้า macOS',
    swatchTop: '#6DB8F2',
    swatchBottom: '#4393D6',
    class: 'bg-[#D6EAFD] dark:bg-[#1E2B37]',
  },
  {
    id: 'indigo',
    name: 'ครามอินดิโก',
    swatchTop: '#7786CA',
    swatchBottom: '#5361A3',
    class: 'bg-[#DCE2F7] dark:bg-[#232638]',
  },
  {
    id: 'violet',
    name: 'ม่วงลาเวนเดอร์',
    swatchTop: '#A185CC',
    swatchBottom: '#7B5FA6',
    class: 'bg-[#E5DCF6] dark:bg-[#2B2537]',
  },
  {
    id: 'rose',
    name: 'ชมพูกุหลาบ',
    swatchTop: '#D9869C',
    swatchBottom: '#B55E76',
    class: 'bg-[#F4DAE2] dark:bg-[#35232A]',
  },
  {
    id: 'coral',
    name: 'แดงปะการัง',
    swatchTop: '#DE7D72',
    swatchBottom: '#BA564C',
    class: 'bg-[#F6DCD9] dark:bg-[#362422]',
  },
  {
    id: 'amber',
    name: 'ส้มอำพัน',
    swatchTop: '#E2A565',
    swatchBottom: '#BE7E3D',
    class: 'bg-[#F6E4CE] dark:bg-[#352A1F]',
  },
  {
    id: 'gold',
    name: 'เหลืองมัสตาร์ด',
    swatchTop: '#DEC068',
    swatchBottom: '#B8973D',
    class: 'bg-[#F3E9C6] dark:bg-[#332E1E]',
  },
  {
    id: 'sage',
    name: 'เขียวเซจ',
    swatchTop: '#7DB58E',
    swatchBottom: '#568E67',
    class: 'bg-[#D7ECDF] dark:bg-[#212F26]',
  },
  {
    id: 'teal',
    name: 'เขียวน้ำทะเล',
    swatchTop: '#63B2B4',
    swatchBottom: '#3D8A8C',
    class: 'bg-[#D4EBEB] dark:bg-[#1E2E2F]',
  },
  {
    id: 'espresso',
    name: 'น้ำตาลมอคค่า',
    swatchTop: '#947969',
    swatchBottom: '#6E5648',
    darkSwatch: true,
    class: 'bg-[#E6DCD3] dark:bg-[#2F2723]',
  },
];

export const BOARD_LAYOUTS: Array<{
  id: BoardLayout;
  name: string;
  description: string;
}> = [
  {
    id: 'masonry',
    name: 'มุมมองแมสนารี (Masonry)',
    description: 'จัดเรียงการ์ดอย่างเป็นระเบียบตามความสูงของเนื้อหา เหมาะกับทุกบอร์ด',
  },
  {
    id: 'column',
    name: 'มุมมองคอลัมน์ (Kanban)',
    description: 'จัดแบ่งการ์ดตามขั้นตอนงานหรือหมวดหมู่แบบคอลัมน์',
  },
  {
    id: 'whiteboard',
    name: 'มุมมองกระดานวาดรูป (Whiteboard)',
    description: 'วาดภาพ สเก็ตช์ แผนผัง และเขียนอธิบายไอเดียร่วมกันบนกระดานแบบเรียลไทม์',
  },
  {
    id: 'timeline',
    name: 'มุมมองป้ายขั้นตอน (Roadmap)',
    description: 'วางเส้นทางเวลาโปรเจกต์ ตั้งชื่อป้าย กำหนดวันเวลา และเพิ่มโน้ตในแต่ละขั้นตอน',
  },
  {
    id: 'calendar',
    name: 'มุมมองปฏิทิน (Calendar)',
    description: 'เพิ่มและจัดตารางโน้ตลงในแต่ละวันบนปฏิทินรายเดือน พร้อมลากย้ายวันได้',
  },
];

export const POST_TYPES: Array<{
  id: PostType;
  label: string;
  description: string;
}> = [
  { id: 'text', label: 'ข้อความ', description: 'จดบันทึก โน้ต ความคิด หรือข้อความทั่วไป' },
  { id: 'image', label: 'รูปภาพ', description: 'อัปโหลดภาพหรือวางลิงก์รูปภาพ' },
  { id: 'video', label: 'วิดีโอ', description: 'คลิปวิดีโอ YouTube หรือไฟล์วิดีโอ' },
  { id: 'file', label: 'ไฟล์', description: 'แชร์ไฟล์ PDF หรือไฟล์งานเอกสาร' },
  { id: 'code', label: 'โค้ด', description: 'แชร์ซอร์สโค้ดพร้อมไฮไลต์สีและปุ่มคัดลอกในคลิกเดียว' },
  { id: 'link', label: 'ลิงก์', description: 'บันทึกลิงก์พร้อมดึงพรีวิวเว็บไซต์' },
];

export interface CodeLanguageOption {
  id: string;
  label: string;
  short: string;
  dotColor: string;
}

export const CODE_LANGUAGES: CodeLanguageOption[] = [
  { id: 'typescript', label: 'TypeScript', short: 'TS', dotColor: '#4F77A8' },
  { id: 'javascript', label: 'JavaScript', short: 'JS', dotColor: '#B8953E' },
  { id: 'python', label: 'Python', short: 'PY', dotColor: '#4D7EA8' },
  { id: 'html', label: 'HTML', short: 'HTML', dotColor: '#B56348' },
  { id: 'css', label: 'CSS / Tailwind', short: 'CSS', dotColor: '#5B76A8' },
  { id: 'sql', label: 'SQL', short: 'SQL', dotColor: '#508275' },
  { id: 'bash', label: 'Bash / Terminal', short: 'SH', dotColor: '#588263' },
  { id: 'json', label: 'JSON', short: 'JSON', dotColor: '#8B795E' },
  { id: 'java', label: 'Java', short: 'JAVA', dotColor: '#A85F52' },
  { id: 'csharp', label: 'C#', short: 'C#', dotColor: '#7B5E96' },
  { id: 'cpp', label: 'C / C++', short: 'C++', dotColor: '#596E96' },
  { id: 'go', label: 'Go', short: 'GO', dotColor: '#488894' },
  { id: 'rust', label: 'Rust', short: 'RS', dotColor: '#9E6B4F' },
  { id: 'php', label: 'PHP', short: 'PHP', dotColor: '#6D6899' },
  { id: 'plaintext', label: 'Plain Text', short: 'TXT', dotColor: '#808088' },
];

export const DEFAULT_REACTION_KEYS = ['like', 'love', 'idea', 'celebrate'] as const;

export const REACTION_META: Record<
  string,
  { emoji: string; label: string }
> = {
  like: { emoji: '👍', label: 'ถูกใจ' },
  love: { emoji: '🖤', label: 'ชื่นชอบ' },
  idea: { emoji: '💡', label: 'ไอเดียยอดเยี่ยม' },
  celebrate: { emoji: '⚡', label: 'ยินดีด้วย' },
};

const EMOJI_TO_DEFAULT_KEY: Record<string, string> = {
  '👍': 'like',
  '🖤': 'love',
  '💡': 'idea',
  '⚡': 'celebrate',
};

export interface EmojiEntry {
  emoji: string;
  label: string;
  keywords: string;
}

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: EmojiEntry[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'popular',
    label: 'ยอดนิยม',
    icon: '✨',
    items: [
      { emoji: '👍', label: 'ถูกใจ', keywords: 'like thumbs up ดี โอเค ถูกใจ' },
      { emoji: '❤️', label: 'รักเลย', keywords: 'heart love รัก หัวใจ ชอบ' },
      { emoji: '🔥', label: 'เจ๋งมาก', keywords: 'fire hot lit ไฟ เจ๋ง สุดยอด' },
      { emoji: '🎉', label: 'ฉลอง', keywords: 'party celebrate tada ฉลอง ยินดี' },
      { emoji: '😂', label: 'ขำมาก', keywords: 'laugh lol haha ขำ หัวเราะ ตลก' },
      { emoji: '🚀', label: 'พุ่งทะยาน', keywords: 'rocket launch ship จรวด ลุย เร็ว' },
      { emoji: '💡', label: 'ไอเดียดี', keywords: 'idea bulb ไอเดีย คิดออก หลอดไฟ' },
      { emoji: '⚡', label: 'รวดเร็ว', keywords: 'zap fast lightning สายฟ้า ยินดี เร็ว' },
      { emoji: '👏', label: 'ปรบมือ', keywords: 'clap bravo ปรบมือ เยี่ยม เก่ง' },
      { emoji: '🙌', label: 'สุดยอด', keywords: 'hands yay สุดยอด เย้ ไชโย' },
      { emoji: '👀', label: 'น่าสนใจ', keywords: 'eyes look watch มอง ดู น่าสนใจ' },
      { emoji: '💯', label: 'เต็มร้อย', keywords: '100 perfect เต็มร้อย ถูกต้อง เป๊ะ' },
      { emoji: '✨', label: 'วิบวับ', keywords: 'sparkles magic ประกาย สวย วิบวับ' },
      { emoji: '🖤', label: 'ชื่นชอบ', keywords: 'black heart love ชื่นชอบ ดำ' },
      { emoji: '😍', label: 'หลงรัก', keywords: 'heart eyes love ชอบมาก น่ารัก' },
      { emoji: '💻', label: 'โค้ด', keywords: 'code laptop dev คอม โค้ด เขียนโปรแกรม' },
    ],
  },
  {
    id: 'smileys',
    label: 'อารมณ์',
    icon: '😊',
    items: [
      { emoji: '😀', label: 'ยิ้มกว้าง', keywords: 'smile happy ยิ้ม ดีใจ' },
      { emoji: '😄', label: 'ร่าเริง', keywords: 'grin happy ร่าเริง ยิ้ม' },
      { emoji: '😂', label: 'ขำน้ำตาไหล', keywords: 'joy laugh ขำ ตลก' },
      { emoji: '🤣', label: 'ฮาสุดๆ', keywords: 'rofl laugh ฮา ขำมาก' },
      { emoji: '😊', label: 'ยิ้มละมุน', keywords: 'blush cute ยิ้ม เขิน' },
      { emoji: '😍', label: 'ปลื้มมาก', keywords: 'love heart eyes ปลื้ม ชอบ' },
      { emoji: '🥰', label: 'อบอุ่นใจ', keywords: 'hearts cute น่ารัก อบอุ่น' },
      { emoji: '😎', label: 'เท่มาก', keywords: 'cool sunglasses เท่ คูล' },
      { emoji: '🤩', label: 'ตื่นตาตื่นใจ', keywords: 'star struck wow ว้าว ตื่นเต้น' },
      { emoji: '🥳', label: 'ปาร์ตี้', keywords: 'party birthday ปาร์ตี้ ฉลอง' },
      { emoji: '🤔', label: 'กำลังคิด', keywords: 'thinking hmm คิด สงสัย' },
      { emoji: '😮', label: 'ว้าว', keywords: 'wow surprised ตกใจ ว้าว' },
      { emoji: '🤯', label: 'ทึ่งมาก', keywords: 'mind blown ทึ่ง อึ้ง สุดยอด' },
      { emoji: '😭', label: 'ซึ้ง / ร้องไห้', keywords: 'cry sad ซึ้ง ร้องไห้ เสียใจ' },
      { emoji: '😴', label: 'ง่วงนอน', keywords: 'sleep tired ง่วง เหนื่อย' },
      { emoji: '🫡', label: 'รับทราบ', keywords: 'salute ok roger รับทราบ ครับ ค่ะ' },
    ],
  },
  {
    id: 'gestures',
    label: 'ท่าทาง',
    icon: '👏',
    items: [
      { emoji: '👍', label: 'เยี่ยม', keywords: 'thumbs up like ดี เยี่ยม' },
      { emoji: '👎', label: 'ไม่เห็นด้วย', keywords: 'thumbs down ไม่ดี แย่' },
      { emoji: '👏', label: 'ปรบมือ', keywords: 'clap ปรบมือ ชื่นชม' },
      { emoji: '🙌', label: 'ไชโย', keywords: 'raise hands เย้ สุดยอด' },
      { emoji: '🤝', label: 'ตกลง', keywords: 'handshake deal จับมือ ตกลง ร่วมมือ' },
      { emoji: '🙏', label: 'ขอบคุณ', keywords: 'pray thanks ขอบคุณ ไหว้ ขอ' },
      { emoji: '💪', label: 'สู้ๆ', keywords: 'muscle strong สู้ แข็งแกร่ง ลุย' },
      { emoji: '👌', label: 'โอเค', keywords: 'ok โอเค ได้เลย' },
      { emoji: '✌️', label: 'สู้ตาย', keywords: 'peace victory สู้ ชนะ' },
      { emoji: '🫶', label: 'ส่งใจ', keywords: 'heart hands ส่งใจ รัก ขอบคุณ' },
      { emoji: '🤙', label: 'ชิลๆ', keywords: 'call chill ชิล เท่' },
      { emoji: '👋', label: 'ทักทาย', keywords: 'wave hi hello สวัสดี ทักทาย' },
      { emoji: '👀', label: 'จับตาดู', keywords: 'eyes look ดู เช็ก' },
      { emoji: '🧠', label: 'ฉลาดมาก', keywords: 'brain smart สมอง ฉลาด ไอเดีย' },
      { emoji: '✍️', label: 'จดไว้ก่อน', keywords: 'write note จด บันทึก เขียน' },
      { emoji: '☕', label: 'พักจิบกาแฟ', keywords: 'coffee break กาแฟ พัก' },
    ],
  },
  {
    id: 'dev',
    label: 'งาน & โค้ด',
    icon: '💻',
    items: [
      { emoji: '💻', label: 'เขียนโค้ด', keywords: 'code laptop dev คอม โค้ด' },
      { emoji: '🐛', label: 'เจอบั๊ก', keywords: 'bug fix issue บั๊ก แก้บั๊ก' },
      { emoji: '🚀', label: 'ปล่อยขึ้นจริง', keywords: 'deploy launch ship จรวด ปล่อย' },
      { emoji: '🔧', label: 'กำลังปรับแก้', keywords: 'wrench fix tool ซ่อม แก้ไข' },
      { emoji: '✅', label: 'เรียบร้อย', keywords: 'check done pass เสร็จ ผ่าน ถูก' },
      { emoji: '❌', label: 'ติดปัญหา', keywords: 'cross error fail ผิด พลาด ยกเลิก' },
      { emoji: '⚠️', label: 'ระวัง', keywords: 'warning alert เตือน ระวัง' },
      { emoji: '📌', label: 'ปักหมุด', keywords: 'pin important ปักหมุด สำคัญ' },
      { emoji: '📝', label: 'โน้ต', keywords: 'memo note โน้ต เอกสาร' },
      { emoji: '🎯', label: 'ตรงเป้า', keywords: 'target goal เป้าหมาย ตรงประเด็น' },
      { emoji: '📊', label: 'ข้อมูล/กราฟ', keywords: 'chart data สถิติ กราฟ' },
      { emoji: '🔒', label: 'ปลอดภัย', keywords: 'lock security ล็อก ปลอดภัย' },
      { emoji: '🧩', label: 'ลงตัว', keywords: 'puzzle plugin จิ๊กซอว์ ลงตัว' },
      { emoji: '📦', label: 'แพ็กเกจ', keywords: 'package build กล่อง แพ็กเกจ' },
      { emoji: '🔗', label: 'ลิงก์', keywords: 'link url ลิงก์ เชื่อม' },
      { emoji: '⏱️', label: 'ด่วน', keywords: 'timer urgent เวลา ด่วน' },
    ],
  },
  {
    id: 'symbols',
    label: 'ฉลอง & สีสัน',
    icon: '🎉',
    items: [
      { emoji: '🎉', label: 'ยินดีด้วย', keywords: 'party celebrate ยินดี ฉลอง' },
      { emoji: '🎊', label: 'ฉลองใหญ่', keywords: 'confetti party ฉลอง' },
      { emoji: '🏆', label: 'ชนะเลิศ', keywords: 'trophy win รางวัล ชนะ' },
      { emoji: '🥇', label: 'ที่หนึ่ง', keywords: 'medal first อันดับหนึ่ง เก่ง' },
      { emoji: '⭐', label: 'ติดดาว', keywords: 'star favorite ดาว โปรด' },
      { emoji: '🌟', label: 'โดดเด่น', keywords: 'glowing star เด่น ยอดเยี่ยม' },
      { emoji: '✨', label: 'สวยงาม', keywords: 'sparkles สวย ประกาย' },
      { emoji: '🔥', label: 'มาแรง', keywords: 'fire ไฟ แรง เจ๋ง' },
      { emoji: '💥', label: 'ปังมาก', keywords: 'boom ปัง ระเบิด' },
      { emoji: '💯', label: 'เพอร์เฟกต์', keywords: '100 เต็มร้อย เป๊ะ' },
      { emoji: '❤️', label: 'หัวใจแดง', keywords: 'red heart รัก' },
      { emoji: '🖤', label: 'หัวใจดำ', keywords: 'black heart ชอบ เท่' },
      { emoji: '💙', label: 'หัวใจฟ้า', keywords: 'blue heart ฟ้า' },
      { emoji: '💚', label: 'หัวใจเขียว', keywords: 'green heart เขียว' },
      { emoji: '💜', label: 'หัวใจม่วง', keywords: 'purple heart ม่วง' },
      { emoji: '🧡', label: 'หัวใจส้ม', keywords: 'orange heart ส้ม' },
    ],
  },
];

const EMOJI_LABEL_MAP: Record<string, string> = {};
for (const cat of EMOJI_CATEGORIES) {
  for (const item of cat.items) {
    if (!EMOJI_LABEL_MAP[item.emoji]) {
      EMOJI_LABEL_MAP[item.emoji] = item.label;
    }
  }
}

/** Map default emojis back to their canonical keys so existing counts never duplicate */
export function canonicalizeReactionType(emojiOrKey: string): string {
  return EMOJI_TO_DEFAULT_KEY[emojiOrKey] || emojiOrKey;
}

export function getReactionDisplay(type: string): { emoji: string; label: string } {
  if (REACTION_META[type]) return REACTION_META[type];
  return {
    emoji: type,
    label: EMOJI_LABEL_MAP[type] || type,
  };
}

export const BOARD_TEMPLATES: BoardTemplate[] = [
  {
    id: 'blank',
    name: 'กระดานเปล่า',
    description: 'เริ่มต้นสร้างสรรค์กระดานใหม่ด้วยตัวเองอย่างอิสระ',
    icon: 'sparkles',
    layout: 'masonry',
    coverColor: 'from-neutral-900 via-neutral-800 to-black',
    backgroundColor: '#FAFAFC',
  },
  {
    id: 'brainstorm',
    name: 'กระดานวาดรูป & ระดมความคิด',
    description: 'พื้นที่วาดสเก็ตช์ แผนผัง โฟลว์ชาร์ต และเขียนอธิบายไอเดียร่วมกันบนกระดานแบบเรียลไทม์',
    icon: 'lightbulb',
    layout: 'whiteboard',
    coverColor: 'from-neutral-800 to-neutral-950',
    backgroundColor: '#F4F4F6',
    samplePosts: [
      {
        type: 'note',
        title: 'โจทย์สำคัญ',
        content: 'เราจะทำให้การระดมความคิดของทีมระยะไกลเป็นเรื่องง่ายและสนุกได้อย่างไร?',
        color: 'zinc',
        position: { x: 60, y: 60 },
      },
      {
        type: 'text',
        title: 'ฟีเจอร์เด่น',
        content: '1. ซิงก์ข้อมูลแบบเรียลไทม์\n2. ใช้งานง่ายด้วยคีย์บอร์ด\n3. รองรับการแนบไฟล์และลิงก์',
        color: 'smoke',
        position: { x: 380, y: 90 },
      },
    ],
  },
  {
    id: 'kanban',
    name: 'ติดตามงาน & คัมบัง',
    description: 'แบ่งคอลัมน์ติดตามงาน รอดำเนินการ กำลังทำ และเสร็จสิ้น',
    icon: 'target',
    layout: 'column',
    coverColor: 'from-zinc-700 via-zinc-800 to-zinc-900',
    backgroundColor: '#EDEDF0',
    columns: ['รอดำเนินการ', 'กำลังทำ', 'ตรวจสอบ', 'เสร็จสิ้น'],
    samplePosts: [
      {
        type: 'text',
        title: 'กำหนดเป้าหมายประจำสัปดาห์',
        content: 'ประชุมวางแผนร่วมกับทีมเพื่อสรุปหมุดหมายสำคัญ',
        color: 'default',
        columnName: 'รอดำเนินการ',
      },
      {
        type: 'note',
        title: 'ปรับแต่งระบบธีมขาวดำ',
        content: 'ทดสอบความคมชัดและแสงเงาของการ์ดในทุกหน้าจอ',
        color: 'zinc',
        columnName: 'กำลังทำ',
      },
    ],
  },
  {
    id: 'roadmap',
    name: 'เส้นทางโปรเจกต์ (Roadmap)',
    description: 'บันทึกเหตุการณ์และหมุดหมายสำคัญตามลำดับเวลาไทม์ไลน์',
    icon: 'rocket',
    layout: 'timeline',
    coverColor: 'from-slate-600 via-slate-700 to-slate-900',
    backgroundColor: '#FAFAFC',
    samplePosts: [
      {
        type: 'text',
        title: 'ระยะที่ 1 — วิจัยและวางระบบ',
        content: 'เก็บความต้องการของผู้ใช้ ออกแบบสถาปัตยกรรม และวางโครงสร้าง Clean Code',
        color: 'slate',
      },
      {
        type: 'text',
        title: 'ระยะที่ 2 — เปิดตัวเวอร์ชันทดสอบ',
        content: 'เปิดให้ผู้ใช้กลุ่มแรกทดลองใช้งานจริงและรับฟังข้อเสนอแนะ',
        color: 'smoke',
      },
    ],
  },
  {
    id: 'calendar-planner',
    name: 'ปฏิทิน & บันทึกประจำวัน',
    description: 'วางแผนตารางงาน นัดหมาย และจดโน้ตสั้นๆ ลงในแต่ละวันบนปฏิทิน',
    icon: 'calendar',
    layout: 'calendar',
    coverColor: 'from-neutral-800 via-zinc-800 to-neutral-900',
    backgroundColor: '#F6F6F8',
    samplePosts: [
      {
        type: 'note',
        title: 'สรุปแผนงานสัปดาห์นี้',
        content: 'คลิกที่วันใดก็ได้บนปฏิทินเพื่อเพิ่มโน้ตใหม่ หรือลากโน้ตข้ามวันเพื่อเลื่อนกำหนดการได้เลย',
        color: 'sky',
      },
    ],
  },
];
