import React, { useEffect, useMemo, useState } from 'react';
import type { EventItem, Tag, Task } from '@/types/models';
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiFullscreenLine,
  RiLayoutLeftLine,
} from '@remixicon/react';
import {
  extractDateOnly,
  formatJalaliDisplay,
  formatJalaliKey,
  getFullPersianWeekdayName,
  getJalaliMonthFirstDayOfWeek,
  getJalaliMonthLength,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
  PERSIAN_MONTH_NAMES,
  PERSIAN_WEEKDAY_SHORT_NAMES,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { MobileScrollArea } from '@/components/layout/MobileScrollArea';
import { Tooltip } from '@/components/ui/tooltip';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import { cn } from '@/lib/utils';

interface MiniCalendarPanelProps {
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
  tasks: Task[];
  events: EventItem[];
  tagsMap: Record<string, Tag>;
  onStatusChanged: () => void;
  onOpenAddForDate: (dateKey: string) => void;
  onOpenFullCalendar: () => void;
  onClose: () => void;
}

export const MiniCalendarPanel: React.FC<MiniCalendarPanelProps> = ({
  selectedDateKey,
  onSelectDate,
  tasks,
  events,
  tagsMap,
  onStatusChanged,
  onOpenAddForDate,
  onOpenFullCalendar,
  onClose,
}) => {
  const todayKey = getTodayJalaliKey();
  const initialJalali = parseJalaliKey(selectedDateKey);
  const [viewYear, setViewYear] = useState(initialJalali.jy);
  const [viewMonth, setViewMonth] = useState(initialJalali.jm);

  useEffect(() => {
    const j = parseJalaliKey(selectedDateKey);
    setViewYear(j.jy);
    setViewMonth(j.jm);
  }, [selectedDateKey]);

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const monthLength = getJalaliMonthLength(viewYear, viewMonth);
  const firstDow = getJalaliMonthFirstDayOfWeek(viewYear, viewMonth);

  const datesWithActivity = useMemo(() => {
    const set = new Set<string>();
    const activeTasks = tasks.filter((t) => t.status !== 'dropped');
    for (let day = 1; day <= monthLength; day += 1) {
      const key = formatJalaliKey({ jy: viewYear, jm: viewMonth, jd: day });
      const hasTask = activeTasks.some((t) => {
        if (t.status === 'done') return false;
        return isTaskOccurringOnDate(t, key);
      });
      if (hasTask) {
        set.add(key);
        continue;
      }
      const hasEvent = events.some((ev) => extractDateOnly(ev.start_at) === key);
      if (hasEvent) set.add(key);
    }
    return set;
  }, [tasks, events, viewYear, viewMonth, monthLength]);

  const dayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'dropped' && isTaskOccurringOnDate(t, selectedDateKey))
        .sort((a, b) => {
          const aDone = a.status === 'done' ? 1 : 0;
          const bDone = b.status === 'done' ? 1 : 0;
          if (aDone !== bDone) return aDone - bDone;
          return (a.due_time || '99:99').localeCompare(b.due_time || '99:99');
        }),
    [tasks, selectedDateKey]
  );

  const dayEvents = useMemo(
    () =>
      events
        .filter((ev) => extractDateOnly(ev.start_at) === selectedDateKey)
        .sort((a, b) => (a.start_at || '').localeCompare(b.start_at || '')),
    [events, selectedDateKey]
  );

  const selectedJalali = parseJalaliKey(selectedDateKey);
  const selectedWeekday = getFullPersianWeekdayName(
    jalaliToDate(selectedJalali.jy, selectedJalali.jm, selectedJalali.jd)
  );
  const dayLabel =
    selectedDateKey === todayKey
      ? 'امروز'
      : `${selectedWeekday}، ${formatJalaliDisplay(selectedJalali)}`;

  const todayJalali = parseJalaliKey(todayKey);
  const viewingTodayMonth = viewYear === todayJalali.jy && viewMonth === todayJalali.jm;

  return (
    <div dir="rtl" className="flex h-full min-h-0 w-full flex-col">
      {/* Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-4 pb-2">
        <div className="min-w-0">
          <h2 className="truncate font-darvish text-[22px] font-semibold leading-8 text-foreground">
            تقویم
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!viewingTodayMonth && (
            <button
              type="button"
              onClick={() => onSelectDate(todayKey)}
              className="flex h-7 items-center rounded-full bg-secondary/70 px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              امروز
            </button>
          )}
          <Tooltip content="نمای کامل تقویم" side="bottom">
            <button
              type="button"
              onClick={onOpenFullCalendar}
              aria-label="نمای کامل تقویم"
              className="flex size-7 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <RiFullscreenLine className="size-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="بستن پنل" side="bottom">
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن پنل"
              className="flex size-7 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <RiLayoutLeftLine className="size-3.5" />
            </button>
          </Tooltip>
        </div>
      </header>

      {/* Month grid */}
      <div className="shrink-0 px-3.5 pb-3 pt-1">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="ماه قبل"
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <RiArrowRightSLine className="size-4" />
          </button>

          <span className="text-[12.5px] font-semibold text-foreground">
            {PERSIAN_MONTH_NAMES[viewMonth - 1]} {toPersianDigits(viewYear)}
          </span>

          <button
            type="button"
            onClick={nextMonth}
            aria-label="ماه بعد"
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <RiArrowLeftSLine className="size-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {PERSIAN_WEEKDAY_SHORT_NAMES.map((name, idx) => (
            <span
              key={name}
              className={cn(
                'pb-1 text-[10.5px] font-medium',
                idx === 6 ? 'text-rose-400/80' : 'text-subtle'
              )}
            >
              {name}
            </span>
          ))}

          {Array.from({ length: firstDow }).map((_, idx) => (
            <span key={`empty-${idx}`} aria-hidden="true" />
          ))}

          {Array.from({ length: monthLength }).map((_, idx) => {
            const day = idx + 1;
            const key = formatJalaliKey({ jy: viewYear, jm: viewMonth, jd: day });
            const isSelected = key === selectedDateKey;
            const isToday = key === todayKey;
            const isFriday = (firstDow + idx) % 7 === 6;
            const hasActivity = datesWithActivity.has(key);

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDate(key)}
                aria-pressed={isSelected}
                aria-label={`${toPersianDigits(day)} ${PERSIAN_MONTH_NAMES[viewMonth - 1]}`}
                className={cn(
                  'relative mx-auto flex size-8 flex-col items-center justify-center rounded-full text-[12px] font-medium tabular-nums transition-colors',
                  isSelected
                    ? 'bg-foreground text-background'
                    : isToday
                    ? 'bg-secondary text-foreground ring-1 ring-foreground/25'
                    : isFriday
                    ? 'text-rose-400/90 hover:bg-secondary/70'
                    : 'text-foreground/90 hover:bg-secondary/70'
                )}
              >
                <span className="leading-none">{toPersianDigits(day)}</span>
                {hasActivity && (
                  <span
                    className={cn(
                      'mt-0.5 size-1 rounded-full',
                      isSelected ? 'bg-background/85' : 'bg-primary/80'
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda */}
      <div className="flex min-h-0 flex-1 flex-col border-t border-border/60">
        <div className="flex shrink-0 items-center justify-between px-4 pb-1.5 pt-3">
          <span className="text-[12px] font-semibold text-foreground">{dayLabel}</span>
          <span className="text-[11px] tabular-nums text-subtle">
            {toPersianDigits(dayTasks.length + dayEvents.length)} مورد
          </span>
        </div>

        <MobileScrollArea className="min-h-0 flex-1" contentClassName="px-3 pb-5 pt-1 space-y-1">
          <button
            type="button"
            onClick={() => onOpenAddForDate(selectedDateKey)}
            className="flex h-8 w-full items-center gap-2 rounded-[10px] px-2.5 text-[12px] text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            <RiAddLine className="size-3.5 shrink-0" />
            <span>کار جدید</span>
          </button>

          {dayEvents.map((ev) => {
            const timeMatch = ev.start_at?.match(/(\d{1,2}:\d{2})/);
            return (
              <div
                key={ev.id}
                className="flex items-start gap-2.5 rounded-[12px] px-2.5 py-2 transition-colors hover:bg-secondary/50"
              >
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-rose-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-foreground">{ev.title}</p>
                  {timeMatch && (
                    <p className="mt-0.5 text-[11px] tabular-nums text-subtle">
                      {toPersianDigits(timeMatch[1])}
                    </p>
                  )}
                </div>
              </div>
            );
          })}

          {dayTasks.map((task, idx) => (
            <TaskItemRow
              key={task.id}
              task={task}
              tagsMap={tagsMap}
              currentDateKey={selectedDateKey}
              onStatusChanged={onStatusChanged}
              compact
              isLast={idx === dayTasks.length - 1}
            />
          ))}

          {dayTasks.length === 0 && dayEvents.length === 0 && (
            <p className="px-2.5 py-6 text-center text-[12px] text-subtle">
              برای این روز کاری ثبت نشده است
            </p>
          )}
        </MobileScrollArea>
      </div>
    </div>
  );
};
