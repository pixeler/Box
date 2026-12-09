import React, { useMemo, useState } from 'react';
import type { EventItem, Task } from '@/types/models';
import { taskRepo } from '@/repositories';
import { extractDateOnly, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { useGeneralPrefs } from '@/lib/appearance';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  RiAlertLine,
  RiArrowLeftLine,
  RiCalendarEventLine,
  RiCheckboxBlankCircleLine,
  RiCheckboxCircleFill,
  RiCheckboxCircleLine,
  RiFireLine,
  RiSparkling2Line,
} from '@remixicon/react';

export interface DayInsightBannerProps {
  selectedDateKey: string;
  selectedWeekday: string;
  tasks: Task[];
  events: EventItem[];
}

const FREE_DAY_INSIGHTS = [
  'برنامه‌ات سبک و خلوت است؛ فرصت خوبی برای کار عمیق یا استراحت.',
  'این روز خالی از شلوغی است؛ می‌توانی روی یک ایده مهم وقت بگذاری.',
  'هیچ کار فشرده‌ای ثبت نشده — با آرامش و ریتم خودت پیش برو.',
  'صفحه این روز سفید و آرام است؛ هر کاری دوست داری اضافه کن یا استراحت کن.',
  'روز آرامی در پیش داری؛ وقت خوبی برای مرور یادداشت‌ها و برنامه‌ریزی.',
];

const ALL_DONE_INSIGHTS = [
  'همه کارهای این روز انجام شده — خسته نباشی!',
  'عالی پیش رفتی! تمام کارهای امروزت تیک خورد.',
  'کارهای امروزت به پایان رسید؛ بقیه روز را با خیال راحت بگذران.',
];

function hashKey(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'صبح بخیر';
  if (hour < 16) return 'ظهر بخیر';
  if (hour < 20) return 'عصر بخیر';
  return 'شب بخیر';
}

const isRecurringTask = (task: Task): boolean =>
  Boolean(task.recurrence_rule && task.recurrence_rule !== 'none');

const isDoneOnDate = (task: Task, dateKey: string): boolean => {
  if (isRecurringTask(task)) {
    return Boolean(task.done_dates?.includes(dateKey));
  }
  return task.status === 'done';
};

interface InsightPill {
  key: string;
  label: string;
  icon: React.ElementType;
  className: string;
}

/**
 * Woday-inspired dynamic daily insight card:
 * Shows a warm time-aware greeting + colored inline pills ONLY for non-zero counts
 * (events, daily habits, important tasks, regular tasks), or a calm daily insight
 * when the day is free or completely finished.
 */
export const DayInsightBanner: React.FC<DayInsightBannerProps> = ({
  selectedDateKey,
  selectedWeekday,
  tasks,
  events,
}) => {
  const todayKey = getTodayJalaliKey();
  const isToday = selectedDateKey === todayKey;
  const seed = useMemo(() => hashKey(selectedDateKey), [selectedDateKey]);

  const { pills, doneCount } = useMemo(() => {
    const dayTasks = tasks.filter(
      (t) => t.status !== 'dropped' && isTaskOccurringOnDate(t, selectedDateKey)
    );
    const openDayTasks = dayTasks.filter((t) => !isDoneOnDate(t, selectedDateKey));
    const completedCount = dayTasks.length - openDayTasks.length;

    const eventsCount = events.filter(
      (ev) => extractDateOnly(ev.start_at) === selectedDateKey
    ).length;

    const habitsCount = openDayTasks.filter((t) => isRecurringTask(t)).length;
    const importantCount = openDayTasks.filter(
      (t) => !isRecurringTask(t) && (t.priority ?? 0) >= 2
    ).length;
    const regularTasksCount = openDayTasks.filter(
      (t) => !isRecurringTask(t) && (t.priority ?? 0) < 2
    ).length;

    const nextPills: InsightPill[] = [];

    if (eventsCount > 0) {
      nextPills.push({
        key: 'events',
        label: `${toPersianDigits(eventsCount)} رویداد`,
        icon: RiCalendarEventLine,
        className: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
      });
    }
    if (habitsCount > 0) {
      nextPills.push({
        key: 'habits',
        label: `${toPersianDigits(habitsCount)} عادت روزانه`,
        icon: RiFireLine,
        className: 'bg-violet-500/12 text-violet-600 dark:text-violet-400',
      });
    }
    if (importantCount > 0) {
      nextPills.push({
        key: 'important',
        label: `${toPersianDigits(importantCount)} کار مهم`,
        icon: RiAlertLine,
        className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
      });
    }
    if (regularTasksCount > 0) {
      nextPills.push({
        key: 'tasks',
        label: `${toPersianDigits(regularTasksCount)} کار`,
        icon: RiCheckboxCircleLine,
        className: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
      });
    }

    return { pills: nextPills, doneCount: completedCount };
  }, [tasks, events, selectedDateKey]);

  const lead = isToday ? `${getTimeGreeting()}، امروز` : `در برنامه ${selectedWeekday}`;

  return (
    <div className="mx-4 mt-3.5 rounded-2xl border border-border/60 bg-card/70 px-4 py-3 text-[13px] leading-relaxed text-foreground sm:mx-5">
      {pills.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-foreground/90">{lead}</span>
          {pills.map((pill, idx) => {
            const Icon = pill.icon;
            const isLast = idx === pills.length - 1;
            return (
              <React.Fragment key={pill.key}>
                {idx > 0 && isLast && (
                  <span className="px-0.5 text-muted-foreground">و</span>
                )}
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[12px] font-semibold',
                    pill.className
                  )}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span>{pill.label}</span>
                </span>
              </React.Fragment>
            );
          })}
          <span className="text-muted-foreground">داری</span>
        </div>
      ) : doneCount > 0 ? (
        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
          <RiSparkling2Line className="size-4 shrink-0" />
          <span className="font-medium">
            {ALL_DONE_INSIGHTS[seed % ALL_DONE_INSIGHTS.length]}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-muted-foreground">
          <RiSparkling2Line className="size-4 shrink-0 text-foreground/60" />
          <span>{FREE_DAY_INSIGHTS[seed % FREE_DAY_INSIGHTS.length]}</span>
        </div>
      )}
    </div>
  );
};

export interface YesterdayRolloverCardProps {
  selectedDateKey: string;
  tasks: Task[];
  onTasksChanged: () => void;
}

/**
 * Woday-inspired "From yesterday you still have..." rollover card on Today:
 * Shows unfinished overdue tasks with non-zero summary pills, inline check-off,
 * single-task move-to-today button, "انتقال همه به امروز" primary pill, and "مخفی کردن".
 */
export const YesterdayRolloverCard: React.FC<YesterdayRolloverCardProps> = ({
  selectedDateKey,
  tasks,
  onTasksChanged,
}) => {
  const todayKey = getTodayJalaliKey();
  const [generalPrefs] = useGeneralPrefs();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const remaining = useMemo(() => {
    if (selectedDateKey !== todayKey) return [];
    return tasks
      .filter((t) => {
        if (t.status !== 'open' || isRecurringTask(t)) return false;
        const due = extractDateOnly(t.due_date);
        return Boolean(due) && due < todayKey;
      })
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }, [tasks, selectedDateKey, todayKey]);

  if (!generalPrefs.autoRollover || hidden || remaining.length === 0) {
    return null;
  }

  const importantCount = remaining.filter((t) => (t.priority ?? 0) >= 2).length;
  const regularCount = remaining.length - importantCount;

  const moveOneToToday = async (task: Task) => {
    await taskRepo.update(task.id, { due_date: todayKey });
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    onTasksChanged();
    toast.show('به امروز منتقل شد');
  };

  const toggleDone = async (task: Task) => {
    await taskRepo.update(task.id, { status: 'done' });
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    onTasksChanged();
  };

  const moveAllToToday = async () => {
    setBusy(true);
    try {
      await Promise.all(
        remaining.map((task) => taskRepo.update(task.id, { due_date: todayKey }))
      );
      window.dispatchEvent(new CustomEvent('box:data-changed'));
      onTasksChanged();
      toast.show(`${toPersianDigits(remaining.length)} کار به امروز منتقل شد`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-4 mt-2.5 rounded-2xl border border-border/60 bg-card/70 px-4 py-3.5 text-right sm:mx-5">
      {/* Header summary with non-zero pills */}
      <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] leading-relaxed">
        <span className="font-medium text-foreground/85">از روزهای قبل هنوز</span>
        {importantCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11.5px] font-semibold text-amber-700 dark:text-amber-400">
            <RiAlertLine className="size-3.5" />
            <span>{toPersianDigits(importantCount)} کار مهم</span>
          </span>
        )}
        {importantCount > 0 && regularCount > 0 && (
          <span className="text-muted-foreground">و</span>
        )}
        {regularCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2 py-0.5 text-[11.5px] font-semibold text-foreground/85">
            <RiCheckboxCircleLine className="size-3.5 text-muted-foreground" />
            <span>{toPersianDigits(regularCount)} کار</span>
          </span>
        )}
        <span className="text-muted-foreground">باقی مانده</span>
      </div>

      {/* Compact task rows */}
      <div className="mt-2.5 space-y-1">
        {remaining.slice(0, 5).map((task) => (
          <div
            key={task.id}
            className="group flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-secondary/50"
          >
            <button
              type="button"
              onClick={() => void toggleDone(task)}
              aria-label="تکمیل کار"
              className={cn(
                'shrink-0 transition-colors cursor-pointer',
                (task.priority ?? 0) >= 2
                  ? 'text-amber-500 hover:text-amber-600'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {task.status === 'done' ? (
                <RiCheckboxCircleFill className="size-4 text-emerald-500" />
              ) : (
                <RiCheckboxBlankCircleLine className="size-4" />
              )}
            </button>
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
              {task.title}
            </span>
            <button
              type="button"
              onClick={() => void moveOneToToday(task)}
              title="انتقال به امروز"
              aria-label="انتقال به امروز"
              className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground/70 opacity-60 transition-all hover:bg-secondary hover:text-foreground group-hover:opacity-100 cursor-pointer"
            >
              <RiArrowLeftLine className="size-3.5" />
            </button>
          </div>
        ))}
        {remaining.length > 5 && (
          <p className="px-2 pt-0.5 text-[11px] text-muted-foreground">
            و {toPersianDigits(remaining.length - 5)} کار دیگر...
          </p>
        )}
      </div>

      {/* Footer actions */}
      <div className="mt-3 flex items-center gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void moveAllToToday()}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-[11.5px] font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <span>انتقال همه به امروز</span>
        </button>
        <button
          type="button"
          onClick={() => setHidden(true)}
          className="rounded-full px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground cursor-pointer"
        >
          مخفی کردن
        </button>
      </div>
    </div>
  );
};
