/**
 * The assistant's only way to touch the app. The same catalogue is served to
 * chat models (tool calling) and to MCP clients, so both act with exactly the
 * same permissions — and neither gets a database connection of its own.
 */
import { taskRepo, noteRepo, boxRepo, tagRepo } from '@/repositories';
import {
  formatJalaliKey,
  getJalaliDate,
  getTodayJalaliKey,
  jalaliToDate,
  parseJalaliKey,
} from '@/lib/jalali';
import { formatRecurrenceDisplay, isTaskOccurringOnDate } from '@/lib/recurrence';
import type { ItemStatus, Subtask, Task, TimeOfDay } from '@/types/models';
import { notifyDataChanged } from './refresh';

type JsonSchema = Record<string, unknown>;

export interface AiToolDescriptor {
  name: string;
  description: string;
  inputSchema: JsonSchema;
}

export type ToolOutcome = { ok: true; data: unknown } | { ok: false; error: string };

const ok = (data: unknown): ToolOutcome => ({ ok: true, data });
const fail = (error: unknown): ToolOutcome => ({
  ok: false,
  error: error instanceof Error ? error.message : String(error),
});

const STATUSES = ['open', 'done', 'dropped', 'all'] as const;

const describeTask = (task: Task) => ({
  id: task.id,
  title: task.title,
  status: task.status,
  due_date: task.due_date ?? null,
  due_time: task.due_time ?? null,
  priority: task.priority ?? null,
  project_id: task.box_id ?? null,
  description: task.description ?? null,
  pinned: Boolean(task.pinned),
  recurring: Boolean(task.recurrence_rule && task.recurrence_rule !== 'none'),
  repeats: formatRecurrenceDisplay(task.recurrence_rule),
});

const excerpt = (text: string, limit = 240): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
};

/** Plain-text body is the source of truth for AI edits; rich blocks are cleared. */
const toBlocklessPatch = (body: string) => ({ body, body_json: '' });

const resolveTagIds = async (names: unknown): Promise<string[]> => {
  if (!Array.isArray(names)) return [];
  const ids: string[] = [];
  for (const name of names) {
    const clean = String(name ?? '').trim();
    if (!clean) continue;
    const tag = await tagRepo.getOrCreate(clean);
    ids.push(tag.id);
  }
  return ids;
};

/**
 * A repeating task only shows up on days its rule matches, so the stored date
 * is moved forward to the first matching day instead of silently vanishing.
 */
const firstMatchingDate = (startKey: string, rule: string): string => {
  const start = parseJalaliKey(startKey);
  const base = jalaliToDate(start.jy, start.jm, start.jd);
  const probe = {
    recurrence_rule: rule,
    recurrence_start_date: startKey,
    due_date: startKey,
  } as Task;
  for (let offset = 0; offset < 371; offset += 1) {
    const day = new Date(base.getTime() + offset * 86_400_000);
    const key = formatJalaliKey(getJalaliDate(day));
    if (isTaskOccurringOnDate(probe, key)) return key;
  }
  return startKey;
};

export const AI_TOOLS: AiToolDescriptor[] = [
  {
    name: 'get_overview',
    description:
      'Snapshot of the workspace: today in the Jalali calendar, open and completed counts, overdue tasks, upcoming tasks and the most recent notes. Call this first when you need context.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_tasks',
    description: 'List tasks with optional status, date range and text filters.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: [...STATUSES], description: 'Defaults to open.' },
        from: { type: 'string', description: 'Earliest due date, Jalali YYYY/MM/DD.' },
        to: { type: 'string', description: 'Latest due date, Jalali YYYY/MM/DD.' },
        search: { type: 'string', description: 'Case-insensitive text match on title.' },
        project_id: { type: 'string', description: 'Only tasks in this project (box) id.' },
        note_id: { type: 'string', description: 'Only tasks linked to this note id.' },
        limit: { type: 'integer', description: 'Maximum rows, default 40.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'create_task',
    description:
      'Create one task. Use Jalali dates shaped YYYY/MM/DD (today is available from get_overview). For something that repeats on chosen days, pass weekdays or recurrence_rule instead of making separate copies on the same day. For a plan spread over different days, give every task its own due_date. Never put a weekday name in the title.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short imperative title.' },
        description: { type: 'string', description: 'Optional details.' },
        due_date: { type: 'string', description: 'Jalali YYYY/MM/DD; defaults to today.' },
        due_time: { type: 'string', description: 'Optional time, e.g. 10:30.' },
        weekdays: {
          type: 'array',
          items: { type: 'integer' },
          description: 'Days this repeats on: 0=شنبه, 1=یکشنبه, … 6=جمعه.',
        },
        recurrence_rule: {
          type: 'string',
          description:
            'daily, workdays, weekly, monthly or "weekdays:0,2,4". Use weekdays instead when possible.',
        },
        recurrence_end_date: {
          type: 'string',
          description: 'Optional last day of the repeat, Jalali YYYY/MM/DD.',
        },
        priority: { type: 'integer', enum: [1, 2, 3], description: '1 low, 3 high.' },
        project_id: { type: 'string', description: 'Optional project (box) id.' },
        time_of_day: {
          type: 'string',
          enum: ['anytime', 'morning', 'day', 'evening'],
          description: 'When in the day this belongs.',
        },
        duration_minutes: { type: 'integer', description: 'Estimated minutes.' },
        pinned: { type: 'boolean', description: 'Pin it to today.' },
        reminder: { type: 'string', description: 'Reminder time, e.g. 09:00.' },
        subtasks: {
          type: 'array',
          items: { type: 'string' },
          description: 'Checklist titles, in order.',
        },
        tags: { type: 'array', items: { type: 'string' }, description: 'Tag names.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_task',
    description: 'Change a task. Only the fields you pass are written.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        status: { type: 'string', enum: ['open', 'done', 'dropped'] },
        due_date: { type: 'string', description: 'Jalali YYYY/MM/DD.' },
        due_time: { type: 'string' },
        priority: { type: 'integer', enum: [1, 2, 3] },
        project_id: { type: 'string', description: 'Move to this project id, empty string for none.' },
        time_of_day: {
          type: 'string',
          enum: ['anytime', 'morning', 'day', 'evening'],
          description: 'When in the day this belongs.',
        },
        duration_minutes: { type: 'integer', description: 'Estimated minutes.' },
        pinned: { type: 'boolean', description: 'Pin it to today.' },
        reminder: { type: 'string', description: 'Reminder time, e.g. 09:00.' },
        recurrence_rule: {
          type: 'string',
          description: 'daily, weekly, monthly or an RRULE-like string. "none" clears it.',
        },
        tags: { type: 'array', items: { type: 'string' }, description: 'Replaces the tag list.' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_task',
    description: 'Remove a task (soft delete: it lands in the dropped state and leaves the lists).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_notes',
    description: 'List notes and ideas, newest first, with a short excerpt.',
    inputSchema: {
      type: 'object',
      properties: {
        search: { type: 'string', description: 'Text match on the title or body.' },
        project_id: { type: 'string', description: 'Only notes in this project (box) id.' },
        limit: { type: 'integer', description: 'Maximum rows, default 30.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_note',
    description: 'Read one note in full, including its plain-text body.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_note',
    description:
      'Create a note. Body is Markdown-flavoured plain text; headings, dashes and checkboxes all read fine.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        body: { type: 'string', description: 'Note content, Markdown allowed.' },
        project_id: { type: 'string', description: 'Optional project (box) id.' },
        date_key: { type: 'string', description: 'Optional Jalali YYYY/MM/DD the note belongs to.' },
        icon: { type: 'string', description: 'Optional emoji.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Tag names.' },
      },
      required: ['title', 'body'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_note',
    description:
      'Edit a note: replace its body, or append text to the end. Pass the title to rename it.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        body: { type: 'string', description: 'Replaces the whole body when given.' },
        append: { type: 'string', description: 'Added after the current body.' },
        icon: { type: 'string', description: 'Emoji shown above the title.' },
        color: { type: 'string', description: 'Pastel colour for the card.' },
        cover: { type: 'string', description: 'Cover preset id or image data URL.' },
        pinned: { type: 'boolean' },
        date_key: { type: 'string', description: 'Jalali YYYY/MM/DD the note belongs to.' },
        project_id: { type: 'string', description: 'Move to this project (box) id, empty for none.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Replaces the tag list.' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_note',
    description: 'Delete a note by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_projects',
    description: 'List projects (the app calls them boxes) with their ids and descriptions.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'create_project',
    description: 'Create a project (box) that tasks and notes can be filed under.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        icon: { type: 'string', description: 'Optional emoji.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_project',
    description: 'Rename a project, change its description or icon, or move it under another folder.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        icon: { type: 'string' },
        parent_id: { type: 'string', description: 'Folder to move into, empty string for top level.' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_folder',
    description: 'Create a folder (a project inside another project) for organising notes and tasks.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        parent_id: { type: 'string', description: 'Optional parent folder id.' },
        description: { type: 'string' },
        icon: { type: 'string', description: 'Optional emoji.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_task',
    description: 'Read one task in full, including subtasks and the notes it is linked to.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'link_task_to_note',
    description: 'Attach a note to a task, so the note shows up inside the task.',
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string' },
        note_id: { type: 'string' },
      },
      required: ['task_id', 'note_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'unlink_task_from_note',
    description: 'Detach a note from a task without deleting either of them.',
    inputSchema: {
      type: 'object',
      properties: {
        task_id: { type: 'string' },
        note_id: { type: 'string' },
      },
      required: ['task_id', 'note_id'],
      additionalProperties: false,
    },
  },
];

const asTimeOfDay = (value: unknown): TimeOfDay | undefined => {
  const raw = text(value);
  return raw === 'morning' || raw === 'day' || raw === 'evening' || raw === 'anytime'
    ? (raw as TimeOfDay)
    : undefined;
};

const asPositiveInt = (value: unknown): number | undefined => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
};

const asSubtaskList = (value: unknown): Subtask[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter(Boolean)
    .map((title) => ({ id: crypto.randomUUID(), title, done: false }));
  return items.length ? items : undefined;
};

export const TOOL_LABELS: Record<string, string> = {
  get_task: 'خواندن کار',
  link_task_to_note: 'اتصال کار به یادداشت',
  unlink_task_from_note: 'جداسازی کار از یادداشت',
  update_project: 'ویرایش پروژه',
  create_folder: 'ساخت پوشه',
  get_overview: 'مرور برنامه',
  list_tasks: 'خواندن کارها',
  create_task: 'ساخت کار',
  update_task: 'ویرایش کار',
  delete_task: 'حذف کار',
  list_notes: 'خواندن یادداشت‌ها',
  get_note: 'خواندن یادداشت',
  create_note: 'نوشتن یادداشت',
  update_note: 'ویرایش یادداشت',
  delete_note: 'حذف یادداشت',
  list_projects: 'خواندن پروژه‌ها',
  create_project: 'ساخت پروژه',
};

type Args = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Runs one tool by name. Every failure comes back as data instead of a throw,
 * so a model (or an MCP client) sees why the call failed and can recover.
 */
export async function runTool(name: string, rawArgs: unknown): Promise<ToolOutcome> {
  const args: Args = rawArgs && typeof rawArgs === 'object' ? (rawArgs as Args) : {};
  try {
    switch (name) {
      case 'get_overview': {
        const today = getTodayJalaliKey();
        const [tasks, notes, boxes] = await Promise.all([
          taskRepo.list(),
          noteRepo.list(),
          boxRepo.list(),
        ]);
        const open = tasks.filter((task) => task.status === 'open');
        const overdue = open.filter(
          (task) => task.due_date && task.due_date.slice(0, 10) < today
        );
        const todayIso = new Date().toISOString().slice(0, 10);
        const doneToday = tasks.filter(
          (task) => task.status === 'done' && (task.updated_at || '').slice(0, 10) === todayIso
        );
        const upcoming = open
          .filter((task) => task.due_date && task.due_date.slice(0, 10) >= today)
          .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
          .slice(0, 8);
        return ok({
          today,
          counts: {
            open: open.length,
            done_today: doneToday.length,
            overdue: overdue.length,
            notes: notes.length,
            projects: boxes.length,
          },
          overdue_tasks: overdue.slice(0, 8).map(describeTask),
          next_tasks: upcoming.map(describeTask),
          recent_notes: notes.slice(0, 6).map((note) => ({
            id: note.id,
            title: note.title,
            updated_at: note.updated_at,
          })),
        });
      }

      case 'list_tasks': {
        const status = text(args.status) || 'open';
        const tasks = await taskRepo.list(
          status === 'all' ? undefined : { status: status as ItemStatus }
        );
        const from = text(args.from);
        const to = text(args.to);
        const search = text(args.search).toLowerCase();
        const projectId = text(args.project_id);
        const limit = Math.min(200, Math.max(1, Number(args.limit) || 40));

        const filtered = tasks
          .filter((task) => (status === 'all' ? task.status !== 'dropped' : true))
          .filter((task) => {
            const due = (task.due_date || '').slice(0, 10);
            if (from && (!due || due < from)) return false;
            if (to && (!due || due > to)) return false;
            if (search && !task.title.toLowerCase().includes(search)) return false;
            if (projectId && (task.box_id || '') !== projectId) return false;
            return true;
          })
          .slice(0, limit);

        return ok({ today: getTodayJalaliKey(), count: filtered.length, tasks: filtered.map(describeTask) });
      }

      case 'create_task': {
        const title = text(args.title);
        if (!title) return fail('عنوان کار خالی است.');
        const priority = Number(args.priority);
        const weekdays = Array.isArray(args.weekdays)
          ? Array.from(
              new Set(
                args.weekdays
                  .map((day) => Number(day))
                  .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
              )
            ).sort((a, b) => a - b)
          : [];
        const explicitRule = text(args.recurrence_rule);
        const rule = weekdays.length
          ? `weekdays:${weekdays.join(',')}`
          : explicitRule === 'none'
            ? ''
            : explicitRule;
        if (rule && !weekdays.length && !/^(daily|workdays|weekly|monthly|yearly|weekdays:|custom:)/.test(rule)) {
          return fail('قانون تکرار را نمی‌شناسم؛ weekdays یا rule معتبر بده.');
        }
        const dueDate = rule
          ? firstMatchingDate(text(args.due_date) || getTodayJalaliKey(), rule)
          : text(args.due_date) || getTodayJalaliKey();
        const task = await taskRepo.create({
          entry_id: null,
          box_id: text(args.project_id) || null,
          title,
          description: text(args.description) || undefined,
          status: 'open',
          due_date: dueDate,
          ...(rule ? { recurrence_rule: rule, recurrence_start_date: dueDate } : {}),
          ...(rule && text(args.recurrence_end_date)
            ? { recurrence_end_date: text(args.recurrence_end_date) }
            : {}),
          due_time: text(args.due_time) || undefined,
          priority: priority === 1 || priority === 2 || priority === 3 ? priority : undefined,
          time_of_day: asTimeOfDay(args.time_of_day),
          duration_minutes: asPositiveInt(args.duration_minutes),
          pinned: args.pinned === true || undefined,
          reminder: text(args.reminder) || null,
          subtasks: asSubtaskList(args.subtasks),
          tag_ids: await resolveTagIds(args.tags),
        });
        notifyDataChanged();
        return ok({ created: describeTask(task) });
      }

      case 'update_task': {
        const id = text(args.id);
        if (!id) return fail('شناسهٔ کار لازم است.');
        const patch: Partial<Task> = {};
        if (text(args.title)) patch.title = text(args.title);
        if (typeof args.description === 'string') patch.description = text(args.description);
        const status = text(args.status);
        if (status === 'open' || status === 'done' || status === 'dropped') {
          patch.status = status;
        }
        if (typeof args.due_date === 'string') patch.due_date = text(args.due_date) || undefined;
        if (typeof args.due_time === 'string') patch.due_time = text(args.due_time) || undefined;
        const priority = Number(args.priority);
        if (priority === 1 || priority === 2 || priority === 3) patch.priority = priority;
        if (typeof args.project_id === 'string') patch.box_id = text(args.project_id) || null;
        if (args.time_of_day !== undefined) patch.time_of_day = asTimeOfDay(args.time_of_day);
        if (args.duration_minutes !== undefined) {
          patch.duration_minutes = asPositiveInt(args.duration_minutes);
        }
        if (typeof args.pinned === 'boolean') patch.pinned = args.pinned;
        if (typeof args.reminder === 'string') patch.reminder = text(args.reminder) || null;
        if (typeof args.recurrence_rule === 'string') {
          const rule = text(args.recurrence_rule);
          patch.recurrence_rule = rule && rule !== 'none' ? rule : undefined;
          if (rule && rule !== 'none' && !patch.due_date) {
            patch.recurrence_start_date = text(args.due_date) || getTodayJalaliKey();
          }
        }
        if (Array.isArray(args.tags)) patch.tag_ids = await resolveTagIds(args.tags);

        const updated = await taskRepo.update(id, patch);
        notifyDataChanged();
        return ok({ updated: describeTask(updated) });
      }

      case 'delete_task': {
        const id = text(args.id);
        if (!id) return fail('شناسهٔ کار لازم است.');
        await taskRepo.softDelete(id);
        notifyDataChanged();
        return ok({ deleted: id });
      }

      case 'list_notes': {
        const search = text(args.search).toLowerCase();
        const projectId = text(args.project_id);
        const limit = Math.min(100, Math.max(1, Number(args.limit) || 30));
        const notes = await noteRepo.list();
        const filtered = notes
          .filter((note) => (projectId ? (note.box_id || '') === projectId : true))
          .filter((note) =>
            search
              ? note.title.toLowerCase().includes(search) ||
                (note.body || '').toLowerCase().includes(search)
              : true
          )
          .slice(0, limit);
        return ok({
          count: filtered.length,
          notes: filtered.map((note) => ({
            id: note.id,
            title: note.title,
            type: note.type,
            project_id: note.box_id ?? null,
            date_key: note.date_key ?? null,
            updated_at: note.updated_at,
            excerpt: excerpt(note.body || ''),
          })),
        });
      }

      case 'get_note': {
        const id = text(args.id);
        const note = id ? await noteRepo.getById(id) : null;
        if (!note) return fail('یادداشتی با این شناسه پیدا نشد.');
        return ok({
          id: note.id,
          title: note.title,
          type: note.type,
          project_id: note.box_id ?? null,
          date_key: note.date_key ?? null,
          icon: note.icon ?? null,
          tags: note.tag_ids,
          body: note.body || '',
          updated_at: note.updated_at,
        });
      }

      case 'create_note': {
        const title = text(args.title);
        if (!title) return fail('عنوان یادداشت خالی است.');
        const note = await noteRepo.create({
          entry_id: null,
          box_id: text(args.project_id) || null,
          type: 'note',
          title,
          ...toBlocklessPatch(text(args.body)),
          icon: text(args.icon) || undefined,
          date_key: text(args.date_key) || getTodayJalaliKey(),
          tag_ids: await resolveTagIds(args.tags),
        });
        notifyDataChanged();
        return ok({ created: { id: note.id, title: note.title } });
      }

      case 'update_note': {
        const id = text(args.id);
        if (!id) return fail('شناسهٔ یادداشت لازم است.');
        const existing = await noteRepo.getById(id);
        if (!existing) return fail('یادداشتی با این شناسه پیدا نشد.');
        const append = text(args.append);
        const body = typeof args.body === 'string' ? args.body : append ? `${existing.body || ''}\n\n${append}` : null;
        const patch: Record<string, unknown> = {
          ...(text(args.title) ? { title: text(args.title) } : {}),
          ...(body !== null ? toBlocklessPatch(body) : {}),
        };
        if (typeof args.icon === 'string') patch.icon = text(args.icon) || undefined;
        if (typeof args.color === 'string') patch.color = text(args.color) || undefined;
        if (typeof args.cover === 'string') patch.cover = text(args.cover) || undefined;
        if (typeof args.pinned === 'boolean') patch.pinned = args.pinned;
        if (typeof args.date_key === 'string') patch.date_key = text(args.date_key) || undefined;
        if (typeof args.project_id === 'string') patch.box_id = text(args.project_id) || null;
        if (Array.isArray(args.tags)) patch.tag_ids = await resolveTagIds(args.tags);
        if (!Object.keys(patch).length) return fail('چیزی برای تغییر داده نشد.');
        const updated = await noteRepo.update(id, patch);
        notifyDataChanged();
        return ok({ updated: { id: updated.id, title: updated.title } });
      }

      case 'delete_note': {
        const id = text(args.id);
        if (!id) return fail('شناسهٔ یادداشت لازم است.');
        await noteRepo.softDelete(id);
        notifyDataChanged();
        return ok({ deleted: id });
      }

      case 'list_projects': {
        const boxes = await boxRepo.list();
        return ok({
          projects: boxes.map((box) => ({
            id: box.id,
            title: box.title,
            description: box.description ?? null,
            parent_id: box.parent_id ?? null,
            icon: box.icon ?? null,
          })),
        });
      }

      case 'create_project': {
        const title = text(args.title);
        if (!title) return fail('عنوان پروژه خالی است.');
        const box = await boxRepo.create({
          title,
          image: 'Box 1.png',
          description: text(args.description) || undefined,
          icon: text(args.icon) || undefined,
        });
        notifyDataChanged();
        return ok({ created: { id: box.id, title: box.title } });
      }

      case 'get_task': {
        const id = text(args.id);
        const task = id ? await taskRepo.getById(id) : null;
        if (!task) return fail('کاری با این شناسه پیدا نشد.');
        const linked = await Promise.all(
          (task.linked_note_ids || []).map(async (noteId) => {
            const note = await noteRepo.getById(noteId);
            return note ? { id: note.id, title: note.title } : null;
          })
        );
        return ok({
          ...describeTask(task),
          time_of_day: task.time_of_day ?? null,
          duration_minutes: task.duration_minutes ?? null,
          reminder: task.reminder ?? null,
          subtasks: (task.subtasks || []).map((item) => ({ title: item.title, done: item.done })),
          linked_notes: linked.filter(Boolean),
        });
      }

      case 'link_task_to_note': {
        const taskId = text(args.task_id);
        const noteId = text(args.note_id);
        if (!taskId || !noteId) return fail('شناسهٔ کار و یادداشت هر دو لازم است.');
        const [task, note] = await Promise.all([taskRepo.getById(taskId), noteRepo.getById(noteId)]);
        if (!task) return fail('کاری با این شناسه پیدا نشد.');
        if (!note) return fail('یادداشتی با این شناسه پیدا نشد.');
        const linked = Array.from(new Set([...(task.linked_note_ids || []), noteId]));
        const updated = await taskRepo.update(taskId, { linked_note_ids: linked });
        notifyDataChanged();
        return ok({
          updated: { id: updated.id, title: updated.title },
          linked_note: { id: note.id, title: note.title },
        });
      }

      case 'unlink_task_from_note': {
        const taskId = text(args.task_id);
        const noteId = text(args.note_id);
        if (!taskId || !noteId) return fail('شناسهٔ کار و یادداشت هر دو لازم است.');
        const task = await taskRepo.getById(taskId);
        if (!task) return fail('کاری با این شناسه پیدا نشد.');
        const linked = (task.linked_note_ids || []).filter((item) => item !== noteId);
        const updated = await taskRepo.update(taskId, { linked_note_ids: linked });
        notifyDataChanged();
        return ok({ updated: { id: updated.id, title: updated.title } });
      }

      case 'update_project': {
        const id = text(args.id);
        if (!id) return fail('شناسهٔ پروژه لازم است.');
        const patch: Record<string, unknown> = {};
        if (text(args.title)) patch.title = text(args.title);
        if (typeof args.description === 'string') patch.description = text(args.description);
        if (typeof args.icon === 'string') patch.icon = text(args.icon) || undefined;
        if (typeof args.parent_id === 'string') patch.parent_id = text(args.parent_id) || null;
        if (!Object.keys(patch).length) return fail('چیزی برای تغییر داده نشد.');
        const box = await boxRepo.update(id, patch);
        notifyDataChanged();
        return ok({ updated: { id: box.id, title: box.title } });
      }

      case 'create_folder': {
        const title = text(args.title);
        if (!title) return fail('نام پوشه خالی است.');
        const parentId = text(args.parent_id) || null;
        if (parentId) {
          const parent = await boxRepo.getById(parentId);
          if (!parent) return fail('پوشهٔ بالادستی با این شناسه پیدا نشد.');
        }
        const box = await boxRepo.create({
          title,
          image: 'Box 1.png',
          description: text(args.description) || undefined,
          icon: text(args.icon) || undefined,
          parent_id: parentId,
        });
        notifyDataChanged();
        return ok({ created: { id: box.id, title: box.title } });
      }

      default:
        return fail(`ابزار ناشناخته: ${name}`);
    }
  } catch (error) {
    return fail(error);
  }
}
