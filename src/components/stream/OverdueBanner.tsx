import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Tag, Task } from '@/types/models';
import {
  RiArrowDownLine,
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiCalendarLine,
  RiForbid2Line,
  RiSunLine,
} from '@remixicon/react';
import { taskRepo } from '@/repositories';
import {
  addJalaliDays,
  extractDateOnly,
  getTaskOverdueDays,
  getTodayJalaliKey,
  toPersianDigits,
} from '@/lib/jalali';
import { setupDragCardGhost } from '@/lib/drag';
import { toast } from '@/lib/toast';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TaskItemRow } from './TaskItemRow';
import { cn } from '@/lib/utils';

interface OverdueBannerProps {
  overdueTasks: Task[];
  tagsMap: Record<string, Tag>;
  selectedDateKey: string;
  onStatusChanged: () => void;
  onMigrateTask: (taskId: string, targetDate?: string) => Promise<void> | void;
  /**
   * Touch screens cannot use HTML5 drag, so a long-press drag drops the card on
   * whichever surface is marked `data-day-drop-target` (today's stream).
   */
  onTouchReschedule?: (task: Task) => Promise<void> | void;
}

/**
 * Collapsible «عقب‌افتاده» section rendered below the day's tasks:
 * - No outer card wrapper; clean collapsible title + count + chevron
 * - Outline «انتقال همه به امروز» split pill opposite the title
 * - Reuses TaskItemRow cards directly (with subtle red tint on >7d overdue)
 */
export const OverdueBanner: React.FC<OverdueBannerProps> = ({
  overdueTasks,
  tagsMap,
  selectedDateKey,
  onStatusChanged,
  onMigrateTask,
  onTouchReschedule,
}) => {
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);

  // Long-press touch drag: the sidebar has no HTML5 drag on phones.
  const [touchDrag, setTouchDrag] = useState<{
    taskId: string;
    deltaY: number;
    overTarget: boolean;
  } | null>(null);
  const touchHoldRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; task: Task } | null>(null);
  const touchDragIdRef = useRef<string | null>(null);

  const clearTouchHold = () => {
    if (touchHoldRef.current) {
      window.clearTimeout(touchHoldRef.current);
      touchHoldRef.current = null;
    }
  };

  useEffect(() => clearTouchHold, []);

  const handleRowTouchStart = (e: React.TouchEvent, task: Task) => {
    if (!onTouchReschedule || busy || e.touches.length > 1) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, textarea, a, [role="button"], .no-drag')) return;

    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, task };
    clearTouchHold();

    touchHoldRef.current = window.setTimeout(() => {
      touchDragIdRef.current = task.id;
      setTouchDrag({ taskId: task.id, deltaY: 0, overTarget: false });
      try {
        navigator.vibrate?.(35);
      } catch {}

      const dropLanding = (x: number, y: number) =>
        Boolean(document.elementFromPoint(x, y)?.closest('[data-day-drop-target]'));

      const onMove = (we: TouchEvent) => {
        const start = touchStartRef.current;
        const t = we.touches[0];
        if (!start || !t) return;
        we.preventDefault();
        setTouchDrag({
          taskId: task.id,
          deltaY: t.clientY - start.y,
          overTarget: dropLanding(t.clientX, t.clientY),
        });
      };

      const onEnd = (we: TouchEvent) => {
        window.removeEventListener('touchmove', onMove);
        window.removeEventListener('touchend', onEnd);
        window.removeEventListener('touchcancel', onEnd);
        const start = touchStartRef.current;
        const touch = we.changedTouches[0];
        const landed = touch ? dropLanding(touch.clientX, touch.clientY) : false;
        touchDragIdRef.current = null;
        touchStartRef.current = null;
        setTouchDrag(null);
        if (start && landed) void onTouchReschedule(start.task);
      };

      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('touchend', onEnd, { once: true });
      window.addEventListener('touchcancel', onEnd, { once: true });
    }, 280);
  };

  const handleRowTouchMove = (e: React.TouchEvent) => {
    if (touchDragIdRef.current) return;
    const start = touchStartRef.current;
    if (!start) return;
    const touch = e.touches[0];
    if (!touch) return;
    if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 8) {
      clearTouchHold();
      touchStartRef.current = null;
    }
  };

  const handleRowTouchEnd = () => {
    if (touchDragIdRef.current) return;
    clearTouchHold();
    touchStartRef.current = null;
  };

  const todayKey = getTodayJalaliKey();
  const isToday = selectedDateKey === todayKey;
  const moveTargetLabel = isToday ? 'امروز' : 'این روز';

  const orderedTasks = useMemo(
    () =>
      [...overdueTasks].sort((a, b) => {
        const aCritical = getTaskOverdueDays(a.due_date, selectedDateKey) > 7 ? 1 : 0;
        const bCritical = getTaskOverdueDays(b.due_date, selectedDateKey) > 7 ? 1 : 0;
        if (aCritical !== bCritical) return bCritical - aCritical;
        const prioDiff = (b.priority || 0) - (a.priority || 0);
        if (prioDiff !== 0) return prioDiff;
        return extractDateOnly(a.due_date).localeCompare(extractDateOnly(b.due_date));
      }),
    [overdueTasks, selectedDateKey]
  );

  const totalCount = orderedTasks.length;
  if (totalCount === 0) return null;

  const handleBulkMove = async (mode: 'selected' | 'tomorrow' | 'clear') => {
    if (busy) return;
    setBusy(true);
    try {
      const targetDate =
        mode === 'selected'
          ? selectedDateKey
          : mode === 'tomorrow'
          ? addJalaliDays(todayKey, 1)
          : null;

      await Promise.all(
        orderedTasks.map((task) =>
          targetDate
            ? taskRepo.migrate(task.id, targetDate)
            : taskRepo.update(task.id, { due_date: undefined })
        )
      );
      onStatusChanged();
      toast.show(
        mode === 'selected'
          ? `همهٔ کارها به ${moveTargetLabel} منتقل شدند`
          : mode === 'tomorrow'
          ? 'همهٔ کارها به فردا منتقل شدند'
          : 'تاریخ همهٔ کارهای عقب‌افتاده برداشته شد'
      );
    } catch (err) {
      console.error('Failed to bulk update overdue tasks:', err);
      toast.error('انتقال کارها انجام نشد');
    } finally {
      setBusy(false);
    }
  };

  const handleTaskDragStart = (e: React.DragEvent, task: Task) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `migrate:${task.id}`);
    e.dataTransfer.setData('application/x-task-id', task.id);
    try {
      e.dataTransfer.setData(
        'application/json',
        JSON.stringify({
          type: 'task',
          taskId: task.id,
          title: task.title,
          durationMinutes: task.duration_minutes || 60,
        })
      );
    } catch {}
    setupDragCardGhost(e);
  };

  return (
    <section aria-label="عقب‌افتاده" className="mt-5 w-full select-none">
      {/* Header row: collapsible title on the right, outline move-all action on the left */}
      <div className="flex items-center justify-between gap-2 pb-2 pt-1">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-md py-1 text-right text-[12.5px] font-medium text-foreground/90 outline-none transition-colors hover:text-foreground"
        >
          <span>عقب‌افتاده</span>
          <span className="text-[11px] font-normal tabular-nums text-subtle">
            {toPersianDigits(totalCount)}
          </span>
          {open ? (
            <RiArrowUpSLine className="size-4 text-subtle" />
          ) : (
            <RiArrowDownSLine className="size-4 text-subtle" />
          )}
        </button>

        <div className="inline-flex h-7 shrink-0 items-center rounded-full border border-border/80 bg-secondary/45 text-foreground transition-colors">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBulkMove('selected')}
            className="flex h-full items-center gap-1 rounded-s-full pe-2 ps-2.5 text-[11.5px] font-medium outline-none transition-colors hover:bg-secondary/80 disabled:cursor-wait disabled:opacity-60"
          >
            <RiArrowDownLine className="size-3.5 shrink-0 text-muted-foreground" />
            <span>{busy ? 'در حال انتقال…' : `انتقال همه به ${moveTargetLabel}`}</span>
          </button>

          <span className="h-3.5 w-px bg-border/70" aria-hidden="true" />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={busy}
                aria-label="گزینه‌های بیشتر انتقال"
                className="flex h-full items-center justify-center rounded-e-full pe-2 ps-1.5 text-muted-foreground outline-none transition-colors hover:bg-secondary/80 hover:text-foreground disabled:opacity-50"
              >
                <RiArrowDownSLine className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={6} className="w-52" style={{ zIndex: 700 }}>
              <DropdownMenuItem onSelect={() => void handleBulkMove('selected')}>
                <RiSunLine className="size-4 shrink-0 text-muted-foreground" />
                <span>انتقال همه به {moveTargetLabel}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkMove('tomorrow')}>
                <RiCalendarLine className="size-4 shrink-0 text-muted-foreground" />
                <span>انتقال همه به فردا</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleBulkMove('clear')}>
                <RiForbid2Line className="size-4 shrink-0 text-muted-foreground" />
                <span>حذف تاریخ همه (بدون موعد)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Collapsible task list */}
      <div data-open={open ? 'true' : 'false'} className={cn('sidebar-collapse')}>
        <div className="sidebar-collapse-inner">
          <div className="w-full pt-0.5">
            {orderedTasks.map((task, idx) => {
              const dragging = touchDrag?.taskId === task.id;
              return (
                <div
                  key={task.id}
                  onTouchStart={(e) => handleRowTouchStart(e, task)}
                  onTouchMove={handleRowTouchMove}
                  onTouchEnd={handleRowTouchEnd}
                  onTouchCancel={handleRowTouchEnd}
                  style={
                    dragging
                      ? {
                          transform: `translate3d(0, ${touchDrag?.deltaY ?? 0}px, 0) scale(1.02)`,
                          zIndex: 60,
                          pointerEvents: 'none',
                        }
                      : undefined
                  }
                  className={cn(
                    'relative w-full',
                    dragging && 'opacity-95 drop-shadow-2xl',
                    dragging && touchDrag?.overTarget && 'rounded-xl ring-2 ring-primary/50'
                  )}
                >
                  <TaskItemRow
                    task={task}
                    tagsMap={tagsMap}
                    currentDateKey={selectedDateKey}
                    onStatusChanged={onStatusChanged}
                    onMigrate={(id) => void onMigrateTask(id, selectedDateKey)}
                    draggable
                    onDragStart={(e) => handleTaskDragStart(e, task)}
                    isLast={idx === orderedTasks.length - 1}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
