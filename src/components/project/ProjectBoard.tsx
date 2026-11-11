import React, { useMemo, useState } from 'react';
import type { Box, BoardColor, BoardColumn, Task } from '@/types/models';
import { boxRepo, taskRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { formatTaskDateDisplay, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { boxBoardColumns, defaultBoardColumns, projectTasksOf } from '@/lib/projectProgress';
import {
  RiAddLine,
  RiCalendarEventLine,
  RiCheckLine,
  RiCloseLine,
  RiDragMove2Line,
} from '@remixicon/react';

interface ProjectBoardProps {
  box: Box;
  boxes: Box[];
  tasks: Task[];
  onOpenTask: (task: Task) => void;
  onChanged: () => void;
}

const COLUMN_COLOR: Record<BoardColor, string> = {
  gray: 'bg-foreground/10 text-foreground/70',
  blue: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  green: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

const dueKey = (task: Task) => task.due_date || '9999/99/99';

/**
 * A board that belongs to one project, with columns the person names. Cards
 * carry only what a board needs: the title, the date, and a drag handle. A
 * column marked as done completes a card when it lands there; the rest are
 * just stages.
 */
export const ProjectBoard: React.FC<ProjectBoardProps> = ({
  box,
  boxes,
  tasks,
  onOpenTask,
  onChanged,
}) => {
  const columns = useMemo(() => boxBoardColumns(box), [box]);
  const projectTasks = useMemo(() => projectTasksOf(box, tasks, boxes), [box, tasks, boxes]);

  const [addingTaskTo, setAddingTaskTo] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState('');
  const [newColumnOpen, setNewColumnOpen] = useState(false);
  const [columnDraft, setColumnDraft] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overColumnId, setOverColumnId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const first = columns[0]?.id ?? null;
    const map = new Map<string, Task[]>();
    columns.forEach((column) => map.set(column.id, []));

    projectTasks
      .filter((task) => task.status !== 'dropped' && task.status !== 'migrated')
      .forEach((task) => {
        const columnId =
          task.board_column_id && map.has(task.board_column_id) ? task.board_column_id : first;
        if (columnId) map.get(columnId)?.push(task);
      });

    map.forEach((list) =>
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || dueKey(a).localeCompare(dueKey(b)))
    );
    return map;
  }, [columns, projectTasks]);

  const saveColumns = async (next: BoardColumn[]) => {
    try {
      await boxRepo.update(box.id, { board_columns: next });
      onChanged();
    } catch (error) {
      console.error('Failed to save the board columns:', error);
      toast.show('ذخیرهٔ ستون‌ها انجام نشد');
    }
  };

  const addColumn = async () => {
    const title = columnDraft.trim();
    if (!title) return;
    const next: BoardColumn[] = [...columns, { id: crypto.randomUUID(), title, color: 'gray' }];
    setColumnDraft('');
    setNewColumnOpen(false);
    await saveColumns(next);
  };

  const removeColumn = async (column: BoardColumn) => {
    if (columns.length <= 1) return;
    const next = columns.filter((item) => item.id !== column.id);
    const fallback = next[0].id;
    const affected = projectTasks.filter((task) => task.board_column_id === column.id);
    await saveColumns(next);
    try {
      for (const task of affected) {
        await taskRepo.update(task.id, { board_column_id: fallback });
      }
      onChanged();
      toast.show('ستون حذف شد و کارت‌هایش به ستون اول رفتند');
    } catch (error) {
      console.error('Failed to move cards off a removed column:', error);
      toast.show('جابه‌جایی کارت‌ها انجام نشد');
    }
  };

  const commitRename = async () => {
    if (!renamingId) return;
    const title = renameDraft.trim();
    setRenamingId(null);
    if (!title) return;
    await saveColumns(
      columns.map((column) => (column.id === renamingId ? { ...column, title } : column))
    );
  };

  const toggleDoneColumn = async (column: BoardColumn) => {
    await saveColumns(
      columns.map((item) =>
        item.id === column.id
          ? { ...item, is_done: !item.is_done }
          : { ...item, is_done: false }
      )
    );
  };

  const addTask = async (column: BoardColumn) => {
    const title = taskDraft.trim();
    if (!title) return;
    try {
      await taskRepo.create({
        entry_id: null,
        box_id: box.id,
        title,
        status: 'open',
        time_of_day: 'anytime',
        tag_ids: [],
        subtasks: [],
        board_column_id: column.id,
      });
      setTaskDraft('');
      setAddingTaskTo(null);
      onChanged();
    } catch (error) {
      console.error('Failed to add a board card:', error);
      toast.show('ساخت کارت انجام نشد');
    }
  };

  const moveTask = async (taskId: string, column: BoardColumn) => {
    const task = projectTasks.find((item) => item.id === taskId);
    if (!task || task.board_column_id === column.id) return;

    try {
      await taskRepo.update(task.id, {
        board_column_id: column.id,
        status: column.is_done ? 'done' : task.status === 'done' ? 'open' : task.status,
      });
      onChanged();
    } catch (error) {
      console.error('Failed to move a board card:', error);
      toast.show('جابه‌جایی کارت انجام نشد');
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] leading-5 text-muted-foreground">
          کارت‌ها را بکش؛ ستون «انجام‌شده» کار را می‌بندد.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void saveColumns(defaultBoardColumns())}
            className="text-[10.5px] text-muted-foreground underline decoration-dotted underline-offset-2 transition-colors hover:text-foreground"
          >
            ستون‌های پیش‌فرض
          </button>
          <button
            type="button"
            onClick={() => setNewColumnOpen(true)}
            className="flex items-center gap-1 rounded-md border border-border/70 px-2 py-1 text-[11px] text-foreground transition-colors hover:bg-foreground/[0.05]"
          >
            <RiAddLine className="size-3.5" />
            ستون
          </button>
        </div>
      </div>

      <div className="flex items-stretch gap-2 overflow-x-auto pb-1 no-scrollbar">
        {columns.map((column) => {
          const list = grouped.get(column.id) ?? [];

          return (
            <div
              key={column.id}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setOverColumnId(column.id);
              }}
              onDragLeave={() =>
                setOverColumnId((current) => (current === column.id ? null : current))
              }
              onDrop={(event) => {
                event.preventDefault();
                setOverColumnId(null);
                const taskId =
                  event.dataTransfer.getData('application/x-task-id') ||
                  event.dataTransfer.getData('text/plain') ||
                  draggingId;
                setDraggingId(null);
                if (taskId) void moveTask(taskId, column);
              }}
              className={cn(
                'flex min-h-[180px] w-[220px] shrink-0 flex-col rounded-xl border border-border/40 bg-muted/20 p-2 transition-colors',
                overColumnId === column.id && 'border-primary/40 bg-primary/[0.06]'
              )}
            >
              <div className="mb-2 flex items-center gap-1 px-0.5">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold',
                    COLUMN_COLOR[column.color] ?? COLUMN_COLOR.gray
                  )}
                >
                  {column.is_done && <RiCheckLine className="size-3" />}
                  {renamingId === column.id ? (
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onBlur={() => void commitRename()}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void commitRename();
                        if (event.key === 'Escape') setRenamingId(null);
                      }}
                      className="w-20 bg-transparent text-[10.5px] font-semibold text-foreground outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onDoubleClick={() => {
                        setRenamingId(column.id);
                        setRenameDraft(column.title);
                      }}
                      title="دو بار کلیک برای تغییر نام"
                      className="max-w-[110px] truncate"
                    >
                      {column.title}
                    </button>
                  )}
                  <span className="font-normal opacity-70">{toPersianDigits(list.length)}</span>
                </span>

                <div className="ms-auto flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => void toggleDoneColumn(column)}
                    title={
                      column.is_done
                        ? 'این ستون دیگر کار را نمی‌بندد'
                        : 'این ستون کار را می‌بندد'
                    }
                    className={cn(
                      'flex size-5 items-center justify-center rounded transition-colors hover:bg-foreground/10',
                      column.is_done
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-muted-foreground/40'
                    )}
                  >
                    <RiCheckLine className="size-3" />
                  </button>
                  {columns.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void removeColumn(column)}
                      title="حذف ستون"
                      className="flex size-5 items-center justify-center rounded text-muted-foreground/40 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <RiCloseLine className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-1.5">
                {list.map((task) => {
                  const due = formatTaskDateDisplay(task.due_date, undefined, false, task.due_time);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', task.id);
                        event.dataTransfer.setData('application/x-task-id', task.id);
                        setDraggingId(task.id);
                      }}
                      onDragEnd={() => setDraggingId(null)}
                      onClick={() => onOpenTask(task)}
                      className={cn(
                        'group/card w-full cursor-grab rounded-lg border border-border/50 bg-card p-2 text-right shadow-xs transition-colors hover:border-border active:cursor-grabbing',
                        draggingId === task.id && 'opacity-50'
                      )}
                    >
                      <div className="flex items-start gap-1">
                        <RiDragMove2Line className="mt-0.5 size-3 shrink-0 text-muted-foreground/30" />
                        <p
                          className={cn(
                            'min-w-0 flex-1 break-words text-[12px] font-medium leading-5',
                            task.status === 'done'
                              ? 'text-muted-foreground line-through'
                              : 'text-foreground'
                          )}
                        >
                          {task.title}
                        </p>
                      </div>
                      {due && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-foreground/[0.05] px-1 py-0.5 text-[9.5px] text-muted-foreground">
                          <RiCalendarEventLine className="size-2.5" />
                          {due}
                        </span>
                      )}
                    </button>
                  );
                })}

                {addingTaskTo === column.id ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void addTask(column);
                    }}
                  >
                    <input
                      autoFocus
                      value={taskDraft}
                      onChange={(event) => setTaskDraft(event.target.value)}
                      onBlur={() => {
                        if (!taskDraft.trim()) setAddingTaskTo(null);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setAddingTaskTo(null);
                          setTaskDraft('');
                        }
                      }}
                      placeholder="عنوان کارت…"
                      className="w-full rounded-md border border-border/70 bg-background px-2 py-1.5 text-[11.5px] text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-foreground/30"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingTaskTo(column.id);
                      setTaskDraft('');
                    }}
                    className="flex w-full items-center gap-1 rounded-md px-1 py-1 text-[10.5px] text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
                  >
                    <RiAddLine className="size-3" />
                    کارت
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {newColumnOpen ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void addColumn();
            }}
            className="flex w-[200px] shrink-0 flex-col gap-1.5 rounded-xl border border-dashed border-border/60 p-2"
          >
            <input
              autoFocus
              value={columnDraft}
              onChange={(event) => setColumnDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setNewColumnOpen(false);
                  setColumnDraft('');
                }
              }}
              placeholder="نام ستون…"
              className="rounded-md border border-border/70 bg-background px-2 py-1.5 text-[11.5px] text-foreground outline-none focus:border-foreground/30"
            />
            <button
              type="submit"
              className="rounded-md bg-foreground px-2 py-1 text-[11px] font-medium text-background"
            >
              افزودن
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setNewColumnOpen(true)}
            className="flex min-h-[180px] w-[140px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border/50 text-[11px] text-muted-foreground transition-colors hover:border-border hover:bg-foreground/[0.03] hover:text-foreground"
          >
            <RiAddLine className="size-4" />
            ستون تازه
          </button>
        )}
      </div>
    </div>
  );
};
