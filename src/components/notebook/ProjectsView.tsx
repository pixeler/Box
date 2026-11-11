import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Box, BoxStatus, Task } from '@/types/models';
import { useNotebook } from './NotebookContext';
import { BoxThumbnail } from '@/components/boxes/BoxThumbnail';
import { CreateBoxSheet } from '@/components/boxes/CreateBoxSheet';
import { taskRepo } from '@/repositories';
import { navigate } from '@/lib/router';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { formatNoteDate } from './noteTheme';
import { cn } from '@/lib/utils';
import {
  kindLabel,
  projectProgressOf,
  statusLabel,
  type ProjectProgress,
} from '@/lib/projectProgress';
import { toPersianDigits } from '@/lib/jalali';
import { RiAddLine, RiFlagLine, RiStackLine } from '@remixicon/react';

type StatusFilter = 'all' | BoxStatus;

const FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'active', label: 'در جریان' },
  { id: 'idea', label: 'ایده' },
  { id: 'paused', label: 'متوقف' },
  { id: 'done', label: 'تمام‌شده' },
];

const STATUS_DOT: Record<BoxStatus, string> = {
  idea: 'bg-muted-foreground/50',
  active: 'bg-sky-500',
  paused: 'bg-amber-500',
  done: 'bg-emerald-500',
};

const ProgressRing: React.FC<{ progress: ProjectProgress }> = ({ progress }) => {
  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const value = progress.percent ?? 0;

  return (
    <div className="relative flex size-10 shrink-0 items-center justify-center">
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90">
        <circle cx="20" cy="20" r={radius} fill="none" strokeWidth="3" className="stroke-foreground/10" />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (circumference * value) / 100}
          className={cn(
            'transition-[stroke-dashoffset] duration-500',
            value >= 100 ? 'stroke-emerald-500' : 'stroke-foreground/60'
          )}
        />
      </svg>
      <span className="text-[10px] font-semibold tabular-nums text-foreground">
        {progress.percent === null ? '—' : toPersianDigits(progress.percent)}
      </span>
    </div>
  );
};

interface ProjectCard {
  box: Box;
  progress: ProjectProgress;
}

const ProjectTile: React.FC<{ card: ProjectCard; onOpen: () => void }> = ({ card, onOpen }) => {
  const { box, progress } = card;
  const status = box.status ?? 'active';
  const isGoal = box.kind === 'goal';
  const Icon = isGoal ? RiFlagLine : RiStackLine;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full flex-col rounded-2xl border border-border/60 bg-card/50 p-3.5 text-right outline-none transition-all duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-card hover:shadow-[0_12px_32px_-18px_rgba(0,0,0,0.45)] focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            'flex size-[60px] shrink-0 items-center justify-center rounded-xl bg-foreground/[0.035] transition-colors group-hover:bg-foreground/[0.055]',
            isGoal && 'bg-amber-500/[0.08] group-hover:bg-amber-500/[0.12]'
          )}
        >
          <BoxThumbnail box={box} size="sm" className="scale-110" />
        </span>

        <div className="min-w-0 flex-1 pt-0.5">
          <p className="flex items-center gap-1 text-[10px] font-medium text-subtle">
            <Icon className="size-3" />
            {kindLabel(box.kind)}
            <span aria-hidden="true" className="px-0.5 text-muted-foreground/30">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <span className={cn('size-1.5 rounded-full', STATUS_DOT[status])} />
              {statusLabel(status)}
            </span>
          </p>
          <h3 className="mt-1 line-clamp-2 text-[13px] font-semibold leading-5 text-foreground">
            {box.title}
          </h3>
          <p className="mt-0.5 text-[10.5px] text-muted-foreground">
            {progress.total === 0
              ? 'هنوز کاری ندارد'
              : `${toPersianDigits(progress.done)} از ${toPersianDigits(progress.total)} کار انجام شده`}
          </p>
        </div>

        <ProgressRing progress={progress} />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/[0.07]">
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-500',
              progress.percent !== null && progress.percent >= 100
                ? 'bg-emerald-500/80'
                : isGoal
                  ? 'bg-amber-500/75'
                  : 'bg-sky-500/70'
            )}
            style={{ width: `${progress.percent ?? 0}%` }}
          />
        </div>
        <span className="shrink-0 text-[10px] font-medium tabular-nums text-foreground">
          {progress.percent === null ? 'بدون کار' : `${toPersianDigits(progress.percent)}٪`}
        </span>
      </div>

      <p className="mt-2 text-[10px] text-subtle">
        {box.updated_at ? `آخرین تغییر ${formatNoteDate(box.updated_at)}` : 'تازه ساخته شده'}
      </p>
    </button>
  );
};

/**
 * The progress overview: every project and goal in one gallery, with the status
 * filter that matters when the list grows. The folder tree stays a browser.
 */
export const ProjectsView: React.FC = () => {
  const { boxes, loadData } = useNotebook();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [createOpen, setCreateOpen] = useState(false);

  const reloadTasks = useCallback(async () => {
    try {
      setTasks(await taskRepo.list());
    } catch (error) {
      console.error('Failed to load the projects:', error);
    }
  }, []);

  useEffect(() => {
    void reloadTasks();
    const refresh = () => void reloadTasks();
    window.addEventListener('task-updated', refresh);
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener('task-updated', refresh);
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
    };
  }, [reloadTasks]);

  const cards = useMemo<ProjectCard[]>(
    () =>
      boxes
        .filter((box) => box.kind === 'project' || box.kind === 'goal')
        .sort((a, b) => {
          const weight = (box: Box) =>
            box.status === 'done' ? 2 : box.status === 'paused' ? 1 : 0;
          const delta = weight(a) - weight(b);
          if (delta !== 0) return delta;
          return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
        })
        .map((box) => ({ box, progress: projectProgressOf(box, tasks, boxes) })),
    [boxes, tasks]
  );

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      all: cards.length,
      idea: 0,
      active: 0,
      paused: 0,
      done: 0,
    };
    cards.forEach(({ box }) => {
      map[(box.status ?? 'active') as BoxStatus] += 1;
    });
    return map;
  }, [cards]);

  const average = useMemo(() => {
    const measured = cards.filter(({ progress }) => progress.percent !== null);
    if (!measured.length) return null;
    const sum = measured.reduce((total, { progress }) => total + (progress.percent ?? 0), 0);
    return Math.round(sum / measured.length);
  }, [cards]);

  const visibleCards = useMemo(
    () =>
      filter === 'all'
        ? cards
        : cards.filter(({ box }) => (box.status ?? 'active') === filter),
    [cards, filter]
  );

  const openBox = (id: string) =>
    navigate({ tab: 'notebook', folderId: id, noteId: null, section: null });

  return (
    <div className="flex h-full w-full select-none flex-col overflow-hidden font-sans" dir="rtl">
      <div className="w-full shrink-0 px-5 pt-10 sm:px-6 sm:pt-12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-medium tracking-wide text-subtle">فضای کار</p>
            <h1 className="mt-0.5 font-darvish text-[22px] font-semibold leading-8 text-foreground sm:text-[24px]">
              پروژه‌ها
            </h1>
            <p className="mt-1 text-[12px] leading-6 text-subtle">
              {cards.length === 0
                ? 'هر پروژه و هدف، با پیشرفتش'
                : [
                    `${toPersianDigits(cards.length)} پروژه و هدف`,
                    average !== null ? `میانگین پیشرفت ${toPersianDigits(average)}٪` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3 text-[12px] font-medium text-background outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RiAddLine className="size-4" />
            پروژه جدید
          </button>
        </div>

        {cards.length > 0 && (
          <div
            role="tablist"
            aria-label="فیلتر وضعیت پروژه‌ها"
            className="mt-4 flex flex-wrap items-center gap-1.5"
          >
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    'flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] transition-colors',
                    active
                      ? 'border-foreground/15 bg-foreground text-background'
                      : 'border-transparent text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground'
                  )}
                >
                  {item.label}
                  <span
                    className={cn(
                      'text-[10px] tabular-nums',
                      active ? 'text-background/70' : 'text-subtle'
                    )}
                  >
                    {toPersianDigits(counts[item.id])}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        <div className="mx-auto w-full px-5 pb-24 pt-5 sm:px-6">
          {cards.length === 0 ? (
            <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-bl from-secondary/70 via-card/40 to-transparent px-6 py-12 text-center">
              <img
                src="/Boxs/Box 2.png"
                alt=""
                className="mx-auto size-24 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.18)]"
              />
              <p className="mt-4 text-[13.5px] font-semibold text-foreground">
                هنوز پروژه یا هدفی نساخته‌ای.
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-6 text-muted-foreground">
                کارها و یادداشت‌ها را داخل یک پروژه بگذار؛ پیشرفت خودکار همین‌جا بالا می‌رود.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border/70 bg-background px-3 text-[12px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <RiAddLine className="size-3.5" />
                ساخت پروژه
              </button>
            </div>
          ) : visibleCards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/70 px-5 py-10 text-center">
              <p className="text-[12.5px] text-muted-foreground">
                پروژه‌ای با این وضعیت نیست.
              </p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-2 text-[11.5px] text-foreground underline decoration-border underline-offset-4"
              >
                نمایش همه
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(264px,1fr))] gap-3">
              {visibleCards.map((card) => (
                <ProjectTile
                  key={card.box.id}
                  card={card}
                  onOpen={() => openBox(card.box.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <CreateBoxSheet
        isOpen={createOpen}
        defaultKind="project"
        parentId={null}
        onClose={() => setCreateOpen(false)}
        onSaved={(box) => {
          setCreateOpen(false);
          void (async () => {
            await loadData();
            openBox(box.id);
          })();
        }}
      />
    </div>
  );
};
