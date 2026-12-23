import React, { useMemo } from 'react';
import type { EventItem, Task } from '@/types/models';
import {
  addJalaliDays,
  extractDateOnly,
  getIranianDayOfWeek,
  getTodayJalaliKey,
  getWeekDaysForDate,
  jalaliToDate,
  parseJalaliKey,
  PERSIAN_MONTH_NAMES,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { getHolidaysForDate } from '@/lib/holidays';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';

interface CalendarMultiWeekViewProps {
  weeks: 2 | 3 | 4;
  anchorDateKey: string;
  hideWeekends: boolean;
  tasks: Task[];
  events: EventItem[];
  onSelectDate: (dateKey: string) => void;
  onOpenTask: (task: Task) => void;
  onToggleTask: (task: Task, dateKey: string) => void;
  onDropNewItem?: (dateKey: string, itemType: 'task' | 'note' | 'event' | 'habit') => void;
  onDropTask?: (taskId: string, dateKey: string) => void;
}

const WEEKDAY_HEADERS = [
  { id: 0, label: 'شنبه' },
  { id: 1, label: 'یک‌شنبه' },
  { id: 2, label: 'دوشنبه' },
  { id: 3, label: 'سه‌شنبه' },
  { id: 4, label: 'چهارشنبه' },
  { id: 5, label: 'پنج‌شنبه' },
  { id: 6, label: 'جمعه' },
];

export const CalendarMultiWeekView: React.FC<CalendarMultiWeekViewProps> = ({
  weeks,
  anchorDateKey,
  hideWeekends,
  tasks,
  events,
  onSelectDate,
  onOpenTask,
  onToggleTask,
  onDropNewItem,
  onDropTask,
}) => {
  const todayKey = getTodayJalaliKey();

  const visibleWeekdays = useMemo(
    () => (hideWeekends ? WEEKDAY_HEADERS.filter((d) => d.id <= 4) : WEEKDAY_HEADERS),
    [hideWeekends]
  );

  const gridRows = useMemo(() => {
    const j = parseJalaliKey(anchorDateKey);
    const d = jalaliToDate(j.jy, j.jm, j.jd);
    const firstWeek = getWeekDaysForDate(d);
    const startKey = firstWeek[0].formattedDate;
    const rows: string[][] = [];
    for (let w = 0; w < weeks; w += 1) {
      const row: string[] = [];
      for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
        const key = addJalaliDays(startKey, w * 7 + dayOffset);
        const dj = parseJalaliKey(key);
        const dd = jalaliToDate(dj.jy, dj.jm, dj.jd);
        const wd = getIranianDayOfWeek(dd);
        if (hideWeekends && wd > 4) continue;
        row.push(key);
      }
      rows.push(row);
    }
    return rows;
  }, [anchorDateKey, weeks, hideWeekends]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, dateKey: string) => {
    e.preventDefault();
    const newItemType = e.dataTransfer.getData('application/x-box-new-item');
    if (
      newItemType === 'task' ||
      newItemType === 'note' ||
      newItemType === 'event' ||
      newItemType === 'habit'
    ) {
      onDropNewItem?.(dateKey, newItemType);
      return;
    }
    const taskId = e.dataTransfer.getData('text/task-id') || e.dataTransfer.getData('text/plain');
    if (taskId) {
      onDropTask?.(taskId, dateKey);
    }
  };

  return (
    <div dir="rtl" className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-20 sm:px-6">
      {/* Header row */}
      <div
        className="grid shrink-0 gap-px rounded-t-2xl border border-border/65 bg-border/50"
        style={{ gridTemplateColumns: `repeat(${visibleWeekdays.length}, minmax(0, 1fr))` }}
      >
        {visibleWeekdays.map((wd) => (
          <div
            key={wd.id}
            className={cn(
              'bg-secondary/45 px-2 py-2 text-center text-[11.5px] font-semibold',
              wd.id === 6 ? 'text-rose-500' : 'text-muted-foreground'
            )}
          >
            {wd.label}
          </div>
        ))}
      </div>

      {/* Week rows */}
      <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto rounded-b-2xl border-x border-b border-border/65 bg-border/50">
        {gridRows.map((row, rowIndex) => (
          <div
            key={rowIndex}
            className="grid flex-1 gap-px"
            style={{
              gridTemplateColumns: `repeat(${visibleWeekdays.length}, minmax(0, 1fr))`,
              minHeight: weeks === 2 ? '180px' : weeks === 3 ? '140px' : '115px',
            }}
          >
            {row.map((dateKey) => {
              const j = parseJalaliKey(dateKey);
              const isToday = dateKey === todayKey;
              const holidays = getHolidaysForDate(dateKey);
              const isHoliday = holidays.some((h) => h.isOfficial);
              const dayTasks = tasks.filter(
                (t) => !t.archived && t.status !== 'dropped' && isTaskOccurringOnDate(t, dateKey)
              );
              const dayEvents = events.filter(
                (ev) => extractDateOnly(ev.start_at) === dateKey
              );

              return (
                <div
                  key={dateKey}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, dateKey)}
                  onClick={() => onSelectDate(dateKey)}
                  className={cn(
                    'flex min-w-0 flex-col bg-card p-1.5 transition-colors hover:bg-secondary/20 cursor-pointer',
                    isToday && 'bg-primary/[0.04]'
                  )}
                >
                  {/* Day number badge */}
                  <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                    <span
                      className={cn(
                        'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums',
                        isToday
                          ? 'bg-destructive text-white'
                          : isHoliday
                            ? 'text-rose-500'
                            : 'text-foreground/85'
                      )}
                    >
                      {toPersianDigits(j.jd)}
                    </span>
                    {(j.jd === 1 || (rowIndex === 0 && dateKey === row[0])) && (
                      <span className="truncate text-[9.5px] font-medium text-muted-foreground">
                        {PERSIAN_MONTH_NAMES[j.jm - 1]}
                      </span>
                    )}
                  </div>

                  {/* Events */}
                  <div className="space-y-0.5 overflow-hidden">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className="truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                        style={{
                          backgroundColor: ev.color
                            ? `${ev.color}25`
                            : 'hsl(var(--primary) / 0.14)',
                        }}
                      >
                        {ev.title}
                      </div>
                    ))}

                    {/* Tasks */}
                    {dayTasks.slice(0, weeks === 2 ? 5 : 3).map((t) => {
                      const done =
                        t.status === 'done' ||
                        Boolean(t.done_dates && t.done_dates.includes(dateKey));
                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            e.dataTransfer.setData('text/task-id', t.id);
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTask(t);
                          }}
                          className={cn(
                            'group flex items-center gap-1 rounded-md px-1 py-0.5 text-[10.5px] transition-colors hover:bg-secondary/70',
                            done && 'opacity-60'
                          )}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTask(t, dateKey);
                            }}
                            className={cn(
                              'flex size-3.5 shrink-0 items-center justify-center rounded-full border',
                              done
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-muted-foreground/50'
                            )}
                          >
                            {done && <Check className="size-2 stroke-[3]" />}
                          </button>
                          <span className={cn('truncate', done && 'line-through')}>
                            {t.title}
                          </span>
                        </div>
                      );
                    })}

                    {dayTasks.length > (weeks === 2 ? 5 : 3) && (
                      <div className="px-1 text-[9.5px] text-muted-foreground tabular-nums">
                        +{toPersianDigits(dayTasks.length - (weeks === 2 ? 5 : 3))} مورد دیگر
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};
