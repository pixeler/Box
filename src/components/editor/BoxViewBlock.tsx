import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createReactBlockSpec } from '@blocknote/react';
import type { BlockNoteEditor } from '@blocknote/core';
import type { Box, Note, Task } from '@/types/models';
import { boxRepo, noteRepo, taskRepo } from '@/repositories';
import { collectDescendantBoxIds } from '@/lib/boxViews';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { keepKeyboardInTheNote, swallowTypingKeys } from './keyGuards';
import {
  RiAddLine,
  RiCheckboxBlankCircleLine,
  RiCheckboxCircleFill,
  RiFileTextLine,
  RiFolderLine,
  RiLayoutGridLine,
  RiListCheck2,
} from '@remixicon/react';

const EmbeddedBoxView: React.FC<{
  boxId: string;
  layout: string;
  blockId: string;
  editor: BlockNoteEditor<any, any, any>;
}> = ({ boxId, layout, blockId, editor }) => {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [quickTitle, setQuickTitle] = useState('');

  const load = useCallback(async () => {
    try {
      const [allBoxes, allTasks, allNotes] = await Promise.all([
        boxRepo.list(),
        taskRepo.list(),
        noteRepo.list(),
      ]);
      setBoxes(allBoxes);
      setTasks(allTasks);
      setNotes(allNotes);
    } catch {}
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener('box:data-changed', refresh);
    return () => window.removeEventListener('box:data-changed', refresh);
  }, [load]);

  const selectedBox = useMemo(
    () => (boxId ? boxes.find((b) => b.id === boxId) ?? null : null),
    [boxes, boxId]
  );

  const scopedIds = useMemo(() => {
    if (!selectedBox) return null;
    return collectDescendantBoxIds(selectedBox.id, boxes);
  }, [selectedBox, boxes]);

  const visibleTasks = useMemo(() => {
    if (!scopedIds) return tasks.filter((t) => t.status === 'open').slice(0, 8);
    return tasks.filter((t) => t.box_id && scopedIds.has(t.box_id));
  }, [tasks, scopedIds]);

  const visibleNotes = useMemo(() => {
    if (!scopedIds) return [];
    return notes.filter((n) => n.box_id && scopedIds.has(n.box_id)).slice(0, 6);
  }, [notes, scopedIds]);

  const updateProps = (patch: { boxId?: string; layout?: string }) => {
    try {
      editor.updateBlock(blockId, {
        props: {
          boxId: patch.boxId ?? boxId,
          layout: patch.layout ?? layout,
        },
      });
    } catch {}
  };

  const handleToggleTask = async (task: Task) => {
    const nextStatus = task.status === 'done' ? 'open' : 'done';
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
    await taskRepo.update(task.id, { status: nextStatus });
    window.dispatchEvent(new CustomEvent('box:data-changed'));
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setQuickTitle('');
    const created = await taskRepo.create({
      entry_id: null,
      box_id: selectedBox?.id ?? null,
      title,
      status: 'open',
      tag_ids: [],
    });
    setTasks((prev) => [created, ...prev]);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
  };

  const isCards = layout === 'cards';

  return (
    <div
      dir="rtl"
      contentEditable={false}
      onKeyDown={swallowTypingKeys}
      className="my-2 rounded-xl border border-border/70 bg-card/75 p-3 text-right select-none"
    >
      {/* Header bar */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
        <div className="flex items-center gap-2">
          <RiFolderLine className="size-4 text-muted-foreground" />
          <select
            value={boxId}
            onChange={(e) => updateProps({ boxId: e.target.value })}
            onMouseDown={(e) => e.stopPropagation()}
            className="rounded-md border border-border/60 bg-background/80 px-2 py-1 text-[12px] font-semibold text-foreground outline-none"
          >
            <option value="">همه کارهای باز</option>
            {boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
          <span className="rounded-full bg-secondary/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
            {toPersianDigits(visibleTasks.length + visibleNotes.length)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateProps({ layout: 'list' })}
            className={cn(
              'flex size-6 items-center justify-center rounded-md text-muted-foreground cursor-pointer',
              !isCards && 'bg-secondary text-foreground'
            )}
            title="نمای لیست"
          >
            <RiListCheck2 className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateProps({ layout: 'cards' })}
            className={cn(
              'flex size-6 items-center justify-center rounded-md text-muted-foreground cursor-pointer',
              isCards && 'bg-secondary text-foreground'
            )}
            title="نمای کارت"
          >
            <RiLayoutGridLine className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Live items */}
      <div
        className={cn(
          isCards ? 'grid grid-cols-1 gap-1.5 sm:grid-cols-2' : 'space-y-1'
        )}
      >
        {visibleTasks.map((task) => {
          const done = task.status === 'done';
          const subTotal = task.subtasks?.length ?? 0;
          const subDone = task.subtasks?.filter((s) => s.done).length ?? 0;
          return (
            <div
              key={task.id}
              className="flex items-center gap-2 rounded-lg border border-border/50 bg-background/60 px-2.5 py-1.5 text-[12px]"
            >
              <button
                type="button"
                onClick={() => void handleToggleTask(task)}
                className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {done ? (
                  <RiCheckboxCircleFill className="size-4 text-emerald-500" />
                ) : (
                  <RiCheckboxBlankCircleLine className="size-4" />
                )}
              </button>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate font-medium',
                  done ? 'line-through text-muted-foreground' : 'text-foreground'
                )}
              >
                {task.title}
              </span>
              {subTotal > 0 && (
                <span className="rounded bg-secondary/70 px-1 py-0.5 text-[9.5px] tabular-nums text-muted-foreground">
                  {toPersianDigits(subDone)}/{toPersianDigits(subTotal)}
                </span>
              )}
              {task.due_date && (
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {toPersianDigits(task.due_date)}
                </span>
              )}
            </div>
          );
        })}

        {visibleNotes.map((note) => (
          <div
            key={note.id}
            className="flex items-center gap-2 rounded-lg border border-border/50 bg-background/40 px-2.5 py-1.5 text-[12px] text-muted-foreground"
          >
            <RiFileTextLine className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate font-medium text-foreground">
              {note.icon ? `${note.icon} ` : ''}
              {note.title || 'یادداشت بدون عنوان'}
            </span>
          </div>
        ))}
      </div>

      {/* Inline quick-add task inside the live view block */}
      <form
        onSubmit={(e) => void handleAddTask(e)}
        onMouseDown={keepKeyboardInTheNote}
        onKeyDown={swallowTypingKeys}
        className="mt-2 flex items-center gap-1.5"
      >
        <RiAddLine className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="افزودن کار زنده در این ویو..."
          className="h-7 flex-1 bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted-foreground/70"
        />
        {quickTitle.trim() && (
          <button
            type="submit"
            className="rounded-md bg-foreground px-2 py-0.5 text-[11px] font-medium text-background cursor-pointer"
          >
            افزودن
          </button>
        )}
      </form>
    </div>
  );
};

export const BoxViewBlock = createReactBlockSpec(
  {
    type: 'boxView',
    propSchema: {
      boxId: { default: '' },
      layout: { default: 'list' },
    },
    content: 'none',
  },
  {
    render: (props) => (
      <EmbeddedBoxView
        boxId={props.block.props.boxId}
        layout={props.block.props.layout}
        blockId={props.block.id}
        editor={props.editor}
      />
    ),
  }
);
