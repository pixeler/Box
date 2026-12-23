import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TimeOfDay } from '@/types/models';
import { eventRepo, noteRepo, tagRepo, taskRepo } from '@/repositories';
import { extractQuickTokens, type HighlightSpan } from '@/lib/taskParser';
import { addJalaliDays, getTodayJalaliKey } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { toast } from '@/lib/toast';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { Segmented } from '@/components/ui/segmented';
import {
  RiAddLine,
  RiCalendarEventLine,
  RiCalendarLine,
  RiCheckboxCircleLine,
  RiCloseLine,
  RiFileTextLine,
  RiFlagLine,
} from '@remixicon/react';

export type ComposerKind = 'task' | 'event' | 'note';

export interface TaskComposerCreated {
  id: string;
  kind: ComposerKind;
  title: string;
}

export interface TaskComposerProps {
  /** bar: one quiet line; inline: expanded card; modal: overlay sheet. */
  variant?: 'bar' | 'inline' | 'modal';
  open?: boolean;
  onClose?: () => void;
  /** Day the item lands on when the title has no date token. Undefined = no date (inbox). */
  defaultDateKey?: string | null;
  defaultBoxId?: string | null;
  defaultTagIds?: string[];
  defaultPriority?: 1 | 2 | 3;
  defaultTimeOfDay?: TimeOfDay;
  modes?: ComposerKind[];
  placeholder?: string;
  autoFocus?: boolean;
  /** Extra fields for the created task (e.g. board column, subtasks). */
  taskDefaults?: Partial<Parameters<typeof taskRepo.create>[0]>;
  onCreated?: (created: TaskComposerCreated) => void | Promise<void>;
  className?: string;
}

const KIND_ITEMS: { value: ComposerKind; label: string; icon: typeof RiCheckboxCircleLine }[] = [
  { value: 'task', label: 'کار', icon: RiCheckboxCircleLine },
  { value: 'event', label: 'رویداد', icon: RiCalendarEventLine },
  { value: 'note', label: 'یادداشت', icon: RiFileTextLine },
];

const PRIORITY_LABEL: Record<number, string> = { 1: 'کم', 2: 'متوسط', 3: 'فوری' };

/**
 * The one task composer: every quick-add surface uses it (bar, inline, modal).
 * Inline tokens come from `taskParser`; clicking a token chip undoes it and
 * keeps the word in the title.
 */
export const TaskComposer: React.FC<TaskComposerProps> = ({
  variant = 'bar',
  open = true,
  onClose,
  defaultDateKey,
  defaultBoxId = null,
  defaultTagIds,
  defaultPriority,
  defaultTimeOfDay,
  modes = ['task'],
  placeholder,
  autoFocus = false,
  taskDefaults,
  onCreated,
  className,
}) => {
  const [kind, setKind] = useState<ComposerKind>(modes[0] ?? 'task');
  const [text, setText] = useState('');
  const [kept, setKept] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [multiLine, setMultiLine] = useState(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const today = getTodayJalaliKey();
  const tomorrow = addJalaliDays(today, 1);
  const parsed = useMemo(() => extractQuickTokens(text, undefined, { keep: kept }), [text, kept]);
  const fallbackDate = defaultDateKey === null ? undefined : defaultDateKey;
  const effectiveDate = parsed.dueDate ?? fallbackDate;
  const effectivePriority = parsed.priority ?? defaultPriority;
  const dateToken = parsed.tokens.find((token) => token.type === 'date');

  useEffect(() => {
    if (variant === 'modal' && !open) {
      setText('');
      setKept([]);
      setKind(modes[0] ?? 'task');
    }
  }, [open, variant, modes]);

  useEffect(() => {
    if (autoFocus || (variant === 'modal' && open)) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
  }, [autoFocus, variant, open]);

  useEffect(() => {
    if (variant !== 'modal' || !open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [variant, open, onClose]);

  const undoToken = (token: HighlightSpan) => {
    const value = token.text.trim();
    if (!value) return;
    setKept((prev) => (prev.includes(value) ? prev : [...prev, value]));
  };

  const submit = async () => {
    if (busy) return;
    const raw = text.trim();
    if (!raw) return;

    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setBusy(true);
    try {
      let lastCreated: TaskComposerCreated | null = null;

      for (const line of lines) {
        const result = extractQuickTokens(line, undefined, { keep: kept });
        const title = result.cleanTitle.trim() || line;

        const tagIds = [...(defaultTagIds ?? [])];
        for (const name of result.tags) {
          try {
            const tag = await tagRepo.getOrCreate(name, 'inline');
            if (tag && !tagIds.includes(tag.id)) tagIds.push(tag.id);
          } catch (error) {
            console.error('Failed to resolve a tag from the composer:', error);
          }
        }

        const dueDate = result.dueDate ?? fallbackDate;
        const timeOfDay =
          result.timeOfDay && result.timeOfDay !== 'anytime'
            ? result.timeOfDay
            : defaultTimeOfDay;

        if (kind === 'task') {
          const task = await taskRepo.create({
            entry_id: null,
            box_id: defaultBoxId ?? null,
            title,
            status: 'open',
            due_date: dueDate,
            due_time: result.time,
            duration_minutes: result.durationMinutes,
            priority: result.priority ?? defaultPriority,
            time_of_day: timeOfDay ?? 'anytime',
            tag_ids: tagIds,
            subtasks: [],
            ...taskDefaults,
          });
          lastCreated = { id: task.id, kind, title };
        } else if (kind === 'event') {
          const startAt = `${dueDate ?? today}${result.time ? ` ${result.time}` : ' 09:00'}`;
          const event = await eventRepo.create({
            entry_id: null,
            box_id: defaultBoxId ?? null,
            title,
            start_at: startAt,
            tag_ids: tagIds,
          });
          lastCreated = { id: event.id, kind, title };
        } else {
          const note = await noteRepo.create({
            entry_id: null,
            box_id: defaultBoxId ?? null,
            type: 'note',
            title,
            body: '',
            date_key: dueDate,
            tag_ids: tagIds,
          });
          lastCreated = { id: note.id, kind, title };
        }
      }

      if (lines.length > 1) {
        toast.show(`${lines.length} مورد جدید ثبت شد`);
      } else if (kind === 'task') {
        toast.show('کار اضافه شد');
      } else if (kind === 'event') {
        toast.show('رویداد ثبت شد');
      } else {
        toast.show('یادداشت ساخته شد');
      }

      setText('');
      setKept([]);
      setMultiLine(false);
      window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT));
      if (lastCreated) await onCreated?.(lastCreated);
      if (variant === 'modal') onClose?.();
      else inputRef.current?.focus();
    } catch (error) {
      console.error('Failed to create an item from the composer:', error);
      toast.error('ثبت انجام نشد');
    } finally {
      setBusy(false);
    }
  };

  if (variant === 'modal' && !open) return null;

  const tokensRow = parsed.tokens.length > 0 && (
    <div className="flex flex-wrap items-center gap-1">
      {parsed.tokens.map((token, index) => (
        <button
          key={`${token.start}-${index}`}
          type="button"
          onClick={() => undoToken(token)}
          title="برای نگه داشتن این کلمه در عنوان بزنید"
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] transition-colors cursor-pointer',
            token.type === 'priority' && 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
            token.type === 'date' && 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
            token.type === 'time' && 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
            token.type === 'timeOfDay' && 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
            token.type === 'duration' && 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
            token.type === 'tag' && 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
          )}
        >
          <span>{token.label ?? token.text}</span>
          <RiCloseLine className="size-3" />
        </button>
      ))}
    </div>
  );

  const inputEl =
    variant === 'bar' && !multiLine ? (
      <input
        ref={inputRef as React.RefObject<HTMLInputElement>}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.shiftKey) {
            event.preventDefault();
            setMultiLine(true);
            setText((prev) => `${prev}\n`);
            window.setTimeout(() => inputRef.current?.focus(), 10);
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            void submit();
          }
          if (event.key === 'Escape' && variant === 'bar') {
            setText('');
            setKept([]);
            onClose?.();
          }
        }}
        placeholder={placeholder ?? 'کار جدید… (Shift+Enter برای ثبت چندتایی)'}
        aria-label="عنوان مورد جدید"
        className="min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none placeholder:text-muted-foreground/55"
      />
    ) : (
      <textarea
        ref={inputRef as React.RefObject<HTMLTextAreaElement>}
        value={text}
        rows={multiLine ? Math.min(6, Math.max(3, text.split('\n').length)) : 2}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            void submit();
          }
          if (event.key === 'Escape') {
            setMultiLine(false);
            setText('');
            setKept([]);
            onClose?.();
          }
        }}
        placeholder={
          multiLine
            ? 'هر خط یک مورد جدید… (Enter برای ثبت همه، Shift+Enter برای خط جدید)'
            : placeholder ?? 'کار جدید… (امروز، فردا، #برچسب، !!، ~۳۰د)'
        }
        aria-label="عنوان مورد جدید"
        className="min-w-0 flex-1 resize-none bg-transparent text-[12.5px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/55"
      />
    );

  const body = (
    <form
      dir="rtl"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className={cn(
        variant === 'bar'
          ? 'rounded-xl border border-border/70 bg-card/70 px-2.5 py-1.5 transition-colors focus-within:border-ring/70'
          : 'rounded-2xl border border-border/70 bg-card p-3',
        className
      )}
    >
      <div className="flex items-start gap-2">
        <RiAddLine className="mt-1.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          {inputEl}
          {variant === 'bar' && tokensRow && <div className="mt-1.5 flex flex-wrap gap-1">{tokensRow}</div>}
        </div>
        {variant === 'modal' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
          >
            <RiCloseLine className="size-4" />
          </button>
        )}
      </div>

      {variant !== 'bar' && (
        <div className="mt-2 border-t border-border/50 pt-2">
          {tokensRow}
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setText((value) => `${value.trim()} امروز`.trim())}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                  dateToken
                    ? 'bg-secondary font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                )}
              >
                <RiCalendarLine className="size-3" />
                <span>{dateToken?.label ?? (effectiveDate === today ? 'امروز' : effectiveDate === tomorrow ? 'فردا' : 'بدون تاریخ')}</span>
              </button>
              {effectivePriority && kind === 'task' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  <RiFlagLine className="size-3" />
                  {PRIORITY_LABEL[effectivePriority]}
                </span>
              )}
              {parsed.durationMinutes && (
                <span className="rounded-md bg-secondary/70 px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
                  {parsed.durationMinutes} دقیقه
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {modes.length > 1 && (
                <Segmented
                  ariaLabel="نوع آیتم تازه"
                  variant="boxed"
                  value={kind}
                  onChange={(value) => setKind(value as ComposerKind)}
                  items={KIND_ITEMS.filter((item) => modes.includes(item.value))}
                />
              )}
              <button
                type="submit"
                disabled={!text.trim() || busy}
                className="rounded-lg bg-foreground px-3 py-1 text-[11.5px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-30 cursor-pointer"
              >
                ثبت
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );

  if (variant !== 'modal') return body;

  return createPortal(
    <div
      dir="rtl"
      className="fixed inset-0 z-[var(--z-modal-base)] flex items-end justify-center bg-black/35 p-3 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="ثبت مورد جدید"
        className="w-full max-w-lg"
      >
        {body}
      </div>
    </div>,
    document.body
  );
};
