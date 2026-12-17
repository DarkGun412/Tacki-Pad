import React, { useState } from 'react';
import { Check, Folder as FolderIcon, Inbox } from 'lucide-react';
import { Board, Folder } from '../../types';
import { buildFolderTree, flattenFolderTree } from '../../utils/folders';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

interface MoveBoardDialogProps {
  board: Board | null;
  folders: Folder[];
  onClose: () => void;
  onMove: (board: Board, folderId: string | null) => Promise<void>;
}

export const MoveBoardDialog: React.FC<MoveBoardDialogProps> = ({
  board,
  folders,
  onClose,
  onMove,
}) => {
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  if (!board) return null;
  const current = target === undefined ? board.folderId ?? null : target;
  const flat = flattenFolderTree(buildFolderTree(folders));

  const submit = async () => {
    setBusy(true);
    try {
      await onMove(board, current);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const row = (id: string | null, label: string, depth: number, icon: React.ReactNode) => (
    <button
      key={id ?? 'root'}
      onClick={() => setTarget(id)}
      style={{ paddingLeft: 12 + depth * 18 }}
      className={`w-full flex items-center gap-2.5 pr-3 py-2.5 rounded-xl text-sm text-left transition-colors ${
        current === id ? 'bg-neutral-100 dark:bg-neutral-800 text-ink font-semibold' : 'text-ink hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60'
      }`}
    >
      <span className="text-muted">{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {current === id && <Check className="w-4 h-4 text-ink" />}
    </button>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="sm"
      title="ย้ายกระดาน"
      subtitle={`เลือกโฟลเดอร์สำหรับ "${board.title}"`}
    >
      <div className="space-y-4">
        <div className="max-h-72 overflow-y-auto space-y-0.5">
          {row(null, 'ไม่ระบุโฟลเดอร์ (หน้าหลักพื้นที่ทำงาน)', 0, <Inbox className="w-4 h-4" />)}
          {flat.map(({ folder, depth }) =>
            row(folder.id, folder.name, depth + 1, <FolderIcon className="w-4 h-4" />)
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={submit} loading={busy}>
            ย้ายมาที่นี่
          </Button>
        </div>
      </div>
    </Modal>
  );
};
