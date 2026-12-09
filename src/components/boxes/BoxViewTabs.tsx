import React, { useEffect, useRef, useState } from 'react';
import type { BoxViewConfig, BoxViewLayout } from '@/types/models';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Chip } from '@/components/ui/chip';
import { RiAddLine, RiCheckLine, RiMoreLine } from '@remixicon/react';

type ViewItemType = 'note' | 'task' | 'event' | 'link';

export interface NewViewDraft {
  title: string;
  layout: BoxViewLayout;
  itemTypes: ViewItemType[];
}

interface BoxViewTabsProps {
  views: BoxViewConfig[];
  activeViewId: string;
  canDelete: boolean;
  onSelect: (id: string) => void;
  onCreate: (draft: NewViewDraft) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

const CONTENT_OPTIONS: Array<{ id: string; label: string; itemTypes: ViewItemType[] }> = [
  { id: 'all', label: 'همه', itemTypes: ['note', 'task', 'link', 'event'] },
  { id: 'notes', label: 'یادداشت‌ها', itemTypes: ['note', 'link'] },
  { id: 'tasks', label: 'کارها', itemTypes: ['task'] },
  { id: 'events', label: 'رویدادها', itemTypes: ['event'] },
];

const LAYOUT_OPTIONS: Array<{ id: BoxViewLayout; label: string; noun: string }> = [
  { id: 'cards', label: 'کارت‌ها', noun: '' },
  { id: 'list', label: 'لیست', noun: 'لیست' },
  { id: 'table', label: 'جدول', noun: 'جدول' },
  { id: 'board', label: 'برد', noun: 'برد' },
];

/** Mirrors Woday's default view names: the layout, plus the content it shows. */
function buildViewTitle(layout: BoxViewLayout, contentId: string): string {
  const layoutLabel = LAYOUT_OPTIONS.find((l) => l.id === layout)?.label ?? 'کارت‌ها';
  if (contentId === 'all') return layoutLabel;
  const contentLabel = CONTENT_OPTIONS.find((c) => c.id === contentId)?.label ?? '';
  return `${layoutLabel} ${contentLabel}`.trim();
}

/**
 * The view row: plain text tabs, one `+` to create a view, and a menu on the
 * active tab instead of a permanent `×`. Tabs scroll sideways on small screens
 * rather than wrapping into a second toolbar row.
 */
export const BoxViewTabs: React.FC<BoxViewTabsProps> = ({
  views,
  activeViewId,
  canDelete,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [contentId, setContentId] = useState('all');
  const [layout, setLayout] = useState<BoxViewLayout>('cards');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editingId) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editingId]);

  const startRename = (view: BoxViewConfig) => {
    setEditingId(view.id);
    setDraftTitle(view.title);
  };

  const commitRename = () => {
    if (!editingId) return;
    const title = draftTitle.trim();
    if (title) onRename(editingId, title);
    setEditingId(null);
  };

  const submitNewView = () => {
    const content = CONTENT_OPTIONS.find((c) => c.id === contentId) ?? CONTENT_OPTIONS[0];
    onCreate({
      title: buildViewTitle(layout, content.id),
      layout,
      itemTypes: content.itemTypes,
    });
    setCreateOpen(false);
    setContentId('all');
    setLayout('cards');
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-0.5">
      <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto no-scrollbar">
        {views.map((view) => {
          const active = view.id === activeViewId;
          const editing = editingId === view.id;

          return (
            <div key={view.id} className="group/tab flex shrink-0 items-center">
              {editing ? (
                <input
                  ref={inputRef}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitRename();
                    }
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingId(null);
                    }
                  }}
                  aria-label="نام نما"
                  className="h-6 w-28 rounded-md border border-border/70 bg-card px-2 text-[12.5px] text-foreground outline-none focus:border-ring"
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelect(view.id)}
                  onDoubleClick={() => startRename(view)}
                  className={cn(
                    'rounded-md px-2 py-1 text-[12.5px] outline-none transition-colors !shadow-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/40 hover:text-foreground'
                  )}
                >
                  {view.title}
                </button>
              )}

              {active && !editing && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="گزینه‌های این نما"
                      className="flex size-5 items-center justify-center rounded text-muted-foreground/60 opacity-0 outline-none transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:opacity-100 group-hover/tab:opacity-100 max-md:opacity-100"
                    >
                      <RiMoreLine className="size-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    <DropdownMenuItem onSelect={() => startRename(view)}>
                      <span>تغییر نام</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={!canDelete}
                      onSelect={() => onDelete(view.id)}
                      className="text-destructive focus:text-destructive"
                    >
                      <span>حذف نما</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}

        <Popover open={createOpen} onOpenChange={setCreateOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="نمای جدید"
              title="نمای جدید"
              className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RiAddLine className="size-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" sideOffset={6} className="w-60 space-y-3 p-3 text-right">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-muted-foreground">چه چیزی</div>
              <div className="flex flex-wrap gap-1.5">
                {CONTENT_OPTIONS.map((option) => (
                  <Chip
                    key={option.id}
                    variant="outline"
                    active={contentId === option.id}
                    onClick={() => setContentId(option.id)}
                  >
                    {option.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-muted-foreground">چطور</div>
              {LAYOUT_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setLayout(option.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[12px] transition-colors',
                    layout === option.id
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  )}
                >
                  <span>{option.label}</span>
                  {layout === option.id && <RiCheckLine className="size-3.5" />}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={submitNewView}
              className="h-7 w-full rounded-full bg-foreground text-[11.5px] font-medium text-background transition-opacity hover:opacity-90"
            >
              ساخت نما
            </button>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};
