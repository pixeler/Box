import React, { useState } from 'react';
import type { BoxFilterRule, BoxViewConfig } from '@/types/models';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Chip } from '@/components/ui/chip';
import { RiArrowDownSLine, RiSortAsc, RiSortDesc } from '@remixicon/react';

interface ViewSettingsPopoverProps {
  view: BoxViewConfig;
  filter: BoxFilterRule;
  onPatchView: (patch: Partial<BoxViewConfig>) => void;
  onPatchFilter: (patch: Partial<BoxFilterRule>) => void;
}

type ItemType = 'note' | 'task' | 'link' | 'event';

const ITEM_TYPES: Array<{ id: ItemType; label: string }> = [
  { id: 'note', label: 'یادداشت‌ها' },
  { id: 'task', label: 'کارها' },
  { id: 'link', label: 'لینک‌ها' },
  { id: 'event', label: 'رویدادها' },
];

const SCOPE_OPTIONS: Array<{ id: BoxFilterRule['scope']; label: string }> = [
  { id: 'assigned', label: 'این باکس' },
  { id: 'hybrid', label: 'ترکیبی' },
  { id: 'smart', label: 'کل اپ' },
];

const GROUP_OPTIONS: Array<{ id: NonNullable<BoxViewConfig['groupBy']>; label: string }> = [
  { id: 'none', label: 'بدون گروه‌بندی' },
  { id: 'type', label: 'نوع آیتم' },
  { id: 'status', label: 'وضعیت' },
  { id: 'priority', label: 'اولویت' },
  { id: 'tag', label: 'برچسب' },
  { id: 'date', label: 'تاریخ' },
  { id: 'box', label: 'زیرباکس' },
];

const SORT_OPTIONS: Array<{ id: NonNullable<BoxViewConfig['sortBy']>; label: string }> = [
  { id: 'updated', label: 'آخرین تغییر' },
  { id: 'created', label: 'تاریخ ایجاد' },
  { id: 'due_date', label: 'موعد' },
  { id: 'priority', label: 'اولویت' },
  { id: 'title', label: 'عنوان' },
];

const selectClass =
  'h-7 w-full rounded-lg border border-border/65 bg-card px-2 text-[11.5px] text-foreground outline-none focus:border-ring';

/**
 * One popover for everything that used to be three separate toolbar buttons:
 * what the view contains, the scope, the grouping and the sort order.
 */
export const ViewSettingsPopover: React.FC<ViewSettingsPopoverProps> = ({
  view,
  filter,
  onPatchView,
  onPatchFilter,
}) => {
  const [open, setOpen] = useState(false);
  const itemTypes = filter.itemTypes ?? ['note', 'task', 'link', 'event'];
  const sortDir = view.sortDir === 'asc' ? 'asc' : 'desc';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="تنظیمات این نما"
          title="تنظیمات این نما"
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
            open && 'bg-secondary/60 text-foreground'
          )}
        >
          <RiArrowDownSLine className="size-3.5" />
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={6} className="w-[284px] space-y-3.5 p-3.5 text-right">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">نوع آیتم</div>
          <div className="flex flex-wrap gap-1.5">
            {ITEM_TYPES.map((type) => {
              const active = itemTypes.includes(type.id);
              return (
                <Chip
                  key={type.id}
                  variant="outline"
                  active={active}
                  onClick={() => {
                    const next = active
                      ? itemTypes.filter((value) => value !== type.id)
                      : [...itemTypes, type.id];
                    if (next.length > 0) onPatchFilter({ itemTypes: next });
                  }}
                >
                  {type.label}
                </Chip>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">محدوده</div>
          <div className="grid grid-cols-3 gap-1">
            {SCOPE_OPTIONS.map((scope) => (
              <button
                key={scope.id}
                type="button"
                onClick={() => onPatchFilter({ scope: scope.id })}
                className={cn(
                  'h-7 rounded-md border text-[11px] font-medium transition-colors',
                  filter.scope === scope.id
                    ? 'border-ring/60 bg-secondary text-foreground'
                    : 'border-border/60 text-muted-foreground hover:text-foreground'
                )}
              >
                {scope.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">گروه‌بندی</div>
          <select
            value={view.groupBy ?? 'none'}
            onChange={(e) => onPatchView({ groupBy: e.target.value as BoxViewConfig['groupBy'] })}
            aria-label="گروه‌بندی"
            className={selectClass}
          >
            {GROUP_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground">مرتب‌سازی</div>
          <div className="flex items-center gap-1.5">
            <select
              value={view.sortBy ?? 'updated'}
              onChange={(e) => onPatchView({ sortBy: e.target.value as BoxViewConfig['sortBy'] })}
              aria-label="مرتب‌سازی"
              className={selectClass}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onPatchView({ sortDir: sortDir === 'asc' ? 'desc' : 'asc' })}
              aria-label={sortDir === 'asc' ? 'صعودی' : 'نزولی'}
              title={sortDir === 'asc' ? 'صعودی' : 'نزولی'}
              className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/65 bg-card text-muted-foreground hover:text-foreground"
            >
              {sortDir === 'asc' ? (
                <RiSortAsc className="size-3.5" />
              ) : (
                <RiSortDesc className="size-3.5" />
              )}
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between text-[11.5px] text-foreground">
          <span>شامل آیتم‌های زیرباکس‌ها</span>
          <input
            type="checkbox"
            checked={filter.includeSubBoxes !== false}
            onChange={(e) => onPatchFilter({ includeSubBoxes: e.target.checked })}
          />
        </label>
      </PopoverContent>
    </Popover>
  );
};
