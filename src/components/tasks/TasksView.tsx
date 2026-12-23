import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EventItem, Task, Tag } from '@/types/models';
import { eventRepo, taskRepo, tagRepo } from '@/repositories';
import { syncManager } from '@/lib/sync';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { TodoView, type TodoFilter, type TodoSort } from '@/components/todo/TodoView';
import { MobileScrollArea } from '@/components/layout/MobileScrollArea';
import {
  PERSIAN_MONTH_NAMES,
  addJalaliDays,
  extractDateOnly,
  formatJalaliDisplay,
  formatJalaliKey,
  getFullPersianWeekdayName,
  getJalaliMonthLength,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { getTaskDragId } from '@/lib/taskDrag';
import { MonthDayStrip } from '@/components/today/MonthDayStrip';
import { DayInsightBanner, YesterdayRolloverCard } from '@/components/today/DayInsightBanner';
import { EveningReviewCard } from '@/components/today/EveningReviewCard';
import { TodayPlanView } from '@/components/today/TodayPlanView';
import { ListFilter, Plus, CalendarDays } from 'lucide-react';
import {
  RiArrowDownSLine,
  RiArrowGoBackLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendar2Line,
  RiCalendarEventLine,
  RiCalendarLine,
  RiCheckLine,
  RiLayoutColumnLine,
  RiListCheck3,
  RiListUnordered,
  RiSunLine,
  RiTimeLine,
} from '@remixicon/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';

/** The one place tasks live: a period, or the whole list. */
export type TaskRange = 'today' | 'week' | 'month' | 'year' | 'all';

/** Periods the calendar can draw; «امروز» always uses the day stream. */
type CalendarMode = 'week' | 'month' | 'year';

interface TasksViewProps {
  range: TaskRange;
  onRangeChange: (range: TaskRange) => void;
  selectedDateKey: string;
  onSelectDate: (key: string) => void;
  onOpenAdd: () => void;
  /** Opens the composer already set to repeat, so a habit is one step away. */
  onOpenAddForHabit?: () => void;
  /** Opens the composer for a specific day (the day strip's hover action). */
  onAddTaskForDate?: (key: string) => void;
  /** Today keeps its own stream: pinned cards, events, notes and the quote. */
  todayContent: React.ReactNode;
  /** The Jalali calendar for this period, drawn full width. */
  renderCalendar: (mode: CalendarMode) => React.ReactNode;
  onTaskChanged?: () => void;
  /** Changes whenever the day reloads, so this screen reloads its own copy. */
  dataVersion?: number;
}

const RANGES: { id: TaskRange; label: string; Icon: typeof RiSunLine }[] = [
  { id: 'today', label: 'روز', Icon: RiSunLine },
  { id: 'week', label: 'هفته', Icon: RiCalendarEventLine },
  { id: 'month', label: 'ماه', Icon: RiCalendar2Line },
  { id: 'year', label: 'سال', Icon: RiCalendarLine },
  { id: 'all', label: 'همه', Icon: RiListCheck3 },
];

/* «همه کارها» is a full screen of its own, so it carries its own controls. */
const ALL_FILTERS: { id: TodoFilter; label: string }[] = [
  { id: 'all', label: 'همه' },
  { id: 'open', label: 'باز' },
  { id: 'overdue', label: 'عقب‌افتاده' },
  { id: 'done', label: 'انجام‌شده' },
];

const ALL_SORTS: { id: TodoSort; label: string }[] = [
  { id: 'due', label: 'تاریخ' },
  { id: 'priority', label: 'اولویت' },
  { id: 'created', label: 'جدیدترین' },
  { id: 'title', label: 'عنوان' },
];

interface TaskGroup {
  key: string;
  title: string;
  tasks: Task[];
}

const readStored = (key: string, allowed: string[], fallback: string): string => {
  try {
    const saved = localStorage.getItem(key);
    if (saved && allowed.includes(saved)) return saved;
  } catch {
    /* Storage disabled: the default applies. */
  }
  return fallback;
};

const writeStored = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage disabled: the choice simply stops remembering. */
  }
};

/** "۱۶ آبان" — a day without repeating the year on every row. */
const dayLabel = (key: string): string => {
  const j = parseJalaliKey(key);
  const weekday = getFullPersianWeekdayName(jalaliToDate(j.jy, j.jm, j.jd));
  return `${weekday} ${toPersianDigits(j.jd)} ${PERSIAN_MONTH_NAMES[j.jm - 1]}`;
};

/**
 * What the centred title says: the period itself, with one small line of
 * context underneath. The arrows live next to it, so the title keeps the same
 * anchor while the period and view switches change around the header.
 */
const periodHeading = (
  key: string,
  range: TaskRange,
  openCount: number
): { title: string; subtitle: string } => {
  const j = parseJalaliKey(key);

  if (range === 'today') {
    return {
      title: getFullPersianWeekdayName(jalaliToDate(j.jy, j.jm, j.jd)),
      subtitle: `${toPersianDigits(j.jd)} ${PERSIAN_MONTH_NAMES[j.jm - 1]} ${toPersianDigits(j.jy)}`,
    };
  }

  if (range === 'week') {
    const end = parseJalaliKey(addJalaliDays(key, 6));
    const startDay = toPersianDigits(j.jd);
    const endDay = toPersianDigits(end.jd);
    return {
      title:
        end.jm === j.jm
          ? `${startDay} تا ${endDay} ${PERSIAN_MONTH_NAMES[j.jm - 1]}`
          : `${startDay} ${PERSIAN_MONTH_NAMES[j.jm - 1]} تا ${endDay} ${PERSIAN_MONTH_NAMES[end.jm - 1]}`,
      subtitle: `${PERSIAN_MONTH_NAMES[j.jm - 1]} ${toPersianDigits(j.jy)}`,
    };
  }

  if (range === 'month') {
    return { title: PERSIAN_MONTH_NAMES[j.jm - 1], subtitle: toPersianDigits(j.jy) };
  }

  if (range === 'year') {
    return { title: toPersianDigits(j.jy), subtitle: '' };
  }

  return { title: 'همه کارها', subtitle: `${toPersianDigits(openCount)} باز` };
};

/** Moves the selected day by one page of the current range. */
const shiftPeriod = (key: string, range: TaskRange, direction: 1 | -1): string => {
  if (range === 'week') return addJalaliDays(key, 7 * direction);

  const j = parseJalaliKey(key);

  if (range === 'month') {
    let month = j.jm + direction;
    let year = j.jy;
    if (month > 12) {
      month = 1;
      year += 1;
    } else if (month < 1) {
      month = 12;
      year -= 1;
    }
    const day = Math.min(j.jd, getJalaliMonthLength(year, month));
    return formatJalaliKey({ jy: year, jm: month, jd: day });
  }

  if (range === 'year') {
    const year = j.jy + direction;
    const day = Math.min(j.jd, getJalaliMonthLength(year, j.jm));
    return formatJalaliKey({ jy: year, jm: j.jm, jd: day });
  }

  return addJalaliDays(key, direction);
};

/**
 * «کارها»: today, a week, a month, a year, or every task. The header is a
 * three-slot grid — the title sits in the middle and never moves, while the
 * period and the view switches change around it. Lists and the board share one
 * reading width; only the calendar takes the whole window, the way the old
 * calendar screen did.
 */
export const TasksView: React.FC<TasksViewProps> = ({
  range,
  onRangeChange,
  selectedDateKey,
  onSelectDate,
  onOpenAdd,
  onAddTaskForDate,
  todayContent,
  renderCalendar,
  onTaskChanged,
  dataVersion = 0,
}) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [view, setView] = useState<'list' | 'board'>(() =>
    readStored('box:tasks-all-view-mode', ['list', 'board'], 'board') as 'list' | 'board'
  );
  const [periodView, setPeriodView] = useState<'list' | 'calendar'>(() =>
    readStored('box:tasks-period-view-mode', ['list', 'calendar'], 'calendar') as 'list' | 'calendar'
  );
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [allFilter, setAllFilter] = useState<TodoFilter>(
    () => readStored('box:all-filter', ALL_FILTERS.map((item) => item.id), 'all') as TodoFilter
  );
  const [allSort, setAllSort] = useState<TodoSort>(
    () => readStored('box:all-sort', ALL_SORTS.map((item) => item.id), 'due') as TodoSort
  );
  const [allFilterOpen, setAllFilterOpen] = useState(false);
  const [allSortOpen, setAllSortOpen] = useState(false);
  const [todayMode, setTodayModeState] = useState<'list' | 'plan'>(() =>
    readStored('box:today-view-mode', ['list', 'plan'], 'list') as 'list' | 'plan'
  );
  const setTodayMode = (next: 'list' | 'plan') => {
    setTodayModeState(next);
    try {
      localStorage.setItem('box:today-view-mode', next);
    } catch {}
  };

  const load = useCallback(async () => {
    try {
      const [taskList, eventList, tagList] = await Promise.all([
        taskRepo.list(),
        eventRepo.list(),
        tagRepo.listAll(),
      ]);
      setTasks(taskList);
      setEvents(eventList);
      const next: Record<string, Tag> = {};
      tagList.forEach((tag) => (next[tag.id] = tag));
      setTagsMap(next);
    } catch (err) {
      console.error('Failed to load tasks for the tasks view:', err);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  useEffect(() => syncManager.onDataChange(() => void load()), [load]);

  const changeView = (next: 'list' | 'board') => {
    setView(next);
    writeStored('box:tasks-all-view-mode', next);
  };

  const changePeriodView = (next: 'list' | 'calendar') => {
    setPeriodView(next);
    writeStored('box:tasks-period-view-mode', next);
  };

  const changeAllFilter = (next: TodoFilter) => {
    setAllFilter(next);
    writeStored('box:all-filter', next);
  };

  const changeAllSort = (next: TodoSort) => {
    setAllSort(next);
    writeStored('box:all-sort', next);
  };

  const refresh = useCallback(() => {
    void load();
    onTaskChanged?.();
  }, [load, onTaskChanged]);

  // The assistant and MCP clients write behind this screen's back.
  useEffect(() => {
    const handler = () => {
      void load();
    };
    window.addEventListener(DATA_CHANGED_EVENT, handler);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handler);
  }, [load]);

  const groups = useMemo<TaskGroup[]>(() => {
    const active = tasks.filter((task) => task.status !== 'dropped');

    if (range === 'week') {
      return Array.from({ length: 7 }, (_, index) => addJalaliDays(selectedDateKey, index)).map(
        (key) => ({
          key,
          title: dayLabel(key),
          tasks: active.filter((task) => isTaskOccurringOnDate(task, key)),
        })
      );
    }

    if (range === 'month') {
      const j = parseJalaliKey(selectedDateKey);
      const length = getJalaliMonthLength(j.jy, j.jm);
      const out: TaskGroup[] = [];
      for (let day = 1; day <= length; day += 1) {
        const key = formatJalaliKey({ jy: j.jy, jm: j.jm, jd: day });
        const list = active.filter((task) => isTaskOccurringOnDate(task, key));
        if (list.length) out.push({ key, title: dayLabel(key), tasks: list });
      }
      return out;
    }

    if (range === 'year') {
      const j = parseJalaliKey(selectedDateKey);
      const out: TaskGroup[] = [];
      for (let month = 1; month <= 12; month += 1) {
        const length = getJalaliMonthLength(j.jy, month);
        const list: Task[] = [];
        const seen = new Set<string>();
        for (let day = 1; day <= length; day += 1) {
          const key = formatJalaliKey({ jy: j.jy, jm: month, jd: day });
          active.forEach((task) => {
            if (seen.has(task.id)) return;
            if (isTaskOccurringOnDate(task, key)) {
              seen.add(task.id);
              list.push(task);
            }
          });
        }
        if (list.length) {
          out.push({
            key: `m-${month}`,
            title: `${PERSIAN_MONTH_NAMES[month - 1]} ${toPersianDigits(j.jy)}`,
            tasks: list,
          });
        }
      }
      return out;
    }

    return [];
  }, [tasks, range, selectedDateKey]);

  const openCount = useMemo(() => tasks.filter((task) => task.status === 'open').length, [tasks]);

  /* Which days of the visible month already have something on them. */
  const datesWithTasks = useMemo(() => {
    const j = parseJalaliKey(selectedDateKey);
    const length = getJalaliMonthLength(j.jy, j.jm);
    const active = tasks.filter((task) => task.status !== 'dropped');
    const set = new Set<string>();
    for (let day = 1; day <= length; day += 1) {
      const key = formatJalaliKey({ jy: j.jy, jm: j.jm, jd: day });
      if (active.some((task) => isTaskOccurringOnDate(task, key))) set.add(key);
    }
    return set;
  }, [tasks, selectedDateKey]);

  const { title: periodTitle, subtitle: periodSubtitle } = periodHeading(
    selectedDateKey,
    range,
    openCount
  );

  const calendarRange = range === 'week' || range === 'month' || range === 'year';
  const showingCalendar = calendarRange && periodView === 'calendar';

  const currentRange = RANGES.find((item) => item.id === range) ?? RANGES[0];
  const RangeIcon = currentRange.Icon;
  const activeAllFilter = ALL_FILTERS.find((item) => item.id === allFilter) ?? ALL_FILTERS[0];
  const activeAllSort = ALL_SORTS.find((item) => item.id === allSort) ?? ALL_SORTS[0];

  const rangeTriggerLabel = range === 'today' ? 'امروز' : currentRange.label;

  const selectedJalali = parseJalaliKey(selectedDateKey);
  const selectedWeekday = getFullPersianWeekdayName(
    jalaliToDate(selectedJalali.jy, selectedJalali.jm, selectedJalali.jd)
  );
  const todayKey = getTodayJalaliKey();
  const [isDropTarget, setIsDropTarget] = useState(false);
  const [enteredTodayFromAll, setEnteredTodayFromAll] = useState(false);
  const prevRangeRef = useRef<TaskRange>(range);

  useEffect(() => {
    const prev = prevRangeRef.current;
    prevRangeRef.current = range;
    if (prev === 'all' && range === 'today') {
      setEnteredTodayFromAll(true);
      const timer = window.setTimeout(() => setEnteredTodayFromAll(false), 320);
      return () => window.clearTimeout(timer);
    }
  }, [range]);

  const rangeMenu = (
    <DropdownMenu open={rangeMenuOpen} onOpenChange={setRangeMenuOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="انتخاب دوره و نما"
          className="flex h-8 items-center gap-1.5 rounded-full bg-secondary/70 px-3 text-[12px] font-medium text-foreground outline-none transition-colors hover:bg-secondary"
        >
          <RangeIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span>{rangeTriggerLabel}</span>
          <RiArrowDownSLine className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={6} className="w-[300px] p-1.5" style={{ zIndex: 700 }}>
        <DropdownMenuLabel className="px-1.5 py-1 text-[10px] font-medium text-subtle">
          دوره
        </DropdownMenuLabel>
        <div
          role="group"
          aria-label="انتخاب دوره"
          className="grid grid-cols-5 gap-0.5 rounded-xl bg-secondary/60 p-0.5"
        >
          {RANGES.map((item) => {
            const active = item.id === range;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRangeMenuOpen(false);
                  onRangeChange(item.id);
                }}
                aria-pressed={active}
                className={`flex min-w-0 flex-col items-center gap-1.5 rounded-[9px] px-1 py-2 text-[10.5px] font-medium transition-colors ${
                  active
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-card/50 hover:text-foreground'
                }`}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {(calendarRange || range === 'all') && <DropdownMenuSeparator />}

        {calendarRange && (
          <>
            <DropdownMenuLabel className="px-2 py-1 text-[10px] font-medium text-subtle">
              نما
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={() => changePeriodView('calendar')}>
              <CalendarDays className="size-3.5 text-muted-foreground" />
              <span>تقویم</span>
              {periodView === 'calendar' && <RiCheckLine className="ms-auto size-3.5" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => changePeriodView('list')}>
              <RiListUnordered className="size-3.5 text-muted-foreground" />
              <span>فهرست</span>
              {periodView === 'list' && <RiCheckLine className="ms-auto size-3.5" />}
            </DropdownMenuItem>
          </>
        )}

        {range === 'all' && (
          <>
            <DropdownMenuLabel className="px-2 py-1 text-[10px] font-medium text-subtle">
              نما
            </DropdownMenuLabel>
            <DropdownMenuItem onClick={() => changeView('list')}>
              <RiListUnordered className="size-3.5 text-muted-foreground" />
              <span>لیست</span>
              {view === 'list' && <RiCheckLine className="ms-auto size-3.5" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => changeView('board')}>
              <RiLayoutColumnLine className="size-3.5 text-muted-foreground" />
              <span>تخته</span>
              {view === 'board' && <RiCheckLine className="ms-auto size-3.5" />}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  /** A drag that carries `migrate:` is a task from the inbox; dropping it on
   *  the day schedules it there. Drops inside the stream are handled there. */
  const handleTodayDrop = async (event: React.DragEvent) => {
    setIsDropTarget(false);
    const taskId = getTaskDragId(event);
    if (!taskId) return;
    event.preventDefault();
    await taskRepo.migrate(taskId, selectedDateKey);
    refresh();
  };

  /* Today: clean single reading column inside the main workspace surface.
     «همه کارها», mini calendar, and AI assistant live in the shell's utility panel. */
  if (range === 'today') {
    return (
      <div
        dir="rtl"
        className={`flex min-h-0 w-full flex-1 flex-col overflow-hidden transition-colors ${
          enteredTodayFromAll ? 'today-enter-from-right' : ''
        } ${isDropTarget ? 'ring-1 ring-inset ring-foreground/25' : ''}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('text/plain')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setIsDropTarget(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node)) return;
          setIsDropTarget(false);
        }}
        onDrop={handleTodayDrop}
      >
        <MobileScrollArea
          className="min-h-0 flex-1"
          contentClassName="mx-auto flex min-h-full w-full max-w-[780px] flex-col pb-20"
        >
          <header className="flex items-start justify-between gap-2 px-4 pt-5 sm:px-5">
            <div className="min-w-0">
              <h1 className="truncate font-darvish text-[28px] font-semibold leading-9 tracking-normal text-foreground">
                {selectedWeekday}
              </h1>
              <p className="mt-0.5 truncate text-[12px] leading-5 text-muted-foreground">
                {formatJalaliDisplay(selectedJalali)}
                {selectedDateKey === todayKey && (
                  <span className="ms-1.5 text-foreground/65">· امروز</span>
                )}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              {/* Woday 1.6.3 Today ▸ List | Plan switcher */}
              <div className="inline-flex items-center rounded-full bg-secondary/70 p-0.5">
                <button
                  type="button"
                  onClick={() => setTodayMode('list')}
                  className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    todayMode === 'list'
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <RiListUnordered className="size-3.5" />
                  <span>فهرست</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTodayMode('plan')}
                  className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    todayMode === 'plan'
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <RiTimeLine className="size-3.5" />
                  <span>برنامه</span>
                </button>
              </div>

              {selectedDateKey !== todayKey && (
                <button
                  type="button"
                  onClick={() => onSelectDate(todayKey)}
                  className="flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-[12px] font-semibold text-background shadow-xs outline-none transition-opacity hover:opacity-90 cursor-pointer"
                >
                  <RiArrowGoBackLine className="size-3.5 shrink-0" />
                  <span>رفتن به امروز</span>
                </button>
              )}
              <Tooltip content="روز قبلی" side="bottom">
                <button
                  type="button"
                  onClick={() => onSelectDate(addJalaliDays(selectedDateKey, -1))}
                  aria-label="قبلی"
                  className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <RiArrowRightSLine className="size-4" />
                </button>
              </Tooltip>
              <Tooltip content="روز بعدی" side="bottom">
                <button
                  type="button"
                  onClick={() => onSelectDate(addJalaliDays(selectedDateKey, 1))}
                  aria-label="بعدی"
                  className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <RiArrowLeftSLine className="size-4" />
                </button>
              </Tooltip>
            </div>
          </header>

          <MonthDayStrip
            selectedDateKey={selectedDateKey}
            onSelectDate={onSelectDate}
            datesWithTasks={datesWithTasks}
            onAddTask={
              onAddTaskForDate ??
              ((key) => {
                onSelectDate(key);
                onOpenAdd();
              })
            }
          />

          <DayInsightBanner
            selectedDateKey={selectedDateKey}
            selectedWeekday={selectedWeekday}
            tasks={tasks}
            events={events}
          />

          <YesterdayRolloverCard
            selectedDateKey={selectedDateKey}
            tasks={tasks}
            onTasksChanged={() => {
              void load();
              onTaskChanged?.();
            }}
          />

          <EveningReviewCard
            selectedDateKey={selectedDateKey}
            tasks={tasks}
            onChanged={() => {
              void load();
              onTaskChanged?.();
            }}
          />

          <div className="w-full flex-1">
            {todayMode === 'plan' ? (
              <TodayPlanView
                selectedDateKey={selectedDateKey}
                tasks={tasks.filter(
                  (t) => t.status !== 'dropped' && isTaskOccurringOnDate(t, selectedDateKey)
                )}
                events={events.filter(
                  (ev) => extractDateOnly(ev.start_at) === selectedDateKey
                )}
                tagsMap={tagsMap}
                onStatusChanged={() => {
                  void load();
                  onTaskChanged?.();
                }}
                onMigrateTask={async (taskId, targetDate) => {
                  await taskRepo.migrate(taskId, targetDate || selectedDateKey);
                  void load();
                  onTaskChanged?.();
                }}
                onOpenAdd={onOpenAdd}
              />
            ) : (
              todayContent
            )}
          </div>
        </MobileScrollArea>
      </div>
    );
  }

  return (
    <div dir="rtl" className="flex min-h-0 w-full flex-1 flex-col">
      {/* Fixed three-slot header: the title is in the same place in every view,
          so switching period or view never shifts the page's anchor. */}
      <header className="w-full shrink-0 px-5 pt-8 sm:px-6 sm:pt-10">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Right (start in RTL): the period switch. */}
          <div className="flex min-w-0 items-center">{rangeMenu}</div>

          {/* Centre: the period itself. The arrows hug the title, so the title
              keeps the same anchor while the sides change. */}
          <div className="flex min-w-0 items-center gap-0.5">
            {range !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectDate(shiftPeriod(selectedDateKey, range, -1))}
                title="قبلی"
                aria-label="قبلی"
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
              >
                <RiArrowRightSLine className="size-4" />
              </button>
            )}

            <div className="min-w-0 px-1 text-center">
              <h1 className="truncate whitespace-nowrap font-darvish text-[22px] font-semibold leading-7 tracking-normal text-foreground sm:text-[24px] sm:leading-8">
                {periodTitle}
              </h1>
              {periodSubtitle ? (
                <p className="truncate text-[11px] leading-4 text-muted-foreground">
                  {periodSubtitle}
                </p>
              ) : null}
            </div>

            {range !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectDate(shiftPeriod(selectedDateKey, range, 1))}
                title="بعدی"
                aria-label="بعدی"
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
              >
                <RiArrowLeftSLine className="size-4" />
              </button>
            )}
          </div>

          {/* Left (end): how this period is shown, and the way in to add. */}
          <div className="flex items-center justify-end gap-1.5">
            {range === 'all' && (
              <>
                <DropdownMenu open={allFilterOpen} onOpenChange={setAllFilterOpen}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="فیلتر کارها"
                      className="flex h-8 items-center gap-1 rounded-md border border-border/70 px-2.5 text-[11.5px] font-medium text-foreground outline-none transition-colors hover:bg-foreground/[0.05]"
                    >
                      <span>{activeAllFilter.label}</span>
                      <RiArrowDownSLine className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={6}
                    className="w-[168px] p-1.5"
                    style={{ zIndex: 700 }}
                  >
                    <DropdownMenuLabel className="px-1.5 py-1 text-[10px] font-medium text-subtle">
                      نمایش
                    </DropdownMenuLabel>
                    {ALL_FILTERS.map((item) => (
                      <DropdownMenuItem key={item.id} onClick={() => changeAllFilter(item.id)}>
                        <span>{item.label}</span>
                        {allFilter === item.id && <RiCheckLine className="ms-auto size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu open={allSortOpen} onOpenChange={setAllSortOpen}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`مرتب‌سازی · ${activeAllSort.label}`}
                      title={`مرتب‌سازی · ${activeAllSort.label}`}
                      className="flex size-8 items-center justify-center rounded-md border border-border/70 text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
                    >
                      <ListFilter className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={6}
                    className="w-[168px] p-1.5"
                    style={{ zIndex: 700 }}
                  >
                    <DropdownMenuLabel className="px-1.5 py-1 text-[10px] font-medium text-subtle">
                      مرتب‌سازی
                    </DropdownMenuLabel>
                    {ALL_SORTS.map((item) => (
                      <DropdownMenuItem key={item.id} onClick={() => changeAllSort(item.id)}>
                        <span>{item.label}</span>
                        {allSort === item.id && <RiCheckLine className="ms-auto size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}

            <button
              type="button"
              onClick={onOpenAdd}
              title="افزودن کار (T)"
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border/70 text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
            >
              <Plus className="size-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {showingCalendar ? (
        <div key={`calendar-${range}`} className="tab-pane min-h-0 w-full flex-1 overflow-hidden">
          {renderCalendar(range as CalendarMode)}
        </div>
      ) : (
        <MobileScrollArea
          className="flex-1"
          contentClassName="mx-auto w-full max-w-[1000px] pb-0 pt-0 flex min-h-full flex-col"
        >
          <div
            key={`${range}-${view}`}
            className={`flex w-full flex-1 flex-col pt-3 ${
              range === 'all' ? 'all-pane-settle' : 'tab-pane'
            }`}
          >
            {range === 'all' ? (
              <TodoView
                chromeless
                filter={allFilter}
                sort={allSort}
                viewMode={view === 'board' ? 'kanban' : 'list'}
                onViewModeChange={(mode) => changeView(mode === 'kanban' ? 'board' : 'list')}
                onTaskChanged={refresh}
              />
            ) : groups.length === 0 ? (
              <p className="px-1 py-10 text-center text-[12.5px] text-muted-foreground">
                {range === 'year' ? 'امسال کاری ثبت نشده' : 'در این دوره کاری ثبت نشده'}
              </p>
            ) : (
              <div className="w-full px-5 pb-28 sm:px-6">
                {groups.map((group) => (
                  <section key={group.key} className="w-full pt-3 first:pt-0">
                    <div className="flex items-baseline gap-2 px-1 pb-1">
                      <h2 className="truncate text-[13px] font-semibold tracking-tight text-foreground">
                        {group.title}
                      </h2>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {toPersianDigits(group.tasks.length)}
                      </span>
                    </div>

                    {group.tasks.length === 0 ? (
                      <p className="px-1 pb-1 text-[11.5px] text-muted-foreground/50">خالی</p>
                    ) : (
                      <div className="flex w-full flex-col">
                        {group.tasks.map((task, index) => (
                          <TaskItemRow
                            key={`${group.key}-${task.id}`}
                            task={task}
                            tagsMap={tagsMap}
                            currentDateKey={group.key}
                            onStatusChanged={refresh}
                            isLast={index === group.tasks.length - 1}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </div>
        </MobileScrollArea>
      )}
    </div>
  );
};
