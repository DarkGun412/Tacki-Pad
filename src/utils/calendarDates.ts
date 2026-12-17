import { Post } from '../types';

export function toLocalDateKey(input: Date | number): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function getPostCalendarDate(post: Post): string {
  if (post.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(post.scheduledDate)) {
    return post.scheduledDate;
  }
  return toLocalDateKey(post.createdAt);
}

export function getPostCalendarEndDate(post: Post): string {
  const start = getPostCalendarDate(post);
  if (
    post.scheduledEndDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(post.scheduledEndDate) &&
    post.scheduledEndDate >= start
  ) {
    return post.scheduledEndDate;
  }
  return start;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function shiftDateKeyByDays(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toLocalDateKey(d);
}

export function diffDateKeysInDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey);
  const b = parseDateKey(toKey);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}
