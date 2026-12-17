import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { IndentDecrease, IndentIncrease, List, ListOrdered } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import {
  plainTextToRichHtml,
  richHtmlToPlainText,
  sanitizeRichHtml,
  syncContinuousOrderedLists,
} from '../../utils/richText';

export type RichTextSizeMode = 'h1' | 'h2' | 'aa';

export interface RichTextToolbarState {
  size: RichTextSizeMode;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  ul: boolean;
  ol: boolean;
  indent: number;
}

export const DEFAULT_RICH_TOOLBAR_STATE: RichTextToolbarState = {
  size: 'aa',
  bold: false,
  italic: false,
  underline: false,
  ul: false,
  ol: false,
  indent: 0,
};

export interface RichTextEditorHandle {
  applySize: (target: RichTextSizeMode) => void;
  applyInline: (cmd: 'bold' | 'italic' | 'underline') => void;
  applyList: (cmd: 'insertUnorderedList' | 'insertOrderedList') => void;
  applyIndent: (delta: 1 | -1) => void;
  focus: () => void;
}

interface RichTextEditorProps {
  /** Unique key per draft so switching drafts resets the DOM cleanly without caret jumps */
  draftKey: string;
  initialContent: string;
  initialHtml?: string;
  placeholder?: string;
  minHeightClass?: string;
  tabIndex?: number;
  disabled?: boolean;
  onChange: (plainText: string, richHtml: string) => void;
  onToolbarStateChange?: (state: RichTextToolbarState) => void;
}

function findClosestTag(
  node: Node | null,
  root: HTMLElement,
  tags: string[]
): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      if (tags.includes(el.tagName.toLowerCase())) return el;
    }
    curr = curr.parentNode;
  }
  return null;
}

function findClosestSizedSpan(
  node: Node | null,
  root: HTMLElement
): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const el = curr as HTMLElement;
      const size = el.getAttribute('data-size');
      if (
        el.tagName.toLowerCase() === 'span' &&
        (size === 'h1' || size === 'h2' || size === 'aa')
      ) {
        return el;
      }
    }
    curr = curr.parentNode;
  }
  return null;
}

function unwrapElement(el: HTMLElement): void {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

const MAX_INDENT_LEVEL = 6;

function getBlockIndent(el: HTMLElement | null): number {
  if (!el) return 0;
  const n = Number(el.getAttribute('data-indent'));
  return Number.isInteger(n) && n >= 1 && n <= MAX_INDENT_LEVEL ? n : 0;
}

function setBlockIndent(el: HTMLElement, level: number): void {
  const clamped = Math.max(0, Math.min(MAX_INDENT_LEVEL, level));
  if (clamped === 0) {
    el.removeAttribute('data-indent');
  } else {
    el.setAttribute('data-indent', String(clamped));
  }
}

function isCaretAtStartOfElement(range: Range, el: HTMLElement): boolean {
  if (!range.collapsed) return false;
  const head = document.createRange();
  head.selectNodeContents(el);
  head.setEnd(range.startContainer, range.startOffset);
  return head.toString().replace(/\u200B/g, '').length === 0;
}

function isCaretAtEndOfElement(range: Range, el: HTMLElement): boolean {
  if (!range.collapsed) return false;
  const tail = document.createRange();
  tail.selectNodeContents(el);
  tail.setStart(range.endContainer, range.endOffset);
  return tail.toString().replace(/\u200B/g, '').length === 0;
}

function getFirstTextNode(el: Node): Text | null {
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === Node.TEXT_NODE && (child.textContent || '').length > 0) {
      return child as Text;
    }
    const nested = getFirstTextNode(child);
    if (nested) return nested;
  }
  return null;
}

function stripLeadingListPrefix(el: HTMLElement, mode: 'ol' | 'ul'): number | null {
  const firstText = getFirstTextNode(el);
  if (!firstText || !firstText.textContent) return null;
  if (mode === 'ol') {
    const match = /^\s*(\d+)\.\s+/.exec(firstText.textContent);
    if (!match) return null;
    const num = Number(match[1]);
    firstText.textContent = firstText.textContent.slice(match[0].length);
    return Number.isInteger(num) && num >= 1 && num <= 999 ? num : null;
  }
  const match = /^\s*[-–•*]\s+/.exec(firstText.textContent);
  if (!match) return null;
  firstText.textContent = firstText.textContent.slice(match[0].length);
  return null;
}

export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  (
    {
      draftKey,
      initialContent,
      initialHtml,
      placeholder = 'เขียนอะไรเจ๋งๆ สักหน่อย...',
      minHeightClass = 'min-h-[116px]',
      tabIndex = 0,
      disabled = false,
      onChange,
      onToolbarStateChange,
    },
    ref
  ) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const isComposingRef = useRef(false);
    const lastDraftKeyRef = useRef<string | null>(null);
    const savedRangeRef = useRef<Range | null>(null);
    const toolbarRef = useRef<RichTextToolbarState>(DEFAULT_RICH_TOOLBAR_STATE);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const onToolbarRef = useRef(onToolbarStateChange);
    onToolbarRef.current = onToolbarStateChange;

    const [isEmpty, setIsEmpty] = useState(() => !initialContent.trim());

    const pushToolbarState = useCallback((next: RichTextToolbarState) => {
      const prev = toolbarRef.current;
      if (
        prev.size === next.size &&
        prev.bold === next.bold &&
        prev.italic === next.italic &&
        prev.underline === next.underline &&
        prev.ul === next.ul &&
        prev.ol === next.ol &&
        prev.indent === next.indent
      ) {
        return;
      }
      toolbarRef.current = next;
      onToolbarRef.current?.(next);
    }, []);

    // Initialize / re-sync DOM ONLY when switching drafts
    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      if (lastDraftKeyRef.current === draftKey) return;
      lastDraftKeyRef.current = draftKey;
      savedRangeRef.current = null;

      const seedHtml = initialHtml?.trim()
        ? sanitizeRichHtml(initialHtml)
        : initialContent
        ? plainTextToRichHtml(initialContent)
        : '';
      el.innerHTML = seedHtml;
      syncContinuousOrderedLists(el, true);
      const hasList = Boolean(el.querySelector('ul, ol'));
      const hasIndent = Boolean(el.querySelector('[data-indent]'));
      setIsEmpty(!richHtmlToPlainText(seedHtml).trim() && !hasList && !hasIndent);
      pushToolbarState(DEFAULT_RICH_TOOLBAR_STATE);
    }, [draftKey, initialContent, initialHtml, pushToolbarState]);

    const emitChange = useCallback(() => {
      const el = editorRef.current;
      if (!el) return;
      syncContinuousOrderedLists(el, true);
      const rawHtml = el.innerHTML;
      const cleanHtml = sanitizeRichHtml(rawHtml);
      const plain = richHtmlToPlainText(cleanHtml);
      const hasList = Boolean(el.querySelector('ul, ol'));
      const hasIndent = Boolean(el.querySelector('[data-indent]'));
      setIsEmpty(!plain.trim() && !hasList && !hasIndent);
      onChangeRef.current(plain, cleanHtml);
    }, []);

    const syncToolbarState = useCallback(() => {
      const root = editorRef.current;
      if (!root) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const anchor = sel.anchorNode;
      if (!anchor || !root.contains(anchor)) return;

      // Remember latest valid range inside editor so toolbar clicks always act at exact caret/selection
      try {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      } catch {
        // Ignore transient selection errors
      }

      let size: RichTextSizeMode = 'aa';
      const sizedSpan = findClosestSizedSpan(anchor, root);
      if (sizedSpan) {
        const attr = sizedSpan.getAttribute('data-size');
        size = attr === 'h1' ? 'h1' : attr === 'h2' ? 'h2' : 'aa';
      } else {
        const heading = findClosestTag(anchor, root, ['h1', 'h2']);
        if (heading) {
          size = heading.tagName.toLowerCase() === 'h1' ? 'h1' : 'h2';
        }
      }

      let bold = false;
      let italic = false;
      let underline = false;
      let ul = false;
      let ol = false;
      try {
        bold = document.queryCommandState('bold');
        italic = document.queryCommandState('italic');
        underline = document.queryCommandState('underline');
        ul = document.queryCommandState('insertUnorderedList');
        ol = document.queryCommandState('insertOrderedList');
      } catch {
        // Ignore queryCommandState errors on detached ranges
      }

      // Double-check list ancestry directly in case commandState lags on empty <li>
      if (!ul && !ol) {
        const listEl = findClosestTag(anchor, root, ['ul', 'ol']);
        if (listEl) {
          if (listEl.tagName.toLowerCase() === 'ul') ul = true;
          else ol = true;
        }
      }

      const activeBlock = findClosestTag(anchor, root, ['li', 'p', 'div', 'h1', 'h2']);
      const indent = getBlockIndent(activeBlock);

      pushToolbarState({ size, bold, italic, underline, ul, ol, indent });
    }, [pushToolbarState]);

    useEffect(() => {
      const onSelectionChange = () => syncToolbarState();
      document.addEventListener('selectionchange', onSelectionChange);
      return () => document.removeEventListener('selectionchange', onSelectionChange);
    }, [syncToolbarState]);

    const ensureEditorSelection = useCallback((): Selection | null => {
      const root = editorRef.current;
      if (!root || disabled) return null;
      root.focus({ preventScroll: true });
      try {
        document.execCommand('defaultParagraphSeparator', false, 'p');
      } catch {
        // Optional command
      }
      const sel = window.getSelection();
      if (!sel) return null;

      if (sel.rangeCount === 0 || !root.contains(sel.anchorNode)) {
        const saved = savedRangeRef.current;
        if (
          saved &&
          root.contains(saved.startContainer) &&
          root.contains(saved.endContainer)
        ) {
          sel.removeAllRanges();
          sel.addRange(saved.cloneRange());
        } else {
          const range = document.createRange();
          range.selectNodeContents(root);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      return sel;
    }, [disabled]);

    const applyInlineCommand = useCallback(
      (cmd: 'bold' | 'italic' | 'underline') => {
        if (!ensureEditorSelection()) return;
        document.execCommand(cmd, false);
        emitChange();
        syncToolbarState();
      },
      [ensureEditorSelection, emitChange, syncToolbarState]
    );

    const applyListCommand = useCallback(
      (cmd: 'insertUnorderedList' | 'insertOrderedList') => {
        const root = editorRef.current;
        const sel = ensureEditorSelection();
        if (!root || !sel) return;

        let extractedManualStart: number | null = null;
        let preservedIndent = 0;

        // If editor is empty, seed a paragraph so the list wraps cleanly and hides placeholder immediately
        if (!root.innerHTML.trim()) {
          root.innerHTML = '<p><br></p>';
          const range = document.createRange();
          range.setStart(root.firstChild!, 0);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        } else if (sel.rangeCount > 0) {
          // Normalize heading to <p> before toggling list so browsers never produce invalid <h1><ol>
          const heading = findClosestTag(sel.anchorNode, root, ['h1', 'h2']);
          const inList = findClosestTag(sel.anchorNode, root, ['ul', 'ol']);
          const activeBlock = findClosestTag(sel.anchorNode, root, ['li', 'p', 'div', 'h1', 'h2']);
          const switchingDifferentList =
            Boolean(inList) &&
            ((cmd === 'insertOrderedList' && inList!.tagName.toLowerCase() === 'ul') ||
              (cmd === 'insertUnorderedList' && inList!.tagName.toLowerCase() === 'ol'));

          if (activeBlock && (!inList || switchingDifferentList)) {
            if (!inList) {
              preservedIndent = getBlockIndent(activeBlock);
            }
            const hadPrefix = stripLeadingListPrefix(
              activeBlock,
              cmd === 'insertOrderedList' ? 'ol' : 'ul'
            );
            extractedManualStart = hadPrefix;
            if (hadPrefix !== null) {
              // Ensure selection remains anchored cleanly inside activeBlock after stripping "4. "
              const r = document.createRange();
              r.selectNodeContents(activeBlock);
              r.collapse(false);
              sel.removeAllRanges();
              sel.addRange(r);
            }
          }
          if (heading && !inList) {
            document.execCommand('formatBlock', false, '<p>');
          }
        }

        document.execCommand(cmd, false);

        // Apply extracted manual start number (e.g. clicking 1. on "4. คลิก Finish...") & preserved indent
        const afterSel = window.getSelection();
        if (afterSel && afterSel.rangeCount > 0) {
          if (preservedIndent > 0) {
            const newLi = findClosestTag(afterSel.anchorNode, root, ['li']);
            if (newLi) setBlockIndent(newLi, preservedIndent);
          }
          if (cmd === 'insertOrderedList' && extractedManualStart && extractedManualStart >= 2) {
            const newOl = findClosestTag(afterSel.anchorNode, root, ['ol']);
            if (newOl) {
              newOl.setAttribute('start', String(extractedManualStart));
              newOl.setAttribute('data-manual-start', '1');
              newOl.removeAttribute('data-auto-start');
            }
          }
        }

        emitChange();
        syncToolbarState();
      },
      [ensureEditorSelection, emitChange, syncToolbarState]
    );

    const applySizeMode = useCallback(
      (requested: RichTextSizeMode) => {
        const root = editorRef.current;
        const sel = ensureEditorSelection();
        if (!root || !sel || sel.rangeCount === 0) return;

        // Clicking an active H1 or H2 toggles cleanly back to normal Aa
        const target: RichTextSizeMode =
          requested !== 'aa' && toolbarRef.current.size === requested ? 'aa' : requested;

        const range = sel.getRangeAt(0);
        const currentBlock = findClosestTag(range.commonAncestorContainer, root, [
          'p',
          'div',
          'h1',
          'h2',
          'li',
        ]);

        const isInsideListItem = currentBlock?.tagName.toLowerCase() === 'li';
        const isInsideHeading = Boolean(
          findClosestTag(range.commonAncestorContainer, root, ['h1', 'h2'])
        );
        const selectedText = range.toString();
        const containerText = (currentBlock || root).textContent || '';
        const isPartialInlineSelection =
          !range.collapsed &&
          selectedText.trim().length > 0 &&
          !selectedText.includes('\n') &&
          selectedText.trim().length < containerText.trim().length;

        // Case 1: User highlighted part of a line (supports mixed sizes inside a single line or list item)
        if (isPartialInlineSelection || (isInsideListItem && !range.collapsed)) {
          const frag = range.extractContents();
          frag
            .querySelectorAll('span[data-size]')
            .forEach((s) => unwrapElement(s as HTMLElement));

          if (target === 'aa' && !isInsideHeading) {
            const existingSpan = findClosestSizedSpan(range.commonAncestorContainer, root);
            if (existingSpan && existingSpan.textContent?.trim() === '') {
              unwrapElement(existingSpan);
            }
            const firstNode = frag.firstChild;
            const lastNode = frag.lastChild;
            range.insertNode(frag);
            if (firstNode && lastNode) {
              const nextRange = document.createRange();
              nextRange.setStartBefore(firstNode);
              nextRange.setEndAfter(lastNode);
              sel.removeAllRanges();
              sel.addRange(nextRange);
            }
          } else {
            const span = document.createElement('span');
            span.setAttribute('data-size', target);
            span.appendChild(frag);
            range.insertNode(span);

            const nextRange = document.createRange();
            nextRange.selectNodeContents(span);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }

          emitChange();
          syncToolbarState();
          return;
        }

        // Case 2: Whole list item size toggle when caret is inside <li>
        if (isInsideListItem && currentBlock) {
          currentBlock
            .querySelectorAll('span[data-size]')
            .forEach((s) => unwrapElement(s as HTMLElement));
          if (target !== 'aa') {
            const span = document.createElement('span');
            span.setAttribute('data-size', target);
            while (currentBlock.firstChild) {
              span.appendChild(currentBlock.firstChild);
            }
            currentBlock.appendChild(span);
            const nextRange = document.createRange();
            nextRange.selectNodeContents(span);
            nextRange.collapse(false);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
          emitChange();
          syncToolbarState();
          return;
        }

        // Case 3: Empty editor — create target block directly and place caret inside
        if (!root.textContent?.replace(/\u200B/g, '').trim() && !root.querySelector('ul, ol')) {
          const tag = target === 'aa' ? 'p' : target;
          root.innerHTML = `<${tag}><br></${tag}>`;
          const block = root.firstElementChild;
          if (block) {
            const nextRange = document.createRange();
            nextRange.setStart(block, 0);
            nextRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
          emitChange();
          syncToolbarState();
          return;
        }

        // Case 4: Standard block switch (H1 / H2 / Aa)
        const blockTag = target === 'aa' ? 'p' : target;
        document.execCommand('formatBlock', false, `<${blockTag}>`);

        const updatedSel = window.getSelection();
        if (updatedSel && updatedSel.rangeCount > 0) {
          const updatedBlock = findClosestTag(updatedSel.anchorNode, root, [
            'p',
            'div',
            'h1',
            'h2',
          ]);
          if (updatedBlock) {
            updatedBlock
              .querySelectorAll('span[data-size]')
              .forEach((s) => unwrapElement(s as HTMLElement));
          }
        }

        emitChange();
        syncToolbarState();
      },
      [ensureEditorSelection, emitChange, syncToolbarState]
    );

    const applyIndent = useCallback(
      (delta: 1 | -1) => {
        const root = editorRef.current;
        const sel = ensureEditorSelection();
        if (!root || !sel || sel.rangeCount === 0) return;

        // If editor is completely empty and user presses Tab / Indent, seed an indented paragraph
        if (!root.innerHTML.trim()) {
          if (delta < 0) return;
          root.innerHTML = '<p data-indent="1"><br></p>';
          const first = root.firstElementChild;
          if (first) {
            const nextRange = document.createRange();
            nextRange.setStart(first, 0);
            nextRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextRange);
          }
          emitChange();
          syncToolbarState();
          return;
        }

        const range = sel.getRangeAt(0);
        const blockSelector = 'li, p, div, h1, h2';

        // Collect all leaf block elements touched by selection (supports multi-line Tab / Shift+Tab!)
        const targetBlocks: HTMLElement[] = [];
        if (range.collapsed) {
          const single = findClosestTag(range.startContainer, root, [
            'li',
            'p',
            'div',
            'h1',
            'h2',
          ]);
          if (single) targetBlocks.push(single);
        } else {
          const allBlocks = Array.from(root.querySelectorAll<HTMLElement>(blockSelector));
          allBlocks.forEach((b) => {
            if (b.querySelector(blockSelector)) return;
            if (range.intersectsNode(b)) {
              targetBlocks.push(b);
            }
          });
          if (targetBlocks.length === 0) {
            const single = findClosestTag(range.commonAncestorContainer, root, [
              'li',
              'p',
              'div',
              'h1',
              'h2',
            ]);
            if (single) targetBlocks.push(single);
          }
        }

        // If user typed raw inline text directly in root (no <p> wrapper yet), wrap that line in <p>
        if (targetBlocks.length === 0) {
          const startNode = range.startContainer;
          const startOffset = range.startOffset;
          const endNode = range.endContainer;
          const endOffset = range.endOffset;

          // Walk top-level child of root containing startNode
          let topChild: Node | null = startNode;
          while (topChild && topChild.parentNode !== root) {
            topChild = topChild.parentNode;
          }
          if (topChild && topChild.parentNode === root) {
            const isTopBlock = (n: Node) =>
              n.nodeType === Node.ELEMENT_NODE &&
              ['p', 'div', 'h1', 'h2', 'ul', 'ol', 'br'].includes(
                (n as HTMLElement).tagName.toLowerCase()
              );

            // Expand left/right across contiguous inline nodes on the same line
            let firstInline: Node = topChild;
            while (firstInline.previousSibling && !isTopBlock(firstInline.previousSibling)) {
              firstInline = firstInline.previousSibling;
            }
            let lastInline: Node = topChild;
            while (lastInline.nextSibling && !isTopBlock(lastInline.nextSibling)) {
              lastInline = lastInline.nextSibling;
            }

            const p = document.createElement('p');
            root.insertBefore(p, firstInline);
            let curr: Node | null = firstInline;
            while (curr) {
              const next: Node | null = curr === lastInline ? null : curr.nextSibling;
              p.appendChild(curr);
              curr = next;
            }
            targetBlocks.push(p);

            // Restore exact caret/selection inside the newly wrapped <p>
            try {
              const restored = document.createRange();
              restored.setStart(startNode, startOffset);
              restored.setEnd(endNode, endOffset);
              sel.removeAllRanges();
              sel.addRange(restored);
            } catch {
              // Ignore if range boundaries changed
            }
          }
        }

        targetBlocks.forEach((block) => {
          const current = getBlockIndent(block);
          setBlockIndent(block, current + delta);
        });

        emitChange();
        syncToolbarState();
      },
      [ensureEditorSelection, emitChange, syncToolbarState]
    );

    useImperativeHandle(
      ref,
      () => ({
        applySize: applySizeMode,
        applyInline: applyInlineCommand,
        applyList: applyListCommand,
        applyIndent,
        focus: () => {
          editorRef.current?.focus({ preventScroll: true });
        },
      }),
      [applySizeMode, applyInlineCommand, applyListCommand, applyIndent]
    );

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const root = editorRef.current;
      if (!root || isComposingRef.current) return;

      // Tab / Shift+Tab: indent or outdent step-by-step (works on paragraphs, headings & list items)
      if (e.key === 'Tab') {
        e.preventDefault();
        applyIndent(e.shiftKey ? -1 : 1);
        return;
      }

      // Backspace at the very start of an indented block steps back 1 indent level smoothly
      if (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
          const range = sel.getRangeAt(0);
          const activeBlock = findClosestTag(range.startContainer, root, [
            'li',
            'p',
            'div',
            'h1',
            'h2',
          ]);
          if (
            activeBlock &&
            getBlockIndent(activeBlock) > 0 &&
            isCaretAtStartOfElement(range, activeBlock)
          ) {
            e.preventDefault();
            applyIndent(-1);
            return;
          }
        }
      }

      // Keyboard shortcuts: Ctrl/Cmd + B / I / U
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'b') {
          e.preventDefault();
          applyInlineCommand('bold');
          return;
        }
        if (key === 'i') {
          e.preventDefault();
          applyInlineCommand('italic');
          return;
        }
        if (key === 'u') {
          e.preventDefault();
          applyInlineCommand('underline');
          return;
        }
      }

      // Pressing Enter on an empty indented paragraph steps back 1 indent level;
      // pressing Enter at the very end of H1 / H2 starts the next line cleanly as Aa (<p>)
      if (e.key === 'Enter' && !e.shiftKey) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          const emptyIndented = findClosestTag(range.startContainer, root, [
            'p',
            'div',
            'h1',
            'h2',
          ]);
          if (
            range.collapsed &&
            emptyIndented &&
            getBlockIndent(emptyIndented) > 0 &&
            !(emptyIndented.textContent || '').replace(/\u200B/g, '').trim()
          ) {
            e.preventDefault();
            applyIndent(-1);
            return;
          }

          const heading = findClosestTag(range.startContainer, root, ['h1', 'h2']);
          if (heading && isCaretAtEndOfElement(range, heading)) {
            e.preventDefault();
            const p = document.createElement('p');
            const headingIndent = getBlockIndent(heading);
            if (headingIndent > 0) setBlockIndent(p, headingIndent);
            p.appendChild(document.createElement('br'));
            heading.parentNode?.insertBefore(p, heading.nextSibling);
            const nextRange = document.createRange();
            nextRange.setStart(p, 0);
            nextRange.collapse(true);
            sel.removeAllRanges();
            sel.addRange(nextRange);
            emitChange();
            syncToolbarState();
            return;
          }
        }
      }

      // Auto-convert "- " or "N. " at the start of a line into a list on Space
      if (e.key === ' ') {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
          const range = sel.getRangeAt(0);
          const block = findClosestTag(range.startContainer, root, ['li', 'p', 'div', 'h1', 'h2']);
          const insideList = findClosestTag(range.startContainer, root, ['ul', 'ol']);
          const insideListTag = insideList?.tagName.toLowerCase();

          const container = block || root;
          const prefixRange = document.createRange();
          prefixRange.selectNodeContents(container);
          prefixRange.setEnd(range.startContainer, range.startOffset);
          const cleanBefore = prefixRange.toString().replace(/\u200B/g, '').trim();

          if (!insideList && (cleanBefore === '-' || cleanBefore === '–' || cleanBefore === '*')) {
            e.preventDefault();
            prefixRange.deleteContents();
            document.execCommand('insertUnorderedList', false);
            emitChange();
            syncToolbarState();
            return;
          }

          if (!insideList || insideListTag === 'ul') {
            const numMatch = /^(\d+)\.$/.exec(cleanBefore);
            if (numMatch) {
              const startNum = Number(numMatch[1]);
              if (Number.isInteger(startNum) && startNum >= 1 && startNum <= 999) {
                e.preventDefault();
                prefixRange.deleteContents();
                document.execCommand('insertOrderedList', false);
                const afterSel = window.getSelection();
                if (afterSel && afterSel.rangeCount > 0) {
                  const createdLi = findClosestTag(afterSel.anchorNode, root, ['li']);
                  if (createdLi && insideListTag === 'ul') {
                    setBlockIndent(createdLi, 0);
                  }
                  const createdOl = findClosestTag(afterSel.anchorNode, root, ['ol']);
                  if (createdOl && startNum >= 2) {
                    createdOl.setAttribute('start', String(startNum));
                    createdOl.setAttribute('data-manual-start', '1');
                    createdOl.removeAttribute('data-auto-start');
                  }
                }
                emitChange();
                syncToolbarState();
                return;
              }
            }
          }
        }
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].kind === 'file') {
            // Allow image/file paste to bubble up to CreatePostModal's upload handler
            return;
          }
        }
      }

      const plain = e.clipboardData?.getData('text/plain');
      if (plain !== undefined) {
        e.preventDefault();
        e.stopPropagation();
        document.execCommand('insertText', false, plain);
        emitChange();
        syncToolbarState();
      }
    };

    return (
      <div className="relative">
        {isEmpty && (
          <span
            aria-hidden="true"
            className="pointer-events-none select-none absolute top-0 left-0 text-sm text-muted/60 leading-relaxed"
          >
            {placeholder}
          </span>
        )}
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="เนื้อหาโพสต์"
          tabIndex={tabIndex}
          onInput={() => {
            emitChange();
            syncToolbarState();
          }}
          onFocus={syncToolbarState}
          onKeyUp={syncToolbarState}
          onMouseUp={syncToolbarState}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            emitChange();
            syncToolbarState();
          }}
          className={`rich-content rich-editor w-full bg-transparent text-ink focus:outline-none break-words ${minHeightClass}`}
        />
      </div>
    );
  }
);

RichTextEditor.displayName = 'RichTextEditor';

interface RichTextToolbarProps {
  state: RichTextToolbarState;
  disabled?: boolean;
  onApplySize: (size: RichTextSizeMode) => void;
  onApplyInline: (cmd: 'bold' | 'italic' | 'underline') => void;
  onApplyList: (cmd: 'insertUnorderedList' | 'insertOrderedList') => void;
  onApplyIndent: (delta: 1 | -1) => void;
}

export const RichTextToolbar: React.FC<RichTextToolbarProps> = ({
  state,
  disabled = false,
  onApplySize,
  onApplyInline,
  onApplyList,
  onApplyIndent,
}) => {
  const pillBtnClass = (active: boolean) =>
    `w-8 h-8 rounded-full inline-flex items-center justify-center transition-all duration-150 select-none ${
      active
        ? 'bg-neutral-900 text-white dark:bg-[#383838] dark:text-white ring-1 ring-inset ring-black/10 dark:ring-white/15 shadow-sm'
        : 'text-muted hover:text-ink hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
    }`;

  return (
    <div className="w-full space-y-1.5">
      <div
        role="toolbar"
        aria-label="จัดรูปแบบข้อความ"
        className="w-full flex items-center justify-between gap-1"
      >
        {/* Font Sizes: H1 · H2 · Aa */}
        <Tooltip label="หัวข้อใหญ่ (H1)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="หัวข้อใหญ่ H1"
            aria-pressed={state.size === 'h1'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplySize('h1')}
            className={`${pillBtnClass(state.size === 'h1')} font-display font-bold text-[12px] tracking-tight`}
          >
            H1
          </button>
        </Tooltip>

        <Tooltip label="หัวข้อรอง (H2)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="หัวข้อรอง H2"
            aria-pressed={state.size === 'h2'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplySize('h2')}
            className={`${pillBtnClass(state.size === 'h2')} font-display font-bold text-[12px] tracking-tight`}
          >
            H2
          </button>
        </Tooltip>

        <Tooltip label="ข้อความปกติ (Aa)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="ข้อความปกติ Aa"
            aria-pressed={state.size === 'aa'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplySize('aa')}
            className={`${pillBtnClass(state.size === 'aa')} font-display font-semibold text-[12.5px]`}
          >
            Aa
          </button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="w-px h-4 bg-black/[0.12] dark:bg-white/[0.14] shrink-0"
        />

        {/* Inline Styles: B · I · U */}
        <Tooltip label="ตัวหนา (Ctrl+B)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="ตัวหนา"
            aria-pressed={state.bold}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyInline('bold')}
            className={`${pillBtnClass(state.bold)} font-bold text-[13.5px]`}
          >
            B
          </button>
        </Tooltip>

        <Tooltip label="ตัวเอียง (Ctrl+I)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="ตัวเอียง"
            aria-pressed={state.italic}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyInline('italic')}
            className={`${pillBtnClass(state.italic)} italic font-serif text-[14.5px]`}
          >
            I
          </button>
        </Tooltip>

        <Tooltip label="ขีดเส้นใต้ (Ctrl+U)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="ขีดเส้นใต้"
            aria-pressed={state.underline}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyInline('underline')}
            className={`${pillBtnClass(state.underline)} underline underline-offset-2 font-medium text-[13px]`}
          >
            U
          </button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="w-px h-4 bg-black/[0.12] dark:bg-white/[0.14] shrink-0"
        />

        {/* Lists: Dash Bullet (–) · Numbered (1.) */}
        <Tooltip label="รายการแบบขีด (–)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="รายการแบบขีด"
            aria-pressed={state.ul}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyList('insertUnorderedList')}
            className={pillBtnClass(state.ul)}
          >
            <List className="w-4 h-4" />
          </button>
        </Tooltip>

        <Tooltip label="รายการลำดับเลข (1. 2. 3.)" side="top" disabled={disabled}>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="รายการลำดับเลข"
            aria-pressed={state.ol}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyList('insertOrderedList')}
            className={pillBtnClass(state.ol)}
          >
            <ListOrdered className="w-4 h-4" />
          </button>
        </Tooltip>
      </div>

      {/* Dedicated Mobile / Touch Indent & Outdent Buttons (Desktop uses Tab / Shift+Tab) */}
      <div className="touch-indent-bar items-center gap-2 pt-1.5 border-t border-black/[0.06] dark:border-white/[0.08]">
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || state.indent <= 0}
          aria-label="ลดย่อหน้า"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onApplyIndent(-1)}
          className="flex-1 h-8 px-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] active:scale-[0.98] disabled:opacity-35 disabled:pointer-events-none text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-all select-none"
        >
          <IndentDecrease className="w-3.5 h-3.5 shrink-0" />
          <span>ลดย่อหน้า</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || state.indent >= MAX_INDENT_LEVEL}
          aria-label="เพิ่มย่อหน้า"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onApplyIndent(1)}
          className="flex-1 h-8 px-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.1] active:scale-[0.98] disabled:opacity-35 disabled:pointer-events-none text-xs font-medium text-ink inline-flex items-center justify-center gap-1.5 transition-all select-none"
        >
          <IndentIncrease className="w-3.5 h-3.5 shrink-0" />
          <span>เพิ่มย่อหน้า</span>
          {state.indent > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-black/[0.08] dark:bg-white/[0.12] text-[10px] font-semibold tabular-nums leading-none">
              {state.indent}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
