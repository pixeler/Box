import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  Plus,
  Repeat,
  Sparkles,
  X,
} from 'lucide-react';
import type { Box, Task } from '@/types/models';
import { boxRepo, taskRepo } from '@/repositories';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import {
  formatRecurrenceDisplay,
  isTaskOccurringOnDate,
  PERSIAN_WEEKDAYS,
} from '@/lib/recurrence';
import {
  getHabitStats,
  getRecentJalaliDays,
  isHabitDoneOnDate,
  isHabitTask,
  toggleHabitCompletion,
} from '@/lib/habits';
import { cn } from '@/lib/utils';

interface HabitsViewProps {
  onOpenTask?: (task: Task) => void;
  dataVersion?: number;
}

type FrequencyPreset = 'daily' | 'workdays' | 'every_other_day' | 'custom';

const STARTER_HABITS: Array<{ title: string; rule: string; time?: string }> = [
  { title: 'ورزش ۲۰ دقیقه‌ای', rule: 'daily', time: '07:30' },
  { title: 'مطالعه قبل از خواب', rule: 'daily', time: '22:00' },
  { title: 'مرور برنامه روزانه', rule: 'workdays', time: '09:00' },
];

const MiniProgressRing: React.FC<{ percent: number; size?: number }> = ({
  percent,
  size = 15,
}) => {
  const stroke = 2;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = c - (clamped / 100) * c;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="-rotate-90 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        className="opacity-20"
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="text-primary transition-all duration-300"
      />
    </svg>
  );
};

export const HabitsView: React.FC<HabitsViewProps> = ({
  onOpenTask,
  dataVersion = 0,
}) => {
  const todayKey = getTodayJalaliKey();
  const [habits, setHabits] = useState<Task[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [loading, setLoading] = useState(true);
  const [rangeDays, setRangeDays] = useState<7 | 14>(7);

  // Quick creator state
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [freq, setFreq] = useState<FrequencyPreset>('daily');
  const [customDays, setCustomDays] = useState<number[]>([0, 2, 4]); // ش، د، چ
  const [dueTime, setDueTime] = useState('');
  const [boxId, setBoxId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [allTasks, allBoxes] = await Promise.all([
        taskRepo.list(),
        boxRepo.list(),
      ]);
      setHabits(allTasks.filter(isHabitTask));
      setBoxes(allBoxes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, dataVersion]);

  useEffect(() => {
    const refresh = () => void loadData();
    window.addEventListener('task-updated', refresh);
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener('task-updated', refresh);
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
    };
  }, [loadData]);

  const boxMap = useMemo(() => {
    const m = new Map<string, Box>();
    for (const b of boxes) m.set(b.id, b);
    return m;
  }, [boxes]);

  const dayColumns = useMemo(
    () => getRecentJalaliDays(rangeDays, todayKey),
    [rangeDays, todayKey]
  );

  const enrichedHabits = useMemo(
    () =>
      habits.map((h) => ({
        task: h,
        stats: getHabitStats(h, todayKey),
        dueToday: isTaskOccurringOnDate(h, todayKey),
        doneToday: isHabitDoneOnDate(h, todayKey),
      })),
    [habits, todayKey]
  );

  const todayHabits = useMemo(
    () => enrichedHabits.filter((item) => item.dueToday),
    [enrichedHabits]
  );

  const doneTodayCount = useMemo(
    () => todayHabits.filter((item) => item.doneToday).length,
    [todayHabits]
  );

  const handleToggleDate = async (task: Task, dateKey: string) => {
    // Optimistic update
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== task.id) return h;
        const set = new Set(h.done_dates ?? []);
        if (set.has(dateKey)) set.delete(dateKey);
        else set.add(dateKey);
        return { ...h, done_dates: Array.from(set).sort() };
      })
    );
    await toggleHabitCompletion(task, dateKey);
  };

  const toggleCustomDay = (dayId: number) => {
    setCustomDays((prev) => {
      if (prev.includes(dayId)) {
        return prev.length > 1 ? prev.filter((d) => d !== dayId) : prev;
      }
      return [...prev, dayId].sort((a, b) => a - b);
    });
  };

  const handleCreateHabit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;

    const recurrenceRule =
      freq === 'custom' ? `weekdays:${customDays.join(',')}` : freq;

    setSaving(true);
    try {
      await taskRepo.create({
        entry_id: null,
        box_id: boxId || null,
        title: cleanTitle,
        status: 'open',
        due_date: todayKey,
        due_time: dueTime.trim() || undefined,
        recurrence_rule: recurrenceRule,
        recurrence_start_date: todayKey,
        done_dates: [],
        tag_ids: [],
        subtasks: [],
        time_of_day: 'anytime',
      });
      setTitle('');
      setDueTime('');
      setBoxId('');
      setFreq('daily');
      setComposerOpen(false);
      try {
        window.dispatchEvent(new Event('task-updated'));
        window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
      } catch {}
    } finally {
      setSaving(false);
    }
  };

  const handleAddStarter = async (starter: { title: string; rule: string; time?: string }) => {
    await taskRepo.create({
      entry_id: null,
      title: starter.title,
      status: 'open',
      due_date: todayKey,
      due_time: starter.time,
      recurrence_rule: starter.rule,
      recurrence_start_date: todayKey,
      done_dates: [],
      tag_ids: [],
      subtasks: [],
      time_of_day: 'anytime',
    });
    try {
      window.dispatchEvent(new Event('task-updated'));
      window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
    } catch {}
  };

  return (
    <div dir="rtl" className="mx-auto w-full max-w-[860px] px-4 pb-24 pt-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-darvish text-[26px] font-semibold leading-9 text-foreground">
            عادت‌ها
          </h1>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            {todayHabits.length > 0 ? (
              <>
                امروز{' '}
                <span className="font-medium text-foreground tabular-nums">
                  {toPersianDigits(doneTodayCount)} از {toPersianDigits(todayHabits.length)}
                </span>{' '}
                عادت انجام شده است
              </>
            ) : (
              'کارهای تکرارشونده‌ات به شکل خودکار اینجا با زنجیره (Streak) پیگیری می‌شوند'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
        >
          <Plus className="size-4" />
          <span>عادت جدید</span>
        </button>
      </div>

      {/* Inline Habit Creator */}
      {composerOpen && (
        <form
          onSubmit={handleCreateHabit}
          className="mt-4 rounded-2xl border border-border/75 bg-card p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-foreground">
              ساخت عادت جدید
            </span>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
              aria-label="بستن"
            >
              <X className="size-4" />
            </button>
          </div>

          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان عادت (مثلاً: ورزش صبحگاهی، مطالعه ۲۰ دقیقه…)"
            className="mt-3 h-10 w-full rounded-xl border border-border/70 bg-background px-3 text-[13px] text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary"
          />

          {/* Frequency selector */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'daily', label: 'هر روز' },
                { id: 'workdays', label: 'روزهای کاری' },
                { id: 'every_other_day', label: 'یک روز در میان' },
                { id: 'custom', label: 'روزهای دلخواه' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFreq(opt.id)}
                className={cn(
                  'rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer',
                  freq === opt.id
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border/60 text-muted-foreground hover:bg-secondary/60'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {freq === 'custom' && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {PERSIAN_WEEKDAYS.map((day) => {
                const active = customDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => toggleCustomDay(day.id)}
                    title={day.name}
                    className={cn(
                      'flex size-8 items-center justify-center rounded-lg border text-[12px] font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border/60 bg-secondary/25 text-muted-foreground hover:bg-secondary'
                    )}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Optional time + box + submit */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-lg border border-border/65 bg-background px-2.5 py-1.5">
                <Clock className="size-3.5 text-muted-foreground" />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="bg-transparent text-[11.5px] text-foreground outline-none"
                  aria-label="ساعت یادآوری"
                />
              </div>

              {boxes.length > 0 && (
                <select
                  value={boxId}
                  onChange={(e) => setBoxId(e.target.value)}
                  className="h-8 rounded-lg border border-border/65 bg-background px-2.5 text-[11.5px] text-foreground outline-none"
                  aria-label="انتخاب باکس"
                >
                  <option value="">بدون باکس</option>
                  {boxes.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="submit"
              disabled={!title.trim() || saving}
              className="rounded-xl bg-primary px-4 py-1.5 text-[12px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'در حال ثبت…' : 'ثبت عادت'}
            </button>
          </div>
        </form>
      )}

      {/* Loading */}
      {loading && (
        <div className="mt-8 space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-16 animate-pulse rounded-2xl border border-border/50 bg-secondary/30"
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && habits.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-border/80 bg-card/50 p-6 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Flame className="size-5" />
          </div>
          <h2 className="mt-3 text-[15px] font-semibold text-foreground">
            هنوز عادتی تعریف نکرده‌ای
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[12px] leading-5 text-muted-foreground">
            هر کار تکرارشونده‌ای (مثل ورزش، مطالعه یا مرور هفتگی) به‌صورت خودکار اینجا نمایش داده می‌شود و زنجیرهٔ تداوم آن حساب می‌شود.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {STARTER_HABITS.map((starter) => (
              <button
                key={starter.title}
                type="button"
                onClick={() => void handleAddStarter(starter)}
                className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 py-2 text-[12px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-secondary/50 cursor-pointer"
              >
                <Sparkles className="size-3.5 text-primary" />
                <span>{starter.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Today's Habits Cards */}
      {!loading && todayHabits.length > 0 && (
        <section className="mt-6">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold text-muted-foreground">
              عادت‌های امروز
            </h2>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {todayHabits.map(({ task, stats, doneToday }) => {
              const box = task.box_id ? boxMap.get(task.box_id) : undefined;
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask?.(task)}
                  className={cn(
                    'group flex items-start gap-3 rounded-2xl border p-3.5 transition-all cursor-pointer',
                    doneToday
                      ? 'border-border/50 bg-secondary/25 opacity-80'
                      : 'border-border/70 bg-card hover:border-border hover:bg-secondary/20'
                  )}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggleDate(task, todayKey);
                    }}
                    aria-label={doneToday ? 'لغو انجام امروز' : 'انجام شد'}
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer',
                      doneToday
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/40 hover:border-primary'
                    )}
                  >
                    {doneToday && <Check className="size-3 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        'truncate text-[13.5px] font-medium text-foreground',
                        doneToday && 'line-through text-muted-foreground'
                      )}
                    >
                      {task.title}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1 rounded-md bg-secondary/70 px-1.5 py-0.5 font-medium text-foreground/90 tabular-nums">
                        <Flame
                          className={cn(
                            'size-3',
                            stats.currentStreak > 0 ? 'text-orange-500' : 'text-muted-foreground/60'
                          )}
                        />
                        {toPersianDigits(stats.currentStreak)}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-md bg-secondary/70 px-1.5 py-0.5 tabular-nums">
                        <MiniProgressRing percent={stats.completionRate30d} size={12} />
                        {toPersianDigits(stats.completionRate30d)}٪
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-md bg-secondary/50 px-1.5 py-0.5">
                        <Repeat className="size-2.5 opacity-70" />
                        {formatRecurrenceDisplay(task.recurrence_rule)}
                      </span>

                      {task.due_time && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-secondary/50 px-1.5 py-0.5 tabular-nums">
                          {toPersianDigits(task.due_time)}
                        </span>
                      )}

                      {box && (
                        <span className="truncate rounded-md bg-secondary/50 px-1.5 py-0.5">
                          {box.title}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Weekly / 14-day Habit Matrix */}
      {!loading && habits.length > 0 && (
        <section className="mt-7">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="text-[12.5px] font-semibold text-muted-foreground">
              جدول پیگیری عادت‌ها
            </h2>
            <div className="flex items-center gap-1 rounded-lg border border-border/65 bg-secondary/30 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setRangeDays(7)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                  rangeDays === 7
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                ۷ روز
              </button>
              <button
                type="button"
                onClick={() => setRangeDays(14)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer',
                  rangeDays === 14
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                ۱۴ روز
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border/70 bg-card">
            <table className="w-full border-collapse text-right">
              <thead>
                <tr className="border-b border-border/60 text-[11px] text-muted-foreground">
                  <th className="min-w-[180px] px-4 py-2.5 font-medium">عادت</th>
                  {dayColumns.map((col) => (
                    <th
                      key={col.key}
                      className={cn(
                        'px-1.5 py-2 text-center font-medium',
                        col.isToday && 'text-primary'
                      )}
                    >
                      <div className="text-[10px] opacity-80">{col.weekdayShort}</div>
                      <div className="mt-0.5 text-[11px] tabular-nums">{col.dayNum}</div>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-center font-medium">زنجیره</th>
                  <th className="px-3 py-2.5 text-center font-medium">۳۰ روز</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/45">
                {enrichedHabits.map(({ task, stats }) => (
                  <tr
                    key={task.id}
                    className="transition-colors hover:bg-secondary/20"
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenTask?.(task)}
                        className="block max-w-[210px] truncate text-right text-[12.5px] font-medium text-foreground hover:text-primary cursor-pointer"
                      >
                        {task.title}
                      </button>
                      <div className="mt-0.5 text-[10.5px] text-muted-foreground">
                        {formatRecurrenceDisplay(task.recurrence_rule)}
                      </div>
                    </td>

                    {dayColumns.map((col) => {
                      const done = isHabitDoneOnDate(task, col.key);
                      const scheduled = isTaskOccurringOnDate(task, col.key);
                      return (
                        <td key={col.key} className="px-1 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => void handleToggleDate(task, col.key)}
                            title={`${task.title} — ${col.key}`}
                            className={cn(
                              'mx-auto flex size-7 items-center justify-center rounded-lg border transition-all cursor-pointer',
                              done
                                ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                                : scheduled
                                  ? col.isToday
                                    ? 'border-primary/50 bg-primary/5 hover:border-primary'
                                    : 'border-border/75 bg-secondary/25 hover:border-foreground/40'
                                  : 'border-transparent bg-transparent text-muted-foreground/30 hover:border-border/60 hover:bg-secondary/30'
                            )}
                          >
                            {done ? (
                              <Check className="size-3.5 stroke-[2.75]" />
                            ) : !scheduled ? (
                              <span className="size-1 rounded-full bg-current" />
                            ) : null}
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-3 py-2.5 text-center">
                      <span className="inline-flex items-center justify-center gap-0.5 text-[12px] font-semibold tabular-nums text-foreground">
                        <Flame
                          className={cn(
                            'size-3.5',
                            stats.currentStreak > 0 ? 'text-orange-500' : 'text-muted-foreground/40'
                          )}
                        />
                        {toPersianDigits(stats.currentStreak)}
                      </span>
                    </td>

                    <td className="px-3 py-2.5 text-center">
                      <span className="inline-flex items-center justify-center gap-1 text-[11.5px] tabular-nums text-muted-foreground">
                        <MiniProgressRing percent={stats.completionRate30d} size={13} />
                        {toPersianDigits(stats.completionRate30d)}٪
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
