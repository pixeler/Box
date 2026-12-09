import React from 'react';
import { cn } from '@/lib/utils';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Read by a screen reader; the visible label sits beside the switch. */
  label: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const TRACK = {
  sm: { box: 'h-5 w-9', thumb: 'size-4', on: '-translate-x-4' },
  md: { box: 'h-6 w-11', thumb: 'size-5', on: '-translate-x-5' },
};

/**
 * The one switch in the app. Settings, focus sounds and note options all used
 * to draw their own, at three sizes and two on-colours; this keeps a single
 * size pair and one monochrome on-state.
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
  size = 'md',
  className,
}) => {
  const s = TRACK[size];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onChange(!checked);
      }}
      className={cn(
        'relative shrink-0 cursor-pointer rounded-full p-0.5 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40',
        s.box,
        checked ? 'bg-foreground' : 'bg-foreground/15',
        className
      )}
    >
      <span
        className={cn(
          'block rounded-full bg-background shadow-sm transition-transform duration-200',
          s.thumb,
          checked ? s.on : 'translate-x-0'
        )}
      />
    </button>
  );
};
