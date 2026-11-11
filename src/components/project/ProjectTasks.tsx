import React, { useMemo, useState } from 'react';
import type { Box, Task } from '@/types/models';
import { taskRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { formatTaskDateDisplay, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { projectTasksOf } from '@/lib/projectProgress';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCalendarEventLine,
  RiCheckLine,
  RiFlagLine,
} from '@remixicon/react';

interface ProjectTasksProps {
  box: Box;
  boxes: Box[];
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  onChanged: () => void | Promise<void>;
}

const dueSortKey = (task: Task) => task.due_date || '9999/99/99';

/**
 * The project's own task list: a composer, the open work, and the finished work
 * folded away. Deliberately plainer than the global task screens — inside a
 * project the only question is "what is left here?".
 */
export const ProjectTasks: React.FC<ProjectTasksProps> = ({
  box,
  boxes,
  tasks,
  onOpenTask,
  onChanged,
}) => {
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const projectTasks = useMemo(() => projectTasksOf(box, tasks, boxes), [box, tasks, boxes]);
  const open = useMemo(
    () =>
      projectTasks
        .filter(
          (task) =>
            task.status !== 'done' && task.status !== 'dropped' && task.status !== 'migrated'
        )
        .sort(
          (a, b) =>
            (b.priority ?? 0) - (a.priority ?? 0) ||
            dueSortKey(a).localeCompare(dueSortKey(b))
        ),
    [projectTasks]
  );
  const done = useMemo(
    () => projectTasks.filter((task) => task.status === 'done'),
    [projectTasks]
  );

  const addTask = async () => {
    const title = draft.trim();
    if (!title || saving) return;
    setSaving(true);
    try {
      await taskRepo.create({
        entry_id: null,
        box_id: box.id,
        title,
        status: 'open',
        time_of_day: 'anytime',
        tag_ids: [],
        subtasks: [],
        board_column_id: 'later',
      });
      setDraft('');
      await onChanged();
    } catch (error) {
      console.error('Failed to add a project task:', error);
      toast.show('ساخت کار انجام نشد');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (task: Task) => {
    try {
      const recurring = Boolean(task.recurrence_rule && task.recurrence_rule !== 'none');
      await taskRepo.toggleDone(task.id, recurring ? getTodayJalaliKey() : undefined);
      await onChanged();
    } catch (error) {
      console.error('Failed to toggle a project task:', error);
      toast.show('تغییر وضعیت کار انجام نشد');
    }
  };

  const renderRow = (task: Task) => {
    const completed = task.status === 'done';
    const due = formatTaskDateDisplay(task.due_date, undefined, false, task.due_time);

    return (
      <li key={task.id} className="group flex items-start gap-2.5">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            void toggle(task);
          }}
          aria-label={completed ? 'برگرداندن به کارهای باز' : 'انجام شد'}
          className={cn(
            'mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border transition-colors',
            completed
              ? 'border-emerald-500/70 bg-emerald-500 text-white'
              : 'border-border/80 text-transparent hover:border-foreground/40'
          )}
        >
          <RiCheckLine className="size-3" />
        </button>

        <button
          type="button"
          onClick={() => onOpenTask(task)}
          className="min-w-0 flex-1 rounded-md px-1 py-0.5 text-right transition-colors hover:bg-foreground/[0.03]"
        >
          <span
            className={cn(
              'block break-words text-[12.5px] leading-6',
              completed ? 'text-muted-foreground line-through' : 'text-foreground'
            )}
          >
            {task.title}
          </span>

          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
            {due && (
              <span className="inline-flex items-center gap-1">
                <RiCalendarEventLine className="size-3" />
                {due}
              </span>
            )}
            {task.priority ? (
              <span className="inline-flex items-center gap-0.5 text-rose-500/80">
                <RiFlagLine className="size-3" />
                {toPersianDigits(task.priority)}
              </span>
            ) : null}
            {task.recurrence_rule && task.recurrence_rule !== 'none' && (
              <span>تکرارشونده</span>
            )}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void addTask();
        }}
        className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-background px-2.5 py-1.5"
      >
        <RiAddLine className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="یک کار برای این پروژه بنویس…"
          aria-label="کار جدید در پروژه"
          className="h-7 min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/55"
        />
        <button
          type="submit"
          disabled={!draft.trim() || saving}
          className="rounded-md bg-foreground px-2.5 py-1 text-[11px] font-medium text-background transition-opacity disabled:opacity-30"
        >
          افزودن
        </button>
      </form>

      {open.length === 0 && done.length === 0 && (
        <p className="rounded-xl border border-dashed border-border/60 px-3 py-8 text-center text-[11.5px] leading-6 text-muted-foreground">
          هنوز کاری اینجا نیست؛ اولین قدم را بنویس تا پیشرفت پروژه شروع شود.
        </p>
      )}

      {open.length > 0 && (
        <ul className="flex flex-col gap-0.5 rounded-xl border border-border/50 bg-card/50 p-2">
          {open.map(renderRow)}
        </ul>
      )}

      {done.length > 0 && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setShowDone((current) => !current)}
            className="flex w-fit items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
          >
            {showDone ? (
              <RiArrowDownSLine className="size-3.5" />
            ) : (
              <RiArrowRightSLine className="size-3.5" />
            )}
            {toPersianDigits(done.length)} کار انجام‌شده
          </button>

          {showDone && (
            <ul className="flex flex-col gap-0.5 rounded-xl border border-border/40 bg-card/30 p-2">
              {done.map(renderRow)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
