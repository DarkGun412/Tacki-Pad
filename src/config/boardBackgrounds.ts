import { Board, BoardBackgroundPattern } from '../types';

export interface BoardBackgroundOption {
  id: BoardBackgroundPattern;
  label: string;
  thaiLabel: string;
  row: 1 | 2 | 3;
  defaultOpacity: number;
  tileSize?: string;
  svg?: string;
}

function toSvgDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return `url("data:image/svg+xml,${encodeURIComponent(compact)}")`;
}

/**
 * 17 Monochrome Studio Board Background Presets
 * Every SVG tile uses pure neutral #111111 strokes/fills on a transparent canvas;
 * in Dark Mode the layer applies `dark:invert` so every pattern stays 100% pure monochrome
 * (R = G = B, zero blue/slate tint) in both Light & Dark themes.
 */
export const BOARD_BACKGROUND_OPTIONS: BoardBackgroundOption[] = [
  // Row 1 (6 items)
  {
    id: 'none',
    label: 'ไม่มี',
    thaiLabel: 'ไม่มีลวดลายพื้นหลัง',
    row: 1,
    defaultOpacity: 0,
  },
  {
    id: 'bricks',
    label: 'ลายอิฐ',
    thaiLabel: 'ลายอิฐ',
    row: 1,
    defaultOpacity: 16,
    tileSize: '84px 42px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="42" viewBox="0 0 84 42" fill="none">
      <path d="M0 0.5H84M0 21.5H84M0.5 0V21M42.5 21V42M83.5 0V21" stroke="#111111" stroke-width="1.15"/>
      <rect x="4" y="4" width="76" height="14" rx="1.5" fill="#111111" fill-opacity="0.06"/>
      <rect x="46" y="25" width="34" height="14" rx="1.5" fill="#111111" fill-opacity="0.04"/>
      <rect x="4" y="25" width="34" height="14" rx="1.5" fill="#111111" fill-opacity="0.04"/>
    </svg>`,
  },
  {
    id: 'gridlines',
    label: 'เส้นกริด',
    thaiLabel: 'เส้นกริด',
    row: 1,
    defaultOpacity: 16,
    tileSize: '64px 64px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" fill="none">
      <path d="M16 0V64M32 0V64M48 0V64M0 16H64M0 32H64M0 48H64" stroke="#111111" stroke-width="0.5" stroke-opacity="0.45"/>
      <path d="M0.5 0V64M0 0.5H64" stroke="#111111" stroke-width="1.1"/>
    </svg>`,
  },
  {
    id: 'dots',
    label: 'ลายจุด',
    thaiLabel: 'ลายจุด',
    row: 1,
    defaultOpacity: 24,
    tileSize: '26px 26px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26" fill="none">
      <circle cx="13" cy="13" r="1.85" fill="#111111"/>
    </svg>`,
  },
  {
    id: 'cubes',
    label: 'ลูกบาศก์',
    thaiLabel: 'ลูกบาศก์ 3D',
    row: 1,
    defaultOpacity: 16,
    tileSize: '60px 104px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="104" viewBox="0 0 60 104" fill="none">
      <polygon points="30,2 60,19 30,36 0,19" fill="#111111" fill-opacity="0.08"/>
      <polygon points="0,19 30,36 30,70 0,53" fill="#111111" fill-opacity="0.2"/>
      <polygon points="60,19 30,36 30,70 60,53" fill="#111111" fill-opacity="0.02"/>
      <polygon points="30,54 60,71 30,88 0,71" fill="#111111" fill-opacity="0.08"/>
      <polygon points="0,71 30,88 30,104 0,104" fill="#111111" fill-opacity="0.18"/>
      <path d="M30 2L60 19L30 36L0 19Z M30 36V70 M0 19V53L30 70L60 53V19 M30 70L60 87M30 70L0 87 M30 88V104 M0 53V104 M60 53V104" stroke="#111111" stroke-width="1"/>
    </svg>`,
  },
  {
    id: 'rocks',
    label: 'ลายหิน',
    thaiLabel: 'ลายหินธรรมชาติ',
    row: 1,
    defaultOpacity: 18,
    tileSize: '128px 128px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" fill="none">
      <path d="M12 24C12 12 26 8 40 10C54 12 62 20 58 32C54 44 38 46 24 44C14 42 12 34 12 24Z" fill="#111111" fill-opacity="0.08" stroke="#111111" stroke-width="1.2"/>
      <path d="M70 16C76 8 96 6 110 14C120 20 122 34 112 42C102 50 82 50 72 40C64 32 66 22 70 16Z" fill="#111111" fill-opacity="0.05" stroke="#111111" stroke-width="1.2"/>
      <path d="M46 66C52 54 74 52 86 60C96 68 96 84 84 92C72 100 52 98 44 86C38 78 42 72 46 66Z" fill="#111111" fill-opacity="0.09" stroke="#111111" stroke-width="1.2"/>
      <path d="M6 68C12 58 28 58 34 68C40 78 36 92 24 94C12 96 2 84 6 68Z" fill="#111111" fill-opacity="0.06" stroke="#111111" stroke-width="1.15"/>
      <path d="M100 64C108 56 122 58 124 72C126 84 118 96 106 94C96 92 94 72 100 64Z" fill="#111111" fill-opacity="0.06" stroke="#111111" stroke-width="1.15"/>
      <path d="M22 108C30 100 54 102 62 110C68 116 62 124 46 124C30 124 16 116 22 108Z" fill="#111111" fill-opacity="0.05" stroke="#111111" stroke-width="1.1"/>
      <path d="M78 106C88 100 112 102 118 112C122 118 112 125 96 124C82 123 72 112 78 106Z" fill="#111111" fill-opacity="0.07" stroke="#111111" stroke-width="1.1"/>
    </svg>`,
  },

  // Row 2 (6 items)
  {
    id: 'treetops',
    label: 'ยอดไม้',
    thaiLabel: 'ยอดไม้',
    row: 2,
    defaultOpacity: 18,
    tileSize: '140px 140px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140" fill="none">
      <circle cx="34" cy="34" r="20" fill="#111111" fill-opacity="0.06" stroke="#111111" stroke-width="1.2"/>
      <circle cx="34" cy="34" r="12" stroke="#111111" stroke-width="0.8" stroke-dasharray="3 3"/>
      <circle cx="34" cy="34" r="3" fill="#111111"/>
      <path d="M104 14L122 46H86L104 14Z" fill="#111111" fill-opacity="0.07" stroke="#111111" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M104 24L117 48H91L104 24Z" stroke="#111111" stroke-width="0.9" stroke-linejoin="round"/>
      <line x1="104" y1="48" x2="104" y2="56" stroke="#111111" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="74" cy="96" r="24" fill="#111111" fill-opacity="0.05" stroke="#111111" stroke-width="1.2"/>
      <circle cx="64" cy="88" r="12" stroke="#111111" stroke-width="0.85"/>
      <circle cx="84" cy="100" r="10" stroke="#111111" stroke-width="0.85"/>
      <circle cx="74" cy="96" r="2.5" fill="#111111"/>
      <path d="M24 88L38 114H10L24 88Z" fill="#111111" fill-opacity="0.06" stroke="#111111" stroke-width="1.15" stroke-linejoin="round"/>
      <line x1="24" y1="114" x2="24" y2="122" stroke="#111111" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="122" cy="116" r="13" fill="#111111" fill-opacity="0.05" stroke="#111111" stroke-width="1.1"/>
      <circle cx="122" cy="116" r="2" fill="#111111"/>
    </svg>`,
  },
  {
    id: 'clouds',
    label: 'ก้อนเมฆ',
    thaiLabel: 'ก้อนเมฆ',
    row: 2,
    defaultOpacity: 18,
    tileSize: '180px 110px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="110" viewBox="0 0 180 110" fill="none">
      <path d="M24 44H74C81 44 86 39 86 33C86 27 81 23 75 23C73 14 65 8 55 8C44 8 36 16 35 26C28 26 22 31 22 37C22 41 23 44 24 44Z" fill="#111111" fill-opacity="0.07" stroke="#111111" stroke-width="1.25" stroke-linejoin="round"/>
      <path d="M104 94H162C169 94 174 89 174 83C174 77 169 72 162 72C160 62 151 55 140 55C129 55 120 63 119 74C111 74 104 79 104 86C104 91 104 94 104 94Z" fill="#111111" fill-opacity="0.07" stroke="#111111" stroke-width="1.25" stroke-linejoin="round"/>
      <path d="M124 30H156C160 30 163 27 163 23C163 20 160 17 156 17C154 11 148 8 142 8C135 8 130 13 129 19C124 19 121 22 121 26C121 28 122 30 124 30Z" fill="#111111" fill-opacity="0.04" stroke="#111111" stroke-width="1"/>
      <path d="M18 96H56C61 96 65 92 65 88C65 84 61 80 56 80C54 74 48 70 40 70C33 70 27 75 26 82C20 82 16 86 16 90C16 93 17 96 18 96Z" fill="#111111" fill-opacity="0.05" stroke="#111111" stroke-width="1.05"/>
    </svg>`,
  },
  {
    id: 'gradient',
    label: 'ไล่เฉดสี',
    thaiLabel: 'ไล่เฉดสี',
    row: 2,
    defaultOpacity: 55,
  },
  {
    id: 'icons',
    label: 'ไอคอน',
    thaiLabel: 'ไอคอนโน้ต',
    row: 2,
    defaultOpacity: 16,
    tileSize: '160px 160px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none" stroke="#111111" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
      <rect x="16" y="16" width="22" height="22" rx="4"/>
      <path d="M21 23H33M21 29H29"/>
      <path d="M84 18L92 26L80 38L72 38L72 30L84 18Z"/>
      <path d="M132 18C127 18 124 22 124 26C124 29 126 31 127 33H137C138 31 140 29 140 26C140 22 137 18 132 18Z"/>
      <path d="M128 37H136"/>
      <path d="M26 78L20 84L26 90M38 78L44 84L38 90M34 75L30 93"/>
      <path d="M82 74L85 81L93 82L87 87L89 95L82 91L75 95L77 87L71 82L79 81L82 74Z"/>
      <path d="M128 84L138 74C141 71 145 75 142 78L130 90C128 92 125 89 127 87L136 78"/>
      <path d="M26 124H38V144L32 139L26 144V124Z"/>
      <circle cx="88" cy="134" r="10"/>
      <path d="M88 128V134L92 137"/>
      <path d="M130 124L133 131L140 134L133 137L130 144L127 137L120 134L127 131L130 124Z"/>
    </svg>`,
  },
  {
    id: 'emojis',
    label: 'อิโมจิ',
    thaiLabel: 'อิโมจิขาวดำ',
    row: 2,
    defaultOpacity: 17,
    tileSize: '160px 160px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none" stroke="#111111" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="28" cy="28" r="12"/>
      <circle cx="24" cy="25" r="1.2" fill="#111111"/>
      <circle cx="32" cy="25" r="1.2" fill="#111111"/>
      <path d="M23 31C25 34 31 34 33 31"/>
      <path d="M84 22C84 18 89 16 92 20C95 16 100 18 100 22C100 28 92 34 92 34C92 34 84 28 84 22Z"/>
      <path d="M134 16L127 28H134L131 39L141 25H134L137 16Z"/>
      <path d="M22 86C22 79 28 74 34 74C40 74 46 79 46 86C46 93 40 97 34 97C28 97 22 93 22 86Z"/>
      <path d="M24 78L23 70L30 75M44 78L45 70L38 75"/>
      <circle cx="30" cy="84" r="1.1" fill="#111111"/>
      <circle cx="38" cy="84" r="1.1" fill="#111111"/>
      <path d="M32 88L34 90L36 88"/>
      <circle cx="94" cy="86" r="12"/>
      <circle cx="90" cy="83" r="1.2" fill="#111111"/>
      <path d="M96 83H100"/>
      <path d="M89 90C91 93 97 93 99 90"/>
      <path d="M138 76L141 83L148 86L141 89L138 96L135 89L128 86L135 83L138 76Z"/>
      <path d="M28 128C28 124 34 120 34 120C34 120 40 124 40 130C40 136 37 141 33 141C29 141 26 137 26 133C26 131 27 129 28 128Z"/>
      <circle cx="84" cy="136" r="11"/>
      <path d="M79 133L82 135L79 137M89 133L86 135L89 137"/>
      <path d="M80 140C82 142 86 142 88 140"/>
      <path d="M128 134H132L134 126C136 126 137 128 137 131H143C144 131 145 133 144 135L142 141C141 142 140 143 138 143H128V134Z"/>
    </svg>`,
  },
  {
    id: 'festive',
    label: 'เทศกาล',
    thaiLabel: 'เทศกาลและเฉลิมฉลอง',
    row: 2,
    defaultOpacity: 18,
    tileSize: '150px 150px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150" fill="none" stroke="#111111" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M0 14Q37 28 75 14Q112 28 150 14" stroke-width="1"/>
      <path d="M18 18L26 30L34 19M52 19L60 31L68 17M90 18L98 30L106 19M124 19L132 30L140 17" fill="#111111" fill-opacity="0.08"/>
      <path d="M36 58L39 66L47 69L39 72L36 80L33 72L25 69L33 66L36 58Z"/>
      <path d="M110 56V78M99 67H121M102 59L118 75M118 59L102 75" stroke-width="1.1"/>
      <circle cx="110" cy="67" r="3" fill="#111111" fill-opacity="0.15"/>
      <path d="M70 96C74 92 78 96 74 102C70 108 74 112 78 108"/>
      <path d="M22 114L34 134L14 128L22 114Z" fill="#111111" fill-opacity="0.08"/>
      <path d="M30 112L38 106M36 118L44 116M24 106L26 98"/>
      <path d="M116 112L118 118L124 120L118 122L116 128L114 122L108 120L114 118L116 112Z"/>
      <circle cx="64" cy="54" r="2" fill="#111111"/>
      <circle cx="136" cy="96" r="2" fill="#111111"/>
      <circle cx="52" cy="130" r="1.8" fill="#111111"/>
      <rect x="86" y="128" width="6" height="6" rx="1" transform="rotate(24 86 128)"/>
    </svg>`,
  },

  // Row 3 (5 items: 4 patterns + custom '+')
  {
    id: 'nature',
    label: 'ธรรมชาติ',
    thaiLabel: 'ธรรมชาติและใบไม้',
    row: 3,
    defaultOpacity: 18,
    tileSize: '150px 150px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150" fill="none" stroke="#111111" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 46C18 24 34 14 50 14C50 30 40 46 18 46Z" fill="#111111" fill-opacity="0.06"/>
      <path d="M18 46L44 20M26 38L26 28M34 30L42 30"/>
      <path d="M108 16C98 20 96 34 104 42C112 50 126 48 130 38C122 40 112 36 108 28C106 24 106 20 108 16Z" fill="#111111" fill-opacity="0.06"/>
      <path d="M68 72C68 58 80 54 90 62C96 68 92 84 78 88C70 84 68 78 68 72Z" fill="#111111" fill-opacity="0.05"/>
      <path d="M78 88C78 76 80 68 86 62"/>
      <circle cx="30" cy="108" r="4"/>
      <circle cx="30" cy="98" r="4"/>
      <circle cx="30" cy="118" r="4"/>
      <circle cx="20" cy="108" r="4"/>
      <circle cx="40" cy="108" r="4"/>
      <circle cx="30" cy="108" r="2" fill="#111111"/>
      <path d="M104 134C110 114 124 98 138 88"/>
      <path d="M114 114C106 112 104 104 110 102C116 100 118 108 114 114Z" fill="#111111" fill-opacity="0.06"/>
      <path d="M124 102C126 94 134 94 134 100C134 106 126 106 124 102Z" fill="#111111" fill-opacity="0.06"/>
      <path d="M108 126C114 122 122 126 120 132C118 138 110 134 108 126Z" fill="#111111" fill-opacity="0.06"/>
      <circle cx="76" cy="128" r="2" fill="#111111"/>
      <circle cx="76" cy="24" r="1.8" fill="#111111"/>
    </svg>`,
  },
  {
    id: 'library',
    label: 'ห้องสมุด',
    thaiLabel: 'ห้องสมุดและการเรียน',
    row: 3,
    defaultOpacity: 17,
    tileSize: '164px 164px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="164" viewBox="0 0 164 164" fill="none" stroke="#111111" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 20C22 18 30 19 34 23V42C30 39 22 38 16 40V20Z" fill="#111111" fill-opacity="0.05"/>
      <path d="M52 20C46 18 38 19 34 23V42C38 39 46 38 52 40V20Z" fill="#111111" fill-opacity="0.05"/>
      <rect x="92" y="16" width="10" height="28" rx="1.5" fill="#111111" fill-opacity="0.06"/>
      <rect x="102" y="20" width="10" height="24" rx="1.5"/>
      <rect x="112" y="14" width="11" height="30" rx="1.5" fill="#111111" fill-opacity="0.05"/>
      <path d="M124 18L134 16L139 44L129 46L124 18Z"/>
      <circle cx="28" cy="88" r="8"/>
      <circle cx="48" cy="88" r="8"/>
      <path d="M36 88H40M16 86L20 88M56 88L60 86"/>
      <path d="M98 76H118V90C118 96 114 100 108 100C102 100 98 96 98 90V76Z" fill="#111111" fill-opacity="0.05"/>
      <path d="M118 80H122C125 80 126 83 126 85C126 88 124 90 122 90H118"/>
      <path d="M104 71C104 68 106 67 106 64M112 71C112 68 114 67 114 64"/>
      <rect x="18" y="128" width="36" height="8" rx="2" fill="#111111" fill-opacity="0.06"/>
      <rect x="22" y="136" width="34" height="8" rx="2"/>
      <rect x="16" y="144" width="38" height="8" rx="2" fill="#111111" fill-opacity="0.05"/>
      <path d="M98 124H112V150L105 144L98 150V124Z" fill="#111111" fill-opacity="0.06"/>
      <path d="M134 124L148 110C150 118 146 130 138 136L130 144"/>
    </svg>`,
  },
  {
    id: 'paint',
    label: 'พู่กัน',
    thaiLabel: 'ลายพู่กันและสี',
    row: 3,
    defaultOpacity: 16,
    tileSize: '170px 170px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="170" height="170" viewBox="0 0 170 170" fill="none">
      <path d="M14 28C32 14 58 18 76 30C62 38 36 38 14 28Z" fill="#111111" fill-opacity="0.16"/>
      <path d="M18 32C36 22 56 24 72 32" stroke="#111111" stroke-width="2" stroke-linecap="round"/>
      <path d="M102 24C118 14 146 16 158 34C144 46 116 44 102 24Z" fill="#111111" fill-opacity="0.1"/>
      <circle cx="144" cy="54" r="5" fill="#111111" fill-opacity="0.18"/>
      <circle cx="154" cy="62" r="2.5" fill="#111111" fill-opacity="0.24"/>
      <path d="M22 92C44 74 78 78 96 98C78 112 46 108 22 92Z" fill="#111111" fill-opacity="0.12"/>
      <path d="M28 94C48 82 72 84 90 98" stroke="#111111" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="18" cy="76" r="3" fill="#111111" fill-opacity="0.2"/>
      <circle cx="102" cy="84" r="4" fill="#111111" fill-opacity="0.15"/>
      <path d="M116 108C130 96 150 98 160 114C148 126 126 124 116 108Z" fill="#111111" fill-opacity="0.14"/>
      <path d="M36 146C58 134 88 136 108 152C88 162 56 160 36 146Z" fill="#111111" fill-opacity="0.11"/>
      <path d="M44 148C64 140 84 142 100 152" stroke="#111111" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="128" cy="146" r="4.5" fill="#111111" fill-opacity="0.18"/>
      <circle cx="140" cy="152" r="2" fill="#111111" fill-opacity="0.25"/>
      <circle cx="88" cy="56" r="3" fill="#111111" fill-opacity="0.2"/>
    </svg>`,
  },
  {
    id: 'doodles',
    label: 'ลายเส้น',
    thaiLabel: 'ลายเส้นอิสระ',
    row: 3,
    defaultOpacity: 17,
    tileSize: '160px 160px',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none" stroke="#111111" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">
      <path d="M14 26Q22 14 30 26T46 26T62 26"/>
      <path d="M96 24C96 16 108 16 108 24C108 32 94 34 92 24C90 14 106 10 114 20"/>
      <path d="M134 18L146 30M146 18L134 30"/>
      <path d="M20 74L28 62L36 74L44 62L52 74"/>
      <path d="M84 68C94 58 112 64 110 80"/>
      <path d="M104 75L110 81L115 74"/>
      <path d="M136 72L140 80L148 81L142 87L143 95L136 91L129 95L130 87L124 81L132 80L136 72Z"/>
      <path d="M22 126C22 114 42 114 42 126C42 136 26 138 24 128"/>
      <path d="M74 118Q84 106 94 118T114 118"/>
      <path d="M78 136L96 136M88 130L96 136L88 142"/>
      <path d="M128 128C134 122 144 124 142 134C140 142 130 142 128 134C126 126 138 118 148 126"/>
      <circle cx="64" cy="48" r="2.2"/>
      <circle cx="56" cy="102" r="2.5"/>
    </svg>`,
  },
  {
    id: 'custom',
    label: '+',
    thaiLabel: 'อัปโหลดรูปภาพกำหนดเอง',
    row: 3,
    defaultOpacity: 35,
  },
];

const PATTERN_URI_CACHE = new Map<BoardBackgroundPattern, string>();

export function getBackgroundOption(
  pattern: BoardBackgroundPattern | undefined
): BoardBackgroundOption {
  return (
    BOARD_BACKGROUND_OPTIONS.find((o) => o.id === pattern) ||
    BOARD_BACKGROUND_OPTIONS[0]
  );
}

export function getBackgroundSvgUri(
  pattern: BoardBackgroundPattern | undefined
): string | null {
  if (!pattern || pattern === 'none' || pattern === 'gradient' || pattern === 'custom') {
    return null;
  }
  const cached = PATTERN_URI_CACHE.get(pattern);
  if (cached) return cached;
  const opt = getBackgroundOption(pattern);
  if (!opt.svg) return null;
  const uri = toSvgDataUri(opt.svg);
  PATTERN_URI_CACHE.set(pattern, uri);
  return uri;
}

export interface BoardBackgroundColorOption {
  id: string;
  name: string;
  hex: string;
  swatchTop: string;
  swatchBottom: string;
  darkSwatch?: boolean;
}

/** 12 curated studio board background tints (plus full custom hex support) */
export const BOARD_BACKGROUND_COLORS: BoardBackgroundColorOption[] = [
  {
    id: 'default',
    name: 'ค่าเริ่มต้น (ตามธีม)',
    hex: '',
    swatchTop: '#F3F3F5',
    swatchBottom: '#DCDCE0',
  },
  {
    id: 'slate',
    name: 'เทาเงิน',
    hex: '#9498A4',
    swatchTop: '#B5B9C4',
    swatchBottom: '#8A8E9B',
  },
  {
    id: 'sky',
    name: 'ฟ้าสกาย',
    hex: '#69B3EE',
    swatchTop: '#7CC0F5',
    swatchBottom: '#4A96D6',
  },
  {
    id: 'indigo',
    name: 'ครามอินดิโก',
    hex: '#7685C8',
    swatchTop: '#8896D6',
    swatchBottom: '#5765A8',
  },
  {
    id: 'violet',
    name: 'ม่วงลาเวนเดอร์',
    hex: '#9E82CA',
    swatchTop: '#AE94D6',
    swatchBottom: '#7E62AC',
  },
  {
    id: 'rose',
    name: 'ชมพูกุหลาบ',
    hex: '#D6829A',
    swatchTop: '#E296AB',
    swatchBottom: '#B76079',
  },
  {
    id: 'coral',
    name: 'แดงปะการัง',
    hex: '#DB7B70',
    swatchTop: '#E69086',
    swatchBottom: '#BD5A50',
  },
  {
    id: 'amber',
    name: 'ส้มอำพัน',
    hex: '#DF9F5E',
    swatchTop: '#EAB277',
    swatchBottom: '#C07F3E',
  },
  {
    id: 'gold',
    name: 'เหลืองครีม',
    hex: '#D9BC62',
    swatchTop: '#E5CB79',
    swatchBottom: '#BA9B3F',
  },
  {
    id: 'sage',
    name: 'เขียวเซจ',
    hex: '#76B288',
    swatchTop: '#8CC49D',
    swatchBottom: '#569068',
  },
  {
    id: 'teal',
    name: 'เขียวน้ำทะเล',
    hex: '#5FAEB0',
    swatchTop: '#77C0C2',
    swatchBottom: '#418C8E',
  },
  {
    id: 'espresso',
    name: 'น้ำตาลมอคค่า',
    hex: '#987B69',
    swatchTop: '#AB8E7C',
    swatchBottom: '#755B4B',
    darkSwatch: true,
  },
];

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function resolveBackgroundTintHex(tint: string | undefined): string | null {
  if (!tint || tint === 'default') return null;
  const preset = BOARD_BACKGROUND_COLORS.find((c) => c.id === tint);
  if (preset) return preset.hex || null;
  if (HEX_COLOR_RE.test(tint.trim())) return tint.trim();
  return null;
}

export function getBackgroundTintLabel(tint: string | undefined): string {
  if (!tint || tint === 'default') return 'ค่าเริ่มต้น (ตามธีม)';
  const preset = BOARD_BACKGROUND_COLORS.find((c) => c.id === tint);
  if (preset) return preset.name;
  if (HEX_COLOR_RE.test(tint.trim())) return `สีที่กำหนดเอง (${tint.trim().toUpperCase()})`;
  return 'ค่าเริ่มต้น (ตามธีม)';
}

/** Resolve effective background settings (backwards-compatible with older boards that only saved backgroundImage) */
export function resolveBoardBackground(
  board: Pick<
    Board,
    | 'backgroundPattern'
    | 'backgroundOpacity'
    | 'backgroundImage'
    | 'backgroundTint'
    | 'backgroundTintIntensity'
  >
): {
  pattern: BoardBackgroundPattern;
  opacity: number;
  imageUrl: string;
  tint: string;
  tintIntensity: number;
} {
  const imageUrl = (board.backgroundImage || '').trim();
  const pattern: BoardBackgroundPattern =
    board.backgroundPattern || (imageUrl ? 'custom' : 'none');
  const option = getBackgroundOption(pattern);
  const opacity =
    typeof board.backgroundOpacity === 'number' && !Number.isNaN(board.backgroundOpacity)
      ? Math.max(0, Math.min(100, Math.round(board.backgroundOpacity)))
      : option.defaultOpacity;
  const rawTint = (board.backgroundTint || '').trim();
  const tint = resolveBackgroundTintHex(rawTint) ? rawTint : 'default';
  const tintIntensity =
    tint === 'default'
      ? 0
      : typeof board.backgroundTintIntensity === 'number' &&
        !Number.isNaN(board.backgroundTintIntensity)
      ? Math.max(0, Math.min(100, Math.round(board.backgroundTintIntensity)))
      : 40;
  return { pattern, opacity, imageUrl, tint, tintIntensity };
}

export interface BoardCalendarTheme {
  /** Top gradient start of the calendar header icon strip & timeline step accent */
  iconBarTop: string;
  /** Top gradient end of the calendar header icon strip & timeline step accent */
  iconBarBottom: string;
  /** High-contrast foreground text over the iconBarTop -> iconBarBottom gradient */
  iconBarText: string;
  /** Subtle binder pin dot color inside the calendar icon top strip */
  iconPinColor: string;
  /** Subtle bottom hairline separating icon top strip from numeral body */
  iconBarBorder: string;
  /** Crisp foreground stroke/icon color (e.g. Timeline signpost icon & active dot) */
  iconAccent: string;
  /** Solid circle background for Today in mini-calendar, desktop & mobile grids */
  todayBg: string;
  /** High-contrast numeral text color inside Today circle */
  todayText: string;
  /** Soft translucent fill for Selected date / tinted icon badge */
  selectedBg: string;
  /** Readable text color for Selected date / tinted badge */
  selectedText: string;
  /** Crisp 1px ring color for Selected date / tinted icon badge */
  selectedRing: string;
  /** True when board has an active color tint (false = pure monochrome) */
  hasTint: boolean;
}

export type BoardAccentTheme = BoardCalendarTheme;

type PresetCalendarThemeEntry = Omit<
  BoardCalendarTheme,
  'hasTint' | 'iconBarText' | 'iconAccent'
> & {
  iconBarText?: string;
  iconAccent?: string;
};

type PresetCalendarThemePair = {
  light: PresetCalendarThemeEntry;
  dark: PresetCalendarThemeEntry;
};

const MONOCHROME_CALENDAR_THEME: PresetCalendarThemePair = {
  light: {
    iconBarTop: '#29292D',
    iconBarBottom: '#141416',
    iconPinColor: 'rgba(255, 255, 255, 0.58)',
    iconBarBorder: 'rgba(0, 0, 0, 0.14)',
    todayBg: '#171717',
    todayText: '#FFFFFF',
    selectedBg: 'rgba(23, 23, 23, 0.10)',
    selectedText: '#171717',
    selectedRing: 'rgba(23, 23, 23, 0.28)',
  },
  dark: {
    iconBarTop: '#4A4A50',
    iconBarBottom: '#333338',
    iconPinColor: 'rgba(255, 255, 255, 0.52)',
    iconBarBorder: 'rgba(255, 255, 255, 0.10)',
    todayBg: '#F3F3F5',
    todayText: '#111113',
    selectedBg: 'rgba(243, 243, 245, 0.15)',
    selectedText: '#F3F3F5',
    selectedRing: 'rgba(243, 243, 245, 0.34)',
  },
};

const PRESET_CALENDAR_THEMES: Record<string, PresetCalendarThemePair> = {
  slate: {
    light: {
      iconBarTop: '#878C99',
      iconBarBottom: '#646978',
      iconPinColor: 'rgba(255, 255, 255, 0.72)',
      iconBarBorder: 'rgba(54, 58, 69, 0.22)',
      todayBg: '#646978',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(100, 105, 120, 0.16)',
      selectedText: '#434752',
      selectedRing: 'rgba(100, 105, 120, 0.44)',
    },
    dark: {
      iconBarTop: '#959AA7',
      iconBarBottom: '#717685',
      iconPinColor: 'rgba(255, 255, 255, 0.72)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#B8BCC8',
      todayText: '#17181C',
      selectedBg: 'rgba(184, 188, 200, 0.20)',
      selectedText: '#E2E4EA',
      selectedRing: 'rgba(184, 188, 200, 0.45)',
    },
  },
  sky: {
    light: {
      iconBarTop: '#5AA8EA',
      iconBarBottom: '#3580C4',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(26, 72, 117, 0.22)',
      todayBg: '#2F7BBF',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(47, 123, 191, 0.16)',
      selectedText: '#1F568A',
      selectedRing: 'rgba(47, 123, 191, 0.44)',
    },
    dark: {
      iconBarTop: '#67B3F2',
      iconBarBottom: '#418CD0',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#7CC0F5',
      todayText: '#0B1B2B',
      selectedBg: 'rgba(124, 192, 245, 0.22)',
      selectedText: '#C4E3FC',
      selectedRing: 'rgba(124, 192, 245, 0.48)',
    },
  },
  indigo: {
    light: {
      iconBarTop: '#6F7EC5',
      iconBarBottom: '#4E5CA3',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(42, 50, 94, 0.22)',
      todayBg: '#505FA6',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(80, 95, 166, 0.16)',
      selectedText: '#36417A',
      selectedRing: 'rgba(80, 95, 166, 0.44)',
    },
    dark: {
      iconBarTop: '#7D8CD1',
      iconBarBottom: '#5967AE',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#99A6E8',
      todayText: '#12162B',
      selectedBg: 'rgba(153, 166, 232, 0.22)',
      selectedText: '#D2D9F8',
      selectedRing: 'rgba(153, 166, 232, 0.48)',
    },
  },
  violet: {
    light: {
      iconBarTop: '#977AC5',
      iconBarBottom: '#7457A4',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(68, 47, 102, 0.22)',
      todayBg: '#7659A6',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(118, 89, 166, 0.16)',
      selectedText: '#513B78',
      selectedRing: 'rgba(118, 89, 166, 0.44)',
    },
    dark: {
      iconBarTop: '#A488D1',
      iconBarBottom: '#8163B0',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#BDA3E6',
      todayText: '#1C142B',
      selectedBg: 'rgba(189, 163, 230, 0.22)',
      selectedText: '#E2D6F7',
      selectedRing: 'rgba(189, 163, 230, 0.48)',
    },
  },
  rose: {
    light: {
      iconBarTop: '#CF7A93',
      iconBarBottom: '#AD5570',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(105, 45, 64, 0.22)',
      todayBg: '#B35470',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(179, 84, 112, 0.16)',
      selectedText: '#7D354B',
      selectedRing: 'rgba(179, 84, 112, 0.44)',
    },
    dark: {
      iconBarTop: '#DA879F',
      iconBarBottom: '#B8617C',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#E89AB1',
      todayText: '#2A111A',
      selectedBg: 'rgba(232, 154, 177, 0.22)',
      selectedText: '#F7D2DD',
      selectedRing: 'rgba(232, 154, 177, 0.48)',
    },
  },
  coral: {
    light: {
      iconBarTop: '#D47368',
      iconBarBottom: '#B35247',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(110, 43, 36, 0.22)',
      todayBg: '#B8554A',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(184, 85, 74, 0.16)',
      selectedText: '#82362D',
      selectedRing: 'rgba(184, 85, 74, 0.44)',
    },
    dark: {
      iconBarTop: '#DF8075',
      iconBarBottom: '#BE5D52',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#EE978D',
      todayText: '#2B1310',
      selectedBg: 'rgba(238, 151, 141, 0.22)',
      selectedText: '#FAD1CC',
      selectedRing: 'rgba(238, 151, 141, 0.48)',
    },
  },
  amber: {
    light: {
      iconBarTop: '#D99652',
      iconBarBottom: '#B5702E',
      iconPinColor: 'rgba(255, 255, 255, 0.76)',
      iconBarBorder: 'rgba(115, 66, 22, 0.22)',
      todayBg: '#A66626',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(166, 102, 38, 0.16)',
      selectedText: '#784718',
      selectedRing: 'rgba(166, 102, 38, 0.44)',
    },
    dark: {
      iconBarTop: '#E2A360',
      iconBarBottom: '#BF7C3A',
      iconPinColor: 'rgba(255, 255, 255, 0.76)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#EEB67A',
      todayText: '#281808',
      selectedBg: 'rgba(238, 182, 122, 0.22)',
      selectedText: '#FAE0C3',
      selectedRing: 'rgba(238, 182, 122, 0.48)',
    },
  },
  gold: {
    light: {
      iconBarTop: '#E2C66E',
      iconBarBottom: '#C2A03D',
      iconBarText: '#1F1906',
      iconAccent: '#9B7A18',
      iconPinColor: 'rgba(34, 27, 8, 0.36)',
      iconBarBorder: 'rgba(110, 88, 24, 0.22)',
      todayBg: '#DEC060',
      todayText: '#1F1906',
      selectedBg: 'rgba(194, 160, 61, 0.20)',
      selectedText: '#695314',
      selectedRing: 'rgba(194, 160, 61, 0.50)',
    },
    dark: {
      iconBarTop: '#E5CA74',
      iconBarBottom: '#C4A344',
      iconBarText: '#1F1906',
      iconPinColor: 'rgba(34, 27, 8, 0.38)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#E8CD79',
      todayText: '#1F1906',
      selectedBg: 'rgba(232, 205, 121, 0.22)',
      selectedText: '#F6E8BA',
      selectedRing: 'rgba(232, 205, 121, 0.48)',
    },
  },
  sage: {
    light: {
      iconBarTop: '#6AA87D',
      iconBarBottom: '#4A845C',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(38, 77, 50, 0.22)',
      todayBg: '#47825A',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(71, 130, 90, 0.16)',
      selectedText: '#2E5B3D',
      selectedRing: 'rgba(71, 130, 90, 0.44)',
    },
    dark: {
      iconBarTop: '#78B58A',
      iconBarBottom: '#549067',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#8BC79F',
      todayText: '#0F2115',
      selectedBg: 'rgba(139, 199, 159, 0.22)',
      selectedText: '#CBEAD5',
      selectedRing: 'rgba(139, 199, 159, 0.48)',
    },
  },
  teal: {
    light: {
      iconBarTop: '#53A6A8',
      iconBarBottom: '#368083',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(25, 72, 74, 0.22)',
      todayBg: '#368285',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(54, 130, 133, 0.16)',
      selectedText: '#225A5C',
      selectedRing: 'rgba(54, 130, 133, 0.44)',
    },
    dark: {
      iconBarTop: '#5EB1B3',
      iconBarBottom: '#3E8D90',
      iconPinColor: 'rgba(255, 255, 255, 0.74)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#6EC2C4',
      todayText: '#0C1F20',
      selectedBg: 'rgba(110, 194, 196, 0.22)',
      selectedText: '#B7E7E8',
      selectedRing: 'rgba(110, 194, 196, 0.48)',
    },
  },
  espresso: {
    light: {
      iconBarTop: '#947765',
      iconBarBottom: '#735847',
      iconPinColor: 'rgba(255, 255, 255, 0.72)',
      iconBarBorder: 'rgba(69, 50, 39, 0.22)',
      todayBg: '#7A5E4D',
      todayText: '#FFFFFF',
      selectedBg: 'rgba(122, 94, 77, 0.16)',
      selectedText: '#543F33',
      selectedRing: 'rgba(122, 94, 77, 0.44)',
    },
    dark: {
      iconBarTop: '#A18472',
      iconBarBottom: '#7F6352',
      iconPinColor: 'rgba(255, 255, 255, 0.72)',
      iconBarBorder: 'rgba(255, 255, 255, 0.12)',
      todayBg: '#C2A695',
      todayText: '#211813',
      selectedBg: 'rgba(194, 166, 149, 0.22)',
      selectedText: '#E7D8CE',
      selectedRing: 'rgba(194, 166, 149, 0.48)',
    },
  },
};

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / d) % 6;
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const n = c / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function finalizePresetTheme(
  entry: PresetCalendarThemeEntry,
  hasTint: boolean
): BoardCalendarTheme {
  return {
    ...entry,
    iconBarText: entry.iconBarText ?? '#FFFFFF',
    iconAccent: entry.iconAccent ?? entry.todayBg,
    hasTint,
  };
}

/**
 * Resolves harmonious studio accents for board views (Calendar icon & today circles,
 * Timeline signpost icon & steps) based on the active board's background theme tint.
 */
export function resolveBoardCalendarTheme(
  tint: string | undefined,
  tintIntensity: number | undefined,
  isDark: boolean
): BoardCalendarTheme {
  const mode = isDark ? 'dark' : 'light';
  if (!tint || tint === 'default' || (typeof tintIntensity === 'number' && tintIntensity <= 0)) {
    return finalizePresetTheme(MONOCHROME_CALENDAR_THEME[mode], false);
  }

  const preset = PRESET_CALENDAR_THEMES[tint];
  if (preset) {
    return finalizePresetTheme(preset[mode], true);
  }

  const hex = resolveBackgroundTintHex(tint);
  const rgb = hex ? parseHexToRgb(hex) : null;
  if (!rgb) {
    return finalizePresetTheme(MONOCHROME_CALENDAR_THEME[mode], false);
  }

  const [h, rawS, rawL] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const isWarmYellow = h >= 42 && h <= 76 && rawS >= 28;
  const s = Math.min(rawS, 72);

  // Calibrate icon header gradient so near-white/near-black custom colors stay crisp
  const barBaseL = isDark
    ? Math.max(40, Math.min(60, rawL < 22 ? 44 : rawL > 75 ? 56 : rawL))
    : isWarmYellow
    ? Math.max(50, Math.min(62, rawL))
    : Math.max(32, Math.min(50, rawL > 72 ? 44 : rawL));
  const barTopRgb = hslToRgb(h, s, Math.min(72, barBaseL + 7));
  const barBotRgb = hslToRgb(h, Math.min(76, s + 4), Math.max(22, barBaseL - 7));
  const barTopLum = relativeLuminance(barTopRgb[0], barTopRgb[1], barTopRgb[2]);
  const barAvgLum =
    (barTopLum + relativeLuminance(barBotRgb[0], barBotRgb[1], barBotRgb[2])) / 2;

  // Calibrate Today circle with guaranteed high contrast text in both themes
  const todayL = isDark
    ? Math.max(62, Math.min(76, rawL < 45 ? 68 : rawL))
    : isWarmYellow
    ? Math.max(58, Math.min(66, rawL))
    : Math.max(30, Math.min(43, rawL > 55 ? 39 : rawL));
  const todayRgb = hslToRgb(h, s, todayL);
  const todayLum = relativeLuminance(todayRgb[0], todayRgb[1], todayRgb[2]);
  const darkTextRgb = hslToRgb(h, Math.min(s, 36), 10);
  const darkInkHex = rgbToHex(darkTextRgb[0], darkTextRgb[1], darkTextRgb[2]);
  const todayText = todayLum > 0.34 ? darkInkHex : '#FFFFFF';
  const iconBarText = barAvgLum > 0.36 ? darkInkHex : '#FFFFFF';

  const todayBgHex = rgbToHex(todayRgb[0], todayRgb[1], todayRgb[2]);
  const iconAccentRgb = !isDark && isWarmYellow ? hslToRgb(h, Math.min(s + 4, 76), 36) : null;
  const iconAccent = iconAccentRgb
    ? rgbToHex(iconAccentRgb[0], iconAccentRgb[1], iconAccentRgb[2])
    : todayBgHex;

  const selTextRgb = isDark
    ? hslToRgb(h, Math.min(s, 68), 86)
    : hslToRgb(h, Math.min(s + 6, 72), 26);

  return {
    iconBarTop: rgbToHex(barTopRgb[0], barTopRgb[1], barTopRgb[2]),
    iconBarBottom: rgbToHex(barBotRgb[0], barBotRgb[1], barBotRgb[2]),
    iconBarText,
    iconPinColor: barTopLum > 0.45 ? 'rgba(20, 20, 24, 0.36)' : 'rgba(255, 255, 255, 0.74)',
    iconBarBorder: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.16)',
    iconAccent,
    todayBg: todayBgHex,
    todayText,
    selectedBg: `rgba(${todayRgb[0]}, ${todayRgb[1]}, ${todayRgb[2]}, ${isDark ? 0.22 : 0.16})`,
    selectedText: rgbToHex(selTextRgb[0], selTextRgb[1], selTextRgb[2]),
    selectedRing: `rgba(${todayRgb[0]}, ${todayRgb[1]}, ${todayRgb[2]}, ${isDark ? 0.48 : 0.44})`,
    hasTint: true,
  };
}

export const resolveBoardAccentTheme = resolveBoardCalendarTheme;

/**
 * Generates CSS custom properties for tactile 3D board-accent buttons (e.g. "+ โพสต์" FAB)
 * matched to the active board background color theme with guaranteed WCAG text contrast
 * and calibrated 3D bevel ledge & elevation shadow in both Light & Dark Mode.
 */
export function getBoardAccentButtonVars(
  accent: BoardAccentTheme,
  isDark: boolean
): Record<string, string> {
  const botRgb = parseHexToRgb(accent.iconBarBottom) ?? [42, 42, 46];
  const [h, s, l] = rgbToHsl(botRgb[0], botRgb[1], botRgb[2]);
  const ledgeRgb = hslToRgb(h, Math.min(82, s + 4), Math.max(12, l - 14));
  const ledgeHex = rgbToHex(ledgeRgb[0], ledgeRgb[1], ledgeRgb[2]);
  const isLightInk = accent.iconBarText === '#FFFFFF';

  return {
    '--board-btn-top': accent.iconBarTop,
    '--board-btn-bottom': accent.iconBarBottom,
    '--board-btn-text': accent.iconBarText,
    '--board-btn-ledge': ledgeHex,
    '--board-btn-highlight': isLightInk
      ? 'rgba(255, 255, 255, 0.28)'
      : 'rgba(255, 255, 255, 0.48)',
    '--board-btn-ring': isDark
      ? 'rgba(255, 255, 255, 0.14)'
      : `rgba(${ledgeRgb[0]}, ${ledgeRgb[1]}, ${ledgeRgb[2]}, 0.24)`,
    '--board-btn-shadow': isDark
      ? 'rgba(0, 0, 0, 0.68)'
      : `rgba(${ledgeRgb[0]}, ${ledgeRgb[1]}, ${ledgeRgb[2]}, 0.44)`,
  };
}
