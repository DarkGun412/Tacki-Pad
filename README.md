# TackiPad — Your Ideas, Your Space.

<p>
  <strong>ทดลองใช้งานจริง / Live Demo:</strong> <a href="https://tackipad.vercel.app">https://tackipad.vercel.app</a>
</p>

<p>
  <a href="#ภาษาไทย">ภาษาไทย</a> · <a href="#english">English</a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-141414?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-141414?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-141414?style=flat-square&logo=vite&logoColor=646CFF" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-141414?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Firebase-Firestore_%26_Auth-141414?style=flat-square&logo=firebase&logoColor=FFCA28" alt="Firebase" />
  <img src="https://img.shields.io/badge/PWA-Installable-141414?style=flat-square" alt="PWA" />
</p>

<p align="center">
  <img src="./docs/screenshots/dashboard-dark.png" alt="TackiPad Workspace Dashboard (Dark Mode)" width="100%" />
</p>

## ตัวอย่างหน้าจอ / Screenshots

| มุมมองแมสนารี + แชทเรียลไทม์ (Dark Mode) | มุมมองคอลัมน์ Kanban (Light Mode) |
| :---: | :---: |
| <img src="./docs/screenshots/board-masonry-chat.png" alt="Masonry View and Real-Time Board Chat" width="100%" /> | <img src="./docs/screenshots/board-kanban-light.png" alt="Kanban Columns View in Light Mode" width="100%" /> |

<p align="center">
  <strong>กระดานวาดรูปเรียลไทม์ / Collaborative Vector Whiteboard</strong><br /><br />
  <img src="./docs/screenshots/board-whiteboard.png" alt="Collaborative Vector Whiteboard" width="100%" />
</p>

---

## ภาษาไทย

**TackiPad** คือแพลตฟอร์มกระดานดิจิทัลสำหรับการทำงานร่วมกันแบบเรียลไทม์ ออกแบบในสไตล์โมโนโครม 3 มิติที่เรียบหรูและใช้งานง่าย รองรับการจดบันทึก จัดระเบียบไอเดีย แชร์โค้ด รูปภาพ วิดีโอ ไฟล์เอกสาร รวมถึงกระดานวาดรูปและแชทกลุ่มในกระดานเดียว พร้อมติดตั้งเป็นแอปบนมือถือและคอมพิวเตอร์ได้ผ่าน PWA

### ฟีเจอร์หลัก

#### 5 มุมมองกระดานแบบโต้ตอบได้
- **แมสนารี (Masonry)** — จัดเรียงการ์ดโน้ต โค้ด รูปภาพ วิดีโอ ลิงก์ และไฟล์แบบหลายคอลัมน์อัตโนมัติ
- **คอลัมน์ (Kanban Columns)** — ลากย้ายการ์ดข้ามคอลัมน์และสลับลำดับคอลัมน์ได้อย่างอิสระ
- **กระดานวาดรูป (Collaborative Whiteboard)** — วาดเขียนร่วมกันแบบเรียลไทม์ มีปากกา ไฮไลต์ เส้นตรง ลูกศร รูปทรง ข้อความ ยางลบ ตัวเลือกสีอิสระ ย่อ/ขยาย เลื่อนกระดาน ย้อนกลับ/ทำซ้ำ และส่งออกเป็นไฟล์ PNG
- **ป้ายขั้นตอน (Timeline / Roadmap)** — วางแผนงานเป็นลำดับขั้น พร้อมสถานะความคืบหน้าและลากโน้ตเข้าแต่ละขั้นได้
- **ปฏิทิน (Calendar)** — แสดงโน้ตและกำหนดการรายเดือน รองรับช่วงเวลาหลายวันและหน้าต่างสรุปรายวัน

#### การสร้างเนื้อหาและการทำงานร่วมกัน
- **เขียนหลายฉบับร่างพร้อมกัน** — เปิดหน้าเพิ่มโพสต์ได้สูงสุด 5 ฉบับร่างพร้อมแถบย่อด้านล่าง รองรับการจัดรูปแบบข้อความและบล็อกโค้ดแบบไฮไลต์ภาษา (ซูมโค้ดได้ด้วย `Ctrl + ลูกกลิ้งเมาส์` หรือสองนิ้วถ่างบนมือถือ)
- **แชทในกระดานแบบเรียลไทม์** — หน้าต่างแชทลอยที่ลากย้ายตำแหน่งได้ มีสถานะกำลังพิมพ์ การแท็ก `@mention` ตอบกลับ อิโมจิ ส่งรูป อ้างอิงโพสต์ และเสียงแจ้งเตือนแบบเรียลไทม์ผ่าน Web Audio API
- **จัดการสิทธิ์และการแชร์ละเอียด** — รองรับกระดานส่วนตัว เพื่อนกลุ่ม และสาธารณะ แบ่งบทบาท (`เจ้าของ`, `แก้ไขได้`, `เพิ่มโพสต์`, `ดูอย่างเดียว`) ตั้งค่าเปิด/ปิดความคิดเห็นและความรู้สึกอิโมจิแยกแต่ละกระดานได้ พร้อมระบบลิงก์เชิญใช้ครั้งเดียว
- **ทำสำเนาและส่งออก** — คัดลอกโครงสร้างหรือเนื้อหากระดานไว้ใช้ซ้ำ และส่งออกสรุปเป็น Markdown / PDF

#### อินเทอร์เฟซที่ปรับเปลี่ยนได้และ PWA
- **แถบเครื่องมือลากวางได้ 4 ด้าน** — ลากแถบเครื่องมือไปวางด้านบน ล่าง ซ้าย หรือขวาได้บนคอมพิวเตอร์และแท็บเล็ต พร้อมโหมดย่อ/ขยายทั้งบนเดสก์ท็อป แท็บเล็ต และมือถือ (รองรับท่าทางปัดขึ้น-ลง)
- **ปรับแต่งธีมกระดานอิสระ** — เปลี่ยนโทนสี ลวดลาย อัปโหลดภาพพื้นหลังเอง และสลับธีมสว่าง/มืดได้ลื่นไหล
- **รองรับ Progressive Web App (PWA)** — ติดตั้งลงหน้าจอโฮมบน Android และ iOS ให้เปิดใช้งานแบบ Standalone ได้เหมือนแอปจริง

### เทคโนโลยีที่ใช้
- **Frontend:** React 19, TypeScript, React Router v7, Tailwind CSS, Lucide Icons
- **Build & Hosting:** Vite 6, Vercel
- **Backend & Real-Time:** Firebase Authentication, Cloud Firestore (พร้อม Security Rules)
- **Media Storage:** Cloudinary (พร้อมบีบอัดและปรับขนาดรูปภาพฝั่งไคลเอนต์อัตโนมัติ)

### โครงสร้างโปรเจกต์

```text
├── public/                 # ไฟล์ PWA (manifest, Service Worker, favicon และไอคอนแอป)
├── src/
│   ├── components/
│   │   ├── board/          # แถบเครื่องมือ การ์ดโพสต์ หน้าต่างรายละเอียด แชท และ layouts/
│   │   ├── dashboard/      # หน้าแดชบอร์ด สถิติพื้นที่จัดเก็บ ตั้งค่า และส่งความคิดเห็น
│   │   ├── layout/         # โครงหลักของแอป แถบนำทาง แถบด้านข้าง แจ้งเตือน และโปรไฟล์
│   │   ├── legal/          # หน้าข้อกำหนดการใช้งานและความเป็นส่วนตัว
│   │   └── ui/             # คอมโพเนนต์พื้นฐานสไตล์โมโนโครม 3 มิติ
│   ├── config/             # ค่าธีม พื้นหลังกระดาน การเชื่อมต่อ Firebase และตัวแปรสมาชิก
│   ├── contexts/           # Context สำหรับ Auth, Theme, Accessibility, Toast และ Workspace
│   ├── hooks/              # Custom Hooks สำหรับโหลดกระดาน สถานะออนไลน์ และขนาดหน้าจอ
│   ├── pages/              # หน้าหลักต่างๆ (Dashboard, BoardWorkspace, Auth, Join, Terms)
│   ├── services/           # เซอร์วิสเชื่อมต่อ Firestore, Cloudinary, Chat, Friends และ Auth
│   └── utils/              # เสียงแจ้งเตือน การส่งออกกระดาน ไฮไลต์โค้ด และจัดรูปแบบข้อความ
├── firestore.rules         # กฎความปลอดภัยของ Cloud Firestore
├── storage.rules           # กฎความปลอดภัยของ Firebase Storage
└── vercel.json             # ตั้งค่า SPA Rewrites และ Header ของ PWA
```

### วิธีติดตั้งและรันในเครื่อง

1. **โคลนโปรเจกต์และติดตั้งแพ็กเกจ**
   ```bash
   git clone https://github.com/DarkGun412/Tacki-Pad.git
   cd Tacki-Pad
   npm install
   ```

2. **ตั้งค่าตัวแปรสภาพแวดล้อม (Environment Variables)**
   คัดลอกไฟล์ `.env.example` เป็น `.env.local` แล้วกรอกค่าจาก Firebase (และ Cloudinary หากต้องการใช้งาน):
   ```bash
   cp .env.example .env.local
   ```

3. **รันโหมดพัฒนา (Development)**
   ```bash
   npm run dev
   ```

4. **บิลด์สำหรับขึ้นใช้งานจริง (Production Build)**
   ```bash
   npm run build
   ```

---

## English

**TackiPad** is a real-time collaborative digital board platform designed with a clean monochrome 3D studio aesthetic. Organize notes and ideas, share code snippets, images, videos, and files, collaborate on a live vector whiteboard and board chat, and install it on mobile or desktop as a Progressive Web App (PWA).

### Key Features

#### 5 Interactive Board Views
- **Masonry** — Automatically arranges note cards, code snippets, images, videos, links, and files into a responsive multi-column wall.
- **Kanban Columns** — Freely drag and drop cards across columns and reorder columns inline.
- **Collaborative Whiteboard** — Real-time synced vector canvas with pen, highlighter, lines, arrows, shapes, text, eraser, custom color picker, zoom/pan, undo/redo, and PNG export.
- **Timeline / Roadmap** — Plan project milestones with progress statuses and drag notes directly into each stage.
- **Calendar** — Monthly schedule and notes grid supporting multi-day spans and a daily agenda modal.

#### Rich Content & Collaboration
- **Multi-Draft Composer** — Open up to 5 simultaneous post drafts with minimized bottom tabs, rich-text formatting, and syntax-highlighted code blocks (zoom code with `Ctrl + Scroll` on desktop or pinch-to-zoom on mobile).
- **Real-Time Board Chat** — Draggable floating chat drawer with live typing indicators, `@mentions`, replies, emoji reactions, image attachments, post references, and real-time Web Audio notification sounds.
- **Granular Permissions & Sharing** — Supports Private, Group, and Public boards with role-based permissions (`Owner`, `Editor`, `Poster`, `Viewer`), per-board toggles for comments and emoji reactions, and one-time invite links.
- **Duplicate & Export** — Clone board structures or full content for reuse, and export clean summaries to Markdown or printable PDF.

#### Adaptive Interface & PWA
- **4-Edge Dockable Toolbar** — Drag the floating glass toolbar to the top, bottom, left, or right edge on desktop and tablet, with smooth collapse/expand modes across desktop, tablet, and mobile (including vertical swipe gestures).
- **Custom Board Themes** — Customize color tints, patterns, or upload custom photo backgrounds, and switch seamlessly between Light and Dark themes.
- **Progressive Web App (PWA)** — Install directly to the home screen on Android and iOS to launch in standalone app mode.

### Tech Stack
- **Frontend:** React 19, TypeScript, React Router v7, Tailwind CSS, Lucide Icons
- **Build & Hosting:** Vite 6, Vercel
- **Backend & Real-Time:** Firebase Authentication, Cloud Firestore (with Security Rules)
- **Media Storage:** Cloudinary (with automatic client-side image compression and resizing)

### Project Structure

```text
├── public/                 # PWA files (manifest, Service Worker, favicon & app icons)
├── src/
│   ├── components/
│   │   ├── board/          # Board toolbar, post cards, detail modal, chat & layouts/
│   │   ├── dashboard/      # Workspace dashboard, storage stats, settings & feedback
│   │   ├── layout/         # App shell, navigation rail, sidebar, notifications & profile
│   │   ├── legal/          # Terms of use & privacy consent views
│   │   └── ui/             # Reusable monochrome 3D UI primitives
│   ├── config/             # Theme presets, board backgrounds, Firebase & member env loader
│   ├── contexts/           # Context providers for Auth, Theme, Accessibility, Toast & Workspace
│   ├── hooks/              # Custom hooks for boards, real-time presence & media queries
│   ├── pages/              # Main pages (Dashboard, BoardWorkspace, Auth, Join, Terms)
│   ├── services/           # Services for Firestore, Cloudinary, Chat, Friends & Auth
│   └── utils/              # Notification sounds, board export, code highlight & text helpers
├── firestore.rules         # Cloud Firestore security rules
├── storage.rules           # Firebase Storage security rules
└── vercel.json             # SPA rewrites & PWA cache headers
```

### Getting Started

1. **Clone the repository and install dependencies**
   ```bash
   git clone https://github.com/DarkGun412/Tacki-Pad.git
   cd Tacki-Pad
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Firebase (and optional Cloudinary) credentials:
   ```bash
   cp .env.example .env.local
   ```

3. **Run the development server**
   ```bash
   npm run dev
   ```

4. **Build for production**
   ```bash
   npm run build
   ```

---

พัฒนาโดย / Built by [DarkGun412](https://github.com/DarkGun412)
