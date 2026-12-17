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

**TackiPad** is a real-time collaborative digital board platform built with a monochrome 3D studio aesthetic. Organize ideas across five interactive views, collaborate live with board chat and sound notifications, and install it as a standalone Progressive Web App on mobile and desktop.

### Key Features

- **5 Interactive Board Views** — Masonry wall, drag-and-drop Kanban Columns, real-time synced Vector Whiteboard (pen, highlighter, shapes, text, pan/zoom, PNG export), Signpost Timeline/Roadmap, and Monthly Calendar.
- **Multi-Draft Composer & Rich Content** — Up to 5 simultaneous drafts, rich-text formatting, syntax-highlighted code blocks with wheel & pinch-to-zoom, images, videos, links, and file attachments.
- **Real-Time Collaboration & Chat** — Live presence indicators, draggable board chat drawer with `@mentions`, replies, emoji reactions, post references, and Web Audio notification sounds.
- **Granular Permissions & Board Controls** — Private, group, or public boards with `Owner`, `Editor`, `Poster`, and `Viewer` roles, per-board comment & reaction toggles, one-time invite links, and Markdown/PDF export.
- **Adaptive UI & PWA** — 4-edge draggable toolbar on desktop/tablet, collapsible mobile toolbar with swipe gestures, Light/Dark themes, custom board backgrounds, and full standalone PWA support.

### Tech Stack

- **Frontend:** React 19, TypeScript, React Router v7, Tailwind CSS, Lucide Icons
- **Build & Hosting:** Vite 6, Vercel
- **Backend & Real-Time Sync:** Firebase Authentication, Cloud Firestore
- **Media Storage:** Cloudinary (with client-side WebP optimization)

### Getting Started

```bash
git clone https://github.com/DarkGun412/Tacki-Pad.git
cd Tacki-Pad
npm install
cp .env.example .env.local
npm run dev
```

See [`.env.example`](./.env.example) for required `VITE_*` configuration keys.

---

พัฒนาโดย / Built by [DarkGun412](https://github.com/DarkGun412)
