import React, { useMemo, useState } from 'react';
import type { EventItem, Tag, Task } from '@/types/models';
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
import { taskRepo } from '@/repositories';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { DayProgressRing } from '@/components/tasks/UpcomingView';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';

export interface CalendarThreeDayViewProps {
  startDateKey: string;
  tasks: Task[];
  events: EventItem[];
  tagsMap: Record<string, Tag>;
  onSelectDate: (dateKey: string) => void;
  onStatusChanged: () => void;
}

const START_HOUR = 7;
const END_HOUR = 22;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
const ROW_H = 64;

function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

/**
 * Airy Woday-inspired 3-day hourly time-grid calendar:
 * Whisper-subtle gridlines, radial day progress rings, timed tasks & events on their exact slots,
 * and drop-to-schedule directly from Inbox onto any day/hour.
 */
export const CalendarThreeDayView: React.FC<CalendarThreeDayViewProps> = ({
  startDateKey,
  tasks,
  events,
  tagsMap,
  onSelectDate,
  onStatusChanged,
}) => {
  const todayKey = getTodayJalaliKey();
  const [dropSlot, setDropSlot] = useState<string | null>(null);

  const days = useMemo(() => {
    return [0, 1, 2].map((offset) => {
      const dateKey = addJalaliDays(startDateKey, offset);
      const parsed = parseJalaliKey(dateKey);
      const jsDate = jalaliToDate(parsed.jy, parsed.jm, parsed.jd);
      const weekday = getFullPersianWeekdayName(jsDate);
      const isToday = dateKey === todayKey;

      const occurring = tasks.filter(
        (t) => t.status !== 'dropped' && isTaskOccurringOnDate(t, dateKey)
      );
      const doneCount = occurring.filter((t) => {
        const isRec = Boolean(t.recurrence_rule && t.recurrence_rule !== 'none');
        return isRec ? Boolean(t.done_dates?.includes(dateKey)) : t.status === 'done';
      }).length;

      const timedTasks = occurring.filter((t) => parseTimeToMinutes(t.due_time) !== null);
      const untimedTasks = occurring.filter((t) => parseTimeToMinutes(t.due_time) === null);
      const dayEvents = events.filter((ev) => extractDateOnly(ev.start_at) === dateKey);

      return {
        dateKey,
        weekday,
        dayNum: toPersianDigits(parsed.jd),
        monthName: PERSIAN_MONTH_NAMES[parsed.jm - 1],
        isToday,
        totalCount: occurring.length,
        doneCount,
        timedTasks,
        untimedTasks,
        dayEvents,
      };
    });
  }, [startDateKey, todayKey, tasks, events]);

  const hasUntimed = days.some((d) => d.untimedTasks.length > 0);

  const handleDropOnHour = async (dateKey: string, hour: number, e: React.DragEvent) => {
    e.preventDefault();
    setDropSlot(null);
    const raw = e.dataTransfer.getData('text/plain');
    if (!raw.startsWith('migrate:')) return;
    const taskId = raw.slice('migrate:'.length);
    const dueTime = `${hour.toString().padStart(2, '0')}:00`;
    await taskRepo.update(taskId, { due_date: dateKey, due_time: dueTime });
    onStatusChanged();
    toast.show(`زمان‌بندی شد برای ساعت ${toPersianDigits(dueTime)}`);
  };

  return (
    <div dir="rtl" className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-4 sm:px-6">
      {/* Column Day Headers */}
      <div className="grid shrink-0 grid-cols-[3.25rem_repeat(3,minmax(0,1fr))] pb-2">
        <div />
        {days.map((day) => (
          <button
            key={day.dateKey}
            type="button"
            onClick={() => onSelectDate(day.dateKey)}
            className="flex items-center justify-between gap-2 px-3 py-1.5 text-right transition-colors hover:bg-secondary/35 rounded-lg cursor-pointer"
          >
            <div className="flex items-baseline gap-1.5">
              <span
                className={cn(
                  'text-[13.5px] font-bold',
                  day.isToday ? 'text-rose-500' : 'text-foreground'
                )}
              >
                {day.isToday ? 'امروز' : day.weekday}
              </span>
              <span
                className={cn(
                  'text-[12px] tabular-nums',
                  day.isToday ? 'text-rose-500/80' : 'text-muted-foreground/75'
                )}
              >
                {day.dayNum}
              </span>
            </div>
            <DayProgressRing done={day.doneCount} total={day.totalCount} isToday={day.isToday} />
          </button>
        ))}
      </div>

      {/* Slim Untimed / All-Day Band (only if untimed tasks exist) */}
      {hasUntimed && (
        <div className="grid shrink-0 grid-cols-[3.25rem_repeat(3,minmax(0,1fr))] border-b border-border/35 pb-2 pt-1">
          <div className="flex items-start justify-end pe-2.5 pt-1 text-[10px] text-muted-foreground/65">
            روزانه
          </div>
          {days.map((day) => (
            <div
              key={`allday-${day.dateKey}`}
              className="space-y-1 border-e border-border/25 px-2 last:border-e-0"
            >
              {day.untimedTasks.map((task) => (
                <TaskItemRow
                  key={task.id}
                  task={task}
                  tagsMap={tagsMap}
                  currentDateKey={day.dateKey}
                  onStatusChanged={onStatusChanged}
                  compact
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Hourly Time Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        <div className="relative grid grid-cols-[3.25rem_repeat(3,minmax(0,1fr))]">
          {/* Time Labels Column */}
          <div className="select-none">
            {HOURS.map((hour) => (
              <div
                key={`lbl-${hour}`}
                style={{ height: ROW_H }}
                className="flex items-start justify-end pe-2.5 pt-0.5 text-[10.5px] tabular-nums text-muted-foreground/60"
              >
                {toPersianDigits(`${hour.toString().padStart(2, '0')}:00`)}
              </div>
            ))}
          </div>

          {/* 3 Day Columns */}
          {days.map((day) => (
            <div
              key={`col-${day.dateKey}`}
              className="relative border-e border-border/25 last:border-e-0"
              style={{ height: HOURS.length * ROW_H }}
            >
              {/* Background Hour Slots (Drop Targets) */}
              {HOURS.map((hour) => {
                const slotKey = `${day.dateKey}-${hour}`;
                return (
                  <div
                    key={slotKey}
                    style={{ height: ROW_H }}
                    onDragOver={(e) => {
                      if (!e.dataTransfer.types.includes('text/plain')) return;
                      e.preventDefault();
                      setDropSlot(slotKey);
                    }}
                    onDragLeave={() => setDropSlot(null)}
                    onDrop={(e) => void handleDropOnHour(day.dateKey, hour, e)}
                    className={cn(
                      'border-t border-border/25 transition-colors',
                      dropSlot === slotKey && 'bg-secondary/45'
                    )}
                  />
                );
              })}

              {/* Positioned Timed Events */}
              {day.dayEvents.map((ev) => {
                const timeStr = ev.start_at.includes(' ') ? ev.start_at.split(' ')[1] : ev.start_at;
                const mins = parseTimeToMinutes(timeStr);
                if (mins === null) return null;
                const top = Math.max(0, ((mins - START_HOUR * 60) / 60) * ROW_H);
                return (
                  <div
                    key={`ev-${ev.id}`}
                    style={{ top: `${top + 2}px`, minHeight: `${ROW_H - 6}px` }}
                    className="absolute inset-x-1.5 z-10 rounded-xl bg-secondary/70 px-2.5 py-2 text-right backdrop-blur-[2px]"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="size-2 shrink-0 rounded-full bg-rose-500" />
                      <span className="truncate text-[12px] font-semibold text-foreground">
                        {ev.title}
                      </span>
                    </div>
                    <div className="mt-0.5 ps-3.5 text-[10.5px] tabular-nums text-muted-foreground">
                      {toPersianDigits(timeStr)}
                    </div>
                  </div>
                );
              })}

              {/* Positioned Timed Tasks */}
              {day.timedTasks.map((task) => {
                const mins = parseTimeToMinutes(task.due_time);
                if (mins === null) return null;
                const top = Math.max(0, ((mins - START_HOUR * 60) / 60) * ROW_H);
                const duration = Math.max(30, task.duration_minutes ?? 60);
                const height = Math.max(44, (duration / 60) * ROW_H - 4);
                return (
                  <div
                    key={`task-${task.id}`}
                    style={{ top: `${top + 2}px`, minHeight: `${height}px` }}
                    className="absolute inset-x-1.5 z-20"
                  >
                    <TaskItemRow
                      task={task}
                      tagsMap={tagsMap}
                      currentDateKey={day.dateKey}
                      onStatusChanged={onStatusChanged}
                      compact
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
