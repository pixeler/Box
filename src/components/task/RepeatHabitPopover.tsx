import React, { useEffect, useState } from 'react';
import type { Task } from '@/types/models';
import { PERSIAN_WEEKDAYS } from '@/lib/recurrence';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { RiArrowDownSLine, RiArrowUpSLine, RiFireLine } from '@remixicon/react';

type RepeatUnit = 'day' | 'week' | 'month' | 'year';
type EndMode = 'never' | 'date' | 'count';

export interface RepeatHabitPatch {
  recurrence_rule?: string;
  recurrence_start_date?: string;
  recurrence_end_date?: string | null;
  recurrence_end_count?: number | null;
  reminder?: string | null;
  is_habit?: boolean;
}

interface RepeatHabitPopoverProps {
  task: Task;
  trigger: React.ReactNode;
  onSave: (patch: RepeatHabitPatch) => void | Promise<void>;
  align?: 'start' | 'center' | 'end';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function parseRule(rule?: string): {
  interval: number;
  unit: RepeatUnit;
  weekdays: number[];
  useWeekdays: boolean;
} {
  const r = (rule || '').trim();
  if (!r || r === 'none' || r === 'daily' || r === 'هر روز' || r === 'هرروز') {
    return { interval: 1, unit: 'day', weekdays: [0, 1, 2, 3, 4, 5, 6], useWeekdays: false };
  }
  if (r === 'every_other_day' || r === 'یک روز در میان') {
    return { interval: 2, unit: 'day', weekdays: [], useWeekdays: false };
  }
  if (r === 'workdays' || r === 'روزهای کاری') {
    return { interval: 1, unit: 'week', weekdays: [0, 1, 2, 3, 4], useWeekdays: true };
  }
  if (r === 'weekly' || r === 'هر هفته') {
    return { interval: 1, unit: 'week', weekdays: [], useWeekdays: false };
  }
  if (r === 'monthly' || r === 'هر ماه') {
    return { interval: 1, unit: 'month', weekdays: [], useWeekdays: false };
  }
  if (r === 'yearly' || r === 'هر سال') {
    return { interval: 1, unit: 'year', weekdays: [], useWeekdays: false };
  }
  if (r.startsWith('weekdays:') || r.startsWith('custom:')) {
    const days = r
      .replace(/^(weekdays:|custom:)/, '')
      .split(',')
      .map((d) => parseInt(d.trim(), 10))
      .filter((n) => !isNaN(n) && n >= 0 && n <= 6);
    return { interval: 1, unit: 'week', weekdays: days, useWeekdays: true };
  }
  if (r.startsWith('every:')) {
    const [, rawCount = '1', rawUnit = 'day'] = r.split(':');
    const unit: RepeatUnit =
      rawUnit === 'week' || rawUnit === 'month' || rawUnit === 'year' ? rawUnit : 'day';
    return {
      interval: Math.max(1, parseInt(rawCount, 10) || 1),
      unit,
      weekdays: [],
      useWeekdays: false,
    };
  }
  return { interval: 1, unit: 'day', weekdays: [], useWeekdays: false };
}

/**
 * Woday-inspired Repeat & Habit configuration popover:
 * - Every [N] [day/week/month/year]
 * - On [ش ی د س چ پ ج] + quick presets (روزهای کاری / آخر هفته / هر روز)
 * - Ends: Never / On date / After N completions
 * - Reminder time toggle
 * - Track as habit toggle
 * - Stop habit / Save footer
 */
export const RepeatHabitPopover: React.FC<RepeatHabitPopoverProps> = ({
  task,
  trigger,
  onSave,
  align = 'start',
  open: controlledOpen,
  onOpenChange,
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [interval, setIntervalVal] = useState(1);
  const [unit, setUnit] = useState<RepeatUnit>('day');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [endMode, setEndMode] = useState<EndMode>('never');
  const [endDate, setEndDate] = useState('');
  const [endCount, setEndCount] = useState(30);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [trackAsHabit, setTrackAsHabit] = useState(true);

  useEffect(() => {
    if (!open) return;
    const parsed = parseRule(task.recurrence_rule);
    setIntervalVal(parsed.interval);
    setUnit(parsed.unit);
    setWeekdays(parsed.useWeekdays ? parsed.weekdays : []);

    if (task.recurrence_end_count && task.recurrence_end_count > 0) {
      setEndMode('count');
      setEndCount(task.recurrence_end_count);
    } else if (task.recurrence_end_date) {
      setEndMode('date');
      setEndDate(task.recurrence_end_date);
    } else {
      setEndMode('never');
      setEndDate('');
      setEndCount(30);
    }

    if (task.reminder) {
      setReminderEnabled(true);
      const timeMatch = task.reminder.match(/(\d{1,2}:\d{2})/);
      setReminderTime(timeMatch ? timeMatch[1].padStart(5, '0') : '09:00');
    } else {
      setReminderEnabled(false);
      setReminderTime(task.due_time || '09:00');
    }

    setTrackAsHabit(task.is_habit !== false);
  }, [open, task]);

  const toggleDay = (dayId: number) => {
    setWeekdays((prev) => {
      if (prev.includes(dayId)) return prev.filter((d) => d !== dayId);
      return [...prev, dayId].sort((a, b) => a - b);
    });
  };

  const buildRule = (): string => {
    if (weekdays.length === 7) return 'daily';
    if (weekdays.length === 5 && [0, 1, 2, 3, 4].every((d) => weekdays.includes(d))) {
      return 'workdays';
    }
    if (weekdays.length > 0) {
      return `weekdays:${weekdays.join(',')}`;
    }
    if (interval === 1) {
      if (unit === 'day') return 'daily';
      if (unit === 'week') return 'weekly';
      if (unit === 'month') return 'monthly';
      return 'yearly';
    }
    return `every:${interval}:${unit}`;
  };

  const handleSave = async () => {
    const rule = buildRule();
    await onSave({
      recurrence_rule: rule,
      recurrence_start_date: task.recurrence_start_date || task.due_date || getTodayJalaliKey(),
      recurrence_end_date: endMode === 'date' && endDate.trim() ? endDate.trim() : null,
      recurrence_end_count: endMode === 'count' ? Math.max(1, endCount) : null,
      reminder: reminderEnabled ? reminderTime : null,
      is_habit: trackAsHabit,
    });
    setOpen(false);
  };

  const handleStop = async () => {
    await onSave({
      recurrence_rule: undefined,
      recurrence_end_date: null,
      recurrence_end_count: null,
      is_habit: false,
    });
    setOpen(false);
  };

  const isWorkdaysSelected =
    weekdays.length === 5 && [0, 1, 2, 3, 4].every((d) => weekdays.includes(d));
  const isWeekendsSelected =
    weekdays.length === 2 && [5, 6].every((d) => weekdays.includes(d));
  const isEveryDaySelected =
    weekdays.length === 7 || (weekdays.length === 0 && unit === 'day' && interval === 1);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={8}
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-[300px] rounded-2xl border border-border/80 bg-popover p-4 text-popover-foreground shadow-2xl"
      >
        <div className="space-y-4">
          {/* Repeat Interval */}
          <div>
            <div className="mb-2 text-[11px] font-semibold text-muted-foreground">تکرار</div>
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-medium text-foreground">هر</span>

              {/* Stepper number */}
              <div className="flex items-center gap-1 rounded-xl border border-border/75 bg-secondary/40 px-2 py-1">
                <span className="min-w-[18px] text-center text-[13px] font-semibold tabular-nums">
                  {toPersianDigits(interval)}
                </span>
                <div className="flex flex-col">
                  <button
                    type="button"
                    aria-label="افزایش"
                    onClick={() => {
                      setWeekdays([]);
                      setIntervalVal((v) => Math.min(30, v + 1));
                    }}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <RiArrowUpSLine className="size-3.5 -mb-0.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="کاهش"
                    onClick={() => {
                      setWeekdays([]);
                      setIntervalVal((v) => Math.max(1, v - 1));
                    }}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <RiArrowDownSLine className="size-3.5 -mt-0.5" />
                  </button>
                </div>
              </div>

              {/* Unit selector */}
              <div className="relative flex h-9 flex-1 items-center">
                <select
                  aria-label="واحد تکرار"
                  value={unit}
                  onChange={(e) => {
                    setWeekdays([]);
                    setUnit(e.target.value as RepeatUnit);
                  }}
                  className="h-9 w-full appearance-none rounded-xl border border-border/75 bg-secondary/40 pe-7 ps-3 text-[12.5px] font-medium leading-9 text-foreground outline-none focus:border-primary cursor-pointer"
                >
                  <option value="day">روز</option>
                  <option value="week">هفته</option>
                  <option value="month">ماه</option>
                  <option value="year">سال</option>
                </select>
                <RiArrowDownSLine className="pointer-events-none absolute left-2 size-4 text-muted-foreground" />
              </div>
            </div>
          </div>

          {/* On (Weekdays) */}
          <div>
            <div className="mb-2 text-[11px] font-semibold text-muted-foreground">در روزهای</div>
            <div className="flex items-center justify-between gap-1">
              {PERSIAN_WEEKDAYS.map((day) => {
                const active = weekdays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    title={day.name}
                    onClick={() => toggleDay(day.id)}
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full border text-[11.5px] font-semibold transition-all cursor-pointer',
                      active
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border/70 bg-secondary/35 text-muted-foreground hover:border-foreground/35 hover:text-foreground'
                    )}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setWeekdays([0, 1, 2, 3, 4]);
                  setUnit('week');
                  setIntervalVal(1);
                }}
                className={cn(
                  'rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer',
                  isWorkdaysSelected
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border/65 bg-secondary/30 text-muted-foreground hover:text-foreground'
                )}
              >
                روزهای کاری
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeekdays([5, 6]);
                  setUnit('week');
                  setIntervalVal(1);
                }}
                className={cn(
                  'rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer',
                  isWeekendsSelected
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border/65 bg-secondary/30 text-muted-foreground hover:text-foreground'
                )}
              >
                آخر هفته
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeekdays([]);
                  setUnit('day');
                  setIntervalVal(1);
                }}
                className={cn(
                  'rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer',
                  isEveryDaySelected
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border/65 bg-secondary/30 text-muted-foreground hover:text-foreground'
                )}
              >
                هر روز
              </button>
            </div>
          </div>

          {/* Ends */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">پایان</div>
            <div className="relative flex h-9 items-center">
              <select
                aria-label="زمان پایان تکرار"
                value={endMode}
                onChange={(e) => setEndMode(e.target.value as EndMode)}
                className="h-9 w-full appearance-none rounded-xl border border-border/75 bg-secondary/40 pe-7 ps-3 text-[12px] font-medium leading-9 text-foreground outline-none focus:border-primary cursor-pointer"
              >
                <option value="never">هرگز</option>
                <option value="count">پس از تعداد مشخص…</option>
                <option value="date">در تاریخ مشخص…</option>
              </select>
              <RiArrowDownSLine className="pointer-events-none absolute left-2 size-4 text-muted-foreground" />
            </div>

            {endMode === 'count' && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={endCount}
                  onChange={(e) => setEndCount(Math.max(1, Number(e.target.value) || 1))}
                  className="h-8 w-20 rounded-lg border border-border/75 bg-background px-2.5 text-center text-[12px] font-semibold tabular-nums outline-none focus:border-primary"
                />
                <span className="text-[12px] text-muted-foreground">بار انجام</span>
              </div>
            )}

            {endMode === 'date' && (
              <input
                type="text"
                dir="ltr"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                placeholder="1405/12/29"
                className="mt-2 h-8 w-full rounded-lg border border-border/75 bg-background px-2.5 text-center text-[12px] tabular-nums outline-none focus:border-primary"
              />
            )}
          </div>

          {/* Reminder */}
          <div className="border-t border-border/55 pt-3">
            <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">یادآور</div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-foreground">یادآوری در ساعت مشخص</span>
              <Switch
                checked={reminderEnabled}
                onChange={setReminderEnabled}
                label="یادآوری در ساعت مشخص"
                size="sm"
              />
            </div>
            {reminderEnabled && (
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="mt-2 h-8 w-full rounded-lg border border-border/75 bg-background px-2.5 text-[12px] text-foreground outline-none focus:border-primary"
              />
            )}
          </div>

          {/* Track as Habit */}
          <div className="border-t border-border/55 pt-3">
            <div className="mb-1.5 text-[11px] font-semibold text-muted-foreground">عادت</div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[12px] font-medium text-foreground">
                  <RiFireLine className="size-3.5 text-orange-500" />
                  <span>ثبت به عنوان عادت</span>
                </div>
                <p className="mt-0.5 text-[10.5px] leading-4 text-muted-foreground">
                  نمایش زنجیره (Streak) و حضور در صفحهٔ عادت‌ها
                </p>
              </div>
              <Switch
                checked={trackAsHabit}
                onChange={setTrackAsHabit}
                label="ثبت به عنوان عادت"
                size="sm"
              />
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-2 border-t border-border/55 pt-3">
            <button
              type="button"
              onClick={() => void handleStop()}
              className="rounded-xl border border-border/70 bg-secondary/40 px-3 py-1.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
            >
              {task.recurrence_rule ? 'توقف عادت' : 'حذف تکرار'}
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              className="rounded-xl bg-primary px-4 py-1.5 text-[12px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
            >
              ذخیره
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
