import type { Box, Note, Task } from '@/types/models';
import { boxRepo, noteRepo } from '@/repositories';
import {
  formatJalaliDisplay,
  getFullPersianWeekdayName,
  jalaliToDate,
  PERSIAN_MONTH_NAMES,
  parseJalaliKey,
  toPersianDigits,
} from './jalali';
import {
  JOURNAL_TEMPLATE_ID,
  type JournalStyleId,
  loadNoteTemplates,
  pickTemplateFor,
} from './noteTemplates';

export const JOURNAL_FOLDER_TITLE = 'روزنوشت';

const JOURNAL_ONBOARDED_KEY = 'box:journal-onboarded';
const JOURNAL_STYLE_KEY = 'box:journal-style';
const JOURNAL_INCLUDE_TASKS_KEY = 'box:journal-include-tasks';

export function isJournalOnboarded(): boolean {
  try {
    return localStorage.getItem(JOURNAL_ONBOARDED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getJournalPreferences(): { style: JournalStyleId; includeTasks: boolean } {
  try {
    const rawStyle = localStorage.getItem(JOURNAL_STYLE_KEY) as JournalStyleId | null;
    const style: JournalStyleId =
      rawStyle === 'minimal' || rawStyle === 'reflection' || rawStyle === 'tasks'
        ? rawStyle
        : 'minimal';
    const includeTasks = localStorage.getItem(JOURNAL_INCLUDE_TASKS_KEY) === 'true';
    return { style, includeTasks };
  } catch {
    return { style: 'minimal', includeTasks: false };
  }
}

export function saveJournalPreferences(style: JournalStyleId, includeTasks: boolean): void {
  try {
    localStorage.setItem(JOURNAL_ONBOARDED_KEY, 'true');
    localStorage.setItem(JOURNAL_STYLE_KEY, style);
    localStorage.setItem(JOURNAL_INCLUDE_TASKS_KEY, String(includeTasks));
  } catch {
    /* Storage disabled: session still continues cleanly. */
  }
}

const ensureFolder = async (title: string, parentId: string | null) => {
  const boxes = await boxRepo.list();
  const existing = boxes.find(
    (box) => box.title === title && (box.parent_id ?? null) === parentId
  );
  if (existing) return existing;
  return boxRepo.create({ parent_id: parentId, title, image: 'Box 1.png' });
};

/** Returns the root «روزنوشت» folder id if it exists. */
export function findJournalRootFolderId(boxes: Box[]): string | null {
  return boxes.find((box) => box.title === JOURNAL_FOLDER_TITLE && !box.parent_id)?.id ?? null;
}

/** Collects the root «روزنوشت» folder and all year/month descendants. */
function collectJournalBoxIds(boxes: Box[]): Set<string> {
  const rootId = findJournalRootFolderId(boxes);
  const ids = new Set<string>();
  if (!rootId) return ids;
  ids.add(rootId);
  let changed = true;
  while (changed) {
    changed = false;
    for (const box of boxes) {
      if (box.parent_id && ids.has(box.parent_id) && !ids.has(box.id)) {
        ids.add(box.id);
        changed = true;
      }
    }
  }
  return ids;
}

/** Finds an existing journal entry for the given Jalali date, preventing duplicates. */
export function findJournalNote(notes: Note[], boxes: Box[], dateKey: string): Note | null {
  const journalBoxIds = collectJournalBoxIds(boxes);
  if (journalBoxIds.size === 0) return null;

  const exactByDate = notes.find(
    (note) =>
      note.box_id &&
      journalBoxIds.has(note.box_id) &&
      note.date_key === dateKey
  );
  if (exactByDate) return exactByDate;

  // Fallback for entries whose date_key was not stored, matching title display.
  const j = parseJalaliKey(dateKey);
  const shortTitle = formatJalaliDisplay(j);
  const fullTitle = formatJournalTitle(dateKey);
  return (
    notes.find(
      (note) =>
        note.box_id &&
        journalBoxIds.has(note.box_id) &&
        (note.title === fullTitle || note.title === shortTitle)
    ) ?? null
  );
}

/** Human-friendly diary title, e.g. «سه‌شنبه، ۳ آذر ۱۴۰۵». */
export function formatJournalTitle(dateKey: string): string {
  const j = parseJalaliKey(dateKey);
  const weekday = getFullPersianWeekdayName(jalaliToDate(j.jy, j.jm, j.jd));
  return `${weekday}، ${formatJalaliDisplay(j)}`;
}

/** Journal folders are year → month: روزنوشت > ۱۴۰۵ > آبان */
export async function ensureJournalFolder(dateKey: string): Promise<string> {
  const { jy, jm } = parseJalaliKey(dateKey);
  const root = await ensureFolder(JOURNAL_FOLDER_TITLE, null);
  const year = await ensureFolder(toPersianDigits(jy), root.id);
  const month = await ensureFolder(PERSIAN_MONTH_NAMES[jm - 1] || 'نامشخص', year.id);
  return month.id;
}

/** Opens the existing journal for the day if one exists, otherwise creates it once. */
export async function openOrCreateJournalNote(opts: {
  dateKey: string;
  tasks: Task[];
  overdueTasks: Task[];
  templateId?: string;
}): Promise<{ note: Note; created: boolean }> {
  const [notes, boxes] = await Promise.all([noteRepo.list(), boxRepo.list()]);
  const existing = findJournalNote(notes, boxes, opts.dateKey);
  if (existing) {
    return { note: existing, created: false };
  }

  const note = await createJournalNote(opts);
  return { note, created: true };
}

/** Creates today's entry from the chosen template and hands it back to edit. */
export async function createJournalNote(opts: {
  dateKey: string;
  tasks: Task[];
  overdueTasks: Task[];
  templateId?: string;
}): Promise<Note> {
  const templates = await loadNoteTemplates();
  const template =
    (opts.templateId ? templates.find((item) => item.id === opts.templateId) : null) ??
    pickTemplateFor(templates, { kind: 'journal' }) ??
    templates.find((item) => item.id === JOURNAL_TEMPLATE_ID) ??
    templates[0];
  const boxId = await ensureJournalFolder(opts.dateKey);

  const body = template?.body || '';

  return noteRepo.create({
    entry_id: null,
    box_id: boxId,
    type: 'note',
    title: formatJournalTitle(opts.dateKey),
    body,
    date_key: opts.dateKey,
    tag_ids: [],
    ...(template?.icon ? { icon: template.icon } : {}),
    ...(template?.cover ? { cover: template.cover } : {}),
    ...(template?.cover && !template.cover.startsWith('data:')
      ? { color: template.cover }
      : {}),
  });
}
