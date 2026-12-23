import React, { useMemo, useState } from 'react';
import type { Task } from '@/types/models';
import { addJalaliDays, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { useGeneralPrefs } from '@/lib/appearance';
import { taskRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { RiArrowLeftLine, RiMoonLine } from '@remixicon/react';

interface EveningReviewCardProps {
  tasks: Task[];
  selectedDateKey: string;
  onChanged: () => void;
}

/**
 * Appears on Today during the last 2 hours before the user's configured
 * `dayEndHour` when unfinished tasks remain, letting them defer everything
 * to tomorrow in one click.
 */
export const EveningReviewCard: React.FC<EveningReviewCardProps> = ({
  tasks,
  selectedDateKey,
  onChanged,
}) => {
  const [prefs] = useGeneralPrefs();
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const todayKey = getTodayJalaliKey();

  const shouldShow = useMemo(() => {
    if (dismissed || selectedDateKey !== todayKey) return false;
    const nowHour = new Date().getHours();
    const endHour = prefs.dayEndHour ?? 22;
    return nowHour >= Math.max(15, endHour - 2);
  }, [dismissed, selectedDateKey, todayKey, prefs.dayEndHour]);

  const remaining = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.archived &&
          t.status !== 'done' &&
          t.status !== 'dropped' &&
          !t.recurrence_rule &&
          t.due_date === todayKey
      ),
    [tasks, todayKey]
  );

  if (!shouldShow || remaining.length === 0) return null;

  const moveAllToTomorrow = async () => {
    setBusy(true);
    const tomorrow = addJalaliDays(todayKey, 1);
    try {
      await Promise.all(remaining.map((t) => taskRepo.update(t.id, { due_date: tomorrow })));
      window.dispatchEvent(new Event('task-updated'));
      window.dispatchEvent(new Event('box:data-changed'));
      toast.success(`${toPersianDigits(remaining.length)} کار به فردا منتقل شد.`);
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="mb-4 rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.06] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <RiMoonLine className="size-4" />
          </span>
          <div>
            <div className="text-[12.5px] font-semibold text-foreground">
              مرور عصرگاهی: {toPersianDigits(remaining.length)} کار هنوز روی میزت مانده
            </div>
            <div className="text-[11px] text-muted-foreground">
              می‌توانی با یک کلیک همه را با خیال راحت به فردا منتقل کنی.
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void moveAllToTomorrow()}
            className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3 py-1.5 text-[11.5px] font-medium text-indigo-600 transition-colors hover:bg-indigo-500/25 dark:text-indigo-300 cursor-pointer"
          >
            <span>انتقال به فردا</span>
            <RiArrowLeftLine className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="rounded-lg px-2 py-1.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};
