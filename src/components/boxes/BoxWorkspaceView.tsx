import React, { useEffect, useMemo, useState } from 'react';
import type {
  Box,
  BoxFilterRule,
  BoxViewConfig,
  BoxViewLayout,
  EventItem,
  Note,
  Tag,
  Task,
} from '@/types/models';
import { boxRepo, eventRepo, taskRepo } from '@/repositories';
import {
  evaluateBoxViewItems,
  groupBoxItems,
  resolveBoxViews,
  type UnifiedBoxItem,
} from '@/lib/boxViews';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { BoxThumbnail } from './BoxThumbnail';
import { NoteCard } from '@/components/notebook/NoteCard';
import { NoteMediaPicker } from '@/components/notebook/NoteMediaPicker';
import { resolveNoteMedia } from '@/components/notebook/noteTheme';
import { getTagColor } from '@/components/tags/tagTheme';
import { TaskSidePeek } from '@/components/tasks/TaskSidePeek';
import { toast } from '@/lib/toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  RiAddLine,
  RiCalendarEventLine,
  RiCheckboxBlankCircleLine,
  RiCheckboxCircleFill,
  RiDeleteBinLine,
  RiExternalLinkLine,
  RiFileTextLine,
  RiFilter3Line,
  RiFolderAddLine,
  RiImageLine,
  RiLayoutGridLine,
  RiLayoutMasonryLine,
  RiListCheck2,
  RiMoreLine,
  RiTableLine,
} from '@remixicon/react';

export interface BoxWorkspaceViewProps {
  box: Box;
  allBoxes: Box[];
  notes: Note[];
  tagsMap: Record<string, Tag>;
  searchQuery?: string;
  onOpenNote: (note: Note) => void;
  onOpenTask?: (task: Task) => void;
  onOpenBox: (boxId: string) => void;
  onCreateNoteInBox: (boxId: string) => void;
  onCreateSubBox: (parentBoxId: string) => void;
  onEditBox?: (box: Box) => void;
  onDeleteBox?: (box: Box) => void;
  onBoxesChanged: () => void;
}

const LAYOUT_OPTIONS: Array<{ id: BoxViewLayout; label: string; icon: React.ElementType }> = [
  { id: 'cards', label: 'کارت‌ها', icon: RiLayoutGridLine },
  { id: 'list', label: 'لیست', icon: RiListCheck2 },
  { id: 'table', label: 'جدول', icon: RiTableLine },
  { id: 'board', label: 'برد', icon: RiLayoutMasonryLine },
];

const GROUP_OPTIONS: Array<{ id: NonNullable<BoxViewConfig['groupBy']>; label: string }> = [
  { id: 'none', label: 'بدون دسته‌بندی' },
  { id: 'type', label: 'نوع آیتم' },
  { id: 'status', label: 'وضعیت' },
  { id: 'priority', label: 'اولویت' },
  { id: 'tag', label: 'برچسب' },
  { id: 'date', label: 'تاریخ' },
  { id: 'box', label: 'زیرباکس' },
];

const SORT_OPTIONS: Array<{ id: NonNullable<BoxViewConfig['sortBy']>; label: string }> = [
  { id: 'updated', label: 'آخرین تغییر' },
  { id: 'created', label: 'تاریخ ایجاد' },
  { id: 'due_date', label: 'موعد' },
  { id: 'priority', label: 'اولویت' },
  { id: 'title', label: 'عنوان' },
];

/**
 * Standard Woday-inspired Box / Folder / View workspace:
 * - Rounded inset cover banner at top
 * - Minimal header: Icon + Title on right; quiet `+` create menu (`یادداشت جدید / کار جدید / رویداد جدید / زیرباکس`), `⋯`, and Filter/View icon on left
 * - Borderless view tabs (`کارت‌ها / لیست / برد کارها / جدول` + `+`)
 * - Clicking `+ → کار جدید` or any task card opens `TaskSidePeek` immediately beside the Box with active coral card highlight!
 */
export const BoxWorkspaceView: React.FC<BoxWorkspaceViewProps> = ({
  box,
  allBoxes,
  notes,
  tagsMap,
  searchQuery = '',
  onOpenNote,
  onOpenBox,
  onCreateNoteInBox,
  onCreateSubBox,
  onEditBox,
  onDeleteBox,
  onBoxesChanged,
}) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [views, setViews] = useState<BoxViewConfig[]>(() => resolveBoxViews(box));
  const [activeViewId, setActiveViewId] = useState<string>(
    () => box.default_view_id || resolveBoxViews(box)[0].id
  );
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [peekTask, setPeekTask] = useState<Task | null>(null);

  useEffect(() => {
    const resolved = resolveBoxViews(box);
    setViews(resolved);
    setActiveViewId(box.default_view_id || resolved[0].id);
    setPeekTask(null);
  }, [box.id, box.views, box.default_view_id]);

  const loadItems = async () => {
    try {
      const [allTasks, allEvents] = await Promise.all([taskRepo.list(), eventRepo.list()]);
      setTasks(allTasks);
      setEvents(allEvents);
    } catch {}
  };

  useEffect(() => {
    void loadItems();
    const refresh = () => void loadItems();
    window.addEventListener('box:data-changed', refresh);
    return () => window.removeEventListener('box:data-changed', refresh);
  }, [box.id]);

  const [editingViewId, setEditingViewId] = useState<string | null>(null);
  const [draftViewTitle, setDraftViewTitle] = useState('');

  const activeView = useMemo(
    () => views.find((v) => v.id === activeViewId) ?? views[0],
    [views, activeViewId]
  );

  const subBoxes = useMemo(
    () => allBoxes.filter((b) => b.parent_id === box.id),
    [allBoxes, box.id]
  );

  const boxesMap = useMemo(() => {
    const map: Record<string, Box> = {};
    allBoxes.forEach((b) => (map[b.id] = b));
    return map;
  }, [allBoxes]);

  const todayKey = getTodayJalaliKey();

  const evaluatedItems = useMemo(
    () =>
      evaluateBoxViewItems({
        box,
        view: activeView,
        tasks,
        notes,
        events,
        allBoxes,
        todayKey,
        searchQuery,
      }),
    [box, activeView, tasks, notes, events, allBoxes, todayKey, searchQuery]
  );

  const grouped = useMemo(
    () => groupBoxItems(evaluatedItems, activeView.groupBy, tagsMap, boxesMap),
    [evaluatedItems, activeView.groupBy, tagsMap, boxesMap]
  );

  const persistViews = async (nextViews: BoxViewConfig[], nextActiveId?: string) => {
    setViews(nextViews);
    if (nextActiveId) setActiveViewId(nextActiveId);
    try {
      await boxRepo.update(box.id, {
        views: nextViews,
        default_view_id: nextActiveId ?? activeViewId,
      });
      onBoxesChanged();
    } catch {}
  };

  const patchActiveView = (patch: Partial<BoxViewConfig>) => {
    const next = views.map((v) => (v.id === activeView.id ? { ...v, ...patch } : v));
    void persistViews(next);
  };

  const patchActiveFilter = (patch: Partial<BoxFilterRule>) => {
    const current: BoxFilterRule = activeView.filter ?? {
      scope: 'assigned',
      includeSubBoxes: true,
      itemTypes: ['note', 'task', 'link', 'event'],
    };
    patchActiveView({ filter: { ...current, ...patch } });
  };

  const handleAddViewTab = (layout: BoxViewLayout) => {
    const id = `view-${Date.now()}`;
    const layoutLabel = LAYOUT_OPTIONS.find((item) => item.id === layout)?.label ?? 'کارت‌ها';
    const baseTitle = `نمای ${layoutLabel}`;
    const existingCount = views.filter(
      (v) => v.title === baseTitle || v.title.startsWith(`${baseTitle} `)
    ).length;
    const title = existingCount === 0 ? baseTitle : `${baseTitle} ${toPersianDigits(existingCount + 1)}`;
    const newTab: BoxViewConfig = {
      id,
      title,
      layout,
      filter: {
        scope: 'assigned',
        includeSubBoxes: true,
        itemTypes: ['task', 'note', 'link', 'event'],
      },
      groupBy: 'none',
      sortBy: 'updated',
      sortDir: 'desc',
    };
    void persistViews([...views, newTab], id);
  };

  const startRenameView = (view: BoxViewConfig) => {
    setEditingViewId(view.id);
    setDraftViewTitle(view.title);
  };

  const commitRenameView = () => {
    if (!editingViewId) return;
    const trimmed = draftViewTitle.trim();
    if (trimmed) {
      const next = views.map((v) => (v.id === editingViewId ? { ...v, title: trimmed } : v));
      void persistViews(next);
    }
    setEditingViewId(null);
  };

  const handleDeleteViewTab = (id: string) => {
    if (views.length <= 1) return;
    const next = views.filter((v) => v.id !== id);
    void persistViews(next, activeViewId === id ? next[0].id : activeViewId);
  };

  const handleToggleTask = async (task: Task) => {
    const nextStatus = task.status === 'done' ? 'open' : 'done';
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
    if (peekTask?.id === task.id) setPeekTask({ ...task, status: nextStatus });
    await taskRepo.update(task.id, { status: nextStatus });
    window.dispatchEvent(new CustomEvent('box:data-changed'));
  };

  /** Woday-style instant create: creates task in this Box and opens it immediately in Side-Peek. */
  const handleCreateTaskInBox = async () => {
    const created = await taskRepo.create({
      entry_id: null,
      box_id: box.id,
      title: 'کار بدون عنوان',
      status: 'open',
      tag_ids: [],
    });
    setTasks((prev) => [created, ...prev]);
    setPeekTask(created);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
  };

  const handleCreateEventInBox = async () => {
    const created = await eventRepo.create({
      entry_id: null,
      box_id: box.id,
      title: 'رویداد جدید',
      start_at: `${todayKey} 10:00`,
      tag_ids: [],
    });
    setEvents((prev) => [created, ...prev]);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    toast.show('رویداد به باکس اضافه شد');
  };

  const handleCoverChange = async (value: string | undefined) => {
    await boxRepo.update(box.id, { cover: value });
    onBoxesChanged();
  };

  const coverMedia = resolveNoteMedia(box.cover);
  const currentFilter: BoxFilterRule = activeView.filter ?? {
    scope: 'assigned',
    includeSubBoxes: true,
    itemTypes: ['note', 'task', 'link', 'event'],
  };

  const renderTaskCard = (task: Task) => {
    const done = task.status === 'done';
    const isSelected = peekTask?.id === task.id;
    const subTotal = task.subtasks?.length ?? 0;
    const subDone = task.subtasks?.filter((s) => s.done).length ?? 0;

    return (
      <div
        key={`task-${task.id}`}
        onClick={() => setPeekTask(task)}
        className={cn(
          'task-item-card group flex flex-col gap-1.5 rounded-2xl px-3.5 py-2.5 text-right transition-colors cursor-pointer',
          isSelected
            ? 'bg-rose-500 text-white'
            : 'bg-secondary/45 text-foreground hover:bg-secondary/75'
        )}
      >
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleToggleTask(task);
            }}
            className={cn(
              'mt-0.5 shrink-0 cursor-pointer',
              isSelected
                ? 'text-white/90 hover:text-white'
                : (task.priority ?? 0) >= 2
                ? 'text-amber-500'
                : 'text-muted-foreground hover:text-foreground'
            )}
            aria-label={done ? 'بازگردانی کار' : 'تکمیل کار'}
          >
            {done ? (
              <RiCheckboxCircleFill className="size-4 text-emerald-500" />
            ) : (
              <RiCheckboxBlankCircleLine className="size-4" />
            )}
          </button>
          <span
            className={cn(
              'min-w-0 flex-1 text-[13px] font-semibold leading-snug',
              done && !isSelected && 'line-through text-muted-foreground'
            )}
          >
            {task.title || 'کار بدون عنوان'}
          </span>
        </div>

        {(task.due_date || task.due_time || subTotal > 0 || (task.tag_ids?.length ?? 0) > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 ps-6 text-[11px]">
            {task.due_date && (
              <span
                className={cn(
                  'tabular-nums',
                  isSelected ? 'text-white/85' : 'text-rose-500/90'
                )}
              >
                {toPersianDigits(task.due_date)}
                {task.due_time ? ` · ${toPersianDigits(task.due_time)}` : ''}
              </span>
            )}
            {subTotal > 0 && (
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] tabular-nums',
                  isSelected ? 'bg-white/20 text-white' : 'bg-background/70 text-muted-foreground'
                )}
              >
                {toPersianDigits(subDone)}/{toPersianDigits(subTotal)}
              </span>
            )}
            {(task.tag_ids ?? []).slice(0, 2).map((tid) => {
              const tag = tagsMap[tid];
              if (!tag) return null;
              const c = getTagColor(tag);
              return (
                <span
                  key={tid}
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-medium',
                    isSelected ? 'bg-white/20 text-white' : cn(c.tint, c.text)
                  )}
                >
                  #{tag.name}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderUnifiedItem = (item: UnifiedBoxItem) => {
    if (item.kind === 'task') return renderTaskCard(item.data);

    if (item.kind === 'note' || item.kind === 'link') {
      const note = item.data;
      if (activeView.layout === 'cards') {
        return (
          <NoteCard
            key={`card-note-${note.id}`}
            note={note}
            box={box}
            tagsMap={tagsMap}
            onClick={() => onOpenNote(note)}
            onEdit={() => onOpenNote(note)}
            onDelete={() => {}}
            onDuplicate={() => {}}
            onTogglePin={() => {}}
            onMoveToBox={() => {}}
            onChangeColor={() => {}}
          />
        );
      }

      return (
        <button
          key={`${item.kind}-${note.id}`}
          type="button"
          onClick={() => onOpenNote(note)}
          className="task-item-card flex w-full items-center gap-2.5 rounded-2xl bg-secondary/45 px-3.5 py-2.5 text-right transition-colors hover:bg-secondary/75 cursor-pointer"
        >
          {item.kind === 'link' ? (
            <RiExternalLinkLine className="size-4 shrink-0 text-sky-500" />
          ) : (
            <RiFileTextLine className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-foreground">
            {note.icon ? `${note.icon} ` : ''}
            {note.title || 'یادداشت بدون عنوان'}
          </span>
        </button>
      );
    }

    const ev = item.data;
    return (
      <div
        key={`event-${ev.id}`}
        className="flex flex-col gap-0.5 rounded-2xl bg-secondary/45 px-3.5 py-2.5 text-right"
      >
        <div className="flex items-center gap-2">
          <span className="size-2 shrink-0 rounded-full bg-rose-500" />
          <span className="truncate text-[13px] font-semibold text-foreground">{ev.title}</span>
        </div>
        <span className="ps-4 text-[11px] tabular-nums text-muted-foreground">
          {toPersianDigits(ev.start_at)}
        </span>
      </div>
    );
  };

  const renderBoard = () => {
    const columns: Array<{ id: string; title: string; items: UnifiedBoxItem[] }> = [
      {
        id: 'open',
        title: 'در حال انجام',
        items: evaluatedItems.filter((i) => i.kind === 'task' && i.data.status === 'open'),
      },
      {
        id: 'done',
        title: 'انجام‌شده',
        items: evaluatedItems.filter((i) => i.kind === 'task' && i.data.status === 'done'),
      },
      {
        id: 'notes',
        title: 'یادداشت‌ها',
        items: evaluatedItems.filter((i) => i.kind === 'note' || i.kind === 'link'),
      },
    ];

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {columns.map((col) => (
          <div key={col.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[12.5px] font-bold text-foreground">{col.title}</span>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {toPersianDigits(col.items.length)}
              </span>
            </div>
            <div className="space-y-2">
              {col.items.length === 0 ? (
                <div className="rounded-2xl bg-secondary/25 px-3 py-6 text-center text-[11.5px] text-muted-foreground/70">
                  خالی
                </div>
              ) : (
                col.items.map(renderUnifiedItem)
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderTable = () => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-right text-[12.5px]">
        <thead>
          <tr className="text-[10.5px] text-muted-foreground/75">
            <th className="py-2 pe-3 font-medium">عنوان</th>
            <th className="px-3 py-2 font-medium">نوع</th>
            <th className="px-3 py-2 font-medium">تاریخ / وضعیت</th>
            <th className="px-3 py-2 font-medium">برچسب‌ها</th>
          </tr>
        </thead>
        <tbody>
          {evaluatedItems.map((item) => (
            <tr
              key={`${item.kind}-${item.id}`}
              onClick={() => {
                if (item.kind === 'note' || item.kind === 'link') onOpenNote(item.data);
                else if (item.kind === 'task') setPeekTask(item.data);
              }}
              className="transition-colors hover:bg-secondary/40 cursor-pointer"
            >
              <td className="py-2.5 pe-3 font-semibold text-foreground">{item.title}</td>
              <td className="px-3 py-2.5 text-muted-foreground">
                {item.kind === 'task'
                  ? 'کار'
                  : item.kind === 'note'
                  ? 'یادداشت'
                  : item.kind === 'link'
                  ? 'لینک'
                  : 'رویداد'}
              </td>
              <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                {item.kind === 'task'
                  ? item.data.due_date
                    ? toPersianDigits(item.data.due_date)
                    : item.data.status === 'done'
                    ? 'انجام‌شده'
                    : 'باز'
                  : item.kind === 'event'
                  ? toPersianDigits(item.data.start_at)
                  : '—'}
              </td>
              <td className="px-3 py-2.5">
                <div className="flex flex-wrap gap-1">
                  {item.tagIds.slice(0, 3).map((tid) => {
                    const tag = tagsMap[tid];
                    if (!tag) return null;
                    const c = getTagColor(tag);
                    return (
                      <span
                        key={tid}
                        className={cn('rounded-full px-2 py-0.5 text-[10px]', c.tint, c.text)}
                      >
                        #{tag.name}
                      </span>
                    );
                  })}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 w-full gap-4">
      {/* Main Box Workspace */}
      <div className="min-w-0 flex-1 space-y-4">
        {/* Inset Cover Banner */}
        {coverMedia && (
          <div
            className={cn(
              'relative h-40 w-full overflow-hidden rounded-2xl',
              coverMedia.className
            )}
            style={coverMedia.style}
          >
            {coverMedia.imageUrl && (
              <img
                src={coverMedia.imageUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            )}
          </div>
        )}

        {/* Minimal Woday-style Box Title Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BoxThumbnail box={box} size="md" />
            <div className="min-w-0">
              <h1 className="truncate font-darvish text-[26px] font-bold leading-9 text-foreground">
                {box.title}
              </h1>
              {box.description && (
                <p className="text-[12px] text-muted-foreground">{box.description}</p>
              )}
            </div>
          </div>

          {/* Quiet 3-icon action group: `+` (New note / New task / New event / Sub-box), `⋯`, Filter */}
          <div className="flex shrink-0 items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="افزودن مورد جدید"
                  title="افزودن مورد جدید"
                  className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                >
                  <RiAddLine className="size-4.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 p-1.5">
                <DropdownMenuItem onSelect={() => onCreateNoteInBox(box.id)}>
                  <RiFileTextLine className="size-4 text-muted-foreground" />
                  <span>یادداشت جدید</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleCreateTaskInBox()}>
                  <RiCheckboxBlankCircleLine className="size-4 text-muted-foreground" />
                  <span>کار جدید</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleCreateEventInBox()}>
                  <RiCalendarEventLine className="size-4 text-muted-foreground" />
                  <span>رویداد جدید</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => onCreateSubBox(box.id)}>
                  <RiFolderAddLine className="size-4 text-muted-foreground" />
                  <span>زیرباکس جدید</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Cover picker hidden trigger controlled via ⋯ menu */}
            <Popover open={coverPickerOpen} onOpenChange={setCoverPickerOpen}>
              <PopoverTrigger asChild>
                <span className="sr-only" />
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                <NoteMediaPicker
                  target="cover"
                  value={box.cover}
                  onSelect={(val) => {
                    void handleCoverChange(val);
                    setCoverPickerOpen(false);
                  }}
                  onRemove={() => {
                    void handleCoverChange(undefined);
                    setCoverPickerOpen(false);
                  }}
                  onClose={() => setCoverPickerOpen(false)}
                />
              </PopoverContent>
            </Popover>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="منوی باکس"
                  className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                >
                  <RiMoreLine className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 p-1.5">
                <DropdownMenuItem onSelect={() => setCoverPickerOpen(true)}>
                  <RiImageLine className="size-4 text-muted-foreground" />
                  <span>{box.cover ? 'تغییر کاور باکس' : 'افزودن کاور'}</span>
                </DropdownMenuItem>
                {onEditBox && (
                  <DropdownMenuItem onSelect={() => onEditBox(box)}>
                    <RiFileTextLine className="size-4 text-muted-foreground" />
                    <span>ویرایش باکس</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => onCreateSubBox(box.id)}>
                  <RiFolderAddLine className="size-4 text-muted-foreground" />
                  <span>ساخت زیرباکس</span>
                </DropdownMenuItem>
                {onDeleteBox && !box.is_system && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => onDeleteBox(box)}
                    >
                      <RiDeleteBinLine className="size-4" />
                      <span>حذف باکس</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Unified Filter / Layout / Group / Sort Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="تنظیمات نما و فیلتر"
                  title="تنظیمات نما و فیلتر"
                  className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                >
                  <RiFilter3Line className="size-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 space-y-3 p-3.5 text-right">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted-foreground">نوع نمایش</div>
                  <div className="grid grid-cols-4 gap-1">
                    {LAYOUT_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = activeView.layout === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchActiveView({ layout: opt.id })}
                          className={cn(
                            'flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10.5px] font-medium cursor-pointer',
                            active
                              ? 'bg-foreground text-background'
                              : 'bg-secondary/50 text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <Icon className="size-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted-foreground">محدوده داده‌ها</div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'assigned' as const, label: 'این باکس' },
                      { id: 'hybrid' as const, label: 'ترکیبی' },
                      { id: 'smart' as const, label: 'کل اپ' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => patchActiveFilter({ scope: s.id })}
                        className={cn(
                          'rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer',
                          currentFilter.scope === s.id
                            ? 'bg-foreground text-background'
                            : 'bg-secondary/50 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-muted-foreground">گروه‌بندی</div>
                    <select
                      value={activeView.groupBy ?? 'none'}
                      onChange={(e) =>
                        patchActiveView({
                          groupBy: e.target.value as BoxViewConfig['groupBy'],
                        })
                      }
                      className="h-8 w-full rounded-lg border border-border/70 bg-background px-2 text-[11.5px] outline-none"
                    >
                      {GROUP_OPTIONS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold text-muted-foreground">مرتب‌سازی</div>
                    <select
                      value={activeView.sortBy ?? 'updated'}
                      onChange={(e) =>
                        patchActiveView({
                          sortBy: e.target.value as BoxViewConfig['sortBy'],
                        })
                      }
                      className="h-8 w-full rounded-lg border border-border/70 bg-background px-2 text-[11.5px] outline-none"
                    >
                      {SORT_OPTIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between text-[11.5px] text-foreground cursor-pointer">
                  <span>شامل آیتم‌های زیرباکس‌ها</span>
                  <input
                    type="checkbox"
                    checked={currentFilter.includeSubBoxes !== false}
                    onChange={(e) => patchActiveFilter({ includeSubBoxes: e.target.checked })}
                  />
                </label>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Sub-boxes strip (only when sub-boxes exist) */}
        {subBoxes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {subBoxes.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => onOpenBox(sub.id)}
                className="inline-flex items-center gap-2 rounded-xl bg-secondary/50 px-3 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                <BoxThumbnail box={sub} size="sm" />
                <span>{sub.title}</span>
              </button>
            ))}
          </div>
        )}

        {/* Quiet Borderless View Tabs */}
        <div className="flex flex-wrap items-center gap-1">
          {views.map((v) => {
            const active = v.id === activeView.id;
            return (
              <div key={v.id} className="group/tab relative flex items-center">
                {editingViewId === v.id ? (
                  <input
                    autoFocus
                    value={draftViewTitle}
                    onChange={(e) => setDraftViewTitle(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onBlur={commitRenameView}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRenameView();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingViewId(null);
                      }
                    }}
                    className="h-7 w-28 rounded-lg border border-border bg-background px-2 text-[12px] font-semibold text-foreground outline-none"
                    dir="rtl"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveViewId(v.id)}
                    onDoubleClick={() => startRenameView(v)}
                    aria-selected={active}
                    role="tab"
                    title="برای تغییر نام دابل‌کلیک کن"
                    className={cn(
                      'rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-colors cursor-pointer',
                      active
                        ? 'bg-secondary/80 text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/40 hover:text-foreground'
                    )}
                  >
                    {v.title}
                  </button>
                )}
                {views.length > 1 && active && editingViewId !== v.id && (
                  <button
                    type="button"
                    onClick={() => handleDeleteViewTab(v.id)}
                    title="حذف این نما"
                    className="-ms-1 flex size-5 items-center justify-center rounded text-muted-foreground/60 hover:text-destructive cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title="افزودن نما"
                className="flex size-7 items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-secondary/50 hover:text-foreground cursor-pointer"
              >
                <RiAddLine className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              {LAYOUT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <DropdownMenuItem
                    key={opt.id}
                    onSelect={() => handleAddViewTab(opt.id)}
                    className="gap-2 text-[12px]"
                  >
                    <Icon className="size-3.5 text-muted-foreground" />
                    <span>نمای {opt.label}</span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Active View Content */}
        {evaluatedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-[13px] text-muted-foreground">این باکس هنوز خالی است.</p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCreateTaskInBox()}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-4 py-1.5 text-[12px] font-semibold text-foreground hover:bg-secondary/80 cursor-pointer"
              >
                <RiAddLine className="size-3.5" />
                <span>کار جدید</span>
              </button>
              <button
                type="button"
                onClick={() => onCreateNoteInBox(box.id)}
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary/50 px-4 py-1.5 text-[12px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiFileTextLine className="size-3.5" />
                <span>یادداشت جدید</span>
              </button>
            </div>
          </div>
        ) : activeView.layout === 'board' ? (
          renderBoard()
        ) : activeView.layout === 'table' ? (
          renderTable()
        ) : (
          <div className="space-y-5">
            {grouped.map((group) => (
              <div key={group.key} className="space-y-2">
                {group.label && (
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[12px] font-semibold text-muted-foreground">
                      {group.label}
                    </span>
                    <span className="text-[10.5px] tabular-nums text-muted-foreground/70">
                      {toPersianDigits(group.items.length)}
                    </span>
                  </div>
                )}

                {activeView.layout === 'cards' ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map(renderUnifiedItem)}
                  </div>
                ) : (
                  <div className="space-y-1.5">{group.items.map(renderUnifiedItem)}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Left Task Side-Peek (matches Woday instant task creation beside the Folder) */}
      {peekTask && (
        <div className="w-[360px] shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-background max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:w-full max-lg:rounded-none">
          <TaskSidePeek
            task={peekTask}
            onClose={() => setPeekTask(null)}
            onUpdated={(updated) => {
              setPeekTask(updated);
              setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            }}
            onDeleted={(deletedId) => {
              setPeekTask(null);
              setTasks((prev) => prev.filter((t) => t.id !== deletedId));
            }}
            onOpenNote={onOpenNote}
          />
        </div>
      )}
    </div>
  );
};
