import React, { useState } from 'react';
import {
  FolderOpen,
  FolderPlus,
  Globe,
  Inbox,
  LayoutGrid,
  PanelLeftClose,
  Palette,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isGunSuperAdmin } from '../../services/authService';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { Folder } from '../../types';
import { FolderTree, readDragPayload } from './FolderTree';
import { Popover, MenuList } from '../ui/Popover';
import { Tooltip } from '../ui/Tooltip';
import { useContextMenu } from '../ui/ContextMenu';

interface WorkspaceSidebarProps {
  onCollapse?: () => void;
  showCollapse?: boolean;
  isCollapsed?: boolean;
  onNavigate?: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  onCollapse,
  showCollapse = true,
  isCollapsed = false,
  onNavigate,
}) => {
  const { profile, firebaseUser } = useAuth();
  const ws = useWorkspace();
  const ctx = useContextMenu();

  const [tab, setTab] = useState<'folders' | 'tags'>('folders');
  const [dropRoot, setDropRoot] = useState(false);

  const isSuperAdmin = isGunSuperAdmin(profile, firebaseUser?.email);
  const ownedActive = ws.boards.filter((b) => b.ownerId === profile?.uid && !b.isTrashed);
  const allActiveCount = ws.boards.filter((b) => !b.isTrashed).length;
  const publicCount = ws.boards.filter((b) => !b.isTrashed && b.privacy === 'public').length;
  const trashedCount = ws.boards.filter(
    (b) =>
      b.isTrashed &&
      (isSuperAdmin || b.ownerId === profile?.uid)
  ).length;

  const select = (folderId: string | null) => {
    ws.goToFolder(folderId);
    onNavigate?.();
  };

  const openFolderMenu = (e: React.MouseEvent, folder: Folder) =>
    ctx.open(e, [
      { label: 'เปิดโฟลเดอร์', icon: <FolderOpen className="w-4 h-4" />, onClick: () => select(folder.id) },
      {
        label: 'สร้างกระดานที่นี่',
        icon: <LayoutGrid className="w-4 h-4" />,
        onClick: () => ws.requestCreateBoard({ folderId: folder.id }),
      },
      {
        label: 'สร้างโฟลเดอร์ย่อย',
        icon: <FolderPlus className="w-4 h-4" />,
        onClick: () => ws.requestNewFolder(folder.id),
      },
      { label: '', divider: true },
      { label: 'ปรับแต่งสี & ไอคอน', icon: <Palette className="w-4 h-4" />, onClick: () => ws.requestRenameFolder(folder) },
      {
        label: 'ลบโฟลเดอร์',
        icon: <Trash2 className="w-4 h-4" />,
        danger: true,
        onClick: () => ws.requestDeleteFolder(folder),
      },
    ]);

  return (
    <div className="h-full w-full flex flex-col bg-sidebar">
      {/* Header */}
      <div className="h-14 px-4 flex items-center justify-between shrink-0">
        <h2 className="font-display font-bold text-[15px] text-ink truncate">
          พื้นที่ทำงานของฉัน
        </h2>
        <div className="flex items-center gap-0.5">
          <Popover
            align="left"
            trigger={({ toggle, open }) => (
              <Tooltip label="สร้างใหม่" side="bottom" disabled={open}>
                <button
                  onClick={toggle}
                  aria-label="สร้างใหม่"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors"
                >
                  <Plus className="w-[18px] h-[18px]" />
                </button>
              </Tooltip>
            )}
          >
            {(close) => (
              <MenuList
                onDone={close}
                items={[
                  {
                    label: 'สร้างกระดานใหม่',
                    icon: <LayoutGrid className="w-4 h-4" />,
                    onClick: () => ws.requestCreateBoard({ folderId: ws.selectedFolderId }),
                  },
                  {
                    label: 'สร้างโฟลเดอร์ใหม่',
                    icon: <FolderPlus className="w-4 h-4" />,
                    onClick: () => ws.requestNewFolder(ws.selectedFolderId),
                  },
                ]}
              />
            )}
          </Popover>
          {showCollapse && (
            <Tooltip label="ย่อแถบข้าง" side="bottom" disabled={isCollapsed}>
              <button
                onClick={onCollapse}
                aria-label="ย่อแถบข้าง"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-elevated transition-colors active:scale-95"
              >
                <PanelLeftClose className="w-[18px] h-[18px]" />
              </button>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="px-3 pt-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={ws.search}
            onChange={(e) => ws.setSearch(e.target.value)}
            placeholder="ค้นหากระดาน & โฟลเดอร์..."
            aria-label="ค้นหากระดานและโฟลเดอร์"
            className="w-full h-10 pl-9 pr-8 rounded-xl field-3d text-sm text-ink placeholder:text-muted focus:outline-none transition"
          />
          {ws.search && (
            <button
              onClick={() => ws.setSearch('')}
              aria-label="ล้างการค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Folders / Tags segmented control with smooth sliding pill */}
        <div
          className="relative mt-3 p-1 rounded-xl field-3d grid grid-cols-2 gap-1"
          role="tablist"
        >
          <span
            aria-hidden
            style={{
              transform: tab === 'folders' ? 'translateX(0%)' : 'translateX(calc(100% + 0.25rem))',
            }}
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.375rem)] rounded-lg pill-3d transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
          {[
            { id: 'folders' as const, label: 'โฟลเดอร์' },
            { id: 'tags' as const, label: 'แท็ก' },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`relative z-10 h-8 rounded-lg text-sm transition-colors ${
                tab === t.id
                  ? 'text-ink font-semibold'
                  : 'text-muted hover:text-ink font-medium'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tree / Tags */}
      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div key={tab} className="space-y-0.5 tab-enter">
        {tab === 'folders' ? (
          <>
            <button
              onClick={() => select(null)}
              data-board-drop-folder="__root__"
              data-board-drop-label="พื้นที่ทำงานหลัก"
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDropRoot(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDropRoot(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDropRoot(false);
                const payload = readDragPayload(e);
                if (payload) ws.moveItem(payload, null);
              }}
              className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
                dropRoot
                  ? 'bg-elevated ring-1 ring-neutral-900 dark:ring-white'
                  : ws.section === 'my-boards' && !ws.selectedFolderId
                  ? 'bg-elevated text-ink font-medium'
                  : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
              }`}
            >
              <Inbox className="w-4 h-4 text-muted shrink-0" />
              <span className="flex-1 text-left truncate">กระดานทั้งหมด</span>
              <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums">
                {ownedActive.length}
              </span>
            </button>
            <FolderTree
              folders={ws.folders}
              boards={ws.boards.filter((b) => b.ownerId === profile?.uid)}
              selectedFolderId={ws.section === 'my-boards' ? ws.selectedFolderId : null}
              filter={ws.search}
              onSelect={select}
              onContextMenu={openFolderMenu}
              onDropItem={(payload, target) => ws.moveItem(payload, target)}
            />
          </>
        ) : ws.allTags.length === 0 ? (
          <p className="px-3 py-6 text-xs text-muted text-center leading-relaxed">
            ยังไม่มีแท็ก สามารถเพิ่มแท็กเมื่อสร้างกระดานหรือในการตั้งค่าบอร์ดได้
          </p>
        ) : (
          ws.allTags
            .filter((t) => !ws.search || t.tag.includes(ws.search.toLowerCase()))
            .map(({ tag, count }) => {
              const active = ws.tagFilter === tag;
              return (
                <button
                  key={tag}
                  onClick={() => {
                    ws.setTagFilter(active ? null : tag);
                    ws.goToSection('my-boards');
                    onNavigate?.();
                  }}
                  className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
                    active
                      ? 'bg-elevated text-ink font-medium'
                      : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
                  }`}
                >
                  <Tag className="w-4 h-4 text-muted" />
                  <span className="flex-1 text-left truncate">{tag}</span>
                  <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })
        )}
        </div>
      </div>

      {/* Footer links */}
      <div className="p-3 pt-2.5 border-t border-line/60 space-y-0.5 shrink-0">
        {isSuperAdmin && (
          <>
            <button
              onClick={() => {
                ws.goToSection('all-members');
                onNavigate?.();
              }}
              className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
                ws.section === 'all-members'
                  ? 'bg-elevated text-ink font-medium'
                  : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
              }`}
            >
              <Users className="w-4 h-4 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
              <span className="flex-1 text-left truncate">สมาชิกทั้งหมด</span>
              {ws.allMembersCount > 0 && (
                <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums shrink-0">
                  {ws.allMembersCount}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                ws.goToSection('all-boards');
                onNavigate?.();
              }}
              className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
                ws.section === 'all-boards'
                  ? 'bg-elevated text-ink font-medium'
                  : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#5B6799] dark:text-[#96A2D4] shrink-0" />
              <span className="flex-1 text-left truncate">กระดานของทุกคน</span>
              {allActiveCount > 0 && (
                <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums shrink-0">
                  {allActiveCount}
                </span>
              )}
            </button>
          </>
        )}

        <button
          onClick={() => {
            ws.goToSection('public');
            onNavigate?.();
          }}
          className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
            ws.section === 'public'
              ? 'bg-elevated text-ink font-medium'
              : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
          }`}
        >
          <Globe className="w-4 h-4 text-muted shrink-0" />
          <span className="flex-1 text-left truncate">กระดานสาธารณะ</span>
          {publicCount > 0 && (
            <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums shrink-0">
              {publicCount}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            ws.goToSection('settings');
            onNavigate?.();
          }}
          className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
            ws.section === 'settings' || ws.section === 'whats-new' || ws.section === 'feedback'
              ? 'bg-elevated text-ink font-medium'
              : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
          }`}
        >
          <Settings className="w-4 h-4 text-muted shrink-0" />
          <span className="flex-1 text-left truncate">การตั้งค่า</span>
          {ws.hasUnreadUpdates ? (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 leading-none shrink-0">
              ใหม่
            </span>
          ) : ws.openFeedbackCount > 0 ? (
            <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums shrink-0">
              {ws.openFeedbackCount}
            </span>
          ) : null}
        </button>

        <button
          onClick={() => {
            ws.goToSection('trash');
            onNavigate?.();
          }}
          className={`w-full flex items-center gap-2.5 h-9 px-2.5 rounded-xl text-sm transition-colors ${
            ws.section === 'trash'
              ? 'bg-elevated text-ink font-medium'
              : 'text-ink/80 hover:bg-elevated/70 hover:text-ink'
          }`}
        >
          <Trash className="w-4 h-4 text-muted shrink-0" />
          <span className="flex-1 text-left truncate">ถังขยะ</span>
          {trashedCount > 0 && (
            <span className="min-w-[22px] text-center text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-elevated text-muted tabular-nums shrink-0">
              {trashedCount}
            </span>
          )}
        </button>
      </div>

      {ctx.element}
    </div>
  );
};
