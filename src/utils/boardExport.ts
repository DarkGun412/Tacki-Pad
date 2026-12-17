import { Board, BoardMilestone, MilestoneStatus, Post } from '../types';
import { POST_COLORS } from '../config/constants';
import { formatFileSize } from './format';
import { getPostCalendarDate, getPostCalendarEndDate } from './calendarDates';
import { syncContinuousOrderedLists } from './richText';

export interface BoardExportOptions {
  includeRegularPosts: boolean;
  includeTimelineNotes: boolean;
  includeCalendarNotes: boolean;
  groupByColumn: boolean;
  includeImages: boolean;
  includeMetadata: boolean;
  includeToc: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: BoardExportOptions = {
  includeRegularPosts: true,
  includeTimelineNotes: true,
  includeCalendarNotes: true,
  groupByColumn: true,
  includeImages: true,
  includeMetadata: true,
  includeToc: true,
};

const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  done: 'เสร็จสิ้น',
  active: 'กำลังดำเนินการ',
  upcoming: 'รอดำเนินการ',
};

const POST_TYPE_LABELS: Record<Post['type'], string> = {
  text: 'ข้อความ',
  note: 'โน้ต',
  code: 'โค้ด',
  image: 'รูปภาพ',
  video: 'วิดีโอ',
  link: 'ลิงก์',
  file: 'ไฟล์แนบ',
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafePrintImageSrc(url?: string): boolean {
  if (!url) return false;
  if (isSafeHttpUrl(url)) return true;
  return /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url);
}

function resolveAccentHex(color?: string): string {
  if (!color || color === 'default') return '#3F3F46';
  if (/^#[0-9a-f]{6}$/i.test(color) || /^#[0-9a-f]{3}$/i.test(color)) return color;
  const preset = POST_COLORS.find((c) => c.id === color);
  return preset ? preset.swatchBottom : '#52525B';
}

function formatThaiDate(timestamp: number): string {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatThaiDateKey(dateKey?: string): string {
  if (!dateKey) return '';
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatTimeRange(start?: string, end?: string): string {
  if (!start) return '';
  return end && end !== start ? `${start} – ${end} น.` : `${start} น.`;
}

function getCodeFence(code: string): string {
  let maxRun = 2;
  const matches = code.match(/`+/g);
  if (matches) {
    for (const m of matches) {
      if (m.length > maxRun) maxRun = m.length;
    }
  }
  return '`'.repeat(maxRun + 1);
}

function sanitizeFilename(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
  return cleaned || 'tackipad-board';
}

function getTodayStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Converts TackiPad's sanitized rich-text HTML subset into clean Markdown. */
function richHtmlToMarkdown(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';
  try {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const root = doc.body.firstElementChild as HTMLElement | null;
    if (!root) return '';
    syncContinuousOrderedLists(root, true);

    const inlineToMd = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return (node.textContent || '').replace(/\u200B/g, '').replace(/\u00A0/g, ' ');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === 'br') return '\n';
      const inner = Array.from(el.childNodes).map(inlineToMd).join('');
      if (!inner) return '';
      if (tag === 'strong' || tag === 'b') {
        const trimmed = inner.trim();
        return trimmed ? `**${trimmed}**` : inner;
      }
      if (tag === 'em' || tag === 'i') {
        const trimmed = inner.trim();
        return trimmed ? `*${trimmed}*` : inner;
      }
      if (tag === 'u') {
        const trimmed = inner.trim();
        return trimmed ? `<u>${trimmed}</u>` : inner;
      }
      if (tag === 'a') {
        const href = el.getAttribute('href') || '';
        return isSafeHttpUrl(href) ? `[${inner.trim() || href}](${href})` : inner;
      }
      return inner;
    };

    const lines: string[] = [];
    const walkBlock = (parent: HTMLElement) => {
      Array.from(parent.childNodes).forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const text = (child.textContent || '').replace(/[\u200B\u00A0]/g, ' ').trim();
          if (text) lines.push(text);
          return;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();
        const indentNum = Number(el.getAttribute('data-indent')) || 0;
        const indentPad = indentNum > 0 ? '  '.repeat(Math.min(6, indentNum)) : '';

        if (tag === 'h1') {
          const t = inlineToMd(el).trim();
          if (t) lines.push(`#### ${t}`, '');
          return;
        }
        if (tag === 'h2') {
          const t = inlineToMd(el).trim();
          if (t) lines.push(`##### ${t}`, '');
          return;
        }
        if (tag === 'ul') {
          Array.from(el.children).forEach((li) => {
            if (li.tagName.toLowerCase() !== 'li') return;
            const liIndent = Number(li.getAttribute('data-indent')) || indentNum;
            const pad = liIndent > 0 ? '  '.repeat(Math.min(6, liIndent)) : '';
            const text = Array.from(li.childNodes).map(inlineToMd).join('').trim();
            if (text) lines.push(`${pad}- ${text}`);
          });
          lines.push('');
          return;
        }
        if (tag === 'ol') {
          let num = Number(el.getAttribute('start')) || 1;
          Array.from(el.children).forEach((li, idx) => {
            if (li.tagName.toLowerCase() !== 'li') return;
            const explicit = Number(li.getAttribute('value'));
            if (idx === 0 && Number.isInteger(explicit) && explicit >= 1) num = explicit;
            const liIndent = Number(li.getAttribute('data-indent')) || indentNum;
            const pad = liIndent > 0 ? '  '.repeat(Math.min(6, liIndent)) : '';
            const text = Array.from(li.childNodes).map(inlineToMd).join('').trim();
            if (text) {
              lines.push(`${pad}${num}. ${text}`);
              num += 1;
            }
          });
          lines.push('');
          return;
        }
        if (tag === 'div' || tag === 'p') {
          if (el.querySelector('p, div, h1, h2, ul, ol')) {
            walkBlock(el);
            return;
          }
          const t = inlineToMd(el).trim();
          if (t) lines.push(`${indentPad}${t}`, '');
          return;
        }
        if (tag === 'br') return;
        const fallback = inlineToMd(el).trim();
        if (fallback) lines.push(fallback);
      });
    };

    walkBlock(root);
    return lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  } catch {
    return '';
  }
}

const PRINT_ALLOWED_TAGS = new Set([
  'p',
  'div',
  'h1',
  'h2',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'br',
  'span',
  'a',
]);

/** Strictly sanitizes TackiPad rich-text HTML for safe embedding into the print iframe. */
function sanitizeRichHtmlForPrint(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';
  try {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const root = doc.body.firstElementChild as HTMLElement | null;
    if (!root) return '';
    syncContinuousOrderedLists(root, true);

    const serialize = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeHtml((node.textContent || '').replace(/\u200B/g, ''));
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const children = Array.from(el.childNodes).map(serialize).join('');
      if (!PRINT_ALLOWED_TAGS.has(tag)) return children;
      if (tag === 'br') return '<br />';

      const attrs: string[] = [];
      const indent = Number(el.getAttribute('data-indent'));
      if (Number.isInteger(indent) && indent >= 1 && indent <= 6) {
        attrs.push(`style="margin-left:${indent * 18}px"`);
      }
      if (tag === 'ol') {
        const start = Number(el.getAttribute('start'));
        if (Number.isInteger(start) && start > 1 && start <= 999) {
          attrs.push(`start="${start}"`);
        }
      }
      if (tag === 'li') {
        const val = Number(el.getAttribute('value'));
        if (Number.isInteger(val) && val >= 1 && val <= 999) {
          attrs.push(`value="${val}"`);
        }
      }
      if (tag === 'a') {
        const href = el.getAttribute('href') || '';
        if (!isSafeHttpUrl(href)) return children;
        attrs.push(`href="${escapeHtml(href)}"`);
      }
      const outTag = tag === 'h1' ? 'h4' : tag === 'h2' ? 'h5' : tag;
      const attrStr = attrs.length > 0 ? ' ' + attrs.join(' ') : '';
      return `<${outTag}${attrStr}>${children}</${outTag}>`;
    };

    return Array.from(root.childNodes).map(serialize).join('');
  } catch {
    return '';
  }
}

function partitionPosts(board: Board, posts: Post[]) {
  const regularPosts = posts
    .filter((p) => !p.isCalendarNote && !p.isTimelineNote)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));

  const timelinePosts = posts
    .filter((p) => Boolean(p.isTimelineNote))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));

  const calendarPosts = posts
    .filter((p) => Boolean(p.isCalendarNote))
    .sort((a, b) => {
      const da = getPostCalendarDate(a);
      const db = getPostCalendarDate(b);
      if (da !== db) return da.localeCompare(db);
      const ta = a.scheduledTime || '99:99';
      const tb = b.scheduledTime || '99:99';
      if (ta !== tb) return ta.localeCompare(tb);
      return (a.createdAt ?? 0) - (b.createdAt ?? 0);
    });

  const columns = (board.columns || []).filter((c) => c.trim().length > 0);
  const milestones: BoardMilestone[] = [...(board.milestones || [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );

  return { regularPosts, timelinePosts, calendarPosts, columns, milestones };
}

function groupRegularByColumns(columns: string[], regularPosts: Post[]) {
  const firstCol = columns[0];
  const map = new Map<string, Post[]>();
  columns.forEach((c) => map.set(c, []));
  regularPosts.forEach((p) => {
    const col = p.columnName && map.has(p.columnName) ? p.columnName : firstCol;
    map.get(col)?.push(p);
  });
  return columns.map((name) => ({ name, items: map.get(name) || [] }));
}

function renderPostMarkdown(post: Post, options: BoardExportOptions, headingPrefix = '###'): string {
  const parts: string[] = [];
  const title = post.title?.trim() || `(${POST_TYPE_LABELS[post.type] || 'โน้ต'})`;
  parts.push(`${headingPrefix} ${title}`);

  if (options.includeMetadata) {
    const meta: string[] = [];
    if (post.authorName) meta.push(`โดย ${post.authorName}`);
    if (post.createdAt) meta.push(formatThaiDate(post.createdAt));
    if (post.isCalendarNote || post.scheduledDate) {
      const startStr = formatThaiDateKey(post.scheduledDate);
      const endStr =
        post.scheduledEndDate && post.scheduledEndDate !== post.scheduledDate
          ? formatThaiDateKey(post.scheduledEndDate)
          : '';
      const dateLabel = endStr ? `${startStr} – ${endStr}` : startStr;
      if (dateLabel) meta.push(`วันที่ ${dateLabel}`);
      const timeLabel = formatTimeRange(post.scheduledTime, post.scheduledEndTime);
      if (timeLabel) meta.push(`เวลา ${timeLabel}`);
    }
    if (post.location) meta.push(`สถานที่: ${post.location}`);
    if (meta.length > 0) {
      parts.push(`*${meta.join(' · ')}*`);
    }
  }

  const bodyMd = post.contentHtml ? richHtmlToMarkdown(post.contentHtml) : post.content?.trim() || '';
  if (bodyMd) {
    parts.push('', bodyMd);
  }

  if (post.codeContent?.trim()) {
    const fence = getCodeFence(post.codeContent);
    const lang = (post.codeLanguage || '').replace(/[^a-z0-9_+-]/gi, '');
    parts.push('', `${fence}${lang}`, post.codeContent.replace(/\s+$/, ''), fence);
  }

  if (post.mediaUrl) {
    const isImage =
      post.type === 'image' ||
      /^data:image\//i.test(post.mediaUrl) ||
      /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(post.mediaUrl);
    if (isImage) {
      if (options.includeImages) {
        if (isSafeHttpUrl(post.mediaUrl)) {
          parts.push('', `![${post.mediaName || title}](${post.mediaUrl})`);
        } else {
          parts.push(
            '',
            `*(รูปภาพแนบ: ${post.mediaName || 'ภาพประกอบ'} — ใช้โหมดพิมพ์ PDF เพื่อแสดงรูปภาพ)*`
          );
        }
      }
    } else if (isSafeHttpUrl(post.mediaUrl)) {
      const size = post.mediaSize ? ` (${formatFileSize(post.mediaSize)})` : '';
      const label = post.mediaName || (post.type === 'video' ? 'วิดีโอแนบ' : 'ไฟล์แนบ');
      parts.push('', `📎 [${label}${size}](${post.mediaUrl})`);
    } else if (post.mediaName) {
      const size = post.mediaSize ? ` (${formatFileSize(post.mediaSize)})` : '';
      parts.push('', `📎 ไฟล์แนบ: ${post.mediaName}${size}`);
    }
  }

  if (post.linkUrl && isSafeHttpUrl(post.linkUrl)) {
    const label = post.linkDomain || post.linkUrl;
    parts.push('', `🔗 [${label}](${post.linkUrl})`);
  }

  return parts.join('\n').trim();
}

export function buildBoardMarkdown(
  board: Board,
  posts: Post[],
  options: BoardExportOptions = DEFAULT_EXPORT_OPTIONS
): string {
  const { regularPosts, timelinePosts, calendarPosts, columns, milestones } = partitionPosts(
    board,
    posts
  );

  const lines: string[] = [];
  lines.push(`# ${board.title}`);
  if (board.description?.trim()) {
    lines.push('', `> ${board.description.trim().replace(/\n/g, '\n> ')}`);
  }

  if (options.includeMetadata) {
    const headerMeta: string[] = [];
    headerMeta.push(`ส่งออกเมื่อ ${formatThaiDate(Date.now())}`);
    if (board.ownerName) headerMeta.push(`เจ้าของกระดาน: ${board.ownerName}`);
    if (board.tags && board.tags.length > 0) {
      headerMeta.push(`แท็ก: ${board.tags.map((t) => `#${t}`).join(' ')}`);
    }
    lines.push('', headerMeta.join(' · '));
  }

  lines.push('', '---');

  let sectionCount = 0;

  // 1. Regular posts (optionally grouped by columns)
  if (options.includeRegularPosts && regularPosts.length > 0) {
    if (options.groupByColumn && columns.length > 0) {
      const grouped = groupRegularByColumns(columns, regularPosts);
      grouped.forEach((col) => {
        sectionCount += 1;
        lines.push('', `## ${col.name} (${col.items.length})`);
        if (col.items.length === 0) {
          lines.push('', '*ยังไม่มีโพสต์ในคอลัมน์นี้*');
        } else {
          col.items.forEach((p) => {
            lines.push('', renderPostMarkdown(p, options, '###'));
          });
        }
      });
    } else {
      sectionCount += 1;
      lines.push('', `## เนื้อหาทั้งหมด (${regularPosts.length})`);
      regularPosts.forEach((p) => {
        lines.push('', renderPostMarkdown(p, options, '###'));
      });
    }
  }

  // 2. Timeline / Signpost notes
  if (options.includeTimelineNotes && (timelinePosts.length > 0 || milestones.length > 0)) {
    if (timelinePosts.length > 0) {
      sectionCount += 1;
      lines.push('', `## ป้ายขั้นตอน / Roadmap (${timelinePosts.length})`);
      const knownIds = new Set(milestones.map((m) => m.id));
      milestones.forEach((ms) => {
        const items = timelinePosts.filter((p) => p.milestoneId === ms.id);
        const statusText = ms.status ? ` [${MILESTONE_STATUS_LABELS[ms.status]}]` : '';
        const dateText = ms.date ? ` — ${formatThaiDateKey(ms.date)}` : '';
        lines.push('', `### ${ms.title}${statusText}${dateText}`);
        if (ms.description?.trim()) {
          lines.push(`*${ms.description.trim()}*`);
        }
        if (items.length === 0) {
          lines.push('', '*ไม่มีโน้ตในขั้นตอนนี้*');
        } else {
          items.forEach((p) => {
            lines.push('', renderPostMarkdown(p, options, '####'));
          });
        }
      });
      const orphans = timelinePosts.filter((p) => !p.milestoneId || !knownIds.has(p.milestoneId));
      if (orphans.length > 0) {
        lines.push('', '### โน้ตขั้นตอนอื่นๆ');
        orphans.forEach((p) => {
          lines.push('', renderPostMarkdown(p, options, '####'));
        });
      }
    }
  }

  // 3. Calendar notes
  if (options.includeCalendarNotes && calendarPosts.length > 0) {
    sectionCount += 1;
    lines.push('', `## โน้ตปฏิทิน (${calendarPosts.length})`);
    calendarPosts.forEach((p) => {
      lines.push('', renderPostMarkdown(p, options, '###'));
    });
  }

  if (sectionCount === 0) {
    lines.push('', '*ยังไม่มีเนื้อหาในหมวดที่เลือกสำหรับส่งออก*');
  }

  lines.push('', '---', '', '*สรุปเนื้อหาจาก TackiPad*');
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function downloadMarkdownFile(board: Board, markdown: string): string {
  const filename = `${sanitizeFilename(board.title)}-${getTodayStamp()}.md`;
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

function renderPostCardHtml(post: Post, options: BoardExportOptions): string {
  const accent = resolveAccentHex(post.color);
  const title = escapeHtml(post.title?.trim() || `(${POST_TYPE_LABELS[post.type] || 'โน้ต'})`);

  const metaBits: string[] = [];
  if (options.includeMetadata) {
    if (post.authorName) metaBits.push(`โดย ${escapeHtml(post.authorName)}`);
    if (post.createdAt) metaBits.push(escapeHtml(formatThaiDate(post.createdAt)));
  }
  if (post.isCalendarNote || post.scheduledDate) {
    const startKey = post.isCalendarNote ? getPostCalendarDate(post) : post.scheduledDate;
    const endKey = post.isCalendarNote ? getPostCalendarEndDate(post) : post.scheduledEndDate;
    const startStr = formatThaiDateKey(startKey);
    const endStr = endKey && endKey !== startKey ? formatThaiDateKey(endKey) : '';
    if (startStr) metaBits.push(escapeHtml(endStr ? `${startStr} – ${endStr}` : startStr));
    const tRange = formatTimeRange(post.scheduledTime, post.scheduledEndTime);
    if (tRange) metaBits.push(escapeHtml(tRange));
  }
  if (post.location) metaBits.push(`สถานที่: ${escapeHtml(post.location)}`);

  const bodyHtml = post.contentHtml
    ? sanitizeRichHtmlForPrint(post.contentHtml)
    : post.content?.trim()
    ? `<p>${escapeHtml(post.content.trim()).replace(/\n/g, '<br />')}</p>`
    : '';

  const codeHtml = post.codeContent?.trim()
    ? `<div class="code-wrap">${
        post.codeLanguage
          ? `<div class="code-lang">${escapeHtml(post.codeLanguage)}</div>`
          : ''
      }<pre><code>${escapeHtml(post.codeContent.replace(/\s+$/, ''))}</code></pre></div>`
    : '';

  let mediaHtml = '';
  if (post.mediaUrl) {
    const isImage =
      post.type === 'image' ||
      /^data:image\//i.test(post.mediaUrl) ||
      /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(post.mediaUrl);
    if (isImage && options.includeImages && isSafePrintImageSrc(post.mediaUrl)) {
      mediaHtml = `<figure class="media-figure"><img src="${escapeHtml(post.mediaUrl)}" alt="${escapeHtml(
        post.mediaName || post.title || 'image'
      )}" />${
        post.mediaName ? `<figcaption>${escapeHtml(post.mediaName)}</figcaption>` : ''
      }</figure>`;
    } else if (!isImage) {
      const size = post.mediaSize ? ` (${formatFileSize(post.mediaSize)})` : '';
      const label = escapeHtml(
        `${post.mediaName || (post.type === 'video' ? 'วิดีโอแนบ' : 'ไฟล์แนบ')}${size}`
      );
      mediaHtml = isSafeHttpUrl(post.mediaUrl)
        ? `<div class="attach-chip">ไฟล์แนบ: <a href="${escapeHtml(post.mediaUrl)}">${label}</a></div>`
        : `<div class="attach-chip">ไฟล์แนบ: ${label}</div>`;
    }
  }

  const linkHtml =
    post.linkUrl && isSafeHttpUrl(post.linkUrl)
      ? `<div class="link-chip">ลิงก์: <a href="${escapeHtml(post.linkUrl)}">${escapeHtml(
          post.linkUrl
        )}</a></div>`
      : '';

  return `
    <article class="post-card" style="border-left-color:${escapeHtml(accent)}">
      <div class="post-head">
        <h3 class="post-title">${title}</h3>
        ${metaBits.length > 0 ? `<div class="post-meta">${metaBits.join(' · ')}</div>` : ''}
      </div>
      ${bodyHtml ? `<div class="post-body">${bodyHtml}</div>` : ''}
      ${codeHtml}
      ${mediaHtml}
      ${linkHtml}
    </article>
  `;
}

function buildPrintableHtml(
  board: Board,
  posts: Post[],
  options: BoardExportOptions
): string {
  const { regularPosts, timelinePosts, calendarPosts, columns, milestones } = partitionPosts(
    board,
    posts
  );

  const tocItems: Array<{ id: string; label: string; count: number }> = [];
  const sectionBlocks: string[] = [];

  if (options.includeRegularPosts && regularPosts.length > 0) {
    if (options.groupByColumn && columns.length > 0) {
      const grouped = groupRegularByColumns(columns, regularPosts);
      grouped.forEach((col, idx) => {
        const id = `sec-col-${idx}`;
        tocItems.push({ id, label: col.name, count: col.items.length });
        const cards =
          col.items.length > 0
            ? col.items.map((p) => renderPostCardHtml(p, options)).join('')
            : '<p class="empty-note">ยังไม่มีโพสต์ในคอลัมน์นี้</p>';
        sectionBlocks.push(`
          <section id="${id}" class="board-section">
            <h2 class="section-title"><span>${escapeHtml(col.name)}</span><span class="section-count">${col.items.length}</span></h2>
            <div class="cards-stack">${cards}</div>
          </section>
        `);
      });
    } else {
      const id = 'sec-posts';
      tocItems.push({ id, label: 'เนื้อหาทั้งหมด', count: regularPosts.length });
      sectionBlocks.push(`
        <section id="${id}" class="board-section">
          <h2 class="section-title"><span>เนื้อหาทั้งหมด</span><span class="section-count">${regularPosts.length}</span></h2>
          <div class="cards-stack">${regularPosts.map((p) => renderPostCardHtml(p, options)).join('')}</div>
        </section>
      `);
    }
  }

  if (options.includeTimelineNotes && timelinePosts.length > 0) {
    const id = 'sec-timeline';
    tocItems.push({ id, label: 'ป้ายขั้นตอน / Roadmap', count: timelinePosts.length });
    const knownIds = new Set(milestones.map((m) => m.id));
    const msHtml: string[] = [];

    milestones.forEach((ms) => {
      const items = timelinePosts.filter((p) => p.milestoneId === ms.id);
      const statusBadge = ms.status
        ? `<span class="status-pill status-${escapeHtml(ms.status)}">${escapeHtml(
            MILESTONE_STATUS_LABELS[ms.status]
          )}</span>`
        : '';
      const dateStr = ms.date ? `<span class="ms-date">${escapeHtml(formatThaiDateKey(ms.date))}</span>` : '';
      msHtml.push(`
        <div class="milestone-group">
          <div class="milestone-head">
            <h3 class="milestone-title">${escapeHtml(ms.title)}</h3>
            <div class="milestone-badges">${statusBadge}${dateStr}</div>
          </div>
          ${ms.description?.trim() ? `<p class="milestone-desc">${escapeHtml(ms.description.trim())}</p>` : ''}
          <div class="cards-stack">
            ${
              items.length > 0
                ? items.map((p) => renderPostCardHtml(p, options)).join('')
                : '<p class="empty-note">ไม่มีโน้ตในขั้นตอนนี้</p>'
            }
          </div>
        </div>
      `);
    });

    const orphans = timelinePosts.filter((p) => !p.milestoneId || !knownIds.has(p.milestoneId));
    if (orphans.length > 0) {
      msHtml.push(`
        <div class="milestone-group">
          <div class="milestone-head"><h3 class="milestone-title">โน้ตขั้นตอนอื่นๆ</h3></div>
          <div class="cards-stack">${orphans.map((p) => renderPostCardHtml(p, options)).join('')}</div>
        </div>
      `);
    }

    sectionBlocks.push(`
      <section id="${id}" class="board-section">
        <h2 class="section-title"><span>ป้ายขั้นตอน / Roadmap</span><span class="section-count">${timelinePosts.length}</span></h2>
        ${msHtml.join('')}
      </section>
    `);
  }

  if (options.includeCalendarNotes && calendarPosts.length > 0) {
    const id = 'sec-calendar';
    tocItems.push({ id, label: 'โน้ตปฏิทิน', count: calendarPosts.length });
    sectionBlocks.push(`
      <section id="${id}" class="board-section">
        <h2 class="section-title"><span>โน้ตปฏิทิน</span><span class="section-count">${calendarPosts.length}</span></h2>
        <div class="cards-stack">${calendarPosts.map((p) => renderPostCardHtml(p, options)).join('')}</div>
      </section>
    `);
  }

  const totalExported =
    (options.includeRegularPosts ? regularPosts.length : 0) +
    (options.includeTimelineNotes ? timelinePosts.length : 0) +
    (options.includeCalendarNotes ? calendarPosts.length : 0);

  const tagsHtml =
    options.includeMetadata && board.tags && board.tags.length > 0
      ? `<div class="tag-row">${board.tags
          .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
          .join('')}</div>`
      : '';

  const tocHtml =
    options.includeToc && tocItems.length > 1
      ? `
      <nav class="toc-box">
        <div class="toc-title">สารบัญหัวข้อ</div>
        <ol class="toc-list">
          ${tocItems
            .map(
              (item) =>
                `<li><span class="toc-label">${escapeHtml(item.label)}</span><span class="toc-dots"></span><span class="toc-count">${item.count} รายการ</span></li>`
            )
            .join('')}
        </ol>
      </nav>
    `
      : '';

  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(board.title)} — สรุปเนื้อหา TackiPad</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 14mm 16mm 14mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #18181b;
      font-family: 'IBM Plex Sans Thai', system-ui, -apple-system, sans-serif;
      font-size: 13px;
      line-height: 1.65;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-header {
      border-bottom: 2px solid #18181b;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10.5px;
      color: #71717a;
      margin-bottom: 6px;
      letter-spacing: 0.02em;
    }
    .brand-name {
      font-weight: 700;
      color: #18181b;
    }
    h1.doc-title {
      margin: 0;
      font-size: 22px;
      line-height: 1.3;
      font-weight: 700;
      color: #09090b;
    }
    .doc-desc {
      margin: 6px 0 0;
      font-size: 12.5px;
      color: #52525b;
      white-space: pre-line;
    }
    .doc-stats {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 11px;
      color: #52525b;
    }
    .tag-row {
      margin-top: 8px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag-chip {
      font-size: 10.5px;
      padding: 1px 8px;
      border-radius: 999px;
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      color: #3f3f46;
    }
    .toc-box {
      background: #fafafa;
      border: 1px solid #e4e4e7;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 20px;
      break-inside: avoid;
    }
    .toc-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #52525b;
      margin-bottom: 6px;
    }
    .toc-list {
      margin: 0;
      padding-left: 18px;
      font-size: 12px;
    }
    .toc-list li {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin: 3px 0;
    }
    .toc-dots {
      flex: 1;
      border-bottom: 1px dotted #d4d4d8;
      margin: 0 4px;
    }
    .toc-count {
      font-size: 11px;
      color: #71717a;
      white-space: nowrap;
    }
    .board-section {
      margin-bottom: 22px;
    }
    .section-title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 15px;
      font-weight: 700;
      color: #09090b;
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      padding: 6px 12px;
      margin: 0 0 10px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-count {
      font-size: 11px;
      font-weight: 600;
      color: #52525b;
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 999px;
      padding: 0 8px;
      line-height: 1.6;
    }
    .cards-stack {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .post-card {
      border: 1px solid #e4e4e7;
      border-left: 3.5px solid #3f3f46;
      border-radius: 8px;
      padding: 10px 13px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .post-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 4px 12px;
      margin-bottom: 4px;
    }
    .post-title {
      margin: 0;
      font-size: 13.5px;
      font-weight: 700;
      color: #09090b;
    }
    .post-meta {
      font-size: 10.5px;
      color: #71717a;
    }
    .post-body {
      font-size: 12.5px;
      color: #27272a;
      word-break: break-word;
    }
    .post-body p, .post-body div { margin: 3px 0; }
    .post-body h4 { margin: 7px 0 3px; font-size: 13.5px; font-weight: 700; color: #09090b; }
    .post-body h5 { margin: 6px 0 2px; font-size: 12.5px; font-weight: 600; color: #18181b; }
    .post-body ul, .post-body ol { margin: 4px 0 4px 18px; padding: 0; }
    .post-body li { margin: 2px 0; }
    .post-body a, .attach-chip a, .link-chip a {
      color: #2563eb;
      text-decoration: underline;
      word-break: break-all;
    }
    .code-wrap {
      margin-top: 7px;
      border: 1px solid #e4e4e7;
      border-radius: 6px;
      overflow: hidden;
      background: #f8fafc;
    }
    .code-lang {
      font-family: 'JetBrains Mono', monospace;
      font-size: 9.5px;
      text-transform: uppercase;
      color: #52525b;
      background: #f1f5f9;
      padding: 2px 9px;
      border-bottom: 1px solid #e2e8f0;
    }
    pre {
      margin: 0;
      padding: 8px 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
      color: #0f172a;
    }
    .media-figure {
      margin: 8px 0 2px;
      text-align: left;
    }
    .media-figure img {
      max-width: 100%;
      max-height: 260px;
      width: auto;
      height: auto;
      border-radius: 6px;
      border: 1px solid #e4e4e7;
      display: block;
    }
    .media-figure figcaption {
      font-size: 10px;
      color: #71717a;
      margin-top: 3px;
    }
    .attach-chip, .link-chip {
      margin-top: 6px;
      font-size: 11px;
      color: #3f3f46;
      background: #f4f4f5;
      border-radius: 5px;
      padding: 3px 8px;
      display: inline-block;
      max-width: 100%;
      word-break: break-all;
    }
    .milestone-group {
      margin-bottom: 14px;
    }
    .milestone-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      margin: 8px 0 6px;
      padding-bottom: 3px;
      border-bottom: 1px solid #e4e4e7;
      break-after: avoid;
    }
    .milestone-title {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      color: #18181b;
    }
    .milestone-badges {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 10.5px;
    }
    .status-pill {
      padding: 1px 7px;
      border-radius: 999px;
      font-weight: 600;
      border: 1px solid #d4d4d8;
      background: #f4f4f5;
      color: #3f3f46;
    }
    .status-done { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
    .status-active { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
    .ms-date { color: #71717a; }
    .milestone-desc { margin: 0 0 6px; font-size: 11.5px; color: #52525b; }
    .empty-note { margin: 4px 0; font-size: 11.5px; color: #a1a1aa; font-style: italic; }
    .doc-footer {
      margin-top: 24px;
      padding-top: 8px;
      border-top: 1px solid #e4e4e7;
      font-size: 10px;
      color: #a1a1aa;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div class="brand-row">
      <span class="brand-name">TackiPad · สรุปเนื้อหากระดาน</span>
      <span>พิมพ์เมื่อ ${escapeHtml(formatThaiDate(Date.now()))}</span>
    </div>
    <h1 class="doc-title">${escapeHtml(board.title)}</h1>
    ${board.description?.trim() ? `<p class="doc-desc">${escapeHtml(board.description.trim())}</p>` : ''}
    ${
      options.includeMetadata
        ? `<div class="doc-stats">
            ${board.ownerName ? `<span>เจ้าของกระดาน: <strong>${escapeHtml(board.ownerName)}</strong></span>` : ''}
            <span>รวมเนื้อหา <strong>${totalExported}</strong> รายการ</span>
            ${columns.length > 0 && options.includeRegularPosts ? `<span>${columns.length} คอลัมน์</span>` : ''}
          </div>`
        : ''
    }
    ${tagsHtml}
  </header>

  ${tocHtml}

  ${
    sectionBlocks.length > 0
      ? sectionBlocks.join('')
      : '<p class="empty-note">ยังไม่มีเนื้อหาในหมวดที่เลือกสำหรับพิมพ์</p>'
  }

  <footer class="doc-footer">
    <span>${escapeHtml(board.title)}</span>
    <span>สร้างเอกสารโดย TackiPad</span>
  </footer>
</body>
</html>`;
}

export async function printBoardAsPdf(
  board: Board,
  posts: Post[],
  options: BoardExportOptions = DEFAULT_EXPORT_OPTIONS
): Promise<void> {
  const html = buildPrintableHtml(board, posts, options);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    cleanup();
    throw new Error('เบราว์เซอร์ไม่สามารถเปิดหน้าต่างพิมพ์ได้');
  }

  doc.open();
  doc.write(html);
  doc.close();

  // Wait briefly for fonts & embedded images so A4 PDF renders crisp typography and media
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timeout = window.setTimeout(finish, 1800);

    const waitImagesAndFonts = async () => {
      try {
        if (doc.fonts?.ready) {
          await doc.fonts.ready;
        }
      } catch {
        // Ignore font readiness issues
      }
      const imgs = Array.from(doc.images);
      if (imgs.length > 0) {
        await Promise.all(
          imgs.map(
            (img) =>
              img.complete
                ? Promise.resolve()
                : new Promise<void>((r) => {
                    img.addEventListener('load', () => r(), { once: true });
                    img.addEventListener('error', () => r(), { once: true });
                  })
          )
        );
      }
      window.clearTimeout(timeout);
      finish();
    };

    if (doc.readyState === 'complete') {
      void waitImagesAndFonts();
    } else {
      win.addEventListener('load', () => void waitImagesAndFonts(), { once: true });
    }
  });

  win.addEventListener('afterprint', cleanup, { once: true });
  // Fallback cleanup if browser doesn't fire afterprint on hidden iframe
  window.setTimeout(cleanup, 90_000);

  win.focus();
  win.print();
}
