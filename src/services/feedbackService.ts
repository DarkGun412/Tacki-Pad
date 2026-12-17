import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { UserProfile } from '../types';

export type FeedbackCategory = 'feature' | 'bug' | 'improvement' | 'other';
export type FeedbackStatus = 'open' | 'reviewing' | 'resolved';

export interface FeedbackReport {
  id: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  rating?: number;
  pagePath: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  status: FeedbackStatus;
  createdAt: number;
  updatedAt?: number;
}

export interface SubmitFeedbackInput {
  category: FeedbackCategory;
  title: string;
  description: string;
  rating?: number;
  pagePath?: string;
}

import { PRIMARY_OWNER_AUTH_EMAIL } from '../config/allowedClassmates';

const FIRESTORE_COLLECTION = 'workspaceConfig';
const FEEDBACK_DOC_ID = 'feedbackReports';
const LOCAL_STORAGE_KEY = 'tackipad_feedback_reports_v1';

const localListeners = new Set<() => void>();

function notifyLocalListeners() {
  localListeners.forEach((fn) => fn());
}

function readLocalReports(): FeedbackReport[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as FeedbackReport[]).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function writeLocalReports(reports: FeedbackReport[]) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(reports));
  } catch {
    // ignore storage errors
  }
  notifyLocalListeners();
}

function createReportId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `fb_${Date.now()}_${rand}`;
}

export function getFeedbackCategoryLabel(category: FeedbackCategory): string {
  switch (category) {
    case 'feature':
      return 'เสนอฟีเจอร์ใหม่';
    case 'bug':
      return 'รายงานปัญหา / บั๊ก';
    case 'improvement':
      return 'ปรับปรุงการใช้งาน';
    case 'other':
      return 'ข้อเสนอแนะอื่นๆ';
  }
}

export function getFeedbackStatusLabel(status: FeedbackStatus): string {
  switch (status) {
    case 'open':
      return 'รอตรวจสอบ';
    case 'reviewing':
      return 'กำลังดำเนินการ';
    case 'resolved':
      return 'เรียบร้อยแล้ว';
  }
}

export function subscribeToFeedbackReports(
  callback: (reports: FeedbackReport[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) {
    callback(readLocalReports());
    const listener = () => callback(readLocalReports());
    localListeners.add(listener);
    return () => {
      localListeners.delete(listener);
    };
  }

  const ref = doc(db, FIRESTORE_COLLECTION, FEEDBACK_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        callback([]);
        return;
      }
      const data = snap.data() as { reports?: Record<string, FeedbackReport> };
      const map = data.reports || {};
      const list = Object.values(map)
        .filter((item): item is FeedbackReport => Boolean(item && item.id))
        .sort((a, b) => b.createdAt - a.createdAt);
      callback(list);
    },
    (err) => {
      onError?.(err);
      callback(readLocalReports());
    }
  );
}

async function notifyWorkspaceOwnerAboutFeedback(
  report: FeedbackReport,
  sender: UserProfile
): Promise<void> {
  if (!db || sender.uid.startsWith('demo-') || sender.role === 'owner') return;
  try {
    const ownerSnap = await getDocs(
      PRIMARY_OWNER_AUTH_EMAIL
        ? query(collection(db, 'users'), where('email', '==', PRIMARY_OWNER_AUTH_EMAIL))
        : query(collection(db, 'users'), where('role', '==', 'owner'))
    );
    const ownerDoc = ownerSnap.docs[0];
    if (!ownerDoc || ownerDoc.id === sender.uid) return;
    await addDoc(collection(db, 'notifications'), {
      userId: ownerDoc.id,
      type: 'system',
      title: `ความคิดเห็นใหม่ (${getFeedbackCategoryLabel(report.category)})`,
      message: `${sender.displayName}: ${report.title}`,
      actorName: sender.displayName,
      actorPhoto: sender.photoURL || '',
      read: false,
      createdAt: Date.now(),
    });
  } catch {
    // non-fatal notification failure
  }
}

export async function submitFeedbackReport(
  input: SubmitFeedbackInput,
  user: UserProfile
): Promise<FeedbackReport> {
  const now = Date.now();
  const report: FeedbackReport = {
    id: createReportId(),
    category: input.category,
    title: input.title.trim(),
    description: input.description.trim(),
    ...(typeof input.rating === 'number' && input.rating >= 1 && input.rating <= 5
      ? { rating: input.rating }
      : {}),
    pagePath:
      input.pagePath ||
      (typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/dashboard'),
    userId: user.uid,
    userName: user.displayName,
    userPhoto: user.photoURL || '',
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };

  if (!db || user.uid.startsWith('demo-')) {
    const current = readLocalReports();
    writeLocalReports([report, ...current]);
    return report;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, FEEDBACK_DOC_ID);
  await setDoc(
    ref,
    {
      reports: {
        [report.id]: report,
      },
      updatedAt: now,
    },
    { merge: true }
  );

  void notifyWorkspaceOwnerAboutFeedback(report, user);
  return report;
}

export async function updateFeedbackStatus(
  reportId: string,
  status: FeedbackStatus,
  userId?: string
): Promise<void> {
  const now = Date.now();
  if (!db || userId?.startsWith('demo-')) {
    const current = readLocalReports().map((r) =>
      r.id === reportId ? { ...r, status, updatedAt: now } : r
    );
    writeLocalReports(current);
    return;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, FEEDBACK_DOC_ID);
  await setDoc(
    ref,
    {
      reports: {
        [reportId]: {
          status,
          updatedAt: now,
        },
      },
      updatedAt: now,
    },
    { merge: true }
  );
}

export async function deleteFeedbackReport(
  reportId: string,
  userId?: string
): Promise<void> {
  if (!db || userId?.startsWith('demo-')) {
    const current = readLocalReports().filter((r) => r.id !== reportId);
    writeLocalReports(current);
    return;
  }

  const ref = doc(db, FIRESTORE_COLLECTION, FEEDBACK_DOC_ID);
  await updateDoc(ref, {
    [`reports.${reportId}`]: deleteField(),
    updatedAt: Date.now(),
  });
}
