import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PERSIAN_MONTH_NAMES,
  PERSIAN_WEEKDAY_SHORT_NAMES,
  formatJalaliKey,
  getFullPersianWeekdayName,
  getIranianDayOfWeek,
  getJalaliMonthLength,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
  toPersianDigits,
} from '@/lib/jalali';
import { getHolidaysForDate } from '@/lib/holidays';
import { isSoftMotionTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { Plus } from 'lucide-react';

interface MonthDayStripProps {
  selectedDateKey: string;
  onSelectDate: (key: string) => void;
  /** Days of this month that already carry a task; they get a quiet dot. */
  datesWithTasks?: Set<string>;
  /** Opens the composer for this day, straight from the hover card. */
  onAddTask?: (key: string) => void;
}

interface DayOccasion {
  heading: string;
  titles: string[];
  isOfficial: boolean;
}

interface DayTip {
  key: string;
  left: number;
  top: number;
  above: boolean;
}

const TIP_WIDTH = 260;

const GREGORIAN_MONTHS = [
  'ژانویه',
  'فوریه',
  'مارس',
  'آوریل',
  'مه',
  'ژوئن',
  'ژوئیه',
  'اوت',
  'سپتامبر',
  'اکتبر',
  'نوامبر',
  'دسامبر',
];

const gregorianLabel = (date: Date): string =>
  `${toPersianDigits(date.getDate())} ${GREGORIAN_MONTHS[date.getMonth()]} ${toPersianDigits(
    date.getFullYear()
  )}`;

const hijriLabel = (date: Date): string => {
  try {
    const parts = new Intl.DateTimeFormat('fa-IR-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).formatToParts(date);
    const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    return `${pick('day')} ${pick('month')} ${pick('year')}`.trim();
  } catch {
    return '';
  }
};

/** Fridays and official holidays read red, the way a Persian calendar does. */
const dayFacts = (key: string, jy: number, jm: number, jd: number) => {
  const isFriday = getIranianDayOfWeek(jalaliToDate(jy, jm, jd)) === 6;
  const holidays = getHolidaysForDate(key);
  const isOfficial = holidays.some((holiday) => holiday.isOfficial);
  return { isFriday, holidays, isOfficial, isRedDay: isFriday || isOfficial };
};

/** What a day is known for, or null when it has nothing to say. */
const occasionOf = (key: string): DayOccasion | null => {
  const j = parseJalaliKey(key);
  const { holidays, isOfficial, isFriday } = dayFacts(key, j.jy, j.jm, j.jd);
  if (holidays.length === 0 && !isFriday) return null;

  return {
    heading: `${getFullPersianWeekdayName(jalaliToDate(j.jy, j.jm, j.jd))} ${toPersianDigits(j.jd)} ${PERSIAN_MONTH_NAMES[j.jm - 1]}`,
    titles: holidays.map((holiday) => holiday.title),
    isOfficial,
  };
};

/**
 * The days of the selected Jalali month as a quiet, scrollable row. The chosen
 * day is a full pill, holidays keep their red letter, days with a task carry a
 * small dot, and every day explains itself — Gregorian and Hijri date included,
 * with a way to add a task — in a card on hover or keyboard focus.
 */
export const MonthDayStrip: React.FC<MonthDayStripProps> = ({
  selectedDateKey,
  onSelectDate,
  datesWithTasks,
  onAddTask,
}) => {
  const j = parseJalaliKey(selectedDateKey);
  const monthLength = getJalaliMonthLength(j.jy, j.jm);
  const todayKey = getTodayJalaliKey();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const closeTimer = useRef<number | null>(null);
  const dragRef = useRef<{ startX: number; startLeft: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [tip, setTip] = useState<DayTip | null>(null);
  /* The soft-motion themes let the card leave before it is removed. */
  const [tipClosing, setTipClosing] = useState(false);
  const softMotion = () => isSoftMotionTheme(document.documentElement.dataset.theme);

  /* The row pans like a canvas: press anywhere on the days and drag. A drag
     must never also count as choosing a day, so the click that follows a real
     drag is swallowed once. */
  const beginDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    dragRef.current = { startX: event.clientX, startLeft: scroller.scrollLeft, moved: false };
  };

  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    const scroller = scrollerRef.current;
    if (!state || !scroller) return;
    const delta = event.clientX - state.startX;
    if (!state.moved) {
      if (Math.abs(delta) < 3) return;
      state.moved = true;
      try {
        scroller.setPointerCapture(event.pointerId);
      } catch {
        /* A pointer that is already gone still pans through its moves. */
      }
      closeTip(true);
    }
    /* The row is RTL, so its scroll origin sits at the right: dragging the
       days to the right walks forward in the month. */
    scroller.scrollLeft = state.startLeft - delta;
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    const scroller = scrollerRef.current;
    dragRef.current = null;
    if (scroller?.hasPointerCapture(event.pointerId)) {
      scroller.releasePointerCapture(event.pointerId);
    }
    if (state?.moved) {
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 60);
    }
  };

  /* Where the pill sits inside the row. The row is RTL, so its start (the
     first days of the month) is on the right; a third of the way in keeps
     yesterday behind it and the coming days in front, instead of the pill
     being pinned to one end. */
  const placedMonthRef = useRef<string | null>(null);

  useEffect(() => {
    const chip = selectedRef.current;
    const scroller = scrollerRef.current;
    if (!chip || !scroller) return;

    const chipRect = chip.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const width = scrollerRect.width;
    if (!width) return;

    const rtl = getComputedStyle(scroller).direction === 'rtl';
    const chipCenter = chipRect.left + chipRect.width / 2;
    /* Distance of the pill from the row's start edge, whatever the direction. */
    const fromStart = rtl ? scrollerRect.right - chipCenter : chipCenter - scrollerRect.left;
    const fraction = fromStart / width;

    const monthId = `${j.jy}-${j.jm}`;
    const monthChanged = placedMonthRef.current !== monthId;
    placedMonthRef.current = monthId;

    /* A pill that is already comfortably in view must not jump: month changes
       and pills drifting toward an edge are the two cases worth moving for. */
    if (!monthChanged && fraction >= 0.14 && fraction <= 0.72) return;

    const delta = width / 3 - fromStart;
    if (Math.abs(delta) < 2) return;
    scroller.scrollBy({ left: delta, behavior: 'auto' });
  }, [selectedDateKey, j.jy, j.jm]);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  /** Takes the card away: instantly in the older themes, with an exit in the
      soft ones. Nothing waits on a timer the person can feel. */
  const closeTip = (immediate = false) => {
    cancelClose();
    if (immediate || !softMotion()) {
      setTip(null);
      setTipClosing(false);
      return;
    }
    setTipClosing(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setTip(null);
      setTipClosing(false);
    }, 150);
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      closeTip();
    }, 140);
  };

  /* A wheel or a trackpad swipe over the row pans it the same way a drag does
     (both axes count: a sideways swipe moves the days too). The listener is
     native and non-passive so the page behind the row does not scroll. */
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const line = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientWidth : 1;
      const delta = (sideways ? -event.deltaX : event.deltaY) * line;
      if (!delta) return;
      if (scroller.scrollWidth <= scroller.clientWidth) return;
      event.preventDefault();
      closeTip(true);
      /* The row is RTL: scrolling forward means walking scrollLeft negative. */
      scroller.scrollLeft -= delta;
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => cancelClose, []);

  const openTip = (key: string, anchor: HTMLElement) => {
    cancelClose();
    setTipClosing(false);
    const rect = anchor.getBoundingClientRect();
    /* Stay inside the strip, not just the window: the card should never drift
       over the panel next to it when the day sits at the row's edge. */
    const strip = scrollerRef.current?.getBoundingClientRect();
    const lower = (strip ? strip.left : 8) + 8;
    const upper = Math.max(lower, (strip ? strip.right : window.innerWidth - 8) - TIP_WIDTH - 8);
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - TIP_WIDTH / 2, lower),
      Math.max(upper, lower)
    );
    /* Below the day by default, so a preview never covers the day's title;
       only a day near the bottom of the window opens its card upward. */
    const above = rect.bottom + 120 > window.innerHeight;
    setTip({ key, left, top: above ? rect.top - 8 : rect.bottom + 8, above });
  };

  /* The card is dismissable by Escape, by scrolling, and by leaving the day. */
  useEffect(() => {
    if (!tip) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTip(null);
    };
    const dismiss = () => setTip(null);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [tip]);

  const days = Array.from({ length: monthLength }, (_, index) => {
    const day = index + 1;
    const key = formatJalaliKey({ jy: j.jy, jm: j.jm, jd: day });
    const weekday = PERSIAN_WEEKDAY_SHORT_NAMES[getIranianDayOfWeek(jalaliToDate(j.jy, j.jm, day))];
    const { holidays, isOfficial, isRedDay } = dayFacts(key, j.jy, j.jm, day);
    return {
      day,
      key,
      weekday,
      isRedDay,
      hasOccasion: holidays.length > 0,
      isOfficial,
      hasTask: Boolean(datesWithTasks?.has(key)),
      isSelected: key === selectedDateKey,
      isToday: key === todayKey,
    };
  });

  const caption = (() => {
    const occasion = occasionOf(selectedDateKey);
    if (!occasion || occasion.titles.length === 0) return '';
    return `${occasion.heading} · ${occasion.isOfficial ? 'تعطیل · ' : ''}${occasion.titles.join(' · ')}`;
  })();

  const tipOccasion = tip ? occasionOf(tip.key) : null;
  const tipJalali = tip ? parseJalaliKey(tip.key) : null;
  const tipDate = tipJalali ? jalaliToDate(tipJalali.jy, tipJalali.jm, tipJalali.jd) : null;
  const tipHijri = tipDate ? hijriLabel(tipDate) : '';

  return (
    <div className="mt-4 w-full">
      <div
        ref={scrollerRef}
        role="group"
        aria-label="روزهای ماه"
        onMouseLeave={scheduleClose}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className="no-scrollbar flex w-full cursor-grab items-stretch gap-0.5 overflow-x-auto px-4 py-1 active:cursor-grabbing"
      >
        {days.map((day) => (
          <button
            key={day.key}
            ref={day.isSelected ? selectedRef : undefined}
            type="button"
            onClick={() => {
              if (suppressClick.current) return;
              setTip(null);
              onSelectDate(day.key);
            }}
            onMouseEnter={(event) => openTip(day.key, event.currentTarget)}
            onMouseLeave={scheduleClose}
            onFocus={(event) => openTip(day.key, event.currentTarget)}
            onBlur={scheduleClose}
            aria-pressed={day.isSelected}
            data-holiday={day.isRedDay ? 'true' : undefined}
            aria-describedby={tip?.key === day.key ? 'day-occasion-tip' : undefined}
            aria-label={`${toPersianDigits(day.day)} ${day.weekday}${
              day.isOfficial ? '، تعطیل رسمی' : ''
            }${day.hasOccasion ? '، دارای مناسبت' : ''}${day.hasTask ? '، دارای کار' : ''}`}
            style={{ borderRadius: 9999 }}
            className={cn(
              'relative flex h-[68px] w-[52px] shrink-0 select-none flex-col items-center justify-center gap-1 pb-1 transition-colors',
              day.isSelected && day.isRedDay
                ? 'bg-destructive text-white ring-1 ring-destructive/40 hover:bg-destructive/90'
                : day.isSelected
                ? 'bg-secondary ring-1 ring-border/70'
                : 'hover:bg-foreground/[0.04]'
            )}
          >
            <span
              className={cn(
                'text-[11px] font-semibold leading-3.5 transition-colors',
                day.isSelected && day.isRedDay
                  ? 'text-white/90'
                  : day.isRedDay
                  ? 'text-destructive/80'
                  : day.isSelected
                    ? 'text-foreground/75'
                    : 'text-muted-foreground/70'
              )}
            >
              {day.weekday}
            </span>
            <span
              className={cn(
                'text-[18px] font-bold leading-5 transition-colors',
                day.isSelected && day.isRedDay
                  ? 'text-white'
                  : day.isRedDay
                  ? 'text-destructive'
                  : day.isSelected || day.isToday
                    ? 'text-foreground'
                    : 'text-muted-foreground'
              )}
            >
              {toPersianDigits(day.day)}
            </span>

            {day.hasOccasion || day.hasTask ? (
              <span
                aria-hidden="true"
                className="absolute bottom-[5px] flex items-center gap-[3px]"
              >
                {day.hasOccasion ? (
                  <span
                    className={cn(
                      'size-[3px] rounded-full',
                      day.isSelected && day.isRedDay
                        ? 'bg-white/90'
                        : day.isOfficial
                        ? 'bg-destructive/80'
                        : 'bg-muted-foreground/40'
                    )}
                  />
                ) : null}
                {day.hasTask ? (
                  <span
                    className={cn(
                      'size-[3px] rounded-full',
                      day.isSelected && day.isRedDay ? 'bg-white/80' : 'bg-muted-foreground/60'
                    )}
                  />
                ) : null}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {caption ? (
        <p className="mt-1 h-5 truncate px-4 text-[11.5px] leading-5 text-muted-foreground">
          {caption}
        </p>
      ) : null}

      {tip && tipJalali && tipDate
        ? createPortal(
            <div
              role="tooltip"
              id="day-occasion-tip"
              dir="rtl"
              style={{
                position: 'fixed',
                left: tip.left,
                top: tip.top,
                width: TIP_WIDTH,
                transform: tip.above ? 'translateY(-100%)' : undefined,
                zIndex: 900,
              }}
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
            >
              <div
                className={cn(
                  'rounded-2xl border border-border/70 bg-card p-2.5 text-right shadow-xl',
                  tipClosing ? 'day-tip-closing' : 'day-tip-surface'
                )}
              >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11.5px] leading-5 text-foreground">
                    {getFullPersianWeekdayName(tipDate)} {toPersianDigits(tipJalali.jd)}{' '}
                    {PERSIAN_MONTH_NAMES[tipJalali.jm - 1]}
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-4 text-subtle">
                    {gregorianLabel(tipDate)}
                    {tipHijri ? ` · ${tipHijri}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  title="افزودن کار"
                  aria-label="افزودن کار"
                  onClick={() => {
                    const key = tip.key;
                    setTip(null);
                    onAddTask?.(key);
                  }}
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary/70 text-foreground transition-colors hover:bg-secondary"
                >
                  <Plus className="size-4" />
                </button>
              </div>

              {tipOccasion && (tipOccasion.titles.length > 0 || tipOccasion.isOfficial) ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {tipOccasion.isOfficial ? (
                    <span className="rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                      تعطیل
                    </span>
                  ) : null}
                  {tipOccasion.titles.map((title) => (
                    <span key={title} className="text-[11px] leading-5 text-muted-foreground">
                      {title}
                    </span>
                  ))}
                </div>
              ) : null}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
};
