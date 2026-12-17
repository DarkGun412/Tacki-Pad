export type BoardLayout =
  | 'masonry'
  | 'whiteboard'
  | 'column'
  | 'timeline'
  | 'calendar';

/** Maps legacy 'grid' -> 'masonry', 'stream' -> 'timeline', and 'freeform' -> 'whiteboard' for 100% Firestore backwards compatibility */
export function normalizeBoardLayout(layout?: string | null): BoardLayout {
  switch (layout) {
    case 'whiteboard':
    case 'freeform':
      return 'whiteboard';
    case 'column':
    case 'timeline':
    case 'calendar':
    case 'masonry':
      return layout;
    case 'stream':
      return 'timeline';
    case 'grid':
    default:
      return 'masonry';
  }
}

export type WhiteboardTool =
  | 'pen'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'text'
  | 'eraser'
  | 'hand';

export type WhiteboardElementKind =
  | 'pen'
  | 'highlighter'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'ellipse'
  | 'text';

export interface WhiteboardElement {
  id: string;
  kind: WhiteboardElementKind;
  /** Hex color or semantic 'ink' (adapts cleanly to Light/Dark theme) */
  color: string;
  strokeWidth: number;
  opacity?: number;
  /** Compact interleaved [x0, y0, x1, y1, ...] rounded to 0.5px for pen/highlighter */
  points?: number[];
  /** Geometry for line, arrow, rect, ellipse, and text */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /** Optional translucent fill for rect/ellipse */
  filled?: boolean;
  /** Text content for 'text' elements */
  text?: string;
  fontSize?: number;
  authorId?: string;
  authorName?: string;
  createdAt: number;
}

export type MilestoneStatus = 'upcoming' | 'active' | 'done';

export interface BoardMilestone {
  id: string;
  title: string;
  date?: string;
  endDate?: string;
  time?: string;
  status?: MilestoneStatus;
  color?: string;
  /** True only when user explicitly overrides the step color instead of following the board theme */
  customColor?: boolean;
  description?: string;
  order: number;
}

export type DashboardSection =
  | 'home'
  | 'my-boards'
  | 'all-members'
  | 'all-boards'
  | 'shared'
  | 'public'
  | 'settings'
  | 'whats-new'
  | 'feedback'
  | 'recent'
  | 'favorites'
  | 'trash';

export type SettingsSubSection =
  | 'profile'
  | 'security'
  | 'invite-links'
  | 'storage'
  | 'updates'
  | 'feedback'
  | 'guide'
  | 'legal'
  | 'delete-account';

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  ownerId: string;
  order: number;
  color?: string;
  icon?: string | null;
  createdAt: number;
  updatedAt: number;
}
export type PrivacyLevel = 'private' | 'link' | 'public';

export type BoardBackgroundPattern =
  | 'none'
  | 'bricks'
  | 'gridlines'
  | 'dots'
  | 'cubes'
  | 'rocks'
  | 'treetops'
  | 'clouds'
  | 'gradient'
  | 'icons'
  | 'emojis'
  | 'festive'
  | 'nature'
  | 'library'
  | 'paint'
  | 'doodles'
  | 'custom';

export type MemberRole = 'owner' | 'editor' | 'poster' | 'viewer';

export type PostType = 'text' | 'note' | 'code' | 'image' | 'video' | 'link' | 'file';

export type ReactionType = string;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  coverURL?: string;
  bio?: string;
  memberId?: string;
  studentId?: string;
  role?: 'owner' | 'member';
  seenWhatsNewVersion?: string;
  acceptedTermsVersion?: string;
  acceptedTermsAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Board {
  id: string;
  title: string;
  description: string;
  icon: string;
  coverColor: string;
  backgroundColor: string;
  backgroundImage?: string;
  backgroundPattern?: BoardBackgroundPattern;
  backgroundOpacity?: number;
  backgroundTint?: string;
  backgroundTintIntensity?: number;
  layout: BoardLayout;
  privacy: PrivacyLevel;
  /** สิทธิ์เริ่มต้นของสมาชิกในกระดาน ('viewer' = ดูอย่างเดียว, 'poster' = เพิ่มโพสต์, 'editor' = แก้ไขได้) */
  defaultRole?: Exclude<MemberRole, 'owner'>;
  /** เปิดให้แสดงความคิดเห็นบนโพสต์ในกระดานนี้หรือไม่ (ค่าเริ่มต้น = true) */
  allowComments?: boolean;
  /** เปิดให้กดแสดงความรู้สึกอิโมจิบนโพสต์ในกระดานนี้หรือไม่ (ค่าเริ่มต้น = true) */
  allowReactions?: boolean;
  ownerId: string;
  ownerName: string;
  ownerPhoto?: string;
  columns?: string[];
  /** Project roadmap milestones / signposts (used in 'timeline' / มุมมองป้ายขั้นตอน) */
  milestones?: BoardMilestone[];
  /** Real-time collaborative vector elements drawn on 'whiteboard' / มุมมองกระดานวาดรูป */
  whiteboardElements?: WhiteboardElement[];
  folderId?: string | null;
  tags?: string[];
  isFavorite?: boolean; // Derived per-user or stored in user favorites
  isTrashed: boolean;
  trashedAt?: number;
  memberIds: string[];
  /** รายชื่อ userId ที่ถูกเจ้าของกระดานระงับสิทธิ์ชั่วคราว */
  suspendedUserIds?: string[];
  /** รายชื่อ userId ที่ถูกเจ้าของกระดานลบออกจากกระดาน */
  removedUserIds?: string[];
  postCount: number;
  createdAt: number;
  updatedAt: number;
  lastViewedAt?: number;
}

export interface Post {
  id: string;
  boardId: string;
  type: PostType;
  title: string;
  content: string;
  /** Optional sanitized rich-text HTML (H1/H2/Aa, B/I/U, lists) synced alongside plain-text content */
  contentHtml?: string;
  color: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  linkUrl?: string;
  linkDomain?: string;
  codeContent?: string;
  codeLanguage?: string;
  columnName?: string;
  /** Marks this item as a dedicated Calendar Note (separated from regular posts in other views) */
  isCalendarNote?: boolean;
  /** Marks this item as a dedicated Roadmap/Signpost Note (separated from regular posts & calendar notes) */
  isTimelineNote?: boolean;
  /** ID of the BoardMilestone this timeline note belongs to */
  milestoneId?: string;
  /** Local calendar start date in 'YYYY-MM-DD' format (used in Calendar / Timeline views) */
  scheduledDate?: string;
  /** Optional local calendar end date in 'YYYY-MM-DD' format for multi-day notes */
  scheduledEndDate?: string;
  /** Optional local start time in 'HH:mm' format (used in Calendar view) */
  scheduledTime?: string;
  /** Optional local end time in 'HH:mm' format (used in Calendar view) */
  scheduledEndTime?: string;
  /** Optional location label (used in Calendar view) */
  location?: string;
  position: {
    x: number;
    y: number;
  };
  order: number;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  reactionCounts: Record<string, number>;
  commentCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface PostComment {
  id: string;
  boardId: string;
  postId: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  content: string;
  parentId?: string;
  replyToUserName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PostReaction {
  id: string; // `${postId}_${userId}` or `cmt_${commentId}_${userId}`
  boardId: string;
  postId: string;
  commentId?: string;
  userId: string;
  userName?: string;
  type: ReactionType;
  createdAt: number;
}

export interface BoardMember {
  id: string; // `${boardId}_${userId}`
  boardId: string;
  userId: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: MemberRole;
  isSuspended?: boolean;
  joinedAt: number;
}

export interface Invitation {
  id: string;
  boardId: string;
  boardTitle: string;
  invitedBy: string;
  invitedByName: string;
  invitedEmail: string;
  role: Exclude<MemberRole, 'owner'>;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: number;
}

export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'invite'
    | 'comment'
    | 'reaction'
    | 'system'
    | 'friend_request'
    | 'friend_accepted'
    | 'chat_mention'
    | 'chat_message';
  title: string;
  message: string;
  boardId?: string;
  postId?: string;
  chatMessageId?: string;
  actorId?: string;
  actorName?: string;
  actorPhoto?: string;
  friendRequestId?: string;
  friendRequestStatus?: 'pending' | 'accepted' | 'declined';
  read: boolean;
  createdAt: number;
}

export interface BoardTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  layout: BoardLayout;
  coverColor: string;
  backgroundColor: string;
  columns?: string[];
  samplePosts?: Array<{
    type: PostType;
    title: string;
    content: string;
    color: string;
    columnName?: string;
    position?: { x: number; y: number };
  }>;
}

