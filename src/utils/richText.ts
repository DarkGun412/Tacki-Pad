/**
 * Safe rich-text utilities for TackiPad post formatting:
 * Supports H1, H2, Aa (normal / inline mixed sizes), Bold, Italic, Underline,
 * Dash bullet lists (<ul>), and Numbered lists (<ol>).
 */

const ALLOWED_TAGS = new Set([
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
]);

const URL_SPLIT_REGEX = /(https?:\/\/[^\s<]+)/gi;
const URL_EXACT_REGEX = /^https?:\/\/[^\s<]+$/i;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BLOCK_CHILD_SELECTOR = 'p, div, h1, h2, h3, h4, ul, ol';

function isEmptyBlockElement(el: HTMLElement): boolean {
  const text = (el.textContent || '').replace(/[\u200B\u00A0]/g, '').trim();
  return text.length === 0 && !el.querySelector('ul, ol');
}

function getIndentAttr(el: HTMLElement): number {
  const n = Number(el.getAttribute('data-indent'));
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : 0;
}

/**
 * Deep-walks a container in document order and keeps <ol> numbering continuous across
 * nested/sibling <ul> sub-lists, indented <p> sub-blocks, wrapper <div>s, and empty spacer lines.
 * Resets cleanly back to 1. on any non-empty heading (<h1>/<h2>) or unindented normal paragraph.
 * Sets BOTH `ol.start` + `ol[start]` AND `firstLi[value]` so Chromium/Blink repaints markers immediately.
 */
export function syncContinuousOrderedLists(
  container: HTMLElement,
  respectManualAttr = false
): void {
  let runningNext: number | null = null;

  const walk = (parent: HTMLElement) => {
    Array.from(parent.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = (node.textContent || '').replace(/[\u200B\u00A0]/g, '').trim();
        if (text.length > 0) {
          runningNext = null;
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'br') return;

      // Recurse into wrapper <div>/<p> elements that hold child blocks (Chrome contentEditable quirk)
      if ((tag === 'div' || tag === 'p') && el.querySelector(BLOCK_CHILD_SELECTOR)) {
        walk(el);
        return;
      }

      if (tag === 'ol') {
        const directLis = Array.from(el.children).filter(
          (c) => c.tagName.toLowerCase() === 'li'
        ) as HTMLElement[];
        if (directLis.length === 0) return;

        const isManual = respectManualAttr && el.getAttribute('data-manual-start') === '1';
        let targetStart = 1;

        if (runningNext !== null && !isManual) {
          targetStart = runningNext;
          if (targetStart > 1) {
            el.setAttribute('start', String(targetStart));
            if (respectManualAttr) el.setAttribute('data-auto-start', '1');
          } else {
            el.removeAttribute('start');
            el.removeAttribute('data-auto-start');
          }
        } else {
          if (respectManualAttr && el.getAttribute('data-auto-start') === '1' && runningNext === null) {
            el.removeAttribute('start');
            el.removeAttribute('data-auto-start');
          }
          const rawStart = Number(el.getAttribute('start'));
          targetStart =
            Number.isInteger(rawStart) && rawStart >= 1 && rawStart <= 999 ? rawStart : 1;
        }

        // Sync both DOM property `ol.start` and first `<li>` value for instant Blink/WebKit marker repaint
        try {
          (el as HTMLOListElement).start = targetStart;
        } catch {
          // Ignore on detached synthetic docs
        }
        directLis.forEach((li, idx) => {
          if (idx === 0 && targetStart > 1) {
            li.setAttribute('value', String(targetStart));
            try {
              (li as HTMLLIElement).value = targetStart;
            } catch {
              // Ignore on detached synthetic docs
            }
          } else {
            li.removeAttribute('value');
          }
        });

        runningNext = targetStart + directLis.length;
        return;
      }

      if (tag === 'ul') {
        // Sub-bullet list between numbered steps keeps the outer numbering alive
        return;
      }

      if (tag === 'p' || tag === 'div') {
        // Ignore empty spacer lines (<p><br></p>, <p></p>) or indented sub-paragraphs
        if (isEmptyBlockElement(el) || getIndentAttr(el) > 0) {
          return;
        }
        // Non-empty unindented paragraph starts a new section
        runningNext = null;
        return;
      }

      if (tag === 'h1' || tag === 'h2') {
        if (!isEmptyBlockElement(el)) {
          runningNext = null;
        }
      }
    });
  };

  walk(container);
}

function sanitizeNode(node: Node, outDoc: Document, linkifyUrls: boolean): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    if (!linkifyUrls || !URL_SPLIT_REGEX.test(text)) {
      return outDoc.createTextNode(text);
    }
    URL_SPLIT_REGEX.lastIndex = 0;
    const frag = outDoc.createDocumentFragment();
    const parts = text.split(URL_SPLIT_REGEX);
    for (const part of parts) {
      if (!part) continue;
      if (URL_EXACT_REGEX.test(part)) {
        const a = outDoc.createElement('a');
        a.setAttribute('href', part);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.textContent = part;
        frag.appendChild(a);
      } else {
        frag.appendChild(outDoc.createTextNode(part));
      }
    }
    return frag;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  let tag = el.tagName.toLowerCase();

  // Strip dangerous container elements completely (including inner text)
  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
    return null;
  }

  // Normalize legacy headings & semantic tags
  if (tag === 'h3' || tag === 'h4') tag = 'h2';
  if (tag === 'strong') tag = 'b';
  if (tag === 'em') tag = 'i';

  if (!ALLOWED_TAGS.has(tag)) {
    // Unwrap disallowed tags while preserving their sanitized children
    const frag = outDoc.createDocumentFragment();
    el.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, outDoc, linkifyUrls);
      if (cleanChild) frag.appendChild(cleanChild);
    });
    return frag;
  }

  // Drop empty/attribute-less spans by unwrapping them
  if (tag === 'span') {
    const size = el.getAttribute('data-size');
    const cleanSize = size === 'h1' || size === 'h2' || size === 'aa' ? size : null;
    if (!cleanSize) {
      const frag = outDoc.createDocumentFragment();
      el.childNodes.forEach((child) => {
        const cleanChild = sanitizeNode(child, outDoc, linkifyUrls);
        if (cleanChild) frag.appendChild(cleanChild);
      });
      return frag;
    }
    const cleanSpan = outDoc.createElement('span');
    cleanSpan.setAttribute('data-size', cleanSize);
    el.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, outDoc, linkifyUrls);
      if (cleanChild) cleanSpan.appendChild(cleanChild);
    });
    return cleanSpan;
  }

  if (tag === 'br') {
    return outDoc.createElement('br');
  }

  // Unwrap wrapper <div>/<p> elements that contain block children so Chrome's nested blocks never create empty <p></p> splits
  if ((tag === 'div' || tag === 'p') && el.querySelector(BLOCK_CHILD_SELECTOR)) {
    const frag = outDoc.createDocumentFragment();
    el.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child, outDoc, linkifyUrls);
      if (cleanChild) frag.appendChild(cleanChild);
    });
    return frag;
  }

  const cleanEl = outDoc.createElement(tag === 'div' ? 'p' : tag);
  if (tag === 'ol') {
    const rawStart = Number(el.getAttribute('start'));
    if (Number.isInteger(rawStart) && rawStart >= 2 && rawStart <= 999) {
      cleanEl.setAttribute('start', String(rawStart));
    }
  }
  if (tag === 'p' || tag === 'div' || tag === 'h1' || tag === 'h2' || tag === 'li') {
    const rawIndent = Number(el.getAttribute('data-indent'));
    if (Number.isInteger(rawIndent) && rawIndent >= 1 && rawIndent <= 6) {
      cleanEl.setAttribute('data-indent', String(rawIndent));
    }
  }
  el.childNodes.forEach((child) => {
    const cleanChild = sanitizeNode(child, outDoc, linkifyUrls);
    if (cleanChild) cleanEl.appendChild(cleanChild);
  });

  // Drop truly empty zero-child <p></p> artifacts left by browser list splitting (keep <p><br></p> blank lines)
  if (cleanEl.tagName.toLowerCase() === 'p' && cleanEl.childNodes.length === 0) {
    return null;
  }

  return cleanEl;
}

/**
 * Sanitizes rich HTML strictly to TackiPad's safe formatting tag allowlist.
 */
export function sanitizeRichHtml(dirtyHtml: string, options?: { linkifyUrls?: boolean }): string {
  if (!dirtyHtml || !dirtyHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(dirtyHtml);
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${dirtyHtml}</div>`, 'text/html');
  const root = parsed.body.firstElementChild;
  if (!root) return '';

  const outDoc = document.implementation.createHTMLDocument('');
  const outRoot = outDoc.createElement('div');
  root.childNodes.forEach((child) => {
    const clean = sanitizeNode(child, outDoc, Boolean(options?.linkifyUrls));
    if (clean) outRoot.appendChild(clean);
  });

  syncContinuousOrderedLists(outRoot, false);

  // Return empty string if there is no visible text content at all
  const plainCheck = (outRoot.textContent || '').replace(/\u200B/g, '').trim();
  if (!plainCheck) return '';

  return outRoot.innerHTML;
}

/**
 * Checks whether HTML actually contains rich formatting tags beyond plain paragraphs/line breaks.
 */
export function hasRichFormatting(html: string): boolean {
  if (!html) return false;
  return /<(?:h1|h2|b|strong|i|em|u|ul|ol|li|span)\b|data-indent=/i.test(html);
}

/**
 * Converts plain text (legacy posts) into clean editable HTML paragraphs.
 */
export function plainTextToRichHtml(text: string): string {
  if (!text) return '';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return lines
    .map((line) => (line.length > 0 ? `<p>${escapeHtml(line)}</p>` : '<p><br></p>'))
    .join('');
}

function collectPlainText(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.push((node.textContent || '').replace(/\u200B/g, ''));
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    out.push('\n');
    return;
  }

  if (tag === 'ul' || tag === 'ol') {
    if (out.length > 0 && !out[out.length - 1].endsWith('\n')) {
      out.push('\n');
    }
    const startAttr = tag === 'ol' ? Number(el.getAttribute('start')) : 1;
    let idx = Number.isInteger(startAttr) && startAttr >= 1 ? startAttr : 1;
    el.childNodes.forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toLowerCase() === 'li') {
        const liEl = child as HTMLElement;
        const rawIndent = Number(liEl.getAttribute('data-indent'));
        const indentSpaces =
          Number.isInteger(rawIndent) && rawIndent >= 1 && rawIndent <= 6
            ? '  '.repeat(rawIndent)
            : '';
        const prefix = tag === 'ol' ? `${indentSpaces}${idx}. ` : `${indentSpaces}– `;
        idx += 1;
        out.push(prefix);
        child.childNodes.forEach((grand) => collectPlainText(grand, out));
        if (out.length > 0 && !out[out.length - 1].endsWith('\n')) {
          out.push('\n');
        }
      } else {
        collectPlainText(child, out);
      }
    });
    return;
  }

  const isBlock = tag === 'p' || tag === 'div' || tag === 'h1' || tag === 'h2' || tag === 'li';
  if (isBlock && out.length > 0 && !out[out.length - 1].endsWith('\n')) {
    out.push('\n');
  }

  // Handle empty paragraph like <p><br></p> as single newline instead of double
  if (isBlock && el.childNodes.length === 1 && (el.firstChild as HTMLElement)?.tagName?.toLowerCase() === 'br') {
    out.push('\n');
    return;
  }

  if (isBlock && tag !== 'li') {
    const rawIndent = Number(el.getAttribute('data-indent'));
    if (Number.isInteger(rawIndent) && rawIndent >= 1 && rawIndent <= 6) {
      out.push('  '.repeat(rawIndent));
    }
  }

  el.childNodes.forEach((child) => collectPlainText(child, out));

  if (isBlock && out.length > 0 && !out[out.length - 1].endsWith('\n')) {
    out.push('\n');
  }
}

/**
 * Extracts clean human-readable plain text from rich HTML (for search, previews, chat refs & fallback).
 */
export function richHtmlToPlainText(html: string): string {
  if (!html || !html.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, '').trim();
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const root = parsed.body.firstElementChild;
  if (!root) return '';

  const parts: string[] = [];
  root.childNodes.forEach((child) => collectPlainText(child, parts));
  return parts
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}
