import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Box, Note, Tag, Task } from '@/types/models';
import { boxRepo, noteRepo, tagRepo, taskRepo } from '@/repositories';
import { syncManager } from '@/lib/sync';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { addJalaliDays, extractDateOnly, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { TaskComposer } from './TaskComposer';
import { TaskEditModal } from '@/components/task/LazyTaskEditModal';
import { useNotebook } from '@/components/notebook/NotebookContext';
import { useSidePanelOptional } from '@/components/shell/SidePanelContext';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  RiArchiveLine,
  RiCheckLine,
  RiCloudyLine,
  RiDeleteBinLine,
  RiFileTextLine,
  RiFolderLine,
  RiInboxLine,
  RiSunLine,
} from '@remixicon/react';

interface InboxViewProps {
  onChanged?: () => void | Promise<void>;
  dataVersion?: number;
}

/**
 * Woday 1.6.3-inspired dedicated `#/inbox` triage page:
 * Holds tasks and notes that don't have a date or folder yet, with 1-click
 * hover actions to schedule (Today / Tomorrow), move to a Box, archive, or delete.
 */
export const InboxView: React.FC<InboxViewProps> = ({ onChanged, dataVersion }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tagsMap, setTagsMap] = useState<Record<string, Tag>>({});
  const [modalTask, setModalTask] = useState<Task | null>(null);
  const { openNote } = useNotebook();
  const sidePanel = useSidePanelOptional();

  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);

  const load = useCallback(async () => {
    try {
      const [allTasks, allNotes, allBoxes, allTags] = await Promise.all([
        taskRepo.list(),
        noteRepo.list(),
        boxRepo.list(),
        tagRepo.listAll(),
      ]);
      const map: Record<string, Tag> = {};
      allTags.forEach((t) => {
        map[t.id] = t;
      });
      setTasks(allTasks);
      setNotes(allNotes);
      setBoxes(allBoxes);
      setTagsMap(map);
    } catch (error) {
      console.error('Failed to load InboxView:', error);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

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

  const unsortedTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.status === 'open' && !extractDateOnly(t.due_date) && !t.box_id
      ),
    [tasks]
  );

  const unsortedNotes = useMemo(
    () => notes.filter((n) => n.type !== 'link' && !n.box_id && !n.date_key),
    [notes]
  );

  const totalCount = unsortedTasks.length + unsortedNotes.length;

  const scheduleTask = async (task: Task, dateKey: string, label: string) => {
    await taskRepo.migrate(task.id, dateKey);
    await notify();
    toast.show(`به ${label} منتقل شد`);
  };

  const moveTaskToBox = async (task: Task, box: Box) => {
    await taskRepo.update(task.id, { box_id: box.id });
    await notify();
    toast.show(`به باکس «${box.title}» منتقل شد`);
  };

  const archiveTask = async (task: Task) => {
    await taskRepo.update(task.id, { archived: true, archived_at: new Date().toISOString() });
    await notify();
    toast.show('کار بایگانی شد');
  };

  const deleteTask = async (task: Task) => {
    await taskRepo.softDelete(task.id);
    await notify();
    toast.show('کار حذف شد');
  };

  const toggleTaskDone = async (task: Task) => {
    await taskRepo.toggleDone(task.id, todayKey);
    await notify();
    toast.show('کار انجام شد');
  };

  const moveNoteToBox = async (note: Note, box: Box) => {
    await noteRepo.update(note.id, { box_id: box.id });
    await notify();
    toast.show(`یادداشت به باکس «${box.title}» منتقل شد`);
  };

  const archiveNote = async (note: Note) => {
    await noteRepo.update(note.id, { archived: true, archived_at: new Date().toISOString() });
    await notify();
    toast.show('یادداشت بایگانی شد');
  };

  const deleteNote = async (note: Note) => {
    await noteRepo.softDelete(note.id);
    await notify();
    toast.show('یادداشت حذف شد');
  };

  return (
    <div dir="rtl" className="flex h-full min-h-0 w-full flex-1 flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col px-4 pb-24 pt-5 sm:px-6">
        <header className="mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-darvish text-[28px] font-bold leading-9 text-foreground">
                صندوق ورودی
              </h1>
              {totalCount > 0 && (
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-muted-foreground">
                  {toPersianDigits(totalCount)}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              کارها و یادداشت‌های بدون تاریخ و بدون باکس اینجا جمع می‌شوند تا با یک کلیک مرتبشان کنی.
            </p>
          </div>
        </header>

        {/* Quick capture directly into Inbox */}
        <div className="mb-5">
          <TaskComposer
            variant="bar"
            defaultDateKey={null}
            modes={['task', 'note']}
            placeholder="کار یا یادداشت جدید برای صندوق ورودی… (Shift+Enter برای ثبت چندتایی)"
            onCreated={notify}
          />
        </div>

        {totalCount === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary/70 text-muted-foreground">
              <RiInboxLine className="size-6" />
            </div>
            <p className="mt-3 text-[14px] font-semibold text-foreground">صندوق ورودی خالی است</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              همه کارها و یادداشت‌هایت مرتب و دسته‌بندی شده‌اند.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Unsorted Tasks */}
            {unsortedTasks.length > 0 && (
              <section className="space-y-2">
                <h2 className="px-1 text-[11.5px] font-semibold text-muted-foreground">
                  کارهای دسته‌بندی‌نشده ({toPersianDigits(unsortedTasks.length)})
                </h2>
                <div className="space-y-1.5">
                  {unsortedTasks.map((task) => (
                    <div
                      key={task.id}
                      onClick={() => {
                        if (!sidePanel?.openTaskTab(task)) {
                          setModalTask(task);
                        }
                      }}
                      className="group flex items-center gap-3 rounded-2xl border border-border/55 bg-card px-3.5 py-3 transition-colors hover:border-border hover:bg-secondary/30 cursor-pointer"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleTaskDone(task);
                        }}
                        aria-label="انجام کار"
                        className={cn(
                          'flex size-4.5 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer',
                          task.priority === 3
                            ? 'border-destructive'
                            : task.priority === 2
                            ? 'border-amber-500'
                            : task.priority === 1
                            ? 'border-blue-500'
                            : 'border-muted-foreground/45 hover:border-foreground'
                        )}
                      >
                        <RiCheckLine className="size-3 opacity-0 transition-opacity hover:opacity-50" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium text-foreground">
                          {task.title}
                        </div>
                        {task.tag_ids?.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {task.tag_ids.map((id) => {
                              const tag = tagsMap[id];
                              if (!tag) return null;
                              return (
                                <span
                                  key={id}
                                  className="rounded-md bg-secondary/75 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                                >
                                  #{tag.name}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* 1-click quick triage controls on hover */}
                      <div
                        className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="برنامه‌ریزی برای امروز"
                          onClick={() => void scheduleTask(task, todayKey, 'امروز')}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-secondary/70 px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                        >
                          <RiSunLine className="size-3.5 text-amber-500" />
                          <span className="hidden sm:inline">امروز</span>
                        </button>

                        <button
                          type="button"
                          title="برنامه‌ریزی برای فردا"
                          onClick={() => void scheduleTask(task, tomorrowKey, 'فردا')}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-secondary/70 px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                        >
                          <RiCloudyLine className="size-3.5 text-sky-500" />
                          <span className="hidden sm:inline">فردا</span>
                        </button>

                        {boxes.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                title="انتقال به باکس"
                                aria-label="انتقال به باکس"
                                className="flex size-7 items-center justify-center rounded-lg bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                              >
                                <RiFolderLine className="size-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" sideOffset={6} className="max-h-60 w-44 overflow-y-auto" dir="rtl">
                              <DropdownMenuLabel className="text-[10.5px] text-muted-foreground">
                                انتقال به باکس
                              </DropdownMenuLabel>
                              {boxes.map((b) => (
                                <DropdownMenuItem key={b.id} onSelect={() => void moveTaskToBox(task, b)}>
                                  <RiFolderLine className="size-3.5 text-muted-foreground" />
                                  <span className="truncate">{b.title}</span>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}

                        <button
                          type="button"
                          title="بایگانی"
                          aria-label="بایگانی"
                          onClick={() => void archiveTask(task)}
                          className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                        >
                          <RiArchiveLine className="size-3.5" />
                        </button>

                        <button
                          type="button"
                          title="حذف"
                          aria-label="حذف"
                          onClick={() => void deleteTask(task)}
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

            {/* Unsorted Notes */}
            {unsortedNotes.length > 0 && (
              <section className="space-y-2">
                <h2 className="px-1 text-[11.5px] font-semibold text-muted-foreground">
                  یادداشت‌های بدون باکس ({toPersianDigits(unsortedNotes.length)})
                </h2>
                <div className="space-y-1.5">
                  {unsortedNotes.map((note) => (
                    <div
                      key={note.id}
                      onClick={() => openNote(note, 'peek')}
                      className="group flex items-center gap-3 rounded-2xl border border-border/55 bg-card px-3.5 py-3 transition-colors hover:border-border hover:bg-secondary/30 cursor-pointer"
                    >
                      <RiFileTextLine className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-foreground">
                        {note.title?.trim() || 'یادداشت بدون عنوان'}
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {boxes.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                title="انتقال به باکس"
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-secondary/70 px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                              >
                                <RiFolderLine className="size-3.5" />
                                <span>باکس</span>
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" sideOffset={6} className="max-h-60 w-44 overflow-y-auto" dir="rtl">
                              <DropdownMenuLabel className="text-[10.5px] text-muted-foreground">
                                انتقال به باکس
                              </DropdownMenuLabel>
                              {boxes.map((b) => (
                                <DropdownMenuItem key={b.id} onSelect={() => void moveNoteToBox(note, b)}>
                                  <RiFolderLine className="size-3.5 text-muted-foreground" />
                                  <span className="truncate">{b.title}</span>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}

                        <button
                          type="button"
                          title="بایگانی"
                          aria-label="بایگانی"
                          onClick={() => void archiveNote(note)}
                          className="flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                        >
                          <RiArchiveLine className="size-3.5" />
                        </button>

                        <button
                          type="button"
                          title="حذف"
                          aria-label="حذف"
                          onClick={() => void deleteNote(note)}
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

      {modalTask && (
        <TaskEditModal
          task={modalTask}
          isOpen={Boolean(modalTask)}
          onClose={() => setModalTask(null)}
          onSaved={() => void notify()}
        />
      )}
    </div>
  );
};
