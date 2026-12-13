import React, { useEffect, useMemo, useState } from 'react';
import type { Box, Note } from '@/types/models';
import { useNotebook } from '@/components/notebook/NotebookContext';
import { boxRepo, noteRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { CHROME_MENU_Z } from '@/lib/overlayLayer';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import {
  ChevronDown,
  Copy,
  FileText,
  Folder,
  FolderPlus,
  Layers,
  MoreVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { NoteGlyph } from '@/components/notebook/NoteGlyph';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { DeleteConfirmSheet } from '@/components/common/DeleteConfirmSheet';

interface SidebarFolderTreeProps {
  onNavigate: () => void;
  /** False when the parent "یادداشت‌ها" row already acts as "all notes". */
  showAll?: boolean;
}

interface FolderRowProps {
  box: Box;
  depth: number;
  count: number;
  active: boolean;
  expanded: boolean;
  hasChildren: boolean;
  onSelect: () => void;
  onToggle: () => void;
  onCreateChild: () => void;
  onEdit: () => void;
  onDelete: () => void;
  children?: React.ReactNode;
}

const FolderRow: React.FC<FolderRowProps> = ({
  box,
  depth,
  count,
  active,
  expanded,
  hasChildren,
  onSelect,
  onToggle,
  onCreateChild,
  onEdit,
  onDelete,
  children,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const menuActive = dropdownOpen || contextOpen;

  return (
    <div>
      <ContextMenu onOpenChange={setContextOpen}>
        <ContextMenuTrigger asChild>
          <div
            data-active={active ? 'true' : undefined}
            data-menu-open={menuActive ? 'true' : undefined}
            className={cn(
              'sidebar-item-row group/folder relative flex h-8 min-w-0 items-center gap-1 rounded-[7px] pe-2 transition-colors',
              active || menuActive
                ? 'bg-foreground/[0.065] text-foreground'
                : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
            )}
            style={{ paddingInlineStart: `${6 + depth * 12}px` }}
          >
            <button
              type="button"
              onClick={onToggle}
              aria-label={hasChildren ? (expanded ? 'بستن پوشه' : 'باز کردن پوشه') : undefined}
              tabIndex={hasChildren ? 0 : -1}
              className={cn(
                'flex size-4 shrink-0 items-center justify-center rounded text-subtle transition-colors',
                hasChildren ? 'hover:text-foreground' : 'pointer-events-none text-transparent'
              )}
            >
              <ChevronDown
                className={cn(
                  'size-3.5 transition-transform duration-150',
                  !expanded && 'rotate-90'
                )}
              />
            </button>

            <button
              type="button"
              onClick={onSelect}
              className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-right outline-none"
            >
              {box.kind === 'goal' ? (
                <Target className="size-[15px] shrink-0 text-subtle transition-colors group-hover/folder:text-muted-foreground" />
              ) : box.kind === 'project' ? (
                <Layers className="size-[15px] shrink-0 text-subtle transition-colors group-hover/folder:text-muted-foreground" />
              ) : (
                <Folder className="size-[15px] shrink-0 text-subtle transition-colors group-hover/folder:text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1 truncate text-[13px] leading-5">{box.title}</span>
              {count > 0 && (
                <span
                  className={cn(
                    'sidebar-row-meta shrink-0 text-[11px] tabular-nums text-subtle transition-opacity duration-150',
                    menuActive
                      ? 'opacity-0'
                      : 'max-md:hidden md:opacity-100 md:group-hover/folder:opacity-0 md:group-focus-within/folder:opacity-0'
                  )}
                >
                  {toPersianDigits(count)}
                </span>
              )}
            </button>

            <div
              className={cn(
                'sidebar-row-actions absolute inset-y-0 left-1 flex items-center gap-0.5 ps-4 transition-[opacity,transform] duration-150',
                menuActive
                  ? 'pointer-events-auto translate-x-0 opacity-100'
                  : 'max-md:pointer-events-auto max-md:opacity-100 md:pointer-events-none md:translate-x-1 md:opacity-0 md:group-hover/folder:pointer-events-auto md:group-hover/folder:translate-x-0 md:group-hover/folder:opacity-100 md:group-focus-within/folder:pointer-events-auto md:group-focus-within/folder:translate-x-0 md:group-focus-within/folder:opacity-100'
              )}
            >
              <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
                <DropdownMenuTrigger asChild>
                  <Tooltip content="گزینه‌های پوشه" side="top" sideOffset={6} disabled={dropdownOpen}>
                    <button
                      type="button"
                      aria-label="گزینه‌های این پوشه"
                      onClick={(event) => event.stopPropagation()}
                      onPointerDown={(event) => event.stopPropagation()}
                      className={cn(
                        'sidebar-row-icon-btn flex size-6 shrink-0 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-foreground/[0.09] hover:text-foreground',
                        dropdownOpen && 'bg-foreground/[0.09] text-foreground'
                      )}
                    >
                      <MoreVertical className="size-[13.5px]" />
                    </button>
                  </Tooltip>
                </DropdownMenuTrigger>

                <DropdownMenuContent
                  align="end"
                  sideOffset={6}
                  className="w-48 p-1"
                  style={{ zIndex: CHROME_MENU_Z }}
                >
                  <DropdownMenuItem onSelect={onSelect}>
                    <Folder className="size-3.5 text-subtle" />
                    <span>باز کردن</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onCreateChild}>
                    <FolderPlus className="size-3.5 text-subtle" />
                    <span>زیرپوشه جدید</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil className="size-3.5 text-subtle" />
                    <span>تغییر نام و ظاهر</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={onDelete} variant="destructive">
                    <Trash2 className="size-3.5" />
                    <span>حذف پوشه</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip content="زیرپوشه جدید" side="top" sideOffset={6}>
                <button
                  type="button"
                  aria-label="زیرپوشه جدید"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCreateChild();
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                  className="sidebar-row-icon-btn flex size-6 shrink-0 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-foreground/[0.09] hover:text-foreground"
                >
                  <Plus className="size-[14px]" />
                </button>
              </Tooltip>
            </div>
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent className="w-48 p-1" style={{ zIndex: CHROME_MENU_Z }}>
          <ContextMenuItem onSelect={onSelect}>
            <Folder className="size-3.5 text-subtle" />
            <span>باز کردن</span>
          </ContextMenuItem>
          <ContextMenuItem onSelect={onCreateChild}>
            <FolderPlus className="size-3.5 text-subtle" />
            <span>زیرپوشه جدید</span>
          </ContextMenuItem>
          <ContextMenuItem onSelect={onEdit}>
            <Pencil className="size-3.5 text-subtle" />
            <span>تغییر نام و ظاهر</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={onDelete} variant="destructive">
            <Trash2 className="size-3.5" />
            <span>حذف پوشه</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {hasChildren && (
        <div data-open={expanded ? 'true' : 'false'} className="sidebar-collapse">
          <div className="sidebar-collapse-inner">{children}</div>
        </div>
      )}
    </div>
  );
};

interface FolderNoteRowProps {
  note: Note;
  depth: number;
  active: boolean;
  onOpen: () => void;
  onTogglePin: () => void;
  onDuplicate: () => void;
  onCopyTitle: () => void;
  onDelete: () => void;
}

const FolderNoteRow: React.FC<FolderNoteRowProps> = ({
  note,
  depth,
  active,
  onOpen,
  onTogglePin,
  onDuplicate,
  onCopyTitle,
  onDelete,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const menuActive = dropdownOpen || contextOpen;
  const pinned = Boolean(note.pinned);

  return (
    <ContextMenu onOpenChange={setContextOpen}>
      <ContextMenuTrigger asChild>
        <div
          data-active={active ? 'true' : undefined}
          data-menu-open={menuActive ? 'true' : undefined}
          className={cn(
            'sidebar-item-row group/fnote relative flex h-8 w-full min-w-0 items-center gap-1 rounded-[7px] pe-2 transition-colors',
            active || menuActive
              ? 'bg-foreground/[0.065] text-foreground'
              : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
          )}
          style={{ paddingInlineStart: `${26 + depth * 12}px` }}
        >
          <button
            type="button"
            onClick={onOpen}
            aria-current={active ? 'page' : undefined}
            className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-right outline-none"
          >
            {note.icon ? (
              <NoteGlyph
                icon={note.icon}
                className="size-3.5 shrink-0"
                emojiClassName="text-[11.5px]"
              />
            ) : (
              <FileText className="size-3.5 shrink-0 text-subtle transition-colors group-hover/fnote:text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate text-[12.5px] leading-5">
              {note.title?.trim() || 'بدون عنوان'}
            </span>
          </button>

          <div
            className={cn(
              'sidebar-row-actions absolute inset-y-0 left-1 flex items-center gap-0.5 ps-4 transition-[opacity,transform] duration-150',
              menuActive
                ? 'pointer-events-auto translate-x-0 opacity-100'
                : 'max-md:pointer-events-auto max-md:opacity-100 md:pointer-events-none md:translate-x-1 md:opacity-0 md:group-hover/fnote:pointer-events-auto md:group-hover/fnote:translate-x-0 md:group-hover/fnote:opacity-100 md:group-focus-within/fnote:pointer-events-auto md:group-focus-within/fnote:translate-x-0 md:group-focus-within/fnote:opacity-100'
            )}
          >
            <Tooltip content={pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'} side="top" sideOffset={6}>
              <button
                type="button"
                aria-label={pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}
                onClick={(event) => {
                  event.stopPropagation();
                  onTogglePin();
                }}
                onPointerDown={(event) => event.stopPropagation()}
                className={cn(
                  'sidebar-row-icon-btn flex size-6 shrink-0 items-center justify-center rounded-[5px] transition-colors hover:bg-foreground/[0.09] hover:text-foreground',
                  pinned ? 'text-foreground/85' : 'text-subtle'
                )}
              >
                {pinned ? (
                  <PinOff className="size-[13px]" />
                ) : (
                  <Pin className="size-[13px]" />
                )}
              </button>
            </Tooltip>

            <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
              <DropdownMenuTrigger asChild>
                <Tooltip content="گزینه‌ها" side="top" sideOffset={6} disabled={dropdownOpen}>
                  <button
                    type="button"
                    aria-label="گزینه‌های این مورد"
                    onClick={(event) => event.stopPropagation()}
                    onPointerDown={(event) => event.stopPropagation()}
                    className={cn(
                      'sidebar-row-icon-btn flex size-6 shrink-0 items-center justify-center rounded-[5px] text-subtle transition-colors hover:bg-foreground/[0.09] hover:text-foreground',
                      dropdownOpen && 'bg-foreground/[0.09] text-foreground'
                    )}
                  >
                    <MoreVertical className="size-[13.5px]" />
                  </button>
                </Tooltip>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className="w-48 p-1"
                style={{ zIndex: CHROME_MENU_Z }}
              >
                <DropdownMenuItem onSelect={onOpen}>
                  <FileText className="size-3.5 text-subtle" />
                  <span>باز کردن</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onTogglePin}>
                  {pinned ? (
                    <PinOff className="size-3.5 text-subtle" />
                  ) : (
                    <Pin className="size-3.5 text-subtle" />
                  )}
                  <span>{pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onDuplicate}>
                  <Layers className="size-3.5 text-subtle" />
                  <span>تکثیر</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onCopyTitle}>
                  <Copy className="size-3.5 text-subtle" />
                  <span>کپی عنوان</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onDelete} variant="destructive">
                  <Trash2 className="size-3.5" />
                  <span>حذف یادداشت</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-48 p-1" style={{ zIndex: CHROME_MENU_Z }}>
        <ContextMenuItem onSelect={onOpen}>
          <FileText className="size-3.5 text-subtle" />
          <span>باز کردن</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={onTogglePin}>
          {pinned ? (
            <PinOff className="size-3.5 text-subtle" />
          ) : (
            <Pin className="size-3.5 text-subtle" />
          )}
          <span>{pinned ? 'برداشتن سنجاق' : 'سنجاق کردن'}</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={onDuplicate}>
          <Layers className="size-3.5 text-subtle" />
          <span>تکثیر</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={onCopyTitle}>
          <Copy className="size-3.5 text-subtle" />
          <span>کپی عنوان</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={onDelete} variant="destructive">
          <Trash2 className="size-3.5" />
          <span>حذف یادداشت</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
};

/**
 * The compact folder tree that lives inside the main sidebar. It is a
 * navigation surface, not a full file manager: selecting a folder filters the
 * notes view; opening a folder also reveals the notes inside it, and the note
 * that is open is highlighted here in both directions.
 */
export const SidebarFolderTree: React.FC<SidebarFolderTreeProps> = ({
  onNavigate,
  showAll = true,
}) => {
  const {
    boxes,
    notes,
    currentFolderId,
    setCurrentFolderId,
    editingNote,
    noteEditModalOpen,
    setEditingNote,
    setNoteEditModalOpen,
    setNoteViewModeOverride,
    loadData,
    handleOpenCreateBox,
    setBoxToEdit,
    setCreateBoxOpen,
  } = useNotebook();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [boxToDelete, setBoxToDelete] = useState<Box | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    notes.forEach((note) => {
      if (!note.box_id) return;
      map[note.box_id] = (map[note.box_id] || 0) + 1;
    });
    return map;
  }, [notes]);

  const notesByBox = useMemo(() => {
    const map: Record<string, Note[]> = {};
    notes.forEach((note) => {
      if (!note.box_id) return;
      if (!map[note.box_id]) map[note.box_id] = [];
      map[note.box_id].push(note);
    });
    Object.values(map).forEach((list) =>
      list.sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          (a.title || '').localeCompare(b.title || '', 'fa')
      )
    );
    return map;
  }, [notes]);

  const byParent = useMemo(() => {
    const map: Record<string, Box[]> = {};
    boxes.forEach((box) => {
      const key = box.parent_id || 'root';
      if (!map[key]) map[key] = [];
      map[key].push(box);
    });
    Object.values(map).forEach((list) =>
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title, 'fa'))
    );
    return map;
  }, [boxes]);

  // Reveal the active folder's ancestors when the user arrives from a note.
  useEffect(() => {
    if (!currentFolderId || currentFolderId === 'all_notes') return;

    const ancestors: string[] = [];
    const seen = new Set<string>();
    let cursor = boxes.find((box) => box.id === currentFolderId)?.parent_id ?? null;

    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      ancestors.push(cursor);
      cursor = boxes.find((box) => box.id === cursor)?.parent_id ?? null;
    }

    if (!ancestors.length) return;
    setExpandedIds((previous) => {
      const next = new Set(previous);
      ancestors.forEach((id) => next.add(id));
      return next;
    });
  }, [boxes, currentFolderId]);

  // A note opened from anywhere keeps its folder open here.
  useEffect(() => {
    const boxId = noteEditModalOpen && editingNote?.box_id;
    if (!boxId) return;
    setExpandedIds((previous) => {
      if (previous.has(boxId)) return previous;
      const next = new Set(previous);
      next.add(boxId);
      return next;
    });
  }, [noteEditModalOpen, editingNote?.box_id]);

  const selectFolder = (id: string | null | 'all_notes') => {
    setCurrentFolderId(id);
    onNavigate();
  };

  const openNote = (note: Note) => {
    // Show the note's own folder behind it, so closing the note lands on the
    // folder the note lives in, and open the note in its full view.
    setCurrentFolderId(note.box_id ?? null);
    setEditingNote(note);
    setNoteEditModalOpen(true);
    setNoteViewModeOverride('fullscreen');
    onNavigate();
  };

  const togglePin = async (note: Note) => {
    try {
      await noteRepo.update(note.id, { pinned: !note.pinned });
      toast.show(note.pinned ? 'از سنجاق خارج شد' : 'سنجاق شد');
      await loadData();
    } catch (error) {
      console.error('Failed to toggle the note pin:', error);
      toast.error('تغییر وضعیت سنجاق انجام نشد');
    }
  };

  const duplicateNote = async (note: Note) => {
    try {
      await noteRepo.duplicate(note.id);
      toast.show('یادداشت تکثیر شد');
      await loadData();
    } catch (error) {
      console.error('Failed to duplicate the note:', error);
      toast.error('تکثیر یادداشت انجام نشد');
    }
  };

  const deleteNote = async (note: Note) => {
    try {
      await noteRepo.softDelete(note.id);
      if (editingNote?.id === note.id) {
        setNoteEditModalOpen(false);
        setEditingNote(null);
      }
      toast.show('یادداشت حذف شد');
      await loadData();
    } catch (error) {
      console.error('Failed to delete the note:', error);
      toast.error('حذف یادداشت انجام نشد');
    }
  };

  const copyNoteTitle = async (note: Note) => {
    try {
      await navigator.clipboard.writeText(note.title?.trim() || 'بدون عنوان');
      toast.show('عنوان کپی شد');
    } catch {
      toast.error('کپی عنوان انجام نشد');
    }
  };

  /** A folder takes its subfolders with it; its notes move to the root. */
  const collectSubtreeIds = (rootId: string): string[] => {
    const ids = [rootId];
    for (let i = 0; i < ids.length; i++) {
      boxes.filter((box) => box.parent_id === ids[i]).forEach((box) => ids.push(box.id));
    }
    return ids;
  };

  const confirmDeleteBox = async () => {
    if (!boxToDelete) return;
    const removedIds = collectSubtreeIds(boxToDelete.id);
    try {
      for (const id of removedIds) {
        await boxRepo.delete(id);
      }
      if (currentFolderId && removedIds.includes(currentFolderId)) {
        setCurrentFolderId(boxToDelete.parent_id ?? null);
      }
      toast.show('پوشه حذف شد، یادداشت‌هایش به ریشه منتقل شدند');
      await loadData();
    } catch (error) {
      console.error('Failed to delete the folder:', error);
      toast.error('حذف پوشه انجام نشد');
    } finally {
      setBoxToDelete(null);
    }
  };

  const toggleFolder = (id: string) => {
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderBox = (box: Box, depth = 0): React.ReactNode => {
    const children = byParent[box.id] || [];
    const folderNotes = notesByBox[box.id] || [];
    const hasChildren = children.length > 0 || folderNotes.length > 0;
    const expanded = expandedIds.has(box.id);
    const activeNoteId = noteEditModalOpen ? editingNote?.id : null;

    return (
      <FolderRow
        key={box.id}
        box={box}
        depth={depth}
        count={counts[box.id] || 0}
        active={currentFolderId === box.id && !activeNoteId}
        expanded={expanded}
        hasChildren={hasChildren}
        onSelect={() => selectFolder(box.id)}
        onToggle={() => toggleFolder(box.id)}
        onCreateChild={() => handleOpenCreateBox(box.id)}
        onEdit={() => {
          setBoxToEdit(box);
          setCreateBoxOpen(true);
        }}
        onDelete={() => setBoxToDelete(box)}
      >
        {children.map((child) => renderBox(child, depth + 1))}

        {folderNotes.map((note) => (
          <FolderNoteRow
            key={note.id}
            note={note}
            depth={depth}
            active={activeNoteId === note.id}
            onOpen={() => openNote(note)}
            onTogglePin={() => void togglePin(note)}
            onDuplicate={() => void duplicateNote(note)}
            onCopyTitle={() => void copyNoteTitle(note)}
            onDelete={() => void deleteNote(note)}
          />
        ))}
      </FolderRow>
    );
  };

  const roots = byParent.root || [];

  return (
    <>
      <div className="flex flex-col gap-0.5">
        {showAll && (
          <button
            type="button"
            onClick={() => selectFolder('all_notes')}
            className={cn(
              'flex h-8 min-w-0 items-center gap-2 rounded-[7px] px-2 text-[13px] transition-colors',
              currentFolderId === 'all_notes'
                ? 'bg-foreground/[0.065] text-foreground'
                : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
            )}
          >
            <Layers className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-right">همه یادداشت‌ها</span>
            <span className="shrink-0 text-[11px] tabular-nums text-subtle">
              {toPersianDigits(notes.length)}
            </span>
          </button>
        )}

        {roots.length === 0 ? (
          <p className="px-2 py-1.5 text-[12px] leading-5 text-subtle">هنوز پوشه‌ای نساخته‌ای.</p>
        ) : (
          roots.map((box) => renderBox(box))
        )}
      </div>

      <DeleteConfirmSheet
        isOpen={Boolean(boxToDelete)}
        title="حذف پوشه"
        itemTitle={boxToDelete?.title}
        description="زیرپوشه‌های این پوشه هم حذف می‌شوند. یادداشت‌های داخل آن‌ها پاک نمی‌شوند و به ریشه منتقل می‌شوند."
        confirmLabel="حذف پوشه"
        onConfirm={confirmDeleteBox}
        onClose={() => setBoxToDelete(null)}
      />
    </>
  );
};
