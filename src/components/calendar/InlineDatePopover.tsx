import React, { useEffect, useMemo, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  addJalaliDays,
  formatJalaliKey,
  getJalaliMonthFirstDayOfWeek,
  getJalaliMonthLength,
  getTodayJalaliKey,
  nextWeekendFrom,
  parseJalaliKey,
  PERSIAN_MONTH_NAMES,
  toPersianDigits,
} from '@/lib/jalali';
import { isOfficialHoliday } from '@/lib/holidays';
import { cn } from '@/lib/utils';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendarEventLine,
  RiCalendarLine,
  RiCloudyLine,
  RiForbid2Line,
  RiRepeatLine,
  RiSunLine,
  RiTimeLine,
  RiUmbrellaLine,
} from '@remixicon/react';

interface InlineDatePopoverProps {
  value?: string | null;
  timeValue?: string | null;
  label?: string;
  showTime?: boolean;
  repeatLabel?: string;
  onOpenRepeat?: () => void;
  onSelectDate: (dateKey: string | null, time?: string | null) => void | Promise<void>;
  trigger: React.ReactNode;
  align?: 'start' | 'center' | 'end';
}

const WEEK_DAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

/**
 * Single inline dropdown popover with quick date picks + an embedded Jalali
 * month calendar right inside the same dropdown (no extra modal jump).
 */
export const InlineDatePopover: React.FC<InlineDatePopoverProps> = ({
  value,
  timeValue,
  label,
  showTime = false,
  repeatLabel,
  onOpenRepeat,
  onSelectDate,
  trigger,
  align = 'start',
}) => {
  const todayKey = getTodayJalaliKey();
  const tomorrowKey = useMemo(() => addJalaliDays(todayKey, 1), [todayKey]);
  const weekendKey = useMemo(() => nextWeekendFrom(todayKey), [todayKey]);
  const nextWeekKey = useMemo(() => addJalaliDays(todayKey, 7), [todayKey]);

  const [open, setOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [time, setTime] = useState(timeValue || '');

  const initialJ = useMemo(
    () => parseJalaliKey(value || todayKey),
    [value, todayKey]
  );
  const [viewYear, setViewYear] = useState(initialJ.jy);
  const [viewMonth, setViewMonth] = useState(initialJ.jm);

  useEffect(() => {
    if (!open) {
      setCalendarOpen(false);
      return;
    }
    const j = parseJalaliKey(value || todayKey);
    setViewYear(j.jy);
    setViewMonth(j.jm);
    setTime(timeValue || '');
  }, [open, value, timeValue, todayKey]);

  const daysInMonth = useMemo(
    () => getJalaliMonthLength(viewYear, viewMonth),
    [viewYear, viewMonth]
  );
  const firstDayOffset = useMemo(
    () => getJalaliMonthFirstDayOfWeek(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const pickDate = async (dateKey: string | null) => {
    await onSelectDate(dateKey, showTime ? time.trim() || null : undefined);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={6}
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'rounded-2xl border border-border/80 bg-popover p-2 text-popover-foreground shadow-2xl transition-all',
          calendarOpen ? 'w-[272px]' : 'w-[200px]'
        )}
      >
        {label && (
          <div className="px-2 pb-1.5 pt-0.5 text-[10.5px] font-semibold text-muted-foreground">
            {label}
          </div>
        )}

        {/* Quick picks */}
        <div className={cn(calendarOpen ? 'grid grid-cols-2 gap-1 pb-2' : 'space-y-0.5')}>
          <button
            type="button"
            onClick={() => void pickDate(todayKey)}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-secondary cursor-pointer',
              value === todayKey && 'bg-primary/10 font-semibold text-foreground'
            )}
          >
            <RiSunLine className="size-3.5 shrink-0 text-amber-500" />
            <span>امروز</span>
          </button>

          <button
            type="button"
            onClick={() => void pickDate(tomorrowKey)}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-secondary cursor-pointer',
              value === tomorrowKey && 'bg-primary/10 font-semibold text-foreground'
            )}
          >
            <RiCloudyLine className="size-3.5 shrink-0 text-sky-500" />
            <span>فردا</span>
          </button>

          <button
            type="button"
            onClick={() => void pickDate(weekendKey)}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-secondary cursor-pointer',
              value === weekendKey && 'bg-primary/10 font-semibold text-foreground'
            )}
          >
            <RiUmbrellaLine className="size-3.5 shrink-0 text-emerald-500" />
            <span>آخر هفته</span>
          </button>

          <button
            type="button"
            onClick={() => void pickDate(nextWeekKey)}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] transition-colors hover:bg-secondary cursor-pointer',
              value === nextWeekKey && 'bg-primary/10 font-semibold text-foreground'
            )}
          >
            <RiCalendarLine className="size-3.5 shrink-0 text-violet-500" />
            <span>هفته بعد</span>
          </button>

          <button
            type="button"
            onClick={() => void pickDate(null)}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer',
              calendarOpen && 'col-span-2'
            )}
          >
            <RiForbid2Line className="size-3.5 shrink-0" />
            <span>بدون تاریخ</span>
          </button>
        </div>

        <div className="my-1.5 border-t border-border/55" />

        {/* Toggle / Inline Jalali Calendar */}
        {!calendarOpen ? (
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setCalendarOpen(true)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
            >
              <RiCalendarEventLine className="size-3.5 text-primary" />
              <span>انتخاب از تقویم…</span>
            </button>
            {onOpenRepeat && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenRepeat();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <RiRepeatLine className="size-3.5 text-orange-500" />
                  <span>تکرار و عادت</span>
                </span>
                {repeatLabel && (
                  <span className="truncate text-[10.5px] text-muted-foreground">
                    {repeatLabel}
                  </span>
                )}
              </button>
            )}
          </div>
        ) : (
          <div className="pt-0.5">
            {/* Month Header */}
            <div className="mb-2 flex items-center justify-between px-1">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="ماه قبل"
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiArrowRightSLine className="size-4" />
              </button>
              <span className="text-[12px] font-semibold text-foreground">
                {PERSIAN_MONTH_NAMES[viewMonth - 1]} {toPersianDigits(viewYear)}
              </span>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="ماه بعد"
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
              >
                <RiArrowLeftSLine className="size-4" />
              </button>
            </div>

            {/* Weekday labels */}
            <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-muted-foreground">
              {WEEK_DAYS_SHORT.map((d, i) => (
                <span key={d} className={i === 6 ? 'text-rose-500' : undefined}>
                  {d}
                </span>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-0.5">
              {Array.from({ length: firstDayOffset }).map((_, idx) => (
                <span key={`empty-${idx}`} className="size-8" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const key = formatJalaliKey({ jy: viewYear, jm: viewMonth, jd: day });
                const isSelected = value === key;
                const isToday = key === todayKey;
                const colIdx = (firstDayOffset + idx) % 7;
                const isHoliday = colIdx === 6 || isOfficialHoliday(key);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => void pickDate(key)}
                    className={cn(
                      'flex size-8 items-center justify-center rounded-lg text-[11.5px] font-medium tabular-nums transition-colors cursor-pointer',
                      isSelected
                        ? isHoliday
                          ? 'bg-destructive text-white font-semibold'
                          : 'bg-primary text-primary-foreground font-semibold'
                        : isToday
                          ? 'border border-primary/50 bg-primary/10 text-primary font-semibold'
                          : isHoliday
                            ? 'text-rose-500 hover:bg-rose-500/10'
                            : 'text-foreground hover:bg-secondary'
                    )}
                  >
                    {toPersianDigits(day)}
                  </button>
                );
              })}
            </div>

            {showTime && (
              <div className="mt-2.5 flex items-center gap-2 border-t border-border/55 pt-2">
                <RiTimeLine className="size-3.5 text-muted-foreground" />
                <span className="text-[11px] text-muted-foreground">ساعت:</span>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="h-7 flex-1 rounded-lg border border-border/70 bg-background px-2 text-[11.5px] text-foreground outline-none focus:border-primary"
                />
                {time && (
                  <button
                    type="button"
                    onClick={() => void pickDate(value || todayKey)}
                    className="rounded-lg bg-primary px-2 py-1 text-[10.5px] font-semibold text-primary-foreground cursor-pointer"
                  >
                    ثبت
                  </button>
                )}
              </div>
            )}

            {onOpenRepeat && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenRepeat();
                }}
                className="mt-2 flex w-full items-center justify-between gap-2 rounded-lg border border-border/60 bg-secondary/35 px-2.5 py-1.5 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <RiRepeatLine className="size-3.5 text-orange-500" />
                  <span>تنظیم تکرار و عادت…</span>
                </span>
                {repeatLabel && (
                  <span className="truncate text-[10.5px] text-muted-foreground">
                    {repeatLabel}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
