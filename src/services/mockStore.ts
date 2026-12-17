import {
  Board,
  Folder,
  Post,
  PostComment,
  PostReaction,
  BoardMember,
  AppNotification,
  UserProfile,
} from '../types';

const STORAGE_KEY = 'tackipad_mock_database_v2';
const DEMO_USER_KEY = 'tackipad_demo_profile_v1';

export const DEMO_USER: UserProfile = {
  uid: 'demo-user-101',
  email: 'demo@tackipad.app',
  displayName: 'ผู้ใช้งานทดสอบ',
  photoURL: '',
  bio: 'บัญชีทดลองใช้งาน TackiPad สำหรับสำรวจหน้าต่างและฟังก์ชันการทำงาน',
  createdAt: Date.now() - 86400000 * 7,
  updatedAt: Date.now(),
};

interface MockDatabase {
  folders: Folder[];
  boards: Board[];
  posts: Post[];
  favorites: string[];
  comments: PostComment[];
  members: BoardMember[];
  reactions: PostReaction[];
  notifications: AppNotification[];
}

function createInitialDatabase(): MockDatabase {
  const now = Date.now();
  const uid = DEMO_USER.uid;

  const folders: Folder[] = [
    {
      id: 'f-knowledge',
      name: 'คลังความรู้ทั่วไป',
      parentId: null,
      ownerId: uid,
      order: 1,
      createdAt: now - 86400000 * 5,
      updatedAt: now - 86400000 * 5,
    },
    {
      id: 'f-onboarding',
      name: 'เริ่มต้นใช้งาน',
      parentId: 'f-knowledge',
      ownerId: uid,
      order: 1,
      createdAt: now - 86400000 * 4,
      updatedAt: now - 86400000 * 4,
    },
    {
      id: 'f-projects',
      name: 'โครงการ & ไอเดีย',
      parentId: null,
      ownerId: uid,
      order: 2,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
    },
    {
      id: 'f-archive',
      name: 'เอกสารอ้างอิง',
      parentId: 'f-projects',
      ownerId: uid,
      order: 1,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },
  ];

  const boards: Board[] = [
    {
      id: 'board-demo-1',
      title: 'กระดานวาดรูปและระดมความคิด (Whiteboard)',
      description: 'กระดานวาดรูปสำหรับสเก็ตช์ไอเดีย วาดแผนผัง และเขียนอธิบายร่วมกันแบบเรียลไทม์',
      icon: 'lightbulb',
      coverColor: 'from-neutral-900 via-neutral-800 to-neutral-700',
      backgroundColor: '#FAF9F6',
      layout: 'whiteboard',
      privacy: 'private',
      ownerId: uid,
      ownerName: DEMO_USER.displayName,
      folderId: 'f-knowledge',
      tags: ['ระดมความคิด', 'ออกแบบ', 'ไอเดีย'],
      isTrashed: false,
      memberIds: [uid],
      postCount: 4,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 3600000,
    },
    {
      id: 'board-demo-2',
      title: 'แผนการดำเนินงานโปรเจกต์ (Sprint Kanban)',
      description: 'ติดตามงานและขั้นตอนการทำงานแบบคอลัมน์ รอดำเนินการ กำลังทำ และเสร็จสิ้น',
      icon: 'columns',
      coverColor: 'from-zinc-900 to-zinc-700',
      backgroundColor: '#F8F9FA',
      layout: 'column',
      columns: ['รอดำเนินการ', 'กำลังทำ', 'เสร็จสิ้น'],
      privacy: 'link',
      ownerId: uid,
      ownerName: DEMO_USER.displayName,
      folderId: 'f-projects',
      tags: ['โปรเจกต์', 'แผนงาน', 'ทีม'],
      isTrashed: false,
      memberIds: [uid],
      postCount: 5,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 7200000,
    },
    {
      id: 'board-demo-3',
      title: 'มูดบอร์ดและการออกแบบ (Design Inspiration)',
      description: 'รวบรวมไอเดีย คอนเซ็ปต์ดีไซน์ และสไตล์ไกด์แบบ Masonry สวยงาม',
      icon: 'palette',
      coverColor: 'from-stone-900 to-neutral-700',
      backgroundColor: '#FFFFFF',
      layout: 'masonry',
      privacy: 'public',
      ownerId: uid,
      ownerName: DEMO_USER.displayName,
      folderId: null,
      tags: ['ดีไซน์', 'ภาพประกอบ', 'อินสไปร์'],
      isTrashed: false,
      memberIds: [uid],
      postCount: 3,
      createdAt: now - 86400000,
      updatedAt: now - 1800000,
    },
    {
      id: 'board-demo-4',
      title: 'เส้นทางพัฒนาผลิตภัณฑ์ (Product Timeline)',
      description: 'ไทม์ไลน์เป้าหมายและฟีเจอร์สำคัญในการพัฒนา TackiPad ตลอดปี',
      icon: 'rocket',
      coverColor: 'from-neutral-950 to-neutral-800',
      backgroundColor: '#FAF9F6',
      layout: 'timeline',
      privacy: 'public',
      ownerId: uid,
      ownerName: DEMO_USER.displayName,
      folderId: 'f-onboarding',
      tags: ['แผนพัฒนา', 'ไทม์ไลน์'],
      isTrashed: false,
      memberIds: [uid],
      postCount: 4,
      createdAt: now - 86400000 * 4,
      updatedAt: now - 86400000,
    },
  ];

  const posts: Post[] = [
    // Board 1: Freeform
    {
      id: 'post-101',
      boardId: 'board-demo-1',
      type: 'note',
      title: 'ยินดีต้อนรับสู่ TackiPad!',
      content: 'นี่คือกระดานระดมความคิดแบบ Freeform คุณสามารถคลิกลากการ์ดไปยังตำแหน่งใดก็ได้ตามต้องการ',
      color: 'clean',
      position: { x: 50, y: 60 },
      order: 1,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 6, love: 3, idea: 5, celebrate: 2 },
      commentCount: 2,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },
    {
      id: 'post-102',
      boardId: 'board-demo-1',
      type: 'text',
      title: 'หลักการออกแบบขาวดำ (Monochrome)',
      content: 'ความเรียบหรู คมชัด สบายตา และไร้สิ่งรบกวน ช่วยให้จดจ่อกับการสร้างสรรค์ผลงานได้อย่างเต็มที่',
      color: 'charcoal',
      position: { x: 420, y: 70 },
      order: 2,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 8, love: 4, idea: 2, celebrate: 1 },
      commentCount: 1,
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: 'post-103',
      boardId: 'board-demo-1',
      type: 'link',
      title: 'แหล่งเรียนรู้ UI/UX ชั้นนำ',
      content: 'รวมผลงานและไอเดียการออกแบบแดชบอร์ดระดับโลก',
      linkUrl: 'https://dribbble.com',
      linkDomain: 'dribbble.com',
      color: 'smoke',
      position: { x: 60, y: 340 },
      order: 3,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 4, love: 2, idea: 4, celebrate: 0 },
      commentCount: 0,
      createdAt: now - 43200000,
      updatedAt: now - 43200000,
    },
    {
      id: 'post-104',
      boardId: 'board-demo-1',
      type: 'file',
      title: 'เอกสารภาพรวมระบบ (Overview Spec)',
      content: 'ดาวน์โหลดคู่มือและรายละเอียดการใช้งานระบบดิจิทัลบอร์ด',
      mediaName: 'TackiPad_Workspace_Manual.pdf',
      mediaSize: 1024 * 780,
      color: 'clean',
      position: { x: 440, y: 320 },
      order: 4,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 3, love: 1, idea: 1, celebrate: 1 },
      commentCount: 0,
      createdAt: now - 21600000,
      updatedAt: now - 21600000,
    },

    // Board 2: Kanban Columns
    {
      id: 'post-201',
      boardId: 'board-demo-2',
      type: 'text',
      title: 'รวบรวมฟีดแบ็กจากผู้ทดลองใช้งาน',
      content: 'สรุปความคิดเห็นและจุดที่ต้องการปรับปรุงในเวอร์ชันทดสอบแรก',
      color: 'clean',
      columnName: 'รอดำเนินการ',
      position: { x: 0, y: 0 },
      order: 1,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 2, love: 0, idea: 3, celebrate: 0 },
      commentCount: 0,
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: 'post-202',
      boardId: 'board-demo-2',
      type: 'note',
      title: 'เพิ่มระบบส่งออกบอร์ด (Export PDF/PNG)',
      content: 'เตรียมฟังก์ชันบันทึกกระดานเป็นไฟล์รูปภาพความละเอียดสูง',
      color: 'zinc',
      columnName: 'รอดำเนินการ',
      position: { x: 0, y: 0 },
      order: 2,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 5, love: 1, idea: 2, celebrate: 0 },
      commentCount: 0,
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: 'post-203',
      boardId: 'board-demo-2',
      type: 'text',
      title: 'พัฒนาระบบภาษาไทยทั้งเว็บไซต์',
      content: 'แปลและปรับข้อความ UI ทุกหน้าให้เป็นภาษาไทยที่อ่านง่ายและเป็นมืออาชีพ',
      color: 'charcoal',
      columnName: 'กำลังทำ',
      position: { x: 0, y: 0 },
      order: 1,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 7, love: 4, idea: 1, celebrate: 2 },
      commentCount: 1,
      createdAt: now - 43200000,
      updatedAt: now - 43200000,
    },
    {
      id: 'post-204',
      boardId: 'board-demo-2',
      type: 'text',
      title: 'ออกแบบระบบ 3-Panel Layout',
      content: 'แถบ Navigation Rail ด้านซ้าย, Workspace Sidebar ตรงกลาง, และแคนวาสหลักด้านขวา',
      color: 'clean',
      columnName: 'เสร็จสิ้น',
      position: { x: 0, y: 0 },
      order: 1,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 12, love: 6, idea: 4, celebrate: 5 },
      commentCount: 0,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },
    {
      id: 'post-205',
      boardId: 'board-demo-2',
      type: 'note',
      title: 'โลโก้แผ่นโน้ต 3D มุมม้วนเสมือนจริง',
      content: 'วาดเวกเตอร์ SVG ละเอียดสูงตามเอกลักษณ์ของ TackiPad สำเร็จเรียบร้อย',
      color: 'smoke',
      columnName: 'เสร็จสิ้น',
      position: { x: 0, y: 0 },
      order: 2,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 9, love: 5, idea: 2, celebrate: 4 },
      commentCount: 0,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },

    // Board 3: Masonry Inspiration
    {
      id: 'post-301',
      boardId: 'board-demo-3',
      type: 'text',
      title: 'Minimalist Desktop Workspace',
      content: 'การจัดวางเลย์เอาต์เน้นพื้นที่หายใจ เส้นสายเฉียบคม และความสบายตาในทุกมุมมอง',
      color: 'clean',
      position: { x: 0, y: 0 },
      order: 1,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 5, love: 3, idea: 2, celebrate: 1 },
      commentCount: 0,
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: 'post-302',
      boardId: 'board-demo-3',
      type: 'note',
      title: 'โฟลเดอร์ซ้อน (Nested Folder Hierarchy)',
      content: 'จัดระเบียบโครงการขนาดใหญ่ได้อย่างเป็นสัดส่วนด้วยการสร้างโฟลเดอร์ย่อยไม่จำกัดชั้น',
      color: 'charcoal',
      position: { x: 0, y: 0 },
      order: 2,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 4, love: 2, idea: 3, celebrate: 0 },
      commentCount: 0,
      createdAt: now - 43200000,
      updatedAt: now - 43200000,
    },
    {
      id: 'post-303',
      boardId: 'board-demo-3',
      type: 'link',
      title: 'คลังฟอนต์และไทโปกราฟี',
      content: 'ใช้ฟอนต์ Inter และ Plus Jakarta Sans เพื่อความทันสมัยและอ่านง่าย',
      linkUrl: 'https://fonts.google.com',
      linkDomain: 'fonts.google.com',
      color: 'smoke',
      position: { x: 0, y: 0 },
      order: 3,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 3, love: 1, idea: 1, celebrate: 0 },
      commentCount: 0,
      createdAt: now - 21600000,
      updatedAt: now - 21600000,
    },

    // Board 4: Timeline
    {
      id: 'post-401',
      boardId: 'board-demo-4',
      type: 'text',
      title: 'จุดเริ่มต้นโปรเจกต์ TackiPad',
      content: 'วางโครงสร้าง Clean Architecture และกำหนดเป้าหมายแพลตฟอร์มกระดานดิจิทัล',
      color: 'clean',
      position: { x: 0, y: 0 },
      order: 1,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 8, love: 4, idea: 2, celebrate: 3 },
      commentCount: 0,
      createdAt: now - 86400000 * 4,
      updatedAt: now - 86400000 * 4,
    },
    {
      id: 'post-402',
      boardId: 'board-demo-4',
      type: 'text',
      title: 'ออกแบบ 5 มุมมองบอร์ด (Multi-Layout)',
      content: 'รองรับ Freeform Canvas, Grid, Masonry, Column (Kanban) และ Timeline ในบอร์ดเดียว',
      color: 'zinc',
      position: { x: 0, y: 0 },
      order: 2,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 10, love: 5, idea: 3, celebrate: 2 },
      commentCount: 0,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 3,
    },
    {
      id: 'post-403',
      boardId: 'board-demo-4',
      type: 'text',
      title: 'ปรับปรุง Design System เป็น Monochrome ขาวดำ',
      content: 'ปรับทั้ง Light & Dark Mode ให้สวยงาม คมชัด ตามความต้องการของผู้ใช้',
      color: 'charcoal',
      position: { x: 0, y: 0 },
      order: 3,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 15, love: 8, idea: 4, celebrate: 6 },
      commentCount: 0,
      createdAt: now - 86400000 * 2,
      updatedAt: now - 86400000 * 2,
    },
    {
      id: 'post-404',
      boardId: 'board-demo-4',
      type: 'note',
      title: 'เปิดใช้งาน Demo / Guest Mode',
      content: 'ทดลองใช้งานระบบเต็มรูปแบบ สำรวจทุกหน้าได้ทันทีโดยไม่ต้องรอตั้งค่า Firebase',
      color: 'smoke',
      position: { x: 0, y: 0 },
      order: 4,
      authorId: uid,
      authorName: DEMO_USER.displayName,
      reactionCounts: { like: 20, love: 12, idea: 8, celebrate: 10 },
      commentCount: 0,
      createdAt: now - 3600000,
      updatedAt: now - 3600000,
    },
  ];

  const comments: PostComment[] = [
    {
      id: 'c-1',
      boardId: 'board-demo-1',
      postId: 'post-101',
      userId: uid,
      userName: DEMO_USER.displayName,
      content: 'สามารถคลิกสองครั้งบนแคนวาสเพื่อสร้างการ์ดใหม่ได้อย่างรวดเร็วครับ',
      createdAt: now - 86400000,
      updatedAt: now - 86400000,
    },
    {
      id: 'c-2',
      boardId: 'board-demo-1',
      postId: 'post-101',
      userId: 'user-guest',
      userName: 'เพื่อนร่วมทีม',
      content: 'หน้าตาสะอาดตา ใช้งานง่ายมากเลยครับ!',
      createdAt: now - 43200000,
      updatedAt: now - 43200000,
    },
  ];

  const members: BoardMember[] = [
    {
      id: `board-demo-1_${uid}`,
      boardId: 'board-demo-1',
      userId: uid,
      email: DEMO_USER.email,
      displayName: DEMO_USER.displayName,
      role: 'owner',
      joinedAt: now - 86400000 * 3,
    },
    {
      id: `board-demo-2_${uid}`,
      boardId: 'board-demo-2',
      userId: uid,
      email: DEMO_USER.email,
      displayName: DEMO_USER.displayName,
      role: 'owner',
      joinedAt: now - 86400000 * 2,
    },
    {
      id: `board-demo-3_${uid}`,
      boardId: 'board-demo-3',
      userId: uid,
      email: DEMO_USER.email,
      displayName: DEMO_USER.displayName,
      role: 'owner',
      joinedAt: now - 86400000,
    },
    {
      id: `board-demo-4_${uid}`,
      boardId: 'board-demo-4',
      userId: uid,
      email: DEMO_USER.email,
      displayName: DEMO_USER.displayName,
      role: 'owner',
      joinedAt: now - 86400000 * 4,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif-1',
      userId: uid,
      type: 'system',
      title: 'ยินดีต้อนรับสู่ TackiPad Demo',
      message: 'คุณกำลังใช้งานในโหมดทดลองใช้งาน ข้อมูลทั้งหมดจะบันทึกไว้ในเบราว์เซอร์ของคุณ',
      read: false,
      createdAt: now - 3600000,
    },
    {
      id: 'notif-2',
      userId: uid,
      type: 'comment',
      title: 'มีความคิดเห็นใหม่ในบอร์ด',
      message: 'เพื่อนร่วมทีม ได้แสดงความคิดเห็นในการ์ด "ยินดีต้อนรับสู่ TackiPad!"',
      boardId: 'board-demo-1',
      read: false,
      createdAt: now - 7200000,
    },
  ];

  return {
    folders,
    boards,
    posts,
    favorites: ['board-demo-1', 'board-demo-2'],
    comments,
    members,
    reactions: [],
    notifications,
  };
}

class MockStore {
  private db: MockDatabase;
  private listeners = new Set<() => void>();

  constructor() {
    this.db = this.loadDatabase();
  }

  private loadDatabase(): MockDatabase {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // Fallback
    }
    const initial = createInitialDatabase();
    this.persist(initial);
    return initial;
  }

  private persist(db: MockDatabase) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore
    }
  }

  private notify() {
    this.persist(this.db);
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.error('Error in mock listener:', e);
      }
    });
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // --- Auth Profile ---
  public getDemoProfile(): UserProfile | null {
    try {
      const raw = localStorage.getItem(DEMO_USER_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return null;
  }

  public saveDemoProfile(profile: UserProfile | null) {
    if (profile) {
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(profile));
    } else {
      localStorage.removeItem(DEMO_USER_KEY);
    }
  }

  // --- Folders ---
  public getFolders(_userId?: string): Folder[] {
    return this.db.folders;
  }

  public createFolder(
    name: string,
    parentId: string | null,
    ownerId: string,
    style?: { color?: string; icon?: string | null }
  ): string {
    const id = 'f-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const folder: Folder = {
      id,
      name: name.trim(),
      parentId,
      ownerId,
      order: now,
      color: style?.color || 'graphite',
      icon: style?.icon ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.db.folders.push(folder);
    this.notify();
    return id;
  }

  public updateFolder(
    id: string,
    updates: { name?: string; color?: string; icon?: string | null }
  ) {
    const f = this.db.folders.find((x) => x.id === id);
    if (f) {
      if (updates.name !== undefined) f.name = updates.name.trim();
      if (updates.color !== undefined) f.color = updates.color;
      if (updates.icon !== undefined) f.icon = updates.icon;
      f.updatedAt = Date.now();
      this.notify();
    }
  }

  public renameFolder(id: string, name: string) {
    this.updateFolder(id, { name });
  }

  public deleteFolder(id: string) {
    // Delete subfolders and unassign boards
    const toDelete = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      this.db.folders.forEach((f) => {
        if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
          toDelete.add(f.id);
          added = true;
        }
      });
    }
    this.db.folders = this.db.folders.filter((f) => !toDelete.has(f.id));
    this.db.boards.forEach((b) => {
      if (b.folderId && toDelete.has(b.folderId)) {
        b.folderId = null;
      }
    });
    this.notify();
  }

  public moveFolder(id: string, newParentId: string | null) {
    const f = this.db.folders.find((x) => x.id === id);
    if (f) {
      f.parentId = newParentId;
      f.updatedAt = Date.now();
      this.notify();
    }
  }

  public moveBoardToFolder(boardId: string, folderId: string | null) {
    const b = this.db.boards.find((x) => x.id === boardId);
    if (b) {
      b.folderId = folderId;
      b.updatedAt = Date.now();
      this.notify();
    }
  }

  // --- Boards ---
  public getBoards(_userId?: string): Board[] {
    return this.db.boards.map((b) => ({
      ...b,
      isFavorite: this.db.favorites.includes(b.id),
      postCount: this.db.posts.filter((p) => p.boardId === b.id).length,
    }));
  }

  public getBoard(id: string): Board | null {
    const b = this.db.boards.find((x) => x.id === id);
    if (!b) return null;
    return {
      ...b,
      isFavorite: this.db.favorites.includes(b.id),
      postCount: this.db.posts.filter((p) => p.boardId === b.id).length,
    };
  }

  public createBoard(payload: Omit<Board, 'id' | 'createdAt' | 'updatedAt' | 'postCount' | 'memberIds' | 'isTrashed'>): string {
    const id = 'board-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const board: Board = {
      ...payload,
      id,
      postCount: 0,
      memberIds: [payload.ownerId],
      isTrashed: false,
      createdAt: now,
      updatedAt: now,
    };
    this.db.boards.unshift(board);
    this.db.members.push({
      id: `${id}_${payload.ownerId}`,
      boardId: id,
      userId: payload.ownerId,
      email: DEMO_USER.email,
      displayName: payload.ownerName,
      role: 'owner',
      joinedAt: now,
    });
    this.notify();
    return id;
  }

  public updateBoard(id: string, updates: Partial<Board>) {
    const b = this.db.boards.find((x) => x.id === id);
    if (b) {
      Object.assign(b, updates, { updatedAt: Date.now() });
      this.notify();
    }
  }

  public trashBoard(id: string) {
    const b = this.db.boards.find((x) => x.id === id);
    if (b) {
      b.isTrashed = true;
      b.trashedAt = Date.now();
      b.updatedAt = Date.now();
      this.notify();
    }
  }

  public restoreBoard(id: string) {
    const b = this.db.boards.find((x) => x.id === id);
    if (b) {
      b.isTrashed = false;
      b.trashedAt = undefined;
      b.updatedAt = Date.now();
      this.notify();
    }
  }

  public deleteBoardPermanent(id: string) {
    this.db.boards = this.db.boards.filter((b) => b.id !== id);
    this.db.posts = this.db.posts.filter((p) => p.boardId !== id);
    this.db.favorites = this.db.favorites.filter((fid) => fid !== id);
    this.notify();
  }

  public duplicateBoard(id: string, newOwnerId: string): string {
    const source = this.db.boards.find((b) => b.id === id);
    if (!source) throw new Error('ไม่พบบอร์ดต้นทาง');
    const newId = this.createBoard({
      title: `${source.title} (สำเนา)`,
      description: source.description,
      icon: source.icon,
      coverColor: source.coverColor,
      backgroundColor: source.backgroundColor,
      layout: source.layout,
      privacy: 'private',
      ownerId: newOwnerId,
      ownerName: DEMO_USER.displayName,
      folderId: source.folderId,
      columns: source.columns ? [...source.columns] : undefined,
      tags: source.tags ? [...source.tags] : undefined,
    });
    // Duplicate posts
    const oldPosts = this.db.posts.filter((p) => p.boardId === id);
    oldPosts.forEach((op) => {
      this.createPost({
        boardId: newId,
        type: op.type,
        title: op.title,
        content: op.content,
        color: op.color,
        mediaUrl: op.mediaUrl,
        mediaName: op.mediaName,
        mediaSize: op.mediaSize,
        linkUrl: op.linkUrl,
        linkDomain: op.linkDomain,
        codeContent: op.codeContent,
        codeLanguage: op.codeLanguage,
        columnName: op.columnName,
        position: { ...op.position },
        order: op.order,
        authorId: newOwnerId,
        authorName: DEMO_USER.displayName,
      });
    });
    return newId;
  }

  public getFavorites(_userId?: string): string[] {
    return this.db.favorites;
  }

  public toggleFavorite(_userId: string, boardId: string) {
    if (this.db.favorites.includes(boardId)) {
      this.db.favorites = this.db.favorites.filter((id) => id !== boardId);
    } else {
      this.db.favorites.push(boardId);
    }
    this.notify();
  }

  // --- Posts ---
  public getPosts(boardId: string): Post[] {
    return this.db.posts.filter((p) => p.boardId === boardId);
  }

  public createPost(payload: Omit<Post, 'id' | 'createdAt' | 'updatedAt' | 'reactionCounts' | 'commentCount'>): string {
    const id = 'post-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const post: Post = {
      ...payload,
      id,
      reactionCounts: { like: 0, love: 0, idea: 0, celebrate: 0 },
      commentCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.db.posts.push(post);
    // Update board post count and timestamp
    const b = this.db.boards.find((x) => x.id === payload.boardId);
    if (b) {
      b.updatedAt = now;
      b.postCount = this.db.posts.filter((p) => p.boardId === b.id).length;
    }
    this.notify();
    return id;
  }

  public updatePost(id: string, updates: Partial<Post>) {
    const p = this.db.posts.find((x) => x.id === id);
    if (p) {
      Object.assign(p, updates, { updatedAt: Date.now() });
      this.notify();
    }
  }

  public deletePost(id: string) {
    const p = this.db.posts.find((x) => x.id === id);
    if (p) {
      const boardId = p.boardId;
      this.db.posts = this.db.posts.filter((x) => x.id !== id);
      this.db.comments = this.db.comments.filter((c) => c.postId !== id);
      const b = this.db.boards.find((x) => x.id === boardId);
      if (b) {
        b.updatedAt = Date.now();
        b.postCount = this.db.posts.filter((post) => post.boardId === b.id).length;
      }
      this.notify();
    }
  }

  public updatePostPosition(id: string, x: number, y: number) {
    const p = this.db.posts.find((item) => item.id === id);
    if (p) {
      p.position = { x, y };
      p.updatedAt = Date.now();
      this.notify();
    }
  }

  public movePostToColumn(id: string, columnName: string) {
    const p = this.db.posts.find((item) => item.id === id);
    if (p) {
      p.columnName = columnName;
      p.updatedAt = Date.now();
      this.notify();
    }
  }

  // --- Reactions ---
  public getReactions(boardId: string): PostReaction[] {
    return this.db.reactions.filter((r) => r.boardId === boardId);
  }

  public toggleReaction(boardId: string, postId: string, userId: string, type: string) {
    const existingIdx = this.db.reactions.findIndex(
      (r) => r.postId === postId && r.userId === userId && r.type === type
    );
    const post = this.db.posts.find((p) => p.id === postId);

    if (existingIdx >= 0) {
      this.db.reactions.splice(existingIdx, 1);
      if (post) {
        const nextCount = Math.max(0, (post.reactionCounts[type] || 0) - 1);
        if (nextCount === 0 && !['like', 'love', 'idea', 'celebrate'].includes(type)) {
          delete post.reactionCounts[type];
        } else {
          post.reactionCounts[type] = nextCount;
        }
      }
    } else {
      const safeKey = Array.from(type)
        .map((ch) => ch.codePointAt(0)?.toString(16) || '')
        .join('_');
      this.db.reactions.push({
        id: `${postId}_${userId}_${safeKey}`,
        boardId,
        postId,
        userId,
        type,
        createdAt: Date.now(),
      });
      if (post) {
        post.reactionCounts[type] = (post.reactionCounts[type] || 0) + 1;
      }
    }
    this.notify();
  }

  // --- Comments ---
  public getComments(postId: string): PostComment[] {
    return this.db.comments.filter((c) => c.postId === postId);
  }

  public addComment(boardId: string, postId: string, userId: string, userName: string, content: string): string {
    const id = 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const now = Date.now();
    const comment: PostComment = {
      id,
      boardId,
      postId,
      userId,
      userName,
      content: content.trim(),
      createdAt: now,
      updatedAt: now,
    };
    this.db.comments.push(comment);
    const post = this.db.posts.find((p) => p.id === postId);
    if (post) {
      post.commentCount = this.db.comments.filter((c) => c.postId === postId).length;
    }
    this.notify();
    return id;
  }

  // --- Members ---
  public getMembers(boardId: string): BoardMember[] {
    return this.db.members.filter((m) => m.boardId === boardId);
  }

  /** Grant editor access across all workspace boards for a verified classmate */
  public grantWorkspaceMember(user: UserProfile) {
    const now = Date.now();
    let changed = false;
    this.db.boards.forEach((b) => {
      if (!b.memberIds.includes(user.uid)) {
        b.memberIds.push(user.uid);
        changed = true;
      }
      const existing = this.db.members.find(
        (m) => m.boardId === b.id && m.userId === user.uid
      );
      if (!existing) {
        this.db.members.push({
          id: `${b.id}_${user.uid}`,
          boardId: b.id,
          userId: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL || '',
          role: 'editor',
          joinedAt: now,
        });
        changed = true;
      }
    });
    if (changed) this.notify();
  }

  // --- Notifications ---
  public getNotifications(_userId?: string): AppNotification[] {
    return this.db.notifications;
  }

  public addNotification(
    notif: Omit<AppNotification, 'id' | 'read' | 'createdAt'>
  ): AppNotification {
    const item: AppNotification = {
      ...notif,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
      createdAt: Date.now(),
    };
    this.db.notifications.unshift(item);
    this.notify();
    return item;
  }

  public markNotificationRead(id: string) {
    const n = this.db.notifications.find((x) => x.id === id);
    if (n) {
      n.read = true;
      this.notify();
    }
  }

  public markAllNotificationsRead(_userId?: string) {
    this.db.notifications.forEach((n) => (n.read = true));
    this.notify();
  }

  public deleteNotification(id: string) {
    const before = this.db.notifications.length;
    this.db.notifications = this.db.notifications.filter((n) => n.id !== id);
    if (this.db.notifications.length !== before) {
      this.notify();
    }
  }

  public clearAllNotifications() {
    if (this.db.notifications.length > 0) {
      this.db.notifications = [];
      this.notify();
    }
  }
}

export const mockStore = new MockStore();
