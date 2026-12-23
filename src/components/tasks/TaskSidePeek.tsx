import React, { useEffect, useState } from 'react';
import type { Box, Note, Subtask, Tag, Task } from '@/types/models';
import { boxRepo, noteRepo, tagRepo, taskRepo } from '@/repositories';
import { EntityPropertiesStrip } from '@/components/shared/EntityPropertiesStrip';
import { DeleteConfirmSheet } from '@/components/common/DeleteConfirmSheet';
import { extractDateOnly, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  RiAddLine,
  RiCheckboxBlankCircleLine,
  RiCheckboxCircleFill,
  RiCloseLine,
  RiDeleteBinLine,
  RiFileTextLine,
  RiPushpin2Fill,
  RiPushpin2Line,
} from '@remixicon/react';

export interface TaskSidePeekProps {
  task: Task;
  onClose: () => void;
  onUpdated: (task: Task) => void;
  onDeleted: (taskId: string) => void;
  onOpenNote?: (note: Note) => void;
}

/**
 * Woday-style left Side-Peek detail panel for a Task:
 * Title, Unified `+` Properties Strip, Description, Nested Subtasks with live `done/total` badge,
 * and Source Note link when created inline inside a Note.
 *
 * A task with an empty id is a draft: nothing is written until the first real
 * edit, so opening «کار جدید» and closing it again leaves no orphan behind.
 */
export const TaskSidePeek: React.FC<TaskSidePeekProps> = ({
  task,
  onClose,
  onUpdated,
  onDeleted,
  onOpenNote,
}) => {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? '');
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks ?? []);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [sourceNote, setSourceNote] = useState<Note | null>(null);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description ?? '');
    setSubtasks(task.subtasks ?? []);
  }, [task.id, task.title, task.description, task.subtasks]);

  useEffect(() => {
    Promise.all([boxRepo.list(), tagRepo.listAll(), noteRepo.list()])
      .then(([b, t, n]) => {
        setBoxes(b);
        setTags(t);
        setNotes(n);
        if (task.source_note_id) {
          setSourceNote(n.find((item) => item.id === task.source_note_id) ?? null);
        } else {
          setSourceNote(null);
        }
      })
      .catch(() => {});
  }, [task.source_note_id]);

  const commitPatch = async (patch: Partial<Task>) => {
    if (!task.id) {
      // Draft: the first real edit is the submit that creates the task.
      const draftTitle = (patch.title ?? title).trim();
      if (!draftTitle) return;
      const created = await taskRepo.create({
        entry_id: null,
        box_id: task.box_id ?? null,
        title: draftTitle,
        description: patch.description ?? (description.trim() || undefined),
        status: 'open',
        time_of_day: task.time_of_day || 'anytime',
        due_date: patch.due_date ?? task.due_date,
        due_time: patch.due_time ?? task.due_time,
        duration_minutes: patch.duration_minutes ?? task.duration_minutes,
        priority: patch.priority ?? task.priority,
        tag_ids: patch.tag_ids ?? task.tag_ids ?? [],
        subtasks: patch.subtasks ?? task.subtasks ?? [],
        recurrence_rule: patch.recurrence_rule ?? task.recurrence_rule,
        recurrence_start_date: patch.recurrence_start_date ?? task.recurrence_start_date,
        recurrence_end_date: patch.recurrence_end_date ?? task.recurrence_end_date,
        reminder: patch.reminder ?? task.reminder,
        location: patch.location ?? task.location,
        linked_note_ids: patch.linked_note_ids ?? task.linked_note_ids ?? [],
        pinned: patch.pinned ?? task.pinned,
      });
      onUpdated(created);
      window.dispatchEvent(new CustomEvent('box:data-changed'));
      return;
    }
    const next: Task = { ...task, ...patch, updated_at: new Date().toISOString() };
    onUpdated(next);
    await taskRepo.update(task.id, patch);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
  };

  const handleToggleDone = async () => {
    if (!task.id) return;
    const updated = await taskRepo.toggleDone(
      task.id,
      task.due_date ? extractDateOnly(task.due_date) : getTodayJalaliKey()
    );
    onUpdated({ ...task, ...updated });
    window.dispatchEvent(new CustomEvent('box:data-changed'));
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newSubtaskTitle.trim();
    if (!text) return;
    const next: Subtask[] = [
      ...subtasks,
      { id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: text, done: false },
    ];
    setSubtasks(next);
    setNewSubtaskTitle('');
    void commitPatch({ subtasks: next });
  };

  const handleToggleSubtask = (id: string) => {
    const next = subtasks.map((s) => (s.id === id ? { ...s, done: !s.done } : s));
    setSubtasks(next);
    void commitPatch({ subtasks: next });
  };

  const handleDeleteSubtask = (id: string) => {
    const next = subtasks.filter((s) => s.id !== id);
    setSubtasks(next);
    void commitPatch({ subtasks: next });
  };

  const handleDeleteTask = async () => {
    if (!task.id) {
      onClose();
      return;
    }
    await taskRepo.softDelete(task.id);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    toast.show('کار حذف شد');
    onDeleted(task.id);
  };

  const doneCount = subtasks.filter((s) => s.done).length;
  const isDone = task.status === 'done';

  return (
    <aside
      dir="rtl"
      aria-label="جزئیات کار"
      className="flex h-full w-full flex-col bg-background text-foreground"
    >
      {/* Top action bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border/65 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void commitPatch({ pinned: !task.pinned })}
            title={task.pinned ? 'برداشتن پین' : 'پین کردن'}
            className={cn(
              'flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer',
              task.pinned && 'text-amber-500'
            )}
          >
            {task.pinned ? <RiPushpin2Fill className="size-4" /> : <RiPushpin2Line className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            title="حذف کار"
            className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
          >
            <RiDeleteBinLine className="size-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="بستن پنل"
          className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <RiCloseLine className="size-4.5" />
        </button>
      </header>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
        {/* Source note pill if created inline inside a note */}
        {sourceNote && (
          <button
            type="button"
            onClick={() => onOpenNote?.(sourceNote)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/65 bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <RiFileTextLine className="size-3.5" />
            <span>از یادداشت: {sourceNote.title || 'بدون عنوان'}</span>
          </button>
        )}

        {/* Checkbox + Title */}
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={handleToggleDone}
            className="mt-1 shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {isDone ? (
              <RiCheckboxCircleFill className="size-5 text-emerald-500" />
            ) : (
              <RiCheckboxBlankCircleLine className="size-5" />
            )}
          </button>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              const trimmed = title.trim();
              if (trimmed && trimmed !== task.title) void commitPatch({ title: trimmed });
            }}
            className={cn(
              'min-w-0 flex-1 bg-transparent text-[17px] font-bold leading-snug outline-none',
              isDone && 'line-through text-muted-foreground'
            )}
            placeholder="عنوان کار..."
          />
        </div>

        {/* Unified `+` Properties Strip */}
        <EntityPropertiesStrip
          entityType="task"
          value={{
            dueDate: task.due_date,
            dueTime: task.due_time,
            durationMinutes: task.duration_minutes,
            priority: task.priority,
            reminder: task.reminder,
            boxId: task.box_id,
            tagIds: task.tag_ids,
            location: task.location,
            linkedNoteId: task.linked_note_ids?.[0] ?? null,
          }}
          boxes={boxes}
          tags={tags}
          notes={notes}
          onChange={(patch) => {
            const update: Partial<Task> = {};
            if ('dueDate' in patch) update.due_date = patch.dueDate;
            if ('dueTime' in patch) update.due_time = patch.dueTime;
            if ('durationMinutes' in patch) update.duration_minutes = patch.durationMinutes;
            if ('priority' in patch) update.priority = patch.priority;
            if ('reminder' in patch) update.reminder = patch.reminder;
            if ('boxId' in patch) update.box_id = patch.boxId;
            if ('tagIds' in patch) update.tag_ids = patch.tagIds ?? [];
            if ('location' in patch) update.location = patch.location;
            if ('linkedNoteId' in patch) {
              update.linked_note_ids = patch.linkedNoteId ? [patch.linkedNoteId] : [];
            }
            void commitPatch(update);
          }}
        />

        {/* Description */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-muted-foreground">توضیحات</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => {
              if (description !== (task.description ?? '')) {
                void commitPatch({ description });
              }
            }}
            rows={4}
            placeholder="یادداشت یا جزئیات بیشتر درباره این کار..."
            className="w-full resize-none rounded-xl border border-border/65 bg-card/60 p-3 text-[12.5px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/65 focus:border-ring/70"
          />
        </div>

        {/* Nested Subtasks with progress pill */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-muted-foreground">زیرکارها</span>
            {subtasks.length > 0 && (
              <span className="rounded-full bg-secondary/75 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-foreground">
                {toPersianDigits(doneCount)} / {toPersianDigits(subtasks.length)}
              </span>
            )}
          </div>

          <div className="space-y-1">
            {subtasks.map((sub) => (
              <div
                key={sub.id}
                className="group flex items-center gap-2 rounded-lg border border-border/50 bg-card/55 px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => handleToggleSubtask(sub.id)}
                  className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {sub.done ? (
                    <RiCheckboxCircleFill className="size-4 text-emerald-500" />
                  ) : (
                    <RiCheckboxBlankCircleLine className="size-4" />
                  )}
                </button>
                <span
                  className={cn(
                    'min-w-0 flex-1 text-[12.5px]',
                    sub.done ? 'line-through text-muted-foreground' : 'text-foreground'
                  )}
                >
                  {sub.title}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteSubtask(sub.id)}
                  className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive cursor-pointer"
                >
                  <RiCloseLine className="size-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSubtask} className="flex items-center gap-1.5">
            <RiAddLine className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              placeholder="افزودن زیرکار جدید..."
              className="h-8 flex-1 rounded-lg border border-border/55 bg-transparent px-2 text-[12px] text-foreground outline-none placeholder:text-muted-foreground/65 focus:border-ring/70"
            />
          </form>
        </div>
      </div>

      <DeleteConfirmSheet
        isOpen={deleteConfirmOpen}
        title="حذف کار"
        itemTitle={task.title || 'کار بدون عنوان'}
        description="آیا از حذف این کار اطمینان داری؟ این عملیات قابل بازگشت نیست."
        confirmLabel="حذف کار"
        onConfirm={handleDeleteTask}
        onClose={() => setDeleteConfirmOpen(false)}
      />
    </aside>
  );
};
