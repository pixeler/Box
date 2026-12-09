import React, { useEffect, useMemo, useState } from 'react';
import type { Box, Tag } from '@/types/models';
import { boxRepo, eventRepo, noteRepo, tagRepo, taskRepo } from '@/repositories';
import { parseQuickTaskInput } from '@/lib/quickTaskParser';
import { addJalaliDays, getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { TreePicker } from '@/components/shared/TreePicker';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  RiAddLine,
  RiCalendarEventLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiFileTextLine,
  RiFlagLine,
  RiFolderLine,
  RiNodeTree,
} from '@remixicon/react';

export type ComposerMode = 'task' | 'event' | 'note';

export interface QuickTaskComposerProps {
  defaultDueDate?: string;
  defaultBoxId?: string | null;
  allowModeSwitch?: boolean;
  placeholder?: string;
  onCreated?: () => void;
  className?: string;
}

/**
 * Dual-path quick-add bar inspired by Woday (`v4`, `v8`):
 * - Supports inline Persian/English shortcuts (`امروز`, `فردا`, `#برچسب`, `!!`, `~۳۰د`)
 * - Also offers clickable chips & a hierarchical TreePicker for Persian keyboard comfort
 * - Optional unified Inbox switch between Task / Event / Note
 */
export const QuickTaskComposer: React.FC<QuickTaskComposerProps> = ({
  defaultDueDate,
  defaultBoxId = null,
  allowModeSwitch = true,
  placeholder,
  onCreated,
  className,
}) => {
  const [mode, setMode] = useState<ComposerMode>('task');
  const [input, setInput] = useState('');
  const [dueDate, setDueDate] = useState<string | undefined>(defaultDueDate);
  const [dueTime, setDueTime] = useState<string>('');
  const [priority, setPriority] = useState<1 | 2 | 3 | undefined>(undefined);
  const [boxId, setBoxId] = useState<string | null>(defaultBoxId);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    setDueDate(defaultDueDate);
  }, [defaultDueDate]);

  useEffect(() => {
    setBoxId(defaultBoxId);
  }, [defaultBoxId]);

  useEffect(() => {
    Promise.all([boxRepo.list(), tagRepo.listAll()])
      .then(([b, t]) => {
        setBoxes(b);
        setTags(t);
      })
      .catch(() => {});
  }, []);

  const parsed = useMemo(() => parseQuickTaskInput(input), [input]);
  const effectiveDueDate = parsed.dueDate ?? dueDate;
  const effectivePriority = parsed.priority ?? priority;
  const today = getTodayJalaliKey();
  const tomorrow = addJalaliDays(today, 1);

  const selectedBox = boxes.find((b) => b.id === boxId) ?? null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = parsed.cleanTitle || input.trim();
    if (!title) return;

    // Resolve inline #tag names to tag IDs (creating missing tags cleanly)
    const resolvedTagIds = [...tagIds];
    for (const tagName of parsed.tagNames) {
      const existing = tags.find(
        (t) => t.name.toLocaleLowerCase('fa') === tagName.toLocaleLowerCase('fa')
      );
      if (existing) {
        if (!resolvedTagIds.includes(existing.id)) resolvedTagIds.push(existing.id);
      } else {
        try {
          const createdTag = await tagRepo.create({ name: tagName, source: 'inline' });
          setTags((prev) => [...prev, createdTag]);
          resolvedTagIds.push(createdTag.id);
        } catch {}
      }
    }

    if (mode === 'task') {
      await taskRepo.create({
        entry_id: null,
        box_id: boxId,
        title,
        status: 'open',
        due_date: effectiveDueDate,
        due_time: dueTime.trim() || undefined,
        duration_minutes: parsed.durationMinutes,
        priority: effectivePriority,
        tag_ids: resolvedTagIds,
      });
      toast.show('کار اضافه شد');
    } else if (mode === 'event') {
      const startAt = `${effectiveDueDate ?? today}${dueTime ? ` ${dueTime}` : ' 09:00'}`;
      await eventRepo.create({
        entry_id: null,
        box_id: boxId,
        title,
        start_at: startAt,
        tag_ids: resolvedTagIds,
      });
      toast.show('رویداد ثبت شد');
    } else {
      await noteRepo.create({
        entry_id: null,
        box_id: boxId,
        type: 'note',
        title,
        body: '',
        date_key: effectiveDueDate,
        tag_ids: resolvedTagIds,
      });
      toast.show('یادداشت ساخته شد');
    }

    setInput('');
    setDueTime('');
    setPriority(undefined);
    setTagIds([]);
    window.dispatchEvent(new CustomEvent('box:data-changed'));
    onCreated?.();
  };

  const modePlaceholder =
    placeholder ??
    (mode === 'task'
      ? 'کار جدید... (امروز، فردا، #برچسب، !!، ~۳۰د)'
      : mode === 'event'
      ? 'رویداد جدید...'
      : 'عنوان یادداشت سریع...');

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      onFocus={() => setFocused(true)}
      className={cn(
        'rounded-xl border border-border/70 bg-card/80 p-2.5 transition-colors focus-within:border-ring/70',
        className
      )}
    >
      <div className="flex items-center gap-2">
        <RiAddLine className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={modePlaceholder}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground/70"
        />
        {input.trim() && (
          <button
            type="submit"
            className="rounded-lg bg-foreground px-3 py-1 text-[11.5px] font-medium text-background hover:opacity-90 cursor-pointer"
          >
            ثبت
          </button>
        )}
      </div>

      {/* Mode switcher + Persian-friendly chips + TreePicker */}
      {(focused || input.trim().length > 0) && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
          <div className="flex flex-wrap items-center gap-1">
            {/* Quick Date chips */}
            <button
              type="button"
              onClick={() => setDueDate(effectiveDueDate === today ? undefined : today)}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                effectiveDueDate === today
                  ? 'bg-secondary font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
              )}
            >
              <RiCalendarLine className="size-3" />
              <span>امروز</span>
            </button>
            <button
              type="button"
              onClick={() => setDueDate(effectiveDueDate === tomorrow ? undefined : tomorrow)}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                effectiveDueDate === tomorrow
                  ? 'bg-secondary font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
              )}
            >
              <span>فردا</span>
            </button>

            {/* Quick Priority cycle */}
            {mode === 'task' && (
              <button
                type="button"
                onClick={() =>
                  setPriority((p) => (p === undefined ? 1 : p === 1 ? 2 : p === 2 ? 3 : undefined))
                }
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                  effectivePriority
                    ? 'bg-amber-500/15 font-medium text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                )}
              >
                <RiFlagLine className="size-3" />
                <span>{effectivePriority ? '!'.repeat(effectivePriority) : 'اولویت'}</span>
              </button>
            )}

            {/* Time input for events / tasks */}
            {(mode === 'event' || effectiveDueDate) && (
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                aria-label="ساعت"
                className="h-6 rounded-md border border-border/60 bg-background/70 px-1.5 text-[11px] text-foreground outline-none"
              />
            )}

            {/* Hierarchical TreePicker for Box & Tags */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                    selectedBox || tagIds.length > 0
                      ? 'bg-secondary font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  )}
                >
                  {selectedBox ? (
                    <>
                      <RiFolderLine className="size-3" />
                      <span className="max-w-[90px] truncate">{selectedBox.title}</span>
                    </>
                  ) : (
                    <>
                      <RiNodeTree className="size-3" />
                      <span>باکس / برچسب</span>
                    </>
                  )}
                  {tagIds.length > 0 && (
                    <span className="rounded-full bg-foreground/10 px-1 text-[10px]">
                      +{toPersianDigits(tagIds.length)}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <TreePicker
                  boxes={boxes}
                  tags={tags}
                  selectedBoxId={boxId}
                  selectedTagIds={tagIds}
                  onSelectBox={setBoxId}
                  onToggleTag={(id) =>
                    setTagIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                />
              </PopoverContent>
            </Popover>

            {parsed.durationMinutes && (
              <span className="rounded-md bg-secondary/70 px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                {toPersianDigits(parsed.durationMinutes)} دقیقه
              </span>
            )}
          </div>

          {allowModeSwitch && (
            <Segmented
              ariaLabel="نوع آیتم تازه"
              variant="boxed"
              value={mode}
              onChange={setMode}
              items={[
                { value: 'task', label: 'کار', icon: RiCheckboxCircleLine },
                { value: 'event', label: 'رویداد', icon: RiCalendarEventLine },
                { value: 'note', label: 'یادداشت', icon: RiFileTextLine },
              ]}
            />
          )}
        </div>
      )}
    </form>
  );
};
