import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Note, Tag, Task } from '@/types/models';
import { noteRepo, tagRepo, taskRepo } from '@/repositories';
import { useNotebook } from './NotebookContext';
import { NoteCard } from './NoteCard';
import { MoveNoteModal } from './MoveNoteModal';
import { TagGlyph } from '@/components/tags/TagGlyph';
import { getTagColor, getTagColorId, TAG_COLOR_PRESETS } from '@/components/tags/tagTheme';
import { ViewModeSwitch, type ViewModeSwitchItem } from '@/components/common/ViewModeSwitch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DeleteConfirmSheet } from '@/components/common/DeleteConfirmSheet';
import { QuickCaptureInput } from '@/components/capture/QuickCaptureInput';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { openTagPage } from '@/lib/tagNavigation';
import { useRoute } from '@/lib/router';
import { desktop } from '@/lib/desktop';
import { DATA_CHANGED_EVENT, notifyDataChanged } from '@/lib/ai/refresh';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiCheckboxCircleLine,
  RiFileTextLine,
  RiHashtag,
  RiPushpinFill,
  RiPushpinLine,
  RiSearchLine,
} from '@remixicon/react';

type ItemView = 'all' | 'notes' | 'tasks';

interface TagStats {
  notes: number;
  tasks: number;
}

const SectionTitle: React.FC<{ children: React.ReactNode; count: number; action?: React.ReactNode }> = ({
  children,
  count,
  action,
}) => (
  <div className="mb-2 flex items-baseline gap-1.5">
    <h3 className="text-[12.5px] font-semibold text-foreground">{children}</h3>
    <span className="text-[10.5px] text-subtle">{toPersianDigits(count)}</span>
    {action && <div className="ms-auto">{action}</div>}
  </div>
);

const EmptyLine: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-xl border border-dashed border-border/60 px-4 py-7 text-center text-[11.5px] text-muted-foreground">
    {children}
  </p>
);

/**
 * The one place every # tag lives. A gallery of tags, and one tag's page with
 * its notes and tasks; pinned tags stay at the top.
 */
export const TagsView: React.FC = () => {
  const {
    notes,
    boxes,
    tagsMap,
    boxNotesCountMap,
    setCurrentFolderId,
    setEditingNote,
    setNoteEditModalOpen,
    setNoteViewModeOverride,
    loadData,
  } = useNotebook();
  const { route } = useRoute();
  const selectedTagId = route.tagId ?? null;

  const [tags, setTags] = useState<Tag[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [query, setQuery] = useState('');
  const [itemView, setItemView] = useState<ItemView>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [creating, setCreating] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [noteToMove, setNoteToMove] = useState<Note | null>(null);
  const [composer, setComposer] = useState<'note' | 'task' | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const tagNameInputRef = useRef<HTMLTextAreaElement>(null);
  const tagDescriptionInputRef = useRef<HTMLTextAreaElement>(null);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!desktop) return;
    setHeaderSlot(document.getElementById('app-header-slot'));
  }, []);

  const reload = useCallback(async () => {
    try {
      const [nextTags, nextTasks] = await Promise.all([tagRepo.listAll(), taskRepo.list()]);
      setTags(nextTags);
      setTasks(nextTasks);
    } catch (error) {
      console.error('Failed to load tags:', error);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadData(), reload()]);
  }, [loadData, reload]);

  useEffect(() => {
    void reload();
    window.addEventListener(DATA_CHANGED_EVENT, reload);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, reload);
  }, [reload]);

  useEffect(() => {
    setItemView('all');
    setComposer(null);
  }, [selectedTagId]);

  const counts = useMemo(() => {
    const map = new Map<string, TagStats>();
    const bump = (id: string, key: keyof TagStats) => {
      const current = map.get(id) ?? { notes: 0, tasks: 0 };
      current[key] += 1;
      map.set(id, current);
    };
    notes.forEach((note) => note.tag_ids?.forEach((id) => bump(id, 'notes')));
    tasks.forEach((task) => {
      if (task.status === 'dropped') return;
      task.tag_ids?.forEach((id) => bump(id, 'tasks'));
    });
    return map;
  }, [notes, tasks]);

  const statsFor = useCallback(
    (id: string): TagStats => counts.get(id) ?? { notes: 0, tasks: 0 },
    [counts]
  );

  const sortedTags = useMemo(
    () =>
      [...tags].sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          statsFor(b.id).notes + statsFor(b.id).tasks - (statsFor(a.id).notes + statsFor(a.id).tasks) ||
          a.name.localeCompare(b.name, 'fa')
      ),
    [tags, statsFor]
  );

  const visibleTags = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('fa');
    if (!term) return sortedTags;
    return sortedTags.filter(
      (tag) =>
        tag.name.toLocaleLowerCase('fa').includes(term) ||
        (tag.description || '').toLocaleLowerCase('fa').includes(term)
    );
  }, [sortedTags, query]);

  const activeTag = selectedTagId ? tags.find((tag) => tag.id === selectedTagId) ?? null : null;
  const activeStats = activeTag ? statsFor(activeTag.id) : { notes: 0, tasks: 0 };

  useEffect(() => {
    if (!activeTag) return;
    setNameDraft(activeTag.name);
    setDescriptionDraft(activeTag.description || '');
  }, [activeTag?.id, activeTag?.name, activeTag?.description]);

  useEffect(() => {
    const input = tagNameInputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }, [nameDraft, activeTag?.id]);

  useEffect(() => {
    const input = tagDescriptionInputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }, [descriptionDraft, activeTag?.id]);

  const saveTagName = async () => {
    if (!activeTag) return;
    const clean = nameDraft.trim().replace(/^#/, '').trim();
    if (!clean) {
      setNameDraft(activeTag.name);
      toast.show('نام برچسب را بنویس');
      return;
    }
    if (clean === activeTag.name) {
      setNameDraft(activeTag.name);
      return;
    }
    try {
      await tagRepo.update(activeTag.id, { name: clean });
      notifyDataChanged();
      await reload();
    } catch (error) {
      console.error('Failed to rename the tag:', error);
      setNameDraft(activeTag.name);
      toast.show('این نام قبلاً استفاده شده یا ذخیره نشد');
    }
  };

  const saveTagDescription = async () => {
    if (!activeTag) return;
    const clean = descriptionDraft.trim();
    if (clean === (activeTag.description || '')) return;
    try {
      await tagRepo.update(activeTag.id, { description: clean });
      notifyDataChanged();
      await reload();
    } catch (error) {
      console.error('Failed to save the tag description:', error);
      setDescriptionDraft(activeTag.description || '');
      toast.show('ذخیرهٔ توضیحات انجام نشد');
    }
  };

  const applyTagColor = async (colorId: string) => {
    if (!activeTag) return;
    try {
      await tagRepo.update(activeTag.id, { color: colorId });
      notifyDataChanged();
      await reload();
    } catch (error) {
      console.error('Failed to change the tag colour:', error);
    }
  };

  const taggedNotes = useMemo(
    () =>
      selectedTagId
        ? notes
            .filter((note) => note.tag_ids?.includes(selectedTagId))
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        : [],
    [notes, selectedTagId]
  );

  const taggedTasks = useMemo(
    () =>
      selectedTagId
        ? tasks
            .filter((task) => task.status !== 'dropped' && task.tag_ids?.includes(selectedTagId))
            .sort(
              (a, b) =>
                Number(a.status === 'done') - Number(b.status === 'done') ||
                (a.due_date || '').localeCompare(b.due_date || '')
            )
        : [],
    [tasks, selectedTagId]
  );

  const boxesMap = useMemo(() => {
    const map: Record<string, (typeof boxes)[number]> = {};
    boxes.forEach((box) => (map[box.id] = box));
    return map;
  }, [boxes]);

  const openNote = (note: Note) => {
    setCurrentFolderId(note.box_id ?? null);
    setEditingNote(note);
    setNoteViewModeOverride('fullscreen');
    setNoteEditModalOpen(true);
  };

  const togglePin = async (tag: Tag) => {
    try {
      await tagRepo.update(tag.id, { pinned: !tag.pinned });
      notifyDataChanged();
      await reload();
    } catch (error) {
      console.error('Failed to pin the tag:', error);
    }
  };

  const duplicateNote = async (note: Note) => {
    try {
      await noteRepo.duplicate(note.id);
      await refreshAll();
    } catch (error) {
      console.error('Failed to duplicate the note:', error);
    }
  };

  const toggleNotePin = async (note: Note) => {
    try {
      await noteRepo.update(note.id, { pinned: !note.pinned });
      await refreshAll();
    } catch (error) {
      console.error('Failed to pin the note:', error);
    }
  };

  const changeNoteColor = async (note: Note, colorId: string) => {
    try {
      await noteRepo.update(note.id, { color: colorId });
      await refreshAll();
    } catch (error) {
      console.error('Failed to change the note color:', error);
    }
  };

  const deleteNote = async () => {
    const note = noteToDelete;
    if (!note) return;
    try {
      await noteRepo.softDelete(note.id);
      await refreshAll();
    } catch (error) {
      console.error('Failed to delete the note:', error);
    }
  };

  const openCreateTag = () => {
    setNewTagName('');
    setCreateOpen(true);
  };

  const createTag = async () => {
    const cleanName = newTagName.trim().replace(/^#/, '').trim();
    if (!cleanName || creating) return;
    setCreating(true);
    try {
      const saved = await tagRepo.create({ name: cleanName, source: 'manual' });
      notifyDataChanged();
      setCreateOpen(false);
      setNewTagName('');
      await reload();
      openTagPage(saved.id);
    } catch (error) {
      console.error('Failed to create the tag:', error);
      toast.show(
        error instanceof Error && error.message === 'duplicate-tag'
          ? 'برچسبی با همین نام هست'
          : 'ساختن برچسب انجام نشد'
      );
    } finally {
      setCreating(false);
    }
  };

  const pinnedTags = visibleTags.filter((tag) => tag.pinned);
  const restTags = visibleTags.filter((tag) => !tag.pinned);

  const tagCard = (tag: Tag) => {
    const color = getTagColor(tag);
    const stats = statsFor(tag.id);
    return (
      <article
        key={tag.id}
        className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 transition-all hover:-translate-y-0.5 hover:border-border hover:bg-card hover:shadow-[0_16px_38px_-24px_rgba(0,0,0,0.5)]"
      >
        <button
          type="button"
          onClick={() => openTagPage(tag.id)}
          className="flex flex-col text-right outline-none"
        >
          <div className={cn('relative h-[70px] w-full shrink-0 overflow-hidden', color.tint)}>
            <RiHashtag
              aria-hidden="true"
              className={cn('absolute -left-2 -top-3 size-20 opacity-[0.06]', color.text)}
            />
            <span className="absolute bottom-2 right-3 rounded-lg bg-background/90 p-1 shadow-sm backdrop-blur">
              <TagGlyph tag={tag} size="sm" framed={false} />
            </span>
          </div>

          <div className="flex min-w-0 flex-col gap-1 p-3.5">
            <span className="truncate text-[13px] font-semibold text-foreground">{tag.name}</span>
            <span className="line-clamp-2 min-h-[32px] text-[10.5px] leading-4 text-muted-foreground">
              {tag.description?.trim() || 'بدون توضیح'}
            </span>
            <span className="mt-1 flex items-center gap-1.5 text-[10px] text-subtle">
              <span className={cn('rounded-full px-1.5 py-0.5', color.tint, color.text)}>
                {toPersianDigits(stats.notes)} یادداشت
              </span>
              <span className="rounded-full bg-foreground/[0.05] px-1.5 py-0.5">
                {toPersianDigits(stats.tasks)} کار
              </span>
            </span>
          </div>
        </button>

        <div className="absolute left-2 top-2 z-10 flex items-center gap-1 rounded-lg bg-background/85 p-0.5 shadow-sm backdrop-blur">
          <button
            type="button"
            onClick={() => void togglePin(tag)}
            title={tag.pinned ? 'برداشتن پین' : 'پین کردن'}
            aria-label={tag.pinned ? 'برداشتن پین' : 'پین کردن'}
            aria-pressed={Boolean(tag.pinned)}
            className={cn(
              'flex size-6 items-center justify-center rounded-md transition-colors',
              tag.pinned
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            {tag.pinned ? <RiPushpinFill className="size-3.5" /> : <RiPushpinLine className="size-3.5" />}
          </button>
        </div>
      </article>
    );
  };

  const noteCard = (note: Note, index: number, className?: string) => (
    <div key={note.id} className={className}>
      <NoteCard
        note={note}
        index={index}
        box={note.box_id ? boxesMap[note.box_id] ?? null : null}
        tagsMap={tagsMap}
        showBoxPath
        onClick={() => openNote(note)}
        onEdit={() => openNote(note)}
        onDelete={() => setNoteToDelete(note)}
        onDuplicate={() => void duplicateNote(note)}
        onTogglePin={() => void toggleNotePin(note)}
        onMoveToBox={() => setNoteToMove(note)}
        onChangeColor={(colorId) => void changeNoteColor(note, colorId)}
      />
    </div>
  );

  const notesBlock = (horizontal: boolean) => (
    <section>
      <SectionTitle count={taggedNotes.length}>یادداشت‌ها</SectionTitle>
      {taggedNotes.length === 0 ? (
        <EmptyLine>یادداشتی این برچسب را ندارد. در متن یادداشت #بنویس یا از دکمهٔ برچسب کنار عنوان استفاده کن.</EmptyLine>
      ) : horizontal ? (
        <div className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
          {taggedNotes.map((note, index) =>
            noteCard(note, index, 'w-[164px] shrink-0 snap-start sm:w-[176px]')
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(156px,1fr))] gap-3">
          {taggedNotes.map((note, index) => noteCard(note, index))}
        </div>
      )}
    </section>
  );

  const tasksBlock = () => (
    <section>
      <SectionTitle count={taggedTasks.length}>کارها</SectionTitle>
      {taggedTasks.length === 0 ? (
        <EmptyLine>کاری این برچسب را ندارد. از دکمهٔ + یک کار با همین برچسب بساز.</EmptyLine>
      ) : (
        <div className="flex flex-col">
          {taggedTasks.map((task, index) => (
            <TaskItemRow
              key={task.id}
              task={task}
              tagsMap={tagsMap}
              onStatusChanged={() => void refreshAll()}
              isLast={index === taggedTasks.length - 1}
            />
          ))}
        </div>
      )}
    </section>
  );

  const itemViews: ViewModeSwitchItem<ItemView>[] = [
    {
      key: 'all',
      label: 'همه',
      icon: RiHashtag,
      badge: toPersianDigits(activeStats.notes + activeStats.tasks),
    },
    {
      key: 'notes',
      label: 'یادداشت‌ها',
      icon: RiFileTextLine,
      badge: toPersianDigits(activeStats.notes),
    },
    {
      key: 'tasks',
      label: 'کارها',
      icon: RiCheckboxCircleLine,
      badge: toPersianDigits(activeStats.tasks),
    },
  ];

  const tagTitlebar = activeTag ? (
    <div className="flex min-w-0 flex-1 items-center gap-1" dir="rtl">
      <nav
        aria-label="مسیر برچسب"
        className="flex min-w-0 items-center gap-0.5 text-[12px] text-muted-foreground"
      >
        <button
          type="button"
          onClick={() => openTagPage(null)}
          className="shrink-0 rounded px-1 py-0.5 transition-colors hover:text-foreground"
        >
          برچسب‌ها
        </button>
        <span aria-hidden="true" className="shrink-0 text-muted-foreground/30">
          ‹
        </span>
        <span className="truncate px-1 py-0.5 text-foreground">#{activeTag.name}</span>
      </nav>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title="اکشن‌های برچسب"
            aria-label="اکشن‌های برچسب"
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <RiArrowDownSLine className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={6} className="w-52 p-1" style={{ zIndex: 700 }}>
          <DropdownMenuItem onClick={() => setComposer('note')}>
            <RiFileTextLine className="size-3.5 text-muted-foreground" />
            <span>یادداشت جدید</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setComposer('task')}>
            <RiCheckboxCircleLine className="size-3.5 text-muted-foreground" />
            <span>کار جدید</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void togglePin(activeTag)}>
            {activeTag.pinned ? (
              <RiPushpinFill className="size-3.5 text-amber-500" />
            ) : (
              <RiPushpinLine className="size-3.5 text-muted-foreground" />
            )}
            <span>{activeTag.pinned ? 'برداشتن پین' : 'پین کردن'}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <span className={cn('me-1.5 size-3 rounded-full', getTagColor(activeTag).tint)} />
              <span>رنگ برچسب</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64 p-2" style={{ zIndex: 710 }}>
              <div className="grid grid-cols-7 gap-1">
                {TAG_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.name}
                    aria-label={preset.name}
                    aria-pressed={getTagColorId(activeTag) === preset.id}
                    onClick={() => void applyTagColor(preset.id)}
                    className={cn(
                      'flex size-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-105',
                      getTagColorId(activeTag) === preset.id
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
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="min-w-0 flex-1" />
    </div>
  ) : null;

  return (
    <div className="flex h-full w-full select-none flex-col overflow-hidden font-sans" dir="rtl">
      {desktop && headerSlot && tagTitlebar && createPortal(tagTitlebar, headerSlot)}

      {!activeTag && (
        <div className="w-full shrink-0 px-5 pt-10 sm:px-6 sm:pt-12">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-medium tracking-wide text-subtle">سازمان‌دهی</p>
              <h1 className="mt-0.5 font-darvish text-[22px] font-semibold leading-8 text-foreground sm:text-[24px]">
                برچسب‌ها
              </h1>
              <p className="mt-1 text-[12px] leading-6 text-subtle">
                {tags.length === 0
                  ? 'یک مفهوم مشترک بین یادداشت‌ها و کارها'
                  : `${toPersianDigits(tags.length)} برچسب · ${toPersianDigits(
                      notes.length
                    )} یادداشت · ${toPersianDigits(tasks.length)} کار`}
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateTag}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3 text-[12px] font-semibold text-background transition-opacity hover:opacity-90"
            >
              <RiAddLine className="size-4" />
              برچسب جدید
            </button>
          </div>

          <div className="mt-4 flex h-9 w-full items-center gap-1.5 rounded-lg border border-border/70 bg-background px-2.5 sm:w-64">
            <RiSearchLine className="size-3.5 shrink-0 text-subtle" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="جستجوی برچسب"
              aria-label="جستجوی برچسب"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-foreground outline-none placeholder:text-subtle"
            />
          </div>

          {createOpen && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void createTag();
              }}
              className="mt-2 flex w-full max-w-sm items-center gap-1.5 rounded-xl border border-border/70 bg-background p-1.5"
            >
              <RiHashtag className="ms-1 size-3.5 shrink-0 text-subtle" />
              <input
                autoFocus
                value={newTagName}
                onChange={(event) => setNewTagName(event.target.value)}
                placeholder="نام برچسب تازه"
                aria-label="نام برچسب تازه"
                className="min-w-0 flex-1 bg-transparent px-1 text-[12px] text-foreground outline-none placeholder:text-subtle"
              />
              <button
                type="submit"
                disabled={creating || !newTagName.trim()}
                className="h-7 rounded-lg bg-foreground px-2.5 text-[10.5px] font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {creating ? 'ساختن…' : 'ساختن'}
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-7 rounded-lg px-2 text-[10.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                انصراف
              </button>
            </form>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        <div className="mx-auto w-full px-5 pb-24 pt-5 sm:px-6">
          {activeTag ? (
            <div className="flex flex-col gap-4">                <div className={cn('flex items-center gap-1', desktop && 'hidden')}>
                  <div className="min-w-0 flex-1" />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="افزودن یادداشت یا کار با این برچسب"
                      title="افزودن"
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
                    >
                      <RiAddLine className="size-[18px]" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem className="gap-2" onClick={() => setComposer('note')}>
                      <RiFileTextLine className="size-3.5 text-muted-foreground" />
                      <span>یادداشت جدید</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem className="gap-2" onClick={() => setComposer('task')}>
                      <RiCheckboxCircleLine className="size-3.5 text-muted-foreground" />
                      <span>کار جدید</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  type="button"
                  onClick={() => void togglePin(activeTag)}
                  title={activeTag.pinned ? 'برداشتن پین' : 'پین کردن'}
                  aria-label={activeTag.pinned ? 'برداشتن پین' : 'پین کردن'}
                  aria-pressed={Boolean(activeTag.pinned)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-md transition-colors',
                    activeTag.pinned
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground'
                  )}
                >
                  {activeTag.pinned ? (
                    <RiPushpinFill className="size-[18px]" />
                  ) : (
                    <RiPushpinLine className="size-[18px]" />
                  )}
                </button>
              </div>

              <div className="relative">
                <div className="relative z-10 px-1 pt-0.5 sm:px-2">
                      <div className="flex items-center gap-2">
                      <Popover open={colorPickerOpen} onOpenChange={setColorPickerOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            title="تغییر رنگ برچسب"
                            aria-label="تغییر رنگ برچسب"
                            className="flex size-14 items-center justify-center rounded-2xl transition-colors hover:bg-secondary/70"
                          >
                            <TagGlyph tag={activeTag} size="lg" framed={false} />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          sideOffset={8}
                          className="w-60 rounded-xl border-border/70 bg-popover p-2.5 font-sans shadow-xl"
                          style={{ zIndex: 650 }}
                        >
                          <p className="mb-2 px-0.5 text-[10.5px] font-medium text-subtle">رنگ برچسب</p>
                          <div className="grid grid-cols-7 gap-1">
                            {TAG_COLOR_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                title={preset.name}
                                aria-label={preset.name}
                                aria-pressed={getTagColorId(activeTag) === preset.id}
                                onClick={() => void applyTagColor(preset.id)}
                                className={cn(
                                  'flex size-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-105',
                                  getTagColorId(activeTag) === preset.id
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
                        </PopoverContent>
                      </Popover>

                      <textarea
                        ref={tagNameInputRef}
                        rows={1}
                        value={nameDraft}
                        onChange={(event) => setNameDraft(event.target.value)}
                        onBlur={() => void saveTagName()}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            event.currentTarget.blur();
                          }
                        }}
                        placeholder="نام برچسب"
                        aria-label="نام برچسب"
                        className="mt-0 min-w-0 flex-1 resize-none overflow-hidden bg-transparent font-darvish text-[26px] font-bold leading-[1.3] text-foreground outline-none placeholder:text-muted-foreground/35 sm:text-[30px]"
                        dir="rtl"
                      />
                      </div>

                      <textarea
                        ref={tagDescriptionInputRef}
                        rows={1}
                        value={descriptionDraft}
                        onChange={(event) => setDescriptionDraft(event.target.value)}
                        onBlur={() => void saveTagDescription()}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault();
                            event.currentTarget.blur();
                          }
                        }}
                        placeholder="افزودن توضیحات"
                        aria-label="توضیحات برچسب"
                        className="mt-1 w-full resize-none overflow-hidden bg-transparent text-[12.5px] leading-6 text-muted-foreground outline-none placeholder:text-muted-foreground/45 focus:text-foreground"
                        dir="rtl"
                      />

                      <p className="mt-1 text-[11px] text-subtle">
                        {toPersianDigits(activeStats.notes)} یادداشت ·{' '}
                        {toPersianDigits(activeStats.tasks)} کار
                      </p>

                      <ViewModeSwitch
                        value={itemView}
                        items={itemViews}
                        onChange={setItemView}
                        ariaLabel="نمایش موارد برچسب"
                        variant="inline"
                        className="mt-2"
                      />
                </div>
              </div>

              <div className="flex flex-col gap-5">
                {itemView === 'all' && (
                  <>
                    {notesBlock(true)}
                    {tasksBlock()}
                  </>
                )}
                {itemView === 'notes' && notesBlock(false)}
                {itemView === 'tasks' && tasksBlock()}
              </div>
            </div>
          ) : tags.length === 0 ? (
            <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-bl from-secondary/70 via-card/40 to-transparent px-6 py-12 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-foreground/[0.05]">
                <RiHashtag className="size-6 text-muted-foreground" />
              </span>
              <p className="mt-4 text-[13.5px] font-semibold text-foreground">هنوز برچسبی نساخته‌ای.</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-6 text-muted-foreground">
                در متن یادداشت یا کار #بنویس، یا همین‌جا یک برچسب با رنگ بساز؛ همان برچسب روی هر
                دو می‌نشیند.
              </p>
              <button
                type="button"
                onClick={openCreateTag}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3 text-[12px] font-semibold text-background"
              >
                <RiAddLine className="size-4" />
                ساختن اولین برچسب
              </button>
            </div>
          ) : visibleTags.length === 0 ? (
            <EmptyLine>برچسبی با این نام نبود.</EmptyLine>
          ) : (
            <div className="flex flex-col gap-5">
              {pinnedTags.length > 0 && (
                <section>
                  <SectionTitle count={pinnedTags.length}>پین‌شده</SectionTitle>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
                    {pinnedTags.map(tagCard)}
                  </div>
                </section>
              )}
              {restTags.length > 0 && (
                <section>
                  {pinnedTags.length > 0 && (
                    <SectionTitle count={restTags.length}>همهٔ برچسب‌ها</SectionTitle>
                  )}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2.5">
                    {restTags.map(tagCard)}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      <MoveNoteModal
        isOpen={Boolean(noteToMove)}
        note={noteToMove}
        boxes={boxes}
        boxNotesCountMap={boxNotesCountMap}
        onClose={() => setNoteToMove(null)}
        onMoved={() => void refreshAll()}
      />

      <DeleteConfirmSheet
        isOpen={Boolean(noteToDelete)}
        title="حذف یادداشت"
        itemTitle={noteToDelete?.title || 'بدون عنوان'}
        description="این یادداشت از همهٔ نماها حذف می‌شود."
        onConfirm={deleteNote}
        onClose={() => setNoteToDelete(null)}
      />

      {composer && activeTag && (
        <QuickCaptureInput
          key={`${activeTag.id}-${composer}`}
          currentSelectedDateKey={getTodayJalaliKey()}
          initialTab={composer}
          initialTagIds={[activeTag.id]}
          isOpen
          onClose={() => setComposer(null)}
          onItemCreated={() => void refreshAll()}
        />
      )}
    </div>
  );
};
