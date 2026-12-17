# TackiPad — Your Ideas, Your Space.

<p>
  <strong>Live Demo:</strong> <a href="https://tackipad.vercel.app">https://tackipad.vercel.app</a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-141414?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-141414?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6-141414?style=flat-square&logo=vite&logoColor=646CFF" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-141414?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Firebase-Firestore_%26_Auth-141414?style=flat-square&logo=firebase&logoColor=FFCA28" alt="Firebase" />
  <img src="https://img.shields.io/badge/PWA-Installable-141414?style=flat-square" alt="PWA" />
</p>

A real-time collaborative digital board platform designed with a clean monochrome 3D studio aesthetic. Organize ideas across five interactive views, collaborate live with team chat and reactions, and install as a Progressive Web App on mobile and desktop.

> แพลตฟอร์มกระดานดิจิทัลสำหรับการทำงานร่วมกันแบบเรียลไทม์ รองรับการจัดระเบียบไอเดีย โน้ต โค้ด รูปภาพ วิดีโอ ไฟล์เอกสาร และกระดานวาดรูป พร้อมแชทในกระดานและรองรับการติดตั้งเป็น PWA บนมือถือ

---

## Key Features

### 5 Interactive Board Views
- **Masonry** — Responsive multi-column card wall for notes, media, code snippets, and files.
- **Columns (Kanban)** — Drag-and-drop cards across customizable columns with inline column reordering.
- **Collaborative Whiteboard (`กระดานวาดรูป`)** — Real-time synced vector canvas with pen, highlighter, lines, arrows, shapes, text, eraser, free color picker, pan/zoom, undo/redo, and PNG export.
- **Timeline / Roadmap (`ป้ายขั้นตอน`)** — Milestone signpost board with progress states and drag-to-assign notes.
- **Calendar (`ปฏิทิน`)** — Monthly event & schedule grid with multi-day ranges and agenda modal.

### Rich Content & Collaboration
- **Multi-Draft Composer** — Compose up to 5 posts simultaneously with minimized draft tabs, rich-text formatting, syntax-highlighted code blocks (with `Ctrl + Scroll` and pinch-to-zoom), images, videos, links, and attachments.
- **Real-Time Board Chat** — Floating draggable chat drawer with live typing indicators, `@mentions`, replies, emoji reactions, image attachments, post references, and Web Audio sound notifications.
- **Granular Board Controls** — Private, group, or public boards with role-based permissions (`Owner`, `Editor`, `Poster`, `Viewer`) and per-board toggles for comments and emoji reactions.
- **Duplicate & Export** — Clone board structures/posts or export clean summaries to Markdown and printable PDF.

### Adaptive Studio UI & PWA
- **4-Edge Dockable Toolbar** — Drag the floating glass toolbar to the top, bottom, left, or right edge on desktop/tablet, with smooth collapse/expand modes across desktop, tablet, and mobile (including swipe gestures).
- **Custom Board Themes** — Custom color tints, vector patterns, uploaded photo backgrounds, and Light/Dark themes with smooth view transitions.
- **Progressive Web App (PWA)** — Web App Manifest, Service Worker, adaptive PNG icons, and standalone home-screen installation on Android and iOS.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, React Router v7, Tailwind CSS, Lucide Icons
- **Build & Hosting:** Vite 6, Vercel
- **Backend & Real-Time Sync:** Firebase Authentication, Cloud Firestore (with Security Rules)
- **Media Storage:** Cloudinary (with automatic client-side image compression & WebP optimization)

---

## Project Structure

```text
├── public/                 # PWA manifest, Service Worker, favicon & adaptive app icons
├── src/
│   ├── components/
│   │   ├── board/          # Board toolbar, post cards, detail modal, chat drawer, layouts/
│   │   ├── dashboard/      # Workspace dashboard, storage stats, settings hub, feedback
│   │   ├── layout/         # App shell, navigation rail, sidebar, notifications & profile menus
│   │   ├── legal/          # Terms of use & privacy consent modal
│   │   └── ui/             # Reusable 3D studio primitives (Modal, Popover, CodeBlock, etc.)
│   ├── config/             # Theme presets, board backgrounds, Firebase & member env loader
│   ├── contexts/           # Auth, Theme, Accessibility, Toast & Workspace state providers
│   ├── hooks/              # Board workspace, boards subscription, media query & presence hooks
│   ├── pages/              # Dashboard, BoardWorkspace, Auth, JoinWorkspace, Explore & Terms
│   ├── services/           # Firestore, Cloudinary, Chat, Friends, Invites & Auth services
│   └── utils/              # Sound synthesizer, export utilities, rich-text & code helpers
├── firestore.rules         # Firestore security rules
├── storage.rules           # Firebase Storage security rules
└── vercel.json             # SPA rewrites & PWA cache headers
```

---

## Getting Started

### 1. Clone & Install
```bash
git clone https://github.com/DarkGun412/Tacki-Pad.git
cd Tacki-Pad
npm install
```

### 2. Environment Variables
Copy `.env.example` to `.env.local` and fill in your Firebase (and optional Cloudinary) credentials:

```bash
cp .env.example .env.local
```

See [`.env.example`](./.env.example) for the complete list of supported `VITE_*` variables.

### 3. Run Locally
```bash
npm run dev
```

### 4. Production Build
```bash
npm run build
```

---

## License

Built by [DarkGun412](https://github.com/DarkGun412).
