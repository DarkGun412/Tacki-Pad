import { Post, PostType } from '../types';
import { POST_COLORS } from '../config/constants';
import { plainTextToRichHtml } from './richText';

/** Maximum number of post composer windows/tabs that can be open simultaneously on desktop */
export const MAX_POST_DRAFTS = 5;

export interface PostDraft {
  id: string;
  draftNumber?: number;
  editingPost?: Post | null;
  type: PostType;
  title: string;
  content: string;
  contentHtml: string;
  codeContent: string;
  codeLanguage: string;
  color: string;
  mediaUrl: string;
  mediaName: string;
  mediaSize: number;
  linkUrl: string;
  columnName: string;
  scheduledDate: string;
  scheduledEndDate: string;
  scheduledTime: string;
  scheduledEndTime: string;
  location: string;
  viewMode: 'docked' | 'floating';
}

export interface CalendarDraftPrefill {
  title?: string;
  content?: string;
  color?: string;
  scheduledDate?: string;
  scheduledEndDate?: string;
  scheduledTime?: string;
  scheduledEndTime?: string;
  location?: string;
}

export function createEmptyDraft(
  defaultColumn = '',
  draftNumber = 1,
  prefill?: CalendarDraftPrefill
): PostDraft {
  const scheduledDate = prefill?.scheduledDate || '';
  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    draftNumber,
    editingPost: null,
    type: 'text',
    title: prefill?.title || '',
    content: prefill?.content || '',
    contentHtml: prefill?.content ? plainTextToRichHtml(prefill.content) : '',
    codeContent: '',
    codeLanguage: 'typescript',
    color: prefill?.color || 'default',
    mediaUrl: '',
    mediaName: '',
    mediaSize: 0,
    linkUrl: '',
    columnName: defaultColumn,
    scheduledDate,
    scheduledEndDate: prefill?.scheduledEndDate || '',
    scheduledTime: prefill?.scheduledTime || '',
    scheduledEndTime: prefill?.scheduledEndTime || '',
    location: prefill?.location || '',
    viewMode: 'docked',
  };
}

export function createDraftFromPost(post: Post, fallbackColumn = ''): PostDraft {
  return {
    id: `edit-${post.id}`,
    editingPost: post,
    type: post.type === 'note' ? 'text' : post.type,
    title: post.title,
    content: post.content,
    contentHtml: post.contentHtml || plainTextToRichHtml(post.content),
    codeContent: post.codeContent || '',
    codeLanguage: post.codeLanguage || 'typescript',
    color: POST_COLORS.some((c) => c.id === post.color) ? post.color : 'default',
    mediaUrl: post.mediaUrl || '',
    mediaName: post.mediaName || '',
    mediaSize: post.mediaSize || 0,
    linkUrl: post.linkUrl || '',
    columnName: post.columnName || fallbackColumn,
    scheduledDate: post.scheduledDate || '',
    scheduledEndDate: post.scheduledEndDate || '',
    scheduledTime: post.scheduledTime || '',
    scheduledEndTime: post.scheduledEndTime || '',
    location: post.location || '',
    viewMode: 'docked',
  };
}
