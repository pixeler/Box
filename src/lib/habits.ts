import type { Task } from '@/types/models';
import {
  addJalaliDays,
  getIranianDayOfWeek,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
  PERSIAN_WEEKDAY_SHORT_NAMES,
  toPersianDigits,
} from '@/lib/jalali';
import { isTaskOccurringOnDate } from '@/lib/recurrence';
import { taskRepo } from '@/repositories';

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  completionRate30d: number;
  doneCount30d: number;
  scheduledCount30d: number;
}

export interface HabitDayColumn {
  key: string;
  weekdayShort: string;
  dayNum: string;
  isToday: boolean;
}

/**
 * In Box (matching Woday), a Habit is a recurring Task (`recurrence_rule` set)
 * that is active (not archived, not dropped). Checking it off in Habits or
 * Today updates the same `done_dates` array.
 */
export function isHabitTask(task: Task): boolean {
  const rule = task.recurrence_rule?.trim();
  return Boolean(
    rule &&
      rule !== 'none' &&
      task.is_habit !== false &&
      !task.archived &&
      task.status !== 'dropped'
  );
}

export function isHabitDoneOnDate(task: Task, dateKey: string): boolean {
  return Boolean(task.done_dates && task.done_dates.includes(dateKey));
}

export function getRecentJalaliDays(count: number, endKey: string = getTodayJalaliKey()): HabitDayColumn[] {
  const todayKey = getTodayJalaliKey();
  const cols: HabitDayColumn[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const key = addJalaliDays(endKey, -offset);
    const j = parseJalaliKey(key);
    const d = jalaliToDate(j.jy, j.jm, j.jd);
    const wd = getIranianDayOfWeek(d);
    cols.push({
      key,
      weekdayShort: PERSIAN_WEEKDAY_SHORT_NAMES[wd] || '',
      dayNum: toPersianDigits(j.jd),
      isToday: key === todayKey,
    });
  }
  return cols;
}

/**
 * Computes Woday-style habit statistics:
 * - `currentStreak`: consecutive scheduled occurrences completed up to today
 *   (if today is scheduled and not yet completed, counts from the previous
 *   scheduled day so the streak isn't prematurely broken mid-day).
 * - `bestStreak`: longest streak over the last 60 days.
 * - `completionRate30d`: percentage (0–100) of scheduled occurrences completed
 *   in the last 30 days.
 */
export function getHabitStats(task: Task, referenceDateKey: string = getTodayJalaliKey()): HabitStats {
  const doneSet = new Set(task.done_dates ?? []);

  // Build scheduled days over last 60 days (oldest -> newest)
  const scheduled60: Array<{ key: string; done: boolean }> = [];
  for (let offset = 59; offset >= 0; offset -= 1) {
    const key = addJalaliDays(referenceDateKey, -offset);
    if (isTaskOccurringOnDate(task, key)) {
      scheduled60.push({ key, done: doneSet.has(key) });
    }
  }

  // Last 30 days completion rate
  const cutoff30 = addJalaliDays(referenceDateKey, -29);
  const scheduled30 = scheduled60.filter((item) => item.key >= cutoff30);
  const doneCount30d = scheduled30.filter((item) => item.done).length;
  const scheduledCount30d = scheduled30.length;
  const completionRate30d =
    scheduledCount30d > 0 ? Math.round((doneCount30d / scheduledCount30d) * 100) : 0;

  // Current streak (walk backwards from newest scheduled day)
  let currentStreak = 0;
  let idx = scheduled60.length - 1;
  // If the latest scheduled day is today and not yet done, start from yesterday's scheduled day
  if (idx >= 0 && scheduled60[idx].key === referenceDateKey && !scheduled60[idx].done) {
    idx -= 1;
  }
  while (idx >= 0 && scheduled60[idx].done) {
    currentStreak += 1;
    idx -= 1;
  }

  // Best streak in the 60-day window
  let bestStreak = 0;
  let running = 0;
  for (const item of scheduled60) {
    if (item.done) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  return {
    currentStreak,
    bestStreak,
    completionRate30d,
    doneCount30d,
    scheduledCount30d,
  };
}

/**
 * Toggles completion of a habit on a specific Jalali date (`YYYY/MM/DD`).
 */
export async function toggleHabitCompletion(task: Task, dateKey: string): Promise<Task> {
  const current = new Set(task.done_dates ?? []);
  if (current.has(dateKey)) {
    current.delete(dateKey);
  } else {
    current.add(dateKey);
  }
  const nextDates = Array.from(current).sort();
  const updated = await taskRepo.update(task.id, {
    done_dates: nextDates,
  });
  try {
    window.dispatchEvent(new Event('task-updated'));
    window.dispatchEvent(new Event('box:data-changed'));
  } catch {}
  return updated;
}
