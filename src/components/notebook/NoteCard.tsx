import React from 'react';
import type { Note, Tag, Box } from '@/types/models';
import {
  RiPushpin2Fill,
  RiPushpin2Line,
  RiMoreLine,
  RiEditLine,
  RiFolderTransferLine,
  RiFileCopyLine,
  RiDeleteBinLine,
  RiPaletteLine,
  RiFolderLine,
} from '@remixicon/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { stripMarkdownForPreview } from '@/lib/markdown';
import {
  getNoteColorPreset,
  NOTE_COLOR_PRESETS,
  formatNoteDate,
  resolveNoteMedia,
} from './noteTheme';
import { NOTE_ICON_BY_ID } from './noteIconData';
import { getTagColor } from '@/components/tags/tagTheme';
import {
  noteMenuContentClass,
  noteMenuDangerClass,
  noteMenuItemClass,
  noteMenuSeparatorClass,
} from './noteMenu';

interface NoteCardProps {
  note: Note;
  index?: number;
  box?: Box | null;
  tagsMap: Record<string, Tag>;
  /** Show the box badge in the footer, e.g. in the flat Notes gallery. */
  showBoxPath?: boolean;
  /** Highlight the card when this note is currently open in the side-peek panel. */
  selected?: boolean;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onTogglePin: () => void;
  onMoveToBox: () => void;
  onChangeColor: (colorId: string) => void;
  onDragStart?: (e: React.DragEvent) => void;
}

/**
 * Editorial gallery note card inspired by Woday:
 * rounded inset cover banner, icon + title, 2-line preview,
 * relative time, and colored tag/box chips.
 */
export const NoteCard: React.FC<NoteCardProps> = ({
  note,
  index = 0,
  box,
  tagsMap,
  showBoxPath = false,
  selected = false,
  onClick,
  onEdit,
  onDelete,
  onDuplicate,
  onTogglePin,
  onMoveToBox,
  onChangeColor,
  onDragStart,
}) => {
  const isPinned = !!note.pinned;
  const NoteIcon = note.icon ? NOTE_ICON_BY_ID[note.icon]?.Icon || null : null;

  const resolvedCover = resolveNoteMedia(note.cover);
  const hasCoverBanner = Boolean(resolvedCover);
  const hasCustomColor = !hasCoverBanner && Boolean(note.color && note.color !== 'default');
  const preset = hasCustomColor ? getNoteColorPreset(note.color, index) : null;

  const title = note.title?.trim() || 'بدون عنوان';
  const rawBody = note.body?.trim() || note.description?.trim() || '';
  const cleanPreview = stripMarkdownForPreview(
    rawBody.startsWith(title) ? rawBody.slice(title.length).trim() : rawBody
  );

  const noteTags = (note.tag_ids || [])
    .map((id) => tagsMap[id])
    .filter((t): t is Tag => Boolean(t));

  const cardThemeClass = selected
    ? 'border-foreground/35 bg-secondary/55 ring-1 ring-foreground/20 shadow-sm'
    : preset
    ? `${preset.lightBg} ${preset.lightBorder} ${preset.darkBg} ${preset.darkBorder}`
    : 'border-border/55 bg-card/90 hover:border-border hover:bg-card';

  const titleThemeClass = preset
    ? `${preset.lightText} ${preset.darkText}`
    : 'text-foreground';

  const bodyThemeClass = preset
    ? `${preset.lightSubtext} ${preset.darkSubtext}`
    : 'text-muted-foreground';

  const onCardKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`یادداشت ${title}`}
      aria-pressed={selected}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', note.id);
        e.dataTransfer.setData('text/note-id', note.id);
        e.dataTransfer.effectAllowed = 'move';
        if (onDragStart) onDragStart(e);
      }}
      onClick={onClick}
      onKeyDown={onCardKeyDown}
      className={`note-tile group/note relative flex min-h-[188px] w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border p-2.5 text-right transition duration-150 outline-none select-none hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(15,15,13,0.08)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:shadow-none ${cardThemeClass}`}
      dir="rtl"
    >
      {hasCoverBanner && (
        <div
          className={`mb-2.5 h-24 w-full shrink-0 overflow-hidden rounded-xl bg-secondary ${
            resolvedCover?.className ?? ''
          }`}
          style={resolvedCover?.style}
        >
          {resolvedCover?.imageUrl && (
            <img
              src={resolvedCover.imageUrl}
              alt=""
              aria-hidden="true"
              loading="lazy"
              draggable={false}
              className="h-full w-full object-cover transition-transform duration-300 group-hover/note:scale-[1.03]"
            />
          )}
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col px-0.5">
        <div className="flex items-start gap-1.5">
          {note.icon && (
            <span
              className="mt-0.5 shrink-0 text-[14px] leading-5 text-muted-foreground"
              aria-hidden="true"
            >
              {NoteIcon ? <NoteIcon className="size-3.5" /> : note.icon}
            </span>
          )}

          <h3
            className={`line-clamp-1 min-w-0 flex-1 break-words text-[13.5px] font-semibold leading-[1.55] ${titleThemeClass}`}
          >
            {title}
          </h3>

          {isPinned && (
            <span className="mt-0.5 shrink-0 text-muted-foreground" title="پین‌شده">
              <RiPushpin2Fill className="size-3.5" />
            </span>
          )}
        </div>

        {cleanPreview ? (
          <p
            className={`mt-1 line-clamp-2 break-words text-[11.5px] leading-[1.7] ${bodyThemeClass}`}
          >
            {cleanPreview}
          </p>
        ) : (
          <p className="mt-1 text-[11px] text-muted-foreground/45">بدون متن…</p>
        )}

        <div className="mt-auto pt-2.5">
          <div className="flex flex-wrap items-center gap-1">
            <span
              className={`text-[10.5px] leading-4 ${
                preset ? `${preset.lightSubtext} ${preset.darkSubtext}` : 'text-muted-foreground/80'
              }`}
            >
              {formatNoteDate(note.updated_at || note.created_at)}
            </span>

            {showBoxPath && box && (
              <span className="inline-flex max-w-[110px] items-center gap-0.5 truncate rounded-md bg-secondary/80 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                <RiFolderLine className="size-2.5 shrink-0 opacity-75" />
                <span className="truncate">{box.title}</span>
              </span>
            )}

            {noteTags.slice(0, 2).map((tag) => {
              const color = getTagColor(tag);
              return (
                <span
                  key={tag.id}
                  className={`inline-flex max-w-[96px] items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium ${color.tint} ${color.text}`}
                >
                  <span className="truncate">{tag.name}</span>
                </span>
              );
            })}
            {noteTags.length > 2 && (
              <span className="text-[10px] text-muted-foreground">
                +{noteTags.length - 2}
              </span>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`گزینه‌های یادداشت ${title}`}
                  title="گزینه‌های یادداشت"
                  onClick={(e) => e.stopPropagation()}
                  className="ms-auto flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 opacity-0 outline-none transition-all hover:bg-foreground/5 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/note:opacity-100 max-md:opacity-100"
                >
                  <RiMoreLine className="size-3.5" />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className={noteMenuContentClass}
                onClick={(e) => e.stopPropagation()}
              >
                <DropdownMenuItem className={noteMenuItemClass} onClick={onEdit}>
                  <RiEditLine className="size-3.5 text-muted-foreground" />
                  <span>باز کردن تمام‌صفحه</span>
                </DropdownMenuItem>

                <DropdownMenuItem className={noteMenuItemClass} onClick={onMoveToBox}>
                  <RiFolderTransferLine className="size-3.5 text-muted-foreground" />
                  <span>انتقال به باکس...</span>
                </DropdownMenuItem>

                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className={noteMenuItemClass}>
                    <RiPaletteLine className="size-3.5 text-muted-foreground" />
                    <span>رنگ کارت</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-44 rounded-xl border border-border/70 bg-popover p-2 shadow-xl">
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeColor('default')}
                        className={`flex size-6 items-center justify-center rounded-full border bg-card text-[10px] font-bold text-muted-foreground transition-transform hover:scale-105 active:scale-95 ${
                          !hasCustomColor
                            ? 'border-foreground/40 ring-2 ring-foreground/20'
                            : 'border-border'
                        }`}
                        title="پیش‌فرض (بدون رنگ)"
                        aria-label="پیش‌فرض (بدون رنگ)"
                      >
                        ×
                      </button>
                      {NOTE_COLOR_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onChangeColor(p.id)}
                          className={`size-6 rounded-full border border-black/10 transition-transform hover:scale-105 active:scale-95 ${p.lightBg} ${
                            note.color === p.id
                              ? 'ring-2 ring-foreground/40 ring-offset-1 ring-offset-popover'
                              : ''
                          }`}
                          title={p.name}
                          aria-label={p.name}
                          aria-pressed={note.color === p.id}
                        />
                      ))}
                    </div>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                <DropdownMenuItem className={noteMenuItemClass} onClick={onTogglePin}>
                  {isPinned ? (
                    <>
                      <RiPushpin2Line className="size-3.5 text-muted-foreground" />
                      <span>برداشتن سنجاق</span>
                    </>
                  ) : (
                    <>
                      <RiPushpin2Fill className="size-3.5 text-muted-foreground" />
                      <span>پین کردن</span>
                    </>
                  )}
                </DropdownMenuItem>

                <DropdownMenuItem className={noteMenuItemClass} onClick={onDuplicate}>
                  <RiFileCopyLine className="size-3.5 text-muted-foreground" />
                  <span>تکثیر / کپی</span>
                </DropdownMenuItem>

                <DropdownMenuSeparator className={noteMenuSeparatorClass} />

                <DropdownMenuItem
                  className={`${noteMenuItemClass} ${noteMenuDangerClass}`}
                  onClick={onDelete}
                >
                  <RiDeleteBinLine className="size-3.5" />
                  <span>حذف یادداشت</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </article>
  );
};
