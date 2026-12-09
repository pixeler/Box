import React, { useMemo, useState } from 'react';
import type { Task, Tag } from '@/types/models';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { OverdueBanner } from '@/components/stream/OverdueBanner';
import { taskRepo } from '@/repositories';
import { QuickTaskComposer } from './QuickTaskComposer';
import { MobileScrollArea } from '@/components/layout/MobileScrollArea';
import { extractDateOnly, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { ListFilter } from 'lucide-react';
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiFullscreenLine,
  RiLayoutLeftLine,
} from '@remixicon/react';
import { Tooltip } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type InboxFilter = 'all' | 'overdue';
type InboxSort = 'due' | 'priority' | 'created' | 'title';

const FILTERS: { id: InboxFilter; label: string }[] = [
  { id: 'all', label: 'همه کارها' },
  { id: 'overdue', label: 'عقب‌افتاده' },
];

const SORTS: { id: InboxSort; label: string }[] = [
  { id: 'due', label: 'تاریخ' },
  { id: 'priority', label: 'اولویت' },
  { id: 'created', label: 'جدیدترین' },
  { id: 'title', label: 'عنوان' },
];

/** The tinted surface the cards sit on, so each task keeps its own card. */
const SURFACE = 'bg-secondary/40';

const readStored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  try {
    const saved = localStorage.getItem(key) as T | null;
    if (saved && allowed.includes(saved)) return saved;
  } catch {
    /* Storage disabled: the default applies. */
  }
  return fallback;
};

const isRecurring = (task: Task): boolean =>
  Boolean(task.recurrence_rule && task.recurrence_rule !== 'none');

const compareBy = (sort: InboxSort) => (a: Task, b: Task): number => {
  if (sort === 'priority') {
    return (b.priority || 0) - (a.priority || 0) || a.title.localeCompare(b.title, 'fa');
  }
  if (sort === 'created') {
    return (
      (new Date(b.created_at || 0).getTime() || 0) -
      (new Date(a.created_at || 0).getTime() || 0)
    );
  }
  if (sort === 'title') {
    return a.title.localeCompare(b.title, 'fa');
  }
  const dateA = extractDateOnly(a.due_date) || '9999/12/30';
  const dateB = extractDateOnly(b.due_date) || '9999/12/30';
  if (dateA !== dateB) return dateA.localeCompare(dateB);
  return (
    (a.due_time || '99:99').localeCompare(b.due_time || '99:99') ||
    (b.priority || 0) - (a.priority || 0)
  );
};

interface InboxGroup {
  key: string;
  title: string;
  tasks: Task[];
}

interface InboxPanelProps {
  tasks: Task[];
  tagsMap: Record<string, Tag>;
  onStatusChanged: () => void;
  onOpenAdd: () => void;
  /** The first load is still running: empty is not the same as nothing. */
  loading?: boolean;
  className?: string;
  /** The one way to the full view: the screen navigates, the panel does not grow. */
  onOpenAll: () => void;
  /** Puts the panel away; the day then takes the whole width. */
  onClose: () => void;
  /** The panel is the visible home of the shared toggle. */
  toggleTransition?: boolean;
}

/**
 * The Inbox — every task in the app, grouped the way it is thought about
 * (overdue, today, unscheduled, ahead, done). Each filter builds only the
 * groups it is about, so an empty group never shows up, and a task can be
 * dragged from here onto the day to schedule it.
 */
export const InboxPanel: React.FC<InboxPanelProps> = ({
  tasks,
  tagsMap,
  onStatusChanged,
  onOpenAdd: _onOpenAdd,
  loading = false,
  className,
  onOpenAll,
  onClose,
  toggleTransition = false,
}) => {
  const [filter, setFilter] = useState<InboxFilter>(() =>
    readStored('box:inbox-filter', ['all', 'overdue'], 'all')
  );
  const [showCompleted, setShowCompleted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('box:inbox-show-completed') === 'true';
    } catch {
      return false;
    }
  });
  const [sort, setSort] = useState<InboxSort>(() =>
    readStored('box:inbox-sort', ['due', 'priority', 'created', 'title'], 'due')
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);

  const changeFilter = (next: InboxFilter) => {
    setFilter(next);
    try {
      localStorage.setItem('box:inbox-filter', next);
    } catch {
      /* Storage disabled: the choice simply stops remembering. */
    }
  };

  const toggleShowCompleted = (next: boolean) => {
    setShowCompleted(next);
    try {
      localStorage.setItem('box:inbox-show-completed', String(next));
    } catch {
      /* Storage disabled */
    }
  };

  const changeSort = (next: InboxSort) => {
    setSort(next);
    try {
      localStorage.setItem('box:inbox-sort', next);
    } catch {
      /* Storage disabled: the choice simply stops remembering. */
    }
  };

  const groups = useMemo<InboxGroup[]>(() => {
    const todayKey = getTodayJalaliKey();
    const active = tasks.filter((task) => task.status !== 'dropped');
    const open = active.filter((task) => task.status === 'open');
    const dueOf = (task: Task) => extractDateOnly(task.due_date);

    const isOverdueTask = (task: Task) => {
      const due = dueOf(task);
      return !isRecurring(task) && Boolean(due) && due < todayKey;
    };

    const overdue: InboxGroup = {
      key: 'overdue',
      title: 'عقب‌افتاده',
      tasks: open.filter(isOverdueTask),
    };
    const allOpen: InboxGroup = {
      key: 'all_tasks',
      title: 'همه کارها',
      tasks: open.filter((task) => !isOverdueTask(task)),
    };
    const done: InboxGroup = {
      key: 'done',
      title: 'تکمیل‌شده‌ها',
      tasks: active.filter((task) => task.status === 'done'),
    };

    const selectedGroups: InboxGroup[] =
      filter === 'overdue'
        ? [overdue]
        : showCompleted
          ? [overdue, allOpen, done]
          : [overdue, allOpen];

    const compare = compareBy(sort);
    return selectedGroups
      .filter((group) => group.tasks.length > 0)
      .map((group) => ({ ...group, tasks: [...group.tasks].sort(compare) }));
  }, [tasks, filter, showCompleted, sort]);

  const activeFilter = FILTERS.find((item) => item.id === filter) ?? FILTERS[0];
  const activeSort = SORTS.find((item) => item.id === sort) ?? SORTS[0];

  const panel = (
    <>
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-2 pt-5">
        <div className="flex min-w-0 items-center gap-2">
          <Tooltip content="بستن همه کارها" side="bottom">
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن همه کارها"
              aria-expanded={true}
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
                toggleTransition && 'today-inbox-toggle'
              )}
            >
              <RiLayoutLeftLine className="size-4" />
            </button>
          </Tooltip>
          <h2 className="truncate font-darvish text-[22px] font-semibold leading-9 tracking-normal text-foreground">
            همه کارها
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <DropdownMenu open={filterOpen} onOpenChange={setFilterOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="فیلتر کارها"
                className="flex h-8 items-center gap-1 rounded-full bg-secondary/70 px-2.5 pe-2 text-[11.5px] font-medium text-foreground outline-none transition-colors hover:bg-secondary"
              >
                <span>{activeFilter.label}</span>
                <RiArrowDownSLine className="size-3.5 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="w-[188px] p-1.5" style={{ zIndex: 700 }}>
              <DropdownMenuLabel className="px-1.5 py-1 text-[10px] font-medium text-subtle">
                نمایش
              </DropdownMenuLabel>
              {FILTERS.map((item) => (
                <DropdownMenuItem key={item.id} onClick={() => changeFilter(item.id)}>
                  <span>{item.label}</span>
                  {filter === item.id && <RiCheckLine className="ms-auto size-3.5" />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={showCompleted}
                onCheckedChange={(checked) => toggleShowCompleted(Boolean(checked))}
              >
                نمایش تکمیل‌شده‌ها
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu open={sortOpen} onOpenChange={setSortOpen}>
            <DropdownMenuTrigger asChild>
              <Tooltip content={`مرتب‌سازی · ${activeSort.label}`} side="bottom" disabled={sortOpen}>
                <button
                  type="button"
                  aria-label={`مرتب‌سازی · ${activeSort.label}`}
                  className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <ListFilter className="size-4" />
                </button>
              </Tooltip>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="w-[168px] p-1.5" style={{ zIndex: 700 }}>
              <DropdownMenuLabel className="px-1.5 py-1 text-[10px] font-medium text-subtle">
                مرتب‌سازی
              </DropdownMenuLabel>
              {SORTS.map((item) => (
                <DropdownMenuItem key={item.id} onClick={() => changeSort(item.id)}>
                  <span>{item.label}</span>
                  {sort === item.id && <RiCheckLine className="ms-auto size-3.5" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip content="همه کارها تمام‌صفحه" side="bottom">
            <button
              type="button"
              onClick={onOpenAll}
              aria-label="همه کارها تمام‌صفحه"
              className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground"
            >
              <RiFullscreenLine className="size-4" />
            </button>
          </Tooltip>
        </div>
      </header>

      <div className="shrink-0 px-3 pb-2 pt-1.5">
        <QuickTaskComposer
          allowModeSwitch
          onCreated={onStatusChanged}
          placeholder="کار، رویداد یا یادداشت جدید... (امروز، #برچسب، !!)"
        />
      </div>

      <MobileScrollArea className="min-h-0 flex-1" contentClassName="px-1 pb-8">
        {loading && tasks.length === 0 ? (
          <div aria-busy="true" className="space-y-2 px-2 pt-2">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="h-11 w-full animate-pulse rounded-xl bg-foreground/[0.05]"
              />
            ))}
            <span className="sr-only">در حال خواندن کارها…</span>
          </div>
        ) : groups.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-muted-foreground/70">
            {filter === 'overdue' ? 'کار عقب‌افتاده‌ای نداری' : 'چیزی برای نشان دادن نیست'}
          </p>
        ) : (
          groups.map((group) =>
            group.key === 'overdue' ? (
              <OverdueBanner
                key={group.key}
                overdueTasks={group.tasks}
                tagsMap={tagsMap}
                selectedDateKey={getTodayJalaliKey()}
                onStatusChanged={onStatusChanged}
                onMigrateTask={(taskId, targetDate) => {
                  void taskRepo
                    .migrate(taskId, targetDate ?? getTodayJalaliKey())
                    .then(() => onStatusChanged())
                    .catch(() => {});
                }}
                onTouchReschedule={(task) =>
                  taskRepo
                    .update(task.id, { due_date: getTodayJalaliKey() })
                    .then(() => onStatusChanged())
                    .catch(() => {})
                }
              />
            ) : (
              <section key={group.key} className="w-full pt-3 first:pt-0">
                <div className="flex items-baseline gap-2 ps-[17px] pe-5 pb-2 pt-1">
                  <h3 className="text-[12.5px] font-semibold leading-5 text-foreground">
                    {group.title}
                  </h3>
                  <span className="text-[11px] font-normal tabular-nums text-muted-foreground">
                    {toPersianDigits(group.tasks.length)}
                  </span>
                </div>
                <div className="flex w-full flex-col">
                  {group.tasks.map((task, index) => (
                    <TaskItemRow
                      key={task.id}
                      task={task}
                      tagsMap={tagsMap}
                      currentDateKey={extractDateOnly(task.due_date) || getTodayJalaliKey()}
                      onStatusChanged={onStatusChanged}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', `migrate:${task.id}`);
                        event.dataTransfer.setData('application/x-task-id', task.id);
                        setDraggingTaskId(task.id);
                      }}
                      onDragEnd={() => setDraggingTaskId(null)}
                      className={cn(draggingTaskId === task.id && 'opacity-60')}
                      isLast={index === group.tasks.length - 1}
                    />
                  ))}
                </div>
              </section>
            )
          )
        )}
      </MobileScrollArea>
    </>
  );

  return (
    <aside
      dir="rtl"
      className={cn('flex min-h-0 flex-col overflow-hidden rounded-[20px] border border-border/60', SURFACE, className)}
    >
      {panel}
    </aside>
  );
};
