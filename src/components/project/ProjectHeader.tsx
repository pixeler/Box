import React, { useMemo, useState } from 'react';
import type { Box } from '@/types/models';
import { boxRepo } from '@/repositories';
import { toast } from '@/lib/toast';
import { toPersianDigits } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import { BoxThumbnail } from '@/components/boxes/BoxThumbnail';
import {
  RiCheckLine,
  RiLightbulbLine,
  RiPauseCircleLine,
  RiPlayCircleLine,
  RiSettings3Line,
} from '@remixicon/react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { BoxStatus } from '@/types/models';
import {
  kindLabel,
  projectProgressOf,
  statusLabel,
  type ProjectProgress,
} from '@/lib/projectProgress';
import type { Task } from '@/types/models';

interface ProjectHeaderProps {
  box: Box;
  boxes: Box[];
  tasks: Task[];
  onChanged: () => void | Promise<void>;
  onEdit: () => void;
}

const ProgressRing: React.FC<{ percent: number | null; done: number; total: number }> = ({
  percent,
  done,
  total,
}) => {
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const value = percent ?? 0;

  return (
    <div className="relative flex size-[46px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 44 44" className="absolute inset-0 size-full -rotate-90">
        <circle cx="22" cy="22" r={radius} fill="none" strokeWidth="3.5" className="stroke-foreground/10" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (circumference * value) / 100}
          className={cn(
            'transition-[stroke-dashoffset] duration-500',
            value >= 100 ? 'stroke-emerald-500' : 'stroke-foreground/70'
          )}
        />
      </svg>
      <span className="text-[11px] font-semibold tabular-nums text-foreground">
        {percent === null ? '—' : toPersianDigits(percent)}
      </span>
      <span className="sr-only">
        {toPersianDigits(done)} از {toPersianDigits(total)} کار
      </span>
    </div>
  );
};

/**
 * The strip above a project's tabs: what it is, how far it has come, and the one
 * control worth having at hand (its status). Everything else lives in the box
 * editor so the page stays as quiet as the notes page.
 */
export const ProjectHeader: React.FC<ProjectHeaderProps> = ({
  box,
  boxes,
  tasks,
  onChanged,
  onEdit,
}) => {
  const [manualDraft, setManualDraft] = useState<string | null>(null);
  const progress: ProjectProgress = useMemo(
    () => projectProgressOf(box, tasks, boxes),
    [box, tasks, boxes]
  );

  const patch = async (value: Partial<Box>) => {
    try {
      await boxRepo.update(box.id, value);
      await onChanged();
    } catch (error) {
      console.error('Failed to update the project:', error);
      toast.error('ذخیرهٔ تغییر انجام نشد');
    }
  };

  const statusItems: Array<{ id: BoxStatus; label: string }> = [
    { id: 'idea', label: 'ایده' },
    { id: 'active', label: 'در جریان' },
    { id: 'paused', label: 'متوقف' },
    { id: 'done', label: 'تمام‌شده' },
  ];

  const commitManual = async () => {
    if (manualDraft === null) return;
    const value = Number(manualDraft);
    setManualDraft(null);
    if (!Number.isFinite(value)) return;
    await patch({
      progress_mode: 'manual',
      manual_progress: Math.max(0, Math.min(100, Math.round(value))),
    });
  };

  const isManual = box.progress_mode === 'manual';

  return (
    <section
      aria-label={`پروژه ${box.title}`}
      className="rounded-2xl border border-border/60 bg-card/60 p-3.5 sm:p-4"
    >
      <div className="flex items-start gap-3">
        <BoxThumbnail box={box} size="sm" className="mt-0.5" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="min-w-0 truncate text-[13.5px] font-semibold text-foreground">
              {box.title}
            </h2>
            <span className="rounded-full bg-foreground/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {kindLabel(box.kind)}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  title="تغییر وضعیت"
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                    box.status === 'paused'
                      ? 'bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-400'
                      : box.status === 'done'
                        ? 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400'
                        : box.status === 'idea'
                          ? 'bg-foreground/[0.07] text-muted-foreground hover:bg-foreground/10'
                          : 'bg-sky-500/10 text-sky-700 hover:bg-sky-500/15 dark:text-sky-400'
                  )}
                >
                  {box.status === 'paused' ? (
                    <RiPlayCircleLine className="size-3" />
                  ) : box.status === 'done' ? (
                    <RiCheckLine className="size-3" />
                  ) : box.status === 'idea' ? (
                    <RiLightbulbLine className="size-3" />
                  ) : (
                    <RiPauseCircleLine className="size-3" />
                  )}
                  {statusLabel(box.status)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={4} className="w-32 p-1">
                {statusItems.map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onClick={() => void patch({ status: item.id })}
                    className="text-[11.5px]"
                  >
                    <span className="flex-1">{item.label}</span>
                    {(box.status ?? 'active') === item.id && (
                      <RiCheckLine className="size-3.5" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
            {toPersianDigits(progress.done)} انجام‌شده
            {' · '}
            {toPersianDigits(progress.open)} باز
            {isManual && ' · درصد دستی'}
          </p>

          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-foreground/10">
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-500',
                  (progress.percent ?? 0) >= 100 ? 'bg-emerald-500' : 'bg-foreground/60'
                )}
                style={{ width: `${progress.percent ?? 0}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setManualDraft(String(progress.percent ?? 0))}
              title={isManual ? 'تغییر درصد دستی' : 'ثبت درصد دستی به‌جای محاسبهٔ خودکار'}
              className="shrink-0 rounded px-1 text-[10px] text-muted-foreground underline decoration-dotted underline-offset-2 transition-colors hover:text-foreground"
            >
              {isManual ? 'درصد دستی' : 'ثبت دستی'}
            </button>
          </div>

          {manualDraft !== null && (
            <form
              className="mt-2 flex items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                void commitManual();
              }}
            >
              <input
                type="number"
                min={0}
                max={100}
                autoFocus
                value={manualDraft}
                onChange={(event) => setManualDraft(event.target.value)}
                aria-label="درصد پیشرفت دستی"
                className="h-7 w-16 rounded-md border border-border/70 bg-background px-2 text-[11px] tabular-nums text-foreground outline-none focus:border-foreground/30"
              />
              <button
                type="submit"
                className="flex h-7 items-center gap-1 rounded-md bg-foreground px-2 text-[10.5px] font-medium text-background"
              >
                <RiCheckLine className="size-3" />
                ثبت
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualDraft(null);
                  void patch({ progress_mode: 'auto', manual_progress: undefined });
                }}
                className="text-[10.5px] text-muted-foreground underline underline-offset-2"
              >
                خودکار
              </button>
            </form>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <ProgressRing percent={progress.percent} done={progress.done} total={progress.total} />
          <button
            type="button"
            onClick={onEdit}
            aria-label="تنظیمات پروژه"
            title="تنظیمات پروژه"
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <RiSettings3Line className="size-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
