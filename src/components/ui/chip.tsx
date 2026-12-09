import React from 'react';
import { cn } from '@/lib/utils';

interface ChipProps {
  children: React.ReactNode;
  /** Turns the chip on. A filter chip without an onClick is a plain label. */
  active?: boolean;
  onClick?: () => void;
  icon?: React.ElementType;
  /** A small number beside the label, such as a count. */
  count?: React.ReactNode;
  /** `solid` is the filter row; `outline` the compact toggles inside a popover. */
  variant?: 'solid' | 'outline';
  /** Extra classes for a tinted tag chip; they win over the default colours. */
  toneClassName?: string;
  className?: string;
}

/**
 * The one filter chip. The note gallery, the box toolbar and the upcoming
 * header all toggled a rounded label with their own colours before; they now
 * share this.
 */
export const Chip: React.FC<ChipProps> = ({
  children,
  active = false,
  onClick,
  icon: Icon,
  count,
  variant = 'solid',
  toneClassName,
  className,
}) => {
  const classes = cn(
    'inline-flex shrink-0 items-center gap-1.5 font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
    variant === 'solid'
      ? 'h-7 rounded-full px-3 text-[11.5px]'
      : 'rounded-full border px-2.5 py-0.5 text-[11px]',
    variant === 'solid'
      ? active
        ? 'bg-foreground text-background'
        : 'bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground'
      : active
        ? 'border-ring bg-secondary text-foreground'
        : 'border-border/60 text-muted-foreground hover:text-foreground',
    onClick && 'cursor-pointer',
    !active && toneClassName,
    className
  );

  if (!onClick) {
    return (
      <span className={classes}>
        {Icon ? <Icon className="size-3.5 shrink-0 opacity-75" /> : null}
        <span>{children}</span>
        {count !== undefined ? (
          <span className="text-[10px] tabular-nums opacity-70">{count}</span>
        ) : null}
      </span>
    );
  }

  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={classes}>
      {Icon ? <Icon className="size-3.5 shrink-0 opacity-75" /> : null}
      <span>{children}</span>
      {count !== undefined ? (
        <span className="text-[10px] tabular-nums opacity-70">{count}</span>
      ) : null}
    </button>
  );
};
