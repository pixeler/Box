import React from 'react';
import {
  RiDeleteBinLine,
  RiEditLine,
  RiFolderAddLine,
  RiFolderOpenLine,
  RiMoreLine,
} from '@remixicon/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  noteMenuContentClass,
  noteMenuDangerClass,
  noteMenuItemClass,
} from './noteMenu';
import { cn } from '@/lib/utils';

interface FolderTileProps {
  title: string;
  countLabel: string;
  thumbnail: React.ReactNode;
  onOpen: () => void;
  onCreateSubfolder?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  isDropTarget?: boolean;
  onDragStartFolder?: (e: React.DragEvent) => void;
  onDragOverItem?: (e: React.DragEvent) => void;
  onDragLeaveItem?: () => void;
  onDropItem?: (e: React.DragEvent) => void;
}

/**
 * Minimal file-explorer folder row/tile: box icon, folder name, subtle count,
 * drag-and-drop support for both notes and subfolders, and hover menu.
 */
export const FolderTile: React.FC<FolderTileProps> = ({
  title,
  countLabel,
  thumbnail,
  onOpen,
  onCreateSubfolder,
  onEdit,
  onDelete,
  isDropTarget = false,
  onDragStartFolder,
  onDragOverItem,
  onDragLeaveItem,
  onDropItem,
}) => (
  <div
    role="button"
    tabIndex={0}
    title={title}
    draggable={Boolean(onDragStartFolder)}
    onDragStart={onDragStartFolder}
    onClick={onOpen}
    onKeyDown={(e) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen();
      }
    }}
    onDragOver={onDragOverItem}
    onDragLeave={onDragLeaveItem}
    onDrop={onDropItem}
    className={cn(
      'folder-tile group/folder relative flex h-12 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[14px] border px-2.5 text-right outline-none transition-colors select-none focus-visible:ring-2 focus-visible:ring-ring',
      isDropTarget
        ? 'border-primary/60 bg-primary/10 ring-2 ring-primary/20'
        : 'border-border/50 bg-card hover:border-border hover:bg-secondary/45'
    )}
  >
    <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-secondary/45 p-0.5">
      {thumbnail}
    </span>

    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
      {title}
    </span>

    {countLabel && (
      <span className="shrink-0 text-[11px] tabular-nums text-subtle group-hover/folder:hidden">
        {countLabel}
      </span>
    )}

    {(onCreateSubfolder || onEdit || onDelete) && (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`گزینه‌های ${title}`}
            onClick={(e) => e.stopPropagation()}
            className="hidden size-7 shrink-0 items-center justify-center rounded-full text-subtle transition-colors hover:bg-secondary hover:text-foreground focus-visible:flex group-hover/folder:flex data-[state=open]:flex"
          >
            <RiMoreLine className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={6}
          className={`${noteMenuContentClass} w-44`}
          onClick={(e) => e.stopPropagation()}
        >
          <DropdownMenuItem className={noteMenuItemClass} onClick={onOpen}>
            <RiFolderOpenLine className="size-3.5 text-muted-foreground" />
            <span>باز کردن</span>
          </DropdownMenuItem>
          {onCreateSubfolder && (
            <DropdownMenuItem className={noteMenuItemClass} onClick={onCreateSubfolder}>
              <RiFolderAddLine className="size-3.5 text-muted-foreground" />
              <span>زیرپوشه</span>
            </DropdownMenuItem>
          )}
          {onEdit && (
            <DropdownMenuItem className={noteMenuItemClass} onClick={onEdit}>
              <RiEditLine className="size-3.5 text-muted-foreground" />
              <span>ویرایش</span>
            </DropdownMenuItem>
          )}
          {onDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className={`${noteMenuItemClass} ${noteMenuDangerClass}`}
                onClick={onDelete}
              >
                <RiDeleteBinLine className="size-3.5" />
                <span>حذف</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    )}
  </div>
);
