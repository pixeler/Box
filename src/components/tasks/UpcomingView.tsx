import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { EventItem, Note, Tag, Task } from '@/types/models';
import { eventRepo, noteRepo, tagRepo, taskRepo } from '@/repositories';
import {
  PERSIAN_MONTH_NAMES,
  addJalaliDays,
  extractDateOnly,
  getFullPersianWeekdayName,
  getIranianDayOfWeek,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { parseQuickTaskInput } from '@/lib/quickTaskParser';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { NoteItemRow } from '@/components/stream/NoteItemRow';
import { MobileScrollArea } from '@/components/layout/MobileScrollArea';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarView,
  RiLayoutColumnLine,
  RiListUnordered,
} from '@remixicon/react';

export interface UpcomingViewProps {
  onDataChanged?: () => void;
}

const AGENDA_DAYS = 30;
const BOARD_DAYS = 7;
const WEEK_DAYS = 7;
const LAYOUT_STORAGE_KEY = 'box_upcoming_layout_v1';

type UpcomingLayout = 'agenda' | 'board' | 'week';

const readSavedLayout = (): UpcomingLayout => {
  try {
    const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (saved === 'agenda' || saved === 'board' || saved === 'week') return saved;
  } catch {}
  return 'agenda';
};

/** یک بازهٔ روزها را با نام ماه کوتاه می‌نویسد: «۱۷ تا ۲۳ آذر». */
const rangeLabelForKeys = (keys: string[]): string => {
  if (!keys.length) return '';
  const first = parseJalaliKey(keys[0]);
  const last = parseJalaliKey(keys[keys.length - 1]);
  const m1 = PERSIAN_MONTH_NAMES[first.jm - 1];
  const m2 = PERSIAN_MONTH_NAMES[last.jm - 1];
  if (first.jy !== last.jy) {
    return `${toPersianDigits(first.jd)} ${m1} ${toPersianDigits(first.jy)} تا ${toPersianDigits(
      last.jd
    )} ${m2} ${toPersianDigits(last.jy)}`;
  }
  if (first.jm === last.jm) {
    return `${toPersianDigits(first.jd)} تا ${toPersianDigits(last.jd)} ${m2}`;
  }
  return `${toPersianDigits(first.jd)} ${m1} تا ${toPersianDigits(last.jd)} ${m2}`;
};

/** Tiny Woday-style radial day progress ring (coral arc over subtle muted track). */
export const DayProgressRing: React.FC<{ done: number; total: number; isToday?: boolean }> = ({
  done,
  total,
  isToday = false,
}) => {
  const r = 6;
  const c = 2 * Math.PI * r;
  /* An empty day has no progress to draw; the ring only reports real work. */
  const ratio = total > 0 ? Math.min(1, done / total) : 0;
  const dashOffset = c * (1 - ratio);

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="shrink-0 -rotate-90"
    >
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className={isToday ? 'text-foreground/25' : 'text-border'}
      />
      {ratio > 0 && (
        <circle
          cx="8"
          cy="8"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          className={done === total && total > 0 ? 'text-emerald-500' : 'text-rose-500'}
        />
      )}
    </svg>
  );
};

/**
 * Minimal Woday-inspired Upcoming view:
 * - Zero divider lines in Agenda mode (pure whitespace rhythm)
 * - Right column: weekday name + short Jalali date (Today highlighted in coral)
 * - Left column: events + our exact `TaskItemRow` cards (100% consistent across the app)
 * - Open, borderless Woday-style Board columns with radial progress ring + visible date range
 */
export const UpcomingView: React.FC<UpcomingViewProps> = ({ onDataChanged }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [layout, setLayout] = useState<UpcomingLayout>(readSavedLayout);
  const [dayOffset, setDayOffset] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [newTaskDraft, setNewTaskDraft] = useState('');

  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);
  const todayWeekdayIndex = (() => {
    const t = parseJalaliKey(todayKey);
    return getIranianDayOfWeek(jalaliToDate(t.jy, t.jm, t.jd));
  })();

  const loadAll = useCallback(async () => {
    try {
      const [t, e, n, tags] = await Promise.all([
        taskRepo.list(),
        eventRepo.list(),
        noteRepo.list(),
        tagRepo.listAll(),
      ]);
      setTasks(t.filter((item) => item.status !== 'dropped'));
      setEvents(e);
      setNotes(n.filter((item) => Boolean(extractDateOnly(item.date_key || ''))));
      const map: Record<string, Tag> = {};
      tags.forEach((tag) => (map[tag.id] = tag));
      setTagsMap(map);
    } catch {}
  }, []);

  /* The chosen layout is a preference, not view state: keep it between visits. */
  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, layout);
    } catch {}
  }, [layout]);

  useEffect(() => {
    void loadAll();
    const refresh = () => void loadAll();
    window.addEventListener('box:data-changed', refresh);
    return () => window.removeEventListener('box:data-changed', refresh);
  }, [loadAll]);

  const handleStatusChanged = useCallback(() => {
    void loadAll();
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    onDataChanged?.();
  }, [loadAll, onDataChanged]);

  const buildDayMeta = useCallback(
    (dateKey: string) => {
      const parsed = parseJalaliKey(dateKey);
      const jsDate = jalaliToDate(parsed.jy, parsed.jm, parsed.jd);
      const weekday = getFullPersianWeekdayName(jsDate);
      const shortDate = `${toPersianDigits(parsed.jd)} ${PERSIAN_MONTH_NAMES[parsed.jm - 1]}`;
      const isToday = dateKey === todayKey;
      const isTomorrow = dateKey === tomorrowKey;
      return {
        dateKey,
        title: isToday ? 'امروز' : weekday,
        weekday,
        shortDate,
        isToday,
        isTomorrow,
      };
    },
    [todayKey, tomorrowKey]
  );

  const getDayTaskStats = useCallback(
    (dateKey: string) => {
      const occurring = tasks.filter((t) => isTaskOccurringOnDate(t, dateKey));
      const openTasks = occurring
        .filter((t) => {
          const isRec = Boolean(t.recurrence_rule && t.recurrence_rule !== 'none');
          if (isRec) return !t.done_dates?.includes(dateKey);
          return t.status === 'open';
        })
        .sort((a, b) => (a.due_time || '99:99').localeCompare(b.due_time || '99:99'));
      const doneCount = occurring.length - openTasks.length;
      return { openTasks, totalCount: occurring.length, doneCount };
    },
    [tasks]
  );

  const getDayEvents = useCallback(
    (dateKey: string): EventItem[] =>
      events
        .filter((ev) => extractDateOnly(ev.start_at) === dateKey)
        .sort((a, b) => (a.start_at || '').localeCompare(b.start_at || '')),
    [events]
  );

  /* Notes that belong to a day through their `date_key`. */
  const getDayNotes = useCallback(
    (dateKey: string): Note[] =>
      notes.filter((note) => extractDateOnly(note.date_key || '') === dateKey),
    [notes]
  );

  /* Every one of the next 30 days is listed, empty or not: a day skipped here
     is a day you cannot add a task to from this view. */
  const agendaDays = useMemo(() => {
    const list = [];
    for (let i = 0; i < AGENDA_DAYS; i++) {
      const dateKey = addJalaliDays(todayKey, i);
      const { openTasks, totalCount, doneCount } = getDayTaskStats(dateKey);
      list.push({
        ...buildDayMeta(dateKey),
        tasks: openTasks,
        events: getDayEvents(dateKey),
        notes: getDayNotes(dateKey),
        totalCount,
        doneCount,
      });
    }
    return list;
  }, [todayKey, buildDayMeta, getDayTaskStats, getDayEvents, getDayNotes]);

  // 7-day window for Woday-style open Board mode
  const boardDays = useMemo(() => {
    const startKey = addJalaliDays(todayKey, dayOffset);
    return Array.from({ length: BOARD_DAYS }, (_, idx) => {
      const dateKey = addJalaliDays(startKey, idx);
      const { openTasks, totalCount, doneCount } = getDayTaskStats(dateKey);
      return {
        ...buildDayMeta(dateKey),
        tasks: openTasks,
        events: getDayEvents(dateKey),
        notes: getDayNotes(dateKey),
        totalCount,
        doneCount,
      };
    });
  }, [todayKey, dayOffset, buildDayMeta, getDayTaskStats, getDayEvents, getDayNotes]);

  const boardRangeLabel = useMemo(() => {
    if (!boardDays.length) return '۷ روز آینده';
    return rangeLabelForKeys(boardDays.map((day) => day.dateKey));
  }, [boardDays]);

  /* نمای هفته: شنبهٔ همین هفته (یا هفتهٔ جابه‌جا شده) تا جمعه، همه در یک نگاه. */
  const weekStartKey = addJalaliDays(todayKey, weekOffset * WEEK_DAYS - todayWeekdayIndex);

  const weekDays = useMemo(() => {
    return Array.from({ length: WEEK_DAYS }, (_, idx) => {
      const dateKey = addJalaliDays(weekStartKey, idx);
      const { openTasks, totalCount, doneCount } = getDayTaskStats(dateKey);
      return {
        ...buildDayMeta(dateKey),
        tasks: openTasks,
        events: getDayEvents(dateKey),
        notes: getDayNotes(dateKey),
        totalCount,
        doneCount,
      };
    });
  }, [weekStartKey, buildDayMeta, getDayTaskStats, getDayEvents, getDayNotes]);

  const weekRangeLabel = useMemo(
    () => rangeLabelForKeys(weekDays.map((day) => day.dateKey)),
    [weekDays]
  );

  const isShifted = layout === 'week' ? weekOffset !== 0 : dayOffset !== 0;
  const shiftWindow = (direction: 1 | -1) => {
    if (layout === 'week') setWeekOffset((offset) => offset + direction);
    else setDayOffset((offset) => offset + direction * BOARD_DAYS);
  };
  const resetWindow = () => {
    setDayOffset(0);
    setWeekOffset(0);
  };

  const handleDropOnDay = async (targetDateKey: string, event: React.DragEvent) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData('text/plain');
    const id = raw.startsWith('migrate:') ? raw.slice('migrate:'.length) : draggedTaskId;
    setDraggedTaskId(null);
    setDropTargetKey(null);
    if (!id) return;
    await taskRepo.update(id, { due_date: targetDateKey });
    handleStatusChanged();
    const moved = parseJalaliKey(targetDateKey);
    toast.show(
      `به ${toPersianDigits(moved.jd)} ${PERSIAN_MONTH_NAMES[moved.jm - 1]} منتقل شد`
    );
  };

  /* The quick row speaks the same shorthand as every other composer:
     «امروز»، «فردا»، «#برچسب»، «!» و «~۳۰د». */
  const handleQuickAdd = async (e: React.FormEvent, dateKey: string) => {
    e.preventDefault();
    const raw = newTaskDraft.trim();
    if (!raw) return;
    const parsed = parseQuickTaskInput(raw);
    setNewTaskDraft('');
    setAddingKey(null);
    const tagIds: string[] = [];
    for (const name of parsed.tagNames) {
      try {
        const tag = await tagRepo.getOrCreate(name, 'inline');
        if (tag && !tagIds.includes(tag.id)) tagIds.push(tag.id);
      } catch {}
    }
    await taskRepo.create({
      entry_id: null,
      box_id: null,
      title: parsed.cleanTitle || raw,
      status: 'open',
      due_date: parsed.dueDate ?? dateKey,
      duration_minutes: parsed.durationMinutes,
      priority: parsed.priority,
      tag_ids: tagIds,
    });
    handleStatusChanged();
  };

  const renderNoteRow = (note: Note) => (
    <NoteItemRow
      key={`note-${note.id}`}
      note={note}
      tagsMap={tagsMap}
      onStatusChanged={handleStatusChanged}
      isLast
    />
  );

  const renderEventRow = (ev: EventItem) => {
    const timePart = ev.start_at.includes(' ') ? ev.start_at.split(' ')[1] : '';
    return (
      <div
        key={`ev-${ev.id}`}
        className="flex items-start gap-2.5 rounded-xl bg-secondary/45 px-3 py-2.5 text-right"
      >
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-rose-500" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium text-foreground">{ev.title}</div>
          {timePart && (
            <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
              {toPersianDigits(timePart)}
            </div>
          )}
        </div>
      </div>
    );
  };

  /* An empty day keeps a visible, quiet row to add into; a day that already has
     something reveals it on hover, so the list stays calm. */
  const renderInlineAdd = (dateKey: string, alwaysVisible = false) => {
    if (addingKey === dateKey) {
      return (
        <form onSubmit={(e) => void handleQuickAdd(e, dateKey)} className="pt-0.5">
          <input
            autoFocus
            value={newTaskDraft}
            onChange={(e) => setNewTaskDraft(e.target.value)}
            onBlur={() => {
              if (!newTaskDraft.trim()) setAddingKey(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setNewTaskDraft('');
                setAddingKey(null);
              }
            }}
            placeholder="عنوان کار… (امروز، #برچسب، !)"
            className="h-9 w-full rounded-xl bg-secondary/50 px-3 text-[12.5px] text-foreground outline-none ring-1 ring-ring/50"
          />
        </form>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          setAddingKey(dateKey);
          setNewTaskDraft('');
        }}
        className={cn(
          'flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] text-muted-foreground/65 transition-all hover:bg-secondary/50 hover:text-foreground focus:opacity-100 cursor-pointer',
          alwaysVisible
            ? 'opacity-100'
            : 'opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100'
        )}
      >
        <RiAddLine className="size-3.5" />
        <span>کار جدید</span>
      </button>
    );
  };

  return (
    <div dir="rtl" className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
      {/* Minimal borderless Header */}
      <header
        className={cn(
          'flex w-full shrink-0 items-start justify-between gap-3 px-4 pb-2 pt-5 sm:px-6',
          layout === 'agenda' && 'mx-auto max-w-[780px]'
        )}
      >
        <div className="min-w-0">
          <h1 className="truncate font-darvish text-[28px] font-semibold leading-9 tracking-normal text-foreground">
            پیش‌رو
          </h1>
          <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">
            {layout === 'agenda'
              ? '۳۰ روز آینده'
              : layout === 'week'
                ? `شنبه تا جمعه · ${weekRangeLabel}`
                : boardRangeLabel}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 pt-1">
          {layout !== 'agenda' && (
            <>
              <button
                type="button"
                onClick={resetWindow}
                className={cn(
                  'flex h-8 items-center rounded-full px-3 text-[12px] font-medium transition-colors cursor-pointer',
                  isShifted
                    ? 'bg-foreground text-background hover:opacity-90'
                    : 'bg-secondary/70 text-foreground hover:bg-secondary'
                )}
              >
                امروز
              </button>
              <button
                type="button"
                onClick={() => shiftWindow(-1)}
                aria-label="روزهای قبل"
                className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiArrowRightSLine className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftWindow(1)}
                aria-label="روزهای بعد"
                className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiArrowLeftSLine className="size-4" />
              </button>
            </>
          )}

          {/* Compact Woday-style [Board | List] pill switcher */}
          <div className="inline-flex items-center rounded-full bg-secondary/70 p-0.5">
            <button
              type="button"
              onClick={() => setLayout('week')}
              aria-label="نمای هفته"
              aria-pressed={layout === 'week'}
              className={cn(
                'flex size-7 items-center justify-center rounded-full transition-colors cursor-pointer',
                layout === 'week'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <RiCalendarView className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('board')}
              aria-label="نمای ستونی"
              aria-pressed={layout === 'board'}
              className={cn(
                'flex size-7 items-center justify-center rounded-full transition-colors cursor-pointer',
                layout === 'board'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <RiLayoutColumnLine className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('agenda')}
              aria-label="نمای فهرستی"
              aria-pressed={layout === 'agenda'}
              className={cn(
                'flex size-7 items-center justify-center rounded-full transition-colors cursor-pointer',
                layout === 'agenda'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <RiListUnordered className="size-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {layout === 'agenda' ? (
        <MobileScrollArea
          className="min-h-0 flex-1"
          contentClassName="mx-auto w-full max-w-[780px] space-y-7 px-4 pb-16 pt-4 sm:px-5"
        >
          {agendaDays.map((day) => {
            const isDrop = dropTargetKey === day.dateKey;
            const isEmpty =
              day.tasks.length === 0 && day.events.length === 0 && day.notes.length === 0;
            return (
              <section
                key={day.dateKey}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetKey(day.dateKey);
                }}
                onDragLeave={() => setDropTargetKey(null)}
                onDrop={(e) => void handleDropOnDay(day.dateKey, e)}
                className={cn(
                  'group/day flex flex-col gap-2 rounded-2xl transition-colors sm:flex-row sm:items-start sm:gap-5',
                  isDrop && 'bg-secondary/35 p-2 -m-2'
                )}
              >
                {/* Right Column (in RTL): Weekday & Short Jalali Date */}
                <div className="w-24 shrink-0 pt-1 text-right sm:w-28">
                  <div
                    className={cn(
                      'text-[15px] font-bold leading-snug',
                      day.isToday ? 'text-rose-500' : 'text-foreground'
                    )}
                  >
                    {day.title}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-muted-foreground/75">
                    {day.shortDate}
                  </div>
                </div>

                {/* Left Column: Events + Our Unified TaskItemRow Cards */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  {day.events.map(renderEventRow)}
                  {day.notes.map(renderNoteRow)}

                  {day.tasks.map((task, idx) => (
                    <TaskItemRow
                      key={task.id}
                      task={task}
                      tagsMap={tagsMap}
                      currentDateKey={day.dateKey}
                      onStatusChanged={handleStatusChanged}
                      isLast={idx === day.tasks.length - 1}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', `migrate:${task.id}`);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDropTargetKey(null);
                      }}
                    />
                  ))}

                  {renderInlineAdd(day.dateKey, isEmpty)}
                </div>
              </section>
            );
          })}
        </MobileScrollArea>
      ) : layout === 'week' ? (
        /* نمای هفته: هفت روز در دو سطر (۴ + ۳) زیر هم، تا کل هفته در یک نگاه دیده شود */
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-12 pt-3 sm:px-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {weekDays.map((day) => {
              const isDrop = dropTargetKey === day.dateKey;
              const isEmpty =
                day.tasks.length === 0 && day.events.length === 0 && day.notes.length === 0;
              return (
                <div
                  key={day.dateKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTargetKey(day.dateKey);
                  }}
                  onDragLeave={() => setDropTargetKey(null)}
                  onDrop={(e) => void handleDropOnDay(day.dateKey, e)}
                  className={cn(
                    'group/day flex min-h-[168px] flex-col rounded-2xl border border-border/40 bg-secondary/[0.14] p-2.5 transition-colors',
                    isDrop && 'bg-secondary/35 ring-1 ring-foreground/20'
                  )}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'truncate text-[13px] font-bold',
                        day.isToday ? 'text-rose-500' : 'text-foreground'
                      )}
                    >
                      {day.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[10.5px] text-muted-foreground/75">
                        {day.shortDate}
                      </span>
                      <DayProgressRing
                        done={day.doneCount}
                        total={day.totalCount}
                        isToday={day.isToday}
                      />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    {day.events.map(renderEventRow)}
                    {day.notes.map(renderNoteRow)}

                    {day.tasks.map((task, idx) => (
                      <TaskItemRow
                        key={task.id}
                        task={task}
                        tagsMap={tagsMap}
                        currentDateKey={day.dateKey}
                        onStatusChanged={handleStatusChanged}
                        isLast={idx === day.tasks.length - 1}
                        draggable
                        onDragStart={(e) => {
                          setDraggedTaskId(task.id);
                          e.dataTransfer.setData('text/plain', `migrate:${task.id}`);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDropTargetKey(null);
                        }}
                      />
                    ))}

                    {renderInlineAdd(day.dateKey, isEmpty)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Woday-style Open Multi-Day Column Board (transparent columns, radial ring, unified TaskItemRow) */
        <div className="flex min-h-0 flex-1 overflow-x-auto px-4 pb-10 pt-3 sm:px-6">
          {boardDays.map((day) => {
            const isDrop = dropTargetKey === day.dateKey;
            return (
              <div
                key={day.dateKey}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropTargetKey(day.dateKey);
                }}
                onDragLeave={() => setDropTargetKey(null)}
                onDrop={(e) => void handleDropOnDay(day.dateKey, e)}
                className={cn(
                  'group/day flex w-[276px] shrink-0 flex-col border-e border-border/25 px-3 first:ps-0 last:border-e-0 transition-colors',
                  isDrop && 'bg-secondary/25 rounded-2xl'
                )}
              >
                {/* Open Column Header: Weekday on right, short date + radial ring on left */}
                <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
                  <span
                    className={cn(
                      'text-[14.5px] font-bold',
                      day.isToday ? 'text-rose-500' : 'text-foreground'
                    )}
                  >
                    {day.title}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11.5px] text-muted-foreground/75">{day.shortDate}</span>
                    <DayProgressRing
                      done={day.doneCount}
                      total={day.totalCount}
                      isToday={day.isToday}
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto no-scrollbar">
                  {day.events.map(renderEventRow)}
                  {day.notes.map(renderNoteRow)}
                  {day.tasks.map((task, idx) => (
                    <TaskItemRow
                      key={task.id}
                      task={task}
                      tagsMap={tagsMap}
                      currentDateKey={day.dateKey}
                      onStatusChanged={handleStatusChanged}
                      isLast={idx === day.tasks.length - 1}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        e.dataTransfer.setData('text/plain', `migrate:${task.id}`);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDropTargetKey(null);
                      }}
                    />
                  ))}
                  <div className="pt-1">
                    {renderInlineAdd(
                      day.dateKey,
                      day.tasks.length === 0 &&
                        day.events.length === 0 &&
                        day.notes.length === 0
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
