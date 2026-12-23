import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { getOverlayPortalTarget } from '@/lib/overlayLayer';
import type { Tag } from '@/types/models';
import { tagRepo } from '@/repositories';
import { PickerPopover, type PickerAnchor } from './PickerPopover';
import { TagGlyph } from '@/components/tags/TagGlyph';
import { getTagColor, TAG_COLOR_PRESETS } from '@/components/tags/tagTheme';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { notifyDataChanged } from '@/lib/ai/refresh';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import {
  RiAddLine,
  RiCheckLine,
  RiCloseLine,
  RiHashtag,
  RiMoreLine,
  RiSearchLine,
} from '@remixicon/react';

interface TagPickerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  variant?: 'sheet' | 'popover';
  anchorRect?: PickerAnchor | null;
  /** Lets a note or task refresh its local tag map after a quick edit. */
  onTagUpdated?: (tag: Tag) => void;
}

/** Marks tags. A new name is created and assigned immediately, with defaults. */
export const TagPickerSheet: React.FC<TagPickerSheetProps> = ({
  isOpen,
  onClose,
  selectedTagIds,
  onToggleTag,
  variant = 'sheet',
  anchorRect = null,
  onTagUpdated,
}) => {
  const [tags, setTags] = useState<Tag[]>([]);
  const [search, setSearch] = useState('');
  const [isClosing, setIsClosing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftColor, setDraftColor] = useState(TAG_COLOR_PRESETS[0].id);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsClosing(false);
    void loadTags();
  }, [isOpen]);

  const loadTags = async () => {
    const all = await tagRepo.listAll();
    setTags(all);
  };

  const handleClose = () => {
    if (isClosing) return;
    setEditingTagId(null);
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 200);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isClosing]);

  const normalizedSearch = search.trim().replace(/^#/, '').toLowerCase();
  const filteredTags = useMemo(() => {
    if (!normalizedSearch) {
      return [...tags].sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          a.name.localeCompare(b.name, 'fa')
      );
    }
    return tags.filter(
      (tag) =>
        tag.name.toLowerCase().includes(normalizedSearch) ||
        (tag.description || '').toLowerCase().includes(normalizedSearch)
    );
  }, [tags, normalizedSearch]);

  const exactMatch = tags.some((tag) => tag.name.toLowerCase() === normalizedSearch);
  const showCreate = normalizedSearch.length > 0 && !exactMatch;

  /**
   * A typed name becomes a real tag on the spot and is assigned to the note or
   * task. It starts with no description and no cover; the colour falls back to
   * the theme-aware neutral in TagChip.
   */
  const createAndAssign = async () => {
    const cleanName = search.trim().replace(/^#/, '').trim();
    if (!cleanName || creating) return;

    const existing = tags.find(
      (tag) => tag.name.toLocaleLowerCase('fa') === cleanName.toLocaleLowerCase('fa')
    );
    if (existing) {
      if (!selectedTagIds.includes(existing.id)) onToggleTag(existing.id);
      setSearch('');
      return;
    }

    setCreating(true);
    try {
      const saved = await tagRepo.getOrCreate(cleanName, 'manual');
      setTags((current) =>
        current.some((tag) => tag.id === saved.id) ? current : [...current, saved]
      );
      if (!selectedTagIds.includes(saved.id)) onToggleTag(saved.id);
      onTagUpdated?.(saved);
      notifyDataChanged();
      setSearch('');
    } catch (error) {
      console.error('Failed to create and assign the tag:', error);
      toast.error('ساختن برچسب انجام نشد');
    } finally {
      setCreating(false);
    }
  };

  const openInlineEditor = (tag: Tag) => {
    setEditingTagId(tag.id);
    setDraftName(tag.name);
    setDraftColor(getTagColor(tag).id);
    setEditError('');
    setSavingEdit(false);
  };

  const saveInlineEditor = async () => {
    if (!editingTagId) return;
    const cleanName = draftName.trim().replace(/^#/, '').trim();
    if (!cleanName) {
      setEditError('نام برچسب را بنویس.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      const saved = await tagRepo.update(editingTagId, {
        name: cleanName,
        color: draftColor,
      });
      notifyDataChanged();
      setTags((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      onTagUpdated?.(saved);
      setEditingTagId(null);
    } catch (error) {
      console.error('Failed to update the tag inline:', error);
      const message = error instanceof Error ? error.message : '';
      if (message === 'duplicate-tag') {
        setEditError('برچسبی با همین نام هست.');
      } else {
        toast.error('ذخیرهٔ برچسب انجام نشد');
      }
    } finally {
      setSavingEdit(false);
    }
  };

  if (!isOpen && !isClosing) return null;

  const isPopover = variant === 'popover';

  const panelBody = (
    <>
      {!isPopover && (
        <div className="mx-auto mb-2 h-1 w-10 shrink-0 cursor-grab rounded-full bg-muted-foreground/30" />
      )}

      <div className="mb-2 flex shrink-0 items-center justify-between border-b border-border/60 pb-2 dark:border-white/10">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold text-foreground sm:text-sm">برچسب‌ها</h3>
          {selectedTagIds.length > 0 && (
            <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {selectedTagIds.length} انتخاب‌شده
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="flex size-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:hover:bg-white/10"
        >
          <RiCloseLine className="size-4" />
        </button>
      </div>

      <div className="mb-2.5 flex shrink-0 items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 dark:border-white/10 dark:bg-white/5">
        <RiSearchLine className="size-4 shrink-0 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void createAndAssign();
          }}
          placeholder="جستجو یا ساختن برچسب…"
          className="w-full min-w-0 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
          autoFocus
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="cursor-pointer p-0.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            <RiCloseLine className="size-3.5" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pe-0.5">
        {showCreate && (
          <button
            type="button"
            onClick={() => void createAndAssign()}
            disabled={creating}
            className="mb-2 flex w-full cursor-pointer items-center gap-3 rounded-xl border border-dashed border-foreground/25 bg-foreground/[0.03] p-2.5 text-right transition-colors hover:bg-foreground/[0.06] disabled:opacity-60"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.06] text-foreground">
              <RiAddLine className="size-4" />
            </span>
            <span className="min-w-0 text-right">
              <span className="block truncate text-xs font-semibold text-foreground">
                ساختن «{search.trim()}»
              </span>
              <span className="mt-0.5 block text-[10.5px] text-muted-foreground">
                {creating ? 'در حال ساختن…' : 'فوراً ساخته و اضافه می‌شود'}
              </span>
            </span>
          </button>
        )}

        {filteredTags.map((tag) => {
          const isSelected = selectedTagIds.includes(tag.id);
          const color = getTagColor(tag);
          return (
            <div
              key={tag.id}
              className={cn(
                'flex items-center gap-1 rounded-xl border p-1 transition',
                isSelected ? cn(color.border, color.tint) : 'border-border/60 dark:border-white/10'
              )}
            >
              <button
                type="button"
                onClick={() => onToggleTag(tag.id)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1.5 text-right transition-colors hover:bg-foreground/[0.03]"
              >
                <TagGlyph tag={tag} size="sm" />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      'block truncate text-xs font-semibold',
                      isSelected ? color.text : 'text-foreground'
                    )}
                  >
                    {tag.name}
                  </span>
                  {tag.description && (
                    <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                      {tag.description}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full', color.tint, color.text)}>
                    <RiCheckLine className="size-3.5" />
                  </span>
                )}
              </button>
              <Popover
                open={editingTagId === tag.id}
                onOpenChange={(open) => {
                  if (open) openInlineEditor(tag);
                  else if (editingTagId === tag.id) setEditingTagId(null);
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    title="تنظیم سریع نام و رنگ"
                    aria-label={`تنظیم سریع ${tag.name}`}
                    className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground/60 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                  >
                    <RiMoreLine className="size-4" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  side="bottom"
                  sideOffset={6}
                  className="w-60 rounded-xl border-border/70 bg-popover p-3 font-sans text-popover-foreground"
                  style={{ zIndex: 700 }}
                  onClick={(event) => event.stopPropagation()}
                >
                  <p className="text-[10px] font-medium tracking-wide text-subtle">تنظیم سریع</p>
                  <div className="mt-1.5 flex h-9 items-center gap-1.5 rounded-lg border border-border/60 bg-background px-2">
                    <RiHashtag
                      className="size-3.5 shrink-0"
                      style={{ color: TAG_COLOR_PRESETS.find((item) => item.id === draftColor)?.dot }}
                    />
                    <input
                      autoFocus
                      value={draftName}
                      onChange={(event) => setDraftName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void saveInlineEditor();
                        }
                      }}
                      placeholder="نام برچسب"
                      className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-foreground outline-none placeholder:text-muted-foreground/50"
                    />
                  </div>
                  <div className="mt-2.5 grid grid-cols-7 gap-1">
                    {TAG_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.name}
                        aria-label={preset.name}
                        aria-pressed={draftColor === preset.id}
                        onClick={() => setDraftColor(preset.id)}
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-105',
                          draftColor === preset.id
                            ? 'border-foreground/70'
                            : 'border-transparent'
                        )}
                      >
                        <span
                          className="size-4 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                          style={{ backgroundColor: preset.dot }}
                        />
                      </button>
                    ))}
                  </div>
                  {editError && (
                    <p className="mt-1.5 text-[10.5px] text-destructive">{editError}</p>
                  )}
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void saveInlineEditor()}
                      disabled={savingEdit}
                      className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-foreground text-[11px] font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <RiCheckLine className="size-3.5" />
                      {savingEdit ? 'ذخیره…' : 'ذخیره'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTagId(null)}
                      className="h-8 rounded-lg px-2.5 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      انصراف
                    </button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          );
        })}

        {filteredTags.length === 0 && !showCreate && (
          <div className="py-8 text-center">
            <RiHashtag className="mx-auto size-5 text-muted-foreground/40" />
            <p className="mt-2 text-xs text-muted-foreground">برچسبی پیدا نشد</p>
          </div>
        )}
      </div>

      <div className="mt-1 shrink-0 border-t border-border/60 pt-3 dark:border-white/10">
        <button
          type="button"
          onClick={handleClose}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-foreground py-2.5 text-xs font-bold text-background shadow-xs transition hover:opacity-90"
        >
          <RiCheckLine className="size-4" />
          <span>تأیید و بازگشت</span>
        </button>
      </div>
    </>
  );

  if (isPopover) {
    return (
      <PickerPopover anchorRect={anchorRect} onClose={onClose} width={340}>
        <div className="flex max-h-[min(60vh,480px)] w-full flex-col px-3.5 pb-3.5 pt-3" dir="rtl">
          {panelBody}
        </div>
      </PickerPopover>
    );
  }

  const portalTarget = getOverlayPortalTarget();
  if (!portalTarget) return null;

  return createPortal(
    <div
      className={cn(
        'absolute inset-0 z-[80] flex select-none flex-col justify-end bg-black/65 backdrop-blur-xs',
        isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
      )}
      onClick={handleClose}
      dir="rtl"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={cn(
          'relative flex max-h-[80%] w-full flex-col rounded-t-[28px] border-t border-border/80 bg-card px-5 pb-6 pt-3 text-right font-sans text-card-foreground shadow-2xl dark:border-white/10',
          isClosing ? 'animate-sheet-down' : 'animate-sheet-up'
        )}
        dir="rtl"
      >
        {panelBody}
      </div>
    </div>,
    portalTarget
  );
};
