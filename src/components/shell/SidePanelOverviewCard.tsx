import React, { useMemo } from 'react';
import {
  RiCalendar2Line,
  RiCloseLine,
  RiFileTextLine,
  RiInboxLine,
} from '@remixicon/react';
import type { Note } from '@/types/models';
import { formatJalaliDisplay, getTodayJalaliKey, parseJalaliKey, toPersianDigits } from '@/lib/jalali';
import { useSidePanel } from './SidePanelContext';
import { cn } from '@/lib/utils';

interface SidePanelOverviewCardProps {
  openTasksCount: number;
  recentNotes: Note[];
  onOpenNote: (note: Note) => void;
  className?: string;
}

/**
 * Antigravity-inspired Overview launcher card shown in the quiet rail beside
 * <main> when the side panel is closed. Selecting any item dismisses the card
 * and opens that item in the side panel.
 */
export const SidePanelOverviewCard: React.FC<SidePanelOverviewCardProps> = ({
  openTasksCount,
  recentNotes,
  onOpenNote,
  className,
}) => {
  const {
    openInboxTab,
    openCalendarTab,
    setOverviewVisible,
  } = useSidePanel();

  const todayShort = useMemo(() => formatJalaliDisplay(parseJalaliKey(getTodayJalaliKey())), []);
  const topRecentNotes = useMemo(() => recentNotes.slice(0, 4), [recentNotes]);

  const rowClass =
    'group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-right text-[12.5px] font-medium text-foreground/90 transition-colors hover:bg-secondary/75 hover:text-foreground cursor-pointer';

  return (
    <aside
      dir="rtl"
      aria-label="نمای کلی پنل کناری"
      className={cn(
        'w-[236px] select-none overflow-hidden rounded-2xl border border-border/75 bg-card/95 text-card-foreground shadow-sm backdrop-blur-md dark:border-white/10',
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 pb-1.5 pt-2.5">
        <span className="text-[11.5px] font-semibold text-muted-foreground">نمای کلی</span>
        <button
          type="button"
          onClick={() => setOverviewVisible(false)}
          aria-label="بستن نمای کلی"
          title="بستن نمای کلی"
          className="flex size-5 items-center justify-center rounded-md text-muted-foreground/70 transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <RiCloseLine className="size-3.5" />
        </button>
      </div>

      {/* Fixed utility launchers */}
      <div className="space-y-0.5 px-1.5 pb-2">
        <button type="button" onClick={openInboxTab} className={rowClass}>
          <RiInboxLine className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
          <span className="min-w-0 flex-1 truncate">همه کارها</span>
          {openTasksCount > 0 && (
            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium tabular-nums text-muted-foreground">
              {toPersianDigits(openTasksCount)}
            </span>
          )}
        </button>

        <button type="button" onClick={openCalendarTab} className={rowClass}>
          <RiCalendar2Line className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
          <span className="min-w-0 flex-1 truncate">تقویم کوچک</span>
          <span className="text-[10.5px] font-normal text-muted-foreground/80">{todayShort}</span>
        </button>
      </div>

      {/* Recent notes quick launcher */}
      {topRecentNotes.length > 0 && (
        <div className="border-t border-border/60 px-1.5 py-2">
          <div className="mb-1 flex items-center gap-1.5 px-2">
            <span className="text-[11px] font-medium text-muted-foreground">یادداشت‌های اخیر</span>
            <span className="rounded-full bg-secondary/80 px-1.5 py-0.2 text-[10px] font-medium tabular-nums text-muted-foreground">
              {toPersianDigits(recentNotes.length)}
            </span>
          </div>
          <div className="space-y-0.5">
            {topRecentNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => onOpenNote(note)}
                className={rowClass}
              >
                <RiFileTextLine className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                <span className="min-w-0 flex-1 truncate text-[12px]">
                  {note.title?.trim() || 'یادداشت بدون عنوان'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
};
