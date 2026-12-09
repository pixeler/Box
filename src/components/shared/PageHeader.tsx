import React from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: React.ReactNode;
  /** One short line under the title: a date, a count, or what the page is for. */
  description?: React.ReactNode;
  /** A leading icon, placed beside the title on its first line. */
  icon?: React.ReactNode;
  /** Round icon buttons or one segmented control, at the far end of the row. */
  actions?: React.ReactNode;
  /** A toolbar strip under the title row (filters, view switches). */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Every page opens the same way: one title, one muted line under it, and the
 * actions on the other side. The Today view set this, so a new page copies it
 * instead of inventing a size and a weight of its own.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  icon,
  actions,
  children,
  className,
}) => (
  <header className={cn('w-full shrink-0 px-5 pt-8 sm:px-6 sm:pt-10', className)}>
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
      <div className="flex min-w-0 items-start gap-2">
        {icon ? <span className="mt-1.5 shrink-0 text-muted-foreground">{icon}</span> : null}
        <div className="min-w-0">
          <h1 className="truncate font-darvish text-[22px] font-semibold leading-8 tracking-normal text-foreground sm:text-[24px]">
            {title}
          </h1>
          {description ? (
            <p className="mt-0.5 truncate text-[12px] leading-5 text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
      </div>

      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">{actions}</div>
      ) : null}
    </div>

    {children}
  </header>
);

/** The round icon button the headers use, so every page's icons match. */
export const headerIconButtonClass =
  'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-secondary/70 text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40';
