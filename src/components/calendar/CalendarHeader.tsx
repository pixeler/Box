import React, { useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toPersianDigits, PERSIAN_MONTH_NAMES } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { ViewModeSwitch } from '@/components/common/ViewModeSwitch';
import type { CalendarViewMode } from './calendarUtils';
import {
  RiAddLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendar2Line,
  RiGridLine,
  RiLayoutGridLine,
} from '@remixicon/react';

interface CalendarHeaderProps {
  mode: CalendarViewMode;
  title: string;
  subtitle: string;
  isOnToday: boolean;
  currentYear: number;
  currentMonth: number;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onModeChange: (mode: CalendarViewMode) => void;
  onPickMonth: (jm: number, jy: number) => void;
  onOpenAdd?: () => void;
  hideWeekends?: boolean;
  onToggleWeekends?: () => void;
}

const MODES: Array<{
  key: CalendarViewMode;
  label: string;
  icon: React.ElementType;
}> = [
  { key: '3day', label: '۳ روزه', icon: RiCalendar2Line },
  { key: 'week', label: 'هفته', icon: RiCalendar2Line },
  { key: '2week', label: '۲ هفته', icon: RiGridLine },
  { key: '4week', label: '۴ هفته', icon: RiGridLine },
  { key: 'month', label: 'ماه', icon: RiGridLine },
  { key: 'year', label: 'سال', icon: RiLayoutGridLine },
];

const NAV_LABELS: Record<CalendarViewMode, { prev: string; next: string }> = {
  '3day': { prev: '۳ روز قبل', next: '۳ روز بعد' },
  week: { prev: 'هفته قبل', next: 'هفته بعد' },
  '2week': { prev: '۲ هفته قبل', next: '۲ هفته بعد' },
  '3week': { prev: '۳ هفته قبل', next: '۳ هفته بعد' },
  '4week': { prev: '۴ هفته قبل', next: '۴ هفته بعد' },
  month: { prev: 'ماه قبل', next: 'ماه بعد' },
  year: { prev: 'سال قبل', next: 'سال بعد' },
};

/**
 * The calendar toolbar: the current period is the title, with the view switch
 * and the day's actions sitting quietly on the other side.
 */
export const CalendarHeader: React.FC<CalendarHeaderProps> = ({
  mode,
  title,
  subtitle,
  isOnToday,
  currentYear,
  currentMonth,
  onPrev,
  onNext,
  onToday,
  onModeChange,
  onPickMonth,
  onOpenAdd,
  hideWeekends = false,
  onToggleWeekends,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(currentYear);

  useEffect(() => {
    if (pickerOpen) setPickerYear(currentYear);
  }, [pickerOpen, currentYear]);

  const navLabels = NAV_LABELS[mode];

  return (
    <header
      dir="rtl"
      className="relative z-30 flex w-full shrink-0 flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-5 sm:px-6"
    >
      {/* Title + Year Subtitle on right (start in RTL), Woday-style */}
      <div className="min-w-0">
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="group flex min-w-0 items-center rounded-md text-right cursor-pointer"
              aria-label="انتخاب ماه و سال"
              title="انتخاب ماه و سال"
            >
              <h1 className="truncate font-darvish text-[26px] font-semibold leading-9 text-foreground transition-colors group-hover:text-foreground/80 sm:text-[28px]">
                {title}
              </h1>
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={8}
            dir="rtl"
            className="z-[140] w-[19rem] rounded-2xl border-border/70 bg-card p-3 text-foreground shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPickerYear((y) => y - 1)}
                aria-label="سال قبل"
                className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiArrowRightSLine className="size-4" />
              </button>
              <span className="font-darvish text-base font-bold text-foreground">
                {toPersianDigits(pickerYear)}
              </span>
              <button
                type="button"
                onClick={() => setPickerYear((y) => y + 1)}
                aria-label="سال بعد"
                className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiArrowLeftSLine className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {PERSIAN_MONTH_NAMES.map((monthName, index) => {
                const jm = index + 1;
                const isSelected = pickerYear === currentYear && jm === currentMonth;
                return (
                  <button
                    key={monthName}
                    type="button"
                    onClick={() => {
                      onPickMonth(jm, pickerYear);
                      setPickerOpen(false);
                    }}
                    className={cn(
                      'rounded-lg px-2 py-2 text-xs font-medium transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-foreground font-bold text-background'
                        : 'bg-secondary/40 text-foreground hover:bg-secondary'
                    )}
                  >
                    {monthName}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t border-border/50 pt-2">
              <button
                type="button"
                onClick={() => {
                  onToday();
                  setPickerOpen(false);
                }}
                className="w-full rounded-lg bg-foreground py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90 cursor-pointer"
              >
                رفتن به امروز
              </button>
            </div>
          </PopoverContent>
        </Popover>
        {subtitle && (
          <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{subtitle}</p>
        )}
      </div>

      {/* Controls on left (end in RTL): Range switch + Today + Arrows */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <ViewModeSwitch
          value={mode}
          items={MODES}
          onChange={onModeChange}
          ariaLabel="نمای تقویم"
        />

        {onToggleWeekends && (mode === 'week' || mode === '2week' || mode === '3week' || mode === '4week') && (
          <button
            type="button"
            onClick={onToggleWeekends}
            title={hideWeekends ? 'نمایش پنج‌شنبه و جمعه' : 'مخفی کردن پنج‌شنبه و جمعه'}
            className={cn(
              'hidden h-8 items-center rounded-full px-2.5 text-[11px] font-medium transition-colors cursor-pointer md:flex',
              hideWeekends
                ? 'bg-primary/15 text-primary'
                : 'bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
            )}
          >
            {hideWeekends ? 'بدون آخر هفته' : 'آخر هفته'}
          </button>
        )}

        <button
          type="button"
          onClick={onToday}
          title="رفتن به امروز"
          className={cn(
            'flex h-8 items-center rounded-full px-3 text-[12px] font-semibold transition-all cursor-pointer',
            !isOnToday
              ? 'bg-foreground text-background shadow-xs hover:opacity-90'
              : 'bg-secondary/70 text-foreground hover:bg-secondary'
          )}
        >
          امروز
        </button>

        <button
          type="button"
          onClick={onPrev}
          aria-label={navLabels.prev}
          title={navLabels.prev}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <RiArrowRightSLine className="size-4" />
        </button>

        <button
          type="button"
          onClick={onNext}
          aria-label={navLabels.next}
          title={navLabels.next}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
        >
          <RiArrowLeftSLine className="size-4" />
        </button>

        {onOpenAdd && (
          <button
            type="button"
            onClick={onOpenAdd}
            aria-label="افزودن کار"
            title="افزودن کار"
            className="hidden size-8 items-center justify-center rounded-full bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer sm:flex"
          >
            <RiAddLine className="size-[18px]" />
          </button>
        )}
      </div>
    </header>
  );
};
