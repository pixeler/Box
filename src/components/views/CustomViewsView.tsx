import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Columns3,
  Filter,
  LayoutGrid,
  List,
  Plus,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import type {
  Box,
  CustomView,
  CustomViewGroupBy,
  CustomViewLayout,
  CustomViewSortField,
  Tag,
  Task,
} from '@/types/models';
import { boxRepo, tagRepo, taskRepo } from '@/repositories';
import { DATA_CHANGED_EVENT } from '@/lib/ai/refresh';
import { toPersianDigits } from '@/lib/jalali';
import {
  applyCustomViewToTasks,
  createCustomView,
  CUSTOM_VIEW_TEMPLATES,
  CUSTOM_VIEWS_CHANGED_EVENT,
  deleteCustomView,
  GROUP_BY_OPTIONS,
  groupTasksByView,
  LAYOUT_OPTIONS,
  listCustomViews,
  updateCustomView,
} from '@/lib/customViews';
import { cn } from '@/lib/utils';

interface CustomViewsViewProps {
  onOpenTask?: (task: Task) => void;
  dataVersion?: number;
}

const LAYOUT_ICONS: Record<CustomViewLayout, React.ElementType> = {
  cards: LayoutGrid,
  list: List,
  table: Table2,
  board: Columns3,
};

export const CustomViewsView: React.FC<CustomViewsViewProps> = ({
  onOpenTask,
  dataVersion = 0,
}) => {
  const [views, setViews] = useState<CustomView[]>([]);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const loadAll = useCallback(async () => {
    const [allViews, allTasks, allBoxes, allTags] = await Promise.all([
      listCustomViews(),
      taskRepo.list(),
      boxRepo.list(),
      tagRepo.listAll(),
    ]);
    setViews(allViews);
    setTasks(allTasks);
    setBoxes(allBoxes);
    setTags(allTags);
    setActiveViewId((curr) =>
      curr && allViews.some((v) => v.id === curr) ? curr : allViews[0]?.id ?? null
    );
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, dataVersion]);

  useEffect(() => {
    const refresh = () => void loadAll();
    window.addEventListener('task-updated', refresh);
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener(CUSTOM_VIEWS_CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener('task-updated', refresh);
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener(CUSTOM_VIEWS_CHANGED_EVENT, refresh);
    };
  }, [loadAll]);

  const activeView = useMemo(
    () => views.find((v) => v.id === activeViewId) ?? views[0] ?? null,
    [views, activeViewId]
  );

  const boxMap = useMemo(() => new Map(boxes.map((b) => [b.id, b])), [boxes]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const filteredTasks = useMemo(
    () => (activeView ? applyCustomViewToTasks(tasks, activeView) : []),
    [tasks, activeView]
  );

  const groups = useMemo(
    () =>
      activeView
        ? groupTasksByView(filteredTasks, activeView.groupBy, boxes, tags)
        : [],
    [filteredTasks, activeView, boxes, tags]
  );

  const handlePatchView = async (patch: Partial<CustomView>) => {
    if (!activeView) return;
    setViews((prev) =>
      prev.map((v) => (v.id === activeView.id ? { ...v, ...patch } : v))
    );
    await updateCustomView(activeView.id, patch);
  };

  const handleCreateFromTemplate = async (templateId: string) => {
    const tpl = CUSTOM_VIEW_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const created = await createCustomView(tpl.preset);
    setViews((prev) => [...prev, created]);
    setActiveViewId(created.id);
    setShowTemplates(false);
  };

  const handleDeleteActive = async () => {
    if (!activeView || views.length <= 1) return;
    await deleteCustomView(activeView.id);
    setViews((prev) => {
      const next = prev.filter((v) => v.id !== activeView.id);
      setActiveViewId(next[0]?.id ?? null);
      return next;
    });
  };

  const toggleDone = async (task: Task) => {
    const nextStatus = task.status === 'done' ? 'open' : 'done';
    await taskRepo.update(task.id, { status: nextStatus });
    window.dispatchEvent(new Event('task-updated'));
    window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
  };

  const renderTaskCard = (task: Task) => {
    const done = task.status === 'done';
    const box = task.box_id ? boxMap.get(task.box_id) : undefined;
    return (
      <div
        key={task.id}
        onClick={() => onOpenTask?.(task)}
        className={cn(
          'flex items-start gap-2.5 rounded-xl border p-3 transition-all cursor-pointer',
          done
            ? 'border-border/45 bg-secondary/20 opacity-75'
            : 'border-border/65 bg-card hover:border-border hover:bg-secondary/20'
        )}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleDone(task);
          }}
          className={cn(
            'mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors cursor-pointer',
            done
              ? 'border-primary bg-primary text-primary-foreground'
              : task.priority === 3
                ? 'border-destructive'
                : task.priority === 2
                  ? 'border-amber-500'
                  : 'border-muted-foreground/45 hover:border-primary'
          )}
        >
          {done && <Check className="size-2.5 stroke-[3]" />}
        </button>
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              'truncate text-[13px] font-medium text-foreground',
              done && 'line-through text-muted-foreground'
            )}
          >
            {task.title}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
            {task.due_date && (
              <span className="rounded bg-secondary/75 px-1.5 py-0.5 tabular-nums">
                {toPersianDigits(task.due_date)}
              </span>
            )}
            {box && (
              <span className="rounded bg-secondary/65 px-1.5 py-0.5">{box.title}</span>
            )}
            {task.tag_ids.slice(0, 2).map((tid) => {
              const t = tagMap.get(tid);
              return t ? (
                <span key={tid} className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">
                  #{t.name}
                </span>
              ) : null;
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div dir="rtl" className="mx-auto w-full max-w-[1160px] px-4 pb-32 pt-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-darvish text-[26px] font-semibold leading-9 text-foreground">
            نماهای سفارشی
          </h1>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            هر فیلتر و چیدمان دلخواه را بساز و با{' '}
            <code dir="ltr" className="inline-block rounded bg-secondary px-1.5 py-0.5 text-[11px] font-mono">
              /view
            </code>{' '}
            داخل یادداشت‌ها درج کن
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTemplates((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 cursor-pointer"
        >
          <Plus className="size-4" />
          <span>نمای جدید</span>
        </button>
      </div>

      {/* Template Gallery */}
      {showTemplates && (
        <div className="mt-4 rounded-2xl border border-border/75 bg-card p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
            <Sparkles className="size-4 text-primary" />
            <span>انتخاب از قالب‌های آماده</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {CUSTOM_VIEW_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => void handleCreateFromTemplate(tpl.id)}
                className="flex items-start gap-2.5 rounded-xl border border-border/65 bg-secondary/20 p-3 text-right transition-colors hover:border-primary/50 hover:bg-secondary/45 cursor-pointer"
              >
                <span className="text-lg">{tpl.icon}</span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-foreground">{tpl.title}</div>
                  <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                    {tpl.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Saved View Tabs */}
      <div className="mt-5 flex items-center gap-1.5 overflow-x-auto border-b border-border/60 pb-2">
        {views.map((view) => {
          const active = activeView?.id === view.id;
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => setActiveViewId(view.id)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-secondary text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
              )}
            >
              {view.icon && <span>{view.icon}</span>}
              <span>{view.title}</span>
            </button>
          );
        })}
      </div>

      {/* Woday-style View Config Bar (Layout / Group by / Sort by / Filter) */}
      {activeView && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/65 bg-card/70 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Layout Switcher */}
            <div className="flex items-center gap-0.5 rounded-lg border border-border/60 bg-secondary/40 p-0.5">
              {LAYOUT_OPTIONS.map((opt) => {
                const Icon = LAYOUT_ICONS[opt.id];
                const active = activeView.layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handlePatchView({ layout: opt.id })}
                    className={cn(
                      'flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                      active
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Icon className="size-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Group by */}
            <select
              aria-label="گروه‌بندی"
              value={activeView.groupBy}
              onChange={(e) =>
                void handlePatchView({ groupBy: e.target.value as CustomViewGroupBy })
              }
              className="h-8 rounded-lg border border-border/60 bg-secondary/35 px-2.5 text-[11.5px] font-medium text-foreground outline-none cursor-pointer"
            >
              {GROUP_BY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  گروه‌بندی: {opt.label}
                </option>
              ))}
            </select>

            {/* Sort by */}
            <select
              aria-label="مرتب‌سازی"
              value={activeView.sortBy?.[0]?.field || 'due'}
              onChange={(e) =>
                void handlePatchView({
                  sortBy: [
                    {
                      field: e.target.value as CustomViewSortField,
                      dir: activeView.sortBy?.[0]?.dir || 'asc',
                    },
                  ],
                })
              }
              className="h-8 rounded-lg border border-border/60 bg-secondary/35 px-2.5 text-[11.5px] font-medium text-foreground outline-none cursor-pointer"
            >
              <option value="due">مرتب: تاریخ</option>
              <option value="priority">مرتب: اولویت</option>
              <option value="updated">مرتب: آخرین ویرایش</option>
              <option value="title">مرتب: عنوان</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={cn(
                'flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors cursor-pointer',
                showFilters
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-border/60 bg-secondary/35 text-muted-foreground hover:text-foreground'
              )}
            >
              <Filter className="size-3.5" />
              <span>فیلتر</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
            <span className="tabular-nums">{toPersianDigits(filteredTasks.length)} مورد</span>
            {views.length > 1 && (
              <button
                type="button"
                onClick={() => void handleDeleteActive()}
                title="حذف این نما"
                className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expandable Filter Panel */}
      {activeView && showFilters && (
        <div className="mt-2.5 flex flex-wrap items-center gap-3 rounded-2xl border border-border/65 bg-card p-3 text-[11.5px]">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(activeView.filters.hideCompleted)}
              onChange={(e) =>
                void handlePatchView({
                  filters: { ...activeView.filters, hideCompleted: e.target.checked },
                })
              }
              className="accent-primary"
            />
            <span>مخفی کردن انجام‌شده‌ها</span>
          </label>

          <select
            value={activeView.filters.due || 'all'}
            onChange={(e) =>
              void handlePatchView({
                filters: {
                  ...activeView.filters,
                  due: e.target.value as CustomView['filters']['due'],
                },
              })
            }
            className="h-7 rounded-lg border border-border/60 bg-secondary/30 px-2 outline-none"
          >
            <option value="all">همه تاریخ‌ها</option>
            <option value="overdue">عقب‌افتاده</option>
            <option value="today">امروز</option>
            <option value="tomorrow">فردا</option>
            <option value="this_week">این هفته</option>
            <option value="upcoming">آینده</option>
            <option value="no_date">بدون تاریخ</option>
          </select>

          <select
            value={activeView.filters.boxIds?.[0] || ''}
            onChange={(e) =>
              void handlePatchView({
                filters: {
                  ...activeView.filters,
                  boxIds: e.target.value ? [e.target.value] : undefined,
                },
              })
            }
            className="h-7 rounded-lg border border-border/60 bg-secondary/30 px-2 outline-none"
          >
            <option value="">همه باکس‌ها</option>
            {boxes.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>

          <select
            value={activeView.filters.tagIds?.[0] || ''}
            onChange={(e) =>
              void handlePatchView({
                filters: {
                  ...activeView.filters,
                  tagIds: e.target.value ? [e.target.value] : undefined,
                },
              })
            }
            className="h-7 rounded-lg border border-border/60 bg-secondary/30 px-2 outline-none"
          >
            <option value="">همه برچسب‌ها</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                #{t.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Results Area */}
      {activeView && (
        <div className="mt-5">
          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/75 bg-card/40 p-10 text-center text-[13px] text-muted-foreground">
              هیچ موردی با فیلترهای این نما مطابقت ندارد.
            </div>
          ) : activeView.layout === 'table' ? (
            <div className="overflow-x-auto rounded-2xl border border-border/70 bg-card">
              <table className="w-full border-collapse text-right text-[12.5px]">
                <thead>
                  <tr className="border-b border-border/60 text-[11px] text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">عنوان</th>
                    <th className="px-3 py-2.5 font-medium">تاریخ</th>
                    <th className="px-3 py-2.5 font-medium">وضعیت</th>
                    <th className="px-3 py-2.5 font-medium">باکس</th>
                    <th className="px-3 py-2.5 font-medium">برچسب‌ها</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/45">
                  {filteredTasks.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTask?.(t)}
                      className="transition-colors hover:bg-secondary/25 cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-medium text-foreground">{t.title}</td>
                      <td className="px-3 py-2.5 text-muted-foreground tabular-nums">
                        {t.due_date ? toPersianDigits(t.due_date) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        {t.status === 'done'
                          ? 'انجام‌شده'
                          : t.status === 'in_progress'
                            ? 'در حال انجام'
                            : t.status === 'waiting'
                              ? 'در انتظار'
                              : 'باز'}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        {t.box_id ? boxMap.get(t.box_id)?.title || '—' : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {t.tag_ids.map((tid) => {
                            const tag = tagMap.get(tid);
                            return tag ? (
                              <span
                                key={tid}
                                className="rounded bg-primary/10 px-1.5 py-0.5 text-[10.5px] text-primary"
                              >
                                #{tag.name}
                              </span>
                            ) : null;
                          })}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : activeView.layout === 'board' ? (
            <div className="flex gap-3 overflow-x-auto pb-4">
              {groups.map((g) => (
                <div
                  key={g.key}
                  className="w-[270px] shrink-0 rounded-2xl border border-border/60 bg-secondary/20 p-3"
                >
                  <div className="mb-2.5 flex items-center justify-between text-[12px] font-semibold text-foreground">
                    <span>{g.label}</span>
                    <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10.5px] text-muted-foreground tabular-nums">
                      {toPersianDigits(g.tasks.length)}
                    </span>
                  </div>
                  <div className="space-y-2">{g.tasks.map(renderTaskCard)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {groups.map((g) => (
                <div key={g.key}>
                  {activeView.groupBy !== 'none' && (
                    <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted-foreground">
                      <span>{g.label}</span>
                      <span className="tabular-nums text-[10.5px]">
                        ({toPersianDigits(g.tasks.length)})
                      </span>
                    </div>
                  )}
                  <div
                    className={
                      activeView.layout === 'cards'
                        ? 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3'
                        : 'space-y-1.5'
                    }
                  >
                    {g.tasks.map(renderTaskCard)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
