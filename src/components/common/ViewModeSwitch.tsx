import React from 'react';
import { cn } from '@/lib/utils';

export interface ViewModeSwitchItem<T extends string> {
  key: T;
  label: string;
  icon?: React.ElementType;
  badge?: React.ReactNode;
}

interface ViewModeSwitchProps<T extends string> {
  value: T;
  items: readonly ViewModeSwitchItem<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  /** The bare calendar-style pills used inside a document header. */
  variant?: 'segmented' | 'inline';
}

/** The calendar's quiet segmented switch, shared wherever a view changes. */
export function ViewModeSwitch<T extends string>({
  value,
  items,
  onChange,
  ariaLabel,
  className,
  variant = 'segmented',
}: ViewModeSwitchProps<T>) {
  const inline = variant === 'inline';
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        inline
          ? 'flex h-8 items-center gap-1'
          : 'flex h-8 items-center gap-0.5 rounded-md border border-border/60 p-0.5',
        className
      )}
    >
      {items.map(({ key, label, icon: Icon, badge }) => {
        const isActive = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-pressed={isActive}
            className={cn(
              'flex h-7 items-center justify-center gap-1.5 text-[12px] font-medium transition-colors cursor-pointer',
              inline ? 'rounded-full px-3' : 'rounded-[5px] px-2',
              isActive
                ? inline
                  ? 'bg-foreground text-background shadow-sm'
                  : 'bg-secondary text-foreground'
                : inline
                  ? 'text-muted-foreground hover:text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {Icon && !inline && <Icon className="size-3.5 shrink-0" />}
            <span>{label}</span>
            {badge !== undefined && (
              <span className={cn('text-[9.5px]', isActive && inline ? 'opacity-60' : 'text-subtle')}>
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
