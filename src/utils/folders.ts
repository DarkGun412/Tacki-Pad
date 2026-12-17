import { Board, Folder } from '../types';

export interface FolderNode extends Folder {
  children: FolderNode[];
}

export function buildFolderTree(folders: Folder[]): FolderNode[] {
  const map = new Map<string, FolderNode>();
  folders.forEach((f) => map.set(f.id, { ...f, children: [] }));
  const roots: FolderNode[] = [];
  map.forEach((node) => {
    const parent = node.parentId ? map.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
}

export function flattenFolderTree(
  nodes: FolderNode[],
  depth = 0
): Array<{ folder: FolderNode; depth: number }> {
  return nodes.flatMap((n) => [
    { folder: n, depth },
    ...flattenFolderTree(n.children, depth + 1),
  ]);
}

/** Ordered list from the top-level folder down to the given folder. */
export function getFolderPath(folders: Folder[], folderId: string | null): Folder[] {
  const path: Folder[] = [];
  const guard = new Set<string>();
  let current = folderId;
  while (current && !guard.has(current)) {
    guard.add(current);
    const f = folders.find((x) => x.id === current);
    if (!f) break;
    path.unshift(f);
    current = f.parentId;
  }
  return path;
}

export function getDescendantIds(folders: Folder[], folderId: string): string[] {
  const ids: string[] = [];
  const walk = (id: string) => {
    folders
      .filter((f) => f.parentId === id)
      .forEach((f) => {
        ids.push(f.id);
        walk(f.id);
      });
  };
  walk(folderId);
  return ids;
}

/** Number of (non-trashed) boards inside a folder, including sub-folders. */
export function countBoardsInFolder(folders: Folder[], boards: Board[], folderId: string): number {
  const ids = new Set([folderId, ...getDescendantIds(folders, folderId)]);
  return boards.filter((b) => !b.isTrashed && b.folderId && ids.has(b.folderId)).length;
}

/** A board only counts as being in a folder if the folder still exists. */
export function boardFolderId(board: Board, folders: Folder[]): string | null {
  if (!board.folderId) return null;
  return folders.some((f) => f.id === board.folderId) ? board.folderId : null;
}
