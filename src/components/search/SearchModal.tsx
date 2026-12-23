import React, { useState, useEffect, useMemo } from 'react';
import MiniSearch from 'minisearch';
import { taskRepo, noteRepo, eventRepo } from '@/repositories';
import { getTodayJalaliKey, toPersianDigits } from '@/lib/jalali';
import { toast } from '@/lib/toast';
import type { Note, Task } from '@/types/models';
import {
  RiSearchLine,
  RiCloseLine,
  RiCheckboxCircleLine,
  RiStickyNoteLine,
  RiCalendarEventLine,
  RiFireLine,
  RiAddLine,
} from '@remixicon/react';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectDate: (dateKey: string) => void;
  onOpenNote?: (note: Note) => void;
  onOpenTask?: (task: Task) => void;
}

interface SearchDocument {
  id: string;
  type: 'task' | 'note' | 'event';
  title: string;
  content: string;
  date?: string;
}

type CreateKind = 'task' | 'note' | 'event' | 'habit';

function parseCreatePrefix(raw: string): { kind: CreateKind; text: string } {
  const trimmed = raw.trim();
  if (/^(ک|t|task):/i.test(trimmed)) return { kind: 'task', text: trimmed.replace(/^(ک|t|task):/i, '').trim() };
  if (/^(ی|n|note):/i.test(trimmed)) return { kind: 'note', text: trimmed.replace(/^(ی|n|note):/i, '').trim() };
  if (/^(ر|e|event):/i.test(trimmed)) return { kind: 'event', text: trimmed.replace(/^(ر|e|event):/i, '').trim() };
  if (/^(ع|h|habit):/i.test(trimmed)) return { kind: 'habit', text: trimmed.replace(/^(ع|h|habit):/i, '').trim() };
  return { kind: 'task', text: trimmed };
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onSelectDate,
  onOpenNote,
  onOpenTask,
}) => {
  const [query, setQuery] = useState('');
  const [docs, setDocs] = useState<SearchDocument[]>([]);
  const [rawById, setRawById] = useState<Record<string, Note | Task>>({});
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const loadAll = async () => {
      const [tasks, notes, events] = await Promise.all([
        taskRepo.list(),
        noteRepo.list(),
        eventRepo.list(),
      ]);
      const byId: Record<string, Note | Task> = {};
      notes.forEach((note) => (byId[note.id] = note));
      tasks.forEach((task) => (byId[task.id] = task));
      setRawById(byId);
      const searchDocs: SearchDocument[] = [
        ...tasks.map((t) => ({
          id: t.id,
          type: 'task' as const,
          title: t.title,
          content: `${t.title} ${t.description || ''}`,
          date: t.due_date,
        })),
        ...notes.map((n) => ({
          id: n.id,
          type: 'note' as const,
          title: n.title,
          content: `${n.title} ${n.body}`,
          date: undefined,
        })),
        ...events.map((e) => ({
          id: e.id,
          type: 'event' as const,
          title: e.title,
          content: `${e.title} ${e.recurrence_rule || ''}`,
          date: undefined,
        })),
      ];

      setDocs(searchDocs);
    };

    void loadAll();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const miniSearch = useMemo(() => {
    const ms = new MiniSearch({
      fields: ['title', 'content'],
      storeFields: ['type', 'title', 'content', 'date'],
      searchOptions: {
        prefix: true,
        fuzzy: 0.2,
      },
    });
    if (docs.length > 0) {
      ms.addAll(docs);
    }
    return ms;
  }, [docs]);

  const lines = useMemo(
    () =>
      query
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    [query]
  );

  const isMultiLine = lines.length > 1;
  const createPreview = useMemo(() => parseCreatePrefix(query), [query]);

  const results = useMemo(() => {
    if (isMultiLine) return [];
    const q = createPreview.text.trim();
    if (!q) return [];
    try {
      return miniSearch.search(q);
    } catch {
      return [];
    }
  }, [miniSearch, createPreview.text, isMultiLine]);

  const handleQuickCreate = async (forcedKind?: CreateKind) => {
    if (creating || lines.length === 0) return;
    setCreating(true);
    try {
      const todayKey = getTodayJalaliKey();
      for (const line of lines) {
        const parsed = parseCreatePrefix(line);
        const kind = forcedKind ?? parsed.kind;
        const title = parsed.text || line;
        if (!title) continue;

        if (kind === 'note') {
          const created = await noteRepo.create({
            entry_id: null,
            type: 'note',
            title,
            body: '',
            date_key: todayKey,
            tag_ids: [],
          });
          if (lines.length === 1) onOpenNote?.(created);
        } else if (kind === 'event') {
          await eventRepo.create({
            entry_id: null,
            title,
            start_at: todayKey,
            tag_ids: [],
          });
        } else if (kind === 'habit') {
          await taskRepo.create({
            entry_id: null,
            title,
            status: 'open',
            due_date: todayKey,
            recurrence_rule: 'daily',
            recurrence_start_date: todayKey,
            done_dates: [],
            is_habit: true,
            tag_ids: [],
            subtasks: [],
          });
        } else {
          await taskRepo.create({
            entry_id: null,
            title,
            status: 'open',
            due_date: todayKey,
            tag_ids: [],
            subtasks: [],
          });
        }
      }

      window.dispatchEvent(new Event('task-updated'));
      window.dispatchEvent(new Event('box:data-changed'));
      toast.success(
        lines.length > 1
          ? `${toPersianDigits(lines.length)} مورد با موفقیت ایجاد شد.`
          : 'ایجاد شد.'
      );
      setQuery('');
      onClose();
    } finally {
      setCreating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="app-search-backdrop fixed inset-0 z-[230] flex items-start pt-[10vh] sm:pt-[14vh] justify-center p-4 bg-black/60 backdrop-blur-sm select-none"
      onClick={onClose}
    >
      <div
        dir="rtl"
        className="app-search-panel w-full max-w-xl bg-popover text-popover-foreground rounded-2xl shadow-2xl border border-border overflow-hidden flex flex-col max-h-[75vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Search / Multi-line Create Input */}
        <div className="p-4 border-b border-border/70 flex items-start gap-3">
          <RiSearchLine className="mt-1 w-5 h-5 text-muted-foreground shrink-0" />
          <textarea
            rows={Math.min(4, Math.max(1, query.split('\n').length))}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (results.length > 0 && !isMultiLine) {
                  const first = results[0];
                  if (first.type === 'note') {
                    const note = rawById[first.id] as Note | undefined;
                    if (note) onOpenNote?.(note);
                  } else if (first.type === 'task') {
                    const task = rawById[first.id] as Task | undefined;
                    if (task) onOpenTask?.(task);
                  } else if (first.date) {
                    onSelectDate(first.date);
                  }
                  onClose();
                } else {
                  void handleQuickCreate();
                }
              }
            }}
            autoFocus
            placeholder="جستجو یا ساخت سریع... (ک: کار، ی: یادداشت، ر: رویداد، ع: عادت · Shift+Enter چندخطی)"
            className="w-full resize-none text-sm outline-none text-foreground placeholder-muted-foreground font-sans bg-transparent leading-6"
            dir="rtl"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground rounded-lg cursor-pointer"
            aria-label="بستن"
          >
            <RiCloseLine className="w-4 h-4" />
          </button>
        </div>

        {/* Direct Create Action(s) */}
        {lines.length > 0 && (
          <div className="border-b border-border/50 bg-secondary/20 px-3 py-2">
            {isMultiLine ? (
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleQuickCreate()}
                className="flex w-full items-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 cursor-pointer"
              >
                <RiAddLine className="size-4" />
                <span>ایجاد {toPersianDigits(lines.length)} مورد (هر خط یک مورد)</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleQuickCreate('task')}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/65 bg-card px-2.5 py-1.5 text-[11.5px] font-medium text-foreground hover:border-primary/60 cursor-pointer"
                >
                  <RiCheckboxCircleLine className="size-3.5 text-primary" />
                  <span>ساخت کار «{createPreview.text.slice(0, 22)}»</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickCreate('note')}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/65 bg-card px-2 py-1.5 text-[11.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RiStickyNoteLine className="size-3.5 text-amber-500" />
                  <span>یادداشت</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickCreate('event')}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/65 bg-card px-2 py-1.5 text-[11.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RiCalendarEventLine className="size-3.5 text-sky-500" />
                  <span>رویداد</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickCreate('habit')}
                  className="inline-flex items-center gap-1 rounded-lg border border-border/65 bg-card px-2 py-1.5 text-[11.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <RiFireLine className="size-3.5 text-orange-500" />
                  <span>عادت</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Search Results List */}
        <div className="flex-1 overflow-y-auto p-2">
          {!query.trim() ? (
            <div className="px-4 py-6 text-center text-xs text-muted-foreground space-y-1.5">
              <div>متن را تایپ کنید تا هم جستجو شود و هم مستقیم بسازید.</div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[10.5px]">
                <span className="rounded bg-secondary px-1.5 py-0.5">ک: کار</span>
                <span className="rounded bg-secondary px-1.5 py-0.5">ی: یادداشت</span>
                <span className="rounded bg-secondary px-1.5 py-0.5">ر: رویداد</span>
                <span className="rounded bg-secondary px-1.5 py-0.5">ع: عادت</span>
                <span className="rounded bg-secondary px-1.5 py-0.5">Shift+Enter چندخطی</span>
              </div>
            </div>
          ) : results.length === 0 && !isMultiLine ? (
            <div className="px-4 py-6 text-center text-xs text-muted-foreground">
              نتیجه‌ای پیدا نشد؛ از دکمه‌های بالا می‌توانید مستقیم آن را بسازید.
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((result) => (
                <button
                  key={`${result.type}-${result.id}`}
                  type="button"
                  onClick={() => {
                    if (result.type === 'note') {
                      const note = rawById[result.id] as Note | undefined;
                      if (note) onOpenNote?.(note);
                    } else if (result.type === 'task') {
                      const task = rawById[result.id] as Task | undefined;
                      if (task) onOpenTask?.(task);
                    } else if (result.date) {
                      onSelectDate(result.date);
                    }
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-right hover:bg-secondary/70 transition-colors cursor-pointer"
                >
                  {result.type === 'task' ? (
                    <RiCheckboxCircleLine className="w-4 h-4 text-primary shrink-0" />
                  ) : result.type === 'note' ? (
                    <RiStickyNoteLine className="w-4 h-4 text-amber-500 shrink-0" />
                  ) : (
                    <RiCalendarEventLine className="w-4 h-4 text-sky-500 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground truncate">
                      {result.title}
                    </div>
                    {result.date && (
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        {toPersianDigits(result.date)}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
