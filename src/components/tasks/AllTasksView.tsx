import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Box, Tag, Task } from '@/types/models';
import { boxRepo, tagRepo, taskRepo } from '@/repositories';
import { syncManager } from '@/lib/sync';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import {
  PERSIAN_MONTH_NAMES,
  addJalaliDays,
  extractDateOnly,
  getFullPersianWeekdayName,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { getTaskDragId, setTaskDragData } from '@/lib/taskDrag';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { TaskComposer } from './TaskComposer';
import { BulkTaskActionBar } from './BulkTaskActionBar';
import { DayProgressRing } from './UpcomingView';
import { TodoView } from '@/components/todo/TodoView';
import {
  RiAddLine,
  RiCheckboxMultipleLine,
  RiInboxLine,
  RiLayoutColumnLine,
  RiListUnordered,
} from '@remixicon/react';

type TasksViewMode = 'board' | 'list' | 'inbox';

interface AllTasksViewProps {
  onChanged?: () => void | Promise<void>;
  dataVersion?: number;
}

interface BoardColumn {
  id: string;
  title: string;
  subtitle?: string;
  accent?: boolean;
  /** Target date key when dropping or adding a task in this column; null = unscheduled; undefined = read-only date (overdue). */
  targetDateKey?: string | null;
  tasks: Task[];
  totalCount: number;
  doneCount: number;
}

const VIEW_MODE_KEY = 'box:all-tasks-view-mode';

const readViewMode = (): TasksViewMode => {
  try {
    const saved = localStorage.getItem(VIEW_MODE_KEY);
    if (saved === 'board' || saved === 'list' || saved === 'inbox') return saved;
  } catch {}
  return 'board';
};

const formatDayColumnTitle = (dateKey: string): string => {
  const j = parseJalaliKey(dateKey);
  const weekday = getFullPersianWeekdayName(jalaliToDate(j.jy, j.jm, j.jd));
  return `${toPersianDigits(j.jd)} ${PERSIAN_MONTH_NAMES[j.jm - 1]}، ${weekday}`;
};

/**
 * `#/tasks`: Woday-inspired All Tasks board with time-bucketed columns
 * (Overdue, Today, Tomorrow, upcoming days, This Week, Later, Unscheduled),
 * drag-and-drop rescheduling, inline quick-add, and multi-select bulk actions.
 */
export const AllTasksView: React.FC<AllTasksViewProps> = ({ onChanged, dataVersion }) => {
  const [viewMode, setViewModeState] = useState<TasksViewMode>(readViewMode);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [addingColumnId, setAddingColumnId] = useState<string | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropColumnId, setDropColumnId] = useState<string | null>(null);

  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);
  const day2Key = addJalaliDays(todayKey, 2);
  const day3Key = addJalaliDays(todayKey, 3);
  const weekEndKey = addJalaliDays(todayKey, 7);

  const setViewMode = (mode: TasksViewMode) => {
    setViewModeState(mode);
    setSelectedIds(new Set());
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {}
  };

  const load = useCallback(async () => {
    try {
      const [allTasks, allBoxes, allTags] = await Promise.all([
        taskRepo.list(),
        boxRepo.list(),
        tagRepo.listAll(),
      ]);
      setTasks(allTasks);
      setBoxes(allBoxes);
      setTags(allTags);
    } catch (error) {
      console.error('Failed to load tasks in AllTasksView:', error);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener('task-updated', refresh);
    const unsub = syncManager.onDataChange(refresh);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('task-updated', refresh);
      unsub();
    };
  }, [load]);

  // Escape exits multi-select cleanly
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIds.size]);

  const tagsMap = useMemo(() => {
    const map: Record<string, Tag> = {};
    tags.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [tags]);

  const boxesMap = useMemo(() => {
    const map: Record<string, Box> = {};
    boxes.forEach((b) => {
      map[b.id] = b;
    });
    return map;
  }, [boxes]);

  const handleMutated = useCallback(async () => {
    await load();
    await onChanged?.();
  }, [load, onChanged]);

  const toggleSelectTask = useCallback((taskId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const columns = useMemo<BoardColumn[]>(() => {
    const activeTasks = tasks.filter((t) => t.status !== 'dropped');
    const isRecurring = (t: Task) => Boolean(t.recurrence_rule && t.recurrence_rule !== 'none');

    const sortBucket = (list: Task[]) =>
      [...list].sort((a, b) => {
        const pa = a.priority ?? 0;
        const pb = b.priority ?? 0;
        if (pa !== pb) return pb - pa;
        return (a.due_time || '99:99').localeCompare(b.due_time || '99:99');
      });

    // Overdue: open, non-recurring, due_date < todayKey
    const overdueTasks = sortBucket(
      activeTasks.filter((t) => {
        if (t.status === 'done' || isRecurring(t)) return false;
        const d = extractDateOnly(t.due_date);
        return Boolean(d && d < todayKey);
      })
    );

    const buildDayBucket = (dateKey: string) => {
      const matching = activeTasks.filter((t) => isTaskOccurringOnDate(t, dateKey));
      const done = matching.filter((t) =>
        isRecurring(t) ? Boolean(t.done_dates?.includes(dateKey)) : t.status === 'done'
      );
      const open = sortBucket(
        matching.filter((t) =>
          isRecurring(t) ? !t.done_dates?.includes(dateKey) : t.status !== 'done'
        )
      );
      return { open, totalCount: matching.length, doneCount: done.length };
    };

    const todayBucket = buildDayBucket(todayKey);
    const tomorrowBucket = buildDayBucket(tomorrowKey);
    const day2Bucket = buildDayBucket(day2Key);
    const day3Bucket = buildDayBucket(day3Key);

    // This week: due_date > day3Key && due_date <= weekEndKey (non-recurring open)
    const thisWeekTasks = sortBucket(
      activeTasks.filter((t) => {
        if (t.status === 'done' || isRecurring(t)) return false;
        const d = extractDateOnly(t.due_date);
        return Boolean(d && d > day3Key && d <= weekEndKey);
      })
    );

    // Later: due_date > weekEndKey (non-recurring open)
    const laterTasks = sortBucket(
      activeTasks.filter((t) => {
        if (t.status === 'done' || isRecurring(t)) return false;
        const d = extractDateOnly(t.due_date);
        return Boolean(d && d > weekEndKey);
      })
    );

    // Unscheduled / Inbox: no due_date (open)
    const unscheduledTasks = sortBucket(
      activeTasks.filter((t) => {
        if (t.status === 'done' || isRecurring(t)) return false;
        return !extractDateOnly(t.due_date);
      })
    );

    const result: BoardColumn[] = [];

    if (overdueTasks.length > 0) {
      result.push({
        id: 'overdue',
        title: 'عقب‌افتاده',
        tasks: overdueTasks,
        totalCount: overdueTasks.length,
        doneCount: 0,
      });
    }

    result.push(
      {
        id: 'today',
        title: 'امروز',
        accent: true,
        targetDateKey: todayKey,
        tasks: todayBucket.open,
        totalCount: todayBucket.totalCount,
        doneCount: todayBucket.doneCount,
      },
      {
        id: 'tomorrow',
        title: 'فردا',
        targetDateKey: tomorrowKey,
        tasks: tomorrowBucket.open,
        totalCount: tomorrowBucket.totalCount,
        doneCount: tomorrowBucket.doneCount,
      },
      {
        id: `day-${day2Key}`,
        title: formatDayColumnTitle(day2Key),
        targetDateKey: day2Key,
        tasks: day2Bucket.open,
        totalCount: day2Bucket.totalCount,
        doneCount: day2Bucket.doneCount,
      },
      {
        id: `day-${day3Key}`,
        title: formatDayColumnTitle(day3Key),
        targetDateKey: day3Key,
        tasks: day3Bucket.open,
        totalCount: day3Bucket.totalCount,
        doneCount: day3Bucket.doneCount,
      },
      {
        id: 'this-week',
        title: 'این هفته',
        targetDateKey: addJalaliDays(day3Key, 1),
        tasks: thisWeekTasks,
        totalCount: thisWeekTasks.length,
        doneCount: 0,
      },
      {
        id: 'unscheduled',
        title: 'بدون تاریخ',
        targetDateKey: null,
        tasks: unscheduledTasks,
        totalCount: unscheduledTasks.length,
        doneCount: 0,
      }
    );

    if (laterTasks.length > 0) {
      result.push({
        id: 'later',
        title: 'آینده',
        targetDateKey: addJalaliDays(weekEndKey, 1),
        tasks: laterTasks,
        totalCount: laterTasks.length,
        doneCount: 0,
      });
    }

    return result;
  }, [tasks, todayKey, tomorrowKey, day2Key, day3Key, weekEndKey]);

  const handleDropOnColumn = async (column: BoardColumn, event: React.DragEvent) => {
    event.preventDefault();
    const id = getTaskDragId(event) || draggedTaskId;
    setDraggedTaskId(null);
    setDropColumnId(null);
    if (!id || column.targetDateKey === undefined) return;

    if (column.targetDateKey === null) {
      await taskRepo.update(id, { due_date: undefined });
      toast.show('تاریخ کار حذف شد');
    } else {
      await taskRepo.migrate(id, column.targetDateKey);
      toast.show(`به «${column.title}» منتقل شد`);
    }
    await handleMutated();
  };

  const selectedTasks = useMemo(
    () => tasks.filter((t) => selectedIds.has(t.id)),
    [tasks, selectedIds]
  );

  const selectionMode = selectedIds.size > 0;

  return (
    <div dir="rtl" className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
      {/* Header */}
      <header className="flex w-full shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
        <div className="min-w-0">
          <h1 className="font-darvish text-[28px] font-bold leading-9 text-foreground">
            کارها
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (viewMode !== 'board') setViewMode('board');
              setAddingColumnId('today');
            }}
            title="افزودن کار"
            aria-label="افزودن کار"
            className="flex size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <RiAddLine className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (selectionMode) {
                clearSelection();
              } else {
                const firstTask = columns.find((c) => c.tasks.length > 0)?.tasks[0];
                if (firstTask) toggleSelectTask(firstTask.id);
              }
            }}
            title={selectionMode ? 'لغو انتخاب چندتایی' : 'انتخاب چندتایی'}
            aria-label={selectionMode ? 'لغو انتخاب چندتایی' : 'انتخاب چندتایی'}
            className={cn(
              'flex size-8 items-center justify-center rounded-full transition-colors cursor-pointer',
              selectionMode
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            <RiCheckboxMultipleLine className="size-4" />
          </button>

          <div className="inline-flex items-center rounded-full bg-secondary/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              title="نمای ستونی"
              aria-label="نمای ستونی"
              className={cn(
                'flex size-7 items-center justify-center rounded-full transition-colors cursor-pointer',
                viewMode === 'board'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <RiLayoutColumnLine className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="نمای فهرستی"
              aria-label="نمای فهرستی"
              className={cn(
                'flex size-7 items-center justify-center rounded-full transition-colors cursor-pointer',
                viewMode === 'list'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <RiListUnordered className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('inbox')}
              title="ورودی (بدون تاریخ)"
              aria-label="ورودی (بدون تاریخ)"
              className={cn(
                'flex size-7 items-center justify-center rounded-full transition-colors cursor-pointer',
                viewMode === 'inbox'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <RiInboxLine className="size-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      {viewMode === 'board' ? (
        <div className="flex min-h-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden px-3 pb-24 pt-1 sm:px-5">
          {columns.map((column, colIndex) => {
            const isDrop = dropColumnId === column.id;
            const isAdding = addingColumnId === column.id;
            return (
              <section
                key={column.id}
                onDragOver={(e) => {
                  if (column.targetDateKey === undefined) return;
                  e.preventDefault();
                  setDropColumnId(column.id);
                }}
                onDragLeave={() => setDropColumnId(null)}
                onDrop={(e) => void handleDropOnColumn(column, e)}
                className={cn(
                  'flex h-full w-[274px] shrink-0 flex-col px-3 transition-colors sm:w-[290px]',
                  colIndex > 0 && 'border-s border-border/35',
                  isDrop && 'rounded-2xl bg-secondary/25'
                )}
              >
                {/* Column Header */}
                <div className="mb-3 flex shrink-0 items-center justify-between gap-2 px-0.5 pt-1">
                  <h2
                    className={cn(
                      'truncate text-[14.5px] font-bold',
                      column.accent ? 'text-rose-500' : 'text-foreground'
                    )}
                  >
                    {column.title}
                  </h2>
                  <DayProgressRing
                    done={column.doneCount}
                    total={column.totalCount}
                    isToday={column.accent}
                  />
                </div>

                {/* Column Scrollable Task List */}
                <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-8">
                  {column.tasks.map((task, idx) => (
                    <TaskItemRow
                      key={task.id}
                      task={task}
                      tagsMap={tagsMap}
                      boxLabel={task.box_id ? boxesMap[task.box_id]?.title : undefined}
                      currentDateKey={
                        column.targetDateKey ? column.targetDateKey : todayKey
                      }
                      onStatusChanged={() => void handleMutated()}
                      isLast={idx === column.tasks.length - 1}
                      draggable
                      onDragStart={(e) => {
                        setDraggedTaskId(task.id);
                        setTaskDragData(e, task.id, { migrate: true });
                      }}
                      onDragEnd={() => {
                        setDraggedTaskId(null);
                        setDropColumnId(null);
                      }}
                      selectable
                      selectionMode={selectionMode}
                      selected={selectedIds.has(task.id)}
                      onToggleSelect={toggleSelectTask}
                    />
                  ))}

                  {/* Inline Add Task */}
                  {column.targetDateKey !== undefined && (
                    <div className="mt-1.5">
                      {isAdding ? (
                        <TaskComposer
                          variant="bar"
                          autoFocus
                          defaultDateKey={column.targetDateKey}
                          modes={['task']}
                          placeholder="عنوان کار جدید…"
                          onCreated={() => {
                            void handleMutated();
                            setAddingColumnId(null);
                          }}
                          onClose={() => setAddingColumnId(null)}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAddingColumnId(column.id)}
                          className="flex h-8 w-full items-center gap-1.5 rounded-xl px-2 text-[12px] font-medium text-muted-foreground/80 transition-colors hover:bg-secondary/50 hover:text-foreground cursor-pointer"
                        >
                          <RiAddLine className="size-3.5" />
                          <span>افزودن کار</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-[820px] flex-1 flex-col overflow-hidden px-4 pb-4 sm:px-6">
          <div className="mb-3 shrink-0">
            <TaskComposer
              key={viewMode}
              variant="bar"
              defaultDateKey={viewMode === 'inbox' ? null : todayKey}
              modes={['task']}
              placeholder={
                viewMode === 'inbox'
                  ? 'کار بدون تاریخ… (امروز، فردا، #برچسب، !)'
                  : 'کار جدید… (امروز، فردا، #برچسب، !)'
              }
              onCreated={handleMutated}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pb-24">
            <TodoView
              chromeless
              filter={viewMode === 'inbox' ? 'inbox' : 'all'}
              sort="due"
              onTaskChanged={() => void handleMutated()}
            />
          </div>
        </div>
      )}

      {/* Floating Bottom Multi-Select Bulk Action Bar */}
      <BulkTaskActionBar
        selectedTasks={selectedTasks}
        boxes={boxes}
        tags={tags}
        onDeselectAll={clearSelection}
        onDone={clearSelection}
        onMutated={handleMutated}
      />
    </div>
  );
};
