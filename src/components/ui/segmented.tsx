import React from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedItem<T extends string> {
  value: T;
  /** Omitted for an icon-only item; `ariaLabel` then names it. */
  label?: string;
  icon?: React.ElementType;
  ariaLabel?: string;
  /** Hover hint for an icon-only item. */
  title?: string;
  badge?: React.ReactNode;
}

/** The shared pill track, also used by the week stepper that sits beside a segment. */
export const segmentedTrackClass =
  'flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-secondary/70 p-0.5';

interface SegmentedProps<T extends string> {
  items: readonly SegmentedItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for a screen reader, e.g. «نحوه نمایش یادداشت‌ها». */
  ariaLabel: string;
  /** `pill` on a tinted track, `boxed` with a hairline border. */
  variant?: 'pill' | 'boxed';
  className?: string;
}

/**
 * The one segmented control: view switches, theme pickers and the quick-add
 * mode all render this, so a group of exclusive options looks the same on
 * every screen and in both themes.
 */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'pill',
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        variant === 'pill'
          ? segmentedTrackClass
          : 'flex h-8 shrink-0 items-center gap-0.5 rounded-lg border border-border/60 bg-muted/40 p-0.5',
        className
      )}
    >
      {items.map((item) => {
        const active = value === item.value;
        const Icon = item.icon;
        const iconOnly = !item.label;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            aria-pressed={active}
            aria-label={item.ariaLabel ?? item.label}
            title={item.title}
            className={cn(
              'flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
              variant === 'pill' ? 'rounded-full' : 'rounded-[6px]',
              iconOnly ? 'w-7' : 'px-2.5',
              active
                ? 'bg-card text-foreground shadow-sm ring-1 ring-border/60'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {Icon ? <Icon className="size-3.5 shrink-0" /> : null}
            {item.label ? <span>{item.label}</span> : null}
            {item.badge !== undefined ? (
              <span className="text-[10px] tabular-nums opacity-70">{item.badge}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
