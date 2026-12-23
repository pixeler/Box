import React, { useEffect, useMemo, useState } from 'react';
import type { EventItem, Tag, Task } from '@/types/models';
import { taskRepo } from '@/repositories';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { playTaskDoneSound } from '@/lib/sound';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { TaskEditModal } from '@/components/task/LazyTaskEditModal';
import { useSidePanelOptional } from '@/components/shell/SidePanelContext';
import {
  RiAddLine,
  RiCalendarEventLine,
  RiCheckLine,
  RiMapPinLine,
  RiRepeatLine,
  RiTimeLine,
} from '@remixicon/react';

interface TodayPlanViewProps {
  selectedDateKey: string;
  tasks: Task[];
  events: EventItem[];
  tagsMap: Record<string, Tag>;
  onStatusChanged: () => void;
  onMigrateTask: (taskId: string, targetDate?: string) => void;
  onOpenAdd: () => void;
}

interface TimelineEntry {
  id: string;
  kind: 'event' | 'task';
  startMin: number;
  endMin?: number;
  timeLabel: string;
  title: string;
  done: boolean;
  priority?: 1 | 2 | 3;
  isRecurring?: boolean;
  location?: string;
  durationMin?: number;
  task?: Task;
  event?: EventItem;
}

const parseMinutes = (raw?: string): number | null => {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return null;
  }
  return h * 60 + min;
};

const formatMinLabel = (mins: number): string => {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return toPersianDigits(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
};

/**
 * Woday 1.6.3-inspired `Today ▸ Plan` view:
 * Chronological vertical agenda combining timed events, tasks and habits
 * with a live red NOW indicator line, NEXT badge, and an Anytime section below.
 */
export const TodayPlanView: React.FC<TodayPlanViewProps> = ({
  selectedDateKey,
  tasks,
  events,
  tagsMap,
  onStatusChanged,
  onMigrateTask,
  onOpenAdd,
}) => {
  const todayKey = getTodayJalaliKey();
  const isToday = selectedDateKey === todayKey;
  const sidePanel = useSidePanelOptional();
  const [modalTask, setModalTask] = useState<Task | null>(null);

  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  useEffect(() => {
    if (!isToday) return;
    const tick = () => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    };
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [isToday]);

  const { timedItems, anytimeTasks, bookedMinutes } = useMemo(() => {
    const timed: TimelineEntry[] = [];
    const anytime: Task[] = [];
    let booked = 0;

    events.forEach((ev) => {
      const start = parseMinutes(ev.start_at);
      if (start === null) return;
      const end = parseMinutes(ev.end_at) ?? start + 30;
      const dur = Math.max(15, end - start);
      booked += dur;
      timed.push({
        id: `ev-${ev.id}`,
        kind: 'event',
        startMin: start,
        endMin: end,
        timeLabel: ev.end_at
          ? `${formatMinLabel(start)}–${formatMinLabel(end)}`
          : formatMinLabel(start),
        title: ev.title,
        done: false,
        location: ev.location,
        durationMin: dur,
        event: ev,
      });
    });

    tasks.forEach((task) => {
      const start = parseMinutes(task.due_time);
      const isRec = Boolean(task.recurrence_rule && task.recurrence_rule !== 'none');
      const isDone = isRec
        ? Boolean(task.done_dates?.includes(selectedDateKey))
        : task.status === 'done';

      if (start === null) {
        anytime.push(task);
        return;
      }

      const dur = task.duration_minutes || 30;
      const end = start + dur;
      if (!isDone) booked += dur;
      timed.push({
        id: `task-${task.id}`,
        kind: 'task',
        startMin: start,
        endMin: task.duration_minutes ? end : undefined,
        timeLabel: task.duration_minutes
          ? `${formatMinLabel(start)}–${formatMinLabel(end)}`
          : formatMinLabel(start),
        title: task.title,
        done: isDone,
        priority: task.priority,
        isRecurring: isRec,
        location: task.location,
        durationMin: task.duration_minutes,
        task,
      });
    });

    timed.sort((a, b) => a.startMin - b.startMin);
    return { timedItems: timed, anytimeTasks: anytime, bookedMinutes: booked };
  }, [events, tasks, selectedDateKey]);

  const nextUpcomingId = useMemo(() => {
    if (!isToday) return null;
    const found = timedItems.find((item) => !item.done && item.startMin >= nowMinutes);
    return found?.id ?? null;
  }, [isToday, timedItems, nowMinutes]);

  const nowInsertIndex = useMemo(() => {
    if (!isToday || timedItems.length === 0) return -1;
    const idx = timedItems.findIndex((item) => item.startMin >= nowMinutes);
    return idx === -1 ? timedItems.length : idx;
  }, [isToday, timedItems, nowMinutes]);

  const handleToggleTask = async (task: Task, currentlyDone: boolean) => {
    if (!currentlyDone) playTaskDoneSound();
    await taskRepo.toggleDone(task.id, selectedDateKey);
    onStatusChanged();
    if (!currentlyDone) toast.show('کار انجام شد');
  };

  const renderNowLine = () => (
    <div className="my-2 flex items-center gap-2.5 select-none">
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10.5px] font-bold text-white shadow-xs">
        <span>الان</span>
        <span>{formatMinLabel(nowMinutes)}</span>
      </span>
      <span className="h-[1.5px] flex-1 rounded-full bg-rose-500/75" />
    </div>
  );

  return (
    <div dir="rtl" className="w-full px-4 pb-24 pt-3 sm:px-5">
      {/* Compact booked time summary */}
      {bookedMinutes > 0 && (
        <div className="mb-3 flex items-center gap-2 text-[11.5px] text-muted-foreground">
          <RiTimeLine className="size-3.5 text-muted-foreground/80" />
          <span>
            زمان برنامه‌ریزی‌شده:{' '}
            <strong className="font-semibold text-foreground/90">
              {bookedMinutes >= 60
                ? `${toPersianDigits(Math.floor(bookedMinutes / 60))} ساعت${
                    bookedMinutes % 60 > 0 ? ` و ${toPersianDigits(bookedMinutes % 60)} دقیقه` : ''
                  }`
                : `${toPersianDigits(bookedMinutes)} دقیقه`}
            </strong>
          </span>
        </div>
      )}

      {/* Chronological timed schedule */}
      {timedItems.length > 0 ? (
        <div className="space-y-1.5">
          {timedItems.map((entry, idx) => {
            const isNext = entry.id === nextUpcomingId;
            return (
              <React.Fragment key={entry.id}>
                {nowInsertIndex === idx && renderNowLine()}

                <div
                  onClick={() => {
                    if (entry.task && !sidePanel?.openTaskTab(entry.task)) {
                      setModalTask(entry.task);
                    }
                  }}
                  className={cn(
                    'group flex items-start gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors',
                    entry.kind === 'event'
                      ? 'border-rose-500/20 bg-rose-500/[0.07]'
                      : isNext
                      ? 'border-primary/40 bg-primary/[0.06] cursor-pointer hover:bg-primary/[0.1]'
                      : 'border-border/55 bg-card cursor-pointer hover:bg-secondary/35',
                    entry.done && 'opacity-55'
                  )}
                >
                  {/* Timestamp column */}
                  <div className="w-[82px] shrink-0 pt-0.5 text-right text-[11.5px] font-semibold text-muted-foreground">
                    {entry.timeLabel}
                  </div>

                  {/* Status dot / checkbox */}
                  {entry.kind === 'task' && entry.task ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleTask(entry.task!, entry.done);
                      }}
                      aria-label={entry.done ? 'بازگردانی' : 'انجام شد'}
                      className={cn(
                        'mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer',
                        entry.isRecurring ? 'border-dashed' : 'border-solid',
                        entry.done
                          ? 'border-primary bg-primary text-primary-foreground border-solid'
                          : entry.priority === 3
                          ? 'border-destructive'
                          : entry.priority === 2
                          ? 'border-amber-500'
                          : entry.priority === 1
                          ? 'border-blue-500'
                          : 'border-muted-foreground/45 hover:border-foreground'
                      )}
                    >
                      {entry.done && <RiCheckLine className="size-3 stroke-[2.5]" />}
                    </button>
                  ) : (
                    <span className="mt-1.5 flex size-2.5 shrink-0 rounded-full bg-rose-500" />
                  )}

                  {/* Title & meta */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'text-[13.5px] font-semibold leading-snug',
                          entry.done ? 'line-through text-muted-foreground' : 'text-foreground'
                        )}
                      >
                        {entry.title}
                      </span>
                      {isNext && (
                        <span className="rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          بعدی
                        </span>
                      )}
                    </div>

                    {(entry.location || entry.isRecurring || entry.kind === 'event') && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                        {entry.kind === 'event' && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/12 px-1.5 py-0.5 font-medium text-rose-600 dark:text-rose-400">
                            <RiCalendarEventLine className="size-3" />
                            <span>رویداد</span>
                          </span>
                        )}
                        {entry.isRecurring && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 font-medium">
                            <RiRepeatLine className="size-3" />
                            <span>عادت / تکراری</span>
                          </span>
                        )}
                        {entry.location && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-secondary/75 px-1.5 py-0.5 font-medium">
                            <RiMapPinLine className="size-3" />
                            <span>{entry.location}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          {nowInsertIndex === timedItems.length && renderNowLine()}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 px-4 py-6 text-center text-[12.5px] text-muted-foreground">
          هنوز هیچ کار یا رویداد زمان‌بندی‌شده‌ای (با ساعت مشخص) برای این روز ثبت نشده است.
        </div>
      )}

      {/* Anytime section */}
      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between px-1">
          <h3 className="text-[12px] font-semibold text-muted-foreground">
            هر زمان ({toPersianDigits(anytimeTasks.length)})
          </h3>
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <RiAddLine className="size-3.5" />
            <span>افزودن کار</span>
          </button>
        </div>

        {anytimeTasks.length > 0 ? (
          <div>
            {anytimeTasks.map((task, idx) => (
              <TaskItemRow
                key={task.id}
                task={task}
                tagsMap={tagsMap}
                currentDateKey={selectedDateKey}
                onStatusChanged={onStatusChanged}
                onMigrate={onMigrateTask}
                isLast={idx === anytimeTasks.length - 1}
              />
            ))}
          </div>
        ) : (
          <p className="px-1 text-[12px] text-muted-foreground/60">
            کاری بدون ساعت مشخص باقی نمانده است.
          </p>
        )}
      </section>

      {modalTask && (
        <TaskEditModal
          task={modalTask}
          isOpen={Boolean(modalTask)}
          onClose={() => setModalTask(null)}
          onSaved={onStatusChanged}
        />
      )}
    </div>
  );
};
