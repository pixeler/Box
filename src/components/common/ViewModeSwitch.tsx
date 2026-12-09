import React from 'react';
import { Segmented, type SegmentedItem } from '@/components/ui/segmented';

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
  /** `inline` is the bare pill row used inside a document header. */
  variant?: 'segmented' | 'inline';
}

/**
 * Kept as a thin wrapper so the calendar and any older caller keep their API,
 * while the control itself is the app's one `Segmented`.
 */
export function ViewModeSwitch<T extends string>({
  value,
  items,
  onChange,
  ariaLabel,
  className,
  variant = 'segmented',
}: ViewModeSwitchProps<T>) {
  const segmentedItems: SegmentedItem<T>[] = items.map((item) => ({
    value: item.key,
    label: item.label,
    icon: item.icon,
    badge: item.badge,
  }));

  return (
    <Segmented
      items={segmentedItems}
      value={value}
      onChange={onChange}
      ariaLabel={ariaLabel}
      variant={variant === 'inline' ? 'pill' : 'boxed'}
      className={className}
    />
  );
}
