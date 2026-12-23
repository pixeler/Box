import React, { useMemo, useState } from 'react';
import type { EventItem, Task } from '@/types/models';
import { taskRepo } from '@/repositories';
import {
  addJalaliDays,
  extractDateOnly,
  getTodayJalaliKey,
  nextWeekendFrom,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { useGeneralPrefs } from '@/lib/appearance';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiCalendarLine,
  RiCheckboxBlankCircleLine,
  RiCheckboxCircleFill,
  RiCloudyLine,
  RiForbid2Line,
  RiSparkling2Line,
  RiSunLine,
  RiUmbrellaLine,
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

  const { summaryParts, doneCount } = useMemo(() => {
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
    const nonHabitTasksCount = openDayTasks.filter((t) => !isRecurringTask(t)).length;

    const items: string[] = [];
    if (eventsCount > 0) items.push(`${toPersianDigits(eventsCount)} رویداد`);
    if (habitsCount > 0) items.push(`${toPersianDigits(habitsCount)} عادت`);
    if (nonHabitTasksCount > 0) items.push(`${toPersianDigits(nonHabitTasksCount)} کار`);

    return {
      summaryParts: {
        items,
        importantCount,
      },
      doneCount: completedCount,
    };
  }, [tasks, events, selectedDateKey]);

  const lead = isToday ? `${getTimeGreeting()}، امروز` : `در برنامه ${selectedWeekday}`;
  const hasSummary = summaryParts.items.length > 0;

  const summarySentence = useMemo(() => {
    if (!hasSummary) return '';
    const joined =
      summaryParts.items.length === 1
        ? summaryParts.items[0]
        : `${summaryParts.items.slice(0, -1).join('، ')} و ${summaryParts.items[summaryParts.items.length - 1]}`;
    if (summaryParts.importantCount > 0) {
      return `${lead} ${joined} داری که ${toPersianDigits(summaryParts.importantCount)} تاش مهمه.`;
    }
    return `${lead} ${joined} داری.`;
  }, [hasSummary, lead, summaryParts]);

  return (
    <div className="mx-4 mt-3.5 rounded-2xl border border-border/50 bg-card/55 px-4 py-2.5 text-[13px] leading-relaxed text-muted-foreground sm:mx-5">
      {hasSummary ? (
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-foreground/85">{summarySentence}</p>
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

  const tomorrowKey = addJalaliDays(todayKey, 1);
  const weekendKey = nextWeekendFrom(todayKey);
  const nextWeekKey = addJalaliDays(todayKey, 7);

  const moveOneToToday = async (task: Task) => {
    await taskRepo.migrate(task.id, todayKey);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    onTasksChanged();
    toast.show('به امروز منتقل شد');
  };

  const toggleDone = async (task: Task) => {
    await taskRepo.toggleDone(task.id, todayKey);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    onTasksChanged();
  };

  const moveAllToDate = async (targetDate: string | null, label: string) => {
    setBusy(true);
    try {
      await Promise.all(
        remaining.map((task) =>
          targetDate
            ? taskRepo.migrate(task.id, targetDate)
            : taskRepo.update(task.id, { due_date: undefined })
        )
      );
      window.dispatchEvent(new CustomEvent('box:data-changed'));
      onTasksChanged();
      toast.show(
        targetDate
          ? `${toPersianDigits(remaining.length)} کار به ${label} منتقل شد`
          : `تاریخ ${toPersianDigits(remaining.length)} کار حذف شد`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-4 mt-2.5 rounded-2xl border border-border/60 bg-card/70 px-4 py-3.5 text-right sm:mx-5">
      {/* Calm header */}
      <div className="flex items-center justify-between gap-2 text-[12.5px] leading-relaxed">
        <span className="font-medium text-foreground/90">
          این کارها از روزهای قبل باقی مانده‌اند
        </span>
        <span className="rounded-md bg-secondary/75 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {toPersianDigits(remaining.length)} کار
        </span>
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
                task.priority === 3
                  ? 'text-destructive hover:text-destructive/80'
                  : task.priority === 2
                  ? 'text-amber-500 hover:text-amber-600'
                  : task.priority === 1
                  ? 'text-blue-500 hover:text-blue-600'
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

      {/* Subtle inline split action + chevron dropdown */}
      <div className="mt-3 flex items-center gap-2">
        <div className="inline-flex h-7 items-center overflow-hidden rounded-lg border border-border/70 bg-secondary/40 text-[11.5px] font-medium text-foreground/90">
          <button
            type="button"
            disabled={busy}
            onClick={() => void moveAllToDate(todayKey, 'امروز')}
            className="flex h-full items-center px-2.5 transition-colors hover:bg-secondary disabled:opacity-50 cursor-pointer"
          >
            انتقال همه به امروز
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={busy}
                aria-label="گزینه‌های انتقال گروهی"
                className="flex h-full items-center justify-center border-s border-border/60 px-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50 cursor-pointer"
              >
                <RiArrowDownSLine className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={6} className="w-48" dir="rtl">
              <DropdownMenuItem onSelect={() => void moveAllToDate(todayKey, 'امروز')}>
                <RiSunLine className="size-4 text-amber-500" />
                <span>انتقال همه به امروز</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void moveAllToDate(tomorrowKey, 'فردا')}>
                <RiCloudyLine className="size-4 text-sky-500" />
                <span>انتقال همه به فردا</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void moveAllToDate(weekendKey, 'آخر هفته')}>
                <RiUmbrellaLine className="size-4 text-emerald-500" />
                <span>انتقال همه به آخر هفته</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void moveAllToDate(nextWeekKey, 'هفته بعد')}>
                <RiCalendarLine className="size-4 text-violet-500" />
                <span>انتقال همه به هفته بعد</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void moveAllToDate(null, 'بدون تاریخ')}>
                <RiForbid2Line className="size-4 text-muted-foreground" />
                <span>حذف تاریخ همه</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <button
          type="button"
          onClick={() => setHidden(true)}
          className="rounded-lg px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground cursor-pointer"
        >
          مخفی کردن
        </button>
      </div>
    </div>
  );
};
