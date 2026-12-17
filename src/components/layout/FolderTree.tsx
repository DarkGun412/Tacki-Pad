import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Folder as FolderIcon, FolderOpen } from 'lucide-react';
import { Board, Folder } from '../../types';
import {
  FolderNode,
  buildFolderTree,
  countBoardsInFolder,
  getFolderPath,
} from '../../utils/folders';
import { DRAG_MIME, DragPayload } from '../../contexts/WorkspaceContext';
import { getFolderColor } from '../../config/folderStyles';

interface FolderTreeProps {
  folders: Folder[];
  boards: Board[];
  selectedFolderId: string | null;
  /** Filter folders by name (keeps ancestors of matches visible) */
  filter?: string;
  onSelect: (folderId: string) => void;
  onContextMenu: (e: React.MouseEvent, folder: Folder) => void;
  onDropItem: (payload: DragPayload, targetFolderId: string) => void;
}

const FALLBACK_DRAG_PREFIX = '__tackipad_drag__:';
let activeDragPayload: DragPayload | null = null;

export function writeDragPayload(e: React.DragEvent, payload: DragPayload): void {
  activeDragPayload = payload;
  const serialized = JSON.stringify(payload);
  try {
    e.dataTransfer.setData(DRAG_MIME, serialized);
    e.dataTransfer.setData('text/plain', `${FALLBACK_DRAG_PREFIX}${serialized}`);
  } catch {
    // Ignore browser dataTransfer restrictions; activeDragPayload fallback remains live
  }
  e.dataTransfer.effectAllowed = 'move';
}

export function clearDragPayload(): void {
  activeDragPayload = null;
}

export function readDragPayload(e: React.DragEvent): DragPayload | null {
  try {
    const raw = e.dataTransfer.getData(DRAG_MIME);
    if (raw) return JSON.parse(raw) as DragPayload;
    const text = e.dataTransfer.getData('text/plain');
    if (text && text.startsWith(FALLBACK_DRAG_PREFIX)) {
      return JSON.parse(text.slice(FALLBACK_DRAG_PREFIX.length)) as DragPayload;
    }
  } catch {
    // Fall through to in-memory payload
  }
  return activeDragPayload;
}

export const FolderTree: React.FC<FolderTreeProps> = ({
  folders,
  boards,
  selectedFolderId,
  filter = '',
  onSelect,
  onContextMenu,
  onDropItem,
}) => {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const q = filter.trim().toLowerCase();

  // Keep the selected folder visible by expanding its ancestors
  useEffect(() => {
    if (!selectedFolderId) return;
    const ancestors = getFolderPath(folders, selectedFolderId).map((f) => f.id);
    setExpanded((prev) => {
      const next = new Set(prev);
      ancestors.forEach((id) => next.add(id));
      return next;
    });
  }, [selectedFolderId, folders]);

  const matches = (node: FolderNode): boolean =>
    !q || node.name.toLowerCase().includes(q) || node.children.some(matches);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (node: FolderNode, depth: number, isLast = true): React.ReactNode => {
    if (!matches(node)) return null;
    const hasChildren = node.children.length > 0;
    const isOpen = q ? true : expanded.has(node.id);
    const selected = selectedFolderId === node.id;
    const count = countBoardsInFolder(folders, boards, node.id);

    return (
      <li key={node.id} className="relative">
        {/* Tree connector: elbow curve into this row + trunk continuing to next sibling */}
        {depth > 0 && (
          <>
            <span
              className="absolute left-0 -top-0.5 w-4 h-5 border-l-2 border-b-2 border-neutral-400 dark:border-neutral-500 rounded-bl-[10px] pointer-events-none"
              aria-hidden
            />
            {!isLast && (
              <span
                className="absolute left-0 top-[18px] -bottom-0.5 border-l-2 border-neutral-400 dark:border-neutral-500 pointer-events-none"
                aria-hidden
              />
            )}
          </>
        )}

        <div
          role="treeitem"
          aria-expanded={hasChildren ? isOpen : undefined}
          aria-selected={selected}
          data-board-drop-folder={node.id}
          data-board-drop-label={node.name}
          tabIndex={0}
          draggable
          onDragStart={(e) => {
            writeDragPayload(e, { type: 'folder', id: node.id });
          }}
          onDragEnd={() => {
            clearDragPayload();
            setDropTarget(null);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setDropTarget(node.id);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDropTarget((t) => (t === node.id ? null : t));
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDropTarget(null);
            const payload = readDragPayload(e);
            clearDragPayload();
            if (payload) onDropItem(payload, node.id);
          }}
          onClick={() => onSelect(node.id)}
          onContextMenu={(e) => onContextMenu(e, node)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSelect(node.id);
            if (e.key === 'ArrowRight' && hasChildren && !isOpen) toggle(node.id);
            if (e.key === 'ArrowLeft' && hasChildren && isOpen) toggle(node.id);
          }}
          className={`group flex items-center gap-1.5 h-9 pr-2 rounded-xl text-sm cursor-pointer outline-none transition-colors ${
            dropTarget === node.id
              ? 'bg-elevated ring-1 ring-neutral-900 dark:ring-white'
              : selected
              ? 'bg-elevated text-ink font-semibold'
              : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
          }`}
          style={{ paddingLeft: depth > 0 ? 22 : 6 }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label={isOpen ? 'พับโฟลเดอร์' : 'ขยายโฟลเดอร์'}
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggle(node.id);
            }}
            className={`w-5 h-5 rounded-md flex items-center justify-center text-muted hover:text-ink shrink-0 ${
              hasChildren ? '' : depth > 0 ? 'hidden' : 'invisible'
            }`}
          >
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
            />
          </button>
          {(() => {
            const tint =
              node.color && node.color !== 'graphite'
                ? getFolderColor(node.color).swatch
                : undefined;
            const IconComp = isOpen && hasChildren ? FolderOpen : FolderIcon;
            return (
              <IconComp
                style={tint ? { color: tint } : undefined}
                className={`w-4 h-4 shrink-0 ${tint ? '' : 'text-muted group-hover:text-ink'}`}
              />
            );
          })()}
          <span className="flex-1 truncate">{node.name}</span>
          <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            {count}
          </span>
        </div>

        {hasChildren && isOpen && (
          <ul
            role="group"
            className="ml-[39px] pl-0 space-y-0.5 mt-0.5"
          >
            {(() => { const vis = node.children.filter(matches); return vis.map((c, i) => renderNode(c, depth + 1, i === vis.length - 1)); })()}
          </ul>
        )}
      </li>
    );
  };

  const visible = tree.filter(matches);

  if (folders.length === 0) {
    return (
      <p className="px-3 py-6 text-xs text-muted text-center leading-relaxed">
        ยังไม่มีโฟลเดอร์ กดปุ่ม + เพื่อสร้างโฟลเดอร์แรกและจัดระเบียบกระดานของคุณ
      </p>
    );
  }

  if (visible.length === 0) {
    return (
      <p className="px-3 py-6 text-xs text-muted text-center">
        ไม่พบโฟลเดอร์ที่ตรงกับ "{filter}"
      </p>
    );
  }

  return (
    <ul role="tree" className="space-y-0.5">
      {visible.map((n) => renderNode(n, 0))}
    </ul>
  );
};
