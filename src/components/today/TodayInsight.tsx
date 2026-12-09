import React from 'react';
import type { EventItem, Task } from '@/types/models';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { extractDateOnly, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { CalendarClock, ListTodo, Plus, Repeat } from 'lucide-react';

interface TodayInsightProps {
  dateKey: string;
  tasks: Task[];
  events: EventItem[];
  onAddTask: () => void;
  onAddHabit: () => void;
  /** The day can still be loading or fail; the summary never goes blank. */
  status?: 'loading' | 'ready' | 'error';
  onRetry?: () => void;
}

const isRecurring = (task: Task): boolean =>
  Boolean(task.recurrence_rule && task.recurrence_rule !== 'none');

const isDoneOnDate = (task: Task, dateKey: string): boolean => {
  if (isRecurring(task)) {
    return (task.done_dates || []).map(extractDateOnly).includes(dateKey);
  }
  return task.status === 'done';
};

const greeting = (): string => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'صبح بخیر';
  if (hour >= 12 && hour < 17) return 'ظهر بخیر';
  if (hour >= 17 && hour < 20) return 'عصر بخیر';
  return 'شب بخیر';
};

/** A small action inside the line, not a second paragraph of buttons. */
const InlineAction: React.FC<{
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
  quiet?: boolean;
}> = ({ onClick, icon, children, quiet }) => (
  <button
    type="button"
    onClick={onClick}
    className={
      quiet
        ? 'inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground'
        : 'inline-flex h-6 items-center gap-1 rounded-full bg-secondary/70 px-2 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary'
    }
  >
    {icon}
    <span>{children}</span>
  </button>
);

/**
 * One line about the day: the counts that matter, each in its own small card,
 * and nothing stacked underneath. Empty, loading and failed days are also a
 * single line, so the day's tasks always start right below it.
 */
export const TodayInsight: React.FC<TodayInsightProps> = ({
  dateKey,
  tasks,
  events,
  onAddTask,
  onAddHabit,
  status = 'ready',
  onRetry,
}) => {
  const isToday = dateKey === getTodayJalaliKey();

  const dayTasks = tasks.filter(
    (task) => task.status !== 'dropped' && isTaskOccurringOnDate(task, dateKey)
  );
  const openTasks = dayTasks.filter((task) => !isRecurring(task) && task.status === 'open');
  const openHabits = dayTasks.filter((task) => isRecurring(task) && !isDoneOnDate(task, dateKey));
  const doneCount = dayTasks.filter((task) => isDoneOnDate(task, dateKey)).length;
  const meetings = events.filter((event) => extractDateOnly(event.start_at) === dateKey);

  const overdueCount = tasks.filter((task) => {
    if (task.status !== 'open' || isRecurring(task)) return false;
    const due = extractDateOnly(task.due_date);
    return Boolean(due) && due < dateKey;
  }).length;

  const parts = [
    { key: 'tasks', count: openTasks.length, label: 'کار', Icon: ListTodo },
    { key: 'habits', count: openHabits.length, label: 'عادت', Icon: Repeat },
    { key: 'meetings', count: meetings.length, label: 'جلسه', Icon: CalendarClock },
    { key: 'overdue', count: overdueCount, label: 'کار عقب‌افتاده', Icon: CalendarClock },
  ].filter((part) => part.count > 0);

  /* Overdue work belongs to the day's story, but it does not make the day
     itself planned: an empty day stays empty and keeps its one action. */
  const dayIsEmpty = openTasks.length + openHabits.length + meetings.length + doneCount === 0;

  const MetricChip: React.FC<{ part: (typeof parts)[number] }> = ({ part }) => (
    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-secondary/60 px-2 text-[11.5px] leading-5 text-muted-foreground">
      <part.Icon aria-hidden="true" className="size-3 shrink-0 opacity-70" />
      <span className="font-semibold tabular-nums">
        {toPersianDigits(part.count)}
      </span>
      <span>{part.label}</span>
    </span>
  );

  if (status === 'loading') {
    return (
      <div aria-busy="true" aria-live="polite">
        <div className="h-6 w-64 max-w-full animate-pulse rounded-md bg-foreground/[0.06]" />
        <span className="sr-only">در حال خواندن روز…</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 select-none">
        <span className="text-[13px] text-foreground">خلاصهٔ این روز خوانده نشد.</span>
        {onRetry ? (
          <InlineAction onClick={onRetry} icon={null}>
            دوباره تلاش کن
          </InlineAction>
        ) : null}
      </div>
    );
  }

  if (dayIsEmpty) {
    const overdue = parts.find((part) => part.key === 'overdue');
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 select-none">
        <span className="text-[13px] text-foreground">
          {isToday ? 'امروز کاری نداری.' : 'برای این روز کاری ثبت نشده.'}
        </span>
        {overdue ? <MetricChip part={overdue} /> : null}
        <InlineAction onClick={onAddTask} icon={<Plus className="size-3.5" />}>
          یک کار اضافه کن
        </InlineAction>
        <InlineAction onClick={onAddHabit} icon={<Repeat className="size-3.5" />} quiet>
          یا یک عادت تازه
        </InlineAction>
      </div>
    );
  }

  if (parts.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 select-none">
        <span className="text-[13px] text-foreground">
          {isToday ? 'امروز تمام شد.' : 'همه کارهای این روز انجام شده.'}
        </span>
        <InlineAction onClick={onAddTask} icon={<Plus className="size-3.5" />}>
          یک کار اضافه کن
        </InlineAction>
      </div>
    );
  }

  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-6 text-muted-foreground select-none">
      <span className="text-foreground">
        {isToday ? `${greeting()}، شما` : 'در این روز شما'}
      </span>
      {parts.map((part, index) => (
        <React.Fragment key={part.key}>
          {index > 0 ? <span>{index === parts.length - 1 ? 'و' : '،'}</span> : null}
          <MetricChip part={part} />
        </React.Fragment>
      ))}
      <span>داری.</span>
    </p>
  );
};
