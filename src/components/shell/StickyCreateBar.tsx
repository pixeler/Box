import React from 'react';
import {
  CalendarPlus,
  CheckSquare,
  FileText,
  Flame,
} from 'lucide-react';
import type { CaptureTab } from '@/components/capture/QuickCaptureInput';
import { cn } from '@/lib/utils';

interface StickyCreateBarProps {
  onCreate: (tab: CaptureTab) => void;
  hidden?: boolean;
  className?: string;
}

const ITEMS: Array<{
  tab: CaptureTab;
  label: string;
  icon: React.ElementType;
  accentClass: string;
}> = [
  {
    tab: 'task',
    label: 'کار',
    icon: CheckSquare,
    accentClass: 'hover:text-primary',
  },
  {
    tab: 'note',
    label: 'یادداشت',
    icon: FileText,
    accentClass: 'hover:text-amber-500',
  },
  {
    tab: 'event',
    label: 'رویداد',
    icon: CalendarPlus,
    accentClass: 'hover:text-sky-500',
  },
  {
    tab: 'habit',
    label: 'عادت',
    icon: Flame,
    accentClass: 'hover:text-orange-500',
  },
];

/**
 * Woday-inspired floating bottom capsule for unified creation of
 * Task / Note / Event / Habit from any desktop/tablet view.
 */
export const StickyCreateBar: React.FC<StickyCreateBarProps> = ({
  onCreate,
  hidden = false,
  className,
}) => {
  if (hidden) return null;

  return (
    <div
      dir="rtl"
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-4 z-40 hidden justify-center px-4 md:flex',
        className
      )}
    >
      <div
        role="toolbar"
        aria-label="افزودن سریع"
        className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-border/75 bg-card/92 px-1.5 py-1 shadow-lg backdrop-blur-md"
      >
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.tab}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-box-new-item', item.tab);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onCreate(item.tab)}
              title={`کلیک یا کشیدن برای افزودن ${item.label}`}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-secondary/80 cursor-pointer',
                item.accentClass
              )}
            >
              <Icon className="size-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
