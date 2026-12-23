import type {
  Box,
  BoxFilterRule,
  BoxViewConfig,
  EventItem,
  ItemStatus,
  Note,
  Tag,
  Task,
} from '@/types/models';

export type UnifiedBoxItem =
  | { kind: 'task'; id: string; title: string; updatedAt: string; createdAt: string; tagIds: string[]; boxId?: string | null; data: Task }
  | { kind: 'note'; id: string; title: string; updatedAt: string; createdAt: string; tagIds: string[]; boxId?: string | null; data: Note }
  | { kind: 'link'; id: string; title: string; updatedAt: string; createdAt: string; tagIds: string[]; boxId?: string | null; data: Note }
  | { kind: 'event'; id: string; title: string; updatedAt: string; createdAt: string; tagIds: string[]; boxId?: string | null; data: EventItem };

/**
 * A box starts with exactly one view. Every other view is created by the
 * person using the box, from the `+` beside the view tabs — never seeded for
 * them (Woday's box header shows one tab plus a `+`, nothing more).
 */
export function getDefaultBoxViews(): BoxViewConfig[] {
  return [
    {
      id: 'view-cards',
      title: 'کارت‌ها',
      layout: 'cards',
      filter: { scope: 'assigned', includeSubBoxes: true, itemTypes: ['note', 'task', 'link', 'event'] },
      groupBy: 'none',
      sortBy: 'updated',
      sortDir: 'desc',
    },
  ];
}

export function resolveBoxViews(box: Box): BoxViewConfig[] {
  if (Array.isArray(box.views) && box.views.length > 0) {
    return box.views;
  }
  return getDefaultBoxViews();
}

/** The four views older builds wrote into every box on first render. */
const LEGACY_DEFAULT_VIEWS: Array<Pick<BoxViewConfig, 'id' | 'layout'>> = [
  { id: 'view-cards', layout: 'cards' },
  { id: 'view-list', layout: 'list' },
  { id: 'view-board', layout: 'board' },
  { id: 'view-table', layout: 'table' },
];

/**
 * Collapses a box that still carries the old seeded set of four views into the
 * single default view. Views the person made themselves are returned untouched.
 */
export function normalizeBoxViews(box: Box): BoxViewConfig[] {
  const views = resolveBoxViews(box);
  const isLegacyDefaultSet =
    views.length === LEGACY_DEFAULT_VIEWS.length &&
    LEGACY_DEFAULT_VIEWS.every(
      (legacy, index) => views[index]?.id === legacy.id && views[index]?.layout === legacy.layout
    );

  return isLegacyDefaultSet ? getDefaultBoxViews() : views;
}

/** Keeps the active view valid when a saved `default_view_id` no longer exists. */
export function resolveActiveViewId(box: Box, views: BoxViewConfig[]): string {
  if (box.default_view_id && views.some((view) => view.id === box.default_view_id)) {
    return box.default_view_id;
  }
  return views[0]?.id ?? 'view-cards';
}

export function collectDescendantBoxIds(rootId: string, allBoxes: Box[]): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const b of allBoxes) {
      if (b.parent_id && result.has(b.parent_id) && !result.has(b.id)) {
        result.add(b.id);
        added = true;
      }
    }
  }
  return result;
}

export function evaluateBoxViewItems(params: {
  box: Box;
  view: BoxViewConfig;
  tasks: Task[];
  notes: Note[];
  events: EventItem[];
  allBoxes: Box[];
  todayKey: string;
  searchQuery?: string;
}): UnifiedBoxItem[] {
  const { box, view, tasks, notes, events, allBoxes, todayKey, searchQuery } = params;
  const filter: BoxFilterRule = view.filter ?? box.filter_rule ?? {
    scope: 'assigned',
    includeSubBoxes: true,
    itemTypes: ['note', 'task', 'link', 'event'],
  };

  const allowedTypes = new Set(
    filter.itemTypes && filter.itemTypes.length > 0
      ? filter.itemTypes
      : (['note', 'task', 'link', 'event'] as const)
  );
  const targetBoxIds = filter.includeSubBoxes !== false
    ? collectDescendantBoxIds(box.id, allBoxes)
    : new Set([box.id]);

  const allUnified: UnifiedBoxItem[] = [];

  if (allowedTypes.has('task')) {
    for (const task of tasks) {
      allUnified.push({
        kind: 'task',
        id: task.id,
        title: task.title || 'بدون عنوان',
        updatedAt: task.updated_at || task.created_at,
        createdAt: task.created_at,
        tagIds: task.tag_ids ?? [],
        boxId: task.box_id,
        data: task,
      });
    }
  }

  for (const note of notes) {
    const isLink = note.type === 'link';
    if (isLink && !allowedTypes.has('link')) continue;
    if (!isLink && !allowedTypes.has('note')) continue;
    allUnified.push({
      kind: isLink ? 'link' : 'note',
      id: note.id,
      title: note.title || 'یادداشت بدون عنوان',
      updatedAt: note.updated_at || note.created_at,
      createdAt: note.created_at,
      tagIds: note.tag_ids ?? [],
      boxId: note.box_id,
      data: note,
    });
  }

  if (allowedTypes.has('event')) {
    for (const ev of events) {
      allUnified.push({
        kind: 'event',
        id: ev.id,
        title: ev.title || 'رویداد',
        updatedAt: ev.updated_at || ev.created_at,
        createdAt: ev.created_at,
        tagIds: ev.tag_ids ?? [],
        boxId: ev.box_id,
        data: ev,
      });
    }
  }

  const q = searchQuery?.trim().toLocaleLowerCase('fa') ?? '';

  const filtered = allUnified.filter((item) => {
    const inBox = Boolean(item.boxId && targetBoxIds.has(item.boxId));

    // Scope matching
    if (filter.scope === 'assigned') {
      if (!inBox) return false;
    } else if (filter.scope === 'smart') {
      // Smart filter matches across all data using tag/status/date rules
    } else if (filter.scope === 'hybrid') {
      const hasSmartCriteria = Boolean(
        (filter.tagIds && filter.tagIds.length > 0) ||
          (filter.statuses && filter.statuses.length > 0) ||
          (filter.priority && filter.priority.length > 0) ||
          (filter.dateRange && filter.dateRange !== 'all')
      );
      if (!inBox && !hasSmartCriteria) return false;
    }

    // Tag filter
    if (filter.tagIds && filter.tagIds.length > 0) {
      const hasTag = filter.tagIds.some((tid) => item.tagIds.includes(tid));
      if (!hasTag && !(filter.scope === 'hybrid' && inBox)) return false;
    }

    // Status filter (applies to tasks)
    if (filter.statuses && filter.statuses.length > 0 && item.kind === 'task') {
      if (!filter.statuses.includes(item.data.status)) return false;
    }

    // Priority filter (applies to tasks)
    if (filter.priority && filter.priority.length > 0) {
      if (item.kind !== 'task' || !item.data.priority || !filter.priority.includes(item.data.priority)) {
        return false;
      }
    }

    // Date range filter
    if (filter.dateRange && filter.dateRange !== 'all') {
      const dateStr =
        item.kind === 'task'
          ? item.data.due_date
          : item.kind === 'note' || item.kind === 'link'
          ? item.data.date_key
          : item.data.start_at?.slice(0, 10);

      if (filter.dateRange === 'unscheduled' && dateStr) return false;
      if (filter.dateRange === 'today' && dateStr !== todayKey) return false;
      if (filter.dateRange === 'overdue') {
        if (!dateStr || dateStr >= todayKey) return false;
        if (item.kind === 'task' && item.data.status === 'done') return false;
      }
      if (filter.dateRange === 'upcoming' && (!dateStr || dateStr < todayKey)) return false;
    }

    if (q) {
      if (!item.title.toLocaleLowerCase('fa').includes(q)) return false;
    }

    return true;
  });

  // Sort
  const sortBy = view.sortBy ?? 'updated';
  const dir = view.sortDir === 'asc' ? 1 : -1;

  filtered.sort((a, b) => {
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title, 'fa') * dir;
    }
    if (sortBy === 'created') {
      return (a.createdAt || '').localeCompare(b.createdAt || '') * dir;
    }
    if (sortBy === 'priority') {
      const pa = a.kind === 'task' ? a.data.priority ?? 0 : 0;
      const pb = b.kind === 'task' ? b.data.priority ?? 0 : 0;
      return (pa - pb) * dir;
    }
    if (sortBy === 'due_date') {
      const da = a.kind === 'task' ? a.data.due_date ?? '9999' : '9999';
      const db = b.kind === 'task' ? b.data.due_date ?? '9999' : '9999';
      return da.localeCompare(db) * dir;
    }
    return (a.updatedAt || '').localeCompare(b.updatedAt || '') * dir;
  });

  return filtered;
}

export interface BoxItemGroup {
  key: string;
  label: string;
  items: UnifiedBoxItem[];
}

const TYPE_LABELS: Record<UnifiedBoxItem['kind'], string> = {
  task: 'کارها',
  note: 'یادداشت‌ها',
  link: 'ذخیره‌شده‌ها',
  event: 'رویدادها',
};

const STATUS_LABELS: Record<ItemStatus | 'other', string> = {
  open: 'باز',
  in_progress: 'در حال انجام',
  waiting: 'در انتظار',
  done: 'انجام‌شده',
  migrated: 'منتقل‌شده',
  dropped: 'لغوشده',
  other: 'بدون وضعیت',
};

const PRIORITY_LABELS: Record<number, string> = {
  3: 'فوری (!!!)',
  2: 'مهم (!!)',
  1: 'عادی (!)',
  0: 'بدون اولویت',
};

export function groupBoxItems(
  items: UnifiedBoxItem[],
  groupBy: BoxViewConfig['groupBy'],
  tagsMap: Record<string, Tag>,
  boxesMap: Record<string, Box>
): BoxItemGroup[] {
  if (!groupBy || groupBy === 'none') {
    return [{ key: 'all', label: '', items }];
  }

  const groups = new Map<string, BoxItemGroup>();
  const push = (key: string, label: string, item: UnifiedBoxItem) => {
    const existing = groups.get(key);
    if (existing) existing.items.push(item);
    else groups.set(key, { key, label, items: [item] });
  };

  for (const item of items) {
    if (groupBy === 'type') {
      push(item.kind, TYPE_LABELS[item.kind], item);
    } else if (groupBy === 'status') {
      const st = item.kind === 'task' ? item.data.status : 'other';
      push(st, STATUS_LABELS[st], item);
    } else if (groupBy === 'priority') {
      const pr = item.kind === 'task' ? item.data.priority ?? 0 : 0;
      push(String(pr), PRIORITY_LABELS[pr] ?? 'بدون اولویت', item);
    } else if (groupBy === 'tag') {
      const firstTagId = item.tagIds[0];
      const tag = firstTagId ? tagsMap[firstTagId] : undefined;
      push(tag ? tag.id : 'untagged', tag ? `#${tag.name}` : 'بدون برچسب', item);
    } else if (groupBy === 'box') {
      const b = item.boxId ? boxesMap[item.boxId] : undefined;
      push(b ? b.id : 'unboxed', b ? b.title : 'بدون باکس', item);
    } else if (groupBy === 'date') {
      const d =
        item.kind === 'task'
          ? item.data.due_date || 'بدون تاریخ'
          : item.kind === 'note' || item.kind === 'link'
          ? item.data.date_key || 'بدون تاریخ'
          : item.data.start_at?.slice(0, 10) || 'بدون تاریخ';
      push(d, d, item);
    }
  }

  const ordered = Array.from(groups.values());

  // Groups keep their own natural order whatever the item sort is. Without
  // this, switching sort direction shuffles the board columns and table
  // sections ("done" jumping above "open").
  const rank: Record<string, string[]> = {
    status: ['open', 'done', 'migrated', 'dropped', 'other'],
    priority: ['3', '2', '1', '0'],
    type: ['task', 'note', 'link', 'event'],
  };
  if (groupBy && rank[groupBy]) {
    const keys = rank[groupBy];
    return ordered.sort(
      (a, b) => keys.indexOf(a.key) - keys.indexOf(b.key)
    );
  }
  if (groupBy === 'date') {
    return ordered.sort((a, b) => {
      if (a.key === 'بدون تاریخ') return 1;
      if (b.key === 'بدون تاریخ') return -1;
      return a.key.localeCompare(b.key);
    });
  }

  return ordered;
}
