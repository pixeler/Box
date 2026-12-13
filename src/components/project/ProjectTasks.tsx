import React, { useMemo, useState } from 'react';
import type { Box, Task } from '@/types/models';
import { taskRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { toPersianDigits } from '@/lib/jalali';
import { projectTasksOf } from '@/lib/projectProgress';
import { TaskItemRow } from '@/components/stream/TaskItemRow';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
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
 * folded away. Every row is the app's task card, so a project matches Today.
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
      toast.error('ساخت کار انجام نشد');
    } finally {
      setSaving(false);
    }
  };

  /** The app task card, exactly as Today renders it. */
  const renderCard = (task: Task) => (
    <TaskItemRow
      key={task.id}
      task={task}
      isLast
      onStatusChanged={onChanged}
      onOpen={onOpenTask}
    />
  );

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
        <div className="flex flex-col gap-1.5">
          {open.map(renderCard)}
        </div>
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
            <div className="flex flex-col gap-1.5">
              {done.map(renderCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
