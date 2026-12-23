import { db } from '@/lib/db/dexie';
import type {
  Box,
  CustomView,
  CustomViewGroupBy,
  CustomViewLayout,
  CustomViewSortField,
  ItemStatus,
  Tag,
  Task,
} from '@/types/models';
import { addJalaliDays, getTodayJalaliKey } from '@/lib/jalali';

export const CUSTOM_VIEWS_CHANGED_EVENT = 'box:custom-views-changed';

export interface CustomViewTemplate {
  id: string;
  title: string;
  icon: string;
  description: string;
  preset: Omit<CustomView, 'id' | 'created_at' | 'updated_at'>;
}

export const CUSTOM_VIEW_TEMPLATES: CustomViewTemplate[] = [
  {
    id: 'tpl-board',
    title: 'برد کارها',
    icon: '📋',
    description: 'نمایش ستونی همهٔ کارهای باز بر اساس وضعیت',
    preset: {
      title: 'برد کارها',
      icon: '📋',
      scope: 'global',
      layout: 'board',
      groupBy: 'status',
      sortBy: [{ field: 'priority', dir: 'desc' }],
      filters: { types: ['task'], hideCompleted: true },
      visibleFields: ['date', 'priority', 'box', 'tags'],
      pinned_to_sidebar: true,
    },
  },
  {
    id: 'tpl-table',
    title: 'جدول کارها',
    icon: '📊',
    description: 'نمای جدولی کامل برای بررسی سریع جزئیات',
    preset: {
      title: 'جدول کارها',
      icon: '📊',
      scope: 'global',
      layout: 'table',
      groupBy: 'none',
      sortBy: [{ field: 'due', dir: 'asc' }],
      filters: { types: ['task'], hideCompleted: false },
      visibleFields: ['date', 'deadline', 'priority', 'box', 'tags', 'duration'],
      pinned_to_sidebar: false,
    },
  },
  {
    id: 'tpl-urgent',
    title: 'کارهای فوری',
    icon: '🔥',
    description: 'فقط کارهای با اولویت بالا و فوری',
    preset: {
      title: 'کارهای فوری',
      icon: '🔥',
      scope: 'global',
      layout: 'list',
      groupBy: 'due',
      sortBy: [{ field: 'priority', dir: 'desc' }],
      filters: { types: ['task'], priorities: [2, 3], hideCompleted: true },
      visibleFields: ['date', 'deadline', 'priority', 'box', 'tags'],
      pinned_to_sidebar: true,
    },
  },
  {
    id: 'tpl-overdue',
    title: 'عقب‌افتاده‌ها',
    icon: '⏰',
    description: 'کارهایی که از تاریخ برنامه‌ریزی‌شده گذشته‌اند',
    preset: {
      title: 'عقب‌افتاده‌ها',
      icon: '⏰',
      scope: 'global',
      layout: 'list',
      groupBy: 'priority',
      sortBy: [{ field: 'due', dir: 'asc' }],
      filters: { types: ['task'], due: 'overdue', hideCompleted: true },
      visibleFields: ['date', 'priority', 'box', 'tags'],
      pinned_to_sidebar: false,
    },
  },
  {
    id: 'tpl-waiting',
    title: 'در انتظار پیگیری',
    icon: '⏳',
    description: 'کارهایی که منتظر پاسخ یا اقدام فرد دیگری هستند',
    preset: {
      title: 'در انتظار پیگیری',
      icon: '⏳',
      scope: 'global',
      layout: 'cards',
      groupBy: 'none',
      sortBy: [{ field: 'due', dir: 'asc' }],
      filters: { types: ['task'], statuses: ['waiting'], hideCompleted: true },
      visibleFields: ['date', 'box', 'tags'],
      pinned_to_sidebar: false,
    },
  },
  {
    id: 'tpl-today',
    title: 'فوکوس امروز',
    icon: '☀️',
    description: 'فقط کارهای برنامه‌ریزی‌شده برای امروز',
    preset: {
      title: 'فوکوس امروز',
      icon: '☀️',
      scope: 'global',
      layout: 'cards',
      groupBy: 'priority',
      sortBy: [{ field: 'priority', dir: 'desc' }],
      filters: { types: ['task'], due: 'today', hideCompleted: true },
      visibleFields: ['date', 'priority', 'box', 'tags', 'duration'],
      pinned_to_sidebar: false,
    },
  },
  {
    id: 'tpl-this-week',
    title: 'برنامهٔ این هفته',
    icon: '📅',
    description: 'کارهای ۷ روز آینده در کنار هم',
    preset: {
      title: 'برنامهٔ این هفته',
      icon: '📅',
      scope: 'global',
      layout: 'board',
      groupBy: 'due',
      sortBy: [{ field: 'due', dir: 'asc' }],
      filters: { types: ['task'], due: 'this_week', hideCompleted: true },
      visibleFields: ['date', 'priority', 'box'],
      pinned_to_sidebar: false,
    },
  },
  {
    id: 'tpl-recurring',
    title: 'کارهای تکراری',
    icon: '🔁',
    description: 'فهرست همهٔ روتین‌ها و عادت‌های فعال',
    preset: {
      title: 'کارهای تکراری',
      icon: '🔁',
      scope: 'global',
      layout: 'list',
      groupBy: 'box',
      sortBy: [{ field: 'title', dir: 'asc' }],
      filters: { types: ['task'], hideCompleted: true },
      visibleFields: ['date', 'box', 'tags'],
      pinned_to_sidebar: false,
    },
  },
  {
    id: 'tpl-completed',
    title: 'تکمیل‌شده‌ها',
    icon: '✅',
    description: 'مرور کارهایی که اخیر انجام داده‌ای',
    preset: {
      title: 'تکمیل‌شده‌ها',
      icon: '✅',
      scope: 'global',
      layout: 'list',
      groupBy: 'box',
      sortBy: [{ field: 'updated', dir: 'desc' }],
      filters: { types: ['task'], statuses: ['done'], hideCompleted: false },
      visibleFields: ['date', 'box', 'tags'],
      pinned_to_sidebar: false,
    },
  },
];

function notifyViewsChanged() {
  try {
    window.dispatchEvent(new Event(CUSTOM_VIEWS_CHANGED_EVENT));
  } catch {}
}

let seedViewsPromise: Promise<CustomView[]> | null = null;

export async function listCustomViews(): Promise<CustomView[]> {
  try {
    const existing = await db.custom_views.toArray();
    if (existing.length > 0) {
      // Deduplicate any previously double-seeded starter views by title+scope
      const seen = new Set<string>();
      const unique: CustomView[] = [];
      const dupIds: string[] = [];
      for (const v of existing.sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
        const key = `${v.scope}:${v.scope_id ?? ''}:${v.title}`;
        if (
          (v.id === 'starter-board' || v.id === 'starter-urgent' || v.title === 'برد کارها' || v.title === 'کارهای فوری') &&
          seen.has(key)
        ) {
          dupIds.push(v.id);
        } else {
          seen.add(key);
          unique.push(v);
        }
      }
      if (dupIds.length > 0) {
        void db.custom_views.bulkDelete(dupIds).catch(() => {});
      }
      return unique;
    }

    if (!seedViewsPromise) {
      seedViewsPromise = (async () => {
        const now = new Date().toISOString();
        const starters: CustomView[] = [
          { ...CUSTOM_VIEW_TEMPLATES[0].preset, id: 'starter-board', created_at: now, updated_at: now },
          { ...CUSTOM_VIEW_TEMPLATES[2].preset, id: 'starter-urgent', created_at: now, updated_at: now },
        ];
        await db.custom_views.bulkPut(starters);
        return starters;
      })().finally(() => {
        seedViewsPromise = null;
      });
    }
    return await seedViewsPromise;
  } catch {
    return [];
  }
}

export async function createCustomView(
  input: Omit<CustomView, 'id' | 'created_at' | 'updated_at'>
): Promise<CustomView> {
  const now = new Date().toISOString();
  const record: CustomView = {
    ...input,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  };
  await db.custom_views.add(record);
  notifyViewsChanged();
  return record;
}

export async function updateCustomView(
  id: string,
  patch: Partial<Omit<CustomView, 'id' | 'created_at'>>
): Promise<CustomView | null> {
  const next = { ...patch, updated_at: new Date().toISOString() };
  await db.custom_views.update(id, next);
  const updated = (await db.custom_views.get(id)) ?? null;
  notifyViewsChanged();
  return updated;
}

export async function deleteCustomView(id: string): Promise<void> {
  await db.custom_views.delete(id);
  notifyViewsChanged();
}

export function applyCustomViewToTasks(tasks: Task[], view: CustomView): Task[] {
  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);
  const weekEndKey = addJalaliDays(todayKey, 6);
  const { filters } = view;

  const filtered = tasks.filter((t) => {
    if (t.archived || t.status === 'dropped') return false;
    if (filters.hideCompleted && t.status === 'done') return false;
    if (filters.statuses?.length && !filters.statuses.includes(t.status)) return false;
    if (filters.priorities?.length && (!t.priority || !filters.priorities.includes(t.priority))) {
      return false;
    }
    if (filters.boxIds?.length && (!t.box_id || !filters.boxIds.includes(t.box_id))) return false;
    if (filters.tagIds?.length && !filters.tagIds.some((id) => t.tag_ids.includes(id))) {
      return false;
    }
    if (view.scope === 'box' && view.scope_id && t.box_id !== view.scope_id) return false;
    if (view.scope === 'tag' && view.scope_id && !t.tag_ids.includes(view.scope_id)) return false;

    const d = t.due_date || '';
    switch (filters.due) {
      case 'overdue':
        return Boolean(d) && d < todayKey && t.status !== 'done';
      case 'today':
        return d === todayKey;
      case 'tomorrow':
        return d === tomorrowKey;
      case 'this_week':
        return Boolean(d) && d >= todayKey && d <= weekEndKey;
      case 'upcoming':
        return Boolean(d) && d >= todayKey;
      case 'no_date':
        return !d;
      default:
        return true;
    }
  });

  const primarySort = view.sortBy?.[0] ?? { field: 'due' as CustomViewSortField, dir: 'asc' as const };
  const dirMul = primarySort.dir === 'desc' ? -1 : 1;

  return [...filtered].sort((a, b) => {
    switch (primarySort.field) {
      case 'priority':
        return ((a.priority ?? 0) - (b.priority ?? 0)) * dirMul;
      case 'title':
        return a.title.localeCompare(b.title, 'fa') * dirMul;
      case 'updated':
        return a.updated_at.localeCompare(b.updated_at) * dirMul;
      case 'created':
        return a.created_at.localeCompare(b.created_at) * dirMul;
      case 'due':
      default: {
        const da = a.due_date || '9999/99/99';
        const dbDate = b.due_date || '9999/99/99';
        return da.localeCompare(dbDate) * dirMul;
      }
    }
  });
}

export interface TaskGroup {
  key: string;
  label: string;
  tasks: Task[];
}

export function groupTasksByView(
  tasks: Task[],
  groupBy: CustomViewGroupBy,
  boxes: Box[],
  tags: Tag[]
): TaskGroup[] {
  if (groupBy === 'none') {
    return [{ key: 'all', label: 'همه موارد', tasks }];
  }

  const todayKey = getTodayJalaliKey();
  const tomorrowKey = addJalaliDays(todayKey, 1);
  const boxMap = new Map(boxes.map((b) => [b.id, b.title]));
  const tagMap = new Map(tags.map((t) => [t.id, t.name]));

  const buckets = new Map<string, { label: string; tasks: Task[] }>();
  const add = (key: string, label: string, task: Task) => {
    const existing = buckets.get(key);
    if (existing) existing.tasks.push(task);
    else buckets.set(key, { label, tasks: [task] });
  };

  for (const t of tasks) {
    if (groupBy === 'status') {
      const s: ItemStatus = t.status || 'open';
      const labels: Record<ItemStatus, string> = {
        open: 'باز',
        in_progress: 'در حال انجام',
        waiting: 'در انتظار',
        done: 'انجام‌شده',
        dropped: 'لغوشده',
        migrated: 'منتقل‌شده',
      };
      add(s, labels[s] || s, t);
    } else if (groupBy === 'priority') {
      const p = t.priority ?? 0;
      const labels: Record<number, string> = {
        3: 'فوری',
        2: 'متوسط',
        1: 'کم',
        0: 'بدون اولویت',
      };
      add(String(p), labels[p] || 'بدون اولویت', t);
    } else if (groupBy === 'due') {
      const d = t.due_date || '';
      if (!d) add('no_date', 'بدون تاریخ', t);
      else if (d < todayKey) add('overdue', 'عقب‌افتاده', t);
      else if (d === todayKey) add('today', 'امروز', t);
      else if (d === tomorrowKey) add('tomorrow', 'فردا', t);
      else add('upcoming', 'آینده', t);
    } else if (groupBy === 'box') {
      const id = t.box_id || '__none';
      add(id, t.box_id ? boxMap.get(t.box_id) || 'باکس' : 'بدون باکس', t);
    } else if (groupBy === 'tag') {
      const firstTag = t.tag_ids[0];
      if (!firstTag) add('__none', 'بدون برچسب', t);
      else add(firstTag, `#${tagMap.get(firstTag) || 'برچسب'}`, t);
    }
  }

  return Array.from(buckets.entries()).map(([key, val]) => ({
    key,
    label: val.label,
    tasks: val.tasks,
  }));
}

export const LAYOUT_OPTIONS: Array<{ id: CustomViewLayout; label: string }> = [
  { id: 'cards', label: 'کارت' },
  { id: 'list', label: 'فهرست' },
  { id: 'table', label: 'جدول' },
  { id: 'board', label: 'برد' },
];

export const GROUP_BY_OPTIONS: Array<{ id: CustomViewGroupBy; label: string }> = [
  { id: 'none', label: 'بدون گروه‌بندی' },
  { id: 'status', label: 'وضعیت' },
  { id: 'due', label: 'تاریخ' },
  { id: 'priority', label: 'اولویت' },
  { id: 'box', label: 'باکس' },
  { id: 'tag', label: 'برچسب' },
];
