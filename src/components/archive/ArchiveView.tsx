import React, { useCallback, useEffect, useState } from 'react';
import type { Note, Task } from '@/types/models';
import { boxRepo, noteRepo, taskRepo } from '@/repositories';
import { syncManager } from '@/lib/sync';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { pruneOrphanTags } from '@/lib/tagLifecycle';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  RiArchiveLine,
  RiArrowGoBackLine,
  RiCheckboxCircleLine,
  RiDeleteBinLine,
  RiFileTextLine,
  RiSparkling2Line,
} from '@remixicon/react';

type ArchiveFilter = 'all' | 'tasks' | 'notes';

interface ArchiveViewProps {
  onChanged?: () => void | Promise<void>;
}

/**
 * Woday 1.6.3-inspired `#/archive` page:
 * Lists archived tasks and notes with 1-click Restore or Permanent Delete,
 * plus a one-click Workspace Clean Up action (removes empty boxes & unused tags).
 */
export const ArchiveView: React.FC<ArchiveViewProps> = ({ onChanged }) => {
  const [filter, setFilter] = useState<ArchiveFilter>('all');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [cleaning, setCleaning] = useState(false);

  const load = useCallback(async () => {
    try {
      const [archivedTasks, archivedNotes] = await Promise.all([
        taskRepo.list({ onlyArchived: true }),
        noteRepo.list({ onlyArchived: true }),
      ]);
      setTasks(archivedTasks);
      setNotes(archivedNotes);
    } catch (error) {
      console.error('Failed to load ArchiveView:', error);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener('task-updated', refresh);
    const unsub = syncManager.onDataChange(refresh);
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('task-updated', refresh);
      unsub();
    };
  }, [load]);

  const notify = async () => {
    await load();
    window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
    await onChanged?.();
  };

  const restoreTask = async (task: Task) => {
    await taskRepo.update(task.id, { archived: false, archived_at: undefined });
    await notify();
    toast.show('کار از بایگانی بازیابی شد');
  };

  const deleteTask = async (task: Task) => {
    await taskRepo.softDelete(task.id);
    await notify();
    toast.show('کار برای همیشه حذف شد');
  };

  const restoreNote = async (note: Note) => {
    await noteRepo.update(note.id, { archived: false, archived_at: undefined });
    await notify();
    toast.show('یادداشت از بایگانی بازیابی شد');
  };

  const deleteNote = async (note: Note) => {
    await noteRepo.softDelete(note.id);
    await notify();
    toast.show('یادداشت برای همیشه حذف شد');
  };

  const handleWorkspaceCleanUp = async () => {
    setCleaning(true);
    try {
      const [allBoxes, allTasks, allNotes] = await Promise.all([
        boxRepo.list(),
        taskRepo.list({ includeArchived: true }),
        noteRepo.list({ includeArchived: true }),
      ]);
      const usedBoxIds = new Set<string>();
      allTasks.forEach((t) => {
        if (t.box_id) usedBoxIds.add(t.box_id);
      });
      allNotes.forEach((n) => {
        if (n.box_id) usedBoxIds.add(n.box_id);
      });
      allBoxes.forEach((b) => {
        if (b.parent_id) usedBoxIds.add(b.parent_id);
      });

      const emptyBoxes = allBoxes.filter((b) => !usedBoxIds.has(b.id));
      for (const box of emptyBoxes) {
        await boxRepo.delete(box.id);
      }
      await pruneOrphanTags();
      await notify();
      toast.show(
        emptyBoxes.length > 0
          ? `پاکسازی انجام شد (${toPersianDigits(emptyBoxes.length)} باکس خالی و برچسب‌های بلااستفاده حذف شدند)`
          : 'پاکسازی انجام شد؛ فضای کاری تمیز است'
      );
    } finally {
      setCleaning(false);
    }
  };

  const showTasks = filter === 'all' || filter === 'tasks';
  const showNotes = filter === 'all' || filter === 'notes';
  const visibleCount = (showTasks ? tasks.length : 0) + (showNotes ? notes.length : 0);

  return (
    <div dir="rtl" className="flex h-full min-h-0 w-full flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col px-4 pb-24 pt-5 sm:px-6">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-darvish text-[28px] font-bold leading-9 text-foreground">
              بایگانی
            </h1>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              کارها و یادداشت‌های بایگانی‌شده اینجا نگه داشته می‌شوند و هر زمان بخواهی قابل بازیابی هستند.
            </p>
          </div>

          <button
            type="button"
            disabled={cleaning}
            onClick={() => void handleWorkspaceCleanUp()}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/70 bg-secondary/50 px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50 cursor-pointer"
          >
            <RiSparkling2Line className="size-3.5 text-primary" />
            <span>{cleaning ? 'در حال پاکسازی…' : 'پاکسازی فضای کاری'}</span>
          </button>
        </header>

        {/* Filter pills */}
        <div className="mb-5 flex items-center gap-1.5">
          {(
            [
              { id: 'all' as const, label: `همه (${toPersianDigits(tasks.length + notes.length)})` },
              { id: 'tasks' as const, label: `کارها (${toPersianDigits(tasks.length)})` },
              { id: 'notes' as const, label: `یادداشت‌ها (${toPersianDigits(notes.length)})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                'rounded-full px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer',
                filter === item.id
                  ? 'bg-foreground text-background'
                  : 'bg-secondary/70 text-muted-foreground hover:text-foreground'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {visibleCount === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary/70 text-muted-foreground">
              <RiArchiveLine className="size-6" />
            </div>
            <p className="mt-3 text-[14px] font-semibold text-foreground">بایگانی خالی است</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              هر کار یا یادداشتی را بایگانی کنی در این بخش نمایش داده می‌شود.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {showTasks && tasks.length > 0 && (
              <section className="space-y-2">
                <h2 className="px-1 text-[11.5px] font-semibold text-muted-foreground">
                  کارهای بایگانی‌شده
                </h2>
                <div className="space-y-1.5">
                  {tasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center gap-3 rounded-2xl border border-border/55 bg-card/75 px-3.5 py-3"
                    >
                      <RiCheckboxCircleLine className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-foreground/85">
                        {task.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void restoreTask(task)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-secondary/70 px-2.5 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
                        >
                          <RiArrowGoBackLine className="size-3.5" />
                          <span>بازیابی</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteTask(task)}
                          aria-label="حذف دائمی"
                          title="حذف دائمی"
                          className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                        >
                          <RiDeleteBinLine className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {showNotes && notes.length > 0 && (
              <section className="space-y-2">
                <h2 className="px-1 text-[11.5px] font-semibold text-muted-foreground">
                  یادداشت‌های بایگانی‌شده
                </h2>
                <div className="space-y-1.5">
                  {notes.map((note) => (
                    <div
                      key={note.id}
                      className="flex items-center gap-3 rounded-2xl border border-border/55 bg-card/75 px-3.5 py-3"
                    >
                      <RiFileTextLine className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-foreground/85">
                        {note.title?.trim() || 'یادداشت بدون عنوان'}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void restoreNote(note)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-secondary/70 px-2.5 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
                        >
                          <RiArrowGoBackLine className="size-3.5" />
                          <span>بازیابی</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteNote(note)}
                          aria-label="حذف دائمی"
                          title="حذف دائمی"
                          className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                        >
                          <RiDeleteBinLine className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
